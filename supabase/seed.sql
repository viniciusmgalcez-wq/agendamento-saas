-- =============================================================================
-- Seed data for local development / Demo account
-- Run automatically by `supabase db reset` or manually in SQL Editor
-- =============================================================================

DO $$
DECLARE
  v_user_id uuid := '11111111-1111-4111-8111-111111111111';
  v_org_id uuid := '22222222-2222-4222-8222-222222222222';
  v_service_1 uuid := '33333333-3333-4333-8333-333333333331';
  v_service_2 uuid := '33333333-3333-4333-8333-333333333332';
  v_service_3 uuid := '33333333-3333-4333-8333-333333333333';
BEGIN
  -- Create demo user in auth.users if running on local Supabase
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_user_id) THEN
    INSERT INTO auth.users (
      id,
      instance_id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    ) VALUES (
      v_user_id,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'demo@agendaflow.dev',
      extensions.crypt('Demo123456!', extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Dra. Camila Rocha"}'::jsonb,
      now(),
      now()
    );
  END IF;

  INSERT INTO public.organizations (id, owner_id, name, slug, description, timezone, plan)
  VALUES (
    v_org_id,
    v_user_id,
    'Clínica Aurora',
    'clinica-aurora',
    'Atendimento personalizado em nutrição clínica, avaliação metabólica e acompanhamento esportivo.',
    'America/Sao_Paulo',
    'pro'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.services (id, organization_id, name, description, duration_minutes, price_cents, active)
  VALUES
    (v_service_1, v_org_id, 'Consulta Inicial', 'Avaliação completa, bioimpedância e plano alimentar personalizado.', 60, 28000, true),
    (v_service_2, v_org_id, 'Retorno de Acompanhamento', 'Ajuste de metas, revisão de exames e evolução de resultados.', 30, 15000, true),
    (v_service_3, v_org_id, 'Orientação Online Rápida', 'Sessão objetiva por vídeo para dúvidas pontuais e ajustes.', 45, 19000, true)
  ON CONFLICT (id) DO NOTHING;

  -- Monday (1) to Friday (5): 09:00 - 18:00
  INSERT INTO public.availability_rules (organization_id, day_of_week, start_time, end_time, enabled)
  VALUES
    (v_org_id, 1, '09:00', '18:00', true),
    (v_org_id, 2, '09:00', '18:00', true),
    (v_org_id, 3, '09:00', '18:00', true),
    (v_org_id, 4, '09:00', '18:00', true),
    (v_org_id, 5, '09:00', '17:00', true)
  ON CONFLICT (organization_id, day_of_week) DO NOTHING;
END $$;
