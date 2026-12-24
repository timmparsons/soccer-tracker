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
  trainedDays: boolean[]; // Sunday to Saturday
  goalDays: number;
  streak: number;
  teamName: string | null;
  teamTouches: number[]; // every player on the team this week, this player included
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const num = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, word: string, many = `${word}s`) => `${num(n)} ${n === 1 ? word : many}`;
const daysTrained = (s: RecapStats) => s.trainedDays.filter(Boolean).length;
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

export const weekDates = (week: Week): string[] => [0, 1, 2, 3, 4, 5, 6].map((i) => shift(week.start, i));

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
  const days = daysTrained(s);
  return days >= s.goalDays
    ? `Weekly goal hit: trained ${plural(days, 'day')}, goal was ${s.goalDays}.`
    : `Trained ${days} of a ${s.goalDays}-day goal.`;
}

// Email HTML has to be tables and inline styles. Colours, radii and the day
// dots follow the app's home screen (constants/colors.ts, WeeklyGoalCard).
const FONT = 'font-family:-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif';

const unsubscribeButton = (url: string) =>
  `<a href="${url}" style="display:inline-block;padding:10px 18px;border:1px solid #cfd8dc;border-radius:14px;background:#ffffff;color:#78909C;font-size:13px;font-weight:700;text-decoration:none">Unsubscribe</a>`;

const page = (background: string, content: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head><body style="margin:0;background:${background};${FONT};color:#1a1a2e">${content}</body></html>`;

const card = (content: string, background = '#ffffff', color = '#1a1a2e') =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr><td bgcolor="${background}" style="background:${background};color:${color};border-radius:20px;padding:18px 20px;font-size:15px;line-height:1.5;font-weight:600">${content}</td></tr></table>`;

const label = (text: string, color: string) =>
  `<div style="font-size:12px;font-weight:700;letter-spacing:1.5px;color:${color};margin:0 0 4px">${text}</div>`;

function touchesCard(s: RecapStats): string {
  const streak = s.streak > 0
    ? `<td align="right" valign="top"><span style="display:inline-block;background:#ffb724;color:#1a1a2e;font-size:13px;font-weight:900;border-radius:12px;padding:6px 12px;white-space:nowrap">${num(s.streak)} day streak</span></td>`
    : '';
  return card(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td>${label('TOUCHES', '#78909C')}<div style="font-size:44px;line-height:1.1;font-weight:900;color:#1f89ee">${num(s.touches)}</div></td>${streak}</tr></table><div style="margin-top:8px">${changeLine(s)}</div>`,
  );
}

function goalCard(s: RecapStats): string {
  const days = daysTrained(s);
  const hit = days >= s.goalDays;
  const dots = s.trainedDays
    .map((done, i) => {
      const background = done ? (hit ? '#ffffff' : '#1f89ee') : hit ? '#5abf71' : '#E6ECF3';
      const tick = done ? '&#10003;' : '&nbsp;';
      return `<td align="center" width="14%"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" width="30" height="30" bgcolor="${background}" style="width:30px;height:30px;border-radius:15px;background:${background};color:${hit ? '#31af4d' : '#ffffff'};font-size:15px;line-height:30px;font-weight:900">${tick}</td></tr></table><div style="font-size:11px;font-weight:700;margin-top:4px">${'SMTWTFS'[i]}</div></td>`;
    })
    .join('');
  const message = hit ? 'Weekly goal hit!' : `${plural(s.goalDays - days, 'day')} short of the goal. New week, new shot at it.`;
  return card(
    `<div style="margin:0 0 12px"><span style="font-size:28px;font-weight:900;color:${hit ? '#ffffff' : '#1f89ee'}">${days}</span><span style="font-size:16px;font-weight:900"> ${days === 1 ? 'day' : 'days'} trained</span> <span style="font-size:14px">(goal ${s.goalDays})</span></div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${dots}</tr></table><div style="margin-top:12px">${message}</div>`,
    hit ? '#31af4d' : '#ffffff',
    hit ? '#ffffff' : '#1a1a2e',
  );
}

