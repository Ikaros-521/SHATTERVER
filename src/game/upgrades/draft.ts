import type { RNG } from '../../core/rng';
import type { UpgradeDef } from './types';
import { UPGRADES } from './defs';

/** Tags broad enough that owning them should not bias the draft towards anything in particular. */
const GENERIC_TAGS = new Set(['ball', 'damage', 'paddle', 'greed', 'defense']);

/**
 * Base share of each rarity at a given level and luck.
 *
 * Early levels are mostly commons so the first decisions are legible; legendaries and mythics
 * ramp up as the run goes on. Luck tilts the table towards the top end.
 *
 * Legendary and mythic weights are absolute caps, so their share of the table sinks as the rare
 * and epic weights climb with level — past the midgame the deepest runs would see the least of
 * exactly the cards that finish a build. From that depth on, their combined share is held above
 * a floor, each keeping its share of the other — but only where the run never ends: a campaign
 * arc closes before the share sinks that far, and its fights keep the table they were tuned on.
 *
 * The floor is held in card space when the caller knows how many open cards each rarity fields
 * (`rollDraft` always does): the deal weights every card by its rarity, so the share a run
 * actually meets is weight × card count — and plain weight-space arithmetic promised ten per
 * cent while the table dealt about a third of it. Callers without counts keep the weight-space
 * floor: the table's own shape is what they read.
 */
const LEGENDARY_SHARE_FLOOR = 0.1;
/** The level (1-based) from which the legendary-and-mythic share floor holds on a deep table. */
const LEGENDARY_SHARE_FROM_LEVEL = 26;

/** Open-card counts per rarity, as far as the caller knows them. */
type RarityCounts = Partial<Record<UpgradeDef['rarity'], number>>;

export function rarityWeights(
  level: number,
  luck: number,
  deep = false,
  counts?: RarityCounts,
): Record<UpgradeDef['rarity'], number> {
  const l = Math.max(1, level) - 1;
  const k = Math.max(0, luck);
  const weights = {
    common: Math.max(30, 100 - 5 * l) * (1 - 0.1 * k),
    rare: (46 + 2.2 * l) * (1 + 0.12 * k),
    epic: (14 + 2.6 * l) * (1 + 0.22 * k),
    legendary: Math.min(22, 2.5 + 0.9 * l) * (1 + 0.35 * k),
    mythic: Math.min(7, 0.5 + 0.25 * l) * (1 + 0.5 * k),
  };
  if (deep && level >= LEGENDARY_SHARE_FROM_LEVEL) {
    // Solve top' / (rest + top') = floor for top', then scale both top weights to reach it —
    // over whatever the share of the deal is counted in (see the doc above).
    if (counts) {
      const countOf = (rarity: UpgradeDef['rarity']): number => counts[rarity] ?? 0;
      const topWeight =
        weights.legendary * countOf('legendary') + weights.mythic * countOf('mythic');
      const rest =
        weights.common * countOf('common') +
        weights.rare * countOf('rare') +
        weights.epic * countOf('epic');
      if (topWeight > 0 && topWeight / (rest + topWeight) < LEGENDARY_SHARE_FLOOR) {
        const lift = (LEGENDARY_SHARE_FLOOR * rest) / ((1 - LEGENDARY_SHARE_FLOOR) * topWeight);
        weights.legendary *= lift;
        weights.mythic *= lift;
      }
    } else {
      const total =
        weights.common + weights.rare + weights.epic + weights.legendary + weights.mythic;
      const top = weights.legendary + weights.mythic;
      if (top > 0 && top / total < LEGENDARY_SHARE_FLOOR) {
        const lift = (LEGENDARY_SHARE_FLOOR * (total - top)) / ((1 - LEGENDARY_SHARE_FLOOR) * top);
        weights.legendary *= lift;
        weights.mythic *= lift;
      }
    }
  }
  return weights;
}

export function meetsRequires(def: UpgradeDef, levels: Record<string, number>): boolean {
  if (!def.requires) return true;
  return Object.entries(def.requires).every(([id, min]) => (levels[id] ?? 0) >= min);
}

/** Upgrades that can still be taken: below max level, with prerequisites satisfied. */
export function availableUpgrades(levels: Record<string, number>): UpgradeDef[] {
  return UPGRADES.filter((u) => (levels[u.id] ?? 0) < u.maxLevel && meetsRequires(u, levels));
}

