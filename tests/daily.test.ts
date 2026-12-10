import { describe, expect, it } from 'vitest';
import { parseEconomyState } from '../src/core/storage';
import { challengeDue, dailySeed } from '../src/game/daily';

/**
 * 「每日挑战」— the pure halves: the day's seed and the once-a-day gate, plus the save-side
 * state they read. The app wiring (menu entry, finish-path gate burn) is DOM-level; what needs
 * pinning here is that the seed is stable within a day and different across days — the whole
 * fairness premise — and that a stored challenge state round-trips whole or reads as a fresh day.
 */

describe('daily seed', () => {
  it('is the same run for everyone on the same day', () => {
    expect(dailySeed('2026-12-10')).toBe(dailySeed('2026-12-10'));
    expect(Number.isFinite(dailySeed('2026-12-10'))).toBe(true);
  });

  it('differs across days (and does not collide with nearby keys)', () => {
    const seeds = new Set(['2026-12-09', '2026-12-10', '2026-12-11'].map(dailySeed));
    expect(seeds.size).toBe(3);
  });
});

describe('daily gate', () => {
  const state = (date: string, done: boolean) => ({ date, done });

  it('a fresh save (empty date) is due', () => {
    expect(challengeDue(state('', false), '2026-12-10')).toBe(true);
  });

  it('today, unsettled, is due; today, settled, is not', () => {
    expect(challengeDue(state('2026-12-10', false), '2026-12-10')).toBe(true);
    expect(challengeDue(state('2026-12-10', true), '2026-12-10')).toBe(false);
  });

  it('yesterday is always due again, settled or not', () => {
    expect(challengeDue(state('2026-12-09', false), '2026-12-10')).toBe(true);
    expect(challengeDue(state('2026-12-09', true), '2026-12-10')).toBe(true);
  });
});

describe('challenge state in the save', () => {
  it('round-trips a well-formed state', () => {
    const econ = parseEconomyState({ challenge: { date: '2026-12-10', done: true, best: 123456 } });
    expect(econ?.challenge).toEqual({ date: '2026-12-10', done: true, best: 123456 });
  });

  it('reads a malformed or missing state as a fresh day', () => {
    expect(parseEconomyState({})?.challenge).toEqual({ date: '', done: false, best: 0 });
    expect(parseEconomyState({ challenge: { date: 12, done: 'yes', best: 'many' } })?.challenge).toEqual({
      date: '',
      done: false,
      best: 0,
    });
  });
});
