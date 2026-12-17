Feature: programa-inovacao-agendaflow
Fase atual: 7 concluída (review APROVADO — ciclo convergido) — aguardando wf-finish
Última atualização: 2026-12-16
Próximo passo: wf-finish — decidir destino do branch (merge em main / PR / manter) e publicar em produção; depois Fase 2 do programa (Stripe)
Bloqueios: —
Riscos aceitos (review): F2 (job horário externo cron-job.org a configurar pelo usuário — instruções no README), F5 (sem retry de e-mail), F6 (cast sem índice na RPC), F7 (GET mutante, decisão DT-03)
Notas: branch feature/fase-1-lembretes (13 commits até 2518b3d, pushed); migrations 1-14 no remoto; Vitest 59/59 (commit limpo), ESLint/build limpos, E2E 4/4 (lembretes 2/2 + booking 2/2); ATENÇÃO: árvore de trabalho contém WIP não relacionado (feature sidebar, migration 15, untracked/modified) que não pertence a esta fase — não commitado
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
