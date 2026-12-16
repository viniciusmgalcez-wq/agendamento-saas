-- =============================================================================
-- Migration 8: ISO/IEC 27001:2022 Compliance — Immutable Security Audit Logs
--   - Annex A.8.15 (Logging): WORM (Write-Once Read-Many) audit trail
--   - Annex A.8.5  (Secure Authentication): tracks OAuth/Google & password events
--   - LGPD minimization: stores SHA-256 hashed IP rather than raw IP addresses
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.security_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_category text NOT NULL CHECK (
    event_category IN ('auth', 'access_control', 'data_privacy', 'webhook', 'configuration')
  ),
  action text NOT NULL,
  severity text NOT NULL DEFAULT 'info' CHECK (
    severity IN ('info', 'warning', 'critical')
  ),
  ip_hash text,
  user_agent text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_security_audit_org_created
  ON public.security_audit_logs(organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_audit_user_created
  ON public.security_audit_logs(user_id, created_at DESC);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

-- Only organization owners can read their own organization's security audit logs.
-- No UPDATE or DELETE policies are granted (append-only).
CREATE POLICY "security_audit_owner_select" ON public.security_audit_logs
  FOR SELECT TO authenticated
  USING (
    (organization_id IS NOT NULL AND public.is_org_owner(organization_id))
    OR (user_id = auth.uid())
  );

-- WORM enforcement trigger: prevents tampering with historical security logs
-- (ISO/IEC 27001:2022 Annex A.8.15 — Protection of log information)
CREATE OR REPLACE FUNCTION public.prevent_security_log_tampering()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'security_audit_logs is append-only (ISO 27001 A.8.15)'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_security_audit_immutable ON public.security_audit_logs;
CREATE TRIGGER trg_security_audit_immutable
  BEFORE UPDATE OR DELETE ON public.security_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_security_log_tampering();
