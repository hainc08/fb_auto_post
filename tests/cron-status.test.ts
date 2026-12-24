import { describe, expect, it } from 'vitest';
import { cronMissing } from '../src/lib/cron-status';

const at = (hhmm: string | null) => (hhmm ? new Date(`2026-12-24T${hhmm}:00Z`) : null);

describe('cronMissing at 10:00', () => {
  it.each([
    [null, null, false],
    ['09:58', null, false], // just woke up: give the cron time to call
    ['09:56', null, true],
    ['09:00', '09:56', false],
    ['09:00', '09:54', false], // a 5-minute cron that is a little late
    ['09:00', '09:48', true],
  ])('started %s, last tick %s → %s', (started, tick, expected) => {
    expect(cronMissing(at('10:00')!, at(started), at(tick))).toBe(expected);
  });
});
