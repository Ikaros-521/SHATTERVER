import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { AEGIS_Y, ARENA_W, MAX_BULLETS, PADDLE_H, PADDLE_W, PADDLE_Y } from '../src/game/config';
import { INFERNO_BURST, INFERNO_RADIUS } from '../src/game/bossShots';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import type { CharacterAttack } from '../src/game/character';
import { CHAOS } from '../src/game/chaos';
import { makeBall, type Bullet } from '../src/game/entities';
import { World, type WorldEvents } from '../src/game/world';

/**
 * The two attacks 卡奥斯 makes with her wings themselves, as the game plays them: the wing thrust
 * (`lance`) — a lane told of where the paddle stood and struck once — and the great fireball
 * (`inferno`) — her wings folding in on one enormous ball, let go to come down the field and go
 * off. Both are met by the paddle the way anything that comes down is met: the shot the paddle
 * touches is stopped, and stops for nothing.
 *
 * What she keeps in her table for them is `chaos.test.ts`; the patterns on their own are
 * `boss-patterns.test.ts`.
 */

const DT = 1 / 60;
/** A lane's telling, as the pattern lays it (`bossShots.ts`). */
const LANCE_TELL = 0.8;
const LANE_STEP = 0.18;

/** 卡奥斯 stood on her own level, her wheel in the test's hand, the paddle in it too, and nothing else on the field. */
function herFight(phase = 1, bot = false): World {
  const rng = new RNG(11);
  const world = new World(createRun('campaign', 11), buildLevel(50, rng), rng.fork(), {
    bot,
    character: true,
  });
  play(world);
  const her = world.character!;
  expect(her.def.id).toBe('chaos');
  her.state.phase = phase;
  // A fight that will not end under the test: the player too tough to lose, and no ball in flight.
  (world as { maxHp: number }).maxHp = 99;
  world.hp = 99;
  for (const ball of world.balls) ball.docked = true;
  return world;
}

function play(world: World): void {
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  expect(world.state).toBe('playing');
}

/** Winds her wheel to her attack of a kind in a phase, and makes it due now. */
function windTo(world: World, kind: CharacterAttack['kind'], phase = 1): void {
  const her = world.character!;
  const at = CHAOS.attacks.findIndex((attack) => attack.kind === kind && (attack.phase ?? 1) === phase);
  expect(at, `${kind} is hers in phase ${phase}`).toBeGreaterThanOrEqual(0);
  her.attackAt = at;
  her.attackCd = 0;
}

/** The paddle stands at `x`, and wants to stay there. */
function stand(world: World, x: number): void {
  world.input.x = x;
  world.paddle.x = x;
  world.paddle.targetX = x;
}

function step(world: World, seconds: number): void {
  for (let t = 0; t < seconds - 1e-9; t += DT) world.update(DT);
}

/** Steps until `done` reads true, and says how long it took from there to there. */
function until(world: World, done: () => boolean, limit = 8): number {
  let t = 0;
  while (!done() && t < limit - 1e-9) {
    world.update(DT);
    t += DT;
  }
  expect(done(), 'it came to pass').toBe(true);
  return t;
}

/** Lays one of her shots on the field by hand, standing still where it is put. */
function lay(world: World, x: number, over: Partial<Bullet> = {}): Bullet {
  const shot: Bullet = {
    id: 900_000 + world.bullets.length,
    x,
    y: 880,
    vx: 0,
    vy: 0,
    r: 8,
    dead: false,
    ...over,
  };
  world.bullets.push(shot);
  return shot;
}

/** Casts the great fireball in her third phase and sees the gathering out: the ball has left her, and nothing else will. */
function letGo(): { world: World; ball: Bullet } {
  const world = herFight(3);
  stand(world, ARENA_W / 2);
  windTo(world, 'inferno', 3);
  world.update(DT);
  // Her next is held off for the rest of the test: nothing is on the field but the ball.
  world.character!.attackCd = 99;
  until(world, () => world.bullets.some((shot) => shot.burst !== undefined));
  const ball = world.bullets.find((shot) => shot.burst !== undefined)!;
  return { world, ball };
}

