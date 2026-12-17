-- T-05 (RF-06): alinhar janela do hold de pagamento ao Checkout Stripe.
-- O Checkout Stripe expira em 30 minutos; o hold criado aqui expirava em
-- 15 minutos — o agendamento podia ser liberado enquanto o cliente ainda
-- estava no Checkout. Mudança APENAS no intervalo 15 → 30 minutes.
-- Constitution §8: migrations são imutáveis — esta é uma nova migration com
-- CREATE OR REPLACE da função vigente (última definição: 20261216000007,
-- que inclui lgpd_consent_at/version; migrations 09-16 não alteram esta função).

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
    v_expires_at := now() + interval '30 minutes';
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
