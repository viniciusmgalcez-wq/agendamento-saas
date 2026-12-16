-- =============================================================================
-- Migration 2: Availability Overrides, Service Buffers & Self-Service Token
-- =============================================================================

-- 1. Add buffer_minutes to services (breathing room after each appointment)
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS buffer_minutes integer NOT NULL DEFAULT 0
  CHECK (buffer_minutes >= 0 AND buffer_minutes <= 120);

-- 2. Add cancellation_token to appointments for secure self-service links
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS cancellation_token uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_cancellation_token
  ON public.appointments(cancellation_token);

-- 3. Availability Overrides (holidays, vacations, or custom hours for a specific date)
CREATE TABLE IF NOT EXISTS public.availability_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  override_date date NOT NULL,
  is_blocked boolean NOT NULL DEFAULT true,
  start_time time,
  end_time time,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT unique_org_override_date UNIQUE (organization_id, override_date),
  CONSTRAINT valid_override_window CHECK (
    is_blocked = true
    OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
  )
);

CREATE INDEX IF NOT EXISTS idx_overrides_org_date
  ON public.availability_overrides(organization_id, override_date);

ALTER TABLE public.availability_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "overrides_owner_all" ON public.availability_overrides
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

-- 4. Update get_public_organization to include buffer_minutes and upcoming overrides
CREATE OR REPLACE FUNCTION public.get_public_organization(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_services jsonb;
  v_rules jsonb;
  v_overrides jsonb;
BEGIN
  SELECT * INTO v_org
  FROM public.organizations
  WHERE slug = p_slug;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'description', s.description,
        'duration_minutes', s.duration_minutes,
        'buffer_minutes', s.buffer_minutes,
        'price_cents', s.price_cents
      )
      ORDER BY s.price_cents ASC, s.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_services
  FROM public.services s
  WHERE s.organization_id = v_org.id
    AND s.active = true;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'day_of_week', r.day_of_week,
        'start_time', to_char(r.start_time, 'HH24:MI'),
        'end_time', to_char(r.end_time, 'HH24:MI'),
        'enabled', r.enabled
      )
      ORDER BY r.day_of_week ASC
    ),
    '[]'::jsonb
  )
  INTO v_rules
  FROM public.availability_rules r
  WHERE r.organization_id = v_org.id
    AND r.enabled = true;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ov.id,
        'override_date', to_char(ov.override_date, 'YYYY-MM-DD'),
        'is_blocked', ov.is_blocked,
        'start_time', CASE WHEN ov.start_time IS NOT NULL THEN to_char(ov.start_time, 'HH24:MI') ELSE NULL END,
        'end_time', CASE WHEN ov.end_time IS NOT NULL THEN to_char(ov.end_time, 'HH24:MI') ELSE NULL END,
        'reason', ov.reason
      )
      ORDER BY ov.override_date ASC
    ),
    '[]'::jsonb
  )
  INTO v_overrides
  FROM public.availability_overrides ov
  WHERE ov.organization_id = v_org.id
    AND ov.override_date >= (current_date - interval '1 day');

  RETURN jsonb_build_object(
    'id', v_org.id,
    'name', v_org.name,
    'slug', v_org.slug,
    'description', v_org.description,
    'timezone', v_org.timezone,
    'services', v_services,
    'availability_rules', v_rules,
    'availability_overrides', v_overrides
  );
END;
$$;

-- 5. Update create_public_appointment to include buffer_minutes in ends_at and return cancellation_token
CREATE OR REPLACE FUNCTION public.create_public_appointment(
  p_org_slug text,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_service public.services%ROWTYPE;
  v_ends_at timestamptz;
  v_appointment public.appointments%ROWTYPE;
BEGIN
  IF p_starts_at <= now() THEN
    RAISE EXCEPTION 'Cannot schedule an appointment in the past'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_org
  FROM public.organizations
  WHERE slug = p_org_slug;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_service
  FROM public.services
  WHERE id = p_service_id
    AND organization_id = v_org.id
    AND active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service not found or inactive'
      USING ERRCODE = 'P0002';
  END IF;

  v_ends_at := p_starts_at + make_interval(mins => (v_service.duration_minutes + v_service.buffer_minutes));

  INSERT INTO public.appointments (
    organization_id,
    service_id,
    customer_name,
    customer_email,
    customer_phone,
    notes,
    starts_at,
    ends_at,
    status
  )
  VALUES (
    v_org.id,
    v_service.id,
    trim(p_customer_name),
    lower(trim(p_customer_email)),
    NULLIF(trim(COALESCE(p_customer_phone, '')), ''),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    p_starts_at,
    v_ends_at,
    'confirmed'
  )
  RETURNING * INTO v_appointment;

  RETURN jsonb_build_object(
    'id', v_appointment.id,
    'cancellation_token', v_appointment.cancellation_token,
    'organization_name', v_org.name,
    'organization_slug', v_org.slug,
    'organization_timezone', v_org.timezone,
    'service_name', v_service.name,
    'starts_at', v_appointment.starts_at,
    'ends_at', v_appointment.ends_at,
    'status', v_appointment.status
  );
END;
$$;

-- 6. Self-service RPCs by secure cancellation_token (no login required, token acts as capability)
CREATE OR REPLACE FUNCTION public.get_appointment_by_token(p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'id', a.id,
    'cancellation_token', a.cancellation_token,
    'customer_name', a.customer_name,
    'customer_email', a.customer_email,
    'starts_at', a.starts_at,
    'ends_at', a.ends_at,
    'status', a.status,
    'notes', a.notes,
    'service_name', s.name,
    'duration_minutes', s.duration_minutes,
    'price_cents', s.price_cents,
    'organization_name', o.name,
    'organization_slug', o.slug,
    'organization_timezone', o.timezone
  )
  INTO v_result
  FROM public.appointments a
  INNER JOIN public.services s ON s.id = a.service_id
  INNER JOIN public.organizations o ON o.id = a.organization_id
  WHERE a.cancellation_token = p_token;

  RETURN v_result;
END;
$$;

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
  SET status = 'cancelled'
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

REVOKE ALL ON FUNCTION public.get_appointment_by_token(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancel_appointment_by_token(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_appointment_by_token(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_appointment_by_token(uuid) TO anon, authenticated;
