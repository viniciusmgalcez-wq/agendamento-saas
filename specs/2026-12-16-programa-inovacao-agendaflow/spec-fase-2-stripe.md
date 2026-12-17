# Spec: Fase 2 — Pagamento online (Stripe): sinal no Checkout, reembolso no cancelamento e confirmação pós-pagamento
Origem: brief.md de 2026-12-16 (Programa de Inovação AgendaFlow)

## Situação existente (levantada no código, não é requisito)
Implementado: sinal por serviço (`services.deposit_cents`, painel "Sinal (R$)"), hold
`pending_payment` de 15 min com liberação no cron, Stripe Checkout no agendamento
(metadata `appointment_deposit`), webhook confirmando o agendamento pago, plano Pro
por assinatura, redirecionamento do cliente ao Checkout.
Faltante: **reembolso automático no cancelamento** (nenhum código de refund),
**e-mail de confirmação pós-pagamento** (quem paga sinal não recebe confirmação
nem .ics), **fallback sem Stripe** (com sinal configurado e Stripe ausente — caso
ATUAL em produção — o agendamento fica em `pending_payment` até o hold expirar e
cancelar sozinho: o cliente perde o horário), e visibilidade de pagamento no painel.
Ambiente: Vercel NÃO tem STRIPE_SECRET_KEY/STRIPE_WEBHOOK_SECRET/RESEND_API_KEY
configuradas hoje (verificado via `vercel env ls`).

## Histórias de usuário
1. Como **cliente**, quero pagar o sinal no Checkout e receber na hora o e-mail de
   confirmação com meu horário e o arquivo de calendário, para ter certeza de que
   minha vaga está garantida.
2. Como **cliente**, quero que meu sinal seja devolvido automaticamente se eu
   cancelar a tempo, para não perder dinheiro por uma mudança de planos.
3. Como **dono do negócio**, quero configurar o sinal por serviço e ver no painel
   quais agendamentos têm sinal pago ou aguardando pagamento, para controlar a
   receita e liberar horários travados.
4. Como **dono do negócio sem Stripe configurado**, quero que o agendamento com
   sinal continue funcionando (cliente é avisado de que pagará o sinal no local),
   para não perder reservas por falta de integração.

## Requisitos funcionais
RF-01: Cancelamento de agendamento com sinal pago (por cliente via token ou pelo
dono no painel) dispara reembolso integral automático do sinal via Stripe, uma
única vez — Verificação: teste unitário do fluxo de refund (mock do cliente
Stripe, idempotente) + revisão da integração no cancel por token e no painel.
RF-02: Agendamento pago cancelado após a realização do horário (no-show/concluído)
NÃO recebe reembolso automático — Verificação: teste unitário (só status
`cancelled` com pagamento precedente gera refund; `completed` não).
RF-03: Ao confirmar o pagamento (webhook `checkout.session.completed`), o cliente
recebe o e-mail de confirmação com .ics (mesmo template do fluxo sem sinal),
de forma idempotente (reentrega do webhook não duplica e-mail) — Verificação:
teste unitário com reentrega simulada; inspeção do fluxo no webhook.
RF-04: Com sinal configurado e Stripe NÃO configurado, o agendamento é confirmado
imediatamente com aviso claro de que o sinal será pago no local (nunca fica preso
em `pending_payment` sem caminho de pagamento) — Verificação: teste unitário da
ação de agendamento com `isStripeConfigured() === false`.
RF-05: O painel exibe o estado de pagamento por agendamento: "Aguardando sinal"
(pendente), "Sinal pago" ou nada (sem sinal) — Verificação: inspeção + mapeamento
em queries/types; badge segue o padrão visual existente.
RF-06: Agendamento que expira sem pagamento (15 min) é cancelado e o horário
liberado (comportamento existente mantido e coberto) — Verificação: teste
unitário do release + confirmação de que o cron continua chamando a rotina.
RF-07: Texto do e-mail/painel sobre pagamento em português leigo — Verificação:
inspeção.

## Requisitos não-funcionais
RNF-01 (Segurança): Webhook continua validando assinatura; refund só via rotina
do servidor com service role; nenhum dado de cartão trafega pelo sistema
(Checkout hospedado no Stripe) — Verificação: revisão adversarial + testes.
RNF-02 (Idempotência): Reembolso e e-mail pós-pagamento ocorrem no máximo uma vez
por agendamento, mesmo com reentrega de webhook ou duplo cancelamento —
Verificação: testes unitários com chamadas repetidas.
RNF-03 (Multi-tenancy): Refund/execução só afeta agendamentos da organização
correta; RLS intacta — Verificação: revisão adversarial.
RNF-04 (Modo Demo): Todo o fluxo (agendar com sinal, "pagar", cancelar com
"reembolso") funciona em modo demo sem chamadas externas — Verificação: testes.
RNF-05 (Custo/limite): Falha ao reembolsar não quebra o cancelamento (log + estado
para reprocesso manual); falha do e-mail não quebra a confirmação — Verificação:
teste unitário com erro simulado.
RNF-06 (Configuração): Chaves em env only (STRIPE_SECRET_KEY,
STRIPE_WEBHOOK_SECRET, STRIPE_PUBLISHABLE_KEY se necessário; RESEND_API_KEY para
e-mails reais); modo teste do Stripe suportado sem código extra — Verificação:
`vercel env ls` + inspeção (configuração das chaves é ação do usuário).

## Critérios de aceite (Definition of Done)
- [ ] Vitest verde cobrindo RF-01 a RF-06, RNF-02, RNF-04, RNF-05
- [ ] ESLint e build sem erros; migrations aplicadas no remoto (se houver)
- [ ] E2E em produção cobrindo: agendar com sinal (modo real Stripe de teste OU
      fallback sem Stripe), cancelar e ver estado no painel
- [ ] Revisão adversarial (wf-review) com foco em segurança convergida
- [ ] Instruções de configuração das chaves no README (usuário aplica os segredos)
- [ ] Textos novos em português claro

## Fora de escopo
- Pacotes/recorrência (Fase 4) e receita no painel de inteligência (Fase 3)
- Split de pagamento/marketplace, Pix/boleto (apenas cartão via Checkout)
- Alteração do modelo multi-tenant/RLS
- Integração de assinatura além do que já existe (plano Pro)

## Dependências e integrações
- `src/lib/stripe.ts`, `/api/webhooks/stripe` (estender casos)
- `createBookingAction` (fallback RF-04), `cancelBookingByTokenAction` +
  `cancel_appointment_by_token` (refund RF-01) + cancelamento pelo dono
- `appointments` (novas colunas: `payment_status`, `refund_id`/marca de reembolso;
  migration 16)
- `src/lib/email.ts` (e-mail pós-pagamento), `demo-store.ts` (RNF-04)
- Painel (`dashboard-client`, `queries`, `types`) para RF-05
- Env: chaves Stripe/Resend (usuário configura na Vercel)

## Perguntas abertas
— (Nenhuma. Política de reembolso decidida pelo usuário em 2026-12-17: reembolso
INTEGRAL em qualquer cancelamento antes do horário, automático, sem prazo mínimo.
Decisão DT-04.)
