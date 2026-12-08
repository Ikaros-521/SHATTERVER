import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultEconomy, parseEconomyState, type EconomyState, type SeasonState } from '../src/core/storage';
import {
  SEASON_HIGH_RANK,
  SEASON_REWARD,
  SEASON_TOP_RANK,
  advanceSeason,
  seasonBestRank,
  seasonDaysLeft,
  seasonIndexAt,
  seasonRewardOf,
  seasonStartMs,
  seasonTagOf,
} from '../src/game/season';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

beforeEach(() => store.clear());

/** A fixed reference month: December 2026, the season the feature ships in. */
const DEC_2026 = new Date(2026, 11, 15);

function econ(season: Partial<SeasonState> = {}): EconomyState {
  const fresh = defaultEconomy();
  fresh.season = { index: 0, runs: 0, best: {}, settled: null, ...season };
  return fresh;
}

describe('season index math', () => {
  it('counts absolute months across the year boundary', () => {
    expect(seasonIndexAt(new Date(2026, 11, 1))).toBe(2026 * 12 + 11);
    expect(seasonIndexAt(new Date(2027, 0, 31))).toBe(2027 * 12 + 0);
    expect(seasonIndexAt(new Date(2026, 11, 31))).toBe(seasonIndexAt(new Date(2026, 11, 1)));
  });

  it('renders a YYYY-MM tag and counts down the days left, 1 on the last day', () => {
    expect(seasonTagOf(2026 * 12 + 11)).toBe('2026-12');
    expect(seasonTagOf(2027 * 12 + 0)).toBe('2027-01');
    expect(seasonDaysLeft(2026 * 12 + 11, new Date(2026, 11, 31, 12))).toBe(1);
    expect(seasonDaysLeft(2026 * 12 + 11, new Date(2026, 11, 1))).toBe(31);
  });

  it('places the season start at the month boundary', () => {
    expect(seasonStartMs(2026 * 12 + 11)).toBe(new Date(2026, 11, 1).getTime());
  });
});

describe('season rewards', () => {
  it('pay participation only without a rank or with an unknown board key', () => {
    expect(seasonRewardOf(0, { 'all-time': 1 })).toBe(0);
    expect(seasonRewardOf(3, undefined)).toBe(SEASON_REWARD);
    expect(seasonRewardOf(3, {})).toBe(SEASON_REWARD);
    expect(seasonRewardOf(3, { junk: 1 })).toBe(SEASON_REWARD);
  });

  it('pay participation only just below a board’s tier line', () => {
    expect(seasonRewardOf(3, { 'all-time': SEASON_HIGH_RANK + 1 })).toBe(SEASON_REWARD);
    expect(seasonRewardOf(3, { 'all-time': SEASON_TOP_RANK + 1 })).toBe(SEASON_REWARD + 500);
  });

  it('pay one tier bonus per ranked board, per that board’s own table', () => {
    expect(seasonRewardOf(3, { 'all-time': SEASON_TOP_RANK })).toBe(SEASON_REWARD + 1000);
    expect(seasonRewardOf(3, { 'all-time': SEASON_HIGH_RANK })).toBe(SEASON_REWARD + 500);
    expect(seasonRewardOf(3, { 'mode-endless': SEASON_TOP_RANK })).toBe(SEASON_REWARD + 800);
    expect(seasonRewardOf(3, { 'diff-abyss': SEASON_HIGH_RANK })).toBe(SEASON_REWARD + 400);
    expect(seasonRewardOf(3, { 'mode-campaign': SEASON_TOP_RANK })).toBe(SEASON_REWARD + 600);
    expect(seasonRewardOf(3, { 'mode-swarm': SEASON_TOP_RANK })).toBe(SEASON_REWARD + 500);
    expect(seasonRewardOf(3, { 'mode-swarm': SEASON_HIGH_RANK })).toBe(SEASON_REWARD + 250);
  });

  it('stack across boards', () => {
    expect(seasonRewardOf(3, { 'all-time': 4, 'mode-endless': 6, 'diff-abyss': 20 })).toBe(
      SEASON_REWARD + 1000 + 800 + 400,
    );
  });

  it('quote the best rank across boards', () => {
    expect(seasonBestRank({ 'all-time': 12, 'mode-endless': 3 })).toBe(3);
    expect(seasonBestRank(undefined)).toBeNull();
    expect(seasonBestRank({})).toBeNull();
  });
});

