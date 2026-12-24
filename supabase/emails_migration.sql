-- Welcome and weekly recap emails (send-emails edge function).
-- Unsubscribe tokens get their own table because profiles is readable by everyone.
create table public.email_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  unsubscribed_at timestamptz
);

-- One row per email sent, so a rerun can't send it twice
create table public.email_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('welcome', 'recap')),
  period text not null, -- 'once' for welcome, the week's Sunday for recap
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, period)
);

-- RLS on with no policies: only the edge function's service role gets in
alter table public.email_preferences enable row level security;
alter table public.email_log enable row level security;
