import { createClient } from 'jsr:@supabase/supabase-js@2';
import { type Email, isAdultAccount, lastFullWeek, recapEmail, weekDates, welcomeEmail } from './content.ts';
import { calculateStreak } from './streak.ts';

// Cron: POST { job: 'welcome' | 'recap', dryRun?: boolean } with x-cron-secret.
// { job, sampleTo: 'you@example.com' } sends one made-up example there instead.
// Unsubscribe: POST ?unsubscribe=TOKEN, from website/unsubscribe or a mail app's
// one-click button. GET does nothing, because mail scanners open every link.

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

const FROM = 'Tim at Master Touch <tim@mastertouch.app>';
const REPLY_TO = 'tim@mastertouch.app';
const DEFAULT_WEEKLY_GOAL_DAYS = 4;
const PAGE = 1000;
const DAY_MS = 86400000;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });

interface Profile {
  id: string;
  name: string | null;
  display_name: string | null;
  parent_name: string | null;
  team_id: string | null;
  is_coach: boolean | null;
}

interface Outgoing {
  userId: string;
  to: string;
  token: string;
  email: Email;
}

const unsubscribeUrl = (token: string) => `https://mastertouch.app/unsubscribe/?t=${token}`;
const playerName = (p: Profile) => p.display_name?.trim() || p.name?.trim() || 'Champion';

// PostgREST silently stops at 1000 rows, so read everything in pages
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

async function fetchUsers() {
  const users: { id: string; email: string; createdAt: number }[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw error;
    for (const u of data.users) {
      if (u.email && u.email_confirmed_at) {
        users.push({ id: u.id, email: u.email, createdAt: Date.parse(u.created_at) });
      }
    }
    if (data.users.length < PAGE) return users;
  }
}

const fetchProfiles = () =>
  fetchAll<Profile>((from, to) =>
    supabase
      .from('profiles')
      .select('id, name, display_name, parent_name, team_id, is_coach')
      .eq('is_test_account', false)
      .eq('onboarding_completed', true)
      .order('id')
      .range(from, to),
  );

interface EmailPref {
  token: string;
  adultConfirmed: boolean;
}

