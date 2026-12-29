/**
 * The training ground's rule side: which boss stands on which boss level, at what difficulty,
 * carrying which build — and the session those choices open.
 *
 * Pure game rule, no DOM, no save: the panel (`ui/training.ts`) renders and edits a
 * {@link TrainingConfig}, the App's `startTraining` opens the session these helpers describe,
 * and a training run is born unrecorded — the App keeps `scoring` false and the save untouched.
 * The run ends the moment the boss level settles: her fall hands the next draft (or, at the
 * twenty-fifth, the campaign's end), a drained shield ends it mid-fight, and both come home
 * with a {@link TrainingSummary} instead of a results screen.
 *
 * Who may stand where is deliberately freer than a campaign: any boss of the codex roster may
 * take any boss level. A character keeps her own durability (cut from the curve at her home
 * level, see `character.ts`) while her attacks follow the level she stands on (`bossShots`'s
 * ladder), so the same cast can be watched against every depth and every difficulty tier.
 */

import type { CharacterDef } from './character';
import { BOSS_LOOP } from './characterBoss';
import { DIFFICULTY_MAP, difficultyOf, type DifficultyId } from './difficulty';
import { PROTOCOLS } from './economy/catalog';
import { BOSSES } from './levels/definitions';
import { BOSS_EVERY, CAMPAIGN_LENGTH, isBossLevel } from './levels/generator';
import { STARTERS, type Starter } from './starters';
import { DRIVES } from './drives';
import { isCompanionId, isCompanionSkill, type CompanionPick } from './companions';
import type { Session, SessionOptions } from './session';
import { UPGRADE_MAP } from './upgrades/defs';
import { availableUpgrades } from './upgrades/draft';

export const AMPLIFIER_BUILD = {
  combo: 1,
  relay: 2,
  laser: 1,
  orbital: 1,
  thunderhead: 1,
  widebeam: 1,
  pulseclock: 1,
  parallel: 1,
} as const;

/** The boss levels a training run may open on: every fifth sector, through the campaign's end. */
export const TRAINING_LEVELS: readonly number[] = (() => {
  const levels: number[] = [];
  for (let level = BOSS_EVERY; level <= CAMPAIGN_LENGTH; level += BOSS_EVERY) {
    if (isBossLevel(level)) levels.push(level);
  }
  return levels;
})();

/** Where a training run starts when nothing is chosen yet: the cast's first boss sector. */
export const DEFAULT_TRAINING_LEVEL = 10;

/** One boss the training ground can put on a level, straight from the codex's roster order. */
export interface TrainingBossOption {
  /** `'lattice'`, or the character def's id (`fox` / `vesper` / `hiyou` / `knight`). */
  id: string;
  kind: 'lattice' | 'character';
  /** The campaign level she stands on in normal play. */
  nativeLevel: number;
  /** 0xRRGGBB, the colour her fight leaves on the field. */
  color: number;
}

/** Every boss the training ground can cast, characters before lattice, campaign order. */
export function trainingBossOptions(): TrainingBossOption[] {
  const options: TrainingBossOption[] = [];
  for (const { level, def } of BOSS_LOOP) {
    options.push({ id: def.id, kind: 'character', nativeLevel: level, color: def.color });
  }
  BOSSES.forEach((def, index) => {
    options.push({ id: def.id, kind: 'lattice', nativeLevel: BOSS_EVERY * (index + 1), color: def.color });
  });
  return options;
}

/** The character a training pick names, or null for a lattice boss (and for any unknown id). */
export function trainingCharacterDef(pick: string): CharacterDef | null {
  return BOSS_LOOP.find((one) => one.def.id === pick)?.def ?? null;
}

/** The campaign level a pick stands at in normal play; the first boss level for anything unknown. */
export function trainingNativeLevel(pick: string): number {
  const looped = BOSS_LOOP.find((one) => one.def.id === pick);
  if (looped) return looped.level;
  const index = BOSSES.findIndex((one) => one.id === pick);
  return index >= 0 ? BOSS_EVERY * (index + 1) : TRAINING_LEVELS[0]!;
}

/** Everything a training run opens with, exactly as the panel left it. */
export interface TrainingConfig {
  /** The boss level the run opens on: one of `TRAINING_LEVELS`. */
  level: number;
  /** Who stands there: a character id, a lattice id, or `'native'` for the campaign's own cast. */
  boss: string;
  difficulty: DifficultyId;
  /** The opening protocol's id; unknown ids fall back to the blank protocol. */
  starter: string;
  /** The build brought in: upgrade id → level, clamped to each card's `maxLevel`. */
  upgrades: Record<string, number>;
  /** The companions carried, in turn order, each throwing on her own or at the player's word. Ownership is waived here. */
  companions: CompanionPick[];
}

/** Who stands on a level in normal play — what `'native'` resolves to. */
export function nativeBossIdAt(level: number): string {
  const looped = BOSS_LOOP.find((one) => one.level === level);
  if (looped) return looped.def.id;
  const index = Math.round(level / BOSS_EVERY) - 1;
  return BOSSES[index]?.id ?? '';
}

