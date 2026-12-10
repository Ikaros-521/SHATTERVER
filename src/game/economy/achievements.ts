import { dict } from '../../core/i18n';
import type { Records, EconomyState } from '../../core/storage';
import { COMPANIONS, companionsAvailable } from '../companions';
import { UPGRADES } from '../upgrades/defs';

/**
 * Achievements — the honor layer above the wallet. Milestones pay the firsts and the records
 * (`milestones.ts`, unchanged); achievements grade the skill peaks and the long accumulation
 * into tiered ladders that settle automatically like everything else in this shop: no claim
 * step, small stardust per tier, nothing here can be bought.
 *
 * A def reads one number out of the save (`value`) and climbs a fixed tier ladder. Progress
 * lives in `EconomyState.achievements` as the number of tiers already settled per id, so a
 * settlement is always "pay the tiers between the old count and the new count" — idempotent,
 * and a save from an older build just re-climbs to where the counters already are.
 *
 * Copy lives in the UI dictionaries under `shop.ach.<id>` as `名称｜描述` (locale parity enforced
 * by the i18n tests); tier numbers render from these tables, never from the copy, so the board
 * can never promise a payout the settlement would not make.
 */

export interface AchievementTier {
  /** Progress value at which the tier completes. */
  at: number;
  /** Stardust paid when this tier settles. One-time by nature; bypasses the daily soft cap. */
  reward: number;
}

export interface AchievementDef {
  id: string;
  /** The progress this achievement grades, read straight off the save. */
  value: (records: Records, econ: EconomyState) => number;
  /** Ascending tier ladder; every tier settles once. */
  tiers: AchievementTier[];
}

const T = (at: number, reward: number): AchievementTier => ({ at, reward });

const ownedCount = (_r: Records, e: EconomyState): number =>
  e.skins.length + e.protocols.length + e.supplies.length;

const difficultyClears = (_r: Records, e: EconomyState): number =>
  Object.values(e.winsByDifficulty).filter((wins) => (wins ?? 0) > 0).length;

/** Companions this save may carry: bought, or cleared free on her own level. */
const companionCount = (r: Records, e: EconomyState): number =>
  companionsAvailable(
    e.companions,
    r.bestCampaign,
    Object.values(e.winsByDifficulty).some((wins) => (wins ?? 0) > 0) ? 1 : 0,
  ).length;

export const ACHIEVEMENTS: AchievementDef[] = [
  // Skill peaks — the best a single run has ever shown. The peaks fold in `settleEconomy`.
  {
    id: 'parryRun',
    value: (_r, e) => e.counters.bestParries,
    tiers: [T(3, 20), T(15, 60), T(50, 150)],
  },
  {
    // The block school's own peak: dead-centre stops, graded off the per-run peak like the
    // parry ladder beside it. Tiers set from the harness (bot median 128/run, max 223 —
    // a near-perfect ceiling; a careful human sits well under it).
    id: 'blockRun',
    value: (_r, e) => e.counters.bestPerfectBlocks,
    tiers: [T(15, 20), T(40, 60), T(80, 150)],
  },
  {
    id: 'overdriveRun',
    value: (_r, e) => e.counters.bestOverdrives,
    tiers: [T(3, 20), T(6, 60), T(10, 150)],
  },
  {
    id: 'perfectRun',
    value: (_r, e) => e.counters.bestPerfects,
    tiers: [T(10, 20), T(25, 60), T(50, 150)],
  },
  {
    id: 'flawlessRun',
    value: (_r, e) => e.counters.bestFlawless,
    tiers: [T(3, 20), T(5, 60), T(8, 150)],
  },
  {
    id: 'bossRun',
    value: (_r, e) => e.counters.bestBosses,
    tiers: [T(2, 20), T(3, 60), T(5, 150)],
  },
  // Long accumulation — lifetime counters the milestones never graded.
  {
    id: 'bricks',
    value: (_r, e) => e.counters.bricks,
    tiers: [T(10_000, 20), T(50_000, 60), T(200_000, 150), T(1_000_000, 400)],
  },
  {
    id: 'reactions',
    value: (_r, e) => e.counters.reactions,
    tiers: [T(50, 20), T(300, 60), T(1500, 150)],
  },
  {
    id: 'perfects',
    value: (_r, e) => e.counters.perfects,
    tiers: [T(50, 20), T(300, 60), T(1500, 150)],
  },
  {
    id: 'bosses',
    value: (_r, e) => e.counters.bosses,
    tiers: [T(10, 20), T(50, 60), T(200, 150)],
  },
  {
    id: 'runs',
    value: (r) => r.runs,
    tiers: [T(30, 20), T(150, 60), T(600, 150)],
  },
  {
    id: 'depth',
    value: (r) => r.bestEndless,
    tiers: [T(40, 60), T(70, 150), T(100, 400)],
  },
  {
    // The swarm ladder's own peak, graded off its own record (10/20/30 waves — the wave count
    // is the depth unit there, and it reads the record the milestones read).
    id: 'swarmRun',
    value: (r) => r.bestSwarm,
    tiers: [T(10, 20), T(20, 60), T(30, 150)],
  },
  {
    id: 'codex',
    value: (r) => r.discovered.length,
    tiers: [T(20, 20), T(40, 60), T(UPGRADES.length, 200)],
  },
  {
    id: 'collection',
    value: ownedCount,
    tiers: [T(6, 20), T(14, 60), T(26, 150)],
  },
  {
    // The companions a save may carry — bought with stardust **or cleared free on her own
    // level**. Counting only the shop-bought list undercounted every player who unlocked the
    // campaign way: her ladder now reads the same roster the party screen shows.
    id: 'companions',
    value: companionCount,
    tiers: [T(1, 20), T(3, 60), T(COMPANIONS.length, 200)],
  },
  {
    id: 'alltier',
    value: difficultyClears,
    tiers: [T(5, 500)],
  },
];

export const ACHIEVEMENT_MAP: Readonly<Record<string, AchievementDef>> = Object.fromEntries(
  ACHIEVEMENTS.map((def) => [def.id, def]),
);

/** The display name of an achievement, as the locale writes it. */
export function achievementName(id: string): string {
  return t(id).split('｜')[0] ?? id;
}

function t(id: string): string {
  const row = dict().shop.ach as Partial<Record<string, string>> | undefined;
  return row?.[id] ?? id;
}

export interface AchievementSettlement {
  /** Stardust paid for newly crossed tiers. */
  reward: number;
  /** Ids of achievements that advanced this run, for the payout line. */
  gained: string[];
}

/**
 * Settles every achievement whose ladder has grown past its recorded tier count. Idempotent:
 * re-running with no new progress pays nothing and touches nothing.
 */
export function settleAchievements(records: Records, econ: EconomyState): AchievementSettlement {
  let reward = 0;
  const gained: string[] = [];
  for (const def of ACHIEVEMENTS) {
    const reached = def.tiers.filter((tier) => def.value(records, econ) >= tier.at).length;
    const settled = econ.achievements[def.id] ?? 0;
    if (reached <= settled) continue;
    for (let tier = settled; tier < reached; tier++) reward += def.tiers[tier]?.reward ?? 0;
    econ.achievements[def.id] = reached;
    gained.push(def.id);
  }
  return { reward, gained };
}
