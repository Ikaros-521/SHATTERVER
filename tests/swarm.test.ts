import { describe, expect, it } from 'vitest';
import { RNG, hashCombine } from '../src/core/rng';
import { difficultyOf, type DifficultyId } from '../src/game/difficulty';
import {
  COMBO_TIME,
  SWARM_CLEAR_WINDOW,
  SWARM_BOSS_EVERY,
  SWARM_BOSS_WALLS,
  SWARM_DRAFT_GAP,
  SWARM_HERS_BLOWS_MAX,
  SWARM_HERS_BLOWS_MIN,
  SWARM_HERS_BLOWS_PER_DRAFT,
  SWARM_HERS_SECONDS,
  SWARM_HERS_SPLASH,
  SWARM_LAND_HOLD,
  SWARM_LAND_KEEP,
  SWARM_LEVEL_PER_WAVE,
  SWARM_SPAWN_THRESHOLD,
  SWARM_WALL_HP,
  SWARM_WALL_HP_FROM,
  SWARM_WALL_HP_FULL,
  SWARM_XP_FIRST,
  hpUnit,
} from '../src/game/config';
import { applyDamage, basePower, makeCtx } from '../src/game/combat';
import { bossDurabilityAt } from '../src/game/character';
import { BOSS_LOOP, blowsLeft, homeLevelOf } from '../src/game/characterBoss';
import { BRICK_HP } from '../src/game/entities';
import { buildWaveCells } from '../src/game/levels/generator';
import type { SummonKind } from '../src/game/levels/definitions';
import { UPGRADE_MAP } from '../src/game/upgrades/defs';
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

// ───────────────────────────── what the walls are worth ─────────────────────────────

/** A swarm session restored on `wave` with `drafts` cards already dealt: the way a deep run comes back. */
function resumedSwarm(
  seed: number,
  wave: number,
  drafts: number,
  options: { bot?: boolean; autoDraft?: boolean; characterBoss?: boolean; difficulty?: DifficultyId } = {},
): Session {
  const live = swarmSession(seed, options);
  const cp = live.toCheckpoint(false);
  if (!cp) throw new Error('the live session holds no checkpoint');
  cp.swarm = { wave, xpNext: SWARM_XP_FIRST, drafts };
  const restored = new Session('swarm', seed, {
    restore: cp,
    difficulty: difficultyOf(options.difficulty ?? 'standard'),
    bot: options.bot,
    characterBoss: options.characterBoss,
  });
  if (options.autoDraft) {
    restored.events.on('draft', () => {
      restored.choose(restored.draft[0]?.id ?? '');
    });
  }
  restored.start();
  return restored;
}

/** The swarm's wall multiplier at a wave, cut the way `world.ts` cuts it. */
function wallMult(wave: number): number {
  const span = SWARM_WALL_HP_FULL - SWARM_WALL_HP_FROM;
  return 1 + (SWARM_WALL_HP - 1) * Math.min(1, Math.max(0, (wave - SWARM_WALL_HP_FROM) / span));
}

