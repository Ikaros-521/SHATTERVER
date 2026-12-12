import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { BOSS_LOOP } from '../src/game/characterBoss';
import {
  AUTO_HOLD,
  COMPANION_COST,
  COMPANIONS,
  COMPANION_MAP,
  MOMENTUM_BONUS,
  MOMENTUM_BONUS_MANUAL,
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
import { BEAM_TICK, REWIND_SPAN, companionMayCast } from '../src/game/companionSkills';
import { INFERNO_BURST } from '../src/game/bossShots';
import { PADDLE_H } from '../src/game/config';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { basePower } from '../src/game/combat';
import { computeStats } from '../src/game/upgrades/stats';
import { allocId, makeBall } from '../src/game/entities';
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

  it('gives a boosted cast more hits by its bonus, rounded to a whole one', () => {
    expect(castHits({ kind: 'seek', hits: 6, power: 1 }, 0)).toBe(6);
    expect(castHits({ kind: 'seek', hits: 6, power: 1 }, MOMENTUM_BONUS)).toBe(8);
    expect(castHits({ kind: 'beam', hits: 5, power: 1 }, MOMENTUM_BONUS)).toBe(6);
    expect(castHits({ kind: 'burst', hits: 9, power: 1 }, MOMENTUM_BONUS)).toBe(11);
    // A hand-thrown cast inside the window lands harder than an autopilot one.
    expect(castHits({ kind: 'seek', hits: 6, power: 1 }, MOMENTUM_BONUS_MANUAL)).toBe(9);
    expect(castHits({ kind: 'burst', hits: 9, power: 1 }, MOMENTUM_BONUS_MANUAL)).toBe(14);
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
    expect(world.companionHits).toBeLessThanOrEqual(castHits(COMPANION_MAP.fox!.skill, MOMENTUM_BONUS));
  });

  it('a hand-thrown cast inside the window lands harder still than an autopilot one', () => {
    const world = makeWorld([FOX]);
    startPlaying(world);
    parkUnderLowest(world);
    wind(world);
    // The same perfect catch opens the same window; only who throws decides the size of it.
    const ball = world.balls.find((one) => one.alive)!;
    ball.x = world.paddle.x;
    world.paddleBounce(ball);
    expect(world.castCompanion(0, true)).toBe(true);
    step(world, 3);
    // Every light of the cast has landed by now, and a hand-thrown cast holds the manual cap.
    expect(world.companionHits).toBe(castHits(COMPANION_MAP.fox!.skill, MOMENTUM_BONUS_MANUAL));
  });
});

