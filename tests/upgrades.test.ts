import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { availableUpgrades, meetsRequires, rarityWeights, rollDraft } from '../src/game/upgrades/draft';
import { UPGRADES, UPGRADE_MAP } from '../src/game/upgrades/defs';
import { computeStats } from '../src/game/upgrades/stats';

/** A random, legal build: every upgrade at a random level from 0 to its cap. */
function randomBuild(rng: RNG): Record<string, number> {
  const levels: Record<string, number> = {};
  for (const def of UPGRADES) {
    const level = rng.int(0, def.maxLevel);
    if (level > 0) levels[def.id] = level;
  }
  return levels;
}

describe('upgrade definitions', () => {
  it('has unique ids and resolvable prerequisites', () => {
    const ids = UPGRADES.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const def of UPGRADES) {
      for (const id of Object.keys(def.requires ?? {})) {
        expect(UPGRADE_MAP[id], `${def.id} requires unknown upgrade "${id}"`).toBeDefined();
      }
    }
  });

  it('covers the intended spread of rarities', () => {
    const byRarity = new Map<string, number>();
    for (const def of UPGRADES) byRarity.set(def.rarity, (byRarity.get(def.rarity) ?? 0) + 1);
    expect(byRarity.get('common')).toBe(13);
    expect(byRarity.get('rare')).toBe(23);
    expect(byRarity.get('epic')).toBe(17);
    expect(byRarity.get('legendary')).toBe(8);
    expect(byRarity.get('mythic')).toBe(4);
    expect(UPGRADES).toHaveLength(65);
  });

  it('every upgrade is internally consistent at every level', () => {
    for (const def of UPGRADES) {
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.tags.length).toBeGreaterThan(0);
      for (let level = 1; level <= def.maxLevel; level++) {
        const stats = computeStats({ [def.id]: level }, 0);
        for (const [key, value] of Object.entries(stats)) {
          if (typeof value === 'number') {
            expect(Number.isFinite(value), `${def.id} lv${level} produced a non-finite ${key}`).toBe(true);
          }
        }
        const text = def.describe(level);
        expect(text.length).toBeGreaterThan(6);
        expect(text, `${def.id} lv${level}: "${text}"`).not.toMatch(/NaN|undefined|Infinity/);
      }
      if (def.maxLevel > 1) expect(def.describe(def.maxLevel), def.id).not.toBe(def.describe(1));
    }
  });

  it('mythics are always the payoff of a committed build', () => {
    for (const def of UPGRADES.filter((u) => u.rarity === 'mythic')) {
      expect(def.requires, def.id).toBeDefined();
      expect(Object.keys(def.requires ?? {}).length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('computeStats', () => {
  it('starts from the baseline build', () => {
    const stats = computeStats({}, 0);
    expect(stats.ballCount).toBe(4);
    expect(stats.damageMult).toBe(1);
    expect(stats.critChance).toBeCloseTo(0.05);
  });

  it('folds upgrades at their total level', () => {
    expect(computeStats({ multiball: 3 }, 0).ballCount).toBe(7);
    expect(computeStats({ power: 2 }, 0).damageMult).toBeCloseTo(1.6);
    expect(computeStats({ crit: 3 }, 0).critChance).toBeCloseTo(0.41);
    expect(computeStats({ shield: 2 }, 0).maxHpBonus).toBe(2);
  });

  it('ignores levels above the cap', () => {
    expect(computeStats({ multiball: 99 }, 0).ballCount).toBe(4 + (UPGRADE_MAP.multiball?.maxLevel ?? 0));
  });

  it('growth scales with cleared levels only', () => {
    expect(computeStats({ growth: 2 }, 0).damageMult).toBeCloseTo(1);
    // +15% per level per upgrade level, additive: 2 × 15% × 5 cleared levels.
    expect(computeStats({ growth: 2 }, 5).damageMult).toBeCloseTo(2.5);
  });

  it('legendary overrides compose on top of the stacks they require', () => {
    expect(computeStats({ pierce: 2, phantom: 1 }, 0).pierceChance).toBe(1);
    expect(computeStats({ split: 3, recursion: 1 }, 0).splitChildren).toBe(true);
    expect(computeStats({ frost: 1, absolutezero: 1 }, 0).freezeChance).toBe(1);
  });

  it('is a pure function of its inputs', () => {
    const build = { fire: 3, explosive: 2, laser: 1, void: 2 };
    expect(computeStats(build, 4)).toEqual(computeStats({ ...build }, 4));
  });
});

describe('draft', () => {
  it('never offers a maxed or locked upgrade, and never duplicates', () => {
    const rng = new RNG(99);
    for (let i = 0; i < 3000; i++) {
      const levels = randomBuild(rng);
      const draft = rollDraft({ levels, level: rng.int(1, 30), rng });
      expect(draft.length).toBeLessThanOrEqual(3);
      expect(new Set(draft.map((d) => d.id)).size).toBe(draft.length);
      for (const option of draft) {
        expect(levels[option.id] ?? 0, `${option.id} is maxed`).toBeLessThan(option.maxLevel);
        expect(meetsRequires(option, levels), `${option.id} is locked`).toBe(true);
      }
    }
  });

  it('returns an empty draft when everything is maxed', () => {
    const levels = Object.fromEntries(UPGRADES.map((u) => [u.id, u.maxLevel]));
    expect(availableUpgrades(levels)).toEqual([]);
    expect(rollDraft({ levels, level: 20, rng: new RNG(1) })).toEqual([]);
  });

  it('offers three options whenever the pool allows', () => {
    const rng = new RNG(3);
    for (let i = 0; i < 300; i++) {
      expect(rollDraft({ levels: {}, level: rng.int(1, 15), rng }).length).toBe(3);
    }
  });

  it('cannot offer mythics before their prerequisites exist', () => {
    const rng = new RNG(17);
    const levels = { explosive: 5, void: 3, frost: 4 };
    for (let i = 0; i < 2000; i++) {
      for (const option of rollDraft({ levels, level: 30, rng })) {
        expect(option.rarity, option.id).not.toBe('mythic');
      }
    }
  });

  it('offers every upgrade across many drafts when a party is carried', () => {
    const rng = new RNG(2024);
    const seen = new Set<string>();
    for (let i = 0; i < 20_000; i++) {
      for (const option of rollDraft({
        levels: randomBuild(rng),
        level: rng.int(1, 20),
        rng,
        companions: true,
      }))
        seen.add(option.id);
    }
    expect([...seen].sort()).toEqual(UPGRADES.map((u) => u.id).sort());
  });

  it('the companion school is offered only while a party is carried', () => {
    const rng = new RNG(7);
    const school = UPGRADES.filter((u) => u.tags.includes('companion')).map((u) => u.id);
    expect(school.length).toBeGreaterThan(0);
    const seenWithout = new Set<string>();
    const seenWith = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const levels = randomBuild(rng);
      const level = rng.int(1, 20);
      for (const option of rollDraft({ levels, level, rng })) {
        expect(school, `${option.id} offered without a party`).not.toContain(option.id);
        seenWithout.add(option.id);
      }
      for (const option of rollDraft({ levels, level, rng, companions: true })) seenWith.add(option.id);
    }
    for (const id of school) expect(seenWith, `${id} never offered with a party`).toContain(id);
    expect(seenWithout.size).toBeGreaterThan(0);
  });

  it('shifts towards rare options as the run goes on and with luck', () => {
    const share = (
      rarity: keyof ReturnType<typeof rarityWeights>,
      w: ReturnType<typeof rarityWeights>,
    ): number => {
      const total = Object.values(w).reduce((sum, v) => sum + v, 0);
      return w[rarity] / total;
    };
    const early = rarityWeights(1, 0);
    const late = rarityWeights(15, 0);
    const lucky = rarityWeights(8, 3);
    const plain = rarityWeights(8, 0);
    expect(share('legendary', late)).toBeGreaterThan(share('legendary', early) * 2);
    expect(share('mythic', late)).toBeGreaterThan(share('mythic', early) * 3);
    expect(share('epic', lucky)).toBeGreaterThan(share('epic', plain));
    expect(share('common', lucky)).toBeLessThan(share('common', plain));
  });

  it('is deterministic for a given rng state', () => {
    const roll = (): string[] =>
      rollDraft({ levels: { fire: 1 }, level: 6, rng: new RNG(555) }).map((d) => d.id);
    expect(roll()).toEqual(roll());
  });

  it('holds the legendary-and-mythic share above its floor on the tables that never end', () => {
    const share = (w: ReturnType<typeof rarityWeights>): number => {
      const total = Object.values(w).reduce((sum, v) => sum + v, 0);
      return (w.legendary + w.mythic) / total;
    };
    for (const [level, luck] of [
      [26, 0],
      [45, 0],
      [120, 0],
      [120, 3],
    ] as const) {
      expect(
        share(rarityWeights(level, luck, true)),
        `deep level ${level}, luck ${luck}`,
      ).toBeGreaterThanOrEqual(0.1 - 1e-9);
    }
    // A campaign table keeps the exact shape it always had, however deep the level number —
    // the floor is the endless table's alone.
    expect(rarityWeights(120, 0)).toEqual({
      common: Math.max(30, 100 - 5 * 119),
      rare: 46 + 2.2 * 119,
      epic: 14 + 2.6 * 119,
      legendary: Math.min(22, 2.5 + 0.9 * 119),
      mythic: Math.min(7, 0.5 + 0.25 * 119),
    });
    expect(rarityWeights(5, 0)).toEqual({
      common: Math.max(30, 100 - 5 * 4),
      rare: 46 + 2.2 * 4,
      epic: 14 + 2.6 * 4,
      legendary: Math.min(22, 2.5 + 0.9 * 4),
      mythic: Math.min(7, 0.5 + 0.25 * 4),
    });
  });

  it('holds the floor in card space, where the deal actually counts', () => {
    // The share a run meets is weight × open-card count; with the pool's counts in hand the
    // lift is solved over that product. A committed build (every mythic's chain open) and a
    // mythics-closed one both land on the floor — the latter delivering it whole through its
    // legendaries alone.
    const share = (w: ReturnType<typeof rarityWeights>, counts: Record<string, number>): number => {
      const weighted = (rarity: keyof ReturnType<typeof rarityWeights>): number =>
        w[rarity] * (counts[rarity] ?? 0);
      const total =
        weighted('common') + weighted('rare') + weighted('epic') + weighted('legendary') + weighted('mythic');
      return (weighted('legendary') + weighted('mythic')) / total;
    };
    const committed = { common: 13, rare: 23, epic: 17, legendary: 8, mythic: 4 };
    const noMythics = { common: 13, rare: 23, epic: 10, legendary: 3, mythic: 0 };
    for (const counts of [committed, noMythics]) {
      for (const [level, luck] of [[26, 0], [45, 0], [120, 3]] as const) {
        expect(
          share(rarityWeights(level, luck, true, counts), counts),
          `card space, level ${level}, luck ${luck}`,
        ).toBeGreaterThanOrEqual(0.1 - 1e-9);
      }
    }
    // The floor never touches a campaign table, whatever the counts say.
    expect(rarityWeights(120, 0, false, committed)).toEqual(rarityWeights(120, 0));
  });

  it('deals a card-space floor share on a deep table', () => {
    // Through the deal itself: on a committed deep table the dealt share of legendary-and-mythic
    // cards reaches the floor's neighbourhood, where the weight-space floor landed near a third
    // of it. Sampling tolerance around 10% over this many draws is under half a point.
    const levels: Record<string, number> = {
      explosive: 2, chainreaction: 1, meltdown: 1, poison: 1, fire: 1, laser: 1, riposte: 1,
      weakline: 1, pierce: 3, split: 3, resonator: 2, capacitor: 2, laststand: 2, void: 2,
      singularity: 1, frost: 3, shock: 2, overclock: 1,
    };
    const dealt = (deep: boolean): { top: number; total: number } => {
      const rng = new RNG(97);
      let top = 0;
      let total = 0;
      for (let i = 0; i < 1500; i++) {
        for (const option of rollDraft({ levels, level: 45, rng, deep })) {
          if (option.rarity === 'legendary' || option.rarity === 'mythic') top++;
          total++;
        }
      }
      return { top, total };
    };
    const deep = dealt(true);
    expect(deep.total).toBeGreaterThan(0);
    expect(deep.top / deep.total).toBeGreaterThanOrEqual(0.085);
    expect(deep.top).toBeGreaterThan(dealt(false).top);
  });

  it('deals from the floored table through the deal itself, where the floor applies', () => {
    // The wiring, not the arithmetic: the same seed and build deal from the lifted weights
    // wherever the table never ends, and from the untouched ones everywhere else. The
    // floor holds a share of the table's weights, so the dealt top cards more than double.
    const levels = { pierce: 2, split: 3, frost: 2 };
    const topCards = (deep: boolean): number => {
      const rng = new RNG(31);
      let top = 0;
      for (let i = 0; i < 400; i++) {
        for (const option of rollDraft({ levels, level: 120, rng, deep })) {
          if (option.rarity === 'legendary' || option.rarity === 'mythic') top++;
        }
      }
      return top;
    };
    expect(topCards(false)).toBeGreaterThan(0);
    expect(topCards(true)).toBeGreaterThan(topCards(false) * 2);
  });
});
