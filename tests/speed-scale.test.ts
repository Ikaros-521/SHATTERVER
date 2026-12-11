import { describe, expect, it } from 'vitest';
import { parseCheckpoint } from '../src/game/checkpoint';
import { Session } from '../src/game/session';

const DT = 1 / 60;

/**
 * The doubled clock is a fast-forward of the same simulation: one multiplication inside
 * `Session.update`, so every subsystem — balls, bullets, the wall's descent, cooldowns,
 * timers — keeps its relative speed and no balance number moves. These tests pin that
 * contract: the clock doubles exactly, the default path is untouched, the pace survives a
 * checkpoint, and the physics holds together at twice the frame's travel.
 */
describe('double-speed runs', () => {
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

  it('keeps the standard clock for every run opened without the option', () => {
    const session = new Session('endless', 1234);
    session.start();
    const runT = session.run.time;
    session.update(0.1);
    expect(session.run.time - runT).toBeCloseTo(0.1, 10);
    expect(session.run.speedScale).toBe(1);
  });

  it('clamps anything but 2 to the standard pace', () => {
    expect(new Session('endless', 5, { speedScale: 3 }).run.speedScale).toBe(1);
    expect(new Session('endless', 5, { speedScale: 0 }).run.speedScale).toBe(1);
  });

  it('rides the doubled clock through a checkpoint and back', () => {
    const first = new Session('endless', 77, { speedScale: 2 });
    first.start();
    first.update(DT);
    const cp = first.toCheckpoint(false);
    expect(cp).not.toBeNull();
    const back = new Session('endless', 77, { restore: cp! });
    back.start();
    expect(back.run.speedScale).toBe(2);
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

  it('plays a doubled bot run to a level clear with the physics intact', () => {
    const session = new Session('endless', 42, { speedScale: 2, bot: true });
    session.start();
    let simulated = 0;
    while (session.run.levelsCleared < 1 && simulated < 300) {
      if (session.phase === 'draft') session.choose(session.draft[0]?.id ?? '');
      session.update(DT);
      simulated += DT;
    }
    // The first endless wall falls well inside the budget at the normal pace; if the doubled
    // clock had broken the sweeps (tunneling, stuck balls), the clear would not arrive at all.
    expect(session.run.levelsCleared).toBeGreaterThanOrEqual(1);
    expect(session.world.state).not.toBe('dead');
  });
});
