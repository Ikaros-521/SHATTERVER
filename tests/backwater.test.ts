import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import {
  BREAKPOINT_OD_GAIN,
  BREAKPOINT_MULT,
  LAST_STAND_BONUS,
  LAST_STAND_CAP,
  MARK_BONUS,
  MARK_CROSS_MULT,
} from '../src/game/config';
import { applyDamage, ballPower, basePower } from '../src/game/combat';
import { makeBall, makeBrick, type Brick } from '../src/game/entities';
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
function solidBrick(row: number, col: number): Brick {
  const brick = makeBrick({ col, row, type: 'normal', hp: 1000, color: 0x27e0ff, seed: 0.5 });
  brick.baseX = brick.x;
  brick.baseY = brick.y;
  return brick;
}

/** The build-free power at the same level, combo and shield: read a multiplier off against it. */
function plainPower(world: World): number {
  const reference = makeWorld({}, world.level.index);
  reference.combo = world.combo;
  reference.hp = world.hp;
  return basePower(reference);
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

describe('精准标靶 (Pinpoint)', () => {
  it('pins the column of the most recently shattered brick alongside the row', () => {
    const world = makeWorld({ weakline: 2, pinpoint: 1 });
    startPlaying(world);
    expect(runUntil(world, () => world.markedRow >= 0, 4)).toBe(true);

    // A brick of a known column shatters: the next refresh pins that column (whatever the
    // opening play had pinned before — the pin follows the freshest wound).
    const mark = solidBrick(world.markedRow + 1, 3);
    world.bricks.push(mark);
    // The flying balls are lifted out so no fresher wound steals the pin while the clock runs.
    world.balls = [];
    world.markedRow = -1;
    world.markT = 0;
    world.killBrick(mark, damageCtx(world));
    expect(runUntil(world, () => world.markedRow >= 0, 5)).toBe(true);
    expect(world.markedCol).toBe(3);
    expect(world.markT).toBeGreaterThan(0);
  });

  it('row and column each take their share; the crossing takes ×1.5 again', () => {
    const world = makeWorld({ weakline: 2, pinpoint: 1 });
    startPlaying(world);
    const crossing = solidBrick(2, 2);
    const rowOnly = solidBrick(2, 5);
    const colOnly = solidBrick(6, 2);
    const neither = solidBrick(6, 5);
    world.bricks.push(crossing, rowOnly, colOnly, neither);
    world.markedRow = 2;
    world.markedCol = 2;
    world.markT = 3;

    const rowBonus = 1 + MARK_BONUS * 2;
    const pinBonus = 1 + MARK_BONUS * 2 * 0.5;
    const ctx = damageCtx(world);
    applyDamage(world, crossing, 10, ctx);
    applyDamage(world, rowOnly, 10, ctx);
    applyDamage(world, colOnly, 10, ctx);
    applyDamage(world, neither, 10, ctx);
    expect(1000 - crossing.hp).toBeCloseTo(10 * rowBonus * MARK_CROSS_MULT, 6);
    expect(1000 - rowOnly.hp).toBeCloseTo(10 * rowBonus, 6);
    // The pin's column takes half the row's share: it follows the freshest wound, and a full
    // share would keep half the wall lit.
    expect(1000 - colOnly.hp).toBeCloseTo(10 * pinBonus, 6);
    expect(1000 - neither.hp).toBeCloseTo(10, 6);
  });

  it('without the upgrade the column is never pinned', () => {
    const world = makeWorld({ weakline: 2 });
    startPlaying(world);
    const mark = solidBrick(2, 3);
    world.bricks.push(mark);
    world.markedRow = -1;
    world.markT = 0;
    world.killBrick(mark, damageCtx(world));
    expect(runUntil(world, () => world.markedRow >= 0, 5)).toBe(true);
    expect(world.markedCol).toBe(-1);
  });

  it('the pin expires with the mark', () => {
    const world = makeWorld({ weakline: 1, pinpoint: 1 });
    startPlaying(world);
    world.markedRow = 2;
    world.markedCol = 4;
    world.markT = 0.3;
    expect(runUntil(world, () => world.markedRow === -1, 1)).toBe(true);
    expect(world.markedCol).toBe(-1);
  });
});

describe('背水协议 (Last Stand)', () => {
  it('pays per lost shield point, capped', () => {
    const world = makeWorld({ laststand: 3 });
    const share = (missing: number): number => {
      world.hp = world.maxHp - missing;
      return basePower(world) / plainPower(world);
    };
    // Two points down, under the cap.
    expect(share(2)).toBeCloseTo(1 + 2 * LAST_STAND_BONUS * 3);
    // Five points down, over the cap: counted for three.
    expect(share(5)).toBeCloseTo(1 + LAST_STAND_CAP * LAST_STAND_BONUS * 3);
    // A full shield pays nothing.
    expect(share(0)).toBeCloseTo(1);
  });

  it('the funnel reaches real ball damage', () => {
    const world = makeWorld({ laststand: 2 });
    startPlaying(world);
    const ball = makeBall({ x: 0, y: 0, angle: 0, speed: 100, radius: 8, mult: 1 });
    world.hp = world.maxHp - 2;
    const hurt = ballPower(world, ball);
    world.hp = world.maxHp;
    expect(hurt / ballPower(world, ball)).toBeCloseTo(1 + 2 * LAST_STAND_BONUS * 2);
  });
});

describe('绝境协议 (Breakpoint)', () => {
  it('at exactly one shield the damage multiplies; one above it does not', () => {
    const world = makeWorld({ laststand: 2, breakpoint: 1 });
    world.hp = world.maxHp - 1;
    const atTwo = basePower(world);
    world.hp = 1;
    const atOne = basePower(world);
    // Each side carries its own Backwater share (1 missing below, 3 at one shield left);
    // the ×1.5 sits on top of them.
    const share = (missing: number): number =>
      1 + Math.min(LAST_STAND_CAP, missing) * LAST_STAND_BONUS * 2;
    expect(atOne / atTwo).toBeCloseTo((share(3) / share(1)) * BREAKPOINT_MULT);
  });

  it('at one shield the overdrive meter charges twice as fast', () => {
    const seen: number[] = [];
    for (const hp of [2, 1]) {
      const world = makeWorld({ laststand: 2, breakpoint: 1 });
      startPlaying(world);
      world.energy = 40;
      world.hp = hp;
      const brick = solidBrick(2, 0);
      world.bricks.push(brick);
      applyDamage(world, brick, 10, damageCtx(world));
      seen.push(world.energy - 40);
    }
    expect(seen[1]).toBeCloseTo(seen[0] * BREAKPOINT_OD_GAIN, 3);
  });
});
