/**
 * The run checkpoint: a snapshot of one in-flight run, stored so an accidental close (a killed
 * tab, a swallowed browser) can put the player back where they were instead of losing the whole
 * run. Deliberate walks away clear it — a checkpoint exists only for runs that never got to end.
 *
 * Snapshot points are the level and draft boundaries (`Session` announces both as events), which
 * is what makes this cheap and complete: `Run` is plain data, and a level rebuilds itself exactly
 * from `seed + level + difficulty` (`Session.openLevel`), so bricks, balls and bullets never need
 * serializing. A resumed run restarts its current level — that wall's partial score goes with it,
 * which is also what keeps a checkpoint from becoming a mid-level undo.
 *
 * Lives under its own storage key and its own `version`, deliberately outside `SaveData`: the
 * meta save's schema never learns about it, old saves need no migration, and a stale or
 * unparseable checkpoint reads as "no checkpoint" — it can never brick the game.
 */

import { decodeSave, encodeSave } from '../core/savecodec';
import { readStored, removeStored, writeStored } from '../core/storage';
import { MAX_HP_BASE } from './config';
import { HIT_LOG_CAP, parseDealt, parseHitRecord, parseTaken, parseTakenSource } from './damageLog';
import { isCompanionId, isCompanionSkill, type CompanionPick } from './companions';
import { isDifficultyId } from './difficulty';
import { isSupplyId } from './economy/catalog';
import type { ReactionId } from './levels/definitions';
import { clampSpeedScale, clampSwarmVariant, type Run } from './run';
import type { SectorReward } from './session';
import { computeStats } from './upgrades/stats';
import { UPGRADE_MAP } from './upgrades/defs';
import type { Rarity } from './upgrades/types';
import type { Session } from './session';

export const CHECKPOINT_KEY = 'shatterverse.checkpoint.v1';

/** The run-start options a resume has to re-feed the session; `scoring` preserves the run's own flag. */
export interface CheckpointOptions {
  /** Display only: the session's grants already live in the build. Null when the run had none. */
  starterId: string | null;
  supplies: string[];
  companions: CompanionPick[];
  characterBoss: boolean;
  /** Whether the run records and pays. A resumed run keeps the flag it started with. */
  scoring: boolean;
}

/** Everything one snapshot point needs to put the run back, byte for byte where it matters. */
export interface CheckpointData {
  version: 1;
  savedAt: number;
  /** Where the player was; the restored session re-announces this phase on `start()`. */
  phase: 'playing' | 'draft';
  /** The cards on the table, by id — restored as they stood, never re-dealt. */
  draft: string[];
  rerolls: number;
  bans: string[];
  /**
   * The cards pinned on the draft's table (`Session.pins`); absent in snapshots older than them.
   * A pin lives and dies with its table, so this is empty away from a draft.
   */
  pins?: string[];
  /**
   * The pinned cards a reroll has already kept (`Session.pinKept`): dropping one of these
   * refunds nothing. Absent in snapshots older than the rule, and wherever `pins` is.
   */
  pinKept?: string[];
  introPicks: number;
  introTaken: number;
  introRarities?: Rarity[];
  /** The wave sector's clear bonus whose drafts are still owed; null outside a reward draft. */
  reward: SectorReward | null;
  /** How many of that bonus's drafts are still unspent; 0 when `reward` is null. */
  rewardPicks: number;
  /** The run verbatim: every field that rides from level to level. */
  run: Run;
  options: CheckpointOptions;
  /**
   * The swarm's own ladder, which no level boundary carries: the wave the feed stood on and the
   * xp clock as it stood. Absent everywhere else, and in swarm snapshots older than it.
   */
  swarm?: { wave: number; xpNext: number; drafts: number };
}

/** Snapshots the session and writes the checkpoint; a session past its end clears instead. */
export function saveCheckpoint(session: Session, scoring: boolean): void {
  const data = session.toCheckpoint(scoring);
  if (!data) {
    clearCheckpoint();
    return;
  }
  try {
    writeStored(CHECKPOINT_KEY, encodeSave(JSON.stringify(data)));
  } catch {
    // The game works fine without a checkpoint, like it does without the meta save.
  }
}

/** A deliberate walk away: the run was given up, so nothing may come back from it. */
export function clearCheckpoint(): void {
  removeStored(CHECKPOINT_KEY);
}

/** Reads the checkpoint; null when there is none, or when it fails its checksum or its repair. */
export function loadCheckpoint(): CheckpointData | null {
  let raw: unknown;
  try {
    const stored = readStored(CHECKPOINT_KEY);
    // Same contract as the meta save: a blob that fails its checksum decodes to null, and the
    // plaintext parse then throws — tampered and corrupted both read as "no checkpoint".
    raw = JSON.parse(decodeSave(stored) ?? stored ?? 'null');
  } catch {
    return null;
  }
  return parseCheckpoint(raw);
}

