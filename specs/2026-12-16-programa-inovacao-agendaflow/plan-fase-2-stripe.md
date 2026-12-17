# Plano: Fase 2 — Pagamento online (Stripe): sinal, reembolso e confirmação pós-pagamento
Spec: specs/2026-12-16-programa-inovacao-agendaflow/spec-fase-2-stripe.md

## Abordagem
Estender a integração Stripe existente em vez de recriá-la: o Checkout, o webhook
`checkout.session.completed` e o hold `pending_payment` já funcionam
(src/app/actions/booking.ts:153-219, src/app/api/webhooks/stripe/route.ts:48-64).
O plano preenche as quatro lacunas mapeadas: (1) reembolso no cancelamento
guardando `stripe_payment_intent_id` no webhook para reembolsar sem nova chamada
de leitura; (2) e-mail pós-pagamento reutilizando o template de confirmação
existente (`sendBookingConfirmationEmail`, src/lib/email.ts:14) com idempotência
por coluna; (3) fallback sem Stripe decidido antes do RPC (`p_require_payment`
já é calculado com `isStripeConfigured()` — bastará confirmar direto com aviso);
(4) badge de pagamento no painel derivado de campos novos, seguindo o padrão de
badges existente (dashboard-client.tsx:719-740). Sem nova dependência (Stripe SDK
já presente). Alternativa descartada: tabela própria de pagamentos/eventos —
desnecessária para o escopo (um pagamento por agendamento) e contra o princípio
de mudança mínima da constitution.

## Componentes afetados
| Arquivo/módulo | Mudança | Motivo (RF-xx) |
|---|---|---|
| supabase/migrations/20261216000016_payment_refund_and_email.sql | Colunas `stripe_payment_intent_id`, `refunded_at`, `confirmation_email_sent_at` em appointments; CREATE OR REPLACE de `cancel_appointment_by_token` (cancelar também `pending_payment` com hold ativo, guard contra re-cancelamento já reembolsado) e ajuste da janela de hold 15→30 min | RF-01, RF-02, RF-03, RF-06 |
| src/app/api/webhooks/stripe/route.ts | Em `checkout.session.completed`: salvar `payment_intent`, enviar confirmação + .ics 1× (`confirmation_email_sent_at` como trava) | RF-03, RNF-02 |
| src/lib/stripe.ts | Helper `refundDeposit(appointment)` idempotente (skip se `refunded_at`/sem `payment_intent`; erro logged, não lança) | RF-01, RNF-02, RNF-05 |
| src/app/actions/booking.ts | Fallback: com sinal e sem Stripe, RPC roda com `p_require_payment=false` e retorno informa "sinal pago no local"; após cancel por token bem-sucedido, chamar refund | RF-04, RF-01 |
| src/app/actions/dashboard.ts | `updateAppointmentStatusAction`: ao cancelar agendamento pago do próprio org, chamar refund | RF-01 |
| src/lib/demo-store.ts | Paridade: hold/cancel demo aceita `pending_payment`, marca `refunded_at` simulado no cancel | RF-01, RF-04, RNF-04 |
| src/lib/queries.ts + src/types/database.ts | Trazer campos de pagamento no select/mapeamento | RF-05 |
| src/components/dashboard-client.tsx | Badge "Aguardando sinal" / "Sinal pago" / "Sinal devolvido" (texto leigo) | RF-05, RF-07 |
| src/lib/__tests__/ (novos: stripe-refund.test.ts, webhook-payment.test.ts) | Testes unitários | DoD |
| e2e/booking.spec.ts | Cenário de sinal com fallback + cancelamento com badge | DoD |
| README.md | Instruções de configuração das chaves Stripe/Resend na Vercel | RNF-06 |

