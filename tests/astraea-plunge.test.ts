import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { buildLevel } from '../src/game/levels/generator';
import { ANY_PART } from '../src/game/bossShots';
import { ASTRAEA } from '../src/game/astraea';
import { makeBall, type Ball } from '../src/game/entities';
import { botTarget } from '../src/game/bot';
import { createRun } from '../src/game/run';
import { World, type PlungeField } from '../src/game/world';

/**
 * 阿斯特蕾亚's great sword through the world, on the song's own plan: the ground where the
 * paddle stood lit first, for the whole of the telling; then a blade of light fallen down the
 * lane and planted in it; then the patch struck on the beat until it is spent — and nothing a
 * ball can do about it, since nothing of it is a shot, while every ball that touches it is lost.
 * The pattern's own shape is `boss-patterns.test.ts`'s; this is the wiring of the lane itself.
 */

const DT = 1 / 60;
/** One plunge, told of for a fifth of a second: the telling and the fall are short here, so the beats have room. */
const PLUNGE = { kind: 'plunge', from: ['body', ANY_PART], cd: 99, windup: 0.2 } as const;
/** Where the paddle stands for the ball tests: a lane clear of her whole width, so nothing she draws turns a ball. */
const LANE_X = 100;

function fightWith(attack: (typeof ASTRAEA)['attacks'][number], paddleX = 360): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  const world = new World(run, buildLevel(45, rng), rng.fork(), { character: true });
  world.character!.def = { ...ASTRAEA, attacks: [attack], reforge: null };
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  for (const ball of world.balls) world.voidBall(ball);
  // Clear the field, so every shield this file counts was spent on the sword and nothing else.
  for (const brick of world.bricks) brick.dead = true;
  world.bricks.length = 0;
  world.bullets.length = 0;
  world.paddle.x = paddleX;
  world.paddle.targetX = paddleX;
  world.input.x = paddleX;
  world.character!.attackCd = 0;
  return world;
}

/** The plunge standing on the field, if one is. */
const plungeOf = (world: World): PlungeField | undefined =>
  world.strikes().find((strike): strike is PlungeField => strike.form === 'plunge');

/**
 * Throws it where the paddle stands: the lane is lit in the step the attack fires, and the
 * paddle has already moved by then if the input says to — so the first step is taken standing
 * still, and the paddle may go wherever after.
 */
function lit(world: World): PlungeField {
  world.update(DT);
  const plunge = plungeOf(world);
  expect(plunge).toBeDefined();
  return plunge!;
}