describe('the wing thrust, through the world', () => {
  it('lights one lane where the paddle stood, holds it lit for most of a second, and throws nothing', () => {
    const world = herFight(1);
    stand(world, 300);
    windTo(world, 'lance');
    const told: number[] = [];
    world.events.on('charge', (event) => told.push(event.seconds));
    world.update(DT);
    const lit = world.beams();
    expect(lit).toHaveLength(1);
    expect(lit[0]!.form).toBe('lance');
    expect(lit[0]!.x).toBeCloseTo(300, 5);
    expect(lit[0]!.whole).toBeCloseTo(LANCE_TELL, 5);
    // The lane lighting is sounded like any wind-up: what is about to fall is told of.
    expect(told).toEqual([LANCE_TELL]);
    // Nothing of it is thrown, up to the stroke: it is her wings, and not a shot.
    step(world, LANCE_TELL - 0.1);
    expect(world.beams()).toHaveLength(1);
    expect(world.bullets).toHaveLength(0);
  });

  it('is met like any strike: the paddle holding the lane blocks the stroke and pays nothing', () => {
    const world = herFight(1);
    stand(world, 300);
    windTo(world, 'lance');
    const seen: WorldEvents['beam'][] = [];
    world.events.on('beam', (event) => seen.push(event));
    step(world, LANCE_TELL + 0.2);
    expect(world.beams()).toHaveLength(0);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.form).toBe('lance');
    expect(seen[0]!.blocked).toBe(true);
    expect(seen[0]!.x).toBeCloseTo(300, 5);
    expect(world.hp).toBe(99);
    // A stroke, not a shot: nothing was ever on the field, and nothing is now.
    expect(world.bullets).toHaveLength(0);
  });

  it('says where the ends of her wings stood as it struck — on either side of her, above the field', () => {
    const world = herFight(1);
    stand(world, ARENA_W / 2);
    windTo(world, 'lance');
    const seen: WorldEvents['beam'][] = [];
    world.events.on('beam', (event) => seen.push(event));
    step(world, LANCE_TELL + 0.2);
    const tips = seen[0]!.tips;
    expect(tips, 'she has wings standing to both sides of her').not.toBeNull();
    const her = world.character!.state.x;
    expect(tips!.left.x).toBeLessThan(her);
    expect(tips!.right.x).toBeGreaterThan(her);
    // Wider than the paddle could ever stretch: the ends of wings, and not her sides.
    expect(tips!.right.x - tips!.left.x).toBeGreaterThan(PADDLE_W);
    for (const end of [tips!.left, tips!.right]) expect(end.y).toBeLessThan(600);
  });

  it('costs what anything past the paddle costs when it lands where no paddle holds the lane — and never follows the paddle there', () => {
    const world = herFight(1);
    stand(world, 300);
    windTo(world, 'lance');
    world.update(DT);
    expect(world.beams()).toHaveLength(1);
    // The lane was lit where the paddle stood, and stays: a paddle that reads it as something to
    // step out of is clear of it by the stroke.
    stand(world, 600);
    step(world, 0.4);
    expect(world.beams()[0]!.x).toBeCloseTo(300, 5);
    step(world, LANCE_TELL);
    expect(world.hp).toBe(98);
  });

  it('from her third phase opens from one lane to a fan of three, each told of in its turn, and is held like the laser\u2019s: the soonest lane held is the volley met, and none held is one shield', () => {
    // Where the paddle stands, and the three lanes laid about it; then, for each place the paddle
    // might take by the stroke: what each lane reads, and what the volley costs in all.
    const home = ARENA_W / 2;
    const cases: [held: number, paid: number, blocked: boolean[]][] = [
      [home - 230, 0, [true, false, false]],
      [home, 1, [false, true, false]],
      [home + 230, 1, [false, false, true]],
      // Clear of every lane: the first to strike lands where no paddle holds it, and costs once.
      [home - 115, 1, [false, false, false]],
    ];
    for (const [held, paid, blocked] of cases) {
      const world = herFight(3);
      stand(world, home);
      windTo(world, 'lance', 3);
      world.update(DT);
      const lit = world.beams();
      expect(
        lit.map((lane) => Math.round(lane.x)),
        `paddle at ${held}`,
      ).toEqual([home - 230, home, home + 230]);
      for (const [at, lane] of lit.entries())
        expect(lane.whole, `lane ${at}`).toBeCloseTo(LANCE_TELL + at * LANE_STEP, 5);
      const seen: boolean[] = [];
      world.events.on('beam', (event) => seen.push(event.blocked ?? false));
      stand(world, held);
      step(world, LANCE_TELL + 2 * LANE_STEP + 0.2);
      expect(seen, `paddle at ${held}`).toEqual(blocked);
      expect(world.hp, `paddle at ${held}`).toBe(99 - paid);
      expect(world.bullets).toHaveLength(0);
    }
  });

  it('is lit over a full field: a lane is no shot, and needs no room among them', () => {
    const world = herFight(1);
    for (let i = 0; i < MAX_BULLETS; i++) lay(world, 60 + (i % 9) * 70, { y: 120 + Math.floor(i / 9) * 50 });
    expect(world.bullets).toHaveLength(MAX_BULLETS);
    stand(world, 300);
    windTo(world, 'lance');
    world.update(DT);
    expect(world.beams()).toHaveLength(1);
    expect(world.bullets).toHaveLength(MAX_BULLETS);
  });
});

