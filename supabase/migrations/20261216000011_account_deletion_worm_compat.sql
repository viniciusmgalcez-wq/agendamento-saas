-- =============================================================================
-- Migration 11: Account Deletion Compatibility with WORM Security Audit Logs
--   - Drops cascading/set-null FKs on security_audit_logs so deleting an account
--     or organization never collides with the append-only WORM trigger.
--   - Preserves immutable non-PII security audit trail (ISO 27001 A.8.15).
-- =============================================================================

ALTER TABLE public.security_audit_logs
  DROP CONSTRAINT IF EXISTS security_audit_logs_organization_id_fkey,
  DROP CONSTRAINT IF EXISTS security_audit_logs_user_id_fkey;
