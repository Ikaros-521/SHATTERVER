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
  chosenSkill,
  clearedCompanion,
  companionSeats,
  companionsAvailable,
  isCompanionId,
  isCompanionSkill,
  mayBuyCompanion,
  nextSkill,
  partyPicks,
  partySeats,
  skillOf,
  type CompanionPick,
} from '../src/game/companions';
import { normalizeTrainingConfig, trainingSessionOptions } from '../src/game/training';
import { parseEconomyState } from '../src/core/storage';
import {
  BEAM_TICK,
  BOLT_TELL,
  CHIMERA_HOLD,
  CHIMERA_TICK,
  HACK_COLOR,
  HACK_HOLD,
  HACK_Y,
  REWIND_SPAN,
  WARD_HOLD,
  companionMayCast,
} from '../src/game/companionSkills';
import { INFERNO_BURST } from '../src/game/bossShots';
import { ARENA_W, PADDLE_H, WALL } from '../src/game/config';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { basePower } from '../src/game/combat';
import { computeStats } from '../src/game/upgrades/stats';
import { allocId, makeBall, type Bullet } from '../src/game/entities';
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

  it('gives each of them her skills, the one she comes with first, and no kind twice', () => {
    for (const companion of COMPANIONS) {
      expect(companion.skills[0], companion.id).toBe(companion.skill);
      expect(new Set(companion.skills.map((skill) => skill.kind)).size, companion.id).toBe(
        companion.skills.length,
      );
      for (const skill of companion.skills) {
        expect(skill.hits, `${companion.id}.${skill.kind}`).toBeGreaterThan(0);
        expect(skill.power, `${companion.id}.${skill.kind}`).toBeGreaterThan(0);
      }
    }
    // Four of them keep more than the one: 伊卡洛斯 her Aegis past the arrow, 妮姆芙 her domain
    // past her song, 卡奥斯 her chimera past the fireball, and 日和 her clock's defence and its
    // lightning, past its turning back.
    expect(COMPANIONS.filter((one) => one.skills.length > 1).map((one) => one.id)).toEqual([
      'ikaros',
      'nymph',
      'chaos',
      'hiyori',
    ]);
    expect(COMPANION_MAP.ikaros!.skills.map((skill) => skill.kind)).toEqual(['arrow', 'aegis']);
    expect(COMPANION_MAP.nymph!.skills.map((skill) => skill.kind)).toEqual(['song', 'hack']);
    expect(COMPANION_MAP.chaos!.skills.map((skill) => skill.kind)).toEqual(['inferno', 'chimera']);
    expect(COMPANION_MAP.hiyori!.skills.map((skill) => skill.kind)).toEqual(['rewind', 'ward', 'bolt']);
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

  it('carries each with the skill chosen for her, where it is one of hers, and silently the rest', () => {
    expect(partyPicks(['hiyori', 'fox'], ['fox'], { hiyori: 'bolt', fox: 'ward', knight: 'plunge' })).toEqual(
      [
        { id: 'hiyori', auto: true, skill: 'bolt' },
        { id: 'fox', auto: false },
      ],
    );
    expect(partyPicks(['hiyori'], [])).toEqual([{ id: 'hiyori', auto: true }]);
  });

  it("reads a save's chosen skill back, and falls to the one she comes with wherever it is not hers", () => {
    expect(chosenSkill('hiyori', { hiyori: 'ward' }).kind).toBe('ward');
    expect(chosenSkill('hiyori', {}).kind).toBe('rewind');
    // A skill a save remembers and she no longer has — or never had.
    expect(chosenSkill('hiyori', { hiyori: 'plunge' }).kind).toBe('rewind');
    expect(chosenSkill('fox', { fox: 'bolt' }).kind).toBe('lanterns');
    expect(chosenSkill('nobody', {}).kind).toBe('seek');
    // And the same for a carried pick: the run throws what it was carried with.
    expect(skillOf('hiyori', { skill: 'ward' }).kind).toBe('ward');
    expect(skillOf('hiyori').kind).toBe('rewind');
    expect(skillOf('hiyori', { skill: 'lanterns' } as CompanionPick).kind).toBe('rewind');
  });

  it('says which skills are hers, and which a press of her pill takes her to next', () => {
    expect(isCompanionSkill('hiyori', 'ward')).toBe(true);
    expect(isCompanionSkill('hiyori', 'plunge')).toBe(false);
    expect(isCompanionSkill('fox', 'ward')).toBe(false);
    expect(isCompanionSkill('hiyori', undefined)).toBe(false);
    // Round: the last of hers comes back to the first, and a press with nothing chosen takes the second.
    expect(nextSkill('hiyori')?.kind).toBe('ward');
    expect(nextSkill('hiyori', 'rewind')?.kind).toBe('ward');
    expect(nextSkill('hiyori', 'ward')?.kind).toBe('bolt');
    expect(nextSkill('hiyori', 'bolt')?.kind).toBe('rewind');
    // A companion with the one skill has nothing to choose, and her pill is not drawn.
    expect(nextSkill('fox', 'lanterns')).toBeNull();
    expect(nextSkill('nobody', undefined)).toBeNull();
  });

  it("keeps the save's chosen skills through a load: strings both — and kept past her leaving the party", () => {
    const loaded = parseEconomyState({
      stardust: 50,
      party: ['knight'],
      partySkills: {
        hiyori: 'ward',
        fox: 'lanterns',
        ['x'.repeat(33)]: 'bolt',
        knight: 7,
        vesper: 'y'.repeat(33),
      },
    })!;
    expect(loaded.partySkills).toEqual({ hiyori: 'ward', fox: 'lanterns' });
    expect(parseEconomyState({ stardust: 50, partySkills: ['ward'] })!.partySkills).toEqual({});
    expect(parseEconomyState({ stardust: 50 })!.partySkills).toEqual({});
    expect(parseEconomyState({ stardust: 50 })!.partySkills).not.toBe(
      parseEconomyState({ stardust: 50 })!.partySkills,
    );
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
    // A skill she is carried with here too, where it is one of hers.
    expect(
      normalizeTrainingConfig({
        companions: [
          { id: 'hiyori', auto: true, skill: 'bolt' },
          { id: 'fox', auto: true, skill: 'ward' },
        ],
      }).companions,
    ).toEqual([
      { id: 'hiyori', auto: true, skill: 'bolt' },
      { id: 'fox', auto: true },
    ]);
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
  /** One skill's copy, wherever the dictionaries keep it. */
  interface SkillCopy {
    name?: string;
    desc?: string;
  }
  type CompanionCopy = Record<string, { name?: string; skills?: Record<string, SkillCopy> } | undefined> & {
    skillTip?: string;
  };
  const copyOf = (dict: unknown): CompanionCopy => (dict as { companion: CompanionCopy }).companion;
  const tongues: readonly (readonly [string, unknown])[] = [
    ['zh', zh],
    ['en', en],
    ['ja', ja],
    ['ko', ko],
  ];

  it('names every skill of every companion and says what it does, in all four languages', () => {
    // A skill the dictionaries do not know reads as her raw key on the shelf, on the pill and on
    // her cast's banner — the two latest did, until their casts were given names.
    for (const [lang, dict] of tongues) {
      const copy = copyOf(dict);
      for (const companion of COMPANIONS) {
        for (const skill of companion.skills) {
          const entry = copy[companion.id]?.skills?.[skill.kind];
          expect(entry?.name, `${lang}: ${companion.id}.${skill.kind} is named`).toBeTruthy();
          expect(entry?.desc, `${lang}: ${companion.id}.${skill.kind} is described`).toBeTruthy();
          expect(entry!.name).not.toContain('.');
        }
        // The copy lives under her skills, a table now: nothing is left where it used to sit.
        expect(copy[companion.id]?.name, `${lang}: ${companion.id} has no loose name`).toBeUndefined();
        expect(
          Object.keys(copy[companion.id]?.skills ?? {}),
          `${lang}: ${companion.id} names no extra skill`,
        ).toHaveLength(companion.skills.length);
      }
      // The pill's tip, that says what a press on it does.
      expect(copy.skillTip, `${lang}: the skill pill is tipped`).toBeTruthy();
    }
  });

  it('keeps the platform red lines out of that copy, in all four languages', () => {
    // The same families the release package is scanned for (`scripts/check-package.mjs`), and the
    // ones the reviews taught: harm and disease, weapons and armies, fantasy entities, money.
    const banned = new RegExp(
      [
        '死',
        '杀',
        '血',
        '毒',
        '疫',
        '瘟',
        '处决',
        '武器',
        '弹药',
        '军事',
        '尸体',
        '魔法',
        '精灵',
        '精霊',
        '海神',
        '神殿',
        '封禁',
        '封印',
        '弹丸',
        '标靶',
        '追尾',
        '回击弹',
        '巫女',
        '狐火',
        '狐灯',
        '九尾',
        '要塞',
        '甲胄',
        '天国',
        '炸裂',
        '単칼',
        '추적탄',
        '여우불',
        '0MB',
        '极致',
        '最强',
        '顶级',
        '绝对',
        '唯一',
        '免安装',
        '充值',
        '付费',
        '抽卡',
        'ガチャ',
        '課金',
      ].join('|'),
    );
    const english = /\b(KILLER|WEAPON|DEATH|BOMB|NEPTUNE|ELVEN|CHANTED)\b/i;
    for (const [lang, dict] of tongues) {
      const copy = copyOf(dict);
      const lines = [copy.skillTip ?? ''];
      for (const companion of COMPANIONS) {
        for (const skill of companion.skills) {
          lines.push(
            copy[companion.id]?.skills?.[skill.kind]?.name ?? '',
            copy[companion.id]?.skills?.[skill.kind]?.desc ?? '',
          );
        }
      }
      for (const line of lines) {
        expect(line, `${lang}: ${line}`).not.toMatch(banned);
        if (lang === 'en') expect(line).not.toMatch(english);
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

/** The same perfect catch the player's own timing makes: it opens the hand window a cast rides. */
const openWindow = (world: World): void => {
  const ball = world.balls.find((one) => one.alive)!;
  ball.x = world.paddle.x;
  world.paddleBounce(ball);
};

/** Steps the world with nothing in it to hurt the shield on its own. */
function stepQuiet(world: World, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) {
    world.bullets.length = 0;
    world.pickups.length = 0;
    world.update(DT);
  }
}

/** The skill of hers named by its kind. */
const herSkill = (kind: 'ward' | 'bolt') =>
  COMPANION_MAP.hiyori!.skills.find((skill) => skill.kind === kind)!;

describe("日和's ward about the paddle", () => {
  const WARD = { id: 'hiyori', auto: false, skill: 'ward' } as CompanionPick;
  const FACES = herSkill('ward').hits;
  interface WardMoment {
    kind: string;
    faces: number;
    side?: string;
  }

  /** A plain level, playing, her clock full, the balls out of the way, and an ear on the ward. */
  function armed(pick: CompanionPick = WARD): { world: World; told: WardMoment[] } {
    const world = makeWorld([pick]);
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    const told: WardMoment[] = [];
    world.events.on('ward', (event) => told.push(event));
    return { world, told };
  }

  /** One blow landing `off` the paddle's middle, the world stepped past the grace window first. */
  const blow = (world: World, off = 0): void => {
    stepQuiet(world, 1);
    world.damagePlayer(1, { kind: 'bullet', x: world.paddle.x + off });
  };

  it('is thrown by the hand at any time — a box of six faces, the cast naming the skill it threw', () => {
    const { world, told } = armed();
    const cast: { id: string; skill: string; boosted: boolean; bonus: number }[] = [];
    world.events.on('companion', (event) => cast.push(event));
    expect(world.companionSkillAt(0)).toBe(herSkill('ward'));
    expect(world.playerWard).toBeNull();
    expect(world.castCompanion(0, true)).toBe(true);
    expect(world.playerWard).toMatchObject({
      faces: FACES,
      max: FACES,
      gone: [],
      t: WARD_HOLD,
      dur: WARD_HOLD,
    });
    expect(cast).toMatchObject([{ id: 'hiyori', skill: 'ward', boosted: false, bonus: 0 }]);
    expect(told).toMatchObject([{ kind: 'raise', faces: FACES, side: 'player' }]);
    // It is no striker: nothing flies, nothing lands — and her clock is spent all the same.
    expect(world.companionShots.length).toBe(0);
    expect(world.companionHits).toBe(0);
    expect(world.companionChargeAt(0)).toBe(0);
  });

  it('takes a blow for a face — the shield loses nothing, and a row of blows landing together is one face', () => {
    const { world, told } = armed();
    world.castCompanion(0, true);
    const full = world.hp;
    const energy = world.energy;
    blow(world, 20);
    expect(world.hp).toBe(full);
    expect(world.playerWard?.faces).toBe(FACES - 1);
    // The face is spent where the blow fell on the wall's line — the wall does not follow the
    // paddle, so the spot stays put.
    expect(world.playerWard!.gone).toEqual([{ x: world.paddle.x + 20, y: 0 }]);
    expect(told.at(-1)).toMatchObject({ kind: 'absorb', faces: FACES - 1, side: 'player' });
    // The grace window a dodge claims is claimed here too: a second blow inside it costs no face.
    world.damagePlayer(1, { kind: 'bullet', x: world.paddle.x });
    expect(world.playerWard?.faces).toBe(FACES - 1);
    expect(world.hp).toBe(full);
    // And nothing else of a hit is paid: no loss written, no meter lost.
    expect(world.damageTaken).toBe(0);
    expect(world.energy).toBe(energy);
    expect(world.companionHits).toBe(0);
  });

  it('is gone with its last face, and the blow after that is the shield\u2019s', () => {
    const { world, told } = armed();
    world.castCompanion(0, true);
    const full = world.hp;
    for (let spent = 0; spent < FACES; spent++) blow(world);
    expect(world.playerWard).toBeNull();
    expect(told.filter((one) => one.kind === 'absorb')).toHaveLength(FACES);
    expect(told.at(-1)).toMatchObject({ kind: 'break', faces: 0, side: 'player' });
    blow(world);
    expect(world.hp).toBe(full - 1);
  });

  it('stands its eight seconds where no blow spends it, and is let down without one', () => {
    const { world, told } = armed();
    world.castCompanion(0, true);
    stepQuiet(world, WARD_HOLD - 0.5);
    expect(world.playerWard?.faces).toBe(FACES);
    stepQuiet(world, 1);
    expect(world.playerWard).toBeNull();
    expect(told.at(-1)).toMatchObject({ kind: 'fade', faces: FACES, side: 'player' });
  });

  it('opens with more faces inside a window, as every cast lands harder there', () => {
    const world = makeWorld([WARD]);
    startPlaying(world);
    wind(world);
    openWindow(world);
    expect(world.castCompanion(0, true)).toBe(true);
    expect(world.playerWard).toMatchObject({ faces: 9, max: 9 });
  });

  it('on her own she waits for a shot on its way down, and raises it at once when one is', () => {
    const { world } = armed({ id: 'hiyori', auto: true, skill: 'ward' });
    // A clear sky: her clock is full and her badge says she waits, however long she holds it.
    stepQuiet(world, AUTO_HOLD + 2);
    expect(world.companionWaitingAt(0)).toBe(true);
    expect(world.companionCasts).toBe(0);
    // One on its way down — far from where the paddle stands, so it will get past it — and the
    // box is raised at once, not after the hold a striker keeps...
    const full = world.hp;
    world.bullets.push({ id: allocId(), x: ARENA_W - 30, y: 300, vx: 0, vy: 300, r: 7, dead: false });
    step(world, 3 * DT);
    expect(world.companionCasts).toBe(1);
    expect(world.playerWard?.faces).toBe(FACES);
    // ...and standing in time to take the very shot it was raised for: the shot gets past the
    // paddle, and the shield never feels it.
    step(world, 2.5);
    expect(world.bullets.filter((shot) => !shot.dead)).toHaveLength(0);
    expect(world.hp).toBe(full);
    expect(world.playerWard?.faces).toBe(FACES - 1);
    expect(world.playerWard!.gone[0]!.x).toBeCloseTo(ARENA_W - 30, 6);
  });

  it('takes a shot that slips the paddle outright — it dies on the wall for a face', () => {
    const { world, told } = armed();
    world.castCompanion(0, true);
    const full = world.hp;
    const hits = world.companionHits;
    // One of hers on its way down where the paddle is not, and a ball she made of one of ours.
    world.bullets.push({ id: allocId(), x: ARENA_W - 30, y: 300, vx: 0, vy: 300, r: 7, dead: false });
    world.bullets.push({ id: allocId(), x: 200, y: 260, vx: 0, vy: 300, r: 7, dead: false, stolen: true });
    const reclaimed: unknown[] = [];
    world.events.on('reclaim', (event) => reclaimed.push(event));
    step(world, 2.5);
    // Both die on the wall, a face a shot; a stolen ball comes back the way a block gives it
    // back, and the shield itself is never touched.
    expect(world.bullets.filter((shot) => !shot.dead)).toHaveLength(0);
    expect(world.hp).toBe(full);
    expect(world.playerWard?.faces).toBe(FACES - 2);
    expect(world.companionHits).toBe(hits);
    expect(reclaimed).toHaveLength(1);
    expect(told.filter((one) => one.kind === 'absorb')).toHaveLength(2);
  });

  it('is no striker on herself either: nothing is halved, and her badge does not say so', () => {
    const hers = makeWorld([WARD], { level: 55, character: true, durable: false });
    startPlaying(hers);
    expect(hers.companionFactor('hiyori')).toBe(1);
    // Her lightning is a striker's, and half of it is turned away on herself.
    const striking = makeWorld([{ id: 'hiyori', auto: false, skill: 'bolt' }], {
      level: 55,
      character: true,
      durable: false,
    });
    startPlaying(striking);
    expect(striking.companionFactor('hiyori')).toBe(0.5);
  });
});

describe("日和's lightning down the lanes", () => {
  const BOLT = { id: 'hiyori', auto: false, skill: 'bolt' } as CompanionPick;
  const SKILL = herSkill('bolt');

  /** A plain level, playing, her clock full, the balls out of the way, and an ear on the bolts. */
  function armed(): { world: World; bolts: { x0: number; y0: number; x1: number; y1: number }[] } {
    const world = makeWorld([BOLT]);
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    const bolts: { x0: number; y0: number; x1: number; y1: number }[] = [];
    world.events.on('bolt', (event) => bolts.push(event));
    return { world, bolts };
  }

  it('tells three lanes of where the most of the field stands, and strikes each twice in turn', () => {
    const { world, bolts } = armed();
    expect(world.companionSkillAt(0)).toBe(SKILL);
    expect(world.castCompanion()).toBe(true);
    const lanes = world.companionBolts;
    expect(lanes).toHaveLength(3);
    expect(lanes.reduce((sum, lane) => sum + lane.count, 0)).toBe(SKILL.hits);
    // Told first: every lane lit, nothing struck, until its telling is up.
    expect(bolts).toHaveLength(0);
    expect(world.companionHits).toBe(0);
    for (const lane of lanes) {
      expect(lane.count).toBe(2);
      expect(lane.whole).toBe(BOLT_TELL);
      expect(lane.width).toBeCloseTo(44 * world.live.companionRangeMult, 6);
      // A lane is laid on what stands, inside the walls.
      expect(world.bricks.some((brick) => !brick.dead && Math.abs(brick.x - lane.x) <= lane.width / 2)).toBe(
        true,
      );
      expect(lane.x).toBeGreaterThanOrEqual(WALL + lane.width / 2);
      expect(lane.x).toBeLessThanOrEqual(ARENA_W - WALL - lane.width / 2);
    }
    // Three lanes, three places.
    expect(new Set(lanes.map((lane) => Math.round(lane.x))).size).toBe(3);
    step(world, BOLT_TELL + DT);
    expect(bolts).toHaveLength(3);
    expect(world.companionHits).toBe(3);
    step(world, 1);
    expect(bolts).toHaveLength(SKILL.hits);
    expect(world.companionHits).toBe(SKILL.hits);
    expect(world.companionBolts).toHaveLength(0);
    // Out of the sky, under the top wall — the way her own lane is told.
    for (const bolt of bolts) expect(bolt.y0).toBe(WALL + 26);
  });

  it('strikes the highest thing standing in its lane, and sweeps what was falling above the strike', () => {
    const { world, bolts } = armed();
    world.castCompanion();
    const lanes = world.companionBolts;
    const lane = lanes[0]!;
    const standing = world.bricks
      .filter((brick) => !brick.dead && Math.abs(brick.x - lane.x) <= lane.width / 2)
      .sort((a, b) => a.y - b.y);
    const top = standing[0]!;
    const hpBefore = top.hp;
    // A column no lane was laid on, for a shot that is nobody's to sweep.
    const columns = [...new Set(world.bricks.filter((brick) => !brick.dead).map((brick) => brick.x))];
    const clear = columns.find((x) => lanes.every((one) => Math.abs(x - one.x) > 80));
    const shot = (x: number, y: number, vy: number) => ({
      id: allocId(),
      x,
      y,
      vx: 0,
      vy,
      r: 7,
      dead: false,
    });
    // A shot creeping down the lane, still above the strike when the bolt comes; one already
    // below where it strikes; and one falling in another column.
    const above = shot(lane.x, top.y - 60, 50);
    const below = shot(lane.x, top.y + 60, 50);
    const elsewhere = clear === undefined ? null : shot(clear, top.y - 60, 50);
    world.bullets.push(above, below, ...(elsewhere ? [elsewhere] : []));
    step(world, BOLT_TELL + DT);
    expect(above.y).toBeLessThan(bolts[0]!.y1);
    // The bolt came down its lane as far as the highest thing standing in it — where it stood
    // when the bolt came, for the wall sinks a hair each step it plays — and wore that one.
    expect(bolts[0]).toMatchObject({ x0: lane.x, x1: lane.x });
    expect(Math.abs(bolts[0]!.y1 - top.y)).toBeLessThan(1);
    expect(top.hp).toBeLessThan(hpBefore);
    // What was falling in the lane above the strike is gone; what was below it, and what fell in
    // another column, is still coming.
    expect(above.dead).toBe(true);
    expect(below.dead).toBe(false);
    if (elsewhere) expect(elsewhere.dead).toBe(false);
  });

  it('lands no more than her cap, and a hand-thrown cast inside a window lands more', () => {
    const world = makeWorld([BOLT]);
    startPlaying(world);
    wind(world);
    openWindow(world);
    expect(world.castCompanion(0, true)).toBe(true);
    expect(world.companionBolts.reduce((sum, lane) => sum + lane.count, 0)).toBe(
      Math.round(SKILL.hits * 1.5),
    );
    for (const lane of world.companionBolts) expect(lane.count).toBe(3);
  });

  it('has nothing to strike on an empty field: not thrown, nothing spent', () => {
    const { world, bolts } = armed();
    world.bricks.length = 0;
    expect(world.castCompanion(0, true)).toBe(false);
    expect(world.companionCasts).toBe(0);
    expect(world.companionBolts).toHaveLength(0);
    expect(bolts).toHaveLength(0);
    expect(world.companionChargeAt(0)).toBe(1);
  });
});

/** The skill of 妮姆芙's named by its kind. */
const herNymph = (kind: 'song' | 'hack') => COMPANION_MAP.nymph!.skills.find((skill) => skill.kind === kind)!;

describe("妮姆芙's hack field across the field", () => {
  const HACK = { id: 'nymph', auto: false, skill: 'hack' } as CompanionPick;
  const SKILL = herNymph('hack');
  interface HackMoment {
    kind: string;
    x: number;
    y: number;
  }

  /** A plain level, playing, her clock full, the balls out of the way, and an ear on the domain. */
  function armed(pick: CompanionPick = HACK): { world: World; told: HackMoment[] } {
    const world = makeWorld([pick]);
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    const told: HackMoment[] = [];
    world.events.on('hack', (event) => told.push(event));
    return { world, told };
  }

  /** A shot of theirs at `x`, `y`, on its way at `vy` a second. */
  const shot = (world: World, x: number, y: number, vy = 300): Bullet => {
    const bullet: Bullet = { id: allocId(), x, y, vx: 0, vy, r: 7, dead: false };
    world.bullets.push(bullet);
    return bullet;
  };

  it('is thrown by the hand at any time, and stands its eight seconds where nothing comes under it', () => {
    const { world, told } = armed();
    const cast: { id: string; skill: string; boosted: boolean; bonus: number }[] = [];
    world.events.on('companion', (event) => cast.push(event));
    expect(world.companionSkillAt(0)).toBe(SKILL);
    expect(world.companionHack).toBeNull();
    expect(world.castCompanion(0, true)).toBe(true);
    expect(world.companionHack).toMatchObject({ taken: 0, max: SKILL.hits, t: HACK_HOLD, dur: HACK_HOLD });
    expect(cast).toMatchObject([{ id: 'nymph', skill: 'hack', boosted: false, bonus: 0 }]);
    expect(told).toMatchObject([{ kind: 'open', x: ARENA_W / 2, y: HACK_Y }]);
    // Nothing flies at anything yet: the domain is a sky held open, not a strike — and her clock
    // is spent all the same.
    expect(world.companionShots.length).toBe(0);
    expect(world.companionHits).toBe(0);
    expect(world.companionChargeAt(0)).toBe(0);
    stepQuiet(world, HACK_HOLD - 0.5);
    expect(world.companionHack?.t).toBeGreaterThan(0);
    stepQuiet(world, 1);
    expect(world.companionHack).toBeNull();
    expect(told.at(-1)).toMatchObject({ kind: 'close', x: ARENA_W / 2, y: HACK_Y });
    expect(world.companionShots.length).toBe(0);
  });

  it('takes what has come under it and what comes under it after — each turned, where it flew, into a light of hers', () => {
    const { world, told } = armed();
    world.castCompanion(0, true);
    const under = shot(world, 120, HACK_Y + 90);
    const coming = shot(world, ARENA_W - 120, HACK_Y - 60);
    step(world, DT);
    // The one already under the line is taken at the first step; the other is still above it.
    expect(under.dead).toBe(true);
    expect(coming.dead).toBe(false);
    expect(world.companionHack?.taken).toBe(1);
    expect(world.companionShots).toHaveLength(1);
    step(world, 0.5);
    expect(coming.dead).toBe(true);
    expect(world.companionHack?.taken).toBe(2);
    expect(told.filter((one) => one.kind === 'take')).toMatchObject([{ x: 120 }, { x: ARENA_W - 120 }]);
    expect(world.companionShots).toHaveLength(2);
    for (const light of world.companionShots) {
      expect(light).toMatchObject({ visual: 'bit', tint: HACK_COLOR, armed: true });
      expect(light.cast.kind).toBe('hack');
    }
    // The domain stands on: two taken of six.
    expect(world.companionHack).not.toBeNull();
  });

  it('sends each back up at the lowest thing standing in its own column, and wears it on landing', () => {
    const { world } = armed();
    const columnX = world.bricks.find((brick) => !brick.dead)!.x;
    const lowest = world.bricks
      .filter((brick) => !brick.dead && brick.x === columnX)
      .reduce((low, brick) => (brick.y > low.y ? brick : low));
    const before = lowest.hp;
    world.castCompanion(0, true);
    shot(world, columnX, HACK_Y + 60);
    step(world, DT);
    expect(world.companionShots).toHaveLength(1);
    expect(world.companionShots[0]!.brick).toBe(lowest);
    // It hangs a breath where the shot stopped — the rewrite — and only then is on its way.
    expect(world.companionHits).toBe(0);
    step(world, 2);
    expect(world.companionShots).toHaveLength(0);
    expect(world.companionHits).toBe(1);
    expect(lowest.hp).toBeLessThan(before);
  });

  it('where its own column stands empty, goes to the lowest in the column nearest it', () => {
    const { world } = armed();
    // One column of the wall taken out whole, and a place in the gap it left: in no column
    // now, and nearer the column that stood on its left.
    const columns = [...new Set(world.bricks.filter((brick) => !brick.dead).map((brick) => brick.x))].sort(
      (a, b) => a - b,
    );
    expect(columns.length).toBeGreaterThan(2);
    for (const brick of world.bricks) if (brick.x === columns[1]) brick.dead = true;
    const left = columns[0]!;
    const right = columns[2]!;
    const live = (x: number) => world.bricks.filter((brick) => !brick.dead && brick.x === x);
    const lo = Math.max(...live(left).map((brick) => brick.x + brick.w / 2)) + 2;
    const hi = Math.min(...live(right).map((brick) => brick.x - brick.w / 2)) - 2;
    expect(hi).toBeGreaterThan(lo);
    const x = lo + (hi - lo) * 0.25;
    expect(world.bricks.every((brick) => brick.dead || Math.abs(brick.x - x) > brick.w / 2)).toBe(true);
    const lowest = live(left).reduce((low, brick) => (brick.y > low.y ? brick : low));
    world.castCompanion(0, true);
    shot(world, x, HACK_Y + 60);
    step(world, DT);
    expect(world.companionShots).toHaveLength(1);
    expect(world.companionShots[0]!.brick).toBe(lowest);
  });

  it('where nothing stands at all, is only a light going out at the top — one that strikes nothing', () => {
    const { world } = armed();
    world.bricks.length = 0;
    shot(world, 300, HACK_Y + 40);
    // Thrown by the hand it is worth the sky whatever stands; what it takes has nothing to go to.
    expect(world.castCompanion(0, true)).toBe(true);
    expect(world.companionHack?.taken).toBe(1);
    expect(world.companionShots).toHaveLength(1);
    expect(world.companionShots[0]).toMatchObject({ armed: false, brick: null, disc: null });
    expect(world.companionShots[0]!.place).toEqual({ x: 300, y: WALL + 14 });
  });

  it('leaves what is on its way up, and what was made of a stolen ball', () => {
    const { world, told } = armed();
    world.castCompanion(0, true);
    const rising = shot(world, 200, HACK_Y + 80, -240);
    const stolen = shot(world, 420, HACK_Y + 80);
    stolen.stolen = true;
    step(world, 0.1);
    expect(rising.dead).toBe(false);
    expect(stolen.dead).toBe(false);
    expect(world.companionHack).toMatchObject({ taken: 0 });
    expect(told.filter((one) => one.kind === 'take')).toHaveLength(0);
    expect(world.companionShots).toHaveLength(0);
  });

  it('takes no more than her cap, and is gone with the last: what falls after that is still coming', () => {
    const { world, told } = armed();
    world.castCompanion(0, true);
    const falling = Array.from({ length: SKILL.hits + 2 }, (_, at) =>
      shot(world, 60 + at * 50, HACK_Y + 40 + at),
    );
    step(world, DT);
    expect(world.companionHack).toBeNull();
    expect(told.filter((one) => one.kind === 'take')).toHaveLength(SKILL.hits);
    expect(told.filter((one) => one.kind === 'close')).toHaveLength(1);
    expect(falling.filter((one) => one.dead)).toHaveLength(SKILL.hits);
    expect(world.companionShots).toHaveLength(SKILL.hits);
    // Out with its last, the line takes nothing more.
    const after = shot(world, ARENA_W - 30, HACK_Y + 40);
    step(world, 0.2);
    expect(after.dead).toBe(false);
  });

  it('opens with more to take inside a window, as every cast lands harder there', () => {
    const world = makeWorld([HACK]);
    startPlaying(world);
    wind(world);
    openWindow(world);
    expect(world.castCompanion(0, true)).toBe(true);
    expect(world.companionHack).toMatchObject({ taken: 0, max: Math.round(SKILL.hits * 1.5) });
  });

  it('on her own she waits for a shot on its way down, and opens at once — in time to take the very shot', () => {
    const { world, told } = armed({ id: 'nymph', auto: true, skill: 'hack' });
    // A clear sky: her clock is full and her badge says she waits, however long she holds it.
    stepQuiet(world, AUTO_HOLD + 2);
    expect(world.companionWaitingAt(0)).toBe(true);
    expect(world.companionCasts).toBe(0);
    // One on its way down — far from where the paddle stands, so it will get past it — and the
    // domain opens at once, not after the hold a striker keeps...
    const full = world.hp;
    shot(world, ARENA_W - 30, 300);
    step(world, 3 * DT);
    expect(world.companionCasts).toBe(1);
    expect(world.companionHack).toMatchObject({ taken: 0 });
    // ...and standing in time to take the very shot it was opened for: the shot never gets past
    // the paddle, and the shield never feels it.
    step(world, 2);
    expect(told.filter((one) => one.kind === 'take')).toHaveLength(1);
    expect(world.companionHack).toMatchObject({ taken: 1 });
    expect(world.hp).toBe(full);
  });

  it('is a striker on herself: on her own field, half of what it sends back is turned away', () => {
    const hers = makeWorld([HACK], {
      level: COMPANION_MAP.nymph!.home,
      character: true,
      durable: false,
    });
    startPlaying(hers);
    expect(hers.character?.def.id).toBe('nymph');
    expect(hers.companionFactor('nymph')).toBe(0.5);
  });
});

describe("伊卡洛斯's Aegis across the line", () => {
  const AEGIS = { id: 'ikaros', auto: false, skill: 'aegis' } as CompanionPick;
  const SKILL = COMPANION_MAP.ikaros!.skills.find((skill) => skill.kind === 'aegis')!;

  it('is the same wall in her own panels: raised by the hand, it takes shots at the line', () => {
    const world = makeWorld([AEGIS]);
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    const told: { kind: string; look?: string }[] = [];
    world.events.on('ward', (event) => told.push(event));
    expect(world.companionSkillAt(0)).toBe(SKILL);
    expect(world.castCompanion(0, true)).toBe(true);
    expect(world.playerWard).toMatchObject({ faces: SKILL.hits, max: SKILL.hits, look: 'hexa' });
    expect(told[0]).toMatchObject({ kind: 'raise', side: 'player', look: 'hexa' });
    const full = world.hp;
    world.bullets.push({ id: allocId(), x: 120, y: 300, vx: 0, vy: 300, r: 7, dead: false });
    step(world, 2.5);
    expect(world.bullets.filter((shot) => !shot.dead)).toHaveLength(0);
    expect(world.hp).toBe(full);
    expect(world.playerWard?.faces).toBe(SKILL.hits - 1);
    expect(world.companionHits).toBe(0);
    // Gone with its time where nothing spends the rest of it.
    step(world, WARD_HOLD);
    expect(world.playerWard).toBeNull();
    expect(told.at(-1)).toMatchObject({ kind: 'fade', side: 'player', look: 'hexa' });
  });

  it('is no striker on herself: nothing is halved', () => {
    const hers = makeWorld([AEGIS], {
      level: COMPANION_MAP.ikaros!.home,
      character: true,
      durable: false,
    });
    startPlaying(hers);
    expect(hers.character?.def.id).toBe('ikaros');
    expect(hers.companionFactor('ikaros')).toBe(1);
  });
});

describe("卡奥斯's chimera for the player", () => {
  const CHIMERA = { id: 'chaos', auto: false, skill: 'chimera' } as CompanionPick;
  const SKILL = COMPANION_MAP.chaos!.skills.find((skill) => skill.kind === 'chimera')!;

  function armed(): { world: World; told: { kind: string }[] } {
    const world = makeWorld([CHIMERA]);
    startPlaying(world);
    for (const ball of world.balls) world.voidBall(ball);
    wind(world);
    const told: { kind: string }[] = [];
    world.events.on('chimera', (event) => told.push(event));
    return { world, told };
  }

  it('blooms where her falling shots crowd, after a beat in the air', () => {
    const { world, told } = armed();
    // A pair of hers falls together, and a loner elsewhere: the pair is where the embers go.
    world.bullets.push(
      { id: allocId(), x: 200, y: 500, vx: 0, vy: 60, r: 7, dead: false },
      { id: allocId(), x: 220, y: 560, vx: 0, vy: 60, r: 7, dead: false },
      { id: allocId(), x: 560, y: 380, vx: 0, vy: 60, r: 7, dead: false },
    );
    expect(world.companionSkillAt(0)).toBe(SKILL);
    expect(world.castCompanion(0, true)).toBe(true);
    step(world, DT);
    // Not yet: the fireball itself is in the air, no patch burning.
    expect(world.companionChimeras).toHaveLength(0);
    expect(world.companionShots.length).toBe(1);
    step(world, 2.5);
    expect(world.companionChimeras).toHaveLength(1);
    const patch = world.companionChimeras[0]!;
    expect(patch.x).toBeLessThan(400);
    expect(told).toMatchObject([{ kind: 'bloom' }]);
    // The embers hold the reach: the pair that chose the place is swept out of the sky.
    step(world, CHIMERA_TICK + DT);
    expect(world.bullets.filter((shot) => shot.x < 400 && !shot.dead)).toHaveLength(0);
  });

  it('sweeps the sky about it and strikes the lowest in reach, no more than her cap', () => {
    const { world, told } = armed();
    // The field's very bottom brick is what every beat's strike takes first — the strikes go to
    // the lowest thing in the embers' reach — so the column under it is where the bloom is thrown.
    const bottom = world.bricks
      .filter((brick) => !brick.dead)
      .reduce((low, brick) => (brick.y > low.y ? brick : low));
    const columnX = bottom.x;
    const before = bottom.hp;
    const hits = world.companionHits;
    world.bullets.push(
      { id: allocId(), x: columnX - 20, y: bottom.y + 60, vx: 0, vy: 200, r: 7, dead: false },
      { id: allocId(), x: columnX + 20, y: bottom.y + 120, vx: 0, vy: 200, r: 7, dead: false },
    );
    expect(world.castCompanion(0, true)).toBe(true);
    step(world, 2.5);
    expect(world.companionChimeras).toHaveLength(1);
    const patch = world.companionChimeras[0]!;
    expect(Math.abs(patch.x - columnX)).toBeLessThan(140);
    // Over the burn the bottom brick is struck up to the cap, then the patch goes out.
    step(world, CHIMERA_HOLD + 0.4);
    expect(bottom.hp).toBeLessThan(before);
    expect(world.companionHits - hits).toBe(SKILL.hits);
    expect(told.filter((one) => one.kind === 'fade')).toHaveLength(1);
    expect(world.companionChimeras).toHaveLength(0);
  });
});
