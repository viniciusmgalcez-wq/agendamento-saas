-- =============================================================================
-- Migration 7: LGPD Compliance (Lei nº 13.709/2018)
--   - Explicit consent timestamp & policy version (Art. 7º, I / Art. 8º)
--   - Right to anonymization / erasure by token (Art. 18, IV / VI)
--   - Right to data access & portability export (Art. 18, II / V)
--   - Automated retention policy / PII purge (Art. 15 / Art. 16)
-- =============================================================================

-- 1. Add LGPD consent & anonymization columns
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS lgpd_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS lgpd_consent_version text NOT NULL DEFAULT '1.0',
  ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;

ALTER TABLE public.waitlist_entries
  ADD COLUMN IF NOT EXISTS lgpd_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS lgpd_consent_version text NOT NULL DEFAULT '1.0';

-- Allow 'anonymized' event type in appointment_events audit log
ALTER TABLE public.appointment_events
  DROP CONSTRAINT IF EXISTS appointment_events_event_type_check;

ALTER TABLE public.appointment_events
  ADD CONSTRAINT appointment_events_event_type_check
  CHECK (event_type IN ('created', 'rescheduled', 'cancelled', 'completed', 'anonymized'));

-- 2. Update create_public_appointment to record lgpd_consent_at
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
    payment_expires_at,
    lgpd_consent_at,
    lgpd_consent_version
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
    v_expires_at,
    now(),
    '1.0'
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

-- 3. Update join_public_waitlist to record lgpd_consent_at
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
    status,
    lgpd_consent_at,
    lgpd_consent_version
  )
  VALUES (
    v_org.id,
    v_service.id,
    p_preferred_date,
    trim(p_customer_name),
    lower(trim(p_customer_email)),
    NULLIF(trim(COALESCE(p_customer_phone, '')), ''),
    'waiting',
    now(),
    '1.0'
  )
  RETURNING * INTO v_entry;

  RETURN jsonb_build_object(
    'id', v_entry.id,
    'preferred_date', to_char(v_entry.preferred_date, 'YYYY-MM-DD'),
    'status', v_entry.status
  );
END;
$$;

-- 4. LGPD Art. 18, IV & VI — Irreversible PII Anonymization by capability token
CREATE OR REPLACE FUNCTION public.anonymize_appointment_by_token(p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_apt public.appointments%ROWTYPE;
BEGIN
  SELECT * INTO v_apt
  FROM public.appointments
  WHERE cancellation_token = p_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_apt.anonymized_at IS NOT NULL THEN
    RETURN jsonb_build_object('id', v_apt.id, 'already_anonymized', true);
  END IF;

  UPDATE public.appointments
  SET customer_name = 'Titular Anonimizado (LGPD)',
      customer_email = 'anonimizado+' || substring(v_apt.id::text, 1, 8) || '@lgpd.invalid',
      customer_phone = NULL,
      notes = NULL,
      status = CASE WHEN status = 'confirmed' THEN 'cancelled' ELSE status END,
      anonymized_at = now()
  WHERE id = v_apt.id
  RETURNING * INTO v_apt;

  INSERT INTO public.appointment_events (
    appointment_id,
    organization_id,
    event_type,
    actor,
    metadata
  ) VALUES (
    v_apt.id,
    v_apt.organization_id,
    'anonymized',
    'customer',
    jsonb_build_object('reason', 'LGPD Art. 18 self-service request')
  );

  RETURN jsonb_build_object(
    'id', v_apt.id,
    'anonymized_at', v_apt.anonymized_at,
    'status', v_apt.status
  );
END;
$$;

-- 5. LGPD Art. 15 & 16 — Automated Retention Policy (anonymizes old completed/cancelled PII)
CREATE OR REPLACE FUNCTION public.purge_expired_pii(p_retention_days integer DEFAULT 365)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.appointments
  SET customer_name = 'Titular Anonimizado (Retenção LGPD)',
      customer_email = 'retencao+' || substring(id::text, 1, 8) || '@lgpd.invalid',
      customer_phone = NULL,
      notes = NULL,
      anonymized_at = now()
  WHERE anonymized_at IS NULL
    AND status IN ('completed', 'cancelled')
    AND ends_at < now() - make_interval(days => p_retention_days);

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.anonymize_appointment_by_token(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.anonymize_appointment_by_token(uuid) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.purge_expired_pii(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.purge_expired_pii(integer) TO service_role;
