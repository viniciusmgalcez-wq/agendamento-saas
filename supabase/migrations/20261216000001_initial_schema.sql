-- =============================================================================
-- Migration: Initial Schema for Multi-Tenant Scheduling SaaS
-- Highlights:
--   1. Multi-tenant isolation enforced via PostgreSQL RLS (owner_id -> org_id)
--   2. Double-booking prevention at database level via EXCLUDE USING gist
--   3. Zero-PII public reads via SECURITY DEFINER RPCs (get_busy_slots)
-- =============================================================================

-- Required for combining equality (=) on uuid with range overlap (&&) in GiST
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  stripe_customer_id text UNIQUE,
  stripe_subscription_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_organizations_owner_id ON public.organizations(owner_id);
CREATE INDEX idx_organizations_slug ON public.organizations(slug);

CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  description text,
  duration_minutes integer NOT NULL CHECK (duration_minutes >= 10 AND duration_minutes <= 480),
  price_cents integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_services_org_active ON public.services(organization_id, active);

CREATE TABLE public.availability_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  -- 0 = Sunday, 1 = Monday, ..., 6 = Saturday (matches JS Date.getDay())
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_time_window CHECK (end_time > start_time),
  CONSTRAINT unique_org_day UNIQUE (organization_id, day_of_week)
);

CREATE INDEX idx_availability_org_day ON public.availability_rules(organization_id, day_of_week);

CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  customer_name text NOT NULL CHECK (char_length(customer_name) BETWEEN 2 AND 120),
  customer_email text NOT NULL CHECK (customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  customer_phone text,
  notes text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_appointment_range CHECK (ends_at > starts_at),
  -- Atomic double-booking prevention: two concurrent transactions cannot
  -- reserve overlapping intervals for the same organization.
  CONSTRAINT no_overlapping_appointments
    EXCLUDE USING gist (
      organization_id WITH =,
      tstzrange(starts_at, ends_at, '[)') WITH &&
    )
    WHERE (status <> 'cancelled')
);

CREATE INDEX idx_appointments_org_starts ON public.appointments(organization_id, starts_at);

-- -----------------------------------------------------------------------------
-- 2. Updated-at trigger
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Row Level Security (Multi-Tenant Isolation)
-- -----------------------------------------------------------------------------

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

-- Helper function to check ownership cleanly inside policies
CREATE OR REPLACE FUNCTION public.is_org_owner(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = p_org_id
      AND o.owner_id = auth.uid()
  );
$$;

-- Organizations policies: owner has full access to own organization(s)
CREATE POLICY "org_owner_select" ON public.organizations
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid());

CREATE POLICY "org_owner_insert" ON public.organizations
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "org_owner_update" ON public.organizations
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "org_owner_delete" ON public.organizations
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- Services policies
CREATE POLICY "services_owner_all" ON public.services
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

-- Availability rules policies
CREATE POLICY "availability_owner_all" ON public.availability_rules
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

-- Appointments policies: ONLY the org owner can SELECT/UPDATE/DELETE directly.
-- Anonymous visitors NEVER get direct SELECT on appointments (prevents PII leaks).
CREATE POLICY "appointments_owner_all" ON public.appointments
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

-- -----------------------------------------------------------------------------
-- 4. Public SECURITY DEFINER RPCs (Zero-PII public booking interface)
-- -----------------------------------------------------------------------------

-- Returns public booking metadata for /agendar/[slug] without exposing owner_id or Stripe IDs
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

  RETURN jsonb_build_object(
    'id', v_org.id,
    'name', v_org.name,
    'slug', v_org.slug,
    'description', v_org.description,
    'timezone', v_org.timezone,
    'services', v_services,
    'availability_rules', v_rules
  );
END;
$$;

-- Returns ONLY busy intervals (starts_at, ends_at) for an organization in a date range.
-- No customer_name, customer_email, phone, or notes are ever exposed to anon callers.
CREATE OR REPLACE FUNCTION public.get_busy_slots(
  p_org_slug text,
  p_from timestamptz,
  p_to timestamptz
)
RETURNS TABLE (
  starts_at timestamptz,
  ends_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.starts_at, a.ends_at
  FROM public.appointments a
  INNER JOIN public.organizations o ON o.id = a.organization_id
  WHERE o.slug = p_org_slug
    AND a.status <> 'cancelled'
    AND a.starts_at < p_to
    AND a.ends_at > p_from
  ORDER BY a.starts_at ASC;
$$;

-- Creates a public appointment atomically. The EXCLUDE USING gist constraint
-- guarantees that concurrent requests for overlapping slots fail with SQLSTATE 23P01.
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

  v_ends_at := p_starts_at + make_interval(mins => v_service.duration_minutes);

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
    'organization_name', v_org.name,
    'organization_timezone', v_org.timezone,
    'service_name', v_service.name,
    'starts_at', v_appointment.starts_at,
    'ends_at', v_appointment.ends_at,
    'status', v_appointment.status
  );
END;
$$;

-- Restrict RPC execution explicitly to anon and authenticated roles
REVOKE ALL ON FUNCTION public.get_public_organization(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_busy_slots(text, timestamptz, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_public_appointment(text, uuid, timestamptz, text, text, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_public_organization(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_busy_slots(text, timestamptz, timestamptz) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_appointment(text, uuid, timestamptz, text, text, text, text) TO anon, authenticated;