describe('the great fireball, through the world', () => {
  it('is told of first — her wings gathering it for over a second — and leaves her as one enormous ball, its cry said as it goes', () => {
    const world = herFight(3);
    stand(world, ARENA_W / 2);
    const lines: string[] = [];
    world.events.on('character', (event) => {
      if (event.kind === 'line' && event.moment) lines.push(event.moment);
    });
    windTo(world, 'inferno', 3);
    world.update(DT);
    const gathering = world.charges();
    expect(gathering).toHaveLength(1);
    expect(gathering[0]!.form).toBe('converge');
    expect(gathering[0]!.whole).toBeCloseTo(1.1, 5);
    // At the middle of her — where her wings fold in on it — and not off one part's edge.
    expect(gathering[0]!.x).toBeCloseTo(world.character!.state.x, 5);
    expect(world.bullets).toHaveLength(0);
    expect(lines).toEqual(['skillInferno']);
    world.character!.attackCd = 99;
    const left = until(world, () => world.bullets.length > 0);
    // Not before its gathering closes.
    expect(left).toBeGreaterThanOrEqual(1.1 - 2 * DT);
    expect(world.charges()).toHaveLength(0);
    const ball = world.bullets[0]!;
    // Nearly a paddle's width across — read at once as the one shot on the field meant to be met.
    expect(ball.big).toBe(true);
    expect(ball.r).toBe(INFERNO_RADIUS);
    expect(ball.burst).toBe(INFERNO_BURST);
    expect(ball.visual).toBe('inferno');
    // It names her, its pattern and the cry the fight announced — the hit log reads that name.
    expect(ball.origin).toEqual({ boss: 'chaos', move: 'inferno', skill: 'skillInferno' });
    // It leaves her from where it was seen to gather, and down the field, at where the paddle
    // stands as it leaves her.
    expect(Math.abs(ball.x - world.character!.state.x)).toBeLessThan(6);
    expect(ball.vy).toBeGreaterThan(0);
    expect(Math.abs(ball.vx)).toBeLessThan(ball.vy / 4);
  });

  it('comes down slow, hangs off her for a beat, and then plunges', () => {
    const { world, ball } = letGo();
    // Nobody under it: the paddle well clear, so the ball is left to run its whole course.
    stand(world, 100);
    const fell: WorldEvents['explode'][] = [];
    world.events.on('explode', (event) => fell.push(event));
    let early = 0;
    let hung = 0;
    let late = 0;
    let flight = 0;
    for (; fell.length === 0 && flight < 8; flight += DT) {
      world.update(DT);
      if (fell.length > 0) break;
      const pace = Math.hypot(ball.vx, ball.vy);
      if (flight < 0.15) early = Math.max(early, pace);
      else if (flight > 0.3 && flight < 0.55) hung = Math.max(hung, pace);
      late = pace;
    }
    expect(fell).toHaveLength(1);
    // About twice its telling on the wing: a thing to watch coming, and never a snap.
    expect(flight).toBeGreaterThan(1.6);
    expect(flight).toBeLessThan(3);
    expect(early).toBeGreaterThan(120);
    expect(early).toBeLessThan(180);
    // Off her it carries no faster than it left her...
    expect(hung).toBeCloseTo(early, 5);
    // ...and comes down the last of its way at nearly twice that.
    expect(late).toBeGreaterThan(240);
  });

  it('is met by the paddle: held under the ball, it goes off on the paddle and costs nothing', () => {
    const { world } = letGo();
    const fell: WorldEvents['explode'][] = [];
    world.events.on('explode', (event) => fell.push(event));
    until(world, () => fell.length > 0);
    expect(fell).toHaveLength(1);
    expect(fell[0]!.kind).toBe('inferno');
    expect(fell[0]!.radius).toBe(INFERNO_BURST);
    expect(fell[0]!.blocked).toBe(true);
    // On the paddle, where its edge met the paddle's top — not a step past it.
    expect(fell[0]!.y).toBeLessThan(AEGIS_Y);
    expect(fell[0]!.y).toBeGreaterThan(PADDLE_Y - PADDLE_H / 2 - INFERNO_RADIUS - 6);
    expect(world.hp).toBe(99);
    expect(world.bullets.some((shot) => shot.burst !== undefined && !shot.dead)).toBe(false);
  });

  it('come down where no paddle holds it, it goes off over the paddle\u2019s line: the reach is the field\u2019s own, and any paddle on it pays once', () => {
    // The ball answers the place the paddle stood as it left her (`letGo` parks it mid-field), and
    // how far the paddle has moved off it by the time it comes down. The burst is grown to the
    // field's own width, so there is no standing clear of it any more: the one answer is the
    // hold, and every aside here is inside the blast.
    const home = ARENA_W / 2;
    const cases: [aside: number, paid: number][] = [
      [160, 1],
      [200, 1],
      [300, 1],
    ];
    for (const [aside, paid] of cases) {
      const { world } = letGo();
      const fell: WorldEvents['explode'][] = [];
      world.events.on('explode', (event) => fell.push(event));
      stand(world, home + aside);
      until(world, () => fell.length > 0);
      expect(fell, `paddle ${aside} aside`).toHaveLength(1);
      expect(fell[0]!.kind, `paddle ${aside} aside`).toBe('inferno');
      expect(fell[0]!.radius, `paddle ${aside} aside`).toBe(INFERNO_BURST);
      expect(fell[0]!.blocked ?? false, `paddle ${aside} aside`).toBe(false);
      // At the place it was stopped: its own width above the paddle's line, where its edge first
      // reaches the line behind the paddle — and over where the paddle stood.
      expect(fell[0]!.y, `paddle ${aside} aside`).toBeGreaterThan(AEGIS_Y - INFERNO_RADIUS - 1);
      expect(fell[0]!.y, `paddle ${aside} aside`).toBeLessThanOrEqual(AEGIS_Y);
      expect(Math.abs(fell[0]!.x - home), `paddle ${aside} aside`).toBeLessThan(2);
      expect(world.hp, `paddle ${aside} aside`).toBe(99 - paid);
    }
  });

  it('held, it takes her shots across the field with it — hers only, and a stolen ball is not hers to burn — and costs nothing', () => {
    const { world, ball } = letGo();
    until(world, () => ball.y > 700);
    const x = ball.x;
    const near = [lay(world, x - 150), lay(world, x + 150), lay(world, 40), lay(world, 690)];
    // A shot of hers made of a stolen ball is the player's ball waiting to be taken back.
    const stolen = lay(world, x + 110, { stolen: true });
    const fell: WorldEvents['explode'][] = [];
    world.events.on('explode', (event) => fell.push(event));
    until(world, () => fell.length > 0);
    expect(fell[0]!.blocked).toBe(true);
    expect(
      near.every((shot) => shot.dead),
      'her shots within the burst are taken',
    ).toBe(true);
    expect(stolen.dead, 'a stolen ball is not hers to burn').toBe(false);
    expect(world.hp).toBe(99);
  });

  it('the blast takes the player\u2019s balls with it, down to the same core the standing strikes spare', () => {
    const { world, ball } = letGo();
    // The world's own balls sit out of this: the floor is counted against what the test brings,
    // so it stays deterministic whatever the level opened with.
    for (const ball of world.balls) {
      ball.voided = true;
      ball.alive = false;
      ball.docked = false;
    }
    until(world, () => ball.y > 780);
    // Laid low, a breath before the ball comes down on the paddle (`letGo` holds the paddle at
    // its mark): the burst reaches every one of them, and none has the time to leave it.
    const inside = [
      makeBall({
        x: ball.x - 300,
        y: 812,
        angle: -Math.PI / 2,
        speed: 400,
        radius: 7,
        mult: 1,
        child: false,
      }),
      makeBall({
        x: ball.x + 300,
        y: 812,
        angle: -Math.PI / 2,
        speed: 400,
        radius: 7,
        mult: 1,
        child: false,
      }),
      makeBall({
        x: ball.x - 150,
        y: 792,
        angle: -Math.PI / 2,
        speed: 400,
        radius: 7,
        mult: 1,
        child: false,
      }),
      makeBall({
        x: ball.x + 240,
        y: 792,
        angle: -Math.PI / 2,
        speed: 400,
        radius: 7,
        mult: 1,
        child: false,
      }),
    ];
    world.balls.push(...inside);
    const fell: WorldEvents['explode'][] = [];
    world.events.on('explode', (event) => fell.push(event));
    until(world, () => fell.length > 0);
    expect(fell[0]!.radius).toBe(INFERNO_BURST);
    expect(fell[0]!.blocked ?? false).toBe(true);
    // Down to the core of two: two of the four are gone where they flew, each back on the
    // paddle in a breath, and two balls are always still in the air.
    const taken = inside.filter((gone) => !gone.alive);
    expect(taken.length).toBe(2);
    for (const gone of taken) expect(gone.respawnT).toBeGreaterThan(0);
    expect(world.balls.filter((b) => b.alive && !b.child && !b.ghost).length).toBe(2);
    expect(inside.filter((gone) => gone.alive).length).toBe(2);
  });
  it('slipping past the paddle, it is taken by the Aegis line behind it as held: it goes off there, for nothing', () => {
    const { world } = letGo();
    world.activateBuff('aegis');
    expect(world.live.aegis).toBe(true);
    stand(world, ARENA_W / 2 - 200);
    const fell: WorldEvents['explode'][] = [];
    world.events.on('explode', (event) => fell.push(event));
    until(world, () => fell.length > 0);
    expect(fell[0]!.kind).toBe('inferno');
    expect(fell[0]!.blocked).toBe(true);
    // Where the line took it: its edge on the line behind the paddle.
    expect(fell[0]!.y).toBeGreaterThan(AEGIS_Y - INFERNO_RADIUS - 1);
    expect(fell[0]!.y).toBeLessThanOrEqual(AEGIS_Y);
    expect(world.hp).toBe(99);
  });

  it('is never lost to a full field: the cry has named it', () => {
    const world = herFight(3);
    for (let i = 0; i < MAX_BULLETS; i++) lay(world, 60 + (i % 9) * 70, { y: 120 + Math.floor(i / 9) * 50 });
    expect(world.bullets).toHaveLength(MAX_BULLETS);
    stand(world, ARENA_W / 2);
    windTo(world, 'inferno', 3);
    world.update(DT);
    world.character!.attackCd = 99;
    until(world, () => world.bullets.some((shot) => shot.burst !== undefined));
    expect(world.bullets).toHaveLength(MAX_BULLETS + 1);
  });

  it('has the field to itself: from the moment the ball leaves her to the moment it comes down, nothing else of hers is told of or thrown — however quick she has grown', () => {
    for (const rate of [1, 1.5]) {
      const world = herFight(3);
      world.character!.rate = rate;
      stand(world, ARENA_W / 2);
      const fell: WorldEvents['explode'][] = [];
      world.events.on('explode', (event) => fell.push(event));
      windTo(world, 'inferno', 3);
      world.update(DT);
      until(world, () => world.bullets.length > 0);
      // What follows her in the round is the stroke of three lanes: told of while the ball was
      // still on its way, it would be laid about the paddle holding under it — which could keep
      // the ball or the lanes, and never both.
      let elsewhere = false;
      for (let t = 0; fell.length === 0 && t < 8; t += DT) {
        world.update(DT);
        if (
          fell.length === 0 &&
          (world.beams().length > 0 || world.bullets.length > 1 || world.charges().length > 0)
        )
          elsewhere = true;
      }
      expect(fell, `rate ${rate}`).toHaveLength(1);
      expect(
        elsewhere,
        `rate ${rate}: nothing else was told of or thrown while the ball was on its way`,
      ).toBe(false);
      // And with the ball down, the round goes on: the stroke follows within a breath.
      const waited = until(world, () => world.beams().length > 0, 3);
      expect(waited, `rate ${rate}`).toBeLessThan(1);
      expect(world.beams(), `rate ${rate}`).toHaveLength(3);
    }
  });

  it('is met by the bot, as it meets anything that comes down: it holds under the ball, and the ball costs it nothing', () => {
    const world = herFight(3, true);
    windTo(world, 'inferno', 3);
    world.update(DT);
    world.character!.attackCd = 99;
    const fell: WorldEvents['explode'][] = [];
    world.events.on('explode', (event) => fell.push(event));
    until(world, () => fell.length > 0);
    expect(fell).toHaveLength(1);
    expect(fell[0]!.kind).toBe('inferno');
    expect(fell[0]!.blocked).toBe(true);
    expect(world.hp).toBe(99);
  });

  it('flies through balls: nothing on the field breaks it on the way — the paddle alone sets it off', () => {
    const { world, ball } = letGo();
    // A ball put right on the fireball's course, the way a multiball field is full of them. Balls
    // shred ordinary shots on crossing — this one they fly through.
    world.balls.push(
      makeBall({ x: ball.x, y: 760, angle: -Math.PI / 2, speed: 300, radius: 7, mult: 1, child: false }),
    );
    const fell: WorldEvents['explode'][] = [];
    world.events.on('explode', (event) => fell.push(event));
    // Past the crossing and short of the paddle: still on the field, and nothing has gone off.
    until(world, () => ball.y > 700);
    expect(fell).toHaveLength(0);
    expect(
      world.bullets.some((shot) => shot.burst !== undefined && !shot.dead),
      'it survives the crossing',
    ).toBe(true);
  });
});
