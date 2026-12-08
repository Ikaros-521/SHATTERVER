import { describe, expect, it } from 'vitest';
import { applyDamage, makeCtx, onBallHitBrick } from '../src/game/combat';
import { RNG } from '../src/core/rng';
import {
  ARENA_W,
  generatorShieldCharges,
  PORTAL_TRIPS,
  SPLIT_CHILD_SHARE,
} from '../src/game/config';
import { makeBrick } from '../src/game/entities';
import { wireWaveBricks } from '../src/game/world';
import { buildLevel, buildWaveCells } from '../src/game/levels/generator';
import { Session } from '../src/game/session';
import { BRICK_HP } from '../src/game/entities';
import type { BrickType } from '../src/game/entities';
import type { Starter } from '../src/game/starters';
import { difficultyOf } from '../src/game/difficulty';

const MECHANISM_KINDS: BrickType[] = ['clockwork', 'portal', 'generator', 'splitter'];

const starter: Starter = {
  id: 'test',
  name: '',
  en: '',
  desc: '',
  color: 0,
  grants: {},
  crystals: 0,
};

const countKind = (cells: { type: BrickType }[], kind: BrickType): number =>
  cells.filter((cell) => cell.type === kind).length;

const sessionAt = (level: number, seed = 4242): Session =>
  new Session('campaign', seed, { level, starter });

describe('mechanism bricks: level rungs', () => {
  it('rides every wall from the first level, the full set by level 10', () => {
    const at = (level: number) => buildLevel(level, new RNG(11)).cells;
    expect(countKind(at(1), 'clockwork')).toBe(1);
    expect(countKind(at(1), 'portal')).toBe(0);
    expect(countKind(at(1), 'generator')).toBe(0);
    expect(countKind(at(1), 'splitter')).toBe(0);
    expect(countKind(at(3), 'portal')).toBe(0);
    expect(countKind(at(6), 'portal')).toBe(2);
    expect(countKind(at(8), 'generator')).toBe(1);
    expect(countKind(at(13), 'clockwork')).toBe(3);
    expect(countKind(at(18), 'splitter')).toBe(1);
    expect(countKind(at(22), 'splitter')).toBe(2);
    expect(countKind(at(21), 'generator')).toBe(2);
    expect(countKind(at(24), 'portal')).toBe(4);
    // Caps hold however deep the run goes (59 is not a boss level; 60 is).
    expect(countKind(at(59), 'clockwork')).toBe(3);
    expect(countKind(at(59), 'splitter')).toBe(2);
    expect(countKind(at(59), 'portal')).toBe(6);
    // Boss levels bypass decorate entirely — their cells are her body.
    const boss = buildLevel(20, new RNG(7));
    for (const kind of MECHANISM_KINDS) expect(countKind(boss.cells, kind)).toBe(0);
  });

  it('pairs portals at least three columns apart, always in even pairs', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const cells = buildLevel(16, new RNG(seed)).cells.filter((cell) => cell.type === 'portal');
      expect(cells.length).toBe(2);
      expect(Math.abs(cells[0]!.col - cells[1]!.col)).toBeGreaterThanOrEqual(3);
    }
  });

  it('pours mechanism bricks into the swarm wave, wired on landing', () => {
    // Wave levels ride the same rungs: wave level 21 carries clockwork ×3, a portal pair,
    // two generators and a splitter.
    const cells = buildWaveCells(21, new RNG(5), difficultyOf('abyss'));
    expect(countKind(cells, 'clockwork')).toBe(3);
    expect(countKind(cells, 'portal')).toBe(2);
    expect(countKind(cells, 'generator')).toBe(2);
    expect(countKind(cells, 'splitter')).toBe(2);
    // Wiring runs the moment the wave lands: the generator shields an orthogonal neighbour,
    // the portals pair with each other — before any of it has ever been stepped.
    const bricks = cells.map((cell) =>
      makeBrick({ col: cell.col, row: cell.row, type: cell.type, hp: 100, color: cell.color, seed: 0.5 }),
    );
    wireWaveBricks(bricks, bricks, 21);
    const gen = bricks.find((b) => b.type === 'generator')!;
    expect(bricks.filter((b) => b !== gen && b.shield > 0).length).toBeGreaterThan(0);
    const portals = bricks.filter((b) => b.type === 'portal');
    expect(portals.length).toBe(2);
    expect(portals[0]!.link).toBe(portals[1]!.id);
    expect(portals[1]!.link).toBe(portals[0]!.id);
  });

  it('stays deterministic: same seed, same mechanisms', () => {
    const a = buildLevel(21, new RNG(99));
    const b = buildLevel(21, new RNG(99));
    expect(a.cells.map((c) => `${c.col},${c.row},${c.type}`)).toEqual(
      b.cells.map((c) => `${c.col},${c.row},${c.type}`),
    );
  });
});

