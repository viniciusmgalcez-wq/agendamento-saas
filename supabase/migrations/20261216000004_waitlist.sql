-- =============================================================================
-- Migration 4: Smart Waitlist (FIFO with FOR UPDATE SKIP LOCKED)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.waitlist_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  preferred_date date NOT NULL,
  customer_name text NOT NULL CHECK (char_length(customer_name) BETWEEN 2 AND 120),
  customer_email text NOT NULL CHECK (customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  customer_phone text,
  status text NOT NULL DEFAULT 'waiting' CHECK (
    status IN ('waiting', 'notified', 'booked', 'cancelled')
  ),
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_waitlist_org_date_status
  ON public.waitlist_entries(organization_id, preferred_date, status, created_at ASC);

ALTER TABLE public.waitlist_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "waitlist_owner_all" ON public.waitlist_entries
  FOR ALL TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id));

-- Public zero-PII RPC to join the waitlist for a specific date & service
CREATE OR REPLACE FUNCTION public.join_public_waitlist(
  p_org_slug text,
  p_service_id uuid,
  p_preferred_date date,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_service public.services%ROWTYPE;
  v_entry public.waitlist_entries%ROWTYPE;
BEGIN
  IF p_preferred_date < current_date THEN
    RAISE EXCEPTION 'Cannot join waitlist for a past date'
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

  INSERT INTO public.waitlist_entries (
    organization_id,
    service_id,
    preferred_date,
    customer_name,
    customer_email,
    customer_phone,
    status
  )
  VALUES (
    v_org.id,
    v_service.id,
    p_preferred_date,
    trim(p_customer_name),
    lower(trim(p_customer_email)),
    NULLIF(trim(COALESCE(p_customer_phone, '')), ''),
    'waiting'
  )
  RETURNING * INTO v_entry;

  RETURN jsonb_build_object(
    'id', v_entry.id,
    'preferred_date', to_char(v_entry.preferred_date, 'YYYY-MM-DD'),
    'status', v_entry.status
  );
END;
$$;

-- Atomically pops the next waiting entry for a given org & date (FIFO, concurrency-safe)
CREATE OR REPLACE FUNCTION public.pop_next_waitlist_entry(
  p_organization_id uuid,
  p_preferred_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry public.waitlist_entries%ROWTYPE;
  v_service_name text;
  v_org_name text;
  v_org_slug text;
BEGIN
  SELECT * INTO v_entry
  FROM public.waitlist_entries
  WHERE organization_id = p_organization_id
    AND preferred_date = p_preferred_date
    AND status = 'waiting'
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  UPDATE public.waitlist_entries
  SET status = 'notified',
      notified_at = now()
  WHERE id = v_entry.id
  RETURNING * INTO v_entry;

  SELECT name INTO v_service_name FROM public.services WHERE id = v_entry.service_id;
  SELECT name, slug INTO v_org_name, v_org_slug FROM public.organizations WHERE id = v_entry.organization_id;

  RETURN jsonb_build_object(
    'id', v_entry.id,
    'customer_name', v_entry.customer_name,
    'customer_email', v_entry.customer_email,
    'preferred_date', to_char(v_entry.preferred_date, 'YYYY-MM-DD'),
    'service_name', COALESCE(v_service_name, 'Serviço'),
    'organization_name', v_org_name,
    'organization_slug', v_org_slug
  );
END;
$$;

REVOKE ALL ON FUNCTION public.join_public_waitlist(text, uuid, date, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_public_waitlist(text, uuid, date, text, text, text) TO anon, authenticated;

-- Only trusted backend (service_role) or authenticated owner should pop waitlist entries
REVOKE ALL ON FUNCTION public.pop_next_waitlist_entry(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pop_next_waitlist_entry(uuid, date) TO authenticated, service_role;
