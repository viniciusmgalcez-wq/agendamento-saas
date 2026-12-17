Feature: programa-inovacao-agendaflow
Fase atual: Fase 2 (Pagamento online Stripe) — fase 7/8 CONCLUÍDA: review convergiu na rodada 2 (APROVADO COM RESSALVAS, Low restantes aceitos)
Última atualização: 2026-12-17
Próximo passo: wf-finish — destino do branch e deploy de produção dependem de aprovação explícita do usuário; E2E de produção da Fase 2 só após deploy
Bloqueios: — (aguardando usuário: aprovar merge/push/deploy)
Riscos aceitos F2: corrida pagamento×liberação de hold e falha do Checkout com Stripe configurado (pré-existentes, review #5/#6) — candidatos a fase futura; E2E de refund/badge não existe (webhook exige Stripe real)
Riscos aceitos: F2 (job horário cron-job.org a configurar pelo usuário — README), F5 (sem retry), F6 (cast sem índice), F7 (GET mutante, DT-03)
Retro: fast-forward puxou commit de outra sessão — validar commits esperados antes de mergear; E2E do cron agora existe; Vercel não auto-deploya push (usar `npx vercel deploy --prod` ou religar integração Git)
Obs: produção atual (fptgcxv2y) inclui Fase 1 + feature sidebar do usuário (5dc4c22); main 26f679e difere só em specs de teste
Bloqueios: —
Retro: —

## Debug 2026-12-16 (wf-debug): E2E login demo falhando em produção
- Sintoma: e2e/booking.spec.ts:36 falha — getByText("Clínica Aurora").first() resolve para span lg:hidden do header mobile.
- Evidência: passa em 791aa85, ff76af6, 72d7575, c3fed56, 0284b21 (5/5 commits testados em worktrees limpos); falha 5/5 em c434d8b (main).
- Causa-raiz: commit 5dc4c22 "feat(sidebar)" (WIP do usuário, de outra sessão) entrou no branch da fase antes do merge fast-forward; o novo layout move o nome da organização para a sidebar desktop, quebrando o seletor do E2E. NÃO é regressão da Fase 1.
- Ação: escalado ao usuário (workstream dele). Fase 1 íntegra até 0284b21; main/produção atual = Fase 1 + sidebar.

## Fase 8 (wf-finish) — 2026-12-17
- Validação final: Vitest 59/59 (commit limpo), ESLint 0, build 0, E2E 4/4 em produção.
- Destino: merge fast-forward em main (0da0865) + push; produção Vercel ativa (fptgcxv2y = Fase 1 + sidebar do usuário; commits posteriores só alteram specs de teste).
- Debug (wf-debug): E2E login demo — veredito VERIFICADO; causa = refactor da sidebar (WIP do usuário commitado em 5dc4c22), não a Fase 1; correção apenas de seletores do E2E (ef587dd, 0da0865).
- Limpeza: worktrees de debug removidos; servidores locais parados; WIP sidebar do usuário intocado na árvore (dashboard-sidebar.tsx modificado, não commitado).
- Retro: (1) o merge fast-forward puxou commit de outra sessão que entrou no branch da fase — validar `git log origin/main..HEAD` contra commits esperados antes de mergear; (2) faltava E2E do cron no ambiente de validação original — agora existe (E2E_CRON_SECRET); (3) nenhum ajuste de skill necessário — mas a integração Git da Vercel não dispara deploy automático: deploys de produção exigem `npx vercel deploy --prod` (ou religar a integração).
- Candidatos a decisão (orchestration:capri-decisoes): DT-02 (cron horário via agendador externo no Hobby), DT-03 (confirmação por GET com token, risco de prefetch aceito), ciclo de lembretes resetado em cancelar/remarcar (migration 12).
