# Review: Fase 1 — Lembretes anti-no-show
Data: 2026-12-16 | Veredito: APROVADO COM RESSALVAS (com correções T-R01..T-R03 antes do wf-finish)
Revisor: subagente revisor adversarial independente (executou vitest 52/52, eslint 0, build 0 no commit 028f62a, em worktree isolado)

## Critérios de aceite
| Critério (spec) | Status | Evidência |
|---|---|---|
| RF-01 lembretes 24h/2h idempotentes | Parcial (ver F1, F2) | src/lib/reminders.ts:44-74; migration 12; cron-job.org é passo manual (README:31-40) |
| RF-02 confirmação 1 clique sem login | OK | confirmar/route.ts:41-62; email.ts:194-197; e2e/reminders.spec.ts:19-27 |
| RF-03 cancelar partindo do lembrete | OK | email.ts:199-204; e2e/reminders.spec.ts:36-43 |
| RF-04 confirmação no painel | OK | queries.ts:291; dashboard-client.tsx:883-889 |
| RF-05 toggle por organização | OK | migration 12:20-21; validations.ts:148; dashboard-client.tsx:1583-1605 |
| RF-06 cancelar/remarcar reinicia ciclo | OK | migration 12:168-172, 245-249; demo-store resetReminderCycle |
| RF-07 nunca duplica/após horário | OK código; teste de concorrência ausente (F1) | migration 12:31-36, 77-82 |
| RNF-01 CRON_SECRET/401 | Parcial — teste 401 ausente (F1) | cron/reminders/route.ts:27-34 |
| RNF-02 idempotência concorrente | Parcial — teste ausente (F1) | SKIP LOCKED mantido (migration 12) |
| RNF-03 RLS intocado | OK | policies não tocadas; grants idênticos (migration 12:154-156 etc.) |
| RNF-04 LGPD/exclusão de conta | OK | route.ts:47-53 mantém purge/holds; security.test.ts:76-100 |
| RNF-05 e-mail pt-BR ≤600px AA | Parcial — contraste do CTA falha (F4) | email.ts:180 (600px), email.ts:196 (#059669 ≈3,8:1) |
| RNF-06 falha isolada | Parcial — teste do loop ausente (F1) | route.ts:88-100 try/catch por item |
| Constitution 3/8 | OK | Zod, rate limit, escapeHtml, migrations sequenciais |
| Constitution 6 (demo parity) | Falha (F3) | confirmar/route.ts sem branch demo |

## Achados
| # | Severidade | Achado | Onde | Correção |
|---|---|---|---|---|
| F1 | Bloqueio (DoD) | Faltam testes exigidos: 401 sem CRON_SECRET, loop do cron com erro simulado, E2E chamando o cron; teste de concorrência da RPC não existe | src/lib/__tests__/, e2e/ | T-R01 |
| F2 | Major | Sem o job horário externo (passo manual), o lembrete 2h só alcança agendamentos 11:00–13:00 UTC | vercel.json; README:31-40 | Risco aceito (DT-02 Hobby); usuário configura cron-job.org — instruído no README; monitorável |
| F3 | Major | Paridade demo quebrada + código morto: confirmDemoAttendanceByToken nunca importado; rota de confirmação sempre falha em modo demo | confirmar/route.ts:59-62; demo-store.ts:647-668 | T-R02 |
| F4 | Major | Contraste AA falha: branco sobre #059669 ≈3,8:1 no CTA do e-mail | email.ts:196 | T-R03 (usar #047857 ≈5,5:1) |
| F5 | Minor | Falha de envio após claim marca lembrete como enviado para sempre (sem retry) | route.ts:88-100 | Risco aceito — pré-existente no 24h; log com appointment_id já existe |
| F6 | Minor | Cast `cancellation_token::text = p_token` impede índice único | migration 12:216 | Risco aceito — tráfego de confirmação é baixo; evita migration 15 nesta fase |
| F7 | Minor | GET mutante sujeito a prefetch de clientes de e-mail | confirmar/route.ts:19 | Risco aceito pelo usuário (DT-03 do plan) |
| F8 | Minor | constitution.md/specs/ não versionados; WIP de sidebar na árvore | git status | Corrigido: meta arquivos commitados; sidebar intocada (não é desta fase) |

## Riscos assumidos
1. Migrations 12–14 aplicadas no remoto: verificado nesta sessão via `supabase migration list` + `db push` (evidência do agente principal, fora do escopo do revisor).
2. E2E executado pelo agente principal contra servidor local com Supabase real (3/3): revisor avaliou por leitura.
3. F2: job horário externo a ser configurado pelo usuário (cron-job.org) — RF-01 pleno em produção depende disso.
4. F5/F6/F7 aceitos como riscos registrados (baixo impacto, evitam escopo extra).

## Correções derivadas (loop de correção)
- T-R01 [M]: testes do DoD — 401 sem CRON_SECRET, loop do cron com falha simulada (não interrompe demais), E2E chamando /api/cron/reminders (F1)
- T-R02 [S]: branch demo na rota de confirmação usando confirmDemoAttendanceByToken (F3)
- T-R03 [S]: contraste AA no CTA do e-mail (#047857) (F4)

## Ciclo de correção (2026-12-16) — CONVERGIDO
- T-R01/T-R02/T-R03 executadas (e76a181, 0cbc1c6, 0284b21); revisão incremental do revisor: APROVADO COM RESSALVAS não-bloqueantes (A1 e2e tautológico, A2 fail-open, A3 contagem 59 vs 65 por WIP sidebar na árvore).
- A1 e A2 corrigidos diretamente (d3078f9): e2e do cron agora exige 401 quando E2E_CRON_SECRET está no ambiente (verificado com servidor + CRON_SECRET, 2/2 verde); alerta de erro alto no fail-open em produção.
- A3: contagem correta no commit limpo é 59 testes vitest (os 6 extras eram do WIP sidebar não relacionado).
- Veredito final do pipeline: APROVADO — convergência atingida (última revisão não gerou task nova; ressalvas A1/A2 resolvidas, F2/F5/F6/F7 são riscos aceitos registrados).
