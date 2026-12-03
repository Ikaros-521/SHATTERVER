import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { BOSS_LOOP } from '../src/game/characterBoss';
import {
  AUTO_HOLD,
  COMPANION_COST,
  COMPANIONS,
  COMPANION_MAP,
  MOMENTUM_WINDOW,
  START_CHARGE,
  castHits,
  clearedCompanion,
  companionSeats,
  companionsAvailable,
  isCompanionId,
  mayBuyCompanion,
  partyPicks,
  partySeats,
  type CompanionPick,
} from '../src/game/companions';
import { normalizeTrainingConfig, trainingSessionOptions } from '../src/game/training';
import { parseEconomyState } from '../src/core/storage';
import { BEAM_TICK, companionMayCast } from '../src/game/companionSkills';
import { basePower } from '../src/game/combat';
import { allocId } from '../src/game/entities';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { Session } from '../src/game/session';
import { World } from '../src/game/world';

/**
 * Companions, as rules: the roster read off the boss loop, the party's one clock, what a cast
 * may land and what it may never touch. Every world here is a plain level with bricks too tough
 * to break under a stray ball, so that what changes the field is the cast and nothing else.
 */

const DT = 1 / 60;
const FOX = { id: 'fox', auto: false } as CompanionPick;

function makeWorld(
  party: readonly CompanionPick[],
  options: { level?: number; character?: boolean; seed?: number; durable?: boolean } = {},
): World {
  const seed = options.seed ?? 7;
  const level = options.level ?? 1;
  const run = createRun('endless', seed);
  const rng = new RNG(seed * 31 + level);
  const world = new World(run, buildLevel(level, rng), rng.fork(), {
    party,
    character: options.character ?? false,
  });
  if (options.durable ?? true) {
    for (const brick of world.bricks) {
      brick.hp = 1e9;
      brick.maxHp = 1e9;
    }
  }
  return world;
}

function startPlaying(world: World): void {
  let t = 0;
  while (world.state !== 'playing' && t < 3) {
    world.update(DT);
    t += DT;
  }
  expect(world.state).toBe('playing');
}

function step(world: World, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) world.update(DT);
}

/** Fills every carried companion's clock, as some seconds of play would. */
const wind = (world: World): void => {
  for (const pick of world.party) world.run.companionT[pick.id] = COMPANION_COST;
};

/** Puts the paddle under the lowest brick still standing, and gives it time to get there. */
const parkUnderLowest = (world: World): void => {
  let lowest = world.bricks[0];
  for (const brick of world.bricks) if (!brick.dead && brick.y > (lowest?.y ?? -Infinity)) lowest = brick;
  if (!lowest) return;
  world.input.x = lowest.x;
  step(world, 0.6);
};

/** A shot dropping straight towards the paddle, from `above` it. */
function dropShot(world: World, above: number): void {
  world.bullets.push({
    id: allocId(),
    x: world.paddle.x,
    y: world.paddle.y - above,
    vx: 0,
    vy: 300,
    r: 7,
    dead: false,
  });
}

describe('companions: the roster', () => {
  it('is the boss loop, one companion to a boss, each with a skill and a price', () => {
    expect(COMPANIONS.map((one) => one.id)).toEqual(BOSS_LOOP.map((one) => one.def.id));
    expect(COMPANIONS.length).toBeGreaterThan(0);
    for (const companion of COMPANIONS) {
      expect(companion.skill.hits, companion.id).toBeGreaterThan(0);
      expect(companion.skill.power, companion.id).toBeGreaterThan(0);
      expect(companion.home).toBeGreaterThan(0);
      expect(companion.price).toBeGreaterThan(0);
      expect(COMPANION_MAP[companion.id]).toBe(companion);
    }
    // Narrower / fewer-hit casts hit harder per strike than the widest field-wide AoE.
    expect(COMPANION_MAP.knight!.skill.power).toBeGreaterThan(COMPANION_MAP.flore!.skill.power);
    expect(COMPANION_MAP.fox!.skill.power).toBeGreaterThan(COMPANION_MAP.flore!.skill.power);
    expect(COMPANION_MAP.ikaros!.skill.power).toBeGreaterThan(COMPANION_MAP.flore!.skill.power);
    expect(isCompanionId('nobody')).toBe(false);
    expect(isCompanionId(COMPANIONS[0]!.id)).toBe(true);
  });

  it('prices them up the loop, so the deepest is the dearest', () => {
    const prices = COMPANIONS.map((one) => one.price);
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
  });

  it('gives a boosted cast a quarter more hits, rounded to a whole one', () => {
    expect(castHits({ kind: 'seek', hits: 6, power: 1 }, false)).toBe(6);
    expect(castHits({ kind: 'seek', hits: 6, power: 1 }, true)).toBe(8);
    expect(castHits({ kind: 'beam', hits: 5, power: 1 }, true)).toBe(6);
    expect(castHits({ kind: 'burst', hits: 9, power: 1 }, true)).toBe(11);
  });
});

