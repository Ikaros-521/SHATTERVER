import { describe, expect, it } from 'vitest';
import { RNG, hashCombine } from '../src/core/rng';
import { SWARM_BOSS_EVERY, SWARM_SPAWN_THRESHOLD, SWARM_XP_FIRST } from '../src/game/config';
import { buildWaveCells } from '../src/game/levels/generator';
import { UPGRADE_MAP } from '../src/game/upgrades/defs';
import { BOSS_LOOP } from '../src/game/characterBoss';
import { Session } from '../src/game/session';
import type { World } from '../src/game/world';

const DT = 1 / 60;

/** A swarm session; `autoDraft` makes the drafts take their first option blind. */
function swarmSession(
  seed: number,
  options: { bot?: boolean; autoDraft?: boolean; characterBoss?: boolean } = {},
): Session {
  const session = new Session('swarm', seed, {
    bot: options.bot ?? false,
    characterBoss: options.characterBoss ?? false,
  });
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
    // Auto-draft on: the boss's death cascade deals damage by the thousands, the xp clock
    // overflows into drafts mid-fight, and without a hand taking the cards the feed would
    // freeze in the draft — a freeze a real player never sees.
    const session = swarmSession(13, { autoDraft: true });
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
    // The spent clock reset to zero; the next card costs 25% more — the curve that keeps a
    // deep run earning without ever completing every card.
    expect(session.run.xp).toBeLessThan(first);
    expect(session.xpNext).toBe(Math.round(700 * 1.25));
  });
});

describe('swarm: character bosses walk the ladder', () => {
  it('the first boss wave (w5) is a character boss; the next (w10) is the lattice', () => {
    // autoDraft: walking five waves of walls piles up more damage than one xp card costs.
    // characterBoss on: the build's hand raised, the same flag the app plays with.
    const session = swarmSession(61, { autoDraft: true, characterBoss: true, bot: true });
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    expect(world.character).toBeNull();
    while (world.streamWave < SWARM_BOSS_EVERY) {
      const before = world.streamWave;
      for (const brick of plainBricks(world)) {
        world.killBrick(brick, { x: brick.x, y: brick.y, power: 1, source: 'ball', ball: null, crit: false, explosion: false });
      }
      play(session, () => world.streamWave > before, 10);
    }
    // rank 0 is hers: the roster's first, at the wave's own depth.
    expect(world.character).not.toBeNull();
    expect(world.character?.def.id).toBe(BOSS_LOOP[0]!.def.id);
    // Walk past her: her parts wear through hits until she falls, the feed resumes, and the
    // next boss wave (w10) belongs to the lattice — her slot stepped out of the HUD.
    // Her defeat block lives on the real ball-impact path (`resolveCharacterImpact`), so the
    // honest way past her is the player's own: the bot plays, catches, and wears her down at
    // the wave's depth (the campaign's first boss is well within a blank build's reach).
    {
      // The awakened fox out-damages a blank build behind an unaided bot: keep the shield up so
      // the duel lasts until her defeat block (on the real impact path) gets its frame.
      let frames = 0;
      while (world.character && !world.character.state.defeated && frames * DT < 300) {
        session.update(DT);
        frames++;
        if (session.phase === 'draft') session.choose(session.draft[0]?.id ?? '');
        world.hp = session.run.maxHp;
      }
    }
    expect(world.character?.state.defeated, 'the fox falls to the bot').toBe(true);
    play(session, () => world.character === null, 10);
    expect(world.character).toBeNull();
    while (world.streamWave < SWARM_BOSS_EVERY * 2) {
      const before = world.streamWave;
      for (const brick of plainBricks(world)) {
        world.killBrick(brick, { x: brick.x, y: brick.y, power: 1, source: 'ball', ball: null, crit: false, explosion: false });
      }
      play(session, () => world.streamWave > before, 10);
    }
    expect(world.boss).not.toBeNull();
    expect(world.character).toBeNull();
  });
});

describe('swarm: mid-run picks take hold', () => {
  it('mirror picked mid-run pours ghost balls at once', () => {
    const session = swarmSession(41);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    const ghostsBefore = world.balls.filter((ball) => ball.ghost).length;
    expect(ghostsBefore).toBe(0);
    session.grant('mirror', 1);
    // The draft path itself is what a player walks; refreshBuild rides on it.
    (session as unknown as { world: World }).world.refreshBuild();
    const ghosts = world.balls.filter((ball) => ball.ghost);
    expect(ghosts.length).toBe(world.balls.filter((ball) => !ball.ghost).length);
    for (const ghost of ghosts) expect(ghost.mult).toBeCloseTo(0.4, 5);
  });

  it('the real draft path brings the build to the world: mirror via choose()', () => {
    const session = swarmSession(59);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    expect(world.balls.some((ball) => ball.ghost)).toBe(false);
    // Walk the real xp clock into a draft, put 镜像宇宙 on the table by hand, and take the
    // player's exact path: choose → the swarm branch → refreshBuild. No grant, no manual call.
    world.totalDamage += SWARM_XP_FIRST;
    play(session, () => session.phase === 'draft', 2);
    expect(session.phase).toBe('draft');
    session.draft = [UPGRADE_MAP['mirror']!];
    expect(session.choose('mirror')).toBe(true);
    expect(session.phase).toBe('playing');
    const ghosts = world.balls.filter((ball) => ball.ghost);
    expect(ghosts.length).toBeGreaterThan(0);
    for (const ghost of ghosts) expect(ghost.mult).toBeCloseTo(0.4, 5);
    // And the world reads the refreshed build, not the snapshot it was born with.
    expect(world.live.ghostRatio).toBeCloseTo(0.4, 5);
  });

  it('a wider paddle and a bigger ball take hold without a world rebuild', () => {
    const session = swarmSession(43);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    const halfWBefore = world.paddle.halfW;
    const radiusBefore = world.balls[0]!.radius;
    session.grant('wide', 1);
    session.grant('bigball', 1);
    world.refreshBuild();
    expect(world.paddle.halfW).toBeGreaterThan(halfWBefore);
    for (const ball of world.balls) expect(ball.radius).toBeGreaterThan(radiusBefore);
  });

  it('more balls are poured in for a multiball pick, docked to the paddle', () => {
    const session = swarmSession(47);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    const pool = (): number =>
      world.balls.filter((ball) => !ball.ghost && !ball.child && !ball.voided && (ball.alive || ball.respawnT > 0))
        .length;
    const before = pool();
    session.grant('multiball', 1);
    world.refreshBuild();
    // The new ball joins the pool and launches at once — a swarm world never revisits
    // `launchAll`, so a parked reinforcement could wait forever.
    expect(pool()).toBe(before + 1);
    const parked = world.balls.filter((ball) => !ball.ghost && ball.docked && ball.alive);
    expect(parked, 'the reinforcement flies with the rest').toHaveLength(0);
  });

  it('the singularity picked mid-run starts its clock', () => {
    const session = swarmSession(53);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    expect((world as unknown as { singularity: unknown }).singularity).toBeNull();
    session.grant('singularity', 1);
    world.refreshBuild();
    expect((world as unknown as { singularity: unknown }).singularity).not.toBeNull();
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
