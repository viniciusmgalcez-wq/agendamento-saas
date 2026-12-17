# Tasks: Fase 2 — Pagamento online (Stripe)
Plano: specs/2026-12-16-programa-inovacao-agendaflow/plan-fase-2-stripe.md

## T-01 [S] Preparar terreno: migration 16 + tipos de pagamento
- Faz: criar migration `20261216000016_payment_refund_and_email.sql` com colunas
  `stripe_payment_intent_id text`, `refunded_at timestamptz`,
  `confirmation_email_sent_at timestamptz` em `appointments` (índice parcial em
  `refunded_at`); adicionar os campos ao tipo `Appointment` em
  `src/types/database.ts`; aplicar no Supabase remoto.
- Arquivos: supabase/migrations/20261216000016_payment_refund_and_email.sql,
  src/types/database.ts
- Aceite: `npx supabase migration list` mostra a 16 aplicada no remoto; build
  TypeScript passa com os novos campos.
- Depende de: —

## T-02 [M] Webhook salva payment_intent e envia confirmação idempotente (TDD)
- Faz: teste que falha primeiro (`webhook-payment.test.ts`): reentrega de
  `checkout.session.completed` com metadata `appointment_deposit` envia
  `sendBookingConfirmationEmail` 1× e salva `stripe_payment_intent_id` +
  `confirmation_email_sent_at`; depois implementar em
  `src/app/api/webhooks/stripe/route.ts` (guard: só envia se
  `confirmation_email_sent_at` null; update na mesma passada).
- Arquivos: src/lib/__tests__/webhook-payment.test.ts,
  src/app/api/webhooks/stripe/route.ts
- Aceite: `npx vitest run src/lib/__tests__/webhook-payment.test.ts` verde com
  caso de reentrega sem duplicar e-mail.
- Depende de: T-01

## T-03 [M] Helper refundDeposit idempotente + reembolso no cancel do cliente (TDD)
- Faz: teste que falha primeiro (`stripe-refund.test.ts`): refund 1×; skip sem
  `payment_intent` ou com `refunded_at` setado; erro do Stripe não lança nem
  reverte cancelamento; só status `cancelled` reembolsa (`completed` não). Depois
  implementar `refundDeposit(appointment)` em `src/lib/stripe.ts` (marca
  `refunded_at`/`refund_id` antes da chamada, log em falha) e chamá-lo em
  `cancelBookingByTokenAction` (booking.ts) após cancel bem-sucedido de
  agendamento pago; paridade demo: `cancelDemoAppointmentByToken` aceita
  `pending_payment` e marca `refunded_at` simulado.
- Arquivos: src/lib/__tests__/stripe-refund.test.ts, src/lib/stripe.ts,
  src/app/actions/booking.ts, src/lib/demo-store.ts
- Aceite: `npx vitest run src/lib/__tests__/stripe-refund.test.ts` verde
  (RF-01, RF-02, RNF-02, RNF-05); demo cancela hold sem erro.
- Depende de: T-01

## T-04 [M] Reembolso no cancelamento pelo dono + guard de status
- Faz: em `updateAppointmentStatusAction` (dashboard.ts), ao transicionar para
  `cancelled` agendamento pago não reembolsado da própria org, chamar
  `refundDeposit`; teste de demo parity para cancelamento pelo dono de
  `pending_payment` (não reembolsa quem já era `completed`).
- Arquivos: src/app/actions/dashboard.ts, src/lib/demo-store.ts,
  src/lib/__tests__/stripe-refund.test.ts (extensão)
- Aceite: `npx vitest run` inteiro verde; nenhum refund em transição para
  `completed`.
- Depende de: T-03

## T-05 [M] Fallback sem Stripe + hold 30 min
- Faz: em `createBookingAction`, `requirePayment = deposit_cents > 0 &&
  isStripeConfigured()`; sem Stripe, agendamento nasce `confirmed` e o retorno
  comunica "sinal pago no local" (mensagem leiga na UI do fluxo); migration 16
  recebe `CREATE OR REPLACE` ajustando a janela do hold de 15 para 30 min na
  `create_public_appointment` (copiar corpo vigente, mudar só o intervalo);
  teste unitário do fallback.
- Arquivos: src/app/actions/booking.ts,
  src/components/booking-flow.tsx (mensagem), supabase/migrations/20261216000016
  (extensão), src/lib/__tests__/ (novo caso)
- Aceite: teste do fallback verde; migration 16 reaplicada no remoto sem erro.
- Depende de: T-01

## T-06 [S] Badge de pagamento no painel (texto leigo)
- Faz: `queries.ts`/`types` trazem campos de pagamento; badge derivado em
  `dashboard-client.tsx`: "Aguardando sinal" / "Sinal pago" / "Sinal devolvido",
  padrão visual dos badges existentes; teste de demo parity do badge.
- Arquivos: src/lib/queries.ts, src/types/database.ts,
  src/components/dashboard-client.tsx
- Aceite: `npx vitest run` verde; badge aparece conforme estado (inspeção no
  build local).
- Depende de: T-01