describe('companions: seats and clears', () => {
  it('opens one seat to anyone, the second with the third companion, the third with a campaign clear', () => {
    expect(companionSeats(1, 0)).toBe(1);
    expect(companionSeats(2, 0)).toBe(1);
    expect(companionSeats(3, 0)).toBe(2);
    expect(companionSeats(5, 0)).toBe(2);
    expect(companionSeats(1, 1)).toBe(3);
  });

  it('counts a boss cleared once the record stands past her level — not merely reached it', () => {
    expect(clearedCompanion(10, 10, 0)).toBe(false);
    expect(clearedCompanion(10, 11, 0)).toBe(true);
    expect(clearedCompanion(30, 30, 0)).toBe(false);
    expect(clearedCompanion(30, 30, 1)).toBe(true);
  });
});

describe('each companion her own clock', () => {
  it('holds nothing without a party', () => {
    const world = makeWorld([]);
    startPlaying(world);
    step(world, COMPANION_COST);
    expect(world.companionReadyAt(0)).toBe(false);
    expect(world.castCompanion()).toBe(false);
  });

  it('fills only while the level plays, and holds still once full', () => {
    const world = makeWorld([FOX]);
    // The launch countdown is not play: the clock holds her opening share and does not fill.
    world.update(DT);
    expect(world.companionChargeAt(0)).toBe(START_CHARGE[0]);
    startPlaying(world);
    // A first companion opens seven tenths charged: under a third of a clock to her first cast.
    // The first playing frame has already charged her a breath past her opening share.
    expect(world.companionChargeAt(0)).toBeCloseTo(START_CHARGE[0]!, 2);
    step(world, COMPANION_COST);
    expect(world.companionReadyAt(0)).toBe(true);
    expect(world.run.companionT.fox).toBe(COMPANION_COST);
    step(world, 20);
    expect(world.run.companionT.fox).toBe(COMPANION_COST);
    // Nobody was set to throw on her own, so nothing was thrown.
    expect(world.companionCasts).toBe(0);
  });

  it('opens a party in a rhythm: each place a beat behind the one before her', () => {
    const world = makeWorld([FOX, { id: 'knight', auto: false }, { id: 'flore', auto: false }]);
    startPlaying(world);
    const first = COMPANION_COST * (1 - START_CHARGE[0]!);
    const second = COMPANION_COST * (1 - START_CHARGE[1]!);
    const third = COMPANION_COST * (1 - START_CHARGE[2]!);
    step(world, first - DT);
    expect(world.companionReadyAt(0)).toBe(false);
    step(world, DT);
    expect(world.companionReadyAt(0)).toBe(true);
    expect(world.companionReadyAt(1)).toBe(false);
    expect(world.companionReadyAt(2)).toBe(false);
    step(world, second - first - DT);
    expect(world.companionReadyAt(1)).toBe(false);
    step(world, DT);
    expect(world.companionReadyAt(1)).toBe(true);
    step(world, third - second - DT);
    expect(world.companionReadyAt(2)).toBe(false);
    step(world, DT);
    expect(world.companionReadyAt(2)).toBe(true);
    expect(world.companionCasts).toBe(0);
  });

  it('is spent by a cast, on her clock alone', () => {
    const world = makeWorld([FOX, { id: 'vesper', auto: false }]);
    startPlaying(world);
    parkUnderLowest(world);
    expect(world.castCompanion()).toBe(false);
    wind(world);
    const told: string[] = [];
    world.events.on('companion', (event) => told.push(event.id));
    // With both holding, left out it is the first of them.
    expect(world.castCompanion()).toBe(true);
    expect(told).toEqual(['fox']);
    expect(world.companionChargeAt(0)).toBe(0);
    // Her neighbour's clock is untouched by the cast.
    expect(world.companionChargeAt(1)).toBe(1);
    // A spent clock refuses, by hand as much as on its own.
    expect(world.castCompanion(0)).toBe(false);
    expect(world.castCompanion(1)).toBe(true);
    expect(told).toEqual(['fox', 'vesper']);
    expect(world.castCompanion()).toBe(false);
  });

  it('will not cast out of play, or with nothing to hit', () => {
    const world = makeWorld([FOX]);
    wind(world);
    expect(world.state).toBe('intro');
    expect(world.castCompanion()).toBe(false);
    startPlaying(world);
    for (const brick of world.bricks) brick.dead = true;
    expect(companionMayCast(world)).toBe(false);
    expect(world.castCompanion()).toBe(false);
    expect(world.companionCasts).toBe(0);
  });

  it('rides the run: a level opens where the last one left each clock', () => {
    const session = new Session('campaign', 3, {
      companions: [FOX, { id: 'vesper', auto: false }],
      bot: true,
    });
    startPlaying(session.world);
    step(session.world, 4);
    const carriedFox = session.run.companionT.fox!;
    expect(carriedFox).toBeGreaterThan(COMPANION_COST * (START_CHARGE[0] ?? 0));
    // The next level's world reads the same clocks, part-way rather than empty.
    const next = new World(session.run, buildLevel(2, new RNG(99)), new RNG(5), {
      party: session.world.party,
    });
    expect(next.companionChargeAt(0)).toBeCloseTo(carriedFox / COMPANION_COST, 6);
    // A face the run has never carried starts at her place's share, not empty.
    const later = new World(session.run, buildLevel(3, new RNG(98)), new RNG(7), {
      party: [{ id: 'flore', auto: false }],
    });
    expect(later.companionChargeAt(0)).toBe(START_CHARGE[0]);
  });

  it('carries each companion once, and drops names it does not know', () => {
    const session = new Session('campaign', 3, {
      companions: [FOX, FOX, { id: 'nobody', auto: true }, { id: 'knight', auto: true }],
    });
    expect(session.world.party).toEqual([FOX, { id: 'knight', auto: true }]);
  });

  it('a companion set to throw on her own goes at once inside a momentum window, and after a short wait without one', () => {
    const waiting = makeWorld([{ id: 'fox', auto: true }]);
    startPlaying(waiting);
    wind(waiting);
    step(waiting, AUTO_HOLD - 0.2);
    expect(waiting.companionCasts).toBe(0);
    step(waiting, 0.5);
    expect(waiting.companionCasts).toBe(1);

    const eager = makeWorld([{ id: 'fox', auto: true }]);
    startPlaying(eager);
    wind(eager);
    const ball = eager.balls.find((one) => one.alive)!;
    ball.x = eager.paddle.x;
    eager.paddleBounce(ball);
    expect(eager.companionMomentum).toBe(MOMENTUM_WINDOW);
    eager.update(DT);
    expect(eager.companionCasts).toBe(1);
    expect(eager.companionMomentum).toBeLessThan(MOMENTUM_WINDOW);
  });

  it('two of them filling together both go, and one who waits for the player never goes without him', () => {
    const both = makeWorld([
      { id: 'fox', auto: true },
      { id: 'vesper', auto: true },
    ]);
    startPlaying(both);
    wind(both);
    step(both, AUTO_HOLD + 0.5);
    // Their beats are their own: both had waited out the hold, so both went.
    expect(both.companionCasts).toBe(2);
    expect(both.companionChargeAt(0)).toBeLessThan(1);
    expect(both.companionChargeAt(1)).toBeLessThan(1);

    const quiet = makeWorld([FOX, { id: 'vesper', auto: false }]);
    startPlaying(quiet);
    wind(quiet);
    step(quiet, AUTO_HOLD + 0.5);
    // She waits for the player: her held cast sits until he asks.
    expect(quiet.companionCasts).toBe(0);
    expect(quiet.companionReadyAt(0)).toBe(true);
    expect(quiet.companionReadyAt(1)).toBe(true);
  });

  it('a cast inside the momentum window lands harder, and says so', () => {
    const world = makeWorld([FOX]);
    startPlaying(world);
    parkUnderLowest(world);
    wind(world);
    const boosts: boolean[] = [];
    world.events.on('companion', (event) => boosts.push(event.boosted));
    const ball = world.balls.find((one) => one.alive)!;
    ball.x = world.paddle.x;
    world.paddleBounce(ball);
    expect(world.castCompanion()).toBe(true);
    expect(boosts).toEqual([true]);
    step(world, 2.5);
    expect(world.companionHits).toBeGreaterThan(0);
    expect(world.companionHits).toBeLessThanOrEqual(castHits(COMPANION_MAP.fox!.skill, true));
  });
});

