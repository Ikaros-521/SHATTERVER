import { RNG } from '../src/core/rng';
import { Session } from '../src/game/session';
import { sensible } from './sim';

export interface BossTask {
  kind: 'boss';
  seed: number;
  levels: readonly number[];
  /** The build shows no character: every boss level stands its lattice boss. Default shows them. */
  characterBoss?: boolean;
}

export interface BossFightData {
  time: number;
  cleared: boolean;
  balls: number;
  plainRush: number;
  volleyAll: number;
  visuals: (string | undefined)[];
  phases: number[];
  homing: number;
}

export interface BossTaskResult {
  kind: 'boss';
  fights: Record<number, BossFightData>;
}

const DT = 1 / 60;

export function runSimTask(task: BossTask): BossTaskResult {
  const { seed, levels } = task;
  const session = new Session('campaign', seed, { bot: true, characterBoss: task.characterBoss ?? true });
  const rng = new RNG(seed ^ 0x5eed);
  session.events.on('draft', () => {
    const pick = sensible(session.draft, session.run.upgrades, rng);
    if (pick) session.choose(pick.id);
    else session.skip();
  });

  const tracked = new Map<
    number,
    { out: BossFightData; visualSet: Set<string | undefined>; top: number; opened: boolean }
  >();
  for (const level of levels) {
    tracked.set(level, {
      out: {
        time: 0,
        cleared: false,
        balls: 0,
        plainRush: 0,
        volleyAll: 0,
        visuals: [],
        phases: [0, 0, 0, 0],
        homing: 0,
      },
      visualSet: new Set(),
      top: 0,
      opened: false,
    });
  }

  const maxLevel = levels[levels.length - 1] ?? 0;
  for (let frames = 0; session.phase === 'playing' && frames * DT < 3000; frames++) {
    session.update(DT);
    const world = session.world;
    const state = tracked.get(world.level.index);
    if (state && world.state === 'playing') {
      const { out, visualSet } = state;
      if (!state.opened) {
        state.opened = true;
        out.balls = world.balls.length;
        out.homing = session.run.upgrades.homing ?? 0;
        state.top = 0;
      }
      const phase = world.character?.state.phase ?? 1;
      out.phases[phase - 1]! += DT;
      const fresh = world.bullets.filter((bullet) => bullet.id > state.top);
      for (const bullet of fresh) {
        state.top = Math.max(state.top, bullet.id);
        visualSet.add(bullet.big ? 'orb' : bullet.visual);
      }
      if (fresh.length >= 6) out.volleyAll++;
      if (fresh.filter((bullet) => !bullet.visual && !bullet.big).length >= 6) out.plainRush++;
    }
    if (session.run.history.some((entry) => entry.level === maxLevel)) break;
  }

  for (const entry of session.run.history) {
    const state = tracked.get(entry.level);
    if (state) {
      state.out.time = entry.time;
      state.out.cleared = true;
    }
  }

  const fights: Record<number, BossFightData> = {};
  for (const [level, state] of tracked) {
    state.out.visuals = [...state.visualSet];
    fights[level] = state.out;
  }
  return { kind: 'boss', fights };
}
