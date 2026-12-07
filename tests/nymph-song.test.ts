import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { buildLevel } from '../src/game/levels/generator';
import { ANY_PART } from '../src/game/bossShots';
import { NYMPH } from '../src/game/nymph';
import { makeBall, type Ball } from '../src/game/entities';
import { createRun } from '../src/game/run';
import { World } from '../src/game/world';

/**
 * 妮姆芙's Paradise Song through the world: poured from her mouth to a patch of the paddle's
 * ground, standing there and striking it on the beat until it is spent. Its beats are met like
 * any attack — the paddle holding the light blocks every beat, the paddle away pays them — while
 * the light itself swallows the balls that fly into it. The pattern's own shape is
 * `boss-patterns.test.ts`'s; this is the wiring of the patch itself.
 */

const DT = 1 / 60;
/** The mouth: her head's disc is the first part the song names, so the pour leaves from there. */
const HEAD_Y = 226;

function fightWith(attack: (typeof NYMPH)['attacks'][number]): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  const world = new World(run, buildLevel(40, rng), rng.fork(), { character: true });
  // Reforge is off too: she pours bricks on a clock of her own, and this test counts shields.
  world.character!.def = { ...NYMPH, attacks: [attack], reforge: null };
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  for (const ball of world.balls) world.voidBall(ball);
  // The wall's guns and its sinking bricks cost shields too: clear the field, so every shield
  // this test counts was spent on the song and nothing else.
  for (const brick of world.bricks) brick.dead = true;
  world.bricks.length = 0;
  world.bullets.length = 0;
  return world;
}

