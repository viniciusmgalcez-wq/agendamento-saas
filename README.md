# AgendaFlow — SaaS de Agendamento Multi-tenant

Plataforma de agendamento online construída com **Next.js App Router (TypeScript)**, **Supabase (PostgreSQL + RLS + RPCs)**, **Tailwind CSS**, **React Hook Form + Zod**, **date-fns**, **Stripe** e **Resend**.

## Destaques de Arquitetura

1. **Isolamento Multi-tenant com RLS**: todas as tabelas (`organizations`, `services`, `availability_rules`, `appointments`) possuem políticas de Row Level Security vinculadas ao `owner_id = auth.uid()`.
2. **Leitura Pública Zero-PII (`SECURITY DEFINER`)**: visitantes anônimos em `/agendar/[slug]` nunca fazem `SELECT` em `appointments`. A RPC `get_busy_slots(p_org_slug, p_from, p_to)` retorna apenas os intervalos `(starts_at, ends_at)` ocupados.
3. **Prevenção Atômica de Double-Booking no PostgreSQL**: a tabela `appointments` usa `EXCLUDE USING gist (organization_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status <> 'cancelled')`, impedindo sobreposição mesmo sob requisições concorrentes.
4. **UTC no Banco + Conversão de Fuso no Front**: todos os horários são persistidos em `timestamptz` (UTC) e convertidos para o fuso IANA da organização com `date-fns` + `@date-fns/tz`.
5. **Login Demo em 1 Clique**: funciona imediatamente sem chaves externas (Modo Demo local) e também com conta seeded no Supabase.

## Como Rodar Localmente

```bash
npm install
npm run dev
```

Acesse:
- Landing: `http://localhost:3000`
- Página pública de agendamento: `http://localhost:3000/agendar/clinica-aurora`
- Login (com botão **Entrar como Demo**): `http://localhost:3000/login`

## Configurar Supabase, Stripe e Resend

1. Copie `.env.example` para `.env.local` e preencha suas credenciais.
2. Aplique a migration em `supabase/migrations/20261216000001_initial_schema.sql` (via `supabase db push` ou SQL Editor).
3. Opcionalmente rode `supabase/seed.sql` para criar a organização demo `clinica-aurora`.

## Testes

```bash
# Testes unitários da lógica de cálculo de slots (Vitest)
npm test

# Testes E2E do fluxo de agendamento e login demo (Playwright)
npm run test:e2e
```
