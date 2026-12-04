import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { PADDLE_Y } from '../src/game/config';
import { buildLevel } from '../src/game/levels/generator';
import { ANY_PART } from '../src/game/bossShots';
import { IKAROS } from '../src/game/ikaros';
import { makeBall, type Bullet } from '../src/game/entities';
import { createRun } from '../src/game/run';
import { World } from '../src/game/world';

/**
 * Apollo's arrow through the world: the violet shot the paddle can stop, and the one that goes
 * off where it is stopped. Blocked, it bursts — and every shot of hers within the arrow's own
 * reach goes with it, hers only, the stolen ones spared (those are the player's balls waiting
 * to be taken back). Let past, it costs a shield at the floor and clears nothing. The pattern's
 * own shape is `boss-patterns.test.ts`'s; this is the wiring of the blast itself.
 */

const DT = 1 / 60;

function fightWith(paddleX: number): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  const world = new World(run, buildLevel(35, rng), rng.fork(), { character: true });
  // One attack held back for a phase she never reaches: the clock winds, nothing is thrown,
  // and the attack walk has a `next` to stand on (an empty list is no fight she could run).
  world.character!.def = {
    ...IKAROS,
    attacks: [{ kind: 'arrow', from: ['body', ANY_PART], phase: 9, cd: 999 }],
    reforge: null,
  };
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  for (const ball of world.balls) world.voidBall(ball);
  // Clear the field, so everything this file counts is the arrow's doing and nothing else's.
  for (const brick of world.bricks) brick.dead = true;
  world.bricks.length = 0;
  world.bullets.length = 0;
  // No singularity wandering under the parked shots: the blast is what must clear them.
  (world as unknown as { singularity: unknown }).singularity = null;
  world.paddle.x = paddleX;
  world.paddle.targetX = paddleX;
  world.input.x = paddleX;
  return world;
}

/** A violet arrow falling straight down at the paddle's column, at the pace the pattern looses it. */
function arrowAt(x: number, y: number): Bullet {
  return {
    id: 1,
    x,
    y,
    vx: 0,
    vy: 420,
    r: 11,
    dead: false,
    visual: 'arrow',
    tint: 0xb06bff,
    damage: 1,
    detonate: 240,
  };
}

/** A plain parked shot of hers (no course of its own, so it waits where it is put). */
function parked(x: number, y: number, stolen = false): Bullet {
  return { id: 2, x, y, vx: 0, vy: 0, r: 7, dead: false, visual: 'feather', tint: 0xff9ad5, stolen };
}