describe('the casts', () => {
  it('each lands no more than its cap, on bricks too tough to break', () => {
    for (const [id, settle] of [
      ['fox', 2.5],
      ['vesper', 2],
      ['hiyou', 3],
    ] as const) {
      const world = makeWorld([{ id, auto: false }]);
      startPlaying(world);
      parkUnderLowest(world);
      wind(world);
      expect(world.castCompanion(), id).toBe(true);
      step(world, settle);
      expect(world.companionHits, id).toBeGreaterThan(0);
      expect(world.companionHits, `${id} within cap`).toBeLessThanOrEqual(COMPANION_MAP[id]!.skill.hits);
      expect(world.companionShots.length, `${id} nothing left in the air`).toBe(0);
    }
  });

  it("灼华's hanging lanterns pause in an arc overhead before dashing one by one", () => {
    const world = makeWorld([{ id: 'fox', auto: false }]);
    startPlaying(world);
    parkUnderLowest(world);
    wind(world);
    expect(world.castCompanion()).toBe(true);
    expect(world.companionShots.length).toBe(COMPANION_MAP.fox!.skill.hits);
    step(world, 0.15);
    expect(world.companionHits).toBe(0);
    expect(world.companionShots.length).toBe(COMPANION_MAP.fox!.skill.hits);
    step(world, 2.5);
    expect(world.companionShots.length).toBe(0);
    expect(world.companionHits).toBe(COMPANION_MAP.fox!.skill.hits);
  });

  it("ノワ's column follows the paddle, takes the shots it crosses, and strikes no more than its cap", () => {
    const world = makeWorld([{ id: 'knight', auto: false }]);
    startPlaying(world);
    parkUnderLowest(world);
    wind(world);
    expect(world.castCompanion()).toBe(true);
    expect(world.companionBeam).not.toBeNull();
    dropShot(world, 240);
    const shot = world.bullets.find((one) => !one.dead)!;
    world.update(DT);
    expect(shot.dead).toBe(true);
    const whole = world.companionBeam!.whole;
    expect(whole).toBe(COMPANION_MAP.knight!.skill.hits * BEAM_TICK);
    step(world, whole + 1);
    expect(world.companionBeam).toBeNull();
    expect(world.companionHits).toBeGreaterThan(0);
    expect(world.companionHits).toBeLessThanOrEqual(COMPANION_MAP.knight!.skill.hits);
  });

  it("蘇棠's garden is told of first, opens a beat apart, and stays within its cap", () => {
    const world = makeWorld([{ id: 'flore', auto: false }]);
    startPlaying(world);
    wind(world);
    expect(world.castCompanion()).toBe(true);
    const told = world.charges().length;
    expect(told).toBeGreaterThan(0);
    expect(told).toBeLessThanOrEqual(Math.ceil(COMPANION_MAP.flore!.skill.hits / 2));
    expect(world.companionHits).toBe(0);
    step(world, 2);
    expect(world.companionHits).toBeGreaterThan(0);
    expect(world.companionHits).toBeLessThanOrEqual(COMPANION_MAP.flore!.skill.hits);
  });

  it("妮姆芙's Paradise Song pours a green cone, clears shots inside it, and strikes on the beat within its cap", () => {
    const world = makeWorld([{ id: 'nymph', auto: false }]);
    startPlaying(world);
    parkUnderLowest(world);
    wind(world);
    expect(world.castCompanion()).toBe(true);
    expect(world.companionSongs.length).toBe(1);
    expect(world.companionHits).toBe(0);
    dropShot(world, 180);
    const shot = world.bullets.find((one) => !one.dead)!;
    step(world, 0.5);
    expect(shot.dead).toBe(true);
    step(world, 3.0);
    expect(world.companionSongs.length).toBe(0);
    expect(world.companionHits).toBe(COMPANION_MAP.nymph!.skill.hits);
  });

  it("阿斯特蕾亚's Super-Vibrating Photon Sword thrusts through bricks and the boss, clears shots in its blade, and strikes within its cap", () => {
    const world = makeWorld([{ id: 'astraea', auto: false }]);
    startPlaying(world);
    parkUnderLowest(world);
    wind(world);
    const inLane = world.bricks.filter(
      (brick) => !brick.dead && Math.abs(brick.x - world.paddle.x) <= 55,
    );
    const highest = inLane.reduce((top, brick) => (brick.y < top.y ? brick : top), inLane[0]!);
    const highestHpBefore = highest.hp;
    expect(world.castCompanion()).toBe(true);
    expect(world.companionPlunges.length).toBe(1);
    expect(world.companionHits).toBe(0);
    // Shot high near the top wall is also cleared as the blade pierces all the way up.
    dropShot(world, 340);
    const shot = world.bullets.find((one) => !one.dead)!;
    step(world, 0.4);
    expect(shot.dead).toBe(true);
    step(world, 3.0);
    expect(world.companionPlunges.length).toBe(0);
    expect(world.companionHits).toBe(COMPANION_MAP.astraea!.skill.hits);
    if (inLane.length > 1) expect(highest.hp).toBeLessThan(highestHpBefore);
  });

  it('against herself, half of what she throws is turned away', () => {
    const world = makeWorld([FOX], { level: 10, character: true, durable: false });
    startPlaying(world);
    world.balls.length = 0;
    wind(world);
    expect(world.companionFactor('fox')).toBe(0.5);
    expect(world.companionFactor('vesper')).toBe(1);
    expect(world.castCompanion()).toBe(true);
    const thrown = world.companionShots.length;
    expect(thrown).toBeGreaterThan(1);
    step(world, 2.5);
    // Every other ember is turned away: of six that reach her, three count.
    expect(world.companionHits).toBe(Math.ceil(thrown / 2));
  });

  it('counts each hit on her as one blow, whoever it comes from', () => {
    const world = makeWorld([FOX], { level: 10, character: true, durable: false });
    startPlaying(world);
    world.balls.length = 0;
    wind(world);
    const wear = totalWear(world);
    expect(world.castCompanion()).toBe(true);
    step(world, 2.5);
    expect(totalWear(world) - wear).toBe(world.companionHits);
  });

  it('scales brick damage with skill power, attack power upgrades, and critical hits', () => {
    const world = makeWorld([FOX]);
    startPlaying(world);
    parkUnderLowest(world);
    world.balls.length = 0;
    // Exact baseline formula without random crit variance: hits * basePower * skill.power.
    world.live.critChance = 0;
    wind(world);
    const before = world.bricks.map((brick) => brick.hp);
    const power = basePower(world);
    expect(world.castCompanion()).toBe(true);
    step(world, 2.5);
    const lost = world.bricks.reduce((sum, brick, at) => sum + (before[at]! - brick.hp), 0);
    expect(world.companionHits).toBeGreaterThan(0);
    expect(lost).toBeCloseTo(world.companionHits * power * COMPANION_MAP.fox!.skill.power, 6);

    // Attack-power multiplier and guaranteed crit both amplify companion brick damage.
    const buffed = makeWorld([FOX]);
    startPlaying(buffed);
    parkUnderLowest(buffed);
    buffed.balls.length = 0;
    buffed.live.damageMult = 2.5;
    buffed.live.critChance = 1;
    buffed.live.critMult = 2.2;
    wind(buffed);
    const crits: boolean[] = [];
    buffed.events.on('hit', (ev) => crits.push(ev.crit));
    const beforeBuffed = buffed.bricks.map((brick) => brick.hp);
    const buffedBase = basePower(buffed);
    expect(buffed.castCompanion()).toBe(true);
    step(buffed, 2.5);
    const lostBuffed = buffed.bricks.reduce((sum, brick, at) => sum + (beforeBuffed[at]! - brick.hp), 0);
    expect(crits.length).toBe(buffed.companionHits);
    expect(crits.every(Boolean)).toBe(true);
    expect(lostBuffed).toBeCloseTo(
      buffed.companionHits * buffedBase * COMPANION_MAP.fox!.skill.power * buffed.live.critMult,
      6,
    );
  });

  it('every companion skill clears enemy shots it meets without spending hits or touching stolen balls', () => {
    for (const id of ['fox', 'vesper', 'hiyou', 'knight', 'flore', 'ikaros', 'nymph', 'astraea'] as const) {
      const world = makeWorld([{ id, auto: false }]);
      startPlaying(world);
      parkUnderLowest(world);
      wind(world);
      if (id === 'flore') {
        // Place a falling enemy shot right over the densest bloom spot once marks are laid.
        expect(world.castCompanion(), id).toBe(true);
        const mark = world.charges()[0]!;
        world.bullets.push({
          id: allocId(),
          x: mark.x,
          y: mark.y - 10,
          vx: 0,
          vy: 1,
          r: 7,
          dead: false,
        });
        const enemy = world.bullets[world.bullets.length - 1]!;
        world.bullets.push({
          id: allocId(),
          x: mark.x,
          y: mark.y - 10,
          vx: 0,
          vy: 1,
          r: 7,
          dead: false,
          stolen: true,
        });
        const stolen = world.bullets[world.bullets.length - 1]!;
        step(world, 2);
        expect(enemy.dead, `${id} clears enemy shot`).toBe(true);
        expect(stolen.dead, `${id} leaves stolen ball alone`).toBe(false);
        continue;
      }
      // Put one enemy falling shot and one stolen ball directly in the cast's path above the paddle.
      dropShot(world, 80);
      const enemy = world.bullets[world.bullets.length - 1]!;
      enemy.vy = 1;
      world.bullets.push({
        id: allocId(),
        x: world.paddle.x,
        y: world.paddle.y - 80,
        vx: 0,
        vy: 1,
        r: 7,
        dead: false,
        stolen: true,
      });
      const stolen = world.bullets[world.bullets.length - 1]!;
      expect(world.castCompanion(), id).toBe(true);
      step(world, 1.2);
      expect(enemy.dead, `${id} clears enemy shot`).toBe(true);
      expect(stolen.dead, `${id} leaves stolen ball alone`).toBe(false);
    }
  });

  it('is the same cast every time: the same field, the same clock, the same result', () => {
    const play = (): { hp: number[]; score: number; hits: number } => {
      const world = makeWorld([{ id: 'vesper', auto: false }], { seed: 11 });
      startPlaying(world);
      step(world, 0.5);
      wind(world);
      expect(world.castCompanion()).toBe(true);
      step(world, 3);
      return { hp: world.bricks.map((brick) => brick.hp), score: world.run.score, hits: world.companionHits };
    };
    expect(play()).toEqual(play());
  });
});

