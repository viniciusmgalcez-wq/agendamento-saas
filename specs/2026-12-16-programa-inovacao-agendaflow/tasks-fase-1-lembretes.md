# Tasks: Fase 1 — Lembretes anti-no-show (24h e 2h) com confirmação em 1 clique
Plano: specs/2026-12-16-programa-inovacao-agendaflow/plan-fase-1-lembretes.md
Constitution: constitution.md (v1.0)

## T-01 [M] Migration 12: colunas, RPCs de lembrete, reset e confirmação
- Faz: cria `supabase/migrations/20261216000012_reminder_2h_and_attendance.sql` com `appointments.reminder_2h_sent_at` + `appointments.customer_confirmed_at` + índice parcial análogo ao de 24h; `organizations.reminders_enabled boolean default true`; recria `claim_due_reminders` (marca 24h e 2h na mesma passada, SKIP LOCKED, mantendo `REVOKE FROM PUBLIC` + grant a `service_role`); recria `cancel_appointment_by_token` e `reschedule_appointment_by_token` com assinatura idêntica zerando as 3 colunas de lembrete/confirmacao; nova RPC `confirm_appointment_attendance(p_token)` (idempotente, só quando `status='confirmed'`, retorna linha atualizada). Aplica via Supabase CLI no remoto.
- Arquivos: `supabase/migrations/20261216000012_reminder_2h_and_attendance.sql`
- Aceite: `supabase migration list` mostra 12 aplicadas; SQL da migration contém as 2 colunas, 1 coluna de org, 3 RPCs recriadas/criadas e grants explícitos (inspeção).
- Depende de: —
- RF: RF-01, RF-06, RF-07, RF-02 (base) | RNF-02

## T-02 [S] Teste que falha: janela de lembrete e validações (TDD)
- Faz: extrai/cria função pura `reminderWindows` (ou equivalente) em `src/lib/reminders.ts` descrevendo quando um agendamento deve receber lembrete 24h/2h (UTC + timezone da org) e escreve em `src/lib/__tests__/reminders.test.ts` os casos: dentro da janela 24h, dentro da 2h, fora, agendamento cancelado, confirmado. Roda com teste vermelho.
- Arquivos: `src/lib/reminders.ts`, `src/lib/__tests__/reminders.test.ts`
- Aceite: `npx vitest run src/lib/__tests__/reminders.test.ts` falha (função nova sem implementação completa).
- Depende de: —
- RF: RF-01, RF-06, RF-07

## T-03 [S] Implementa lógica de janelas e toggle (torna T-02 verde)
- Faz: implementa a lógica pura de janelas + leitura do `reminders_enabled` (helpers usados pelo cron e pelo painel); toggle desativado ⇒ nenhuma janela ativa, e-mail de confirmação de agendamento inalterado.
- Arquivos: `src/lib/reminders.ts`
- Aceite: `npx vitest run` verde (26/26 existentes + novos).
- Depende de: T-02
- RF: RF-01, RF-05, RF-06, RF-07

## T-04 [M] Cron: rota preparada para trigger horário externo (Vercel Hobby)
- Faz: estende `src/app/api/cron/reminders/route.ts` para consumir o claim de 2 janelas (envia lembrete 24h e 2h, loop tolerante a erro por item — RNF-06) e respeitando `reminders_enabled`; `vercel.json` permanece diário (limite do Hobby); adiciona ao README as instruções do agendador externo gratuito (cron-job.org) chamando o endpoint com `Bearer CRON_SECRET` a cada hora.
- Arquivos: `src/app/api/cron/reminders/route.ts`, `vercel.json` (inalterado), `README.md`
- Aceite: ESLint e `npm run build` sem erro; inspeção da rota mostra tolerância a falha por item e 401 sem CRON_SECRET.
- Depende de: T-01, T-03
- RF: RF-01 | RNF-01, RNF-06

## T-05 [M] E-mail de lembrete com CTAs Confirmar/Cancelar (TDD leve)
- Faz: estende `sendBookingReminderEmail` com botão "Vou comparecer" (link `/api/appointments/{token}/confirmar`) e "Cancelar" (`/agendamento/{token}`); HTML escapado com `escapeHtml`, largura ≤ 600px, texto leigo.
- Arquivos: `src/lib/email.ts`
- Aceite: ESLint/build sem erro; inspeção do HTML mostra os 2 CTAs e escaping dos campos do cliente.
- Depende de: T-01
- RF: RF-02, RF-03 | RNF-05

