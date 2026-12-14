import {
  nextScanCue,
  nextScanDelayMs,
  SCAN_COLORS,
  SCAN_MAX_DELAY_MS,
  SCAN_MIN_DELAY_MS,
} from '@/utils/scanningCue';

describe('nextScanCue', () => {
  it('returns a known colour and a number from 1 to 9', () => {
    for (let i = 0; i < 200; i++) {
      const cue = nextScanCue(null);
      expect(SCAN_COLORS.map((c) => c.color)).toContain(cue.color);
      expect(cue.number).toBeGreaterThanOrEqual(1);
      expect(cue.number).toBeLessThanOrEqual(9);
    }
  });

  it('never repeats the previous colour or number', () => {
    let cue = nextScanCue(null);
    for (let i = 0; i < 500; i++) {
      const next = nextScanCue(cue);
      expect(next.color).not.toBe(cue.color);
      expect(next.number).not.toBe(cue.number);
      cue = next;
    }
  });

  it('covers the full range at the random extremes', () => {
    expect(nextScanCue(null, () => 0).number).toBe(1);
    expect(nextScanCue(null, () => 0.9999).number).toBe(9);
    expect(nextScanCue({ ...SCAN_COLORS[0], number: 1 }, () => 0).number).toBe(2);
    expect(nextScanCue({ ...SCAN_COLORS[0], number: 9 }, () => 0.9999).number).toBe(8);
  });
});

describe('nextScanDelayMs', () => {
  it('stays within the min/max window', () => {
    expect(nextScanDelayMs(() => 0)).toBe(SCAN_MIN_DELAY_MS);
    expect(nextScanDelayMs(() => 0.9999)).toBeLessThan(SCAN_MAX_DELAY_MS);
  });
});
