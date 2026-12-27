import { rotationAt, skillSlots, type BuildPath, type PathId, type ResearchState } from './research';
import type { TrainingConfig } from './training';
import type { Session } from './session';
import { BOSSES } from './levels/definitions';
import { BOSS_EVERY } from './levels/generator';

interface TrialSpec {
  level: number;
  seed: number;
  extra: Record<string, number>;
  target: number;
}

/** Reproducible, short lattice encounters. Each has a separate optional star.
 * No starter, saved supplies, custom training options or companions can slip in. */
export const TRIALS: Record<PathId, TrialSpec> = {
  recursion: { level: 5, seed: 1, extra: { multiball: 1 }, target: 16 },
  supernova: { level: 15, seed: 1, extra: {}, target: 30 },
  rebound: { level: 5, seed: 2, extra: { riposte: 2, wide: 1, power: 1 }, target: 4 },
  eventhorizon: { level: 15, seed: 1, extra: { multiball: 1, power: 1 }, target: 100 },
  perpetuum: { level: 10, seed: 1, extra: { capacitor: 2, multiball: 1, power: 2 }, target: 2 },
  pinpoint: { level: 5, seed: 1, extra: { weakline: 2, power: 2, wide: 1 }, target: 5 },
};

export function trialBoss(id: PathId) {
  return BOSSES[TRIALS[id].level / BOSS_EVERY - 1];
}

export function trialConfig(path: BuildPath): TrainingConfig {
  const spec = TRIALS[path.id];
  return {
    level: spec.level,
    boss: trialBoss(path.id).id,
    difficulty: 'standard',
    starter: 'blank',
    upgrades: { ...path.needs, ...spec.extra },
    companions: [],
  };
}

export interface TrialResult {
  id: PathId;
  won: boolean;
  star: boolean;
  value: number;
  timeMs: number;
  record: boolean;
}

export class Trial {
  value = 0;

  private readonly featuredDay: string | null;

  constructor(
    readonly id: PathId,
    now = new Date(),
  ) {
    const rotation = rotationAt(now);
    this.featuredDay = rotation.today.id === id ? rotation.key : null;
  }

  /** Read the same single world during play and after it settles. No RNG or simulation writes. */
  sample(session: Session): void {
    const world = session.world;
    switch (this.id) {
      case 'recursion': {
        let count = 0;
        for (const ball of world.balls) if (ball.alive) count++;
        this.value = Math.max(this.value, count);
        break;
      }
      case 'supernova':
        this.value = Math.ceil(session.run.time);
        break;
      case 'rebound':
        this.value = world.parries;
        break;
      case 'eventhorizon':
        this.value = world.maxCombo;
        break;
      case 'perpetuum':
        this.value = world.overdrives;
        break;
      case 'pinpoint':
        this.value = world.perfects;
        break;
    }
  }

  get onTarget(): boolean {
    const target = TRIALS[this.id].target;
    return this.id === 'supernova' ? this.value <= target : this.value >= target;
  }

  finish(state: ResearchState, session: Session): TrialResult {
    this.sample(session);
    const { id, value } = this;
    const won = session.phase === 'draft' || session.phase === 'won';
    const timeMs = Math.max(1, Math.round(session.run.time * 1000));
    const record = won && timeMs < (state.bestMs[id] ?? Infinity);
    const star = won && this.onTarget;
    if (record) state.bestMs[id] = timeMs;
    if (star && !state.stars.includes(id)) {
      state.stars.push(id);
      if (state.equipped.length < skillSlots(state)) state.equipped.push(id);
    }
    if (won && this.featuredDay && this.featuredDay > state.rotation.last) {
      state.rotation.days++;
      state.rotation.last = this.featuredDay;
    }
    return { id, won, star, value, timeMs, record };
  }
}
