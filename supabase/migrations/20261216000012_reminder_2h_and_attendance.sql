-- =============================================================================
-- Migration 12: 2h reminders, attendance confirmation and reminder-cycle reset
-- =============================================================================

-- 1. New columns: 2h reminder idempotency + customer attendance confirmation
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS reminder_2h_sent_at timestamptz;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS customer_confirmed_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_appointments_due_reminders_2h
  ON public.appointments(starts_at)
  WHERE status = 'confirmed' AND reminder_2h_sent_at IS NULL;

-- 2. Organization-level reminder toggle
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS reminders_enabled boolean NOT NULL DEFAULT true;

-- 3. Claim due reminders for BOTH windows (24h and 2h) in a single pass.
--    Same signature and per-item shape as before, now returning {"h24": [...], "h2": [...]}.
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
  v_claimed_h24 jsonb;
  v_claimed_h2 jsonb;
BEGIN
  -- 24h window claim
  WITH due AS (
    SELECT a.id
    FROM public.appointments a
    INNER JOIN public.organizations o ON o.id = a.organization_id
    WHERE a.status = 'confirmed'
      AND a.reminder_24h_sent_at IS NULL
      AND o.reminders_enabled = true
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
  INTO v_claimed_h24
  FROM updated u
  INNER JOIN public.services s ON s.id = u.service_id
  INNER JOIN public.organizations o ON o.id = u.organization_id;

  -- 2h window claim (fixed 2-hour window, independent idempotency column)
  WITH due AS (
    SELECT a.id
    FROM public.appointments a
    INNER JOIN public.organizations o ON o.id = a.organization_id
    WHERE a.status = 'confirmed'
      AND a.reminder_2h_sent_at IS NULL
      AND o.reminders_enabled = true
      AND a.starts_at > now()
      AND a.starts_at <= now() + make_interval(hours => 2)
    ORDER BY a.starts_at ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  ),
  updated AS (
    UPDATE public.appointments a
    SET reminder_2h_sent_at = now()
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
  INTO v_claimed_h2
  FROM updated u
  INNER JOIN public.services s ON s.id = u.service_id
  INNER JOIN public.organizations o ON o.id = u.organization_id;

  RETURN jsonb_build_object('h24', v_claimed_h24, 'h2', v_claimed_h2);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_reminders(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_due_reminders(integer, integer) TO service_role;

-- 4. Reset reminder cycle on successful cancellation
CREATE OR REPLACE FUNCTION public.cancel_appointment_by_token(p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated public.appointments%ROWTYPE;
BEGIN
  UPDATE public.appointments
  SET status = 'cancelled',
      reminder_24h_sent_at = NULL,
      reminder_2h_sent_at = NULL,
      customer_confirmed_at = NULL
  WHERE cancellation_token = p_token
    AND status = 'confirmed'
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_updated.id,
    'status', v_updated.status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_appointment_by_token(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_appointment_by_token(uuid) TO anon, authenticated;

-- 5. Reset reminder cycle on successful reschedule
CREATE OR REPLACE FUNCTION public.reschedule_appointment_by_token(
  p_token uuid,
  p_new_starts_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_apt public.appointments%ROWTYPE;
  v_service public.services%ROWTYPE;
  v_new_ends_at timestamptz;
BEGIN
  IF p_new_starts_at <= now() THEN
    RAISE EXCEPTION 'Cannot reschedule to a past time'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_apt
  FROM public.appointments
  WHERE cancellation_token = p_token
    AND status = 'confirmed'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Confirmed appointment not found for token'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_service
  FROM public.services
  WHERE id = v_apt.service_id;

  v_new_ends_at := p_new_starts_at + make_interval(
    mins => (v_service.duration_minutes + COALESCE(v_service.buffer_minutes, 0))
  );

  UPDATE public.appointments
  SET starts_at = p_new_starts_at,
      ends_at = v_new_ends_at,
      reminder_24h_sent_at = NULL,
      reminder_2h_sent_at = NULL,
      customer_confirmed_at = NULL
  WHERE id = v_apt.id
  RETURNING * INTO v_apt;

  RETURN jsonb_build_object(
    'id', v_apt.id,
    'starts_at', v_apt.starts_at,
    'ends_at', v_apt.ends_at,
    'status', v_apt.status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reschedule_appointment_by_token(uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reschedule_appointment_by_token(uuid, timestamptz) TO anon, authenticated;

-- 6. Public attendance confirmation (idempotent; token compared as text so an
--    invalid token returns NULL instead of raising a cast error)
CREATE OR REPLACE FUNCTION public.confirm_appointment_attendance(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated public.appointments%ROWTYPE;
BEGIN
  UPDATE public.appointments
  SET customer_confirmed_at = COALESCE(customer_confirmed_at, now())
  WHERE cancellation_token::text = p_token
    AND status = 'confirmed'
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_updated.id,
    'customer_confirmed_at', v_updated.customer_confirmed_at,
    'status', v_updated.status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_appointment_attendance(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_appointment_attendance(text) TO anon, authenticated;