/**
 * Owned upgrades whose requirement on `id` outlives dropping `id` to `nextLevel`: they would sit
 * in the build without their prerequisite, so the drop cannot happen until they are gone. For a
 * full removal pass 0; for a one-level discard pass the level it would fall to.
 */
export function dependentsBrokenBy(
  id: string,
  levels: Record<string, number>,
  nextLevel: number,
): UpgradeDef[] {
  return UPGRADES.filter((u) => (levels[u.id] ?? 0) > 0 && (u.requires?.[id] ?? 0) > nextLevel);
}

function synergyBoost(def: UpgradeDef, owned: Set<string>): number {
  let matches = 0;
  for (const tag of def.tags) if (!GENERIC_TAGS.has(tag) && owned.has(tag)) matches++;
  return 1 + 0.7 * matches;
}

/**
 * 「钉选」: the cards the player pinned this run draw this much heavier within their rarity —
 * a hand on the scale, not a reroll of it. A pin cannot summon a rarity the table would not
 * have dealt, and a bot never pins, so every balance gate holds by construction; the point is
 * that a human's build intent outranks the tag heuristic's guess. Two pins at most: a whole
 * pinned pool would just be a private game.
 */
export const PIN_BOOST = 1.4;
export const PIN_MAX = 2;

export interface DraftOptions {
  levels: Record<string, number>;
  level: number;
  rng: RNG;
  count?: number;
  /** Restricts the pool to these rarities; unset or empty means every open rarity competes. */
  rarities?: readonly UpgradeDef['rarity'][];
  /** Upgrade ids the draft must not offer (e.g. what an opening self-pick already granted). */
  exclude?: readonly string[];
  /**
   * Whether the run carries a companion party. The companion school reads only through the
   * party's own clocks, so without one its cards are offered nowhere — the pool a party-less
   * roll sees is exactly the pool it always saw.
   */
  companions?: boolean;
  /**
   * Set when the table is dealt to an endless run: the deep-table share floor applies.
   * Campaign and swarm tables are dealt exactly as they always were.
   */
  deep?: boolean;
  /** The run's pinned card ids (`Session.pins`): each draws `PIN_BOOST` heavier in its rarity. */
  pins?: readonly string[];
}

/**
 * Rolls a draft of distinct upgrades.
 *
 * A rarity is drawn first (so the distribution is explicit and testable), then an upgrade of that
 * rarity. Upgrades that share an archetype tag with the current build are weighted up, which is
 * what makes builds cohere without ever forcing a choice.
 */
export function rollDraft(options: DraftOptions): UpgradeDef[] {
  const { levels, level, rng } = options;
  const count = options.count ?? 3;
  const luck = levels.lucky ?? 0;
  const pins = options.pins;

  const owned = new Set<string>();
  for (const def of UPGRADES) if ((levels[def.id] ?? 0) > 0) for (const tag of def.tags) owned.add(tag);

  const band = options.rarities?.length ? new Set(options.rarities) : null;
  const excluded = options.exclude?.length ? new Set(options.exclude) : null;
  const withParty = options.companions ?? false;
  const pool = availableUpgrades(levels).filter(
    (u) =>
      (!band || band.has(u.rarity)) &&
      (!excluded || !excluded.has(u.id)) &&
      (withParty || !u.tags.includes('companion')),
  );
  const picked: UpgradeDef[] = [];
  // The floor reads the open pool: a rarity's weight buys its share of the cards actually
  // dealt, so the lift is solved over the pool's own per-rarity counts (`rarityWeights`).
  const counts: Record<UpgradeDef['rarity'], number> = {
    common: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
    mythic: 0,
  };
  for (const option of pool) counts[option.rarity]++;
  const weights = rarityWeights(level, luck, options.deep ?? false, counts);

  for (let i = 0; i < count; i++) {
    const remaining = pool.filter((u) => !picked.includes(u));
    if (remaining.length === 0) break;

    // Only let rarities that can actually be fulfilled compete for the roll.
    const open = remaining.filter((u) => weights[u.rarity] > 0);
    const rarity = rng.weighted(open, (u) => weights[u.rarity])?.rarity;
    const tier = remaining.filter((u) => u.rarity === rarity);
    const choice =
      rng.weighted(tier, (u) => synergyBoost(u, owned) * (pins?.includes(u.id) ? PIN_BOOST : 1)) ??
      rng.pick(remaining);
    picked.push(choice);
  }
  return picked;
}