describe('mechanism bricks: clockwork', () => {
  it('sways inside the arena and returns to its row', () => {
    const session = sessionAt(11);
    const world = session.world;
    const brick = world.bricks.find((b) => b.type === 'clockwork');
    expect(brick).toBeDefined();
    expect(brick!.x).toBe(brick!.baseX);
    const dt = 1 / 60;
    let maxOff = 0;
    for (let i = 0; i < 60 * 8; i++) {
      session.update(dt);
      const off = Math.abs(brick!.x - brick!.baseX);
      maxOff = Math.max(maxOff, off);
      expect(brick!.x).toBeGreaterThan(brick!.w / 2);
      expect(brick!.x).toBeLessThan(ARENA_W - brick!.w / 2);
    }
    expect(maxOff).toBeGreaterThan(5);
  });
});

describe('mechanism bricks: portal', () => {
  it('forwards the ball to its twin, on cooldown, with a per-flight cap', () => {
    const session = sessionAt(16);
    const world = session.world;
    const portals = world.bricks.filter((b) => b.type === 'portal');
    expect(portals.length).toBe(2);
    const [a, b] = portals as [NonNullable<(typeof portals)[number]>, NonNullable<(typeof portals)[number]>];
    expect(a.link).toBe(b.id);
    expect(b.link).toBe(a.id);
    // A beefy fixture: the contact must not kill the portal under test.
    for (const portal of [a, b]) {
      portal.hp = 999999;
      portal.maxHp = 999999;
    }
    const ball = world.balls.find((candidate) => candidate.alive && !candidate.child && !candidate.ghost)!;

    onBallHitBrick(world, ball, a, 0, -1, a.x, a.y);
    expect(ball.tpCount).toBe(1);
    expect(ball.x).toBe(b.x);
    expect(ball.y).toBe(b.y);

    // Cooldown: an immediate second contact does not ride again.
    const held = { x: ball.x, y: ball.y };
    onBallHitBrick(world, ball, b, 0, -1, b.x, b.y);
    expect(ball.tpCount).toBe(1);
    expect(ball.x).toBe(held.x);

    // Cap: with the cooldown cleared, the second and third rides work; a fourth is refused.
    ball.tpT = 0;
    onBallHitBrick(world, ball, b, 0, -1, b.x, b.y);
    expect(ball.tpCount).toBe(2);
    expect(ball.x).toBe(a.x);
    ball.tpT = 0;
    onBallHitBrick(world, ball, a, 0, -1, a.x, a.y);
    expect(ball.tpCount).toBe(3);
    expect(ball.x).toBe(b.x);
    ball.tpT = 0;
    onBallHitBrick(world, ball, b, 0, -1, b.x, b.y);
    expect(ball.tpCount).toBe(PORTAL_TRIPS);
    expect(ball.x).toBe(b.x);
  });

  it('retires the route when the twin falls', () => {
    const session = sessionAt(16);
    const world = session.world;
    const portals = world.bricks.filter((b) => b.type === 'portal') as [
      (typeof world.bricks)[number],
      (typeof world.bricks)[number],
    ];
    const [a, b] = portals;
    for (const portal of [a, b]) {
      portal.hp = 999999;
      portal.maxHp = 999999;
    }
    const ball = world.balls.find((candidate) => candidate.alive && !candidate.child && !candidate.ghost)!;
    applyDamage(world, b, 1e9, makeCtx(b.x, b.y, 1e9, 'ball'));
    expect(b.dead).toBe(true);
    onBallHitBrick(world, ball, a, 0, -1, a.x, a.y);
    expect(ball.tpCount).toBe(0);
    expect(ball.x).not.toBe(b.x);
  });
});

