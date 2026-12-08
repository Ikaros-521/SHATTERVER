import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import {
  MARK_BONUS,
  PADDLE_Y,
  PARRY_DAMAGE,
  PARRY_REFILL,
  PARRY_REBOUND_DAMAGE,
  PARRY_REBOUND_ENERGY,
} from '../src/game/config';
import { applyDamage, basePower } from '../src/game/combat';
import { allocId, makeBrick, type Brick } from '../src/game/entities';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { computeStats } from '../src/game/upgrades/stats';
import { World } from '../src/game/world';

const DT = 1 / 60;

function makeWorld(upgrades: Record<string, number>, level = 1): World {
  const seed = 7;
  const run = createRun('endless', seed);
  Object.assign(run.upgrades, upgrades);
  run.stats = computeStats(run.upgrades, 0);
  const rng = new RNG(seed * 31 + level);
  return new World(run, buildLevel(level, rng), rng.fork(), { bot: true });
}

function startPlaying(world: World): void {
  let t = 0;
  while (world.state !== 'playing' && t < 3) {
    world.update(DT);
    t += DT;
  }
  expect(world.state).toBe('playing');
}

/** A plain shot dropping straight onto the paddle's middle. */
function dropShot(world: World): void {
  world.bullets.push({
    id: allocId(),
    x: world.paddle.x,
    y: PADDLE_Y - 30,
    vx: 0,
    vy: 400,
    r: 7,
    dead: false,
  });
}

/** Steps until the predicate holds; returns false when it never did. */
function runUntil(world: World, predicate: () => boolean, seconds: number): boolean {
  let t = 0;
  while (!predicate() && t < seconds) {
    world.update(DT);
    t += DT;
  }
  return predicate();
}

/** A durable test brick: alive through anything a stray ball does to the field. */
function solidBrick(row: number, col: number, bossRole: 'armor' | null = null): Brick {
  const brick = makeBrick({ col, row, type: 'normal', hp: 1000, color: 0x27e0ff, seed: 0.5, bossRole });
  brick.baseX = brick.x;
  brick.baseY = brick.y;
  return brick;
}

const damageCtx = (world: World) => ({
  x: 0,
  y: 0,
  power: basePower(world),
  source: 'secondary' as const,
  ball: null,
  crit: false,
  explosion: false,
});

