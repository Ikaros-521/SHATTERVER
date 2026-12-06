import { describe, expect, it } from 'vitest';
import { RNG, hashCombine } from '../src/core/rng';
import { SWARM_BOSS_EVERY, SWARM_SPAWN_THRESHOLD, SWARM_XP_FIRST } from '../src/game/config';
import { buildWaveCells } from '../src/game/levels/generator';
import { Session } from '../src/game/session';
import type { World } from '../src/game/world';

const DT = 1 / 60;

/** A swarm session; `autoDraft` makes the drafts take their first option blind. */
function swarmSession(seed: number, options: { bot?: boolean; autoDraft?: boolean } = {}): Session {
  const session = new Session('swarm', seed, { bot: options.bot ?? false });
  if (options.autoDraft) {
    session.events.on('draft', () => {
      session.choose(session.draft[0]?.id ?? '');
    });
  }
  session.start();
  return session;
}

/** Runs the session until `done` holds or `seconds` pass. */
function play(session: Session, done: () => boolean, seconds: number): void {
  let t = 0;
  while (!done() && t < seconds) {
    session.update(DT);
    t += DT;
  }
}

/** Live, plain (non-boss, non-poured) bricks standing in the world. */
function plainBricks(world: World): typeof world.bricks {
  return world.bricks.filter((brick) => !brick.dead && !brick.poured && !brick.boss);
}

function liveBricks(world: World): number {
  return plainBricks(world).length;
}

describe('swarm: wave walls', () => {
  it('opens with a first wave that bricks the field', () => {
    const session = swarmSession(42);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    expect(world.state).toBe('playing');
    expect(world.streamWave).toBe(1);
    expect(liveBricks(world)).toBeGreaterThan(0);
    // The world never clears in the swarm: only a death ends it.
    expect(world.level.waves).toBe(1);
  });

  it('draws the same wave wall from the same seed and wave number', () => {
    const wave = 3;
    const depth = wave * 2;
    const a = buildWaveCells(depth, new RNG(hashCombine(1234, 1, 0x5477)));
    const b = buildWaveCells(depth, new RNG(hashCombine(1234, 1, 0x5477)));
    expect(a.length).toBe(b.length);
    expect(a.map((c) => `${c.col}:${c.row}:${c.type}:${c.color}`)).toEqual(
      b.map((c) => `${c.col}:${c.row}:${c.type}:${c.color}`),
    );
  });

  it('pours the next wave when the field thins to the threshold', () => {
    const session = swarmSession(7);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    const before = world.streamWave;
    for (const brick of world.bricks) {
      if (!brick.dead && !brick.poured) world.killBrick(brick, {
        x: brick.x,
        y: brick.y,
        power: 1,
        source: 'ball',
        ball: null,
        crit: false,
        explosion: false,
      });
    }
    play(session, () => world.streamWave > before, 5);
    expect(world.streamWave).toBe(before + 1);
    expect(liveBricks(world)).toBeGreaterThan(SWARM_SPAWN_THRESHOLD);
  });

  it('streamed bricks sink in above the field and park at their slots', () => {
    const session = swarmSession(9);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    for (const brick of world.bricks) {
      if (!brick.dead && !brick.poured) world.killBrick(brick, {
        x: brick.x,
        y: brick.y,
        power: 1,
        source: 'ball',
        ball: null,
        crit: false,
        explosion: false,
      });
    }
    play(session, () => world.streamWave > 1, 5);
    // Right after pouring, the wave's bricks carry a sink speed and a resting place.
    const sinking = world.bricks.filter((b) => !b.dead && !b.poured && b.vy > 0);
    expect(sinking.length).toBeGreaterThan(0);
    for (const brick of sinking) expect(brick.restY).not.toBeNull();
    // And they settle: after sinking they park, and the field moves them like the rest.
    play(session, () => world.bricks.every((b) => b.dead || b.poured || b.vy === 0), 20);
    const parked = world.bricks.filter((b) => !b.dead && !b.poured);
    expect(parked.length).toBeGreaterThan(0);
    for (const brick of parked) expect(brick.vy).toBe(0);
  });
});

