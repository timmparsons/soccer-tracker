-- Run LAST: this is what starts real emails going out.
-- First store the same value as the function's EMAIL_CRON_SECRET (don't commit it):
--   select vault.create_secret('<secret>', 'email_cron_secret');

-- Daily, 15:00 UTC (morning in the US)
select cron.schedule(
  'welcome-email',
  '0 15 * * *',
  $$
  select net.http_post(
    url := 'https://zlfrydgrxtozidcbuevs.supabase.co/functions/v1/send-emails',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'email_cron_secret')
    ),
    body := '{"job": "welcome"}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Sundays, 15:30 UTC, once Saturday is over across the US
select cron.schedule(
  'weekly-recap-email',
  '30 15 * * 0',
  $$
  select net.http_post(
    url := 'https://zlfrydgrxtozidcbuevs.supabase.co/functions/v1/send-emails',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'email_cron_secret')
    ),
    body := '{"job": "recap"}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