describe('her song, through the world', () => {
  it('is poured from her mouth to a patch one paddle wide plus a little, and the paddle holding the light blocks every beat', () => {
    const world = fightWith({ kind: 'song', from: ['head', ANY_PART], cd: 99, windup: 0.4, every: 0.3 });
    const beats: boolean[] = [];
    const hp0 = world.hp;
    world.events.on('song', (e) => {
      expect(e.width).toBeGreaterThanOrEqual(100);
      expect(e.width).toBeLessThanOrEqual(180);
      beats.push(e.blocked);
    });
    world.character!.attackCd = 0;
    // The paddle stands where the song is aimed, dead centre of the patch, and holds. One song
    // only: her clock after it is an age (cd 99), so what plays here is the one sung — and the
    // wait after lets it be spent before the next part asks anything of the paddle.
    let poured = false;
    let landed = false;
    let mouthY = NaN;
    for (let t = 0; t < 6; t += DT) {
      const song = world.strikes()[0];
      if (song) {
        // What stands here is hers alone: a song, and not a plunge.
        if (song.form === 'song' && !poured) mouthY = song.fromY;
        poured = true;
        if (song.age >= song.travel) landed = true;
      }
      world.input.x = song ? song.x : 360;
      world.update(DT);
    }
    // It leaves her mouth: the pour's start is her head's height, not some fixed place aloft.
    expect(poured).toBe(true);
    expect(Math.abs(mouthY - HEAD_Y)).toBeLessThan(80);
    expect(landed).toBe(true);
    // The paddle held the light the whole way through: every beat of the patch struck against
    // her and none of them cost a shield — holding the song is holding it, the way any attack
    // is held.
    expect(beats.length).toBeGreaterThanOrEqual(2);
    expect(beats.every((blocked) => blocked)).toBe(true);
    expect(world.hp).toBe(hp0);
    // And it is no shot: nothing of it ever sits in the field's bullets, so no ball shreds it —
    // every build meets it the same way, paddle under the light.
    expect(world.bullets.filter((bullet) => bullet.stolen === undefined && bullet.visual === 'song')).toHaveLength(0);
  });

  it('is spent after its span: the patch goes dark, and nothing of it hangs over the arena', () => {
    const world = fightWith({ kind: 'song', from: ['head', ANY_PART], cd: 99, windup: 0.4 });
    world.character!.attackCd = 0;
    for (let t = 0; t < 8; t += DT) world.update(DT);
    expect(world.strikes()).toHaveLength(0);
  });

  it('takes the balls that fly into its cone as lost — and leaves a core of them in the air', () => {
    const world = fightWith({ kind: 'song', from: ['head', ANY_PART], cd: 99, windup: 0.4 });
    // Five balls in the air: two of them dead in the cone's path (one high where it is narrow,
    // on its centre line; one low in the patch), three well outside it.
    const inCone = [flyingBall(world, 360, 500), flyingBall(world, 355, 880)];
    flyingBall(world, 80, 500);
    flyingBall(world, 640, 880);
    flyingBall(world, 80, 880);
    expect(world.freeBallCount()).toBe(5);
    world.character!.attackCd = 0;
    // The paddle stands off the patch with shield to spare: its beats now land where no paddle
    // holds the light, and this test counts the cone's take, not the paddle's shields — so the
    // shield is padded past anything six unblocked beats can spend, and the world stays playing.
    world.hp = 99;
    let eatenSeen = false;
    for (let t = 0; t < 4; t += DT) {
      world.input.x = 80;
      world.update(DT);
      if (world.strikes().some((s) => s.form === 'song' && s.age > s.travel) && inCone.some((ball) => !ball.alive))
        eatenSeen = true;
    }
    // The two in the cone's way were gone for a beat — lost as any lost ball is, not voided —
    // and came back from the paddle; the three outside it never stirred.
    expect(eatenSeen).toBe(true);
    expect(inCone.every((ball) => !ball.voided)).toBe(true);
    expect(world.freeBallCount()).toBeGreaterThanOrEqual(3);
    expect(world.balls.filter((ball) => ball.alive && !ball.child)).toHaveLength(5);
  });

  it('never takes the last of them: a core of balls stays in the air however many fly into it', () => {
    const world = fightWith({ kind: 'song', from: ['head', ANY_PART], cd: 99, windup: 0.4 });
    // Two balls, both dead in the cone: the song may not leave the paddle with nothing.
    const pair = [flyingBall(world, 360, 500), flyingBall(world, 360, 880)];
    world.character!.attackCd = 0;
    for (let t = 0; t < 2; t += DT) {
      world.input.x = 80;
      world.update(DT);
    }
    expect(world.strikes().length).toBe(1);
    expect(pair.every((ball) => ball.alive)).toBe(true);
  });

  it('costs the paddle every beat once it has left the light: a beat landing unblocked is paid as any attack past the paddle is', () => {
    const world = fightWith({ kind: 'song', from: ['head', ANY_PART], cd: 99, windup: 0.4, every: 0.3 });
    const beats: boolean[] = [];
    world.events.on('song', (e) => beats.push(e.blocked));
    world.character!.attackCd = 0;
    // The paddle leaves a full patch's width aside, and holds there from before the pour lands:
    // the patch is told of the whole while the song travels, and where it lands is plain — the
    // paddle that is not there pays the beats, the way anything past the paddle is paid for.
    let songX = 360;
    const hurts: number[] = [];
    let seen = world.hp;
    for (let t = 0; t < 6; t += DT) {
      const song = world.strikes()[0];
      if (song && t < DT * 2) songX = song.x;
      world.input.x = t < DT * 2 && !song ? 360 : clampOut(songX, 150);
      world.update(DT);
      if (world.hp < seen) {
        hurts.push(t);
        seen = world.hp;
      }
    }
    expect(beats.length).toBeGreaterThanOrEqual(2);
    expect(beats.every((blocked) => !blocked)).toBe(true);
    expect(hurts.length).toBeGreaterThanOrEqual(2);
    expect(hurts.length).toBeLessThanOrEqual(8);
  });
});

/** A ball of the player's, flying straight up from where it is put: one more in the air. */
function flyingBall(world: World, x: number, y: number): Ball {
  const ball = makeBall({ x, y, angle: -Math.PI / 2, speed: 400, radius: 9, mult: 1 });
  world.balls.push(ball);
  return ball;
}

/** A standing place plainly outside the patch, whichever wall is nearer. */
function clampOut(x: number, width: number): number {
  const out = x + width + 80;
  return out > 720 - 60 ? x - width - 80 : out;
}