describe('her great sword, through the world', () => {
  it('is told of where the paddle stands before anything moves: the patch lit, nothing striking, for the whole of its telling', () => {
    const world = fightWith(PLUNGE);
    const hp0 = world.hp;
    // The paddle stands where the sword is aimed, dead centre, and holds through the telling
    // and the fall alike: neither costs anything, and the fall is sounded once, where it lands.
    const falls: { x: number; moment: string }[] = [];
    world.events.on('plunge', (e) => falls.push({ x: e.x, moment: e.moment }));
    let toldAt = NaN;
    let landedAt = NaN;
    let blade = 0;
    let patchX = NaN;
    let every = 0;
    let seen = hp0;
    const hurts: number[] = [];
    for (let t = 0; t < 1.1; t += DT) {
      const plunge = plungeOf(world);
      if (plunge) {
        if (Number.isNaN(toldAt)) toldAt = t;
        if (plunge.landed && Number.isNaN(landedAt)) landedAt = t;
        blade = plunge.blade;
        patchX = plunge.x;
        every = plunge.every;
      }
      world.input.x = 360;
      world.update(DT);
      if (world.hp < seen) {
        hurts.push(t);
        seen = world.hp;
      }
    }
    // On the ground the moment it is thrown — where the paddle stood, not where it is going —
    // and there for the whole of the telling before the blade moves.
    expect(toldAt).toBeLessThan(DT * 2);
    expect(patchX).toBeCloseTo(360, 0);
    expect(landedAt).toBeGreaterThanOrEqual(0.5 - DT);
    expect(landedAt).toBeLessThan(0.6);
    expect(blade).toBeGreaterThan(0);
    // Told of, and fallen, and not one shield paid for either: the first beat is the blade's,
    // and it comes a beat after the landing — nothing before it.
    expect(hurts.length).toBeGreaterThan(0);
    expect(hurts.every((t) => t >= landedAt + every - DT)).toBe(true);
    expect(falls.filter((fall) => fall.moment === 'fall')).toHaveLength(1);
    expect(falls[0]!.x).toBeCloseTo(360, 0);
  });

  it('strikes its patch on the beat while the paddle stands there — and is no shot', () => {
    const world = fightWith(PLUNGE);
    const hurts: number[] = [];
    const hp0 = world.hp;
    let seen = hp0;
    world.events.on('plunge', (e) => {
      expect(e.width).toBeGreaterThanOrEqual(120);
      expect(e.width).toBeLessThanOrEqual(180);
    });
    for (let t = 0; t < 6; t += DT) {
      const plunge = plungeOf(world);
      world.input.x = plunge ? plunge.x : 360;
      world.update(DT);
      if (world.hp < seen) {
        hurts.push(t);
        seen = world.hp;
      }
      if (world.state !== 'playing') break;
    }
    // A few shields over its span, each shield a beat the paddle paid — a stretch of paying,
    // never a drain.
    expect(hurts.length).toBeGreaterThanOrEqual(2);
    expect(hurts.length).toBeLessThanOrEqual(6);
    // And it is no shot: nothing of it ever sits in the field's bullets, so nothing can block,
    // bat back or shred it — every build meets it the same way.
    expect(world.bullets).toHaveLength(0);
  });

  it('is spent after its span: the patch goes dark, and nothing of it hangs over the arena', () => {
    const world = fightWith(PLUNGE);
    for (let t = 0; t < 8; t += DT) {
      world.input.x = LANE_X;
      world.update(DT);
    }
    expect(world.strikes()).toHaveLength(0);
  });

  it('takes the balls that touch it as lost — the blade its whole height, the patch its whole width — and leaves a core of them', () => {
    // The paddle stands well off the patch, under one of the outside balls, so nothing it counts
    // is spent on shields and that one keeps bouncing on it.
    const PADDLE_X = 640;
    const world = fightWith(PLUNGE, LANE_X);
    // Lit where the paddle stood — in the lane clear of her — before it goes.
    const plunge = lit(world);
    expect(plunge.x).toBeCloseTo(LANE_X, 0);
    // Four balls: one high in the blade's lane, flying straight up and down it; three well
    // outside it.
    const inLane = [flyingBall(world, LANE_X, 300, -Math.PI / 2)];
    flyingBall(world, 300, 300, -Math.PI / 2);
    flyingBall(world, PADDLE_X, 300, -Math.PI / 2);
    flyingBall(world, LANE_X + 150, 300, -Math.PI / 2);
    expect(world.freeBallCount()).toBe(4);
    // While it is told of, nothing is taken: the lane is light on the ground, not a thing yet.
    for (let t = 0; t < 0.35; t += DT) {
      world.input.x = PADDLE_X;
      world.update(DT);
    }
    expect(plunge.landed).toBe(false);
    expect(world.freeBallCount()).toBe(4);
    // The second, a breath before the blade lands: clear of the blade's edge but inside the
    // patch's width, a little above the patch and coming down into it as the blade does — where
    // only the patch is wide enough to reach it.
    inLane.push(flyingBall(world, LANE_X + plunge.blade / 2 + 15, 790, Math.PI / 2));
    for (let t = 0; t < 1 && !plungeOf(world)!.landed; t += DT) {
      world.input.x = PADDLE_X;
      world.update(DT);
    }
    expect(plungeOf(world)!.landed).toBe(true);
    // The two that touched the sword are gone that very step — lost as any lost ball is, not
    // voided — and the three outside it never stirred.
    expect(world.hp).toBe(world.maxHp);
    expect(inLane.every((ball) => !ball.voided)).toBe(true);
    expect(inLane.every((ball) => !ball.alive)).toBe(true);
    expect(world.freeBallCount()).toBe(3);
    // And they are back: a lost ball is re-launched from the paddle, the way any lost ball is.
    let back = 0;
    for (let t = 0; t < 4; t += DT) {
      world.input.x = PADDLE_X;
      world.update(DT);
      for (const ball of inLane) if (ball.alive) back++;
    }
    expect(back).toBeGreaterThan(0);
    expect(world.balls.filter((ball) => !ball.voided)).toHaveLength(5);
  });

  it('never takes the last of them: a core of balls stays in the air however many fly into it', () => {
    const world = fightWith(PLUNGE, LANE_X);
    // Lit in the lane clear of her, before the paddle goes.
    lit(world);
    // Two balls, both dead in the blade's lane: the sword may not leave the paddle with nothing.
    const pair = [flyingBall(world, LANE_X, 300, -Math.PI / 2), flyingBall(world, LANE_X, 500, -Math.PI / 2)];
    // Long enough for the blade to land and stand a while; short enough that both balls are
    // still in the air on their own account, before they come back down past the paddle.
    for (let t = 0; t < 1.2; t += DT) {
      world.input.x = LANE_X + 300;
      world.update(DT);
    }
    expect(plungeOf(world)!.x).toBeCloseTo(LANE_X, 0);
    expect(plungeOf(world)!.landed).toBe(true);
    expect(pair.every((ball) => ball.alive)).toBe(true);
  });

  it('costs the paddle nothing once it has stepped off the patch — and it is told of from the first step, so there is time', () => {
    const world = fightWith({ ...PLUNGE, windup: 0.4 }, 360);
    // The paddle starts dead centre, where the sword is aimed, and leaves at once — the patch is
    // on the ground before the blade moves, and the telling is the time to go.
    for (let t = 0; t < 6; t += DT) {
      const plunge = plungeOf(world);
      world.input.x = plunge ? plunge.x + plunge.width + 80 : 360;
      world.update(DT);
    }
    expect(world.hp).toBe(world.maxHp);
  });

  it('goes out with the paddle: nothing of it is left standing over a fallen paddle', () => {
    const world = fightWith(PLUNGE);
    world.update(DT);
    expect(plungeOf(world)).toBeDefined();
    world.damagePlayer(999);
    expect(world.state).toBe('dying');
    expect(world.strikes()).toHaveLength(0);
  });

  it('is a lane the driver leaves from the moment it is lit, not from the moment it strikes', () => {
    const world = fightWith(PLUNGE);
    world.update(DT);
    const plunge = plungeOf(world)!;
    expect(plunge.landed).toBe(false);
    // Nothing else asks anything of the paddle here, so wherever it chooses is the lane's doing.
    const target = botTarget(world);
    const reach = world.paddle.halfW * 0.4 + plunge.width / 2;
    expect(Math.abs(target - plunge.x)).toBeGreaterThan(reach);
  });
});

/** A ball of the player's, flying straight from where it is put: one more in the air. */
function flyingBall(world: World, x: number, y: number, angle: number): Ball {
  const ball = makeBall({ x, y, angle, speed: 400, radius: 9, mult: 1 });
  world.balls.push(ball);
  return ball;
}
