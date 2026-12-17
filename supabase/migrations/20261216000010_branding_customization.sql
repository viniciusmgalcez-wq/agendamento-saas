-- =============================================================================
-- Migration 10: White-Label Branding & Per-Tenant UI Customization
-- =============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS theme_config jsonb NOT NULL DEFAULT '{
    "accentColor": "emerald",
    "logoUrl": "",
    "coverBannerText": "",
    "defaultTheme": "system",
    "borderRadius": "rounded",
    "hidePoweredBy": false
  }'::jsonb;

-- Update get_public_organization to return theme_config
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
        'enabled', r.enabled,
        'breaks', COALESCE(r.breaks, '[]'::jsonb)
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
    'theme_config', COALESCE(v_org.theme_config, '{}'::jsonb),
    'services', v_services,
    'availability_rules', v_rules,
    'availability_overrides', v_overrides,
    'staff_members', v_staff
  );
END;
$$;
