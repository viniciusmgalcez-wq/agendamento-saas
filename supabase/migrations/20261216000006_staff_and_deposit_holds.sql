-- =============================================================================
-- Migration 6: Multi-Staff (Team + Round-Robin) & Deposit Payment Holds
-- =============================================================================

-- 1. Staff Members Table (Multi-tenant RLS)
CREATE TABLE IF NOT EXISTS public.staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  role_title text,
  email text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_members_org_active
  ON public.staff_members(organization_id, active);

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff_members_owner_all" ON public.staff_members
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

-- 2. Add deposit_cents to services (0 = no upfront payment required)
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS deposit_cents integer NOT NULL DEFAULT 0
  CHECK (deposit_cents >= 0);

-- 3. Evolve appointments for staff_id + temporary payment holds
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS staff_id uuid REFERENCES public.staff_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text;

-- Allow pending_payment status
ALTER TABLE public.appointments
  DROP CONSTRAINT IF EXISTS appointments_status_check;

ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_status_check
  CHECK (status IN ('pending_payment', 'confirmed', 'cancelled', 'completed'));

-- Upgrade GiST exclusion constraint: prevent double-booking PER staff member
-- (allowing two different staff members in the same org to take parallel bookings)
ALTER TABLE public.appointments
  DROP CONSTRAINT IF EXISTS no_overlapping_appointments;

ALTER TABLE public.appointments
  ADD CONSTRAINT no_overlapping_appointments
  EXCLUDE USING gist (
    organization_id WITH =,
    COALESCE(staff_id, '00000000-0000-0000-0000-000000000000'::uuid) WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  )
  WHERE (status <> 'cancelled');

CREATE INDEX IF NOT EXISTS idx_appointments_pending_expiry
  ON public.appointments(payment_expires_at)
  WHERE status = 'pending_payment';

-- 4. Release expired pending_payment holds (returns count released)
CREATE OR REPLACE FUNCTION public.release_expired_payment_holds()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.appointments
  SET status = 'cancelled'
  WHERE status = 'pending_payment'
    AND payment_expires_at IS NOT NULL
    AND payment_expires_at < now();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- 5. Update get_public_organization to include active staff_members and deposit_cents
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
  v_staff jsonb;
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
        'price_cents', s.price_cents,
        'deposit_cents', s.deposit_cents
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

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', st.id,
        'name', st.name,
        'role_title', st.role_title
      )
      ORDER BY st.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_staff
  FROM public.staff_members st
  WHERE st.organization_id = v_org.id
    AND st.active = true;

  RETURN jsonb_build_object(
    'id', v_org.id,
    'name', v_org.name,
    'slug', v_org.slug,
    'description', v_org.description,
    'timezone', v_org.timezone,
    'services', v_services,
    'availability_rules', v_rules,
    'availability_overrides', v_overrides,
    'staff_members', v_staff
  );
END;
$$;

-- 6. Update get_busy_slots to support optional p_staff_id (and ignore expired holds)
DROP FUNCTION IF EXISTS public.get_busy_slots(text, timestamptz, timestamptz);

