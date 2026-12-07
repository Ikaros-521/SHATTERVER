import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { makeBall, type Bullet } from '../src/game/entities';
import { buildLevel } from '../src/game/levels/generator';
import { NYMPH } from '../src/game/nymph';
import { createRun } from '../src/game/run';
import { World } from '../src/game/world';

/**
 * The electronic warfare itself, through the world: the dome that rewrites a ball's course, the
 * balls she marks and makes her own, and the ball the paddle takes straight back by blocking
 * what she made of it. Her table entries and their fairness are `boss-patterns.test.ts`'s; this
 * is the wiring — and each test here is a way the wiring had gone wrong once.
 */

const DT = 1 / 60;
const NYMPH_LEVEL = 40;

/** How far a heading stands from straight down, the short way round. */
function offDown(heading: number): number {
  let d = heading - Math.PI / 2;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/** Her fight with one attack of hers alone, so the cast under test is the one that fires. */
function fightWith(attack: (typeof NYMPH)['attacks'][number]): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  const world = new World(run, buildLevel(NYMPH_LEVEL, rng), rng.fork(), { character: true });
  world.character!.def = { ...NYMPH, attacks: [attack] };
  runUntil(world, () => world.state === 'playing', 3);
  // The level's own launch is out of the way: what flies from here is what the test put there,
  // so the counts below are the test's own.
  for (const ball of world.balls) world.voidBall(ball);
  return world;
}

/** Steps the world until `predicate` holds or `seconds` of game time pass. */
function runUntil(world: World, predicate: () => boolean, seconds: number): void {
  for (let t = 0; !predicate() && t < seconds; t += DT) world.update(DT);
}

/** A ball of the player's, flying from the open field: hers to bend, hers to mark. */
function flyingBall(world: World, x: number, y: number): void {
  world.balls.push(
    makeBall({ x, y, angle: -Math.PI / 2, speed: 400, radius: 9, mult: 1 }),
  );
}

