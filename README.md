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

## Configurar pagamentos (Stripe) e e-mails reais

Por padrão, o sistema funciona sem nenhuma chave externa (Modo Demo): o sinal vira "pagar no local" e os e-mails ficam registrados apenas no log. Para ativar o pagamento online do sinal e o envio real de e-mails, configure as variáveis abaixo na Vercel (Settings → Environment Variables), **nesta ordem**:

1. **`STRIPE_SECRET_KEY`** (começa com `sk_...`): destrava o Checkout do sinal. Com ela, agendamentos de serviços que pedem sinal passam a abrir a página de pagamento do Stripe antes de confirmar.
2. **`STRIPE_WEBHOOK_SECRET`** (começa com `whsec_...`): destrava a validação do webhook do Stripe, ou seja, a confirmação automática de que o pagamento realmente aconteceu (e a liberação do horário se o checkout expirar).
3. **`RESEND_API_KEY`** (começa com `re_...`): destrava o envio real de e-mails (confirmação de agendamento, lembretes e avisos) pelo Resend, em vez de apenas registrar no log.

### Passo a passo resumido (Stripe)

1. Crie uma conta em [stripe.com](https://stripe.com) (o modo de teste já vem ativado).
2. No painel, vá em *Developers → API keys* e copie a **Secret key** de teste (`sk_test_...`) para a variável `STRIPE_SECRET_KEY` na Vercel.
3. Ainda em *Developers*, abra **Webhooks** e clique em *Add endpoint*:
   - **URL do endpoint**: `https://<dominio>/api/webhooks/stripe` (substitua `<dominio>` pelo seu domínio de produção, ex.: `seuapp.vercel.app`).
   - **Eventos**: selecione `checkout.session.completed` (pagamento confirmado) e `checkout.session.expired` (checkout expirado e horário liberado).
4. Crie o endpoint, clique nele e copie o **Signing secret** (`whsec_...`) para a variável `STRIPE_WEBHOOK_SECRET` na Vercel.
5. Feito isso, faça um **redeploy** da aplicação na Vercel para que as novas variáveis entrem em vigor.

> **Sem as chaves, nada quebra:** o cliente agenda normalmente, recebe o aviso de que o sinal será pago no local no dia do atendimento, e os e-mails continuam sendo gerados apenas no log do servidor.

## Lembretes automáticos (plano gratuito)

No plano gratuito (Vercel Hobby), o cron diário da Vercel (`0 11 * * *`, ver `vercel.json`) dispara o endpoint de lembretes uma vez ao dia — ele funciona como **rede de segurança**. Para que os lembretes de 24h e 2h cheguem nos horários certos, crie um job horário no [cron-job.org](https://cron-job.org):

1. Crie uma conta e adicione um novo cronjob com frequência **horária**.
2. URL: `https://<dominio>/api/cron/reminders` (substitua `<dominio>` pelo seu domínio de produção).
3. Em *Advanced → Headers*, adicione: `Authorization: Bearer <CRON_SECRET>` (o mesmo valor de `CRON_SECRET` configurado na Vercel).
4. Salve e ative o job.

O endpoint é idempotente (claim via PostgreSQL `FOR UPDATE SKIP LOCKED`), então execução em conjunto com o cron diário da Vercel nunca envia e-mails duplicados.

## Testes

```bash
# Testes unitários da lógica de cálculo de slots (Vitest)
npm test

# Testes E2E do fluxo de agendamento e login demo (Playwright)
npm run test:e2e
```