## T-07 [M] E2E produção + README de configuração
- Faz: cenário E2E em produção: agendar serviço com sinal (fallback sem Stripe
  ativo) → confirmado com aviso; cancelar; conferir badge no painel; E2E
  existentes 2/2 continuam. README: seção "Configurar Stripe e e-mails reais"
  (ordem das envs: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY;
  webhook endpoint no dashboard Stripe).
- Arquivos: e2e/booking.spec.ts (ou novo arquivo), README.md
- Aceite: `npx playwright test` 3/3+ verde em produção após deploy aprovado;
  README revisado.
- Depende de: T-03, T-05, T-06

## T-08 [S] Validação de ponta a ponta da spec (fechamento)
- Faz: rodar suite completa (Vitest + ESLint + build) contra todos os critérios
  de aceite da spec; checklist DoD item por item; atualizar estado.md.
- Arquivos: specs/2026-12-16-programa-inovacao-agendaflow/estado.md
- Aceite: Vitest 0 falhas, ESLint 0 erros, build 0 erros, checklist DoD completo
  marcado (deploy/E2E produção condicionados à aprovação do usuário).
- Depende de: T-07

## T-R01 [M] Correção do review #1: RF-02 enforced no servidor (Major)
- Faz: updateAppointmentStatusAction com update condicional
  `.eq("status","confirmed")` + returning — refund só se a transição aconteceu;
  refundDeposit passa a recusar também `no_show` (e qualquer status ≠ confirmed
  no momento do cancelamento); corrigir dashboard-refund.test.ts para testar
  cancelamento de appointment JÁ completed (deve NÃO reembolsar); réplica da
  trava em updateDemoAppointmentStatus.
- Arquivos: src/app/actions/dashboard.ts, src/lib/stripe.ts, src/lib/demo-store.ts,
  src/lib/__tests__/dashboard-refund.test.ts
- Aceite: `npx vitest run` verde com novo cenário (completed prévio → 0 refunds);
  suíte + tsc limpos.
- Depende de: —

## T-R02 [S] Correção do review #2: paridade demo no cancel por token
- Faz: cancelDemoAppointmentByToken volta a aceitar somente `confirmed`
  (alinha com a RPC de produção, migration 12) — mensagem de erro para
  pending_payment igual à de produção.
- Arquivos: src/lib/demo-store.ts, testes demo afetados
- Aceite: `npx vitest run` verde; comportamento demo == produção.
- Depende de: —

## T-R03 [S] Correção do review #3: filtro de organização no refund por token
- Faz: na busca do payment row em cancelBookingByTokenAction, adicionar
  `.eq("organization_id", …)` resolvido do beforeCancel.organization_slug.
- Arquivos: src/app/actions/booking.ts, src/lib/__tests__/stripe-refund.test.ts
- Aceite: teste com asserção do filtro org na query passa; suíte verde.
- Depende de: —

## T-R04 [S] Correção do review #4: badge de pagamento sem duplicação
- Faz: getPaymentBadge retorna null para pending_payment (o badge de status já
  exibe "Aguardando sinal"); ajustar testes do payment-badge.
- Arquivos: src/lib/payment-badge.ts, src/lib/__tests__/payment-badge.test.ts
- Aceite: `npx vitest run` verde; sem badge duplicado na renderização.
- Depende de: —

## Ordem sugerida
**T-01** → **T-02** ∥ T-03 → T-04 ∥ T-05 → T-06 → **T-07** → T-08
(caminho crítico em negrito: T-01, T-02/T-03, T-07)

## Cobertura
| Requisito | Tasks | Critério de aceite validado em |
|---|---|---|
| RF-01 (refund no cancelamento) | T-03, T-04 | stripe-refund.test.ts |
| RF-02 (sem refund em completed) | T-03, T-04 | stripe-refund.test.ts |
| RF-03 (e-mail pós-pagamento idempotente) | T-02 | webhook-payment.test.ts |
| RF-04 (fallback sem Stripe) | T-05, T-07 | teste do fallback + E2E |
| RF-05 (badge no painel) | T-06 | vitest + inspeção |
| RF-06 (expiração de hold mantida) | T-05 | teste do release + hold 30 min |
| RF-07 (texto leigo) | T-06, T-07 | inspeção + review |
| RNF-01 (segurança webhook/RLS) | T-02, T-04 | wf-review adversarial |
| RNF-02 (idempotência) | T-02, T-03 | testes de reentrega/re-cancel |
| RNF-03 (multi-tenancy) | T-04 | review adversarial |
| RNF-04 (modo demo) | T-03, T-04, T-06 | testes demo parity |
| RNF-05 (falha não quebra fluxo) | T-03 | stripe-refund.test.ts |
| RNF-06 (env config) | T-07 | README + vercel env ls |

## Execução
- [x] T-01 (eed0b5a)
- [x] T-02 (7ffc5d5)
- [x] T-03 (ed0b787)
- [x] T-04 (55e50d3)
- [x] T-05 (9fcb887)
- [x] T-06 (aee0765)
- [x] T-07 (771d819)
- [x] T-08 (validação: Vitest 93/93, ESLint 0, build 0, E2E local 4/4+1 skip)
- [x] T-R01 (7a41c13)
- [x] T-R02 (a1405c5)
- [x] T-R03 (9fff4a0)
- [x] T-R04 (f845170)