describe('her interference, through the world', () => {
  it('a jammed dome rewrites what flies through it: the course spins, and is dragged down', () => {
    const world = fightWith({ kind: 'jam', cd: 99, windup: 0.2, dur: 3 });
    runUntil(world, () => world.jamZones().length > 0, 4);
    const dome = world.jamZones()[0]!;
    expect(dome.spin !== 0).toBe(true);
    // A ball straight through the middle of the dome: without interference it stays on its
    // course; inside it, the heading turns — whichever way the dome spins — and bends down.
    flyingBall(world, dome.x, dome.y);
    const ball = world.balls[world.balls.length - 1]!;
    const before = Math.atan2(ball.vy, ball.vx);
    for (let t = 0; t < 0.3; t += DT) world.update(DT);
    expect(ball.alive).toBe(true);
    const after = Math.atan2(ball.vy, ball.vx);
    expect(Math.abs(after - before)).toBeGreaterThan(0.2);
    // ...and towards straight down more than it started, whatever the spin's side.
    expect(offDown(after)).toBeLessThan(offDown(before));
    // A ball outside the dome flies untouched — low near the paddle, under the dome's lower rim
    // (the dome holds her whole body, so at its own height almost the whole field is inside).
    flyingBall(world, dome.x > 360 ? 60 : 660, 850);
    const clear = world.balls[world.balls.length - 1]!;
    const clearBefore = Math.atan2(clear.vy, clear.vx);
    for (let t = 0; t < 0.3; t += DT) world.update(DT);
    expect(Math.atan2(clear.vy, clear.vx)).toBeCloseTo(clearBefore, 5);
    // The dome stands its while, then goes dark.
    runUntil(world, () => world.jamZones().length === 0, 5);
    expect(world.jamZones()).toHaveLength(0);
  });

  it('she marks what flies and makes her shots of them, a beat apart — and leaves a core she never touches', () => {
    const world = fightWith({ kind: 'steal', cd: 99, steals: 2, windup: 0.5 });
    const stolen: { x: number; y: number }[] = [];
    world.events.on('steal', (e) => stolen.push({ x: e.x, y: e.y }));
    // Six balls in flight: two of them hers to take, four beyond her reach.
    for (let i = 0; i < 6; i++) flyingBall(world, 120 + i * 90, 500);
    world.character!.attackCd = 0;
    // What she makes of a ball is caught the frame it appears — a flying ball shreds what passes
    // through it, the field's own defence — so the shots are read as they are born.
    const seen = new Set<unknown>();
    const made: { x: number; y: number; vx: number; vy: number }[] = [];
    world.update(DT);
    for (let t = 0; t < 1.2; t += DT) {
      world.update(DT);
      for (const bullet of world.bullets)
        if (bullet.stolen && !seen.has(bullet)) {
          seen.add(bullet);
          made.push({ x: bullet.x, y: bullet.y, vx: bullet.vx, vy: bullet.vy });
        }
    }
    // Two shots of hers fell from where two balls flew; the two are gone for a breath, the four
    // untouched — and every shot of hers says so on its face.
    expect(stolen).toHaveLength(2);
    expect(stolen[0]!.x).not.toBe(stolen[1]!.x);
    const marked = world.balls.filter((ball) => ball.mark > 0);
    expect(marked).toHaveLength(0);
    expect(world.balls.filter((ball) => !ball.alive && !ball.child && !ball.voided)).toHaveLength(2);
    expect(made).toHaveLength(2);
    for (const shot of made) {
      expect(shot.vy).toBeGreaterThan(0);
      expect(shot.vx).toBe(0);
    }
    // ...and where each fell from is where its ball had flown.
    const from = new Set(stolen.map((at) => Math.round(at.x)));
    for (const shot of made) expect(from.has(Math.round(shot.x))).toBe(true);
  });

  it('two balls in flight and there is nothing she may take: the core holds', () => {
    const world = fightWith({ kind: 'steal', cd: 99, steals: 2, windup: 0.5 });
    let stolen = 0;
    world.events.on('steal', () => stolen++);
    flyingBall(world, 240, 500);
    flyingBall(world, 480, 500);
    world.character!.attackCd = 0;
    world.update(DT);
    for (let t = 0; t < 1.2; t += DT) world.update(DT);
    expect(stolen).toBe(0);
    expect(world.bullets.filter((bullet) => bullet.stolen)).toHaveLength(0);
    expect(world.balls.filter((ball) => ball.alive && !ball.child)).toHaveLength(2);
  });

  it('a stolen shot the paddle blocks hands the ball straight back', () => {
    const world = fightWith({ kind: 'steal', cd: 99, steals: 1, windup: 0.3 });
    let reclaimed = 0;
    world.events.on('reclaim', () => reclaimed++);
    // Three in flight: one is hers to take — the one straight above where the paddle stands —
    // and two beyond her reach, so the one dead ball there is is the one her shot was made from.
    flyingBall(world, 360, 600);
    flyingBall(world, 60, 600);
    flyingBall(world, 660, 600);
    world.character!.attackCd = 0;
    // The shot is caught the frame it is born and brought to the paddle's line: left to fall the
    // whole way, a roaming ball would shred it first — the field's own defence, and this test is
    // not about that.
    let shot: Bullet | null = null;
    for (let t = 0; t < 1.5 && !shot; t += DT) {
      world.update(DT);
      shot = world.bullets.find((bullet) => bullet.stolen && !bullet.dead) ?? null;
      if (shot) shot.y = world.paddle.y - 30;
    }
    expect(shot).not.toBeNull();
    const taken = world.balls.filter((ball) => !ball.alive && !ball.child && !ball.voided);
    expect(taken).toHaveLength(1);
    // The paddle stands under her shot: blocking it is catching.
    for (let t = 0; t < 2 && reclaimed === 0; t += DT) {
      world.input.x = shot!.x;
      world.update(DT);
    }
    expect(reclaimed).toBe(1);
    // The ball it was made from is back — re-launched at once, not left waiting for its clock:
    // its own re-launch was still a breath away when the catch called it home.
    expect(taken[0]!.alive || taken[0]!.respawnT <= 0).toBe(true);
  });
});
