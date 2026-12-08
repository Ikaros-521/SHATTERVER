import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultEconomy, parseEconomyState, type EconomyState, type Records } from '../src/core/storage';
import { ACHIEVEMENTS, achievementName, settleAchievements } from '../src/game/economy/achievements';
import {
  RELICS,
  RELIC_DROP_CHANCE,
  RELIC_PITY,
  dropRelic,
  featuredRelicLine,
  relicBody,
  relicTitle,
  rollRelicDrop,
} from '../src/game/economy/relics';
import { seasonIndexAt } from '../src/game/season';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

beforeEach(() => store.clear());

/** A records stub carrying only what the ladders read. */
function rec(overrides: Partial<Records> = {}): Records {
  return {
    bestCampaign: 0,
    bestEndless: 0,
    bestScore: 0,
    runs: 0,
    wins: 0,
    bricks: 0,
    discovered: [],
    history: [],
    ...overrides,
  } as Records;
}

function econ(overrides: Partial<EconomyState> = {}): EconomyState {
  const fresh = defaultEconomy();
  return Object.assign(fresh, overrides);
}

describe('achievement settlement', () => {
  it('crosses tiers exactly at the line and pays each tier once', () => {
    const def = ACHIEVEMENTS.find((a) => a.id === 'parryRun')!;
    const state = econ();
    // The parry ladder grades the run's riposte battings, not its elemental reactions.
    state.counters.bestParries = def.tiers[0]!.at;
    const first = settleAchievements(rec(), state);
    expect(first.reward).toBe(def.tiers[0]!.reward);
    expect(state.achievements.parryRun).toBe(1);
    // Re-settling with no new progress pays nothing and moves nothing.
    const again = settleAchievements(rec(), state);
    expect(again.reward).toBe(0);
    expect(again.gained).toEqual([]);
    expect(state.achievements.parryRun).toBe(1);
  });

  it('pays every crossed tier in one settle when progress jumps the ladder', () => {
    const def = ACHIEVEMENTS.find((a) => a.id === 'bricks')!;
    const state = econ();
    state.counters.bricks = def.tiers[2]!.at;
    const first = settleAchievements(rec(), state);
    expect(first.reward).toBe(def.tiers[0]!.reward + def.tiers[1]!.reward + def.tiers[2]!.reward);
    expect(state.achievements.bricks).toBe(3);
  });

  it('grades peaks, lifetime sums and records through one shape', () => {
    const state = econ();
    state.counters.reactions = 50;
    state.counters.bosses = 10;
    const settled = settleAchievements(rec({ runs: 30, bestEndless: 40, discovered: ['x'] }), state);
    expect(settled.gained).toEqual(expect.arrayContaining(['reactions', 'bosses', 'runs', 'depth']));
    expect(settled.reward).toBeGreaterThan(0);
    // A save from an older build re-climbs to where its counters already are, exactly once.
    const repeat = settleAchievements(rec({ runs: 30, bestEndless: 40, discovered: ['x'] }), state);
    expect(repeat.reward).toBe(0);
  });

  it('completes the all-tier achievement only when every difficulty has a clear', () => {
    const state = econ();
    state.winsByDifficulty = { standard: 1, advanced: 1, hard: 1, nightmare: 1 };
    expect(settleAchievements(rec(), state).gained).not.toContain('alltier');
    state.winsByDifficulty.abyss = 1;
    expect(settleAchievements(rec(), state).gained).toContain('alltier');
  });

  it('defines a ladder and locale copy for every achievement', () => {
    for (const def of ACHIEVEMENTS) {
      expect(def.tiers.length).toBeGreaterThan(0);
      for (const tier of def.tiers) expect(tier.reward).toBeGreaterThan(0);
      expect(achievementName(def.id)).not.toBe(def.id);
    }
  });
});