CREATE OR REPLACE FUNCTION public.get_busy_slots(
  p_org_slug text,
  p_from timestamptz,
  p_to timestamptz,
  p_staff_id uuid DEFAULT NULL
)
RETURNS TABLE (
  starts_at timestamptz,
  ends_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
  v_staff_count integer;
BEGIN
  SELECT id INTO v_org_id
  FROM public.organizations
  WHERE slug = p_org_slug;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Specific staff member selected: return only that staff's active slots
  IF p_staff_id IS NOT NULL THEN
    RETURN QUERY
    SELECT a.starts_at, a.ends_at
    FROM public.appointments a
    WHERE a.organization_id = v_org_id
      AND a.staff_id = p_staff_id
      AND a.status <> 'cancelled'
      AND (a.status <> 'pending_payment' OR a.payment_expires_at > now())
      AND a.starts_at < p_to
      AND a.ends_at > p_from
    ORDER BY a.starts_at ASC;
    RETURN;
  END IF;

  -- Round-Robin mode (no specific staff): if org has <= 1 active staff, return all org slots.
  -- If org has N > 1 active staff, return only slots where ALL N staff members are busy.
  SELECT count(*) INTO v_staff_count
  FROM public.staff_members
  WHERE organization_id = v_org_id
    AND active = true;

  IF v_staff_count <= 1 THEN
    RETURN QUERY
    SELECT a.starts_at, a.ends_at
    FROM public.appointments a
    WHERE a.organization_id = v_org_id
      AND a.status <> 'cancelled'
      AND (a.status <> 'pending_payment' OR a.payment_expires_at > now())
      AND a.starts_at < p_to
      AND a.ends_at > p_from
    ORDER BY a.starts_at ASC;
  ELSE
    RETURN QUERY
    WITH active_apts AS (
      SELECT a.starts_at, a.ends_at, a.staff_id
      FROM public.appointments a
      WHERE a.organization_id = v_org_id
        AND a.status <> 'cancelled'
        AND (a.status <> 'pending_payment' OR a.payment_expires_at > now())
        AND a.starts_at < p_to
        AND a.ends_at > p_from
    ),
    boundaries AS (
      SELECT DISTINCT ts
      FROM (
        SELECT a.starts_at AS ts FROM active_apts a
        UNION
        SELECT a.ends_at AS ts FROM active_apts a
      ) t
    ),
    ordered AS (
      SELECT ts AS seg_start, lead(ts) OVER (ORDER BY ts) AS seg_end
      FROM boundaries
    )
    SELECT o.seg_start AS starts_at, o.seg_end AS ends_at
    FROM ordered o
    WHERE o.seg_end IS NOT NULL
      AND (
        SELECT count(DISTINCT a.staff_id)
        FROM active_apts a
        WHERE a.starts_at < o.seg_end AND a.ends_at > o.seg_start
      ) >= v_staff_count
    ORDER BY o.seg_start ASC;
  END IF;
END;
$$;

-- 7. Update create_public_appointment with Round-Robin staff assignment + deposit hold
DROP FUNCTION IF EXISTS public.create_public_appointment(text, uuid, timestamptz, text, text, text, text);

CREATE OR REPLACE FUNCTION public.create_public_appointment(
  p_org_slug text,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_staff_id uuid DEFAULT NULL,
  p_require_payment boolean DEFAULT false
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
  v_chosen_staff_id uuid;
  v_staff_name text;
  v_status text;
  v_expires_at timestamptz;
  v_appointment public.appointments%ROWTYPE;
BEGIN
  -- First release any expired payment holds so slots are immediately reusable
  PERFORM public.release_expired_payment_holds();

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

  -- Resolve staff member: explicit selection or Round-Robin among available active staff
  IF p_staff_id IS NOT NULL THEN
    SELECT id, name INTO v_chosen_staff_id, v_staff_name
    FROM public.staff_members
    WHERE id = p_staff_id
      AND organization_id = v_org.id
      AND active = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected staff member not found or inactive'
        USING ERRCODE = 'P0002';
    END IF;
  ELSE
    -- Round-Robin: pick active staff with NO overlapping booking and fewest upcoming bookings
    SELECT st.id, st.name INTO v_chosen_staff_id, v_staff_name
    FROM public.staff_members st
    WHERE st.organization_id = v_org.id
      AND st.active = true
      AND NOT EXISTS (
        SELECT 1
        FROM public.appointments a
        WHERE a.organization_id = v_org.id
          AND a.staff_id = st.id
          AND a.status <> 'cancelled'
          AND tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(p_starts_at, v_ends_at, '[)')
      )
    ORDER BY (
      SELECT count(*)
      FROM public.appointments a2
      WHERE a2.staff_id = st.id
        AND a2.status <> 'cancelled'
        AND a2.starts_at >= now()
    ) ASC, st.created_at ASC
    LIMIT 1;
  END IF;

  IF p_require_payment AND v_service.deposit_cents > 0 THEN
    v_status := 'pending_payment';
    v_expires_at := now() + interval '15 minutes';
  ELSE
    v_status := 'confirmed';
    v_expires_at := NULL;
  END IF;

  INSERT INTO public.appointments (
    organization_id,
    service_id,
    staff_id,
    customer_name,
    customer_email,
    customer_phone,
    notes,
    starts_at,
    ends_at,
    status,
    payment_expires_at
  )
  VALUES (
    v_org.id,
    v_service.id,
    v_chosen_staff_id,
    trim(p_customer_name),
    lower(trim(p_customer_email)),
    NULLIF(trim(COALESCE(p_customer_phone, '')), ''),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    p_starts_at,
    v_ends_at,
    v_status,
    v_expires_at
  )
  RETURNING * INTO v_appointment;

  RETURN jsonb_build_object(
    'id', v_appointment.id,
    'cancellation_token', v_appointment.cancellation_token,
    'organization_name', v_org.name,
    'organization_slug', v_org.slug,
    'organization_timezone', v_org.timezone,
    'service_name', v_service.name,
    'deposit_cents', v_service.deposit_cents,
    'staff_id', v_chosen_staff_id,
    'staff_name', v_staff_name,
    'starts_at', v_appointment.starts_at,
    'ends_at', v_appointment.ends_at,
    'status', v_appointment.status,
    'payment_expires_at', v_appointment.payment_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_busy_slots(text, timestamptz, timestamptz, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_busy_slots(text, timestamptz, timestamptz, uuid) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.create_public_appointment(text, uuid, timestamptz, text, text, text, text, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_appointment(text, uuid, timestamptz, text, text, text, text, uuid, boolean) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.release_expired_payment_holds() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_expired_payment_holds() TO service_role;