describe('swarm: boss waves', () => {
  it('stands a boss on every fifth wave, and the feed waits while she holds', () => {
    const session = swarmSession(11);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    // Walk the feed to the boss wave by shattering each wave's plain wall (the boss's own body
    // stays: shattering it would defeat her a wave early).
    while (world.streamWave < SWARM_BOSS_EVERY) {
      const before = world.streamWave;
      for (const brick of plainBricks(world)) {
        world.killBrick(brick, {
        x: brick.x,
        y: brick.y,
        power: 1,
        source: 'ball',
        ball: null,
        crit: false,
        explosion: false,
      });
      }
      play(session, () => world.streamWave > before, 10);
    }
    expect(world.streamWave).toBe(SWARM_BOSS_EVERY);
    expect(world.boss).not.toBeNull();
    expect(world.boss?.dead).toBe(false);
    expect(world.bricks.some((b) => b.boss)).toBe(true);
    // The wall she guards: shattering the plain bricks must not pour another wave past her.
    for (const brick of plainBricks(world)) {
      world.killBrick(brick, {
        x: brick.x,
        y: brick.y,
        power: 1,
        source: 'ball',
        ball: null,
        crit: false,
        explosion: false,
      });
    }
    const frozen = world.streamWave;
    play(session, () => false, 2);
    expect(world.streamWave).toBe(frozen);
    expect(world.boss?.dead).toBe(false);
  });

  it('resumes the feed when the boss falls', () => {
    const session = swarmSession(13);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    while (world.streamWave < SWARM_BOSS_EVERY) {
      const before = world.streamWave;
      for (const brick of plainBricks(world)) {
        world.killBrick(brick, {
        x: brick.x,
        y: brick.y,
        power: 1,
        source: 'ball',
        ball: null,
        crit: false,
        explosion: false,
      });
      }
      play(session, () => world.streamWave > before, 10);
    }
    for (const brick of world.bricks) {
      if (!brick.dead && brick.boss) world.killBrick(brick, {
        x: brick.x,
        y: brick.y,
        power: 1,
        source: 'ball',
        ball: null,
        crit: false,
        explosion: false,
      });
    }
    play(session, () => world.boss?.dead === true, 5);
    expect(world.boss?.dead).toBe(true);
    // One boss wave came and went: the wave the boss took counts done, once.
    expect(world.streamWavesDone).toBe(1);
    // With her gone and the cascade falling, the field thins and the next wave pours in.
    for (const brick of plainBricks(world)) {
      world.killBrick(brick, {
        x: brick.x,
        y: brick.y,
        power: 1,
        source: 'ball',
        ball: null,
        crit: false,
        explosion: false,
      });
    }
    play(session, () => world.streamWave > SWARM_BOSS_EVERY, 10);
    expect(world.streamWave).toBe(SWARM_BOSS_EVERY + 1);
    // The wave after a boss is a plain wall again: no boss body stands (the fallen one keeps its
    // state object but is dead and out of play).
    expect(world.bricks.some((b) => !b.dead && b.boss)).toBe(false);
    expect(world.boss?.dead ?? true).toBe(true);
  });
});

describe('swarm: the xp clock', () => {
  it('opens a draft when damage crosses the threshold, and resumes the same world after', () => {
    // No auto-draft: the cards stay on the table until the test takes one.
    const session = swarmSession(17);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    expect(session.phase).toBe('playing');
    // The clock reads the world's own damage total; drive it past the first card's price.
    world.totalDamage += SWARM_XP_FIRST;
    play(session, () => session.phase === 'draft', 2);
    expect(session.phase).toBe('draft');
    expect(session.draft.length).toBeGreaterThan(0);
    // Taking a card does not open another level: the same world stands behind the draft.
    const sameWorld = session.world;
    expect(session.choose(session.draft[0]?.id ?? '')).toBe(true);
    expect(session.phase).toBe('playing');
    expect(session.world).toBe(sameWorld);
  });

  it('grows the next card price along the curve', () => {
    const session = swarmSession(19);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    world.totalDamage += SWARM_XP_FIRST;
    play(session, () => session.phase === 'draft', 2);
    expect(session.choose(session.draft[0]?.id ?? '')).toBe(true);
    const first = SWARM_XP_FIRST;
    // The spent clock reset to zero; the next card costs more.
    expect(session.run.xp).toBeLessThan(first);
    expect(session.xpNext).toBeGreaterThan(first);
  });
});

describe('swarm: the growth school', () => {
  it('counts each wave survived, and 「成长协议」 deepens mid-run', () => {
    const session = swarmSession(31);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    // The build carries 「成长协议」 Lv3: +45% base damage per wave survived.
    session.grant('growth', 3);
    const base = session.run.stats.damageMult;
    expect(session.run.levelsCleared).toBe(0);
    for (const brick of world.bricks) {
      if (!brick.dead && !brick.poured && !brick.boss) world.killBrick(brick, { x: brick.x, y: brick.y, power: 1, source: 'ball', ball: null, crit: false, explosion: false });
    }
    play(session, () => world.streamWave > 1, 10);
    expect(session.run.levelsCleared).toBe(1);
    expect(session.run.stats.damageMult).toBeGreaterThan(base);
  });
});

describe('swarm: the run ends only by death', () => {
  it('a drained shield ends the run; the run records swarm mode', () => {
    const session = swarmSession(23, { bot: true });
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    session.run.hp = 1;
    // Clear the grace window a fresh launch holds, so the hit is not dodged.
    world.hp = 1;
    session.run.hp = 1;
    (world as unknown as { invuln: number }).invuln = 0;
    world.damagePlayer(1, { kind: 'breach' });
    play(session, () => session.phase === 'over', 5);
    expect(session.phase).toBe('over');
    expect(session.run.mode).toBe('swarm');
  });

  it('the checkpoint carries the xp clock', () => {
    const session = swarmSession(29);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    session.run.xp = 400;
    const cp = session.toCheckpoint(false);
    expect(cp).not.toBeNull();
    expect(cp?.run.xp).toBe(400);
    const restored = new Session('swarm', session.run.seed, { restore: cp ?? undefined });
    expect(restored.run.xp).toBe(400);
  });
});

describe('swarm: copy is in all four languages', () => {
  const languages = [
    ['zh', () => import('../src/i18n/zh').then((m) => m.zh)],
    ['en', () => import('../src/i18n/en').then((m) => m.en)],
    ['ja', () => import('../src/i18n/ja').then((m) => m.ja)],
    ['ko', () => import('../src/i18n/ko').then((m) => m.ko)],
  ] as const;
  for (const [name, load] of languages) {
    it(`carries the swarm copy in ${name}`, async () => {
      const dict = await load() as unknown as Record<string, Record<string, Record<string, string>>>;
      expect(dict.menu.swarm).toBeTruthy();
      expect(dict.hud.waveShort).toBeTruthy();
      expect(dict.hud.xp).toBeTruthy();
      expect(dict.draft.swarmEyebrow).toBeTruthy();
      expect(dict.starter.swarmEyebrow).toBeTruthy();
      expect(dict.over.swarmMode).toBeTruthy();
    });
  }
});