/** Heals a config a panel or a stored draft may have left half-formed: unknown ids drop, numbers clamp. */
export function normalizeTrainingConfig(raw: Partial<TrainingConfig> | null | undefined): TrainingConfig {
  const given = raw ?? {};
  const rawLevel = given.level;
  const level =
    rawLevel !== undefined && TRAINING_LEVELS.includes(rawLevel) ? rawLevel : DEFAULT_TRAINING_LEVEL;
  const rawDifficulty = given.difficulty;
  const difficulty =
    rawDifficulty !== undefined && rawDifficulty in DIFFICULTY_MAP ? rawDifficulty : 'standard';
  const rawBoss = given.boss;
  const boss =
    rawBoss !== undefined && rawBoss !== 'native' && trainingBossOptions().some((one) => one.id === rawBoss)
      ? rawBoss
      : nativeBossIdAt(level);
  const rawStarter = given.starter;
  const starter =
    rawStarter !== undefined && trainingStarters().some((one) => one.id === rawStarter) ? rawStarter : 'blank';
  const upgrades: Record<string, number> = {};
  for (const [id, cardLevel] of Object.entries(given.upgrades ?? {})) {
    const def = UPGRADE_MAP[id];
    if (!def || cardLevel <= 0) continue;
    upgrades[id] = Math.min(def.maxLevel, Math.floor(cardLevel));
  }
  // Any companion may be carried here, three at the most, once each; unknown ids drop.
  const seen = new Set<string>();
  const companions: CompanionPick[] = [];
  for (const pick of given.companions ?? []) {
    if (!pick || !isCompanionId(pick.id) || seen.has(pick.id)) continue;
    seen.add(pick.id);
    companions.push({
      id: pick.id,
      auto: pick.auto !== false,
      ...(isCompanionSkill(pick.id, pick.skill) ? { skill: pick.skill } : {}),
    });
    if (companions.length >= 3) break;
  }
  return { level, boss, difficulty, starter, upgrades, companions };
}

/** The roster a training run may open with: the free protocols and the shop's, ownership waived —
 * the training ground pays for nothing, so it checks for nothing either.
 */
export function trainingStarters(): Starter[] {
  return [...STARTERS, ...DRIVES, ...PROTOCOLS];
}

/** The starter a training run opens with: the chosen protocol carrying the picked build. */
export function trainingStarter(config: TrainingConfig): Starter {
  const base = trainingStarters().find((one) => one.id === config.starter) ?? STARTERS[0]!;
  const grants: Record<string, number> = { ...base.grants };
  for (const [id, level] of Object.entries(config.upgrades)) {
    const def = UPGRADE_MAP[id];
    if (!def || level <= 0) continue;
    grants[id] = Math.min(def.maxLevel, Math.floor(level));
  }
  return { ...base, grants };
}

/** The picks a campaign run holds entering a sector: one draft per cleared sector, so the Nth
 * sector opens on N-1 of them. The count the training ground's one-press deal dresses a build to.
 */
export function campaignPicksAt(level: number): number {
  return Math.max(0, level - 1);
}

/**
 * A whole build dealt at random: exactly {@link campaignPicksAt} picks spread over the card
 * pool, one card at a time among those with room left, so no card crosses its own cap and the
 * deal always lands on the count. The panel deals with one press and re-deals on the next;
 * `rng` is injectable so a test can pin the deal.
 */
export function randomTrainingBuild(level: number, rng: () => number = Math.random): Record<string, number> {
  const build: Record<string, number> = {};
  for (let picks = campaignPicksAt(level); picks > 0; picks--) {
    const open = availableUpgrades(build);
    if (open.length === 0) break;
    const def = open[Math.floor(rng() * open.length)]!;
    build[def.id] = (build[def.id] ?? 0) + 1;
  }
  return build;
}

/** The session options a training config opens: its level, its boss, its build, and nothing else. */
export function trainingSessionOptions(config: TrainingConfig): SessionOptions {
  const bossDef = trainingCharacterDef(config.boss);
  return {
    starter: trainingStarter(config),
    level: config.level,
    difficulty: difficultyOf(config.difficulty),
    // No carried supplies and no economy of any kind: the training ground is free.
    supplies: [],
    // The lattice stands wherever the level puts it; a named character stands wherever she was asked.
    characterBoss: bossDef !== null,
    ...(bossDef !== null ? { bossDef } : {}),
    companions: config.companions,
  };
}

/** How a finished training run reads on the way home. */
export interface TrainingSummary {
  won: boolean;
  /** Seconds the fight ran. */
  time: number;
  /** Shields left when it ended. */
  hp: number;
  maxHp: number;
  /** How much of the boss still stood: 0..1, or null where the level fights bricks alone. */
  bossLeft: number | null;
  /** The boss's name as the run met it (a character's plate, or the level's own). */
  bossName: string;
  level: number;
  difficulty: DifficultyId;
}

/** Reads a training session the moment it settles, before the App folds it away. */
export function summarizeTraining(session: Session, won: boolean): TrainingSummary {
  const world = session.world;
  const run = session.run;
  // A boss that fell reads as nothing standing: the lattice's hp freezes at its last frame once
  // the fight stops ticking, and a one-frame kill would otherwise report a nearly whole boss.
  const bossLeft = world.character
    ? world.character.state.defeated
      ? 0
      : world.character.state.integrity
    : world.boss
      ? world.boss.dead
        ? 0
        : world.boss.hp / Math.max(1, world.boss.maxHp)
      : null;
  return {
    won,
    time: run.time,
    hp: run.hp,
    maxHp: run.maxHp,
    bossLeft,
    bossName: world.character?.def.name ?? world.level.name,
    level: run.level,
    difficulty: run.difficulty as DifficultyId,
  };
}
