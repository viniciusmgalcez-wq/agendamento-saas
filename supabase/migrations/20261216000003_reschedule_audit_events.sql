-- =============================================================================
-- Migration 3: Appointment Audit Log (Timeline) & Atomic Rescheduling RPC
-- =============================================================================

-- 1. Appointment Audit Events Table
CREATE TABLE IF NOT EXISTS public.appointment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (
    event_type IN ('created', 'rescheduled', 'cancelled', 'completed')
  ),
  actor text NOT NULL DEFAULT 'system' CHECK (
    actor IN ('customer', 'owner', 'system')
  ),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_appointment_events_org_created
  ON public.appointment_events(organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_appointment_events_apt
  ON public.appointment_events(appointment_id, created_at DESC);

ALTER TABLE public.appointment_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "appointment_events_owner_select" ON public.appointment_events
  FOR SELECT TO authenticated
  USING (public.is_org_owner(organization_id));

-- 2. Automatic Audit Trigger on appointments
CREATE OR REPLACE FUNCTION public.log_appointment_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor text;
BEGIN
  v_actor := CASE WHEN auth.uid() IS NOT NULL THEN 'owner' ELSE 'customer' END;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.appointment_events (
      appointment_id,
      organization_id,
      event_type,
      actor,
      metadata
    ) VALUES (
      NEW.id,
      NEW.organization_id,
      'created',
      v_actor,
      jsonb_build_object(
        'customer_name', NEW.customer_name,
        'starts_at', NEW.starts_at,
        'ends_at', NEW.ends_at
      )
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.starts_at IS DISTINCT FROM OLD.starts_at OR NEW.ends_at IS DISTINCT FROM OLD.ends_at THEN
      INSERT INTO public.appointment_events (
        appointment_id,
        organization_id,
        event_type,
        actor,
        metadata
      ) VALUES (
        NEW.id,
        NEW.organization_id,
        'rescheduled',
        v_actor,
        jsonb_build_object(
          'customer_name', NEW.customer_name,
          'previous_starts_at', OLD.starts_at,
          'new_starts_at', NEW.starts_at
        )
      );
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('cancelled', 'completed') THEN
      INSERT INTO public.appointment_events (
        appointment_id,
        organization_id,
        event_type,
        actor,
        metadata
      ) VALUES (
        NEW.id,
        NEW.organization_id,
        NEW.status,
        v_actor,
        jsonb_build_object(
          'customer_name', NEW.customer_name,
          'starts_at', NEW.starts_at
        )
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_appointments_audit ON public.appointments;
CREATE TRIGGER trg_appointments_audit
  AFTER INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.log_appointment_audit();

-- 3. Atomic Reschedule RPC (protected by EXCLUDE USING gist)
-- If the new slot overlaps another non-cancelled appointment, PostgreSQL raises
-- SQLSTATE 23P01 and automatically rolls back, keeping the original slot intact.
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
      ends_at = v_new_ends_at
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
