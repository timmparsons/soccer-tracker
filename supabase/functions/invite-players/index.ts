import { createClient } from 'jsr:@supabase/supabase-js@2';

// Emails a team invite link to each address a coach enters. The link opens the
// app (or the /join page on the website if it isn't installed) with the team
// already filled in on sign-up. Sent through Resend so the key stays server-side.

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

const FROM = Deno.env.get('MAIL_FROM') ?? 'Master Touch <invites@mastertouch.app>';
const MAX_EMAILS = 50;
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function inviteEmail(opts: { coachName: string; teamName: string; clubName: string | null; code: string }) {
  const link = `https://mastertouch.app/join/${opts.code}`;
  const where = opts.clubName ? `${opts.teamName} (${opts.clubName})` : opts.teamName;
  const subject = `${opts.coachName} invited you to join ${opts.teamName} on Master Touch`;

  const text = [
    `${opts.coachName} invited you to join ${where} on Master Touch.`,
    '',
    'Log your touches every day, build a streak, and see where you rank against your teammates.',
    '',
    `Join the team: ${link}`,
    '',
    `Already have the app? Sign in and enter team code ${opts.code}.`,
  ].join('\n');

  const html = `<!doctype html><html><body style="margin:0;background:#F5F7FA;font-family:-apple-system,Helvetica,Arial,sans-serif;color:#1a1a2e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:24px;overflow:hidden;border:1px solid #e8eef4">
<tr><td style="background:#1a1a2e;padding:28px;color:#fff">
<div style="font-size:12px;font-weight:900;letter-spacing:2px;color:#ffb724">MASTER TOUCH</div>
<h1 style="margin:12px 0 0;font-size:26px;line-height:1.2;font-weight:900">You're invited to join ${esc(opts.teamName)}</h1>
</td></tr>
<tr><td style="padding:24px 28px;font-size:16px;line-height:1.55">
<p style="margin:0 0 12px"><strong>${esc(opts.coachName)}</strong> added you to <strong>${esc(where)}</strong> on Master Touch.</p>
<p style="margin:0 0 24px;color:#546E7A">Log your touches every day, build a streak, and see where you rank against your teammates.</p>
<p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;background:#1f89ee;color:#fff;text-decoration:none;font-weight:900;padding:14px 24px;border-radius:14px">Join the team</a></p>
<p style="margin:0;font-size:14px;color:#78909C">Already have the app? Sign in and enter team code <strong style="color:#1a1a2e;letter-spacing:1px">${esc(opts.code)}</strong>.</p>
</td></tr></table>
<p style="font-size:12px;color:#78909C;margin:16px 0 0">You're getting this because a coach entered your email in Master Touch.</p>
</td></tr></table></body></html>`;

  return { subject, html, text };
}

Deno.serve(async (req) => {
  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!token) return json({ error: 'Sign in to send invites' }, 401);
  const { data: { user } } = await supabase.auth.getUser(token);
  if (!user) return json({ error: 'Sign in to send invites' }, 401);

  const { teamId, emails } = await req.json().catch(() => ({}));
  if (typeof teamId !== 'string' || !Array.isArray(emails)) {
    return json({ error: 'Missing team or emails' }, 400);
  }

  const recipients = [...new Set(
    emails.filter((e): e is string => typeof e === 'string').map((e) => e.trim().toLowerCase()),
  )].filter((e) => EMAIL_RE.test(e));
  if (recipients.length === 0) return json({ error: 'Add at least one email' }, 400);
  if (recipients.length > MAX_EMAILS) {
    return json({ error: `You can invite up to ${MAX_EMAILS} people at a time` }, 400);
  }

  const [{ data: team }, { data: coach }] = await Promise.all([
    supabase.from('teams').select('name, code, coach_id, clubs(name)').eq('id', teamId).maybeSingle(),
    supabase.from('profiles').select('name, display_name, is_admin').eq('id', user.id).maybeSingle(),
  ]);
  if (!team) return json({ error: 'Team not found' }, 404);
  if (team.coach_id !== user.id && !coach?.is_admin) {
    return json({ error: 'Only the team coach can send invites' }, 403);
  }

  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return json({ error: 'Email is not configured' }, 500);

  const club = team.clubs as { name: string } | { name: string }[] | null;
  const { subject, html, text } = inviteEmail({
    coachName: coach?.name?.trim() || coach?.display_name?.trim() || 'Your coach',
    teamName: team.name,
    clubName: (Array.isArray(club) ? club[0]?.name : club?.name) ?? null,
    code: team.code,
  });

  // Batch endpoint: one request, one email per recipient (nobody sees the others)
  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(
      recipients.map((to) => ({ from: FROM, to: [to], subject, html, text, reply_to: user.email })),
    ),
  });
  if (!res.ok) {
    console.error('Resend error', res.status, await res.text());
    return json({ error: 'Could not send invites. Try again in a minute.' }, 502);
  }

  return json({ sent: recipients.length });
});