/** Shatters a brick outright, the way the tests above thin a wall. */
function shatter(world: World, brick: World['bricks'][number]): void {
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

/** Plays on with the shield held full, across a stretch a blank build would not survive. */
function playShielded(session: Session, seconds: number): void {
  const world = session.world;
  let t = 0;
  while (t < seconds) {
    session.update(DT);
    world.hp = world.maxHp;
    t += DT;
  }
}

describe('swarm: the walls are worth the wave', () => {
  it('a deep wave is built at its own depth, under the wall multiplier', () => {
    const wave = 61;
    const session = resumedSwarm(5, wave, 20);
    const world = session.world;
    // The feed stands where the snapshot left it, on the mode's one plan.
    expect(world.streamWave).toBe(wave);
    expect(world.level.index).toBe(1);
    const wall = world.bricks.filter((brick) => !brick.dead && !brick.boss && !brick.poured);
    expect(wall.length).toBeGreaterThan(0);
    const unit = hpUnit(wave * SWARM_LEVEL_PER_WAVE) * wallMult(wave);
    for (const brick of wall) {
      expect(brick.maxHp).toBe(Math.max(1, Math.round(unit * BRICK_HP[brick.type])));
    }
    // Read off the plan instead, every brick of this wave was a first-level brick.
    expect(unit / world.level.hpUnit).toBeGreaterThan(10);
  });

  it('the opening waves keep the ladder\u2019s own light bricks', () => {
    const wave = SWARM_WALL_HP_FROM - 1;
    expect(wave % SWARM_BOSS_EVERY).not.toBe(0);
    const session = resumedSwarm(5, wave, 0);
    const wall = session.world.bricks.filter((brick) => !brick.dead && !brick.boss);
    const unit = hpUnit(wave * SWARM_LEVEL_PER_WAVE);
    for (const brick of wall) {
      expect(brick.maxHp).toBe(Math.max(1, Math.round(unit * BRICK_HP[brick.type])));
    }
  });

  it('a lattice boss is priced in the wave\u2019s walls, and so are the bricks she summons', () => {
    const wave = SWARM_BOSS_EVERY * 12;
    const session = resumedSwarm(5, wave, 20);
    const world = session.world;
    expect(world.character).toBeNull();
    expect(world.boss?.dead).toBe(false);
    const unit = hpUnit(wave * SWARM_LEVEL_PER_WAVE) * wallMult(wave);
    const walls = SWARM_BOSS_WALLS * 84 * unit;
    expect(Math.abs(world.boss!.maxHp / walls - 1)).toBeLessThan(0.01);
    (world as unknown as { summon: (kind: SummonKind) => void }).summon('row');
    const summoned = world.bricks.filter((brick) => !brick.dead && !brick.boss);
    expect(summoned.length).toBeGreaterThan(0);
    for (const brick of summoned) {
      expect(brick.maxHp).toBe(Math.max(1, Math.round(unit * BRICK_HP[brick.type])));
    }
  });

  it('the lattice boss throws the share of her own wave, not the first level\u2019s', () => {
    const wave = SWARM_BOSS_EVERY * 4;
    const session = resumedSwarm(5, wave, 20, { bot: true });
    const world = session.world;
    // Every shot context the world cuts while she stands is keyed on the wave: the patterns
    // she has, how dense they come, how fast they fly.
    const depths: number[] = [];
    const hook = world as unknown as {
      shotContext: (origin?: unknown, depth?: number) => { level: number };
    };
    const cut = hook.shotContext.bind(world);
    hook.shotContext = (origin?: unknown, depth?: number) => {
      const ctx = cut(origin, depth);
      depths.push(ctx.level);
      return ctx;
    };
    playShielded(session, 12);
    expect(depths.length).toBeGreaterThan(0);
    expect(Math.min(...depths)).toBe(wave);
    expect(Math.max(...depths)).toBe(wave);
  });

  it('a character boss is priced in blows by the cards the build holds', () => {
    const wave = SWARM_BOSS_EVERY * 13;
    const drafts = 10;
    const session = resumedSwarm(5, wave, drafts, { characterBoss: true });
    const hers = session.world.character;
    expect(hers).not.toBeNull();
    const home = homeLevelOf(hers!.def);
    expect(hers!.level).toBe(Math.max(home, drafts + 1));
    expect(SWARM_HERS_BLOWS_PER_DRAFT * drafts).toBeGreaterThanOrEqual(SWARM_HERS_BLOWS_MIN);
    expect(SWARM_HERS_BLOWS_PER_DRAFT * drafts).toBeLessThanOrEqual(SWARM_HERS_BLOWS_MAX);
    expect(hers!.stretch).toBeCloseTo((SWARM_HERS_BLOWS_PER_DRAFT * drafts) / bossDurabilityAt(home), 9);
    // The price has a floor and a ceiling: the first boss of a run is no pushover, and however
    // long the run, she is never a wall herself.
    const first = resumedSwarm(5, wave, 1, { characterBoss: true }).world.character!;
    expect(first.stretch).toBeCloseTo(SWARM_HERS_BLOWS_MIN / bossDurabilityAt(home), 9);
    const long = resumedSwarm(5, wave, 60, { characterBoss: true }).world.character!;
    expect(long.stretch).toBeCloseTo(SWARM_HERS_BLOWS_MAX / bossDurabilityAt(home), 9);
  });

  it('and her clock lays her down within the beat, hit or not', () => {
    const session = resumedSwarm(5, SWARM_BOSS_EVERY * 13, 20, {
      characterBoss: true,
      bot: true,
      autoDraft: true,
    });
    const world = session.world;
    const hers = world.character!;
    // Nothing of the build's reaches her: the clock is all she meets.
    (world as unknown as { characterBlow: () => number }).characterBlow = () => 0;
    // The first half of the clock is the fight's own: she stands through it whole.
    playShielded(session, SWARM_HERS_SECONDS / 2);
    for (const part of hers.def.parts) expect(hers.state.look[part.id].state).toBe('intact');
    // The second half lays flat what stood at half time — and no sooner than its end.
    playShielded(session, SWARM_HERS_SECONDS / 2 - 3);
    expect(hers.state.defeated).toBe(false);
    playShielded(session, 4);
    expect(hers.state.defeated).toBe(true);
  });

  it('paces the splash a blast build puts on her', () => {
    const session = resumedSwarm(5, SWARM_BOSS_EVERY * 13, 20, { characterBoss: true });
    const world = session.world;
    const hers = world.character!;
    const discs = world.characterDiscs();
    expect(discs.length).toBeGreaterThan(0);
    const left = (): number => hers.def.parts.reduce((sum, part) => sum + blowsLeft(hers, part.id), 0);
    const before = left();
    // A thousand blasts reach every part at once: far more than the second owes her.
    for (let i = 0; i < 1000; i++) {
      for (const disc of discs) world.strikeCharacterDisc(disc, 10, 0, 1, disc.x, disc.y, false, true, 0.5);
    }
    expect(before - left()).toBeCloseTo(SWARM_HERS_SPLASH, 5);
    // A strike that is no blast — a laser, a lance — is not paced at all.
    const open = discs.find((disc) => blowsLeft(hers, disc.id) > 0)!;
    const beforeLance = left();
    world.strikeCharacterDisc(open, 10, 0, 1, open.x, open.y, false, false, 1);
    expect(beforeLance - left()).toBeCloseTo(1, 5);
  });
});

describe('swarm: a resumed run stands where it stopped', () => {
  it('pours the wave it stood on, with the shield and the tallies it had', () => {
    const session = swarmSession(77, { bot: true });
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    const cellsOf = (field: World): string[] =>
      field.bricks
        .filter((brick) => !brick.dead && !brick.poured && !brick.boss)
        .map((brick) => `${brick.col}:${brick.row}:${brick.type}`)
        .sort();
    const first = cellsOf(world).join();
    for (const brick of plainBricks(world)) shatter(world, brick);
    play(session, () => world.streamWave > 1, 5);
    expect(world.streamWave).toBe(2);
    const second = cellsOf(world).join();
    expect(second).not.toBe(first);
    // Two of its bricks go, and the shield is down to its last points.
    for (const brick of plainBricks(world).slice(0, 2)) shatter(world, brick);
    play(session, () => false, DT * 2);
    world.hp = 2;
    const killed = world.killed;
    expect(killed).toBeGreaterThanOrEqual(2);
    const cp = session.toCheckpoint(false);
    expect(cp?.swarm).toEqual({ wave: 2, xpNext: session.xpNext, drafts: 0 });
    expect(cp?.run.hp).toBe(2);
    expect(cp?.run.kills).toBe(session.run.kills + killed);
    const back = new Session('swarm', 77, { restore: cp ?? undefined, bot: true }).world;
    expect(back.streamWave).toBe(2);
    // The same wave as the same wall, on the mode's one plan — never the plan of wave 2.
    expect(cellsOf(back).join()).toBe(second);
    expect(back.level.index).toBe(1);
    expect(back.hp).toBe(2);
    expect(back.bricks.filter((brick) => !brick.dead && !brick.poured).length).toBeGreaterThan(
      SWARM_SPAWN_THRESHOLD,
    );
  });

  it('carries the wave, the card price and the cards dealt, and folds them into a run without them', () => {
    const live = swarmSession(31, { bot: true });
    play(live, () => live.world.state === 'playing', 3);
    const cp = live.toCheckpoint(false);
    if (!cp) throw new Error('no checkpoint');
    cp.swarm = { wave: 45, xpNext: 987654, drafts: 17 };
    const restored = new Session('swarm', 31, { restore: cp, bot: true });
    expect(restored.world.streamWave).toBe(45);
    expect(restored.xpNext).toBe(987654);
    expect(restored.rerollCost).toBe(15 + 17 * 6);
    // A snapshot from before the ladder was kept still comes back: the clock is re-cut from the
    // cards the build holds, and the feed from the wave the run itself counted.
    const legacy = swarmSession(31, { bot: true });
    play(legacy, () => legacy.world.state === 'playing', 3);
    const old = legacy.toCheckpoint(false);
    if (!old) throw new Error('no checkpoint');
    delete (old as { swarm?: unknown }).swarm;
    old.run.level = 45;
    old.run.upgrades.power = 3;
    const before = new Session('swarm', 31, { restore: old, bot: true });
    expect(before.world.streamWave).toBe(45);
    expect(before.xpNext).toBe(Math.round(SWARM_XP_FIRST * 1.25 ** 3));
    expect(before.rerollCost).toBe(15 + 3 * 6);
  });

  it('is the swarm\u2019s alone: a level run\u2019s checkpoint carries no ladder', () => {
    const session = new Session('campaign', 3);
    session.start();
    expect(session.toCheckpoint(false)?.swarm).toBeUndefined();
  });
});

describe('swarm: the draft is priced by the cards dealt', () => {
  it('the first card rerolls at the first level\u2019s price, wherever the wave counter stands', () => {
    const session = swarmSession(19);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    world.totalDamage += SWARM_XP_FIRST;
    play(session, () => session.phase === 'draft', 2);
    expect(session.phase).toBe('draft');
    expect(session.rerollCost).toBe(15 + 6);
    // Twenty cards in, the price reads the twenty — never the wave the feed has raced to.
    expect(resumedSwarm(19, 80, 20).rerollCost).toBe(15 + 20 * 6);
  });

  it('the xp bar reads the slower of the two clocks', () => {
    const session = swarmSession(17, { bot: true });
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    world.totalDamage += SWARM_XP_FIRST;
    play(session, () => session.phase === 'draft', 2);
    expect(session.phase).toBe('draft');
    expect(session.choose(session.draft[0]?.id ?? '')).toBe(true);
    // The bank is already far past the next card, so the damage clock is full the moment the
    // card is taken — and the bar stays where the pacing floor is, which has only just begun.
    world.totalDamage += session.xpNext * 4;
    playShielded(session, 1);
    expect(session.run.xp).toBeGreaterThanOrEqual(session.xpNext);
    expect(session.xpProgress).toBeGreaterThan(0.05);
    expect(session.xpProgress).toBeLessThan(0.1);
    playShielded(session, SWARM_DRAFT_GAP - 2);
    expect(session.phase).toBe('playing');
    expect(session.xpProgress).toBeGreaterThan(0.9);
    playShielded(session, 2.5);
    expect(session.phase).toBe('draft');
  });
});

describe('swarm: the landing hold', () => {
  it('keeps the early climb and approaches the standard speed limit from below', () => {
    const speeds = [51, 101, 151, 201, 501].map((wave) => {
      const session = resumedSwarm(9, wave, 20);
      const world = session.world;
      play(session, () => world.state === 'playing', 3);
      const offset = world.fieldOffset;
      world.update(DT);
      return (world.fieldOffset - offset) / DT;
    });
    expect(speeds[0]).toBeCloseTo(7.06 * 1.84);
    expect(speeds.map(Math.round)).toEqual([13, 38, 48, 52, 57]);
  });

  it.each(['standard', 'abyss'] as const)('leaves every row at least two seconds to clear on %s', (difficulty) => {
    let shortened = 0;
    let shortest = Infinity;
    for (const wave of [201, 251, 501]) {
      const session = resumedSwarm(9, wave, 20, { difficulty });
      const world = session.world;
      const wall = new Set(plainBricks(world));
      expect(wall.size).toBeGreaterThan(0);
      for (const brick of wall) {
        if ((brick.freshT ?? 0) < SWARM_LAND_HOLD) shortened++;
      }
      // Let the whole wall cross, including stragglers that see the next pour.
      play(session, () => world.state === 'playing', 3);
      world.balls.length = 0;
      world.events.on('breach', ({ brick }) => {
        if (!wall.delete(brick)) return;
        const released = Math.ceil((brick.freshT ?? 0) / DT) * DT;
        shortest = Math.min(shortest, world.time - released);
      });
      for (let i = 0; i < 20 / DT && wall.size; i++) {
        world.hp = world.maxHp;
        world.update(DT);
      }
      expect(wall.size).toBe(0);
    }
    expect(shortened).toBeGreaterThan(0);
    expect(shortest).toBeGreaterThanOrEqual(SWARM_CLEAR_WINDOW - 1e-8);
  });

  it('refreshes an existing streak at the hold floor without rewarding blocked hits', () => {
    const world = resumedSwarm(9, 2, 0).world;
    const brick = plainBricks(world).find((b) => !b.shield)!;
    const hit = (source: 'ball' | 'secondary' | 'area' | 'dot') =>
      applyDamage(world, brick, brick.maxHp, makeCtx(brick.x, brick.y, 1, source));
    hit('ball');
    expect(world.combo).toBe(1);
    const before = [world.score, world.totalDamage, world.energy, world.maxCombo];
    for (const source of ['ball', 'secondary', 'area', 'dot'] as const) {
      world.comboTimer = 0.1;
      expect(hit(source)).toBe(0);
      expect(world.comboTimer).toBe(source === 'ball' || source === 'secondary' ? COMBO_TIME : 0.1);
    }
    expect(world.combo).toBe(1);
    expect([world.score, world.totalDamage, world.energy, world.maxCombo]).toEqual(before);
    world.combo = world.comboTimer = 0;
    hit('ball');
    expect(world.comboTimer).toBe(0);
    expect(world.combo).toBe(0);
  });

  it('a poured brick keeps part of its hit points for its first moments, whatever lands on it', () => {
    const session = swarmSession(9, { bot: true });
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    // The opening wall is no pour: it stands ready, and carries no hold.
    for (const brick of plainBricks(world)) expect(brick.freshT).toBeUndefined();
    for (const brick of plainBricks(world)) shatter(world, brick);
    play(session, () => world.streamWave > 1, 5);
    const brick = plainBricks(world)[0]!;
    expect(brick.freshT).toBeDefined();
    expect(brick.freshT!).toBeGreaterThan(world.time);
    const blow = (source: 'ball' | 'secondary'): number =>
      applyDamage(world, brick, brick.maxHp * 100, makeCtx(brick.x, brick.y, 1, source));
    // A blow that would take the brick whole takes it to the line and no further...
    expect(blow('ball')).toBeCloseTo(brick.maxHp * (1 - SWARM_LAND_KEEP), 6);
    expect(brick.dead).toBe(false);
    expect(brick.hp).toBeCloseTo(brick.maxHp * SWARM_LAND_KEEP, 6);
    // ...from every source, again and again, for as long as the hold lasts.
    expect(blow('secondary')).toBe(0);
    expect(blow('ball')).toBe(0);
    while (world.time < brick.freshT! + DT) {
      session.update(DT);
      world.hp = world.maxHp;
      expect(brick.dead).toBe(false);
      expect(brick.hp).toBeGreaterThanOrEqual(brick.maxHp * SWARM_LAND_KEEP - 1e-6);
    }
    // Out of the hold, the brick is ordinary again.
    if (!brick.dead) expect(blow('secondary')).toBeGreaterThan(0);
    expect(SWARM_LAND_HOLD).toBeGreaterThan(0);
  });

  it('is the swarm\u2019s alone: a level run\u2019s bricks take what lands on them', () => {
    const session = new Session('campaign', 3);
    const world = session.world;
    session.start();
    play(session, () => world.state === 'playing', 3);
    const brick = world.bricks.find((one) => !one.dead && !one.boss)!;
    expect(brick.freshT).toBeUndefined();
    expect(applyDamage(world, brick, brick.maxHp * 100, makeCtx(brick.x, brick.y, 1, 'ball'))).toBe(
      brick.maxHp,
    );
    expect(brick.dead).toBe(true);
  });
});

describe('swarm: combo damage recovery', () => {
  it('fades only the bonus, takes the stronger streak and never renews the same window', () => {
    const session = swarmSession(9);
    session.grant('combo', 3);
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    const normal = basePower(world);
    for (let i = 0; i < 1000; i++) world.addCombo();
    expect(basePower(world) / normal).toBeCloseTo(16);
    world.damagePlayer(1, { kind: 'breach' });
    expect(world.combo).toBe(0);
    expect(world.maxCombo).toBe(1000);
    expect(basePower(world) / normal).toBeCloseTo(11.5);
    world.time += 2;
    expect(basePower(world) / normal).toBeCloseTo(7.3);
    world.combo = 100;
    expect(basePower(world) / normal).toBeCloseTo(7.3);
    world.combo = 500;
    expect(basePower(world) / normal).toBeCloseTo(8.5);
    world.comboTimer = DT;
    world.update(DT);
    expect(world.combo).toBe(0);
    expect(world.comboDamageBonus).toBeCloseTo(10.5 * (3 - DT) / 5);
    world.time += 3;
    expect(basePower(world)).toBe(normal);
    world.combo = 100;
    world.comboTimer = DT;
    world.update(DT);
    expect(world.comboDamageBonus).toBeCloseTo(1.05);
  });

  it.each(['campaign', 'endless'] as const)('keeps immediate reset in %s', (mode) => {
    const session = new Session(mode, 9);
    session.start();
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    world.live.comboDamagePer10 = 0.15;
    world.combo = 100;
    expect(world.comboDamageBonus).toBeCloseTo(1.5);
    world.damagePlayer(1);
    expect(world.comboDamageBonus).toBe(0);
  });
});
