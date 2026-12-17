-- =============================================================================
-- Migration 16: payment refund and confirmation email tracking columns
-- =============================================================================
-- Fase 2 (Stripe): T-01 adds payment/refund/email bookkeeping to appointments.
-- stripe_payment_intent_id links the row to its Stripe PaymentIntent;
-- refunded_at marks completed refunds; confirmation_email_sent_at provides
-- idempotency for the booking confirmation email. All columns are additive
-- and nullable (existing rows are untouched, migrations are immutable per
-- constitution). Datas em UTC no banco (timestamptz).

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS refunded_at timestamptz;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS confirmation_email_sent_at timestamptz;

-- Partial index: queries over refunded appointments only hit non-null rows.
CREATE INDEX IF NOT EXISTS appointments_refunded_at_idx
  ON public.appointments (refunded_at)
  WHERE refunded_at IS NOT NULL;
