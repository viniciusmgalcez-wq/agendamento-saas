# Plano: Fase 1 — Lembretes anti-no-show (24h e 2h) com confirmação em 1 clique
Spec: specs/2026-12-16-programa-inovacao-agendaflow/spec-fase-1-lembretes.md
Pesquisa: relatório do subagente pesquisador (2026-12-16)

## Abordagem
Estender o pipeline de lembretes que já existe (RPC idempotente `claim_due_reminders`
com `FOR UPDATE SKIP LOCKED` + cron + Resend) em vez de criar outro: a migration 12
adiciona `reminder_2h_sent_at` e `customer_confirmed_at` em `appointments`,
`reminders_enabled` em `organizations`, e recria as RPCs de claim e de
cancelar/remarcar para reiniciar o ciclo de lembretes. O cron passa a rodar de hora
em hora (mesmo endpoint, protegido por `CRON_SECRET`), o que atende 24h e 2h numa
única passada. A confirmação de presença segue o padrão das ações públicas por token
(Route Handler GET idempotente + RPC `SECURITY DEFINER`), com link direto de 1 clique
no e-mail — decisão explícita do usuário. Alternativa descartada: cron
separado para 2h — duplicaria endpoint e agendamento sem ganho.

## Componentes afetados
| Arquivo/módulo | Mudança | Motivo (RF-xx) |
|---|---|---|
| `supabase/migrations/20261216000012_reminder_2h_and_attendance.sql` | Colunas `reminder_2h_sent_at`, `customer_confirmed_at`; `organizations.reminders_enabled boolean default true`; recria `claim_due_reminders` (2 janelas), `cancel_appointment_by_token`, `reschedule_appointment_by_token` (reset de lembretes); nova RPC `confirm_appointment_attendance` | RF-01/06/07 |
| `src/app/api/cron/reminders/route.ts` | Chama claim estendido (24h e 2h na mesma passada), mantendo `release_expired_payment_holds` e `purge_expired_pii` | RF-01, RNF-06 |
| `vercel.json` | Schedule `/api/cron/reminders` **diário** (`0 11 * * *`, o atual) no vercel.json + trigger horário externo gratuito (DT-02) — Hobby não permite cron horário nativo | RF-01 |
| `src/lib/email.ts` | `sendBookingReminderEmail` ganha CTA "Vou comparecer" (link direto de confirmação (1 clique)) + "Cancelar"; texto leigo | RF-02/03, RNF-05 |
| `src/app/api/appointments/[token]/confirmar/route.ts` (novo) | Route Handler GET: valida token, executa RPC de confirmação, redireciona para `/agendamento/[token]?confirmado=1` (padrão da rota .ics) | RF-02 |
| `src/app/actions/booking.ts` | Nova `confirmAttendanceByTokenAction` (Zod + rate limit `booking:confirm:{ip}:{token}`), seguindo `cancelBookingByTokenAction` | RF-02, RNF-01 |
| `src/app/actions/dashboard.ts` + `src/lib/validations.ts` | Estende `organizationSettingsSchema` com `reminders_enabled`; nada de novo em routing | RF-05 |
| `src/components/dashboard-client.tsx` + `src/lib/queries.ts` + `src/types/database.ts` | Badge "Cliente confirmou" por agendamento e toggle de lembretes nas configurações | RF-04/05 |
| `src/lib/demo-store.ts` | Paridade demo: lembretes e confirmação no modo Demo | RNF (padrão do projeto) |
| `e2e/booking.spec.ts` (ou novo spec) | E2E: confirmar presença via link direto (redireção + estado), cancelar via lembrete | RF-02/03 |