// Unsubscribe token for everyone still opted in
async function fetchPrefs(userIds: string[]): Promise<Map<string, EmailPref>> {
  if (userIds.length > 0) {
    const { error } = await supabase
      .from('email_preferences')
      .upsert(userIds.map((user_id) => ({ user_id })), { onConflict: 'user_id', ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  const rows = await fetchAll<{ user_id: string; token: string; adult_confirmed_at: string | null }>((from, to) =>
    supabase
      .from('email_preferences')
      .select('user_id, token, adult_confirmed_at')
      .is('unsubscribed_at', null)
      .order('user_id')
      .range(from, to),
  );
  return new Map(rows.map((r) => [r.user_id, { token: r.token, adultConfirmed: r.adult_confirmed_at !== null }]));
}

async function buildWelcome(): Promise<Outgoing[]> {
  const now = Date.now();
  // 1–3 days old, so one missed run doesn't lose anyone
  const users = (await fetchUsers()).filter(
    (u) => now - u.createdAt >= DAY_MS && now - u.createdAt < 3 * DAY_MS,
  );
  const profiles = new Map((await fetchProfiles()).map((p) => [p.id, p]));
  const prefs = await fetchPrefs(users.map((u) => u.id));

  return users.flatMap((u) => {
    const profile = profiles.get(u.id);
    const pref = prefs.get(u.id);
    if (!profile || !pref || !isAdultAccount(profile, pref.adultConfirmed)) return [];
    const { token } = pref;
    const email = welcomeEmail(
      { playerName: playerName(profile), parentName: profile.parent_name },
      unsubscribeUrl(token),
    );
    return [{ userId: u.id, to: u.email, token, email }];
  });
}

async function buildRecap(todayStr: string): Promise<Outgoing[]> {
  const week = lastFullWeek(todayStr);
  const [users, profiles, sessions, attempts, goals] = await Promise.all([
    fetchUsers(),
    fetchProfiles(),
    fetchAll<{ user_id: string; date: string; touches_logged: number }>((from, to) =>
      supabase.from('daily_sessions').select('user_id, date, touches_logged').order('id').range(from, to),
    ),
    fetchAll<{ profile_id: string; daily_sprints: { date: string } | null }>((from, to) =>
      supabase.from('sprint_attempts').select('profile_id, daily_sprints(date)').order('id').range(from, to),
    ),
    fetchAll<{ user_id: string; weekly_goal_days: number }>((from, to) =>
      supabase.from('user_targets').select('user_id, weekly_goal_days').order('user_id').range(from, to),
    ),
  ]);

  const touches = new Map<string, number>();
  const prevTouches = new Map<string, number>();
  const activeDates = new Map<string, Set<string>>();
  const markActive = (userId: string, date: string) => {
    if (!activeDates.has(userId)) activeDates.set(userId, new Set());
    activeDates.get(userId)!.add(date);
  };

  for (const s of sessions) {
    if (!s.user_id) continue;
    markActive(s.user_id, s.date);
    if (s.date >= week.start && s.date <= week.end) {
      touches.set(s.user_id, (touches.get(s.user_id) ?? 0) + s.touches_logged);
    } else if (s.date >= week.prevStart && s.date <= week.prevEnd) {
      prevTouches.set(s.user_id, (prevTouches.get(s.user_id) ?? 0) + s.touches_logged);
    }
  }
  for (const a of attempts) {
    if (a.profile_id && a.daily_sprints?.date) markActive(a.profile_id, a.daily_sprints.date);
  }

  const players = profiles.filter((p) => !p.is_coach);
  const teamTouches = new Map<string, number[]>();
  for (const p of players) {
    if (!p.team_id) continue;
    if (!teamTouches.has(p.team_id)) teamTouches.set(p.team_id, []);
    teamTouches.get(p.team_id)!.push(touches.get(p.id) ?? 0);
  }

  const { data: teams, error } = await supabase.from('teams').select('id, name').in('id', [...teamTouches.keys()]);
  if (error) throw new Error(error.message);
  const teamNames = new Map((teams ?? []).map((t) => [t.id as string, t.name as string]));
  const goalDays = new Map(goals.map((g) => [g.user_id, g.weekly_goal_days]));
  const emails = new Map(users.map((u) => [u.id, u.email]));
  const prefs = await fetchPrefs(players.filter((p) => emails.has(p.id)).map((p) => p.id));

  return players.flatMap((p) => {
    const to = emails.get(p.id);
    const pref = prefs.get(p.id);
    if (!to || !pref || !isAdultAccount(p, pref.adultConfirmed)) return [];
    const { token } = pref;
    // Streak as it stood on Saturday night, whichever day this runs
    const dates = [...(activeDates.get(p.id) ?? [])].filter((d) => d <= week.end);
    const email = recapEmail(
      {
        playerName: playerName(p),
        parentName: p.parent_name,
        touches: touches.get(p.id) ?? 0,
        prevTouches: prevTouches.get(p.id) ?? 0,
        isFirstWeek: !dates.some((d) => d < week.start),
        trainedDays: weekDates(week).map((d) => dates.includes(d)),
        goalDays: goalDays.get(p.id) ?? DEFAULT_WEEKLY_GOAL_DAYS,
        streak: calculateStreak(dates, new Date(`${week.end}T12:00:00`)).currentStreak,
        teamName: (p.team_id && teamNames.get(p.team_id)) || null,
        teamTouches: (p.team_id && teamTouches.get(p.team_id)) || [],
      },
      unsubscribeUrl(token),
    );
    return email ? [{ userId: p.id, to, token, email }] : [];
  });
}

const postToResend = (key: string, batch: Outgoing[]) =>
  fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(
      batch.map((o) => ({
        from: FROM,
        to: [o.to],
        reply_to: REPLY_TO,
        ...o.email,
        headers: {
          'List-Unsubscribe': `<${Deno.env.get('SUPABASE_URL')}/functions/v1/send-emails?unsubscribe=${o.token}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      })),
    ),
  });

async function sendSample(job: 'welcome' | 'recap', to: string) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) throw new Error('RESEND_API_KEY is not set');
  // Borrow a test account's token, so the button really works without opting out a real player
  const { data: tester, error: testerError } = await supabase
    .from('profiles')
    .select('id')
    .eq('is_test_account', true)
    .order('id')
    .limit(1)
    .single();
  if (testerError) throw new Error(testerError.message);
  await fetchPrefs([tester.id]);
  const { data: prefs, error: prefsError } = await supabase
    .from('email_preferences')
    .select('token')
    .eq('user_id', tester.id)
    .single();
  if (prefsError) throw new Error(prefsError.message);
  const token = prefs.token as string;
  const names = { playerName: 'Sam Jones', parentName: 'Alex Jones' };
  const email = job === 'welcome'
    ? welcomeEmail(names, unsubscribeUrl(token))
    : recapEmail(
      {
        ...names,
        touches: 4250,
        prevTouches: 3600,
        isFirstWeek: false,
        trainedDays: [true, true, false, true, true, false, true],
        goalDays: 4,
        streak: 9,
        teamName: 'Rovers U12',
        teamTouches: [6100, 4250, 3900, 2000, 0],
      },
      unsubscribeUrl(token),
    )!;
  const res = await postToResend(key, [{ userId: '', to, token, email }]);
  const body = await res.text();
  if (!res.ok) console.error('Resend error', res.status, body);
  return json({ ok: res.ok, resend: body }, res.ok ? 200 : 502);
}

// Claims each email in email_log before sending, so a rerun can't double-send
async function send(kind: string, period: string, outgoing: Outgoing[]) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) throw new Error('RESEND_API_KEY is not set');
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < outgoing.length; i += 100) {
    const { data: claimed, error } = await supabase
      .from('email_log')
      .upsert(
        outgoing.slice(i, i + 100).map((o) => ({ user_id: o.userId, kind, period })),
        { onConflict: 'user_id,kind,period', ignoreDuplicates: true },
      )
      .select('user_id');
    if (error) throw new Error(error.message);

    const ids = (claimed ?? []).map((c) => c.user_id as string);
    const batch = outgoing.slice(i, i + 100).filter((o) => ids.includes(o.userId));
    if (batch.length === 0) continue;

    const res = await postToResend(key, batch);
    if (res.ok) {
      sent += batch.length;
    } else {
      console.error('Resend error', res.status, await res.text());
      failed += batch.length;
      // Release the claim so the next run can retry
      await supabase.from('email_log').delete().eq('kind', kind).eq('period', period).in('user_id', ids);
    }
  }
  return { sent, failed };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const token = new URL(req.url).searchParams.get('unsubscribe');
  if (token !== null) {
    if (!UUID_RE.test(token)) return json({ error: 'Invalid link' }, 400);
    const { data, error } = await supabase
      .from('email_preferences')
      .update({ unsubscribed_at: new Date().toISOString() })
      .eq('token', token)
      .select('user_id');
    if (error) return json({ error: 'Could not unsubscribe' }, 500);
    return data.length > 0 ? json({ ok: true }) : json({ error: 'Invalid link' }, 404);
  }

  const secret = Deno.env.get('EMAIL_CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'Unauthorized' }, 401);

  const { job, dryRun, sampleTo } = await req.json().catch(() => ({}));
  if (job !== 'welcome' && job !== 'recap') return json({ error: 'Unknown job' }, 400);

  try {
    if (sampleTo !== undefined) {
      if (typeof sampleTo !== 'string' || !sampleTo.includes('@')) return json({ error: 'Bad sampleTo' }, 400);
      return await sendSample(job, sampleTo);
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const outgoing = job === 'welcome' ? await buildWelcome() : await buildRecap(todayStr);
    if (dryRun) {
      return json({ count: outgoing.length, emails: outgoing.map((o) => ({ subject: o.email.subject, text: o.email.text })) });
    }
    const result = await send(job, job === 'welcome' ? 'once' : lastFullWeek(todayStr).start, outgoing);
    return json(result, result.failed > 0 ? 502 : 200);
  } catch (err) {
    console.error(`${job} email job failed:`, err);
    return json({ error: 'Email job failed' }, 500);
  }
});