describe('mechanism bricks: generator', () => {
  it('grants neighbours depth-scaled shields, and only ticks slip through', () => {
    const session = sessionAt(21);
    const world = session.world;
    const gen = world.bricks.find((b) => b.type === 'generator')!;
    const neighbour = world.bricks.find(
      (b) =>
        b !== gen &&
        !b.boss &&
        Math.abs(b.col - gen.col) + Math.abs(b.row - gen.row) <= 1,
    );
    expect(neighbour).toBeDefined();
    expect(neighbour!.shield).toBe(generatorShieldCharges(21));
    const hpBefore = neighbour!.hp;

    // Each clang spends one charge with nothing landing; when the last one is spent the next
    // blow bites.
    while (neighbour!.shield > 0) {
      expect(applyDamage(world, neighbour!, 50, makeCtx(neighbour!.x, neighbour!.y, 10, 'ball'))).toBe(0);
      expect(neighbour!.hp).toBe(hpBefore);
    }
    expect(neighbour!.shield).toBe(0);
    expect(applyDamage(world, neighbour!, 50, makeCtx(neighbour!.x, neighbour!.y, 10, 'ball'))).toBeGreaterThan(0);
    expect(neighbour!.hp).toBeLessThan(hpBefore);

    // A fresh aura, then a burn tick: ticks are not blows — they bite straight through.
    neighbour!.shield = generatorShieldCharges(21);
    const tickHp = neighbour!.hp;
    applyDamage(world, neighbour!, 3, makeCtx(neighbour!.x, neighbour!.y, 3, 'dot'));
    expect(neighbour!.shield).toBe(generatorShieldCharges(21));
    expect(neighbour!.hp).toBeLessThan(tickHp);
  });

  it('pops every neighbour shield when the generator falls', () => {
    const session = sessionAt(21);
    const world = session.world;
    const gen = world.bricks.find((b) => b.type === 'generator')!;
    const neighbour = world.bricks.find(
      (b) =>
        b !== gen &&
        !b.boss &&
        !b.dead &&
        Math.abs(b.col - gen.col) + Math.abs(b.row - gen.row) <= 1,
    )!;
    expect(neighbour.shield).toBe(generatorShieldCharges(21));
    applyDamage(world, gen, 1e9, makeCtx(gen.x, gen.y, 1e9, 'ball'));
    expect(gen.dead).toBe(true);
    expect(neighbour.shield).toBe(0);
  });
});

describe('mechanism bricks: splitter', () => {
  it('leaves two half-size splinters the same tick, and they never split again', () => {
    // Level 24: the splitter rung (level 21 sits before it, 25 is the boss).
    const session = sessionAt(24);
    const world = session.world;
    const parent = world.bricks.find((b) => b.type === 'splitter')!;
    const aliveBefore = world.brickCount();
    const unit = parent.maxHp / BRICK_HP.splitter;
    applyDamage(world, parent, 1e9, makeCtx(parent.x, parent.y, 1e9, 'ball'));
    expect(parent.dead).toBe(true);
    const children = world.bricks.filter(
      (b) => !b.dead && b.type === 'normal' && b.col === parent.col && b.row === parent.row,
    );
    expect(children.length).toBe(2);
    for (const child of children) {
      expect(child.maxHp).toBe(Math.max(1, Math.round(unit * SPLIT_CHILD_SHARE)));
      expect(child.w).toBeCloseTo(parent.w * 0.55, 6);
      expect(child.h).toBeCloseTo(parent.h * 0.55, 6);
    }
    expect(world.brickCount()).toBe(aliveBefore + 1);
    // The level must not have cleared out from under the splinters.
    expect(session.phase).toBe('playing');
  });
});