const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];

/** Coerces a stored checkpoint field by field, dropping anything malformed or from another era. */
export function parseCheckpoint(raw: unknown): CheckpointData | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<CheckpointData>;
  if (data.version !== 1) return null;
  const run = parseRun(data.run);
  if (!run) return null;
  const num = (value: unknown, fallback = 0): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const whole = (value: unknown, fallback = 0): number => Math.max(0, Math.floor(num(value, fallback)));
  const id = (value: unknown): string => (typeof value === 'string' ? value : '');
  const upgradeIds = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((one): one is string => typeof one === 'string' && UPGRADE_MAP[one] !== undefined)
      : [];
  const draft = upgradeIds(data.draft);
  const pins = upgradeIds(data.pins);
  // A kept mark only means something on a card that is pinned.
  const pinKept = upgradeIds(data.pinKept).filter((id) => pins.includes(id));
  const phase = data.phase === 'draft' && draft.length > 0 ? 'draft' : 'playing';
  const reward = parseReward(data.reward);
  const options = data.options;
  const supplies = Array.isArray(options?.supplies)
    ? options.supplies.filter((one): one is string => typeof one === 'string' && isSupplyId(one))
    : [];
  const companions: CompanionPick[] = [];
  if (Array.isArray(options?.companions)) {
    for (const pick of options.companions) {
      if (
        pick &&
        typeof pick === 'object' &&
        isCompanionId((pick as CompanionPick).id) &&
        !companions.some((kept) => kept.id === (pick as CompanionPick).id)
      ) {
        const id = (pick as CompanionPick).id;
        const skill = (pick as CompanionPick).skill;
        companions.push({
          id,
          auto: (pick as CompanionPick).auto === true,
          // The skill she was carried with, where it is one of hers: an older checkpoint, or one
          // from a build that knew her otherwise, opens with the one she comes with.
          ...(isCompanionSkill(id, skill) ? { skill } : {}),
        });
      }
    }
  }
  const introRarities = Array.isArray(data.introRarities)
    ? data.introRarities.filter((one): one is Rarity => RARITIES.includes(one))
    : undefined;
  const kept = data.swarm;
  const swarm =
    run.mode === 'swarm' && kept && typeof kept === 'object' && whole(kept.wave) > 0 && num(kept.xpNext) > 0
      ? { wave: whole(kept.wave), xpNext: num(kept.xpNext), drafts: whole(kept.drafts) }
      : undefined;
  return {
    version: 1,
    savedAt: whole(data.savedAt),
    phase,
    draft,
    rerolls: whole(data.rerolls),
    bans: upgradeIds(data.bans),
    ...(pins && pins.length > 0 ? { pins } : {}),
    ...(pinKept.length > 0 ? { pinKept } : {}),
    introPicks: whole(data.introPicks),
    introTaken: whole(data.introTaken),
    ...(introRarities && introRarities.length > 0 ? { introRarities } : {}),
    reward,
    rewardPicks: reward ? Math.min(reward.picks, Math.max(1, whole(data.rewardPicks, reward.pick))) : 0,
    run,
    ...(swarm ? { swarm } : {}),
    options: {
      starterId: id(options?.starterId) || null,
      supplies,
      companions,
      characterBoss: options?.characterBoss === true,
      scoring: options?.scoring !== false,
    },
  };
}

/** One wave sector's pending clear bonus; anything malformed reads as "no bonus pending". */
function parseReward(raw: unknown): SectorReward | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SectorReward>;
  const num = (value: unknown, fallback = 0): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const picks = Math.max(1, Math.floor(num(r.picks)));
  return {
    crystals: Math.max(0, Math.floor(num(r.crystals))),
    shield: Math.max(0, Math.floor(num(r.shield))),
    picks,
    pick: Math.min(picks, Math.max(1, Math.floor(num(r.pick, 1)))),
  };
}