## T-06 [M] Confirmação de presença: Route Handler GET 1-clique (TDD)
- Faz: cria `src/app/api/appointments/[token]/confirmar/route.ts` (padrão da rota .ics): valida formato do token, chama `confirm_appointment_attendance`, redireciona 302 para `/agendamento/{token}?confirmado=1` em caso de sucesso e para a mesma página com `?confirmado=0` em token inválido/cancelado; testes unitários do handler (mock do admin client): 200/302 sucesso, idempotência (2ª chamada sem erro), token inválido.
- Arquivos: `src/app/api/appointments/[token]/confirmar/route.ts`, `src/lib/__tests__/reminders.test.ts` (extensão)
- Aceite: vitest verde cobrindo sucesso, idempotência e token inválido.
- Depende de: T-01
- RF: RF-02 | RNF-01, RNF-02

## T-07 [S] Estado "confirmado" na página de gerenciamento
- Faz: `get_appointment_by_token`/`PublicAppointmentView` expõe `customer_confirmed_at` (alteração via migration T-01 se necessário — senão, view/consulta em `page.tsx`); `manage-booking-client.tsx` mostra aviso "Presença confirmada" quando `?confirmado=1` ou quando o campo veio preenchido.
- Arquivos: `src/app/agendamento/[token]/page.tsx`, `src/components/manage-booking-client.tsx`, `src/types/database.ts`
- Aceite: build sem erro; inspeção: página mostra estado de confirmação com `?confirmado=1`.
- Depende de: T-01, T-06
- RF: RF-02 (feedback do clique)

## T-08 [S] Demo mode em paridade
- Faz: `demo-store.ts` modela `reminder_2h_sent_at`, `customer_confirmed_at` e `reminders_enabled`; ações de confirmação e leitura do painel funcionam com `isSupabaseConfigured() === false`.
- Arquivos: `src/lib/demo-store.ts`
- Aceite: vitest verde com caso de demo; `npm run build` sem erro.
- Depende de: T-03, T-06
- RF: RF-02, RF-05 (paridade Demo) | RNF (constitution item 6)

## T-09 [M] Painel: badge "Cliente confirmou" e toggle de lembretes
- Faz: `queries.ts` + `types/database.ts` mapeiam `customer_confirmed_at` e `reminders_enabled`; `dashboard-client.tsx` mostra badge de confirmação no cartão do agendamento e toggle "Lembretes automáticos" nas configurações (estende `organizationSettingsSchema` em `validations.ts` e `updateOrganizationAction` em `actions/dashboard.ts`).
- Arquivos: `src/lib/queries.ts`, `src/types/database.ts`, `src/components/dashboard-client.tsx`, `src/lib/validations.ts`, `src/app/actions/dashboard.ts`
- Aceite: build/ESLint sem erro; toggle persiste valor (inspeção da action); badge aparece com `customer_confirmed_at` preenchido.
- Depende de: T-01, T-03
- RF: RF-04, RF-05

## T-10 [M] Testes de segurança e regressão
- Faz: vitest cobrindo: endpoint de confirmação sem sessão funciona por token mas token de outra org não afeta outros dados (RLS/SECURITY DEFINER escopado); rate limit aplicado à action/rota de confirmação; testes existentes de exclusão de conta (security.test.ts) continuam verdes com as novas colunas; webhook `appointment.confirmed` disparado na confirmação (extensão de `webhooks-panel`/`dispatchOrganizationWebhooks` conforme DT-06, em `actions/booking.ts` ou no handler T-06).
- Arquivos: `src/lib/__tests__/reminders.test.ts`, `src/lib/__tests__/security.test.ts` (extensão), `src/app/actions/booking.ts` ou handler T-06
- Aceite: `npx vitest run` 100% verde incluindo novos casos.
- Depende de: T-06, T-09
- RF: RF-02 | RNF-01, RNF-03, RNF-04

## T-11 [L] Validação ponta a ponta em produção (gate final da fase)
- Faz: ESLint + `npm run build`; commit/push (com aprovação do usuário); deploy Vercel; E2E Playwright em produção com conta temporária: agendar → acessar link de confirmação (GET) → verificar redireção `?confirmado=1` e badge no painel → cancelar partindo do link do lembrete → horário liberado; inspeção visual dos e-mails em largura mobile.
- Arquivos: `e2e/booking.spec.ts` (extensão ou novo spec de lembretes)
- Aceite: Vitest/ESLint/build 0 erros; E2E novo passa em produção; critérios de aceite da spec marcados.
- Depende de: T-04, T-05, T-07, T-08, T-09, T-10
- RF: RF-01 a RF-04 | RNF-04, RNF-05