function recapHtml(heading: string, greeting: string, cards: string, unsubscribeUrl: string): string {
  return page(
    '#F4F7FB',
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#F4F7FB"><tr><td align="center" style="padding:16px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td bgcolor="#1f89ee" style="background:#1f89ee;border-radius:20px;padding:6px 16px 6px 8px;color:#ffffff">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="64"><img src="https://mastertouch.app/images/app-icon-180.png" width="64" height="64" alt="Master Touch" style="display:block;border:0"></td>
<td style="padding-left:4px;color:#ffffff"><div style="font-size:11px;font-weight:900;letter-spacing:2px">MASTER TOUCH</div>
<h1 style="margin:2px 0 0;font-size:22px;line-height:1.2;font-weight:900">${esc(heading)}</h1></td></tr></table>
</td></tr>
<tr><td style="padding:18px 0 0"><p style="margin:0 8px 14px;font-size:16px;font-weight:700">${esc(greeting)}</p>${cards}</td></tr>
<tr><td align="center" style="padding:12px 0 8px;font-size:12px;color:#78909C"><p style="margin:0 0 12px">You get this because you have a Master Touch account.</p>${unsubscribeButton(unsubscribeUrl)}</td></tr>
</table></td></tr></table>`,
  );
}

// Null means don't send: nothing logged for two weeks running
export function recapEmail(s: RecapStats, unsubscribeUrl: string): Email | null {
  const name = firstName(s.playerName);
  const greeting = `Hi ${firstName(s.parentName || s.playerName)},`;
  const footer = `Unsubscribe: ${unsubscribeUrl}`;

  if (s.touches === 0 && daysTrained(s) === 0) {
    if (s.prevTouches === 0) return null;
    const lines = [
      `No training logged last week. The week before was ${num(s.prevTouches)} touches, so we know what ${name} can do.`,
      'Ten minutes with a ball today gets the new week started.',
    ];
    return {
      subject: `${name}, new week, clean slate`,
      text: [greeting, '', ...lines, '', footer].join('\n'),
      html: recapHtml('New week, clean slate', greeting, card(lines.map(esc).join('<br><br>')), unsubscribeUrl),
    };
  }

  const team = teamLines(s);
  const teamCard = team.length
    ? card(`${label(esc(s.teamName!.toUpperCase()), '#78909C')}${team.map(esc).join('<br>')}`)
    : '';

  return {
    subject: s.touches > 0 ? `${name}'s week: ${plural(s.touches, 'touch', 'touches')}` : `${name}'s week in training`,
    text: [
      greeting,
      '',
      `Here's ${name}'s week on Master Touch.`,
      '',
      `Touches: ${num(s.touches)}`,
      `Days trained: ${daysTrained(s)}`,
      ...(s.streak > 0 ? [`Streak: ${plural(s.streak, 'day')}`] : []),
      '',
      changeLine(s),
      goalLine(s),
      ...(team.length ? ['', ...team] : []),
      '',
      footer,
    ].join('\n'),
    html: recapHtml(`${name}'s week`, greeting, touchesCard(s) + goalCard(s) + teamCard, unsubscribeUrl),
  };
}

// Kids can sign up with their own email, so an account nobody has vouched for gets nothing
export const isAdultAccount = (
  p: { parent_name: string | null; is_coach: boolean | null },
  adultConfirmed: boolean,
): boolean => adultConfirmed || !!p.is_coach || !!p.parent_name?.trim();

// Barely styled on purpose, so it reads like a person wrote it and gets replies
export function welcomeEmail(
  opts: { playerName: string; parentName: string | null },
  unsubscribeUrl: string,
): Email {
  const thanks = opts.parentName
    ? `Thanks for signing ${firstName(opts.playerName)} up for Master Touch.`
    : 'Thanks for signing up for Master Touch.';
  const paragraphs = [
    `Hi ${firstName(opts.parentName || opts.playerName)},`,
    `I'm Tim, and I make Master Touch. ${thanks}`,
    "Now that you've had a day with it: what's the one thing you'd change?",
    'Just hit reply. It comes straight to me, and I read every one.',
    'Tim',
  ];
  return {
    subject: "What's the one thing you'd change?",
    text: [...paragraphs, `Unsubscribe: ${unsubscribeUrl}`].join('\n\n'),
    html: page(
      '#ffffff',
      `<div style="max-width:520px;padding:16px;font-size:16px;line-height:1.5">${paragraphs.map((p) => `<p style="margin:0 0 16px">${esc(p)}</p>`).join('')}<div style="margin-top:32px">${unsubscribeButton(unsubscribeUrl)}</div></div>`,
    ),
  };
}
