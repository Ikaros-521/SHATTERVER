import { MAX_HP_BASE } from './config';
import { emptyDealt, emptyTaken, type DealtBy, type HitRecord, type TakenBy } from './damageLog';
import type { DifficultyId } from './difficulty';
import type { ReactionId } from './levels/definitions';
import { defaultStats, type BuildStats } from './upgrades/stats';

export type RunMode = 'campaign' | 'endless' | 'swarm';

/**
 * The clock rates a run may open at, as multiples of the standard pace. Everything else —
 * old snapshots, forged options, an uninitialized field — reads as the standard 1.
 */
export const SPEED_SCALES = [1, 2, 3] as const;
export type SpeedScale = (typeof SPEED_SCALES)[number];
export const clampSpeedScale = (value: unknown): SpeedScale =>
  value === 2 || value === 3 ? value : 1;

export interface LevelRecord {
  level: number;
  name: string;
  time: number;
  killed: number;
  maxCombo: number;
  damageTaken: number;
}

/** Everything that persists from level to level within one run. */
export interface Run {
  mode: RunMode;
  seed: number;
  /** Difficulty tier the run was started on. */
  difficulty: DifficultyId;
  /**
   * The run's clock rate, fixed when it opens: 2 or 3 plays the whole simulation (balls,
   * bullets, swaying bricks, cooldowns, timers) at that multiple of the standard speed.
   * Endless and swarm only — the campaign and the daily challenge always run at 1. Plain
   * data, so a checkpoint carries it like any other field and a restored run keeps the pace
   * it began with.
   */
  speedScale: SpeedScale;
  /** 1-based index of the level currently being played. */
  level: number;
  levelsCleared: number;
  /** upgrade id → level */
  upgrades: Record<string, number>;
  stats: BuildStats;
  hp: number;
  maxHp: number;
  /** Extra shield capacity from a carried supply, on top of upgrades. 0 without one. */
  bonusHp: number;
  /** 「续战核心」 is single-use per run; the flag lives here because worlds are per level. */
  secondWindUsed: boolean;
  crystals: number;
  score: number;
  /**
   * The swarm mode's protocol clock (`session.ts`): damage dealt since the last draft, in raw
   * points. A swarm never ends a level, so the drafts ride this instead of the level count.
   */
  xp: number;
  time: number;
  kills: number;
  totalDamage: number;
  maxCombo: number;
  damageTaken: number;
  /**
   * The run's hit log (`damageLog.ts`): every shield loss, newest last, in a ring capped at 120
   * entries. What the in-run panel, the results cause block and the diagnostics readout all
   * read. Plain data, so a checkpoint carries it like any other field.
   */
  hits: HitRecord[];
  /** Shields lost, by kind (`HitKind`), over the whole run. Keeps counting past the ring's cap. */
  takenBy: TakenBy;
  /** Shields lost, by source — `boss/move` keys — so the head source can be named. */
  takenBySource: Record<string, number>;
  /** Damage dealt, by the `DamageSource` categories, folded from each level as it ends. */
  dealtBy: DealtBy;
  history: LevelRecord[];
  /** Elemental reactions discovered this run. */
  reactions: ReactionId[];
  /** Run-wide play counters, folded from each level at its end. Milestone food. */
  perfects: number;
  capsules: number;
  overdrives: number;
  reactionTriggers: number;
  bosses: number;
  /** Shots the paddle stopped, how many of those stopped dead on its centre, and how many of
   * those blocks 「弹反协议」 batted back while a charge held. */
  blocks: number;
  perfectBlocks: number;
  parries: number;
  /** Companion skills cast this run (manual and automatic); the daily casts mission reads it. */
  companionCasts: number;
  /**
   * Each carried companion's own clock (`companions.ts`): seconds she has charged, keyed by her
   * id, never more than one cast costs. Clocks ride the run — part-charged is part-charged on
   * the next level too — and a companion joins with whatever share her place in the party opens.
   */
  companionT: Record<string, number>;
}

export function createRun(mode: RunMode, seed: number): Run {
  return {
    mode,
    seed,
    difficulty: 'standard',
    speedScale: 1,
    level: 1,
    levelsCleared: 0,
    upgrades: {},
    stats: defaultStats(),
    hp: MAX_HP_BASE,
    maxHp: MAX_HP_BASE,
    bonusHp: 0,
    secondWindUsed: false,
    crystals: 0,
    score: 0,
    xp: 0,
    time: 0,
    kills: 0,
    totalDamage: 0,
    maxCombo: 0,
    damageTaken: 0,
    hits: [],
    takenBy: emptyTaken(),
    takenBySource: {},
    dealtBy: emptyDealt(),
    history: [],
    reactions: [],
    perfects: 0,
    capsules: 0,
    overdrives: 0,
    reactionTriggers: 0,
    bosses: 0,
    blocks: 0,
    perfectBlocks: 0,
    parries: 0,
    companionCasts: 0,
    companionT: {},
  };
}
