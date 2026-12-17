# Constitution — AgendaFlow (agendamento-saas)
Versão: 1.0 (2026-12-16) | Criada com o usuário no wf-plan do Programa de Inovação.
Toda fase do pipeline trata este documento como lei. Mudança só via decisão
registrada (orchestration:capri-decisoes).

1. **Stack imutável**: Next.js App Router + TypeScript, Tailwind + shadcn/ui, Supabase (Postgres + RLS, migrations via CLI), Resend, Vitest + Playwright, deploy Vercel. Nova dependência só com justificativa no plan.
2. **Multi-tenancy é intocável**: toda query respeita `owner_id`/RLS; nunca afrouxar policies; RPCs `SECURITY DEFINER` sempre com `search_path` fixo e `REVOKE ... FROM PUBLIC` + grants explícitos.
3. **Toda entrada pública é validada**: Server Actions com Zod (`src/lib/validations.ts`), rate limit nas rotas por token, `escapeHtml` em todo HTML de e-mail; segredos só via env (nunca em código).
4. **Datas em UTC no banco**; timezone da organização apenas na apresentação.
5. **Testes antes do fim de fase**: Vitest para lógica pura, Playwright E2E em produção antes de fechar qualquer fase; suite vermelha bloqueia commit final.
6. **Modo Demo sempre em paridade**: toda ação pública funciona com `isSupabaseConfigured() === false` via `demo-store.ts`.
7. **Português leigo na UI**: textos visíveis para donos de negócio e clientes finais, sem jargão técnico; commits no padrão convencional existente (`feat:`, `fix:`, `copy:`).
8. **Migrations são imutáveis**: migrations aplicadas nunca são editadas; correções = nova migration sequencial `202612160000NN_descricao.sql`.
9. **Merge, push e deploy só com aprovação explícita do usuário** (regra permanente).