describe('弹反协议 (Riposte)', () => {
  it('starts with full charges; a blocked shot is batted back as a seeking ball', () => {
    const world = makeWorld({ riposte: 2 });
    startPlaying(world);
    expect(world.parryCharges).toBe(2);

    // The real balls are lifted out so nothing shreds the test shot in flight.
    world.balls = [];
    const seen: { x: number; y: number }[] = [];
    world.events.on('parry', (e) => seen.push(e));
    const before = world.balls.length;
    dropShot(world);
    expect(runUntil(world, () => seen.length > 0, 1)).toBe(true);
    expect(world.parryCharges).toBe(1);
    expect(world.balls.length).toBe(before + 1);
    const parried = world.balls.find((ball) => ball.parry);
    expect(parried).toBeDefined();
    expect(parried!.child).toBe(true);
    expect(parried!.guided).toBe(1);
    expect(parried!.mult).toBeCloseTo(PARRY_DAMAGE);
    // It leaves going up, whatever the shot's own heading was.
    expect(parried!.vy).toBeLessThan(0);
  });

  it('refills one charge per 1.6s and never past the cap', () => {
    const world = makeWorld({ riposte: 2 });
    startPlaying(world);
    world.balls = [];
    const seen: { x: number; y: number }[] = [];
    world.events.on('parry', (e) => seen.push(e));
    dropShot(world);
    expect(runUntil(world, () => seen.length > 0, 1)).toBe(true);
    expect(world.parryCharges).toBe(1);
    // The clock runs only off a spent charge: nearly a full cycle is not enough…
    let t = 0;
    while (t < PARRY_REFILL - 0.1) {
      world.update(DT);
      t += DT;
    }
    expect(world.parryCharges).toBe(1);
    // …and past it the spent charge is back, where it stays.
    t = 0;
    while (t < 0.3) {
      world.update(DT);
      t += DT;
    }
    expect(world.parryCharges).toBe(2);
    t = 0;
    while (t < 5) {
      world.update(DT);
      t += DT;
    }
    expect(world.parryCharges).toBe(2);
  });

  it('without a charge the shot is still blocked, but nothing is returned', () => {
    const world = makeWorld({ riposte: 1 });
    startPlaying(world);
    world.balls = [];
    const seen: { x: number; y: number }[] = [];
    world.events.on('parry', (e) => seen.push(e));
    dropShot(world);
    expect(runUntil(world, () => seen.length > 0, 1)).toBe(true);
    expect(world.parryCharges).toBe(0);

    // Straight away the next shot is only blocked: the whole clock must run first.
    const mid = world.balls.length;
    dropShot(world);
    expect(runUntil(world, () => world.bullets.every((b) => b.dead), 1)).toBe(true);
    expect(world.balls.length).toBe(mid);
    expect(seen.length).toBe(1);

    // One cycle later the paddle has its riposte again.
    let t = 0;
    while (t < 2.6) {
      world.update(DT);
      t += DT;
    }
    expect(world.parryCharges).toBe(1);
    dropShot(world);
    expect(runUntil(world, () => seen.length > 1, 1)).toBe(true);
  });

  it('the parried ball steers onto a brick even without Guidance, then times out', () => {
    const world = makeWorld({ riposte: 1 });
    startPlaying(world);
    world.balls = [];
    expect(world.stats.homing).toBe(0);
    dropShot(world);
    const parried = (): boolean => world.balls.some((ball) => ball.parry);
    expect(runUntil(world, parried, 1)).toBe(true);
    // One steered strike: the charge is spent on a brick, at the protocol's own turn rate.
    expect(runUntil(world, () => world.balls.find((ball) => ball.parry)!.guided === 0, 5)).toBe(true);
    // Its ttl runs out and the sweep takes it: nothing lingers for the rest of the level.
    expect(runUntil(world, () => !parried(), 7)).toBe(true);
  });

  it('a shot stopped dead on the centre is a perfect block: the momentum window opens, and it is counted', () => {
    const world = makeWorld({});
    startPlaying(world);
    world.balls = [];
    world.energy = 0;
    const pops: { x: number; y: number; blocked: boolean; perfect?: boolean }[] = [];
    world.events.on('bulletPop', (e) => pops.push(e));
    dropShot(world);
    expect(runUntil(world, () => pops.length > 0, 1)).toBe(true);
    expect(pops[0]!.blocked).toBe(true);
    expect(pops[0]!.perfect).toBe(true);
    expect(world.blocks).toBe(1);
    expect(world.perfectBlocks).toBe(1);
    expect(world.parries).toBe(0);
    // The window is the whole reward: the meter pays a plain block's due either way, or the
    // richest builds would spend the boss fights the meter feeds on.
    expect(world.energy).toBeCloseTo(1.5, 5);
    // The block opens the hand window alone: the autopilot's momentum stays untouched, or
    // the stream of blocks a boss fight throws would erase the pacing its patience keeps.
    expect(world.companionHand).toBeGreaterThan(0);
    expect(world.companionMomentum).toBe(0);
  });

  it('a shot stopped near the edge is a plain block: no window, no perfect count', () => {
    const world = makeWorld({});
    startPlaying(world);
    world.balls = [];
    world.energy = 0;
    const pops: { blocked: boolean; perfect?: boolean }[] = [];
    world.events.on('bulletPop', (e) => pops.push(e));
    world.bullets.push({
      id: allocId(),
      x: world.paddle.x + world.paddle.halfW * 0.9,
      y: PADDLE_Y - 30,
      vx: 0,
      vy: 400,
      r: 7,
      dead: false,
    });
    expect(runUntil(world, () => pops.length > 0, 1)).toBe(true);
    expect(pops[0]!.blocked).toBe(true);
    expect(pops[0]!.perfect).toBe(false);
    expect(world.blocks).toBe(1);
    expect(world.perfectBlocks).toBe(0);
    expect(world.companionMomentum).toBe(0);
    expect(world.energy).toBeCloseTo(1.5, 5);
  });

  it('tallies every riposte batting into the parries counter', () => {
    const world = makeWorld({ riposte: 1 });
    startPlaying(world);
    world.balls = [];
    const seen: { x: number; y: number }[] = [];
    world.events.on('parry', (e) => seen.push(e));
    dropShot(world);
    expect(runUntil(world, () => seen.length > 0, 1)).toBe(true);
    expect(world.parries).toBe(1);
    // The centre drop is a perfect block as well — the perfect block that spent the charge.
    expect(world.perfectBlocks).toBe(1);
  });

  it('动能回收 raises the parry damage and refunds overdrive energy', () => {
    const world = makeWorld({ riposte: 1, rebound: 1 });
    startPlaying(world);
    world.balls = [];
    world.energy = 30;
    const seen: { x: number; y: number }[] = [];
    world.events.on('parry', (e) => seen.push(e));
    dropShot(world);
    expect(runUntil(world, () => seen.length > 0, 1)).toBe(true);
    // The centre drop is a perfect block, which pays the plain block's 1.5; the parry refunds
    // the meter share on top.
    expect(world.energy).toBeCloseTo(30 + 1.5 + 100 * PARRY_REBOUND_ENERGY, 1);
    const parried = world.balls.find((ball) => ball.parry)!;
    expect(parried.mult).toBeCloseTo(PARRY_REBOUND_DAMAGE);
  });
});

