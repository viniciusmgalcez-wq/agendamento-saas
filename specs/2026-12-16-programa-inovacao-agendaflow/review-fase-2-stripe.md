# Review: Fase 2 — Pagamento online (Stripe)
Data: 2026-12-17 | Veredito: APROVADO COM RESSALVAS (1ª rodada — não convergiu; correções T-R01..T-R04)

Revisor adversarial independente (subagente sem acesso à implementação).
Provas executadas pelo revisor: Vitest 93/93, tsc 0 erros, Playwright 4 pass +
1 skip pré-existente; corpo da RPC da migration 17 comparado linha a linha com
a migration 07 (única divergência: interval 15→30 min).

## Critérios de aceite
| Critério (spec) | Status | Evidência (arquivo:linha ou comando) |
|---|---|---|
| RF-01 (refund no cancel cliente/dono) | OK | booking.ts:362-393; dashboard.ts:411-452; claim condicional stripe.ts:83-98 |
| RF-02 (sem refund em completed) | FALHA server-side | achado #1: dashboard.ts:396-406 update incondicional; guard morto stripe.ts:69-72 |
| RF-03 (e-mail pós-pagamento idempotente) | OK | route.ts:65-77 (transição) + 95-119 (sent_at); webhook-payment.test.ts:181-200 |
| RF-04 (fallback sem Stripe) | OK | booking.ts:159; booking-flow.tsx:359-371; E2E demo |
| RF-05 (badge leigo) | OK com ruído | payment-badge.ts:19-31; achado #4 (badge duplicado) |
| RF-06 (hold 30 min mantido) | OK | migration 17 (diff prova 1 linha); release intacta 06:64-82 |
| RF-07 (texto leigo) | OK | labels + aviso |
| RNF-01 (segurança) | OK | route.ts:27-35 assinatura; refund server-side |
| RNF-02 (idempotência) | OK | stripe.ts:83-98; route.ts:65-77 |
| RNF-03 (tenancy) | PARCIAL | painel OK (dashboard.ts:432-437); token path sem org filter — achado #3 |
| RNF-04 (demo parity) | DIVERGE | achado #2: demo cancela pending_payment, produção não |
| RNF-05 (falha não quebra) | OK | try/catch em ambos callers; refundDeposit nunca lança |
| RNF-06 (env only) | OK | scan do diff sem segredos |

## Achados
| # | Severidade | Achado | Onde | Sugestão |
|---|---|---|---|---|
| 1 | Major | RF-02 não enforced no servidor no cancel pelo dono: update incondicional lê status pós-update; guard de completed inalcançável; no_show não tratado; teste valida cenário errado | dashboard.ts:396-406, 432-438; stripe.ts:69-72; dashboard-refund.test.ts:247-262 | update condicional .eq("status","confirmed") com returning; refund só se linha veio; incluir no_show no guard; corrigir teste; réplica demo |
| 2 | Minor | Paridade demo/produção: demo cancela pending_payment por token, RPC de produção só cancela confirmed | demo-store.ts:584-589 vs migration 12:134-142 | Alinhar demo à produção (só confirmed) — opção mínima, sem migration |
| 3 | Minor | Busca do payment row no caminho token sem filtro organization_id explícito | booking.ts:373-377 | Adicionar .eq("organization_id", …) usando beforeCancel.organization_slug (booking.ts:359-362) |
| 4 | Minor | Badge "Aguardando sinal" duplicado (status + pagamento) | dashboard-client.tsx:736-738; payment-badge.ts:21-22 | getPaymentBadge retorna null para pending_payment (status badge já cobre) |
| 5 | Minor (pré-existente) | Corrida pagamento×liberação de hold: webhook casa 0 linhas → dinheiro capturado sem reembolso | route.ts:65-77 | Em 0 rows com paymentIntentId: refund idempotente antes de responder — RISCO ACEITO nesta fase (pré-existente, janela estreita) |
| 6 | Minor (pré-existente) | Falha do Checkout com Stripe configurado deixa hold órfão; session.url nula envia e-mail indevido | booking.ts:191-246 | try/catch com fallback "pago no local" — RISCO ACEITO nesta fase (pré-existente) |
| 7 | Observação | WIP não commitado em dashboard-sidebar.tsx (fora do escopo) | git status | Não commitar junto com a fase |

## Riscos assumidos
- #5 e #6 são comportamentos pré-existentes à fase (não regressões); correção
  proposta no review fica como candidato para fase futura — decisão do usuário.
- E2E de refund/badge não existe (webhook exige Stripe real); cobertura
  unitária comportamental nos caminhos críticos.
- Exposição do achado #1 limitada a dono autenticado forjando a action (UI não
  oferece a transição) — ainda assim será corrigido antes do merge.

## Correções derivadas
T-R01, T-R02, T-R03, T-R04 (ver tasks-fase-2-stripe.md)

## Rodada 2 (incremental, correções T-R01..T-R04) — 2026-12-17
Veredito do revisor independente: APROVADO COM RESSALVAS — todas as correções
fecham os furos da 1ª rodada; achados restantes todos Low/Info:
1. Low: fallback fail-open do guard de organização no refund por token →
   CORRIGIDO inline (fail-closed, commit 9e2669f): sem org resolvida, refund é
   pulado com log em vez de buscar por token apenas.
2. Low: deriva de paridade demo no gate de transição → CORRIGIDO inline
   (9e2669f): updateDemoAppointmentStatus só efetiva transições a partir de
   'confirmed' (espelho do update condicional de produção); testes ajustados.
3. Low: teste do T-R03 estrutural (asserção de filtros) + ruído de stderr no
   mock → ACEITO (asserção de filtro é adequada para este guard; sem
   comportamento em risco).
4. Info: lookup de org duplicada no bloco de waitlist → ACEITO (cosmético).

## Convergência
CONVERGIU na rodada 2: sem achados bloqueio/major/major-gerando-task;
ressalvas Low restantes (#3, #4) registradas como riscos assumidos.
Validação final: Vitest 98/98, tsc 0, ESLint 0, E2E local 4/4 (+1 skip esperado).