/** Rebuilds the run: ids validated against the current roster, derived fields recomputed. */
function parseRun(raw: unknown): Run | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Run>;
  if (r.mode !== 'campaign' && r.mode !== 'endless' && r.mode !== 'swarm') return null;
  const num = (value: unknown, fallback = 0): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const whole = (value: unknown, fallback = 0): number => Math.max(0, Math.floor(num(value, fallback)));
  const upgrades: Record<string, number> = {};
  if (r.upgrades && typeof r.upgrades === 'object') {
    for (const [id, level] of Object.entries(r.upgrades)) {
      const def = UPGRADE_MAP[id];
      // A level the current roster no longer defines (an id renamed since the save) drops out.
      if (!def || typeof level !== 'number' || !Number.isFinite(level) || level <= 0) continue;
      upgrades[id] = Math.min(def.maxLevel, Math.floor(level));
    }
  }
  // Recomputed, never trusted: upgrade definitions may have moved on since the snapshot, and a
  // stale stat block would drift every later draft.
  const levelsCleared = whole(r.levelsCleared);
  const stats = computeStats(upgrades, levelsCleared);
  const bonusHp = whole(r.bonusHp);
  const maxHp = MAX_HP_BASE + stats.maxHpBonus + bonusHp;
  const history = Array.isArray(r.history) ? r.history.slice(-200).map(parseHistoryEntry) : [];
  const companionT: Record<string, number> = {};
  if (r.companionT && typeof r.companionT === 'object') {
    for (const [companion, clock] of Object.entries(r.companionT)) {
      if (typeof clock === 'number' && Number.isFinite(clock)) companionT[companion] = clock;
    }
  }
  return {
    mode: r.mode,
    // Same stream the run was started from; a settings-fixed seed cannot appear here because
    // fixed-seed runs never score, and unscored runs never checkpoint.
    seed: Math.floor(num(r.seed)),
    difficulty: isDifficultyId(r.difficulty) ? r.difficulty : 'standard',
    // A scaled run resumes scaled; snapshots from before the field existed read as normal.
    speedScale: clampSpeedScale(r.speedScale),
    // The feed a swarm run opened on resumes with it; anything else reads the standard ladder.
    swarmVariant: clampSwarmVariant(r.swarmVariant),
    level: Math.max(1, whole(r.level, 1)),
    levelsCleared,
    upgrades,
    stats,
    hp: Math.min(Math.max(0, num(r.hp, maxHp)), maxHp),
    maxHp,
    bonusHp,
    secondWindUsed: r.secondWindUsed === true,
    nextSupply: whole(r.nextSupply),
    queuedSupply: r.queuedSupply === 'boost' || r.queuedSupply === 'stop' || r.queuedSupply === 'pulse' ? r.queuedSupply : null,
    crystals: whole(r.crystals),
    // Fractional mid-level: the world keeps adding as bricks fall, and rounding here would
    // shave a little off the run every resume. finish.ts rounds once, at the settle.
    score: Math.max(0, num(r.score)),
    // The swarm mode's protocol clock; anything else reads it as zero, which is where it starts.
    xp: Math.max(0, num(r.xp)),
    time: Math.max(0, num(r.time)),
    kills: whole(r.kills),
    totalDamage: Math.max(0, num(r.totalDamage)),
    maxCombo: whole(r.maxCombo),
    damageTaken: Math.max(0, num(r.damageTaken)),
    companionCasts: whole(r.companionCasts),
    // The hit log and its totals: coerced record by record, so a stale or hand-edited snapshot
    // degrades to fewer lines rather than to a broken table. Old checkpoints without them
    // simply resume with an empty log.
    hits: Array.isArray(r.hits)
      ? r.hits
          .slice(-HIT_LOG_CAP)
          .map(parseHitRecord)
          .filter((one): one is NonNullable<typeof one> => one !== null)
      : [],
    takenBy: parseTaken(r.takenBy),
    takenBySource: parseTakenSource(r.takenBySource),
    dealtBy: parseDealt(r.dealtBy),
    history,
    reactions: Array.isArray(r.reactions)
      ? (r.reactions as unknown[]).filter((one): one is ReactionId => typeof one === 'string')
      : [],
    perfects: whole(r.perfects),
    capsules: whole(r.capsules),
    overdrives: whole(r.overdrives),
    reactionTriggers: whole(r.reactionTriggers),
    bosses: whole(r.bosses),
    blocks: whole(r.blocks),
    perfectBlocks: whole(r.perfectBlocks),
    parries: whole(r.parries),
    companionT,
  };
}

/** One per-level line of the run's history; anything malformed drops out of the table. */
function parseHistoryEntry(raw: unknown): Run['history'][number] {
  const r = (raw ?? {}) as Partial<Run['history'][number]>;
  const num = (value: unknown, fallback = 0): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return {
    level: Math.max(1, Math.floor(num(r.level, 1))),
    name: typeof r.name === 'string' ? r.name.slice(0, 24) : '',
    time: Math.max(0, num(r.time)),
    killed: Math.max(0, Math.floor(num(r.killed))),
    maxCombo: Math.max(0, Math.floor(num(r.maxCombo))),
    damageTaken: Math.max(0, num(r.damageTaken)),
  };
}
