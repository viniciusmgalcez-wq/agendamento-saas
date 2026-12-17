-- =============================================================================
-- Migration 15: Dynamic Sidebar Configuration per Organization
-- =============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS sidebar_config jsonb NOT NULL DEFAULT '{
    "collapsed": false,
    "collapsedGroups": [],
    "hiddenItems": [],
    "itemOrder": [],
    "pinnedItems": []
  }'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'organizations_sidebar_config_is_object'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_sidebar_config_is_object
      CHECK (jsonb_typeof(sidebar_config) = 'object');
  END IF;
END $$;