## Decisões técnicas
DT-05: **Reembolso guardado por agendamento, não por tabela de eventos** — colunas
`stripe_payment_intent_id`/`refunded_at` em `appointments` bastam (1 sinal por
agendamento); idempotência = `refunded_at IS NULL`. Alternativa descartada:
tabela `payments` — mais schema e joins para zero ganho neste escopo.
DT-06: **Reembolso no servidor via Server Action + helper em `stripe.ts`** —
a chave secreta nunca vai ao cliente; refund após o update de status ser
bem-sucedido; falha de refund NÃO reverte o cancelamento (log + estado para
reprocesso manual, RNF-05). Alternativa descartada: refund dentro da RPC — SQL
não fala com Stripe.
DT-07: **E-mail pós-pagamento no webhook, idempotente por coluna** —
`confirmation_email_sent_at` setado na mesma transação lógica do envio; reentrega
do webhook vê a coluna preenchida e pula (RNF-02). Alternativa descartada:
dedupe por event.id do Stripe — exigiria tabela nova.
DT-08: **Fallback sem Stripe decidido no servidor antes do RPC** —
`requirePayment = deposit_cents > 0 && isStripeConfigured()`; sem Stripe, o
agendamento nasce `confirmed` com aviso "pague o sinal no local" (RF-04); mata o
estado-atual em que produção deixa o cliente preso em `pending_payment`.
DT-09: **Janela de hold alinhada a 30 min** — Stripe Checkout tem expiração
mínima de 30 min e o hold hoje é de 15 min (20261216000006:386-389 vs
booking.ts:~175); migration 16 recria a função com 30 min (migrations são
imutáveis; correção = nova migration, constitution §8).
DT-10: **Badge derivado, sem coluna `payment_status`** — `pending_payment` →
"Aguardando sinal"; `stripe_payment_intent_id != null && refunded_at null` →
"Sinal pago"; `refunded_at != null` → "Sinal devolvido". Menos estado para
dessincronizar.

## Estratégia de teste
- **Unit (Vitest)**: novos `stripe-refund.test.ts` (mock do cliente Stripe via
  `vi.mock` — padrão de `vi.mock("@/lib/supabase/admin")` já usado em
  cron-reminders.test.ts:7-18): refund 1×, skip sem payment_intent, skip
  re-cancelado, erro não lança (RF-01, RF-02, RNF-02, RNF-05);
  `webhook-payment.test.ts`: reentrega de `checkout.session.completed` envia
  e-mail 1× (RF-03, RNF-02); teste do fallback de `createBookingAction` com
  `isStripeConfigured()=false` (RF-04); release de hold mantido (RF-06).
- **Demo (RNF-04)**: testes do demo-store para cancel de `pending_payment` e
  marca de reembolso simulado.
- **E2E (Playwright, produção)**: agendar serviço com sinal (produção hoje sem
  Stripe → cai no fallback RF-04, confirmado com aviso), cancelar, conferir
  badge no painel; existentes 2/2 continuam passando.
- **Review adversarial (wf-review)**: foco em RNF-01/RNF-03 (assinatura de
  webhook, refund só do próprio org, RLS intacta).

## Riscos técnicos e rollback
| Risco | Plano B |
|---|---|
| CREATE OR REPLACE de `cancel_appointment_by_token`/`create_public_appointment` quebrar lembretes/waitlist existentes | Copiar corpo integral da versão vigente e mudar só o mínimo; diff revisado no wf-review; rollback = nova migration restaurando corpo anterior |
| Reentrega de webhook disparar refund duplicado | `refunded_at` como trava + refund só a partir de ação de cancelamento (nunca no webhook) |
| Produção sem `STRIPE_WEBHOOK_SECRET` retorna 503 no webhook após config parcial de chaves | README com ordem de configuração; badge do painel funciona mesmo sem webhook (fallback) |
| Cancelamento do dono em status `completed` disparar refund indevido | Refund apenas em transição para `cancelled` de agendamento pago não reembolsado (RF-02, coberto por teste) |

## Fases de entrega
1. **Migration 16 + webhook** (colunas, payment_intent, e-mail pós-pagamento
   idempotente) — commitável com testes do webhook.
2. **Reembolso no cancelamento** (helper stripe.ts + action cliente/dono + demo
   parity) — commitável com testes de refund.
3. **Fallback sem Stripe + hold 30 min** — commitável com teste do fallback.
4. **Painel + E2E + README** (badge, cenário E2E, instruções de env) — fecha o DoD.