describe('relic drops', () => {
  it('feature a line per season, origin story first, and survive a negative index', () => {
    // The shipping season leads with the shattering itself; the rotation walks the lines.
    expect(featuredRelicLine(seasonIndexAt(new Date(2026, 11, 15)))).toBe('shatter');
    expect(featuredRelicLine(seasonIndexAt(new Date(2027, 0, 5)))).toBe('keepers');
    // One season before shipping walks the rotation backwards into the last line.
    expect(featuredRelicLine(seasonIndexAt(new Date(2026, 10, 5)))).toBe('notes');
  });

  it('pick only unowned fragments and return null on a completed pool', () => {
    const season = seasonIndexAt(new Date(2026, 11, 15));
    const partial = rollRelicDrop(['sh1', 'sh2'], season, () => 0.999);
    expect(partial).not.toBeNull();
    expect(partial).not.toBe('sh1');
    expect(RELICS.some((relic) => relic.id === partial)).toBe(true);
    expect(
      rollRelicDrop(
        RELICS.map((relic) => relic.id),
        season,
        () => 0.5,
      ),
    ).toBeNull();
  });

  it('weigh the featured line above the rest', () => {
    const season = seasonIndexAt(new Date(2026, 11, 15)); // shatter featured
    // The pool: each featured fragment weighs 4, every other fragment weighs 1 — the line
    // therefore holds 3·4 of 32 total weight, far above any single other fragment.
    const lineSize = RELICS.filter((relic) => relic.line === 'shatter').length;
    const others = RELICS.length - lineSize;
    expect(lineSize * 4 + others).toBe(32);
    let shatter = 0;
    const samples = 4000;
    for (let i = 0; i < samples; i++) {
      if (rollRelicDrop([], season, Math.random)?.startsWith('sh')) shatter++;
    }
    // 12 of 32 weight ≈ 37.5%: the featured line still dwarfs any single other fragment (1/32).
    expect(shatter / samples).toBeGreaterThan(0.3);
  });

  it('drop on the chance path, miss on the rest, and always pay the pity', () => {
    const state = econ();
    // Always unlucky: the dry counter climbs, and the pity forces a drop on its line.
    let forced: string | null = null;
    for (let run = 0; run < RELIC_PITY; run++) forced = dropRelic(state, 0, () => 0.999);
    expect(forced).not.toBeNull();
    expect(state.relicDry).toBe(0);
    expect(state.relics).toContain(forced!);
    // A lucky roll drops immediately and resets the counter; a middling roll only dries it.
    const lucky = econ({ relicDry: 3 });
    expect(dropRelic(lucky, 0, () => RELIC_DROP_CHANCE / 2)).not.toBeNull();
    expect(lucky.relicDry).toBe(0);
    const dry = econ({ relicDry: 1 });
    expect(dropRelic(dry, 0, () => 0.999)).toBeNull();
    expect(dry.relicDry).toBe(2);
  });

  it('carry locale copy for every fragment', () => {
    for (const relic of RELICS) {
      expect(relicTitle(relic.id)).not.toBe(relic.id);
      expect(relicBody(relic.id).length).toBeGreaterThan(0);
    }
  });
});

describe('honor save round-trip', () => {
  it('keeps achievements, relics and the dry counter through parseEconomyState', () => {
    const state = econ();
    state.achievements = { bricks: 2, parryRun: 1 };
    state.relics = ['sh1', 'lm3'];
    state.relicDry = 4;
    const parsed = parseEconomyState(state);
    expect(parsed?.achievements).toEqual({ bricks: 2, parryRun: 1 });
    expect(parsed?.relics).toEqual(['sh1', 'lm3']);
    expect(parsed?.relicDry).toBe(4);
  });

  it('repairs malformed honor fields', () => {
    const parsed = parseEconomyState({
      ...defaultEconomy(),
      achievements: { bricks: 'yes', junk: 99 },
      relics: ['sh1', 42, 'sh1'],
      relicDry: -3,
    });
    // An unknown key idles; a well-formed one survives clamped to the ladder ceiling.
    expect(parsed?.achievements).toEqual({ junk: 8 });
    expect(parsed?.relics).toEqual(['sh1']);
    expect(parsed?.relicDry).toBe(0);
  });
});
