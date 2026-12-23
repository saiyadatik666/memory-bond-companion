-- ============================================================================
-- MEMORY BOND — MIGRATION 0004: ENABLE PG_CRON & PG_NET FOR SCHEDULED PUSH
-- Store `cron_secret` in Supabase Vault (Dashboard -> Vault) — NEVER commit secrets!
-- After adding `cron_secret` to Vault, schedule the 1-minute job:
--
--   SELECT cron.schedule(
--     'memory-bond-push-scheduler',
--     '* * * * *',
--     $$
--     SELECT net.http_post(
--       url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-scheduled-push',
--       headers := jsonb_build_object(
--         'Content-Type', 'application/json',
--         'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret' LIMIT 1)
--       ),
--       body := '{}'::jsonb
--     );
--     $$
--   );
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
