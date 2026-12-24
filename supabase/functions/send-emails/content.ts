// Copy and maths for the emails. No Deno or npm imports, so Jest can test it.

export interface Email {
  subject: string;
  text: string;
  html?: string;
}

export interface Week {
  start: string; // Sunday
  end: string; // Saturday
  prevStart: string;
  prevEnd: string;
}

export interface RecapStats {
  playerName: string;
  parentName: string | null;
  touches: number;
  prevTouches: number;
  isFirstWeek: boolean;
  daysTrained: number;
  goalDays: number;
  streak: number;
  teamName: string | null;
  teamTouches: number[]; // every player on the team this week, this player included
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const num = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, word: string, many = `${word}s`) => `${num(n)} ${n === 1 ? word : many}`;
const firstName = (name: string) => name.trim().split(/\s+/)[0];

const shift = (dateStr: string, days: number) => {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// The last finished Sunday–Saturday week, matching the leaderboard
export function lastFullWeek(todayStr: string): Week {
  const thisSunday = shift(todayStr, -new Date(`${todayStr}T00:00:00Z`).getUTCDay());
  return {
    start: shift(thisSunday, -7),
    end: shift(thisSunday, -1),
    prevStart: shift(thisSunday, -14),
    prevEnd: shift(thisSunday, -8),
  };
}

// Never tells a player they came last or near it: a rank only shows for a top-3
// finish with someone behind them, otherwise the gap to the next spot if it's
// within reach (no more than half of what they did this week).
export function teamLines(s: RecapStats): string[] {
  const active = s.teamTouches.filter((t) => t > 0);
  if (!s.teamName || s.touches <= 0 || active.length < 2) return [];

  const total = active.reduce((sum, t) => sum + t, 0);
  const share = Math.max(1, Math.round((s.touches / total) * 100));
  const lines = [`${s.teamName} logged ${num(total)} touches together. ${firstName(s.playerName)} put in ${share}% of them.`];

  const ahead = active.filter((t) => t > s.touches);
  const rank = ahead.length + 1;
  const hasSomeoneBehind = active.some((t) => t < s.touches);
  if (rank <= 3 && hasSomeoneBehind) {
    lines.push(`That was ${['1st', '2nd', '3rd'][rank - 1]} on the team.`);
  } else if (ahead.length > 0) {
    const gap = Math.min(...ahead) - s.touches + 1;
    if (gap <= s.touches / 2) {
      lines.push(`${plural(gap, 'more touch', 'more touches')} would have moved up a spot.`);
    }
  }
  return lines;
}

function changeLine(s: RecapStats): string {
  const diff = s.touches - s.prevTouches;
  if (s.isFirstWeek) return 'First week on the board. This is the number to beat.';
  if (s.prevTouches === 0) return 'Nothing the week before, so this is a proper step up.';
  if (diff > 0) return `Up ${num(diff)} on the week before.`;
  if (diff < 0) return `The week before was ${num(s.prevTouches)}. That's the number to beat.`;
  return 'Exactly the same as the week before.';
}

function goalLine(s: RecapStats): string {
  return s.daysTrained >= s.goalDays
    ? `Weekly goal hit: trained ${plural(s.daysTrained, 'day')}, goal was ${s.goalDays}.`
    : `Trained ${s.daysTrained} of a ${s.goalDays}-day goal.`;
}

function layout(heading: string, body: string, unsubscribeUrl: string) {
  return `<!doctype html><html><body style="margin:0;background:#F5F7FA;font-family:-apple-system,Helvetica,Arial,sans-serif;color:#1a1a2e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:24px;overflow:hidden;border:1px solid #e8eef4">
<tr><td style="background:#1a1a2e;padding:28px;color:#fff">
<div style="font-size:12px;font-weight:900;letter-spacing:2px;color:#ffb724">MASTER TOUCH</div>
<h1 style="margin:12px 0 0;font-size:26px;line-height:1.2;font-weight:900">${heading}</h1>
</td></tr>
<tr><td style="padding:24px 28px;font-size:16px;line-height:1.55">${body}</td></tr></table>
<p style="font-size:12px;color:#78909C;margin:16px 0 0">You get this because you have a Master Touch account. <a href="${unsubscribeUrl}" style="color:#78909C">Unsubscribe</a></p>
</td></tr></table></body></html>`;
}

// Null means don't send: nothing logged for two weeks running
export function recapEmail(s: RecapStats, unsubscribeUrl: string): Email | null {
  const name = firstName(s.playerName);
  const greeting = `Hi ${firstName(s.parentName || s.playerName)},`;
  const footer = `Unsubscribe: ${unsubscribeUrl}`;
  const p = (line: string) => `<p style="margin:0 0 12px">${esc(line)}</p>`;

  if (s.touches === 0 && s.daysTrained === 0) {
    if (s.prevTouches === 0) return null;
    const lines = [
      `No training logged last week. The week before was ${num(s.prevTouches)} touches, so we know what ${name} can do.`,
      'Ten minutes with a ball today gets the new week started.',
    ];
    return {
      subject: `${name}, new week, clean slate`,
      text: [greeting, '', ...lines, '', footer].join('\n'),
      html: layout('New week, clean slate', [greeting, ...lines].map(p).join(''), unsubscribeUrl),
    };
  }

  const team = teamLines(s);
  const lines = [changeLine(s), goalLine(s)];
  const stat = (value: string, label: string) =>
    `<td align="center" width="33%" style="padding:16px 4px"><div style="font-size:24px;font-weight:900;color:#1f89ee">${value}</div><div style="font-size:12px;font-weight:700;color:#78909C">${label}</div></td>`;

  return {
    subject: s.touches > 0 ? `${name}'s week: ${plural(s.touches, 'touch', 'touches')}` : `${name}'s week in training`,
    text: [
      greeting,
      '',
      `Here's ${name}'s week on Master Touch.`,
      '',
      `Touches: ${num(s.touches)}`,
      `Days trained: ${s.daysTrained}`,
      ...(s.streak > 0 ? [`Streak: ${plural(s.streak, 'day')}`] : []),
      '',
      ...lines,
      ...(team.length ? ['', ...team] : []),
      '',
      footer,
    ].join('\n'),
    html: layout(
      `${esc(name)}'s week`,
      `${p(greeting)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f7ff;border-radius:16px;margin:0 0 20px"><tr>${stat(num(s.touches), 'TOUCHES')}${stat(String(s.daysTrained), 'DAYS TRAINED')}${s.streak > 0 ? stat(String(s.streak), 'DAY STREAK') : ''}</tr></table>
${lines.map(p).join('')}${team.length ? `<h2 style="font-size:16px;font-weight:900;margin:20px 0 8px">The team</h2>${team.map(p).join('')}` : ''}`,
      unsubscribeUrl,
    ),
  };
}

// Plain text on purpose, so it reads like a person wrote it and gets replies
export function welcomeEmail(
  opts: { playerName: string; parentName: string | null },
  unsubscribeUrl: string,
): Email {
  const thanks = opts.parentName
    ? `Thanks for signing ${firstName(opts.playerName)} up for Master Touch.`
    : 'Thanks for signing up for Master Touch.';
  return {
    subject: "What's the one thing you'd change?",
    text: [
      `Hi ${firstName(opts.parentName || opts.playerName)},`,
      '',
      `I'm Tim, and I make Master Touch. ${thanks}`,
      '',
      "Now that you've had a day with it: what's the one thing you'd change?",
      '',
      'Just hit reply. It comes straight to me, and I read every one.',
      '',
      'Tim',
      '',
      `Don't want emails from Master Touch? ${unsubscribeUrl}`,
    ].join('\n'),
  };
}
