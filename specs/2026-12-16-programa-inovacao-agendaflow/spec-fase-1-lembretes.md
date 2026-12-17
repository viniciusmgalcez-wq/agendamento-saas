# Spec: Fase 1 — Lembretes anti-no-show (24h e 2h) com confirmação em 1 clique
Origem: brief.md de 2026-12-16 (Programa de Inovação AgendaFlow)

## Situação existente (levantada no código, não é requisito)
Já implementado: lembrete 24h (cron diário 11:00 UTC em `vercel.json` → `/api/cron/reminders`
→ RPC idempotente `claim_due_reminders` → e-mail Resend), e-mail de confirmação de
agendamento, página de autoatendimento `/agendamento/[token]` com cancelar/reagendar,
arquivo .ics. **Não implementado:** lembrete 2h antes, confirmação de presença
("Vou comparecer") e preferências de lembrete por organização.

## Histórias de usuário
1. Como **cliente final agendado**, quero receber um lembrete 24h e outro 2h antes do
   horário, para não esquecer do meu compromisso.
2. Como **cliente final agendado**, quero clicar em "Vou comparecer" direto do e-mail
   (sem login), para o profissional saber que aparecerei.
3. Como **cliente final agendado**, quero clicar em "Cancelar" direto do e-mail, para
   liberar meu horário sem precisar ligar para o negócio.
4. Como **dono do negócio**, quero ligar/desligar os lembretes e ver quantos clientes
   confirmaram presença, para reduzir faltas e me organizar melhor.

## Requisitos funcionais
RF-01: Todo agendamento confirmado com e-mail válido recebe um lembrete 24h antes e um
lembrete 2h antes do horário (horário local da organização exibido no e-mail) —
Verificação: teste unitário da janela de claim + E2E simulando agendamento e chamada
do endpoint de cron.
RF-02: O e-mail de lembrete tem botão "Vou comparecer" que marca a presença como
confirmada em 1 clique, sem login, usando o token do agendamento — Verificação:
E2E clicando o link e observando a confirmação na página de resultado e no banco.
RF-03: O e-mail de lembrete tem botão "Cancelar" que leva à página de gerenciamento
existente já pronta para cancelar (1 clique além do botão) — Verificação: E2E do
fluxo de cancelamento partindo do link do lembrete.
RF-04: A confirmação de presença (RF-02) fica registrada com data/hora e é exibida ao
dono do negócio no painel, junto do agendamento — Verificação: consulta no painel
após E2E de confirmação.
RF-05: O dono do negócio pode ativar/desativar lembretes por organização; desativado,
nenhum lembrete é enviado, mas o e-mail de confirmação de agendamento continua —
Verificação: teste unitário da regra + inspeção do painel.
RF-06: Agendamento cancelado ou remarcado não recebe lembretes pendentes; ao remarcar,
o ciclo de lembretes recomeça para a nova data — Verificação: teste unitário.
RF-07: Um agendamento nunca recebe o mesmo lembrete duas vezes, nem lembrete após o
horário passar — Verificação: teste unitário da RPC idempotente (padrão SKIP LOCKED
já existente, estendido ao lembrete de 2h).

## Requisitos não-funcionais
RNF-01 (Segurança): O endpoint de cron exige segredo (CRON_SECRET) quando configurado;
os links de confirmar/cancelar usam token de alta entropia e só agem sobre o próprio
agendamento — Verificação: teste de 401 sem segredo + teste de token inválido.
RNF-02 (Confiabilidade): Envio idempotente — duas execuções simultâneas do cron nunca
duplicam e-mail — Verificação: teste unitário com duas chamadas concorrentes da RPC.
RNF-03 (Multi-tenancy): Nenhum dado de outro negócio aparece em lembretes, links ou
painel; RLS existente não é afrouxada — Verificação: revisão adversarial + testes.
RNF-04 (Privacidade): Cancelamento de conta continua apagando dados de agendamentos;
lembretes não expõem dados de outros clientes — Verificação: testes de exclusão
existentes continuam passando.
RNF-05 (Acessibilidade/idioma): E-mails em português claro, legíveis no celular, com
contraste AA — Verificação: inspeção em cliente de e-mail (largura ≤ 600px).
RNF-06 (Custo/limites): Cron adequado à janela de 2h (frequência definida no plan);
falha de envio de um e-mail não interrompe os demais — Verificação: teste unitário
de loop com erro simulado.

## Critérios de aceite (Definition of Done)
- [ ] Vitest verde cobrindo RF-01, RF-05, RF-06, RF-07, RNF-01, RNF-02, RNF-06
- [ ] E2E Playwright em produção cobrindo RF-01 a RF-04 (agendar → lembretes → confirmar → cancelar)
- [ ] Painel exibe confirmações de presença (RF-04) e toggle de lembretes (RF-05)
- [ ] ESLint e build de produção sem erros
- [ ] Migrations aplicadas no Supabase remoto; deploy na Vercel concluído
- [ ] Revisão adversarial (wf-review) com foco em segurança convergida, sem bug de comportamento aberto
- [ ] Textos novos em português claro para público leigo

## Fora de escopo
- WhatsApp/SMS e notificações push (brief)
- Integração Google Calendar/Outlook (brief)
- Alterar o motor de slots ou o modelo RLS/multi-tenant (brief)
- Métricas agregadas de no-show e sugestões (Fase 3 do programa — aqui só o dado
  bruto de confirmação é registrado e exibido por agendamento)

## Dependências e integrações
- Tabela `appointments` (novas colunas: `reminder_2h_sent_at`, confirmação de presença)
- Tabela/colunas de preferências por organização (novas; `organizations` ou tabela própria)
- RPC `claim_due_reminders` (estensão para janela de 2h)
- `src/lib/email.ts` (novo template de lembrete com confirmar/cancelar)
- `/api/cron/reminders` + `vercel.json` (frequência)
- Página `/agendamento/[token]` (rota/ação de confirmação de presença)
- Resend (já configurado no projeto)

## Perguntas abertas
(nenhuma bloqueante — decisões de frequência de cron e forma de armazenar a
confirmação ficam para o wf-plan)