describe('the casts', () => {
  it('each lands no more than its cap, on bricks too tough to break', () => {
    for (const [id, settle] of [
      ['fox', 2.5],
      ['vesper', 2],
      ['hiyou', 3],
      ['chaos', 3.5],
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
    for (const id of [
      'fox',
      'vesper',
      'hiyou',
      'knight',
      'flore',
      'ikaros',
      'nymph',
      'astraea',
      'chaos',
    ] as const) {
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
      // Apollo's arrow and the great fireball no longer fly up the paddle's column: their clearing
      // is the burst at the landing, so the shot one must take is the one put where it lands.
      const landing = world.companionShots.find(
        (shot) => shot.visual === 'arrow' || shot.visual === 'inferno',
      )?.place;
      if (landing) {
        enemy.x = landing.x;
        enemy.y = landing.y;
        stolen.x = landing.x + 4;
        stolen.y = landing.y;
      }
      // The fireball gathers for a beat before it flies: it needs a second longer to land.
      step(world, id === 'chaos' ? 3 : 2);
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

/** The companion school, folded to its full spread: cd −36%, damage +75%, area +54%. */
const SYNC_FULL = { sync: 3, syncsurge: 3, syncfield: 3 };

/** A durable level-1 world whose build carries `levels` of the school, `party` carried. */
function syncWorld(
  levels: Record<string, number>,
  party: readonly CompanionPick[] = [FOX],
  options: { level?: number; character?: boolean } = {},
): World {
  const level = options.level ?? 1;
  const run = createRun('endless', 7);
  run.stats = computeStats(levels, 0);
  const rng = new RNG(7 * 31 + level);
  const world = new World(run, buildLevel(level, rng), rng.fork(), {
    party,
    character: options.character ?? false,
  });
  for (const brick of world.bricks) {
    brick.hp = 1e9;
    brick.maxHp = 1e9;
  }
  return world;
}

describe('the companion school (sync upgrades)', () => {
  it('folds into the build as three plain multipliers', () => {
    const stats = computeStats(SYNC_FULL, 0);
    expect(stats.companionCdMult).toBeCloseTo(0.64, 6);
    expect(stats.companionPowerMult).toBeCloseTo(1.75, 6);
    expect(stats.companionRangeMult).toBeCloseTo(1.54, 6);
    const bare = computeStats({}, 0);
    expect([bare.companionCdMult, bare.companionPowerMult, bare.companionRangeMult]).toEqual([1, 1, 1]);
  });

  it('the shortened clock costs 57.6 seconds, and a cast spends exactly that', () => {
    const world = syncWorld({ sync: 3 });
    startPlaying(world);
    parkUnderLowest(world);
    expect(world.companionCost).toBeCloseTo(COMPANION_COST * 0.64, 6);
    wind(world);
    expect(world.castCompanion()).toBe(true);
    expect(world.run.companionT.fox).toBeCloseTo(COMPANION_COST - world.companionCost, 6);
    expect(world.companionChargeAt(0)).toBeCloseTo((COMPANION_COST - world.companionCost) / world.companionCost, 6);
  });

  it('a shortened clock readies her sooner: at the plain first-cast beat the buffed one has already gone', () => {
    const plain = makeWorld([FOX]);
    const buffed = syncWorld({ sync: 3 });
    startPlaying(plain);
    startPlaying(buffed);
    step(plain, 20);
    step(buffed, 20);
    // The plain clock opens seven tenths of ninety: twenty seconds short of her first cast.
    expect(plain.companionReadyAt(0)).toBe(false);
    // The buffed one opens seven tenths of 57.6: ready a full ten seconds earlier.
    expect(buffed.companionReadyAt(0)).toBe(true);
    expect(buffed.companionCasts).toBe(0);
  });

  it('hits land harder by the surge share, exactly', () => {
    const world = syncWorld({ syncsurge: 3 });
    startPlaying(world);
    parkUnderLowest(world);
    world.balls.length = 0;
    world.live.critChance = 0;
    wind(world);
    const before = world.bricks.map((brick) => brick.hp);
    const power = basePower(world);
    expect(world.castCompanion()).toBe(true);
    step(world, 2.5);
    const lost = world.bricks.reduce((sum, brick, at) => sum + (before[at]! - brick.hp), 0);
    expect(world.companionHits).toBeGreaterThan(0);
    expect(lost).toBeCloseTo(world.companionHits * power * COMPANION_MAP.fox!.skill.power * 1.75, 6);
  });

  it("reach widens: Apollo's wave swells past its plain radius", () => {
    const world = syncWorld({ syncfield: 3 }, [{ id: 'ikaros', auto: false }], {
      level: 35,
      character: true,
    });
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    world.bricks.length = 0;
    world.bullets.length = 0;
    const waves: number[] = [];
    world.events.on('explode', (e) => {
      if (e.kind === 'arrow') waves.push(e.radius);
    });
    wind(world);
    expect(world.castCompanion()).toBe(true);
    step(world, 2.5);
    expect(waves).toHaveLength(1);
    expect(waves[0]).toBeCloseTo(240 * 1.54, 6);
  });

  it("reach widens: the garden's blooms open wider than their plain radius", () => {
    const world = syncWorld({ syncfield: 3 }, [{ id: 'flore', auto: false }]);
    startPlaying(world);
    wind(world);
    const blooms: number[] = [];
    world.events.on('explode', (e) => blooms.push(e.radius));
    expect(world.castCompanion()).toBe(true);
    expect(blooms.length).toBe(0);
    step(world, 2);
    expect(blooms.length).toBeGreaterThan(0);
    for (const radius of blooms) expect(radius).toBeCloseTo(52 * 1.54, 6);
  });

  it('reach widens: the song cone and the blade lane are cast wider', () => {
    const song = syncWorld({ syncfield: 3 }, [{ id: 'nymph', auto: false }]);
    startPlaying(song);
    parkUnderLowest(song);
    wind(song);
    expect(song.castCompanion()).toBe(true);
    expect(song.companionSongs[0]!.width).toBeCloseTo(124 * 1.54, 6);

    const plunge = syncWorld({ syncfield: 3 }, [{ id: 'astraea', auto: false }]);
    startPlaying(plunge);
    parkUnderLowest(plunge);
    wind(plunge);
    expect(plunge.castCompanion()).toBe(true);
    expect(plunge.companionPlunges[0]!.width).toBeCloseTo(110 * 1.54, 6);
    expect(plunge.companionPlunges[0]!.blade).toBeCloseTo(64 * 1.54, 6);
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

  it("伊卡洛斯's Apollo: the arrow goes for her first — the boss's own body over the wall — and bursts on it", () => {
    const world = makeWorld([{ id: 'ikaros', auto: false }], { level: 35, character: true });
    startPlaying(world);
    // The paddle's own balls shred shots they cross (`world.ts`) — voided, so nothing but the
    // cast touches the field.
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    // No wall in her way: what the arrow finds standing is her, and her only.
    world.bricks.length = 0;
    world.bullets.length = 0;
    const discs = world.strikableDiscs();
    expect(discs.length).toBeGreaterThan(0);
    const waves: { x: number; y: number; radius: number }[] = [];
    world.events.on('explode', (e) => {
      if (e.kind === 'arrow') waves.push({ x: e.x, y: e.y, radius: e.radius });
    });
    expect(world.castCompanion()).toBe(true);
    // One giant violet arrow on the field, flying up from the paddle.
    const arrow = world.companionShots.find((shot) => shot.visual === 'arrow');
    expect(arrow).toBeDefined();
    expect(arrow!.tint).toBe(0xb06bff);
    expect(arrow!.place).toBeDefined();
    step(world, 2.5);
    expect(waves).toHaveLength(1);
    // The wave two thirds of the field wide, and its landing on her: within the blast's own reach
    // of a part of hers, which is what "first to the boss" means.
    expect(waves[0]!.radius).toBe(240);
    const nearest = Math.min(...discs.map((disc) => Math.hypot(disc.x - waves[0]!.x, disc.y - waves[0]!.y)));
    expect(nearest).toBeLessThanOrEqual(240);
    // And it is her the cast's own strikes land on, not some brick behind her.
    expect(world.companionHits).toBeGreaterThanOrEqual(1);
  });

  it("伊卡洛斯's Apollo: with nothing of hers standing, the arrow goes for the densest wall — not the crowded sky", () => {
    const world = makeWorld([{ id: 'ikaros', auto: false }]);
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    // Three shots crowd low over the paddle and no brick stands there: under the old rule that
    // was the landing. The wall outranks them now, so the burst must come down among the bricks.
    for (const [x, y] of [
      [340, 600],
      [360, 620],
      [320, 580],
    ]) {
      world.bullets.push({ id: allocId(), x, y, vx: 0, vy: 60, r: 7, dead: false });
    }
    const waves: { x: number; y: number; radius: number }[] = [];
    world.events.on('explode', (e) => {
      if (e.kind === 'arrow') waves.push({ x: e.x, y: e.y, radius: e.radius });
    });
    expect(world.castCompanion()).toBe(true);
    step(world, 2.5);
    expect(waves).toHaveLength(1);
    expect(waves[0]!.radius).toBe(240);
    // Up in the wall, not down at the crowded sky (which sat at y = 600).
    expect(waves[0]!.y).toBeLessThan(480);
    // And it landed on bricks: within the blast's own reach of one that was standing.
    const nearest = Math.min(
      ...world.bricks
        .filter((brick) => !brick.dead)
        .map((brick) => Math.hypot(brick.x - waves[0]!.x, brick.y - waves[0]!.y)),
    );
    expect(nearest).toBeLessThanOrEqual(240);
    expect(world.companionHits).toBeGreaterThanOrEqual(1);
  });

  it("伊卡洛斯's Apollo: the burst itself strikes — bricks in the wave wear splash beyond the two counted hits", () => {
    const world = makeWorld([{ id: 'ikaros', auto: false }]);
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    const waves: { x: number; y: number }[] = [];
    world.events.on('explode', (e) => {
      if (e.kind === 'arrow') waves.push({ x: e.x, y: e.y });
    });
    expect(world.castCompanion()).toBe(true);
    step(world, 2.5);
    expect(waves).toHaveLength(1);
    // The two counted strikes can wear two bricks at most; the wall about the landing wears as
    // well, at the splash share — the wave is a blast, not just a light and a sweep.
    const worn = world.bricks.filter(
      (brick) =>
        !brick.dead &&
        brick.hp < brick.maxHp &&
        Math.hypot(brick.x - waves[0]!.x, brick.y - waves[0]!.y) <= 240,
    );
    expect(worn.length).toBeGreaterThanOrEqual(3);
  });
});

describe('companions: what the shelf and the badge call her cast', () => {
  it('names every companion and says what she throws, in all four languages', () => {
    // A companion the dictionaries do not know reads as her raw key on the shelf, on her badge
    // and on her cast's banner — the two latest did, until their casts were given names.
    const copyOf = (dict: unknown): Record<string, { name?: string; desc?: string }> =>
      (dict as { companion: Record<string, { name?: string; desc?: string }> }).companion;
    const tongues: readonly (readonly [string, unknown])[] = [
      ['zh', zh],
      ['en', en],
      ['ja', ja],
      ['ko', ko],
    ];
    for (const [lang, dict] of tongues) {
      const copy = copyOf(dict);
      for (const companion of COMPANIONS) {
        const entry = copy[companion.id];
        expect(entry?.name, `${lang}: ${companion.id} is named`).toBeTruthy();
        expect(entry?.desc, `${lang}: ${companion.id} is described`).toBeTruthy();
        expect(entry!.name).not.toContain('.');
      }
    }
  });
});

describe("卡奥斯's great fireball", () => {
  const CHAOS = { id: 'chaos', auto: false } as CompanionPick;

  /** A plain level, playing, her clock full, the balls out of the way, and an ear on the bursts she opens. */
  function armed(): { world: World; waves: { x: number; y: number; radius: number }[] } {
    const world = makeWorld([CHAOS]);
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    const waves: { x: number; y: number; radius: number }[] = [];
    world.events.on('explode', (event) => {
      if (event.kind === 'inferno') waves.push({ x: event.x, y: event.y, radius: event.radius });
    });
    return { world, waves };
  }

  it('hangs off the paddle for a beat, then bursts in a wave as wide as her own', () => {
    const { world, waves } = armed();
    parkUnderLowest(world);
    expect(world.castCompanion()).toBe(true);
    const fireball = world.companionShots.find((shot) => shot.visual === 'inferno');
    expect(fireball).toBeDefined();
    // Born whole above the paddle it gathers over, not sunk into it.
    expect(fireball!.x).toBe(world.paddle.x);
    expect(fireball!.y + fireball!.r).toBeLessThanOrEqual(world.paddle.y - PADDLE_H / 2);
    // Gathering: it hangs where it was made, a light going nowhere until its beat is up.
    const born = fireball!.y;
    step(world, 0.3);
    expect(world.companionShots.length).toBe(1);
    expect(Math.abs(fireball!.y - born)).toBeLessThan(10);
    expect(waves).toHaveLength(0);
    expect(world.companionHits).toBe(0);
    step(world, 3.5);
    expect(world.companionShots.length).toBe(0);
    expect(waves).toHaveLength(1);
    expect(waves[0]!.radius).toBe(INFERNO_BURST);
    expect(world.companionHits).toBeGreaterThan(0);
    expect(world.companionHits).toBeLessThanOrEqual(COMPANION_MAP.chaos!.skill.hits);
  });

  it('the wave itself strikes: everything standing in it wears splash beyond the two counted hits', () => {
    const { world, waves } = armed();
    parkUnderLowest(world);
    expect(world.castCompanion()).toBe(true);
    step(world, 3.5);
    expect(waves).toHaveLength(1);
    const worn = world.bricks.filter(
      (brick) =>
        !brick.dead &&
        brick.hp < brick.maxHp &&
        Math.hypot(brick.x - waves[0]!.x, brick.y - waves[0]!.y) <= INFERNO_BURST,
    );
    // Two bricks at most were struck for the cast's own count: the rest of the wave wore splash.
    expect(worn.length).toBeGreaterThanOrEqual(COMPANION_MAP.chaos!.skill.hits + 5);
  });

  it("goes for her first — the boss's own body over the wall — and on herself every other strike is turned away", () => {
    const world = makeWorld([CHAOS], { level: 50, character: true, durable: false });
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    // No wall in her way: what the fireball finds standing is her, and her only.
    world.bricks.length = 0;
    world.bullets.length = 0;
    const discs = world.strikableDiscs();
    expect(discs.length).toBeGreaterThan(0);
    const waves: { x: number; y: number }[] = [];
    world.events.on('explode', (event) => {
      if (event.kind === 'inferno') waves.push({ x: event.x, y: event.y });
    });
    expect(world.companionFactor('chaos')).toBe(0.5);
    expect(world.castCompanion()).toBe(true);
    step(world, 3.5);
    expect(waves).toHaveLength(1);
    // Its landing within the wave's own reach of a part of hers: what "first to the boss" means.
    const nearest = Math.min(...discs.map((disc) => Math.hypot(disc.x - waves[0]!.x, disc.y - waves[0]!.y)));
    expect(nearest).toBeLessThanOrEqual(INFERNO_BURST);
    // Two strikes on herself, every other one turned away: one of the two counts.
    expect(world.companionHits).toBe(1);
  });

  it('never takes the balls in flight, where her own fireball takes them', () => {
    const world = makeWorld([CHAOS]);
    startPlaying(world);
    parkUnderLowest(world);
    world.balls.length = 0;
    wind(world);
    expect(world.castCompanion()).toBe(true);
    const landing = world.companionShots[0]!.place!;
    // Open a lane under the landing, and set three balls crossing it inside the wave's reach —
    // one more than the two a blast always leaves flying, so a wave that took balls would take one.
    for (const brick of world.bricks) {
      if (brick.y > landing.y + 40 && Math.abs(brick.x - landing.x) < 240) brick.dead = true;
    }
    const crossing = [150, 210, 270].map((off) =>
      makeBall({ x: landing.x, y: landing.y + off, angle: 0, speed: 220, radius: 8, mult: 1 }),
    );
    world.balls.push(...crossing);
    let burstAt = -1;
    world.events.on('explode', (event) => {
      if (event.kind === 'inferno') burstAt = frame;
    });
    const flying: boolean[] = [];
    let frame = 0;
    for (; frame < 210; frame++) {
      world.update(DT);
      // The frames about the burst are the ones a take would show in.
      if (burstAt >= 0 && frame <= burstAt + 2) {
        for (const ball of crossing) flying.push(ball.alive && !ball.docked);
      }
    }
    expect(burstAt).toBeGreaterThanOrEqual(0);
    expect(flying.length).toBeGreaterThan(0);
    expect(flying.every(Boolean)).toBe(true);
  });

  it('reach widens: the wave swells past her own width under the companion school', () => {
    const world = syncWorld({ syncfield: 3 }, [CHAOS]);
    startPlaying(world);
    parkUnderLowest(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    const waves: number[] = [];
    world.events.on('explode', (event) => {
      if (event.kind === 'inferno') waves.push(event.radius);
    });
    expect(world.castCompanion()).toBe(true);
    step(world, 3.5);
    expect(waves).toHaveLength(1);
    expect(waves[0]).toBeCloseTo(INFERNO_BURST * 1.54, 6);
  });
});

describe("日和's clock, turned back for the player", () => {
  const HIYORI = { id: 'hiyori', auto: false } as CompanionPick;

  /** Steps the world with nothing in it to hurt or mend the shield on its own. */
  function stepQuiet(world: World, seconds: number): void {
    for (let t = 0; t < seconds; t += DT) {
      world.bullets.length = 0;
      world.pickups.length = 0;
      world.update(DT);
    }
  }

  /** The same perfect catch the player's own timing makes: it opens the hand window a cast rides. */
  const openWindow = (world: World): void => {
    const ball = world.balls.find((one) => one.alive)!;
    ball.x = world.paddle.x;
    world.paddleBounce(ball);
  };

  it('has nothing to turn back to while the shield stands as it did: nothing thrown, nothing spent', () => {
    const world = makeWorld([HIYORI]);
    startPlaying(world);
    stepQuiet(world, REWIND_SPAN + 2);
    wind(world);
    expect(world.companionWaitingAt(0)).toBe(true);
    expect(world.castCompanion()).toBe(false);
    expect(world.companionCasts).toBe(0);
    expect(world.companionChargeAt(0)).toBe(1);
  });

  it('gives back a hit inside its span — the shield to what it stood — and strikes nothing', () => {
    const world = makeWorld([HIYORI]);
    startPlaying(world);
    wind(world);
    const full = world.hp;
    world.damagePlayer(1);
    expect(world.hp).toBe(full - 1);
    const turns: { from: number | null; to: number | null; gained: number; soft?: boolean }[] = [];
    world.events.on('rewind', (event) => turns.push(event));
    expect(world.companionWaitingAt(0)).toBe(false);
    expect(world.castCompanion()).toBe(true);
    expect(world.hp).toBe(full);
    expect(turns).toHaveLength(1);
    expect(turns[0]).toMatchObject({ from: full - 1, to: full, gained: 1, soft: true });
    expect(world.companionCasts).toBe(1);
    expect(world.companionHits).toBe(0);
    expect(world.companionShots.length).toBe(0);
    expect(world.companionChargeAt(0)).toBe(0);
  });

  it('gives no more than her cap, and a hand-thrown cast inside a window gives more', () => {
    const plain = makeWorld([HIYORI]);
    startPlaying(plain);
    wind(plain);
    const full = plain.hp;
    // Three hits a breath apart: more than one turn of the clock gives back.
    for (let hit = 0; hit < 3; hit++) {
      plain.damagePlayer(1);
      stepQuiet(plain, 1);
    }
    expect(plain.hp).toBe(full - 3);
    expect(plain.castCompanion()).toBe(true);
    expect(plain.hp).toBe(full - 1);

    const handed = makeWorld([HIYORI]);
    startPlaying(handed);
    wind(handed);
    for (let hit = 0; hit < 3; hit++) {
      handed.damagePlayer(1);
      stepQuiet(handed, 1);
    }
    expect(handed.hp).toBe(full - 3);
    openWindow(handed);
    expect(handed.castCompanion(0, true)).toBe(true);
    expect(handed.hp).toBe(full);
  });

  it('turns back no further than her span: a hit older than that is beyond the clock', () => {
    const world = makeWorld([HIYORI]);
    startPlaying(world);
    wind(world);
    const full = world.hp;
    world.damagePlayer(1);
    stepQuiet(world, REWIND_SPAN + 1.5);
    expect(world.hp).toBe(full - 1);
    expect(world.castCompanion()).toBe(false);
    expect(world.companionCasts).toBe(0);
    // A cast thrown inside a window turns the clock further back, and reaches it still.
    openWindow(world);
    expect(world.castCompanion(0, true)).toBe(true);
    expect(world.hp).toBe(full);
  });

  it('on her own she waits for the hit, and turns the clock back a breath after it', () => {
    const world = makeWorld([{ id: 'hiyori', auto: true }]);
    startPlaying(world);
    const full = world.hp;
    wind(world);
    // Nothing lost: her clock is full, and she does not spend it however long she holds it.
    stepQuiet(world, AUTO_HOLD + 5);
    expect(world.companionCasts).toBe(0);
    expect(world.companionChargeAt(0)).toBe(1);
    world.damagePlayer(1);
    stepQuiet(world, AUTO_HOLD - 0.5);
    expect(world.companionCasts).toBe(0);
    stepQuiet(world, 1);
    expect(world.companionCasts).toBe(1);
    expect(world.hp).toBe(full);
  });

  it('is a clock, not a striker: nothing is halved on herself, and a striker goes first while she waits', () => {
    const hers = makeWorld([HIYORI], { level: 55, character: true, durable: false });
    startPlaying(hers);
    expect(hers.companionFactor('hiyori')).toBe(1);

    const both = makeWorld([HIYORI, { id: 'fox', auto: false }]);
    startPlaying(both);
    parkUnderLowest(both);
    wind(both);
    // Her clock is full with nothing to give back: left out, the cast is the striker's.
    expect(both.companionWaitingAt(0)).toBe(true);
    const told: string[] = [];
    both.events.on('companion', (event) => told.push(event.id));
    expect(both.castCompanion()).toBe(true);
    expect(told).toEqual(['fox']);
    expect(both.companionChargeAt(0)).toBe(1);
    expect(both.companionChargeAt(1)).toBe(0);
  });
});