## Decisões técnicas
DT-01: Preferência da organização como **um booleano** `reminders_enabled` (24h/2h fixos) — Por quê: UI e dados mínimos para o valor pedido; janelas configuráveis é YAGNI agora — Alternativa descartada: tabela de preferências com janelas editáveis por org (mais superfície, sem demanda do brief).
DT-02: **Aplicação inteira no Vercel Hobby (gratuito) — decisão do usuário de 2026-12-16, revogando o "Pro" anterior**. Cron nativo fica diário (`0 11 * * *`, também roda as rotinas de holds/LGPD); o disparo horário dos lembretes vem de um agendador externo gratuito (cron-job.org) que chama `GET /api/cron/reminders` com `Authorization: Bearer CRON_SECRET` a cada hora — Por quê: Hobby limita cron nativo a 1x/dia; sem custo extra — Alternativa descartada: upgrade para Pro (usuário quer o plano gratuito).
DT-03: Confirmação de presença por **link direto de 1 clique**: o botão do e-mail aponta para o Route Handler `GET /api/appointments/[token]/confirmar` (padrão da rota .ics existente), que executa a RPC idempotente e redireciona para `/agendamento/[token]?confirmado=1` — Por quê: decisão explícita do usuário (confirmação real em 1 clique, sem página intermediária) — Alternativa descartada: página com botão (evitaria confirmação fantasma por prefetch de scanners de e-mail tipo SafeLinks, mas exige 2 cliques; risco aceito pelo usuário e documentado no Risco abaixo, mitigado pelo token de alta entropia e pela idempotência).
DT-04: **Recriar** (`CREATE OR REPLACE`) as RPCs `cancel_appointment_by_token` e `reschedule_appointment_by_token` na migration 12 para zerar as 3 colunas de lembrete/confirmacao — Por quê: migrations já aplicadas não são editáveis; relatório confirmou que hoje remarcar nunca reenvia lembrete — Alternativa descartada: trigger que zera colunas (mais implícito, espalha lógica).
DT-05: Claim das duas janelas em **uma função só** (`claim_due_reminders` recriada com 2 colunas de marcação) — Por quê: uma passada no banco por execução de cron, mesmo padrão SKIP LOCKED — Alternativa descartada: função dedicada ao 2h (duplica código SQL).
DT-06: Webhook `appointment.confirmed` (evento novo) disparado na confirmação de presença — Por quê: segue precedentes `appointment.created/cancelled` e dá valor para integrações — Alternativa descartada: não disparar (perde simetria do sistema de webhooks existente).

## Estratégia de teste
- **Unit (Vitest, `src/lib/__tests__/`)**: lógica de janela/format de lembrete extraída para função pura testável (24h vs 2h vs fora da janela); Zod do toggle; paridade do demo-store; escapeHtml no template novo. A RPC em SQL não é testável sem banco (padrão do projeto): a correção do ciclo (RF-06/07) é verificada por revisão da migration + E2E.
- **E2E (Playwright em produção, padrão de `e2e/booking.spec.ts`)**: agendar → acessar o link de confirmação do e-mail (GET) → verificar redireção com estado de sucesso e badge no painel; cancelar partindo do link do lembrete → 404/liberação. Conta temporária descartável, como no teste de exclusão de conta.
- **Aceite**: todos os critérios da spec mapeados — RF-01 (E2E cron simulado), RF-02/03/04 (E2E), RF-05/06/07 + RNF-01/02/06 (Vitest), RNF-03 (revisão adversarial), RNF-04 (testes de exclusão existentes verdes), RNF-05 (inspeção do HTML do e-mail).

## Riscos técnicos e rollback
| Risco | Plano B |
|---|---|
| `CREATE OR REPLACE` das RPCs de cancelar/remarcar muda comportamento de quem já consome | Migration recria com assinatura idêntica, só adicionando resets; diff revisado no wf-review; rollback = recriar versão anterior (SQL mantido no histórico da migration) |
| Prefetch de scanners de e-mail (ex.: SafeLinks) dispara confirmação fantasma no GET do link | Risco aceito pelo usuário (decisão DT-03); mitigado por token de alta entropia, RPC idempotente e página de gerenciamento permitindo cancelar/reagendar depois |
| Cron horário dobra execuções do `purge_expired_pii`/`release_expired_payment_holds` | Ambas já são idempotentes por design; confirmar no review |
| Dependência externa (cron-job.org) cair e lembretes atrasarem | Cron diário nativo da Vercel continua como rede de segurança; alerta manual de verificação no painel (futuro) |
| Envio em massa no primeiro deploy (atrasado) | Janela de claim limitada (`p_limit` 50/execução + janela temporal), envio incremental |

## Fases de entrega
1. **Migration 12** (colunas, claim estendido, reset nas RPCs, RPC de confirmação, grants) — commit e aplicação no Supabase.
2. **Cron e e-mail**: route.ts estendido (vercel.json permanece diário; instruções do trigger externo no README), template do lembrete com CTAs — commit.
3. **Confirmação de presença**: Route Handler GET + RPC + webhook `appointment.confirmed` + demo-store — commit.
4. **Painel**: toggle de lembretes nas configurações, badge "Cliente confirmou" — commit.
5. **Testes e verificação**: Vitest, ESLint, build, E2E em produção, deploy Vercel — commit final e wf-review.
