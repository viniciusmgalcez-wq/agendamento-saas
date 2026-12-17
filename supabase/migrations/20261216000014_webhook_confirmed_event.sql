-- =============================================================================
-- Migration 14: include "appointment.confirmed" in the default webhook events
-- =============================================================================
-- Migration 5 created organization_webhooks.events with a default array of the
-- three then-existing events. T-10 (DT-06) adds attendance confirmation
-- webhooks; this additive change updates only the DEFAULT for new webhooks
-- (existing rows are untouched, migrations are immutable per constitution).

ALTER TABLE public.organization_webhooks
  ALTER COLUMN events SET DEFAULT ARRAY[
    'appointment.created',
    'appointment.rescheduled',
    'appointment.cancelled',
    'appointment.confirmed'
  ];
