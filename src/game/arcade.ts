import { FUSIONS, type FusionId } from './fusion';
import { driveById, type DriveId } from './drives';
import { PATHS, recipe, validSkills, type PathId, type ResearchState } from './research';
import { BOSSES } from './levels/definitions';
import { BOSS_EVERY } from './levels/generator';
import type { Session } from './session';
import type { TrainingConfig } from './training';
import { TrickPlay } from './tricks';

export type ArcadeId = FusionId | DriveId | 'master';
export const MASTER_GOAL = 3;

/** Different brick bosses let each combination play out before the clear. */
const stages: Record<ArcadeId, { level: number; seed: number; extra: Record<string, number> }> = {
  starcore: { level: 10, seed: 3, extra: { shield: 1, capacitor: 1 } },
  crescent: { level: 10, seed: 3, extra: { shield: 1, multiball: 1 } },
  flarejet: { level: 10, seed: 3, extra: { shield: 1, power: 1 } },
  tidejet: { level: 10, seed: 3, extra: { shield: 1, speed: 1 } },
  coalesce: { level: 10, seed: 3, extra: { shield: 1, bigball: 1 } },
  network: { level: 10, seed: 3, extra: { multiball: 2, split: 2, power: 1 } },
  twins: { level: 10, seed: 4, extra: { bigball: 2, power: 1 } },
  crystal: { level: 10, seed: 2, extra: { frost: 3, laser: 2, multiball: 1 } },
  delay: { level: 10, seed: 3, extra: { explosive: 2, multiball: 1 } },
  fireworks: { level: 15, seed: 3, extra: { multiball: 1 } },
  collapse: { level: 20, seed: 3, extra: { void: 3, multiball: 2, power: 2, shield: 2 } },
  master: {
    level: 10,
    seed: 2,
    // Leave enough time for all three returns even after the rings send extra balls back.
    extra: { wide: 1, shield: 2, power: 2, multiball: 2, capacitor: 2, calibration: 1 },
  },
};

export function arcadeOpen(state: ResearchState, id: ArcadeId): boolean {
  return id === 'master'
    ? state.stars.length === PATHS.length
    : !!driveById(id) || FUSIONS.some((f) => f.id === id);
}

export function arcadeBoss(id: ArcadeId) {
  return BOSSES[stages[id].level / BOSS_EVERY - 1];
}

export function arcadeConfig(id: ArcadeId): TrainingConfig {
  const f = FUSIONS.find((f) => f.id === id);
  const drive = driveById(id);
  const upgrades: Record<string, number> = {};
  for (const card of f?.pair ?? drive?.upgrades ?? []) Object.assign(upgrades, recipe(card));
  return {
    level: stages[id].level,
    boss: arcadeBoss(id).id,
    difficulty: 'standard',
    starter: drive?.id ?? 'blank',
    upgrades: { ...upgrades, ...stages[id].extra },
    companions: [],
  };
}

export interface ArcadeResult {
  id: ArcadeId;
  won: boolean;
  casts: number;
  styles: number;
  timeMs: number;
  record: boolean;
}

/** Only equipped, earned skills can enter the unranked arena. Retry reuses the original kit. */
export class ArcadeRun {
  readonly skills: PathId[];
  readonly seed: number;
  constructor(
    readonly id: ArcadeId,
    state: ResearchState,
  ) {
    this.skills = validSkills(state, state.equipped);
    this.seed = stages[id].seed;
  }
  attach(session: Session): void {
    const play = new TrickPlay(session.world, this.skills);
    session.world.tricks = play;
    // Let the player use their chosen skill on the very first return.
    play.charge = 2;
    if (this.id === 'delay') session.world.timeStop = 3;
  }
  finish(state: ResearchState, session: Session): ArcadeResult {
    const id = this.id;
    const play = session.world.tricks!;
    const styles = play.moves.size;
    const won =
      (session.phase === 'draft' || session.phase === 'won') && (id !== 'master' || styles >= MASTER_GOAL);
    const timeMs = Math.max(1, Math.round(session.run.time * 1000));
    const record = won && timeMs < (state.fusionBest[id] ?? Infinity);
    if (record) state.fusionBest[id] = timeMs;
    return { id, won, casts: play.casts, styles, timeMs, record };
  }
}