describe('弱点标线 (Weak Line)', () => {
  it('periodically marks the densest row of ordinary bricks', () => {
    const world = makeWorld({ weakline: 2 });
    startPlaying(world);
    expect(world.markedRow).toBe(-1);
    expect(runUntil(world, () => world.markedRow >= 0, 4)).toBe(true);
    const counts = new Map<number, number>();
    for (const brick of world.bricks) {
      if (brick.dead || brick.boss) continue;
      counts.set(brick.row, (counts.get(brick.row) ?? 0) + 1);
    }
    const best = Math.max(...counts.values());
    expect(counts.get(world.markedRow)).toBe(best);
    expect(world.markT).toBeGreaterThan(0);
  });

  it('marks nothing without the upgrade', () => {
    const world = makeWorld({});
    startPlaying(world);
    let t = 0;
    while (t < 3) {
      world.update(DT);
      t += DT;
    }
    expect(world.markedRow).toBe(-1);
  });

  it('the marked row takes more of everything; boss parts and other rows do not', () => {
    const world = makeWorld({ weakline: 2 });
    startPlaying(world);
    // Durable bricks, so the blows land on living wall and the numbers stay readable.
    const plain = solidBrick(2, 0);
    const other = solidBrick(3, 0);
    const part = solidBrick(2, 1, 'armor');
    world.bricks.push(plain, other, part);
    world.markedRow = 2;
    world.markT = 3;
    expect(world.markMult).toBeCloseTo(1 + MARK_BONUS * 2);

    const ctx = damageCtx(world);
    applyDamage(world, plain, 10, ctx);
    applyDamage(world, other, 10, ctx);
    applyDamage(world, part, 10, ctx);
    expect(1000 - plain.hp).toBeCloseTo(10 * (1 + MARK_BONUS * 2), 6);
    expect(1000 - other.hp).toBeCloseTo(10, 6);
    // Her parts are hers, not the wall's: the line does not touch them.
    expect(1000 - part.hp).toBeCloseTo(10, 6);
  });

  it('the mark runs out', () => {
    const world = makeWorld({ weakline: 1 });
    startPlaying(world);
    world.markedRow = 2;
    world.markT = 0.3;
    expect(runUntil(world, () => world.markedRow === -1, 1)).toBe(true);
    expect(world.markT).toBe(0);
  });
});
