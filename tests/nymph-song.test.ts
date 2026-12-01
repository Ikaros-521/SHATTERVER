import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { buildLevel } from '../src/game/levels/generator';
import { NYMPH } from '../src/game/nymph';
import { createRun } from '../src/game/run';
import { World } from '../src/game/world';

/** 
 * 妮姆芙's Paradise Song as a rolling shockwave, through the world: told of where the paddle
 * stood, rolling down as a band one paddle wide plus a little, beating on its rhythm while the
 * paddle holds inside it — and gone past the floor. The pattern's own fairness is
 * `boss-patterns.test.ts`'s; this is the wiring of the wave itself.
 */

const DT = 1 / 60;

function fightWith(attack: (typeof NYMPH)['attacks'][number]): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  const world = new World(run, buildLevel(40, rng), rng.fork(), { character: true });
  // Reforge is off too: she pours bricks on a clock of her own, and this test counts shields.
  world.character!.def = { ...NYMPH, attacks: [attack], reforge: null };
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  for (const ball of world.balls) world.voidBall(ball);
  // The wall's guns and its sinking bricks cost shields too: clear the field, so every shield
  // this test counts was spent on the wave and nothing else.
  for (const brick of world.bricks) brick.dead = true;
  world.bricks.length = 0;
  world.bullets.length = 0;
  return world;
}

describe('her song, through the world', () => {
  it('rolls as a band one paddle wide plus a little, beats while the paddle holds inside it, and is gone past the floor', () => {
    const world = fightWith({ kind: 'song', cd: 99, windup: 0.4, every: 0.3 });
    let beats = 0;
    const hurts: number[] = [];
    const hp0 = world.hp;
    world.events.on('song', (e) => {
      beats++;
      expect(e.width).toBeGreaterThanOrEqual(120);
      expect(e.width).toBeLessThanOrEqual(180);
    });
    world.character!.attackCd = 0;
    // The paddle stands where the wave is aimed, dead centre of the band, and holds. One wave
    // only: her clock after it is an age (cd 99), so what rolls here is the one cast — and the
    // wait after lets its tail leave the floor before the next part asks anything of the paddle.
    let seen = hp0;
    for (let t = 0; t < 12; t += DT) {
      const wave = world.songWaves()[0];
      world.input.x = wave ? wave.x : 360;
      world.update(DT);
      if (world.hp < seen) {
        hurts.push(t);
        seen = world.hp;
      }
    }
    // The band spends its depth over its speed on the paddle's line, a beat every `every`:
    // holding inside it costs a few shields — a stretch of defence, never a drain.
    expect(hurts.length).toBeGreaterThanOrEqual(2);
    expect(hurts.length).toBeLessThanOrEqual(8);
    // Stepping out of the band stops the cost: the wave's own width told where its edges are.
    world.character!.attackCd = 0;
    const hp1 = world.hp;
    let waveXAtCast = -1;
    for (let t = 0; t < 8; t += DT) {
      const wave = world.songWaves()[0];
      if (wave && waveXAtCast < 0) waveXAtCast = wave.x;
      // The paddle stands a full band's width aside — out of the band, plainly — from where the
      // wave was cast, one side held the whole way through (no flip-flopping after a new wave).
      world.input.x = wave ? clampOut(waveXAtCast < 0 ? wave.x : waveXAtCast, wave.width) : 60;
      world.update(DT);
    }
    expect(world.hp).toBe(hp1);
    // And past the floor it is gone: no wave hangs over the arena.
    for (let t = 0; t < 4; t += DT) world.update(DT);
    expect(world.songWaves()).toHaveLength(0);
  });
});

/** A standing place plainly outside the band, whichever wall is nearer. */
function clampOut(x: number, width: number): number {
  const out = x + width + 80;
  return out > 720 - 60 ? x - width - 80 : out;
}
