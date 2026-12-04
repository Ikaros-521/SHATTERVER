import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { buildLevel } from '../src/game/levels/generator';
import { applyCharacterBurn } from '../src/game/characterBoss';
import { bossWardAbsorb, WARD_FORMING } from '../src/game/character';
import { createRun } from '../src/game/run';
import { DOT_PERIOD } from '../src/game/combat';
import { IKAROS } from '../src/game/ikaros';
import { World } from '../src/game/world';

/**
 * 帕拉斯, her ward, through the world. The ward is not one of her attacks: it is a clock of her
 * own, beside the arsenal — raised every so often, it takes blows for her one face at a time
 * until it is spent or its seconds run out. The shape of it is the fight's (`ikaros.ts`); this
 * is the wiring of the clock and of the faces.
 */

const DT = 1 / 60;

/** A fight of hers with nothing but the ward: no reforge, no bricks, no balls — and an attack
 * list of one, held back for a phase that never comes, so she throws nothing while it runs. */
function wardFight(ward: NonNullable<typeof IKAROS.ward>): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  const world = new World(run, buildLevel(35, rng), rng.fork(), { character: true });
  world.character!.def = { ...IKAROS, attacks: [{ ...IKAROS.attacks[0], phase: 9 }], reforge: null, ward };
  // The clock was wound at her start from the shipped def; the fight under test says its own.
  world.character!.wardCd = ward.first;
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  for (const ball of world.balls) world.voidBall(ball);
  for (const brick of world.bricks) brick.dead = true;
  world.bricks.length = 0;
  world.bullets.length = 0;
  return world;
}

const wardOf = (world: World) => world.character!.state.ward;

/** Steps until the ward is up, or the budget runs out. */
function untilRaised(world: World, seconds = 3): void {
  for (let t = 0; !wardOf(world) && t < seconds; t += DT) world.update(DT);
  expect(wardOf(world), 'the ward never went up').not.toBeNull();
}

