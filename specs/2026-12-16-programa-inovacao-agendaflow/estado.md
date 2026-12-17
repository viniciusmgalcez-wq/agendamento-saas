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
