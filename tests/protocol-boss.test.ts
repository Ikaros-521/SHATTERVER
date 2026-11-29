import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { explode, spawnHole } from '../src/game/combat';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { World } from '../src/game/world';

/**
 * The protocols — the strikes that are not a ball — reach her too: the laser lane, the orbital
 * lance, the thunderhead, the blasts her summons leave behind, the ground she stands in. Guidance
 * aims at her already (`guidance.test.ts`); this is the rest of the arsenal finding her, and the
 * shield turning every one of them away from the core while it holds.
 */

const DT = 1 / 60;

/** 绯樱's own sector: the twentieth, whatever the campaign's length grows to. */
const HIYOU_LEVEL = 20;

function makeFight(): World {
  const rng = new RNG(7);
  const run = createRun('campaign', 7);
  return new World(run, buildLevel(HIYOU_LEVEL, rng), rng.fork(), { character: true });
}

/** Steps the world until `predicate` holds or `seconds` of game time pass. */
function runUntil(world: World, predicate: () => boolean, seconds: number): void {
  for (let t = 0; !predicate() && t < seconds; t += DT) world.update(DT);
}

/** Counts protocol strikes as they land — a hit with no brick under it. Returns the live counter. */
function countProtocolHits(world: World): () => number {
  let blows = 0;
  world.events.on('hit', (e) => {
    if (e.source === 'secondary' && e.brick === null) blows++;
  });
  return () => blows;
}

/** The field is hers alone: whatever filler the sector carried is swept away, so no brick takes a strike meant for her. */
function sweepField(world: World): void {
  for (const brick of world.bricks) brick.dead = true;
}

describe('the protocols reach her', () => {
  it('the laser lane lands on a disc of hers', () => {
    const world = makeFight();
    runUntil(world, () => world.state === 'playing', 3);
    sweepField(world);
    const disc = world.strikableDiscs()[0]!;
    world.paddle.x = disc.x;
    world.live.laserLevel = 1;
    const blows = countProtocolHits(world);
    runUntil(world, () => blows() > 0, 2);
    expect(blows()).toBeGreaterThan(0);
  });

  it('the orbital lance falls on her when the field is gone', () => {
    const world = makeFight();
    runUntil(world, () => world.state === 'playing', 3);
    sweepField(world);
    world.live.orbitalCount = 1;
    const blows = countProtocolHits(world);
    runUntil(world, () => blows() > 0, 5);
    expect(blows()).toBeGreaterThan(0);
  });

  it('the thunderhead strikes the lowest thing standing — her, when her discs are all that is left', () => {
    const world = makeFight();
    runUntil(world, () => world.state === 'playing', 3);
    sweepField(world);
    const lowest = world.strikableDiscs().reduce((a, b) => (b.y > a.y ? b : a));
    world.live.thunder = 1;
    let struckY = 0;
    world.events.on('hit', (e) => {
      if (e.source === 'secondary' && e.brick === null) struckY = e.y;
    });
    runUntil(world, () => struckY > 0, 5);
    expect(struckY).toBeGreaterThan(0);
    // The bolt fell where she stands lowest: her sway moves a disc by a hair, not by a field.
    expect(Math.abs(struckY - lowest.y)).toBeLessThan(60);
  });

  it('a blast that reaches her lands on her', () => {
    const world = makeFight();
    runUntil(world, () => world.state === 'playing', 3);
    const disc = world.strikableDiscs()[0]!;
    const before = world.totalDamage;
    explode(world, disc.x, disc.y, 100, 50, 0xff5c2b, 'normal');
    expect(world.totalDamage).toBeGreaterThan(before);
  });

  it('a shard flying past the field meets a disc of hers in its way', () => {
    const world = makeFight();
    runUntil(world, () => world.state === 'playing', 3);
    const disc = world.strikableDiscs()[0]!;
    const before = world.totalDamage;
    world.shards.push({
      x: disc.x - 200,
      y: disc.y,
      vx: 1200,
      vy: 0,
      life: 1,
      power: 10,
      color: 0xffffff,
      dead: false,
    });
    world.update(DT);
    world.update(DT);
    expect(world.totalDamage).toBeGreaterThan(before);
  });

  it('the ground she stands in takes her at most a blow a second', () => {
    const world = makeFight();
    runUntil(world, () => world.state === 'playing', 3);
    const disc = world.strikableDiscs()[0]!;
    spawnHole(world, disc.x, disc.y, 50);
    // The hole chews every 0.12 seconds; a second of standing in it is one blow on her, no more.
    const blows = countProtocolHits(world);
    runUntil(world, () => false, 1);
    expect(blows()).toBe(1);
  });
});

describe('her shield turns the protocols away', () => {
  it('lists no core among the discs a strike may land on while the shield holds', () => {
    const world = makeFight();
    runUntil(world, () => world.state === 'playing', 3);
    expect(world.character!.state.shielded).toBe(true);
    expect(world.strikableDiscs().map((disc) => disc.id)).not.toContain('Core');
  });

  it('a strike aimed straight at the core is turned away, and the fight knows nothing of it', () => {
    const world = makeFight();
    runUntil(world, () => world.state === 'playing', 3);
    const core = world.characterDiscs().find((disc) => disc.id === 'Core')!;
    const before = world.totalDamage;
    world.strikeCharacterDisc(core, 50, 0, 1, core.x, core.y);
    expect(world.totalDamage).toBe(before);
  });
});