describe('her ward, through the world', () => {
  it('is raised on its own clock, in her own voice, and none the worse for it', () => {
    const world = wardFight({ first: 0.4, every: 5, dur: 3, faces: 4, cry: 'skillWard' });
    const raised: number[] = [];
    let cried = false;
    world.events.on('ward', (e) => {
      if (e.kind === 'raise') raised.push(e.faces);
    });
    // The line lasts her one frame in a headless step; the event is what the HUD reads it from.
    world.events.on('character', (e) => {
      if (e.moment === 'skillWard') cried = true;
    });
    const integrity0 = world.character!.state.integrity;
    for (let t = 0; t < 0.3; t += DT) world.update(DT);
    expect(wardOf(world)).toBeNull();
    for (let t = 0; t < 0.25; t += DT) world.update(DT);
    expect(wardOf(world)).not.toBeNull();
    expect(wardOf(world)!.faces).toBe(4);
    expect(raised).toEqual([4]);
    expect(cried).toBe(true);
    expect(world.character!.state.integrity).toBe(integrity0);
  });

  it('takes a blow for her: a face gone where it landed, and nothing of hers worn', () => {
    const world = wardFight({ first: 0.2, every: 5, dur: 9, faces: 4, cry: 'skillWard' });
    untilRaised(world);
    const boss = world.character!;
    // The weave must stand whole before its faces are spent: wait the forming out.
    for (let t = 0; t < WARD_FORMING + 0.1; t += DT) world.update(DT);
    const integrity0 = boss.state.integrity;
    const absorbed: number[] = [];
    world.events.on('ward', (e) => {
      if (e.kind === 'absorb') absorbed.push(e.faces);
    });
    const disc = world.characterDiscs()[0];
    world.strikeCharacterDisc(disc, 100, 0, -1, disc.x, disc.y);
    expect(absorbed).toEqual([3]);
    expect(boss.state.ward!.faces).toBe(3);
    expect(boss.state.ward!.gone).toHaveLength(1);
    // Not hers to feel: no wear, no falter of the gauge.
    expect(boss.wear[disc.id]).toBe(0);
    expect(boss.state.integrity).toBe(integrity0);
  });

  it('is whole while it forms: blows it takes in the weave cost no face and tear no hole', () => {
    const world = wardFight({ first: 0.2, every: 5, dur: 9, faces: 4, cry: 'skillWard' });
    untilRaised(world);
    const boss = world.character!;
    const disc = world.characterDiscs()[0];
    // Four blows inside the forming window: the ward takes them all and loses nothing.
    for (let k = 0; k < 4; k++) world.strikeCharacterDisc(disc, 100, 0, -1, disc.x, disc.y);
    expect(boss.state.ward!.faces).toBe(4);
    expect(boss.state.ward!.gone).toHaveLength(0);
    expect(boss.wear[disc.id]).toBe(0);
    // The first blow after the weave stands is the one that costs a face.
    for (let t = 0; t < WARD_FORMING + 0.1; t += DT) world.update(DT);
    world.strikeCharacterDisc(disc, 100, 0, -1, disc.x, disc.y);
    expect(boss.state.ward!.faces).toBe(3);
    expect(boss.state.ward!.gone).toHaveLength(1);
  });

  it('shatters spent: the last face gone opens her to the next blow, and the clock starts over', () => {
    const world = wardFight({ first: 0.2, every: 30, dur: 30, faces: 2, cry: 'skillWard' });
    untilRaised(world);
    const boss = world.character!;
    // Past the forming window first: faces are only spent once the weave stands whole.
    for (let t = 0; t < WARD_FORMING + 0.1; t += DT) world.update(DT);
    const disc = world.characterDiscs()[0];
    const strikes: string[] = [];
    world.events.on('ward', (e) => strikes.push(e.kind));
    // One blow: a face, and the ward holds.
    world.strikeCharacterDisc(disc, 100, 0, -1, disc.x, disc.y);
    expect(boss.state.ward!.faces).toBe(1);
    expect(boss.wear[disc.id]).toBe(0);
    // The second spends it: the ward is gone, and the third blow is hers to feel.
    world.strikeCharacterDisc(disc, 100, 0, -1, disc.x, disc.y);
    expect(boss.state.ward).toBeNull();
    expect(strikes).toEqual(['absorb', 'absorb', 'break']);
    world.strikeCharacterDisc(disc, 100, 0, -1, disc.x, disc.y);
    expect(boss.wear[disc.id]).toBeGreaterThan(0);
    expect(strikes).toEqual(['absorb', 'absorb', 'break']);
    // `every` runs from the falling, not from the raising: no ward again for a long while.
    for (let t = 0; t < 1; t += DT) world.update(DT);
    expect(wardOf(world)).toBeNull();
  });

  it('folds away when its seconds run out, unspent', () => {
    const world = wardFight({ first: 0.2, every: 30, dur: 1, faces: 4, cry: 'skillWard' });
    const kinds: string[] = [];
    world.events.on('ward', (e) => kinds.push(e.kind));
    untilRaised(world);
    for (let t = 0; t < 1.2; t += DT) world.update(DT);
    expect(wardOf(world)).toBeNull();
    expect(kinds).toEqual(['raise', 'fade']);
  });

  it('stands between her and the slow hurts too: a burn tick is a face gone, not wear', () => {
    const world = wardFight({ first: 0.2, every: 5, dur: 9, faces: 4, cry: 'skillWard' });
    untilRaised(world);
    const boss = world.character!;
    applyCharacterBurn(boss, 'skirt', 3, 10, 5);
    // Wait the forming out, then let two ticks land (the first is due at once — `poisonTick`
    // starts spent — and the next one period later).
    for (let t = 0; t < WARD_FORMING + DOT_PERIOD * 1.5; t += DT) world.update(DT);
    expect(boss.state.ward!.faces).toBe(2);
    expect(boss.state.ward!.gone).toHaveLength(2);
    expect(boss.wear.skirt).toBe(0);
  });

  it('asks nothing of a boss who has none, and opens her when the faces are out', () => {
    const world = wardFight({ first: 0.2, every: 5, dur: 9, faces: 0, cry: 'skillWard' });
    untilRaised(world);
    const boss = world.character!;
    const disc = world.characterDiscs()[0];
    // A ward of no faces takes nothing: the helper says so, and the blow lands.
    expect(bossWardAbsorb(boss)).toBe(false);
    world.strikeCharacterDisc(disc, 100, 0, -1, disc.x, disc.y);
    expect(boss.wear[disc.id]).toBeGreaterThan(0);
  });
});
