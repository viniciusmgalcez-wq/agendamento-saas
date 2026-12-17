# Brief: Programa de Inovação AgendaFlow (4 features em fases + segurança transversal)
Data: 2026-12-16 | Autor: usuário + agente

## Problema
O AgendaFlow já resolve o agendamento básico (página pública, pausas, white-label,
LGPD, webhooks, lista de espera, round-robin, logout e exclusão de conta), mas não
ajuda o dono do negócio a **reduzir faltas, receber antes do atendimento, entender
sua agenda ou vender retornos** — as quatro dores que separam uma agenda de uma
ferramenta de receita. Além disso, o crescimento de funcionalidades nunca passou por
uma revisão adversarial de segurança; o usuário quer que todo código novo (e o
existente) seja testado contra bugs e falhas.

## Sucesso
- Cliente final recebe lembrete automático antes do horário e confirma/cancela em 1 clique; no-show cai (medido por taxa de faltas no painel).
- Profissional cobra sinal/sessão via Stripe no ato do agendamento e recebe reembolso automático no cancelamento.
- Dono do negócio abre o painel e vê taxa de no-show, horários de pico e sugestões acionáveis em linguagem leiga.
- Cliente consegue comprar/agendar pacotes de sessões com créditos controlados automaticamente.
- Cada fase entrega com: Vitest verde, ESLint/build limpos, E2E em produção, e revisão adversarial cobrindo segurança (RLS/multi-tenancy, abuso da página pública, rate limiting, validação de Server Actions, headers).

## Escopo
Inclui (ordem proposta, 1 ciclo de pipeline por fase):
1. **Lembretes anti-no-show** — e-mails automáticos (Resend) 24h e 2h antes + link de confirmar/cancelar reaproveitando o manage-booking existente.
2. **Pagamento online (Stripe)** — Stripe Checkout no fluxo de agendamento para sinal/sessão + webhook + reembolso no cancelamento.
3. **Inteligência de agenda** — métricas (no-show, picos, receita estimada) + sugestões automáticas em texto leigo.
4. **Pacotes e recorrência** — venda de pacotes de sessões com créditos e agendamento em série de retornos.
Não inclui:
- WhatsApp/SMS (e-mail via Resend apenas, nesta rodada).
- Aplicativo nativo / PWA push.
- Integrações com Google Calendar/Outlook.
- Alteração do motor de slots e do modelo multi-tenant/RLS existente (exceto o mínimo exigido por cada fase, documentado na spec).

## Restrições
- Stack fixa: Next.js App Router + TypeScript, Tailwind + shadcn/ui, Supabase (migrations via CLI, RLS), Resend, Vitest + Playwright, deploy Vercel.
- Textos sempre em português claro para público leigo (padrão já adotado no projeto).
- Segurança: cada fase passa pelo wf-review com foco adversarial em segurança; falhas de comportamento viram wf-debug.
- Qualidade primeiro: sem prazo — gates de aprovação do usuário entre fases.
- Merge/push só com aprovação explícita (regra permanente do usuário).

## Riscos
| Risco | Probabilidade | Mitigação |
|---|---|---|
| Lembretes exigirem job agendado (cron) que a Vercel cobra/limita | Média | Usar Vercel Cron ou disparo lazy no carregamento da página pública; decidir na spec |
| Stripe exige chaves reais e modo teste; webhook precisa de segredo na Vercel | Alta | Fase 2 começa em modo teste; env vars documentadas; fallback "pagamento no local" |
| 4 features em sequência viram bola de neve no mesmo branch | Média | 1 ciclo de pipeline por fase, branch próprio, merge aprovado entre fases |
| Métricas vazias para contas novas (cold start) | Alta | Texto de estado vazio orientado a ação, não gráfico vazio |
| Pacotes complicam o modelo de agendamentos existente | Média | Migration isolada; créditos como entidade própria, não flag em appointments |

## Decisões de alinhamento
- Usuário escolheu **as 4 direções** (lembretes, Stripe, inteligência, pacotes) — estruturadas como programa em fases, não como uma mega-feature.
- Segurança **junto com a feature**: revisão adversarial de segurança dentro do ciclo de cada fase, sem auditoria separada antes.
- **Sem prazo; qualidade primeiro** — gates de aprovação a cada fase.
- Ordem 1→4 é proposta do agente (maior dor de negócio primeiro, Stripe prepara terreno para pacotes); usuário pode reordenar na aprovação do brief.

## Léxico
| Termo | Signado acordado nesta conversa |
|---|---|
| No-show | Cliente que não aparece no horário agendado sem cancelar |
| Lembrete | E-mail automático enviado 24h e 2h antes do horário, com confirmar/cancelar em 1 clique |
| Sinal | Valor pago antecipadamente via Stripe para segurar o horário (campo "Sinal antecipado (R$)" já existe no painel) |
| Pacote | Conjunto pré-pago de N sessões; cada agendamento consome 1 crédito |
| Crédito | Unidade restante de um pacote, vinculada ao cliente final |
| Inteligência de agenda | Painel de métricas + sugestões automáticas em texto leigo |
| Fase | Um ciclo completo do pipeline (brief já fechado → spec → … → finish) dentro deste programa |
