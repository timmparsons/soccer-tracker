-- Welcome and recap emails only go to adults: parent accounts, coaches, and
-- players who say they're 18 or over. Run before deploying send-emails.
alter table public.email_preferences add column adult_confirmed_at timestamptz;

-- The table stays closed to clients; these only ever touch the caller's own row.
create function public.get_email_opt_in()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select e.unsubscribed_at is null
      and (
        e.adult_confirmed_at is not null
        or coalesce(p.is_coach, false)
        or coalesce(trim(p.parent_name), '') <> ''
      )
    from public.profiles p
    left join public.email_preferences e on e.user_id = p.id
    where p.id = (select auth.uid())
  ), false);
$$;

-- Turning emails on is also the "I'm an adult" confirmation, so callers must ask first
create function public.set_email_opt_in(p_enabled boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.email_preferences as e (user_id, adult_confirmed_at, unsubscribed_at)
  values (
    (select auth.uid()),
    case when p_enabled then now() end,
    case when p_enabled then null else now() end
  )
  on conflict (user_id) do update set
    adult_confirmed_at = coalesce(e.adult_confirmed_at, excluded.adult_confirmed_at),
    unsubscribed_at = excluded.unsubscribed_at;
$$;

revoke execute on function public.get_email_opt_in() from public, anon;
revoke execute on function public.set_email_opt_in(boolean) from public, anon;
grant execute on function public.get_email_opt_in() to authenticated;
grant execute on function public.set_email_opt_in(boolean) to authenticated;
