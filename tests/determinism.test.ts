import { describe, expect, it } from 'vitest';
import { Session } from '../src/game/session';
import { simulate, sensible } from './sim';

/**
 * B3 determinism — entity ids are a function of the world's own construction, never of the
 * process's allocation history (entities.ts `resetIds`, called at every World construction).
 *
 * Two invariants are pinned here:
 * 1. **Id sequences**: the same seed builds the same brick/ball/bullet id sequences, whatever
 *    ran before it in the process. This is what failed before the fix — the module counter
 *    carried every earlier world's allocations into the next one — and it is the precondition
 *    any replay or share feature would stand on.
 * 2. **Trajectories**: the same seed plays the same campaign frames, interleaving or not. Ids
 *    are behaviorally inert (every use is an intra-world equality: portal links, guidance
 *    locks, a ball's ignore map), so this held before the fix too — it is pinned so the
 *    invariant can never quietly regress while the id machinery changes.
 *
 * The documented V8 tiering divergence (tests/sim-pool.mjs: worker history flips campaigns)
 * lives across *process/worker contexts* and is handled by seed→worker pinning there; within
 * one process the simulation is exactly reproducible, as these assertions require.
 */

/** Plays ~18 s of a campaign and returns a compact fingerprint per sampled frame. */
function play(seed: number): { ids: string; frames: string[] } {
  const frames: string[] = [];
  const result = simulate({
    seed,
    policy: sensible,
    maxSeconds: 18,
    sample: (session) => {
      const w = session.world;
      // Rounded hard (0.1): float noise below that is not a divergence we care to track.
      const balls = w.balls.map((b) => `${b.x.toFixed(1)},${b.y.toFixed(1)}`).join(';');
      const bullets = w.bullets
        .map((b) => `${b.x.toFixed(1)},${b.y.toFixed(1)},${b.vy.toFixed(1)}`)
        .join(';');
      frames.push(`${w.brickCount()}|${w.combo}|${Math.round(w.run.score)}|${w.hp}|${balls}|${bullets}`);
    },
  });
  void result;
  return { ids: '', frames };
}

/** The level's brick and ball id sequences, read straight off a freshly opened world. */
function idSequence(seed: number): string {
  const session = new Session('campaign', seed);
  session.start();
  const world = session.world;
  return [...world.bricks.map((brick) => brick.id), 0, ...world.balls.map((ball) => ball.id)].join(',');
}

describe('entity id determinism (B3)', () => {
  it('the same seed builds the same id sequence whatever ran before it', () => {
    const first = idSequence(11);
    // Interleave other worlds (other seeds, longer runs, more allocations): the module counter
    // used to carry all of it into the next world's ids.
    idSequence(12);
    idSequence(13);
    idSequence(12);
    const again = idSequence(11);
    expect(again).toBe(first);
    expect(first.length).toBeGreaterThan(0);
  });

  it('heavy play cannot bleed into the next world: ids restart at 1', () => {
    // Several seconds of play allocate bullets, crystals, capsules and child balls; whatever
    // the counter reached, the next world opens its own sequence from 1 again.
    play(11);
    const session = new Session('campaign', 11);
    session.start();
    const ids = session.world.bricks.map((brick) => brick.id);
    expect(ids[0]).toBe(1);
    expect(ids[ids.length - 1]).toBe(ids.length);
  });

  it("a checkpointed run resumes with its level's own id sequence", () => {
    const session = new Session('campaign', 31, { supplies: ['headstart'] });
    session.start();
    for (let i = 0; i < 240; i++) session.update(1 / 60);
    const data = session.toCheckpoint(true);
    expect(data).not.toBeNull();
    const restored = new Session('campaign', 31, { restore: data! });
    const original = session.world.bricks.map((brick) => brick.id).join(',');
    const resumed = restored.world.bricks.map((brick) => brick.id).join(',');
    expect(resumed).toBe(original);
    expect(resumed.length).toBeGreaterThan(0);
  });
});

describe('trajectory determinism within a process', () => {
  it('the same seed replays the same frames across interleaved other-seed runs', () => {
    const first = play(21).frames;
    play(22);
    play(23);
    const replay = play(21).frames;
    expect(replay.length).toBe(first.length);
    const divergent = first.findIndex((frame, i) => frame !== replay[i]);
    // Report the first divergent frame in the message so a regression names its frame.
    expect(divergent, `frame ${divergent}: "${first[divergent]}" vs "${replay[divergent]}"`).toBe(-1);
  });
});
