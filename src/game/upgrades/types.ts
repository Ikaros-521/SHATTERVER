export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

/** Build archetypes. Upgrades that share tags are offered together more often. */
export type Tag =
  | 'ball'
  | 'paddle'
  | 'damage'
  | 'fire'
  | 'frost'
  | 'shock'
  | 'poison'
  | 'void'
  | 'explosion'
  | 'laser'
  | 'time'
  | 'greed'
  | 'defense'
  | 'overdrive'
  /** The temporary-buff school: upgrades that make capsules come sooner, last longer, hit harder. */
  | 'resonance'
  /** The companion school: upgrades that make a carried party's casts come sooner, hit harder, reach further. */
  | 'companion';

/**
 * Data-driven upgrade definition.
 *
 * `apply` folds one owned upgrade (at its total level) into the flat stat block, and
 * `describe` renders the card text for a given total level. Everything else in the game reads
 * the resulting stats — no other code needs to know which upgrades exist.
 */
export interface UpgradeDef {
  id: string;
  name: string;
  /** Short English codename, displayed as flavour. */
  code: string;
  flavor: string;
  rarity: Rarity;
  maxLevel: number;
  tags: Tag[];
  /** Upgrade id → minimum level required before this one can be offered. */
  requires?: Record<string, number>;
  /** At least one of these protocols must be owned. */
  requiresAny?: readonly string[];
  apply: (stats: import('./stats').BuildStats, level: number) => void;
  describe: (level: number) => string;
}
