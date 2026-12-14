export type ScanCue = { color: string; textColor: string; number: number };

export const SCAN_COLORS = [
  { color: '#e53935', textColor: '#FFFFFF' },
  { color: '#1f89ee', textColor: '#FFFFFF' },
  { color: '#31af4d', textColor: '#FFFFFF' },
  { color: '#ffb724', textColor: '#1a1a2e' },
  { color: '#8e24aa', textColor: '#FFFFFF' },
];

export const SCAN_MIN_DELAY_MS = 2000;
export const SCAN_MAX_DELAY_MS = 5000;

const pickIndex = (length: number, exclude: number, random: () => number) => {
  if (exclude < 0) return Math.floor(random() * length);
  const i = Math.floor(random() * (length - 1));
  return i >= exclude ? i + 1 : i;
};

// Colour and number both change every cue, so a player can't answer
// from peripheral vision alone — they have to look up and read it.
export const nextScanCue = (prev: ScanCue | null, random: () => number = Math.random): ScanCue => {
  const prevColorIdx = prev ? SCAN_COLORS.findIndex((c) => c.color === prev.color) : -1;
  const colorIdx = pickIndex(SCAN_COLORS.length, prevColorIdx, random);
  const number = pickIndex(9, prev ? prev.number - 1 : -1, random) + 1;
  return { ...SCAN_COLORS[colorIdx], number };
};

export const nextScanDelayMs = (random: () => number = Math.random) =>
  SCAN_MIN_DELAY_MS + Math.floor(random() * (SCAN_MAX_DELAY_MS - SCAN_MIN_DELAY_MS));
