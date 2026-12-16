-- =============================================================================
-- Migration 5: Idempotent Reminders (SKIP LOCKED) & Outbound Organization Webhooks
-- =============================================================================

-- 1. Idempotency column for 24h appointment reminders
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS reminder_24h_sent_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_appointments_due_reminders
  ON public.appointments(starts_at)
  WHERE status = 'confirmed' AND reminder_24h_sent_at IS NULL;

-- Atomic claim function using FOR UPDATE SKIP LOCKED (prevents duplicate sends
-- if two cron invocations overlap)
CREATE OR REPLACE FUNCTION public.claim_due_reminders(
  p_window_hours integer DEFAULT 24,
  p_limit integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claimed jsonb;
BEGIN
  WITH due AS (
    SELECT a.id
    FROM public.appointments a
    WHERE a.status = 'confirmed'
      AND a.reminder_24h_sent_at IS NULL
      AND a.starts_at > now()
      AND a.starts_at <= now() + make_interval(hours => p_window_hours)
    ORDER BY a.starts_at ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  ),
  updated AS (
    UPDATE public.appointments a
    SET reminder_24h_sent_at = now()
    FROM due
    WHERE a.id = due.id
    RETURNING a.*
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', u.id,
        'cancellation_token', u.cancellation_token,
        'customer_name', u.customer_name,
        'customer_email', u.customer_email,
        'starts_at', u.starts_at,
        'service_name', s.name,
        'organization_name', o.name,
        'organization_timezone', o.timezone
      )
    ),
    '[]'::jsonb
  )
  INTO v_claimed
  FROM updated u
  INNER JOIN public.services s ON s.id = u.service_id
  INNER JOIN public.organizations o ON o.id = u.organization_id;

  RETURN v_claimed;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_reminders(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_due_reminders(integer, integer) TO service_role;

-- 2. Outbound Organization Webhooks
CREATE TABLE IF NOT EXISTS public.organization_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  url text NOT NULL CHECK (url ~* '^https?://'),
  secret text NOT NULL CHECK (char_length(secret) >= 16),
  events text[] NOT NULL DEFAULT ARRAY['appointment.created', 'appointment.rescheduled', 'appointment.cancelled'],
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_org_webhooks_org_active
  ON public.organization_webhooks(organization_id, active);

ALTER TABLE public.organization_webhooks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_webhooks_owner_all" ON public.organization_webhooks
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

-- 3. Webhook Delivery Logs
CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id uuid NOT NULL REFERENCES public.organization_webhooks(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  response_status integer,
  response_body text,
  success boolean NOT NULL DEFAULT false,
  delivered_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_org_time
  ON public.webhook_deliveries(organization_id, delivered_at DESC);

ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "webhook_deliveries_owner_select" ON public.webhook_deliveries
  FOR SELECT TO authenticated
  USING (public.is_org_owner(organization_id));