describe('advanceSeason', () => {
  it('arms a fresh save without settling anything', () => {
    const fresh = econ();
    expect(advanceSeason(fresh, DEC_2026)).toBe(true);
    expect(fresh.season.index).toBe(seasonIndexAt(DEC_2026));
    expect(fresh.season.runs).toBe(0);
    expect(fresh.season.settled).toBeNull();
    expect(fresh.stardust).toBe(0);
  });

  it('is idempotent inside a month', () => {
    const state = econ({ index: seasonIndexAt(DEC_2026), runs: 5, best: { 'all-time': 4 } });
    expect(advanceSeason(state, DEC_2026)).toBe(false);
    expect(state.season.runs).toBe(5);
    expect(state.stardust).toBe(0);
  });

  it('settles a played season across its ranked boards and resets the counters', () => {
    const state = econ({
      index: seasonIndexAt(DEC_2026),
      runs: 7,
      best: { 'all-time': 5, 'mode-endless': 12, 'mode-campaign': 3 },
    });
    expect(advanceSeason(state, new Date(2027, 0, 3))).toBe(true);
    expect(state.season.index).toBe(seasonIndexAt(new Date(2027, 0, 3)));
    expect(state.season.runs).toBe(0);
    expect(state.season.best).toEqual({});
    expect(state.season.settled).toEqual({
      index: seasonIndexAt(DEC_2026),
      rank: 3,
      reward: SEASON_REWARD + 1000 + 300 + 600,
    });
    expect(state.stardust).toBe(SEASON_REWARD + 1000 + 300 + 600);
    expect(state.lifetime).toBe(SEASON_REWARD + 1000 + 300 + 600);
  });

  it('still pays participation when no board rank was ever reported', () => {
    const state = econ({ index: seasonIndexAt(DEC_2026), runs: 2, best: {} });
    advanceSeason(state, new Date(2027, 0, 3));
    expect(state.season.settled?.reward).toBe(SEASON_REWARD);
    expect(state.season.settled?.rank).toBeNull();
  });

  it('clears the banner for a season the player skipped entirely', () => {
    const state = econ({
      index: seasonIndexAt(DEC_2026),
      runs: 0,
      settled: { index: seasonIndexAt(DEC_2026) - 1, rank: 3, reward: SEASON_REWARD },
    });
    advanceSeason(state, new Date(2027, 0, 3));
    expect(state.season.settled).toBeNull();
    expect(state.stardust).toBe(0);
  });

  it('rolls over several skipped months in one step onto the current one', () => {
    const state = econ({ index: seasonIndexAt(DEC_2026), runs: 9, best: { 'diff-abyss': 80 } });
    expect(advanceSeason(state, new Date(2027, 2, 10))).toBe(true);
    expect(state.season.index).toBe(seasonIndexAt(new Date(2027, 2, 10)));
    // The settled quote is the season that actually ended, not whichever came before "now".
    expect(state.season.settled?.index).toBe(seasonIndexAt(DEC_2026));
  });
});

describe('season save round-trip', () => {
  it('keeps a well-formed season state through parseEconomyState', () => {
    const state = econ({
      index: 24324,
      runs: 3,
      best: { 'all-time': 12, 'mode-endless': 7 },
      settled: { index: 24323, rank: 7, reward: 1000 },
    });
    const parsed = parseEconomyState(state);
    expect(parsed?.season).toEqual({
      index: 24324,
      runs: 3,
      best: { 'all-time': 12, 'mode-endless': 7 },
      settled: { index: 24323, rank: 7, reward: 1000 },
    });
  });

  it('repairs malformed fields back to a fresh state', () => {
    const parsed = parseEconomyState({
      ...defaultEconomy(),
      season: {
        index: -5,
        runs: 'many',
        best: { 'all-time': 0, junk: 'x' },
        settled: { index: 0, reward: 'x' },
      },
    });
    expect(parsed?.season).toEqual({ index: 0, runs: 0, best: {}, settled: null });
  });

  it('defaults a missing season block', () => {
    const raw = defaultEconomy() as unknown as Record<string, unknown>;
    delete raw.season;
    expect(parseEconomyState(raw)?.season).toEqual({ index: 0, runs: 0, best: {}, settled: null });
  });

  it('caps the per-board record so a hand-edited save cannot balloon it', () => {
    const best: Record<string, number> = {};
    for (let i = 0; i < 20; i++) best[`board-${i}`] = i + 1;
    const parsed = parseEconomyState({ ...defaultEconomy(), season: { index: 1, runs: 1, best } });
    expect(Object.keys(parsed?.season.best ?? {}).length).toBeLessThanOrEqual(8);
  });
});
