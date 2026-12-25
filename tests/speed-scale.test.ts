import { describe, expect, it } from 'vitest';
import { parseCheckpoint } from '../src/game/checkpoint';
import { Session } from '../src/game/session';

const DT = 1 / 60;

/**
 * The scaled clock is a fast-forward of the same simulation: one multiplication inside
 * `Session.update`, so every subsystem — balls, bullets, the wall's descent, cooldowns,
 * timers — keeps its relative speed and no balance number moves. These tests pin that
 * contract: the clock scales exactly (at both doubled and tripled pace), the default path
 * is untouched, anything off the {1, 2, 3} ladder clamps, the pace survives a checkpoint,
 * and the physics holds together at up to three times the frame's travel.
 */
describe('scaled-speed runs', () => {
  it('doubles the simulated clock: run time advances at twice the frame', () => {
    const session = new Session('endless', 1234, { speedScale: 2 });
    session.start();
    const runT = session.run.time;
    session.update(0.1);
    expect(session.run.time - runT).toBeCloseTo(0.2, 10);
    // Past the opening countdown the world's own clock rides the same scale.
    for (let i = 0; i < 240; i++) session.update(DT);
    const worldT = session.world.time;
    session.update(0.1);
    expect(session.world.time - worldT).toBeCloseTo(0.2, 10);
  });

  it('triples the simulated clock at scale 3, in the run and past the countdown', () => {
    const session = new Session('endless', 1234, { speedScale: 3 });
    session.start();
    const runT = session.run.time;
    session.update(0.1);
    expect(session.run.time - runT).toBeCloseTo(0.3, 10);
    for (let i = 0; i < 240; i++) session.update(DT);
    const worldT = session.world.time;
    session.update(0.1);
    expect(session.world.time - worldT).toBeCloseTo(0.3, 10);
  });

  it('keeps the standard clock for every run opened without the option', () => {
    const session = new Session('endless', 1234);
    session.start();
    const runT = session.run.time;
    session.update(0.1);
    expect(session.run.time - runT).toBeCloseTo(0.1, 10);
    expect(session.run.speedScale).toBe(1);
  });

  it('clamps anything off the ladder to the standard pace', () => {
    expect(new Session('endless', 5, { speedScale: 4 }).run.speedScale).toBe(1);
    expect(new Session('endless', 5, { speedScale: 0 }).run.speedScale).toBe(1);
    expect(new Session('endless', 5, { speedScale: 2.5 }).run.speedScale).toBe(1);
    // The ladder itself holds: both scaled paces survive the clamp.
    expect(new Session('endless', 5, { speedScale: 2 }).run.speedScale).toBe(2);
    expect(new Session('endless', 5, { speedScale: 3 }).run.speedScale).toBe(3);
  });

  it('rides each scaled clock through a checkpoint and back', () => {
    for (const scale of [2, 3] as const) {
      const first = new Session('endless', 77, { speedScale: scale });
      first.start();
      first.update(DT);
      const cp = first.toCheckpoint(false);
      expect(cp).not.toBeNull();
      const back = new Session('endless', 77, { restore: cp! });
      back.start();
      expect(back.run.speedScale, `scale ${scale}`).toBe(scale);
    }
  });

  it('reads a snapshot from before the field existed as the standard pace', () => {
    const first = new Session('endless', 77, { speedScale: 2 });
    first.start();
    first.update(DT);
    const legacy = JSON.parse(JSON.stringify(first.toCheckpoint(false)));
    delete legacy.run.speedScale;
    const parsed = parseCheckpoint(legacy);
    expect(parsed).not.toBeNull();
    const back = new Session('endless', 77, { restore: parsed! });
    back.start();
    expect(back.run.speedScale).toBe(1);
  });

  it('plays scaled bot runs to a level clear with the physics intact', () => {
    for (const scale of [2, 3] as const) {
      const session = new Session('endless', 42, { speedScale: scale, bot: true });
      session.start();
      let simulated = 0;
      while (session.run.levelsCleared < 1 && simulated < 300) {
        if (session.phase === 'draft') session.choose(session.draft[0]?.id ?? '');
        session.update(DT);
        simulated += DT;
      }
      // The first endless wall falls well inside the budget at the normal pace; if a scaled
      // clock had broken the sweeps (tunneling, stuck balls), the clear would not arrive.
      expect(session.run.levelsCleared, `scale ${scale}`).toBeGreaterThanOrEqual(1);
      expect(session.world.state, `scale ${scale}`).not.toBe('dead');
    }
  });
});