## Ordem sugerida
**T-01** → T-02 → T-03 → **T-04** → T-05 ∥ T-06 → T-07 ∥ T-08 → T-09 → T-10 → **T-11**
(caminho crítico: T-01 → T-03 → T-04 → T-11; T-05/T-06 paralelizáveis após T-01)

## Cobertura
| Requisito | Tasks | Critério de aceite validado em |
|---|---|---|
| RF-01 | T-01, T-02, T-03, T-04, T-11 | DOO itens 1 e 2 |
| RF-02 | T-01, T-05, T-06, T-07, T-08, T-10, T-11 | DOO itens 2 e 3 |
| RF-03 | T-05, T-11 | DOO item 2 |
| RF-04 | T-09, T-11 | DOO item 3 |
| RF-05 | T-03, T-08, T-09 | DOO item 3 |
| RF-06 | T-01, T-02, T-03 | DOO item 1 |
| RF-07 | T-01, T-02, T-03 | DOO item 1 |
| RNF-01 | T-04, T-06, T-10 | DOO item 1 |
| RNF-02 | T-01, T-06, T-10 | DOO item 1 |
| RNF-03 | T-10, T-11 | DOO item 6 (wf-review) |
| RNF-04 | T-10, T-11 | DOO item 1 |
| RNF-05 | T-05, T-11 | DOO itens 2 e 7 |
| RNF-06 | T-04 | DOO item 1 |

## Execução
- [x] T-01 (9924e7e)
- [x] T-02 (927b346)
- [x] T-03 (95e241f)
- [x] T-04 (662c5e9)
- [x] T-05 (6757993)
- [x] T-06 (27d95e0)
- [x] T-07 (0498f46)
- [x] T-08 (72d7575)
- [x] T-09 (ff76af6)
- [x] T-10 (c3fed56)
- [x] T-11 (028f62a + d3078f9; E2E 4/4 verde vs Supabase real; produção após wf-finish)

## T-R01 [M] Correção F1: testes de DoD do cron
- Faz: novo src/lib/__tests__/cron-reminders.test.ts — 401 sem CRON_SECRET quando configurado; loop envia demais itens quando 1 falha (sendBookingReminderEmail mockado rejeitando no 1º); parser das janelas h24/h2. Novo E2E (ou extensão do reminders.spec) chamando GET /api/cron/reminders em produção com CRON_SECRET ausente → 401 (na Vercel o env existe; validar comportamento localmente com env setado). Teste de concorrência da RPC: registrar decisão — exercitável só com banco; documentado como risco no review (F1 parcial).
- Arquivos: src/lib/__tests__/cron-reminders.test.ts, e2e/reminders.spec.ts
- Aceite: npx vitest run 100% verde com os novos testes; eslint/build limpos.
- Depende de: —
- RF: RF-01 | RNF-01, RNF-02 (parcial), RNF-06

## T-R02 [S] Correção F3: paridade demo na confirmação
- Faz: no GET de /api/appointments/[token]/confirmar, se !isSupabaseConfigured(), usar confirmDemoAttendanceByToken(token) (importar de demo-store) e redirecionar conforme retorno; remove o "código morto".
- Arquivos: src/app/api/appointments/[token]/confirmar/route.ts
- Aceite: vitest verde com caso demo (admin client mockado para lançar, isSupabaseConfigured false → redirect ?confirmado=1 em token demo válido); build limpo.
- Depende de: —
- RF: RF-02 | Constitution 6

## T-R03 [S] Correção F4: contraste AA no CTA do e-mail
- Faz: fundo do botão "Vou comparecer" de #059669 para #047857 (emerald-700, ≈5,5:1) em sendBookingReminderEmail; conferir também o botão .ics do e-mail de confirmação se usa o mesmo tom (corrigir junto, mesmo arquivo).
- Arquivos: src/lib/email.ts
- Aceite: vitest/eslint/build verdes; inspeção do diff mostra as trocas de cor.
- Depende de: —
- RF: — | RNF-05
- [x] T-R01 (e76a181)
- [x] T-R02 (0cbc1c6)
- [x] T-R03 (0284b21)
- [x] A1/A2 do review incremental (d3078f9)
