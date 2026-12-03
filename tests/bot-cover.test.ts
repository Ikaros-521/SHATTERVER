import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { botTarget } from '../src/game/bot';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { World } from '../src/game/world';

/**
 * The bot’s judgement of what one paddle position can cover. A catch and a block can be
 * straddled only where a single spot between them truly is inside both the catch’s half-width
 * and the block’s reach — anything wider promises a cover the paddle cannot keep, and the shot
 * it promised to block lands.
 */

function makeCourt(): World {
  const rng = new RNG(5);
  const run = createRun('endless', 5);
  const world = new World(run, buildLevel(1, rng), rng.fork(), { bot: true });
  for (const brick of world.bricks) brick.dead = true;
  for (const ball of world.balls) ball.alive = false;
  return world;
}

describe('the bot’s cover of a catch and a block together', () => {
  it('stands between them where one spot covers both, and never calls a wider pair covered', () => {
    const world = makeCourt();
    const paddle = world.paddle;
    const reach = paddle.halfW + 7 + 8; // the block box of the shot below

    // A capsule due in 1.26s at the field’s middle, and her shot due 0.12s after it, 110 units
    // across: inside a straddle (2 × min(halfW, reach) − 8 = 116), so the paddle stands between.
    world.pickups.push({
      id: 1,
      kind: 'buff',
      value: 0,
      buff: null,
      x: 360,
      y: 578,
      vx: 0,
      vy: 240,
      spd: 0,
      t: 0,
      dead: false,
    });
    const shot = { id: 2, x: 470, y: 550, vx: 0, vy: 240, r: 7, dead: false };
    world.bullets.push(shot);

    const target = botTarget(world);
    // Whatever it chose, the shot is blocked: within its reach of the paddle’s centre.
    expect(Math.abs(target - shot.x)).toBeLessThanOrEqual(reach + 0.5);

    // Push the pair past what any one spot can cover, with the catch due first: the block wins,
    // as it always must — a buff is never worth a life.
    world.pickups[0]!.x = 200;
    shot.x = 470;
    const far = botTarget(world);
    expect(Math.abs(far - shot.x)).toBeLessThanOrEqual(reach + 0.5);
  });
});
