-- =============================================================================
-- Migration 13: include customer_confirmed_at in the public token view RPC
-- =============================================================================
-- get_appointment_by_token (migration 2) was created before the attendance
-- confirmation column existed (migration 12). Recreate it with the same
-- signature and shape, adding customer_confirmed_at so the manage-booking
-- page can show the confirmed state. Additive change only.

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
    'customer_confirmed_at', a.customer_confirmed_at,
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

REVOKE ALL ON FUNCTION public.get_appointment_by_token(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_appointment_by_token(uuid) TO anon, authenticated;