/** Every blow every part of hers has taken, counted together. */
function totalWear(world: World): number {
  const wear = world.character?.wear;
  if (!wear) return 0;
  return Object.values(wear).reduce((sum, blows) => sum + blows, 0);
}

describe('companions: the shelf and the party', () => {
  it('makes a companion available once bought, or once her own level is cleared in any campaign', () => {
    const ids = (bought: string[], best: number, clears = 0): string[] =>
      companionsAvailable(bought, best, clears).map((one) => one.id);
    expect(ids([], 0)).toEqual([]);
    expect(ids([], 10)).toEqual([]);
    expect(ids([], 11)).toEqual(['fox']);
    expect(ids(['knight'], 11)).toEqual(['fox', 'knight']);
    expect(ids([], 30, 1)).toEqual(COMPANIONS.map((one) => one.id));
  });

  it('sells only what is still to be had, and only for the stardust to cover it', () => {
    const price = COMPANION_MAP.fox!.price;
    expect(mayBuyCompanion(price, [], 'fox')).toBe(true);
    expect(mayBuyCompanion(price - 1, [], 'fox')).toBe(false);
    expect(mayBuyCompanion(1e9, ['fox'], 'fox')).toBe(false);
    expect(mayBuyCompanion(1e9, [], 'nobody')).toBe(false);
  });

  it('opens the seats with the companions met and a campaign clear', () => {
    expect(partySeats([], 0)).toBe(1);
    expect(partySeats(['knight', 'vesper'], 0)).toBe(1);
    expect(partySeats(['knight', 'vesper', 'flore'], 0)).toBe(2);
    expect(partySeats(['knight'], 0, 1)).toBe(3);
  });

  it('carries the party in the order saved, each on her own unless set to wait, and drops names it does not know', () => {
    expect(partyPicks(['fox', 'nobody', 'knight'], ['knight'])).toEqual([
      { id: 'fox', auto: true },
      { id: 'knight', auto: false },
    ]);
  });

  it("keeps the save's companion fields through a load: strings once each, the waiters among the carried only", () => {
    const loaded = parseEconomyState({
      stardust: 50,
      companions: ['knight', 'knight', 7, 'flore'],
      party: ['knight', 'x'.repeat(40), 'flore', 'flore'],
      partyManual: ['flore', 'fox'],
    })!;
    expect(loaded.companions).toEqual(['knight', 'flore']);
    expect(loaded.party).toEqual(['knight', 'flore']);
    expect(loaded.partyManual).toEqual(['flore']);
    const bare = parseEconomyState({ stardust: 50 })!;
    expect([bare.companions, bare.party, bare.partyManual]).toEqual([[], [], []]);
  });

  it('lets the training ground carry anyone, three at the most, each throwing on her own by default', () => {
    const config = normalizeTrainingConfig({
      companions: [
        { id: 'fox', auto: false },
        { id: 'nobody', auto: true },
        { id: 'fox', auto: true },
        { id: 'knight', auto: true },
        { id: 'flore', auto: true },
        { id: 'vesper', auto: true },
      ],
    });
    expect(config.companions).toEqual([
      { id: 'fox', auto: false },
      { id: 'knight', auto: true },
      { id: 'flore', auto: true },
    ]);
    expect(trainingSessionOptions(config).companions).toBe(config.companions);
    expect(normalizeTrainingConfig(null).companions).toEqual([]);
  });

  it("伊卡洛斯's Apollo: one giant violet arrow to where her shots crowd, and the sky about the landing is emptied", () => {
    const world = makeWorld([{ id: 'ikaros', auto: false }]);
    startPlaying(world);
    // The paddle's own balls shred shots they cross (`world.ts`) — voided, so what clears the
    // injected shots below is the Apollo burst and nothing else.
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    // Her shots crowd about (280, 260) — by the brick field, so the burst both clears and
    // strikes. Two more fall far away that the burst must spare. Tracked by id, so the level's
    // own shooting bricks cannot muddy the count.
    const crowded: number[] = [];
    const far: number[] = [];
    for (const [x, y] of [
      [280, 260],
      [300, 280],
      [260, 240],
      [600, 200],
      [650, 150],
    ]) {
      const shot = { id: allocId(), x, y, vx: 0, vy: 120, r: 7, dead: false };
      (x === 600 || x === 650 ? far : crowded).push(shot.id);
      world.bullets.push(shot);
    }
    const waves: number[] = [];
    world.events.on('explode', (e) => {
      if (e.kind === 'arrow') waves.push(e.radius);
    });
    const before = world.bullets.filter((shot) => !shot.dead).length;
    expect(world.castCompanion()).toBe(true);
    // One giant violet arrow on the field, flying up from the paddle.
    const arrow = world.companionShots.find((shot) => shot.visual === 'arrow');
    expect(arrow).toBeDefined();
    expect(arrow!.tint).toBe(0xb06bff);
    expect(arrow!.place).toBeDefined();
    // It flies to its landing and bursts: the wave half the field wide, the three crowded shots
    // swept away, the two far ones still flying, and the mark and its neighbour struck besides.
    step(world, 2.5);
    expect(waves).toEqual([180]);
    const left = world.bullets.filter((shot) => !shot.dead && (crowded.includes(shot.id) || far.includes(shot.id)));
    expect(left.map((shot) => shot.id).sort()).toEqual([...far].sort());
    expect(world.companionHits).toBeGreaterThanOrEqual(2);
    expect(before).toBe(5);
  });
});
