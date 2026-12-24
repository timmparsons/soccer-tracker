import { calculateStreak } from '@/lib/streak';
import {
  isAdultAccount,
  lastFullWeek,
  recapEmail,
  teamLines,
  weekDates,
  welcomeEmail,
  type RecapStats,
} from '@/supabase/functions/send-emails/content';
import { calculateStreak as emailStreak } from '@/supabase/functions/send-emails/streak';

const URL = 'https://mastertouch.app/unsubscribe/?t=abc';

const stats = (over: Partial<RecapStats> = {}): RecapStats => ({
  playerName: 'Sam Jones',
  parentName: null,
  touches: 2000,
  prevTouches: 1500,
  isFirstWeek: false,
  trainedDays: [true, true, false, true, false, false, true],
  goalDays: 4,
  streak: 6,
  teamName: 'Rovers',
  teamTouches: [5000, 4000, 3000, 2000, 1000, 0],
  ...over,
});

describe('isAdultAccount', () => {
  const player = { parent_name: null, is_coach: false };

  it('blocks a player account nobody has confirmed', () => {
    expect(isAdultAccount(player, false)).toBe(false);
    expect(isAdultAccount({ parent_name: ' ', is_coach: null }, false)).toBe(false);
  });

  it('allows parents, coaches and confirmed adults', () => {
    expect(isAdultAccount({ ...player, parent_name: 'Alex' }, false)).toBe(true);
    expect(isAdultAccount({ ...player, is_coach: true }, false)).toBe(true);
    expect(isAdultAccount(player, true)).toBe(true);
  });
});

describe('lastFullWeek', () => {
  it.each(['2026-12-27', '2026-12-30', '2027-01-02'])('returns the finished Sun–Sat week on %s', (today) => {
    expect(lastFullWeek(today)).toEqual({
      start: '2026-12-20',
      end: '2026-12-26',
      prevStart: '2026-12-13',
      prevEnd: '2026-12-19',
    });
  });
});

it('weekDates runs Sunday to Saturday', () => {
  const dates = weekDates(lastFullWeek('2026-12-27'));
  expect(dates).toHaveLength(7);
  expect([dates[0], dates[6]]).toEqual(['2026-12-20', '2026-12-26']);
});

it('puts the unsubscribe link behind a button in both emails', () => {
  const names = { playerName: 'Sam', parentName: null };
  for (const email of [recapEmail(stats(), URL)!, welcomeEmail(names, URL)]) {
    expect(email.html).toMatch(/<a href="[^"]+"[^>]*>Unsubscribe<\/a>/);
    expect(email.html!.split(URL)).toHaveLength(2);
  }
});

describe('teamLines', () => {
  it('shows the gap instead of the rank outside the top 3', () => {
    const text = teamLines(stats({ touches: 2500 })).join(' ');
    expect(text).toContain('501 more touches would have moved up a spot');
    expect(text).not.toMatch(/4th|on the team/);
  });

  it('leaves out a gap that is out of reach', () => {
    expect(teamLines(stats({ touches: 1000, teamTouches: [23000, 1000] }))).toHaveLength(1);
  });

  it('shows a top-3 rank', () => {
    expect(teamLines(stats({ touches: 4000 })).join(' ')).toContain('2nd on the team');
  });

  it('never announces a last-place finish, even in the top 3', () => {
    expect(teamLines(stats({ touches: 1000, teamTouches: [3000, 1000] })).join(' ')).not.toContain('2nd');
  });

  it('says nothing when no teammate trained', () => {
    expect(teamLines(stats({ teamTouches: [2000, 0, 0] }))).toEqual([]);
  });
});

describe('recapEmail', () => {
  it('greets the parent but talks about the player', () => {
    const email = recapEmail(stats({ parentName: 'Alex Jones' }), URL)!;
    expect(email.text).toContain('Hi Alex,');
    expect(email.subject).toBe("Sam's week: 2,000 touches");
    expect(email.text).toContain(URL);
  });

  it('nudges after one empty week, then goes quiet', () => {
    expect(recapEmail(stats({ touches: 0, trainedDays: Array(7).fill(false) }), URL)!.subject).toContain('clean slate');
    expect(recapEmail(stats({ touches: 0, trainedDays: Array(7).fill(false), prevTouches: 0 }), URL)).toBeNull();
  });

  it('does not imply a new player took time off', () => {
    expect(recapEmail(stats({ prevTouches: 0, isFirstWeek: true }), URL)!.text).toContain('First week on the board');
  });

  it('leaves out a zero streak', () => {
    const email = recapEmail(stats({ streak: 0 }), URL)!;
    expect(email.text + email.html).not.toMatch(/streak/i);
  });

  it('escapes names in the html', () => {
    const { html } = recapEmail(stats({ playerName: '<b>x</b>', teamName: '<i>T</i>' }), URL)!;
    expect(html).not.toMatch(/<b>x|<i>T/);
  });
});

it('welcome thanks a parent for signing up their child', () => {
  expect(welcomeEmail({ playerName: 'Sam Jones', parentName: 'Alex' }, URL).text).toContain('signing Sam up');
});

it('email streak copy matches the app', () => {
  const today = new Date('2026-12-26T12:00:00');
  for (let seed = 1; seed <= 200; seed++) {
    const dates: string[] = [];
    for (let d = 1; d <= 26; d++) {
      if ((seed * 7919 + d * d * 104729) % 10 < 7) dates.push(`2026-12-${String(d).padStart(2, '0')}`);
    }
    expect(emailStreak(dates, today)).toEqual(calculateStreak(dates, today));
  }
});