describe('her violet arrow, through the world', () => {
  it('goes off where the paddle stops it: her shots about it go with it, the far and the stolen do not', () => {
    const world = fightWith(360);
    world.bullets.push(
      arrowAt(360, PADDLE_Y - 40),
      parked(330, PADDLE_Y - 60),
      parked(400, PADDLE_Y - 80),
      parked(60, 200),
      parked(340, PADDLE_Y - 50, true),
    );
    const hp0 = world.hp;
    const blasts: { radius: number; color: number }[] = [];
    const cleared: number[] = [];
    world.events.on('explode', (e) => blasts.push({ radius: e.radius, color: e.color }));
    world.events.on('bulletPop', (e) => {
      if (!e.blocked) cleared.push(0);
    });
    for (let t = 0; t < 0.6 && world.bullets.some((shot) => !shot.dead); t += DT) world.update(DT);
    // Blocked, not passed: not one shield paid for it.
    expect(world.hp).toBe(hp0);
    // One blast, the arrow's own reach (two thirds of the field's width) and violet.
    expect(blasts).toHaveLength(1);
    expect(blasts[0]!.radius).toBe(240);
    expect(blasts[0]!.color).toBe(0xb06bff);
    // The two shots of hers about the paddle are gone, each popped as a clear and not a block.
    expect(cleared).toHaveLength(2);
    expect(world.bullets.find((shot) => shot.x === 330)).toBeUndefined();
    expect(world.bullets.find((shot) => shot.x === 400)).toBeUndefined();
    // The one well out of reach stands, and the stolen ball waiting to be taken back stands.
    expect(world.bullets.find((shot) => shot.x === 60)).toBeDefined();
    expect(world.bullets.find((shot) => shot.stolen)).toBeDefined();
  });

  it('let past, it costs a shield at the floor — and clears nothing on its way down', () => {
    const world = fightWith(500);
    // The arrow falls at x=100, a lane clear of the paddle standing at 500; a shot of hers is
    // parked right on its course, and must still be there when it lands.
    world.bullets.push(arrowAt(100, PADDLE_Y - 40), parked(100, PADDLE_Y - 100));
    const hp0 = world.hp;
    const blasts: number[] = [];
    let passed = false;
    world.events.on('explode', () => blasts.push(0));
    world.events.on('bulletPass', () => {
      passed = true;
    });
    for (let t = 0; t < 2.5 && !passed; t += DT) world.update(DT);
    expect(passed).toBe(true);
    expect(blasts).toHaveLength(0);
    expect(hp0 - world.hp).toBe(1);
    expect(world.bullets.some((shot) => !shot.dead)).toBe(true);
  });

  it('never reaches the floor as a blast: the arrow stopped at the paddle is gone the frame it is caught', () => {
    const world = fightWith(360);
    world.bullets.push(arrowAt(360, PADDLE_Y - 40));
    let passed = false;
    world.events.on('bulletPass', () => {
      passed = true;
    });
    for (let t = 0; t < 2.5; t += DT) world.update(DT);
    // Caught, it is gone where it was caught: nothing of it ever falls on to the floor line.
    expect(passed).toBe(false);
    expect(world.bullets).toHaveLength(0);
  });

  it('flies through balls: nothing on the field breaks it — only the paddle sets it off', () => {
    const world = fightWith(360);
    // The arrow falls dead centre; a ball is put right on its course, the way a multiball field
    // is full of them. Balls shred ordinary shots on crossing — this one they fly through.
    world.bullets.push(arrowAt(360, PADDLE_Y - 160));
    world.balls.push(
      makeBall({ x: 360, y: PADDLE_Y - 130, angle: -Math.PI / 2, speed: 300, radius: 7, mult: 1, child: false }),
    );
    const blasts: unknown[] = [];
    world.events.on('explode', (e) => blasts.push(e));
    // Past the crossing and short of the paddle: the arrow is still on the field.
    for (let t = 0; t < 0.3 && blasts.length === 0; t += DT) world.update(DT);
    expect(world.bullets.some((shot) => shot.detonate !== undefined), 'the arrow survives the crossing').toBe(true);
    // Down to the paddle: stopped, and set off — once.
    for (let t = 0; t < 1.2 && blasts.length === 0; t += DT) world.update(DT);
    expect(blasts).toHaveLength(1);
  });

  it('is stopped where its tip meets the paddle — never a step past the paddle line', () => {
    // The shot's point is the arrow's TIP (the whole of it trails behind, `scene.ts`), and the
    // world judges the paddle against that point. So the arrow is caught the step its tip
    // reaches the paddle, and the blast is centred on the paddle's line — never below it, where
    // a tip-first arrow would read as having gone through before it burst.
    const world = fightWith(360);
    const hp0 = world.hp;
    const blasts: { x: number; y: number }[] = [];
    world.events.on('explode', (e) => blasts.push({ x: e.x, y: e.y }));
    world.bullets.push(arrowAt(360, PADDLE_Y - 300));
    for (let t = 0; t < 1 && blasts.length === 0; t += DT) world.update(DT);
    expect(blasts).toHaveLength(1);
    // Caught above the paddle's own line: the tip had only just met it.
    expect(blasts[0]!.y).toBeLessThan(PADDLE_Y);
    expect(blasts[0]!.y).toBeGreaterThan(PADDLE_Y - 8 - 11 - 1260 * DT);
    // And the burst costs no shield: the block is the block, and the blast is its reward.
    expect(world.hp).toBe(hp0);
  });

  it('cannot step over the paddle at three times the pace: the swept block catches it in one frame', () => {
    // At 1260 units a second the arrow covers 21 units a step, more than the paddle's whole block
    // band — a point sample would land on the far side of it and read as a miss. The swept test
    // catches the line it travelled, so the arrow is stopped however fast it comes.
    for (const speed of [1260, 2000, 4000]) {
      const world = fightWith(360);
      const hp0 = world.hp;
      const blasts: unknown[] = [];
      let passed = false;
      world.events.on('explode', (e) => blasts.push(e));
      world.events.on('bulletPass', () => {
        passed = true;
      });
      const shot = { ...arrowAt(360, PADDLE_Y - 60), vy: speed };
      world.bullets.push(shot);
      for (let t = 0; t < 0.5 && blasts.length === 0 && !passed; t += DT) world.update(DT);
      expect(blasts, `at ${speed} units a second`).toHaveLength(1);
      expect(passed, `at ${speed}: nothing slipped past`).toBe(false);
      expect(world.hp, `at ${speed}: no shield paid`).toBe(hp0);
    }
  });

  it('meets a paddle standing in its path, wherever the landing was drawn', () => {
    // The landing is random and the arrow goes down a slanted line to it; a paddle that happens
    // to stand on that line stops it in passing — the block is the paddle's own width wherever
    // the shot meets it, and the blast bursts at the meeting point, not at the mark.
    // The line from (360, 590) down to the landing at 120 passes the paddle's line near 135.
    const world = fightWith(135);
    const hp0 = world.hp;
    const blasts: { x: number; y: number }[] = [];
    world.events.on('explode', (e) => blasts.push({ x: e.x, y: e.y }));
    const dx = 120 - 360;
    const dy = 300;
    const len = Math.hypot(dx, dy);
    world.bullets.push({
      ...arrowAt(360, PADDLE_Y - 300),
      vx: (dx / len) * 1260,
      vy: (dy / len) * 1260,
    });
    for (let t = 0; t < 1 && blasts.length === 0; t += DT) world.update(DT);
    expect(blasts).toHaveLength(1);
    expect(Math.abs(blasts[0]!.x - 135), 'stopped on the paddle it crossed').toBeLessThan(60);
    expect(world.hp).toBe(hp0);
  });
});
