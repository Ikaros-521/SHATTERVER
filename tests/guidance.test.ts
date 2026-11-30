import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { angleDelta, clamp } from '../src/core/math';
import { ARENA_W, BALL_ANTI_STALL, BALL_DRY_NUDGE, BALL_RADIUS, BALL_SPEED, PADDLE_Y, WALL } from '../src/game/config';
import { makeBall, makeBrick, type Ball, type Brick } from '../src/game/entities';
import {
  ANTI_STALL_TURN,
  guide,
  isGuided,
  pickTarget,
  routeTo,
  turnToward,
  type BossAim,
  type Route,
} from '../src/game/guidance';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { computeStats } from '../src/game/upgrades/stats';
import { World } from '../src/game/world';

const DT = 1 / 60;
const UP = -Math.PI / 2;
/** Guidance 1: the widest turning circle the upgrade ever gives a ball. */
const WIDE = 2.4;
const ROUTE: Route = { x: 0, y: 0, path: 0, reachable: false, bank: false };

function ballAt(x: number, y: number, angle: number): Ball {
  return makeBall({ x, y, angle, speed: BALL_SPEED, radius: BALL_RADIUS, mult: 1 });
}

function brickAt(x: number, y: number): Brick {
  const brick = makeBrick({ col: 0, row: 0, type: 'normal', hp: 1, color: 0x27e0ff, seed: 0 });
  brick.baseX = x;
  brick.baseY = y;
  brick.x = x;
  brick.y = y;
  return brick;
}

const headingOf = (ball: Ball): number => Math.atan2(ball.vy, ball.vx);

/** Flies a ball towards a point exactly as the guidance steers, one pixel at a time. Returns the distance covered. */
function flyTowards(ball: Ball, turn: number, tx: number, ty: number): number {
  let path = 0;
  for (let i = 0; i < 4000 && Math.hypot(tx - ball.x, ty - ball.y) > 1; i++) {
    turnToward(ball, tx, ty, turn / ball.speed);
    ball.x += ball.vx / ball.speed;
    ball.y += ball.vy / ball.speed;
    path++;
  }
  return path;
}

/** Flies a route the way the game would: steered at the aim point, rebounded off the walls, on to the brick. */
function flyRoute(ball: Ball, turn: number, aimX: number, aimY: number, brick: Brick): number {
  const edge = WALL + ball.radius;
  const right = ARENA_W - edge;
  let x = ball.x;
  let y = ball.y;
  let heading = headingOf(ball);
  let path = 0;
  for (let i = 0; i < 4000 && Math.hypot(brick.x - x, brick.y - y) > 1; i++) {
    const maxTurn = turn / ball.speed;
    heading += clamp(angleDelta(heading, Math.atan2(aimY - y, aimX - x)), -maxTurn, maxTurn);
    x += Math.cos(heading);
    y += Math.sin(heading);
    path++;
    // A rebound leaves the ball on the mirrored line, which runs through the brick itself.
    if (x >= right || x <= edge) {
      x = clamp(x, edge, right);
      heading = Math.PI - heading;
      aimX = brick.x;
      aimY = brick.y;
    } else if (y <= edge) {
      y = edge;
      heading = -heading;
      aimX = brick.x;
      aimY = brick.y;
    }
  }
  return path;
}

describe('guidance: routes', () => {
  it('measures a head-on route as the path the steering actually flies', () => {
    // [angle off the heading, distance]: from dead ahead to almost beside the ball.
    const cases: [number, number][] = [
      [0, 600],
      [0.3, 500],
      [0.8, 450],
      [1.2, 300],
    ];
    for (const [bearing, dist] of cases) {
      const x = 360 + dist * Math.sin(bearing);
      const y = 800 - dist * Math.cos(bearing);
      const brick = brickAt(x, y);
      routeTo(ballAt(360, 800, UP), 4.8, brick, ROUTE);
      expect(ROUTE.bank, `bearing ${bearing}`).toBe(false);
      expect(ROUTE.reachable, `bearing ${bearing}`).toBe(true);
      const flown = flyTowards(ballAt(360, 800, UP), 4.8, x, y);
      expect(Math.abs(flown - ROUTE.path) / ROUTE.path, `bearing ${bearing}`).toBeLessThan(0.01);
    }

    // Dead behind, off every wall: a U-turn and more, because one way of turning does all the work.
    const radius = BALL_SPEED / 7;
    routeTo(ballAt(400, 480, 0), 7, brickAt(300, 480), ROUTE);
    expect(ROUTE.bank).toBe(false);
    expect(ROUTE.path).toBeCloseTo(radius * 1.5 * Math.PI + 100, 6);
    const flown = flyTowards(ballAt(400, 480, 0), 7, 300, 480);
    expect(Math.abs(flown - ROUTE.path) / ROUTE.path).toBeLessThan(0.01);
  });

  it('never claims a head-on route to a brick inside its turning circle', () => {
    // 250 px to the side at Guidance 1: the turning circle is 292 px wide, so lining up would need a loop.
    const brick = brickAt(610, 500);
    const ball = ballAt(360, 500, UP);
    expect(250).toBeLessThan((2 * BALL_SPEED) / WIDE);
    routeTo(ball, WIDE, brick, ROUTE);
    expect(ROUTE.bank || !ROUTE.reachable).toBe(true);
  });

  it('ranks a brick it has to loop around behind every brick it can line up on', () => {
    // Near the ceiling and heading down, with nothing to rebound off usefully.
    const loop = brickAt(460, 60);
    const linedUp = brickAt(360, 14 + BALL_RADIUS + 300);
    routeTo(ballAt(360, 100, UP + Math.PI), ANTI_STALL_TURN, loop, ROUTE);
    expect(ROUTE.reachable).toBe(false);
    const loopPath = ROUTE.path;
    routeTo(ballAt(360, 100, UP + Math.PI), ANTI_STALL_TURN, linedUp, ROUTE);
    expect(ROUTE.reachable).toBe(true);
    expect(ROUTE.path).toBeLessThan(loopPath);
  });

  it('measures a wall rebound as the path actually flown', () => {
    // Heading for the brick's mirror image; the wall turns the heading onto the brick itself.
    const cases: { ball: Ball; brick: Brick; wall: 'left' | 'right' | 'top' }[] = [
      // Lined up well before the wall.
      { ball: ballAt(600, 600, -Math.PI / 6), brick: brickAt(400, 300), wall: 'right' },
      { ball: ballAt(120, 600, (-Math.PI * 5) / 6), brick: brickAt(320, 300), wall: 'left' },
      // The wall arrives while the ball is still turning.
      { ball: ballAt(310, 873, UP), brick: brickAt(560, 640), wall: 'right' },
      { ball: ballAt(360, 300, UP), brick: brickAt(420, 360), wall: 'top' },
    ];
    for (const { ball, brick, wall } of cases) {
      routeTo(ball, WIDE, brick, ROUTE);
      expect(ROUTE.bank, wall).toBe(true);
      expect(ROUTE.reachable, wall).toBe(true);
      if (wall === 'top') expect(ROUTE.y).toBeLessThan(0);
      else expect(Math.sign(ROUTE.x - 360)).toBe(Math.sign(ROUTE.x - brick.x));
      expect(ROUTE.x === brick.x && ROUTE.y === brick.y, 'aims past the brick, not at it').toBe(false);
      const flown = flyRoute(ball, WIDE, ROUTE.x, ROUTE.y, brick);
      expect(Math.abs(flown - ROUTE.path) / ROUTE.path, `${wall} rebound`).toBeLessThan(0.02);
    }
  });

  it('charges a brick dead ahead no more than the straight distance', () => {
    // Rounding must not turn "no turn at all" into a full circle.
    const brick = brickAt(360, 200);
    routeTo(ballAt(360, 800, UP), 4.8, brick, ROUTE);
    expect(ROUTE.reachable).toBe(true);
    expect(ROUTE.bank).toBe(false);
    expect(ROUTE.path).toBeCloseTo(600, 6);
  });
});

describe('guidance: choosing a brick', () => {
  it('takes the brick it can reach soonest, not merely the nearest one', () => {
    // Heading straight up, one brick just behind and to the side, one further ahead.
    const ball = ballAt(360, 700, UP);
    const behind = brickAt(430, 760);
    const ahead = brickAt(360, 380);
    expect(pickTarget(ball, [behind, ahead], 4.8, ROUTE)).toBe(ahead);
    expect(ROUTE.bank).toBe(false);
    expect(ROUTE.reachable).toBe(true);
  });

  it('prefers the nearer of two bricks that are both straight ahead', () => {
    const near = brickAt(360, 400);
    expect(pickTarget(ballAt(360, 700, UP), [brickAt(360, 300), near], 4.8, ROUTE)).toBe(near);
  });

  it('rebounds off a wall when it cannot line up on the nearest brick', () => {
    const brick = brickAt(400, 300);
    const ball = ballAt(600, 600, -Math.PI / 6);
    expect(pickTarget(ball, [brick], WIDE, ROUTE)).toBe(brick);
    expect(ROUTE.bank).toBe(true);
    expect(ROUTE.x).toBeGreaterThan(ARENA_W);
  });

  it('never aims at a dead or a cloaked brick', () => {
    const dead = brickAt(360, 400);
    dead.dead = true;
    const cloaked = brickAt(360, 350);
    cloaked.cloaked = true;
    const live = brickAt(360, 300);
    expect(pickTarget(ballAt(360, 700, UP), [dead, cloaked, live], 4.8, ROUTE)).toBe(live);
    expect(pickTarget(ballAt(360, 700, UP), [dead, cloaked], 4.8, ROUTE)).toBeNull();
  });

  it('still finds the right brick when many nearer ones are all behind it', () => {
    const ball = ballAt(360, 700, UP);
    const behind = Array.from({ length: 12 }, (_, i) => brickAt(300 + i * 10, 740 + i));
    const ahead = brickAt(360, 380);
    expect(pickTarget(ball, [...behind, ahead], 4.8, ROUTE)).toBe(ahead);
  });
});

describe('guidance: when a ball turns', () => {
  const far = brickAt(360, 300);

  it('turns only while it has a charge to spend', () => {
    const armed = ballAt(300, 700, UP);
    armed.guided = 1;
    guide(armed, [far], 4.8, DT);
    expect(headingOf(armed)).toBeGreaterThan(UP);
    expect(headingOf(armed)).toBeLessThanOrEqual(UP + 4.8 * DT + 1e-12);

    const spent = ballAt(300, 700, UP);
    spent.guided = 0;
    guide(spent, [far], 4.8, DT);
    expect(headingOf(spent)).toBe(UP);
  });

  it('drifts towards a brick once it has touched none for a while, guidance or not', () => {
    for (const homing of [0, 4.8]) {
      const dry = ballAt(300, 700, UP);
      dry.guided = 0;
      dry.dryT = BALL_ANTI_STALL + 1;
      guide(dry, [far], homing, DT);
      expect(headingOf(dry), `homing ${homing}`).toBeGreaterThan(UP);
      expect(headingOf(dry), `homing ${homing}`).toBeLessThanOrEqual(UP + ANTI_STALL_TURN * DT + 1e-12);
    }
    const fresh = ballAt(300, 700, UP);
    fresh.guided = 0;
    guide(fresh, [far], 0, DT);
    expect(headingOf(fresh)).toBe(UP);
  });

  it('keeps its lock even when another brick becomes the nearer one', () => {
    const ball = ballAt(360, 700, UP);
    ball.guided = 1;
    guide(ball, [far], 7, DT);
    expect(ball.lock).toBe(far.id);

    const near = brickAt(330, 620);
    expect(pickTarget(ball, [far, near], 7, ROUTE)).toBe(near);
    guide(ball, [far, near], 7, DT);
    expect(ball.lock).toBe(far.id);
    // Dead ahead: the locked brick costs it no turning at all.
    expect(headingOf(ball)).toBe(UP);
  });

  it('takes a new brick once the one it locked on is gone or hidden', () => {
    const near = brickAt(330, 620);
    const dead = ballAt(360, 700, UP);
    dead.guided = 1;
    guide(dead, [far, near], 7, DT);
    far.dead = true;
    guide(dead, [far, near], 7, DT);
    expect(dead.lock).toBe(near.id);

    far.dead = false;
    far.cloaked = true;
    const hidden = ballAt(360, 700, UP);
    hidden.guided = 1;
    hidden.lock = far.id;
    guide(hidden, [far, near], 7, DT);
    expect(hidden.lock).toBe(near.id);
  });

  it('lets go when there is nothing left to aim at', () => {
    const ball = ballAt(360, 700, UP);
    ball.guided = 1;
    ball.lock = 4242;
    guide(ball, [], 4.8, DT);
    expect(ball.lock).toBe(0);
    expect(headingOf(ball)).toBe(UP);
  });
});

describe('guidance: the boss first', () => {
  /** A disc of hers, as the world hands it over: by its sweep key, which is negative. */
  const disc = (key: number, x: number, y: number): BossAim => ({ key, x, y });
  const armed = (x = 360, y = 700): Ball => {
    const ball = ballAt(x, y, UP);
    ball.guided = 3;
    return ball;
  };

  it('locks a disc of hers before any brick, however near the brick is', () => {
    const brick = brickAt(360, 400);
    const hers = disc(-3, 560, 220);
    const ball = armed();
    guide(ball, [brick], 4.8, DT, [hers]);
    expect(ball.lock).toBe(-3);
    // Bending to the right, towards her, and not straight on at the brick dead ahead.
    expect(headingOf(ball)).toBeGreaterThan(UP);
    expect(headingOf(ball)).toBeLessThanOrEqual(UP + 4.8 * DT + 1e-12);
  });

  it('takes the disc it can reach soonest, and keeps it while she sways', () => {
    const ahead = disc(-1, 360, 250);
    const aside = disc(-2, 90, 720);
    const ball = armed();
    guide(ball, [], 4.8, DT, [aside, ahead]);
    expect(ball.lock).toBe(-1);
    // Dead ahead: no turn at all.
    expect(headingOf(ball)).toBe(UP);

    // She sways to the right: the same disc, somewhere else, and the ball follows it there.
    ball.lock = -1;
    guide(ball, [], 4.8, DT, [disc(-2, 90, 720), disc(-1, 392, 248)]);
    expect(ball.lock).toBe(-1);
    expect(headingOf(ball)).toBeGreaterThan(UP);

    // A disc nearer than the one locked does not tempt it away, any more than a brick would.
    ball.lock = -1;
    guide(ball, [], 4.8, DT, [disc(-1, 392, 248), disc(-2, 355, 640)]);
    expect(ball.lock).toBe(-1);
  });

  it('lets go of a disc once it is gone — torn off, or left out of the picture showing', () => {
    const brick = brickAt(360, 400);
    const ball = armed();
    guide(ball, [brick], 4.8, DT, [disc(-5, 360, 250), disc(-9, 400, 120)]);
    expect(ball.lock).toBe(-5);
    // Dead ahead, it costs no turning at all.
    expect(headingOf(ball)).toBe(UP);
    // Gone from what the world hands over: the other disc of hers is taken, not the brick.
    guide(ball, [brick], 4.8, DT, [disc(-9, 400, 120)]);
    expect(ball.lock).toBe(-9);
    // And with nothing left of her to aim at, the brick.
    guide(ball, [brick], 4.8, DT, []);
    expect(ball.lock).toBe(brick.id);
  });

  it('leaves the lattice to the bricks’ own ranking — its parts are bricks — and puts a disc of hers before both', () => {
    // A part of the lattice off the course and a plain brick dead ahead: the sooner route wins, as
    // it always did. What the lattice summons sinks towards the danger line, and a ball that
    // passed it over for the lattice would let it through.
    const plain = brickAt(360, 400);
    const part = brickAt(420, 300);
    part.boss = true;
    const ball = armed();
    guide(ball, [plain, part], 4.8, DT);
    expect(ball.lock).toBe(plain.id);
    expect(headingOf(ball)).toBe(UP);

    // With a character on the field, her disc outranks them both.
    guide(ball, [plain, part], 4.8, DT, [disc(-3, 560, 220)]);
    expect(ball.lock).toBe(-3);
    // And a brick a ball was on gives way to her the moment she has a disc to aim at.
    const late = armed();
    guide(late, [plain], 4.8, DT);
    expect(late.lock).toBe(plain.id);
    guide(late, [plain], 4.8, DT, [disc(-3, 560, 220)]);
    expect(late.lock).toBe(-3);
  });

  it('ignores the boss once its charges are gone: the drift is towards the bricks, and nothing else', () => {
    const brick = brickAt(360, 400);
    const hers = disc(-3, 560, 220);
    const spent = armed();
    spent.guided = 0;
    spent.lock = -3;
    guide(spent, [brick], 4.8, DT, [hers]);
    expect(headingOf(spent)).toBe(UP);

    // Dry for long enough, it drifts towards the brick — never towards her.
    spent.dryT = BALL_ANTI_STALL + 1;
    guide(spent, [brick], 4.8, DT, [hers]);
    expect(spent.lock).toBe(brick.id);
    expect(headingOf(spent)).toBe(UP);
    // A disc beside the course, with a brick straight ahead: the drift bends for the brick.
    const near = brickAt(360, 400);
    const aside = armed(340, 700);
    aside.guided = 0;
    aside.dryT = BALL_ANTI_STALL + 1;
    guide(aside, [near], 4.8, DT, [disc(-3, 560, 220)]);
    expect(aside.lock).toBe(near.id);
    expect(headingOf(aside)).toBeGreaterThan(UP);
  });
});

// ───────────────────────── in play ─────────────────────────

interface WorldOptions {
  level?: number;
  seed?: number;
  bot?: boolean;
  balls?: number;
}

function makeWorld(upgrades: Record<string, number>, options: WorldOptions = {}): World {
  const seed = options.seed ?? 1;
  const run = createRun('endless', seed);
  Object.assign(run.upgrades, upgrades);
  run.stats = { ...computeStats(run.upgrades, 0), ballCount: options.balls ?? 4 };
  const rng = new RNG(seed * 31 + (options.level ?? 1));
  return new World(run, buildLevel(options.level ?? 1, rng), rng.fork(), { bot: options.bot ?? true });
}

/** Steps the world until `predicate` holds or `seconds` of game time pass. */
function runUntil(world: World, predicate: () => boolean, seconds: number): void {
  for (let t = 0; !predicate() && t < seconds; t += DT) world.update(DT);
}

function startPlaying(world: World): void {
  runUntil(world, () => world.state === 'playing', 3);
  expect(world.state).toBe('playing');
}

/** Buff capsules never reach the paddle: nothing but guidance may bend the ball in these tests. */
function dropCapsules(world: World): void {
  for (const pickup of world.pickups) if (pickup.kind === 'buff') pickup.dead = true;
}

/** Parks every brick far above the arena, leaving an empty court. */
function clearCourt(world: World): void {
  for (const brick of world.bricks) {
    brick.baseY = -5000;
    brick.y = -5000;
  }
}

describe('guidance: in play', () => {
  it('steers only with both charges left and a turn rate to spend them on', () => {
    const ball = ballAt(360, 500, UP);
    ball.guided = 0;
    expect(isGuided(ball, WIDE)).toBe(false);
    ball.guided = 3;
    // Born holding a charge — but with no core or SEEKER capsule there is nothing to steer with.
    expect(isGuided(ball, 0)).toBe(false);
    expect(isGuided(ball, WIDE)).toBe(true);
  });

  it('spends one charge per brick contact or dry wall rebound, and flies straight once they are gone', () => {
    const world = makeWorld({ homing: 3 }, { balls: 1 });
    startPlaying(world);
    const ball = world.balls[0]!;
    expect(ball.guided, 'loaded with 2 + level charges at launch').toBe(5);
    expect(ball.lock, 'has not picked a brick while docked').toBe(0);

    let hits = 0;
    // A brick hit emits a bounce as well (its contact), and resets the dry clock — so a bank that
    // spends is a bounce off a wall from a ball that has gone without a touch for a while.
    let dryBanks = 0;
    let spend = 0;
    let guided = ball.guided;
    world.events.on('hit', (event) => {
      if (event.source === 'ball') hits++;
    });
    world.events.on('bounce', () => {
      if (ball.dryT > BALL_DRY_NUDGE) dryBanks++;
    });
    world.events.on('paddle', () => {
      guided = ball.guided;
    });
    runUntil(
      world,
      () => {
        dropCapsules(world);
        return hits > 0;
      },
      5,
    );
    expect(hits).toBeGreaterThan(0);
    spend = guided - ball.guided;
    expect(spend, 'every contact and dry wall bank spends exactly one charge').toBe(
      hits + dryBanks,
    );
    expect(ball.guided).toBeGreaterThan(0);

    guided = ball.guided;
    runUntil(
      world,
      () => {
        dropCapsules(world);
        if (ball.guided < guided) spend += guided - ball.guided;
        guided = ball.guided;
        return ball.guided === 0;
      },
      20,
    );
    expect(spend, 'each charge bought exactly one touch').toBe(5);
    expect(hits + dryBanks).toBe(5);

    // With the charges gone it flies and bounces straight: no heading change until a rebound.
    let rebounds = 0;
    world.events.on('bounce', () => rebounds++);
    world.events.on('paddle', () => rebounds++);
    world.events.on('floorBounce', () => rebounds++);
    for (let i = 0; i < 30; i++) {
      const before = headingOf(ball);
      dropCapsules(world);
      rebounds = 0;
      world.update(DT);
      if (rebounds > 0) continue; // a rebound may bend the heading; steering may not
      expect(Math.abs(angleDelta(before, headingOf(ball))), `frame ${i}`).toBeLessThan(1e-9);
    }
  });

  it('spends a charge on a wall rebound only once the ball has gone dry', () => {
    const world = makeWorld({ homing: 3 }, { balls: 1, bot: false });
    startPlaying(world);
    clearCourt(world);
    const ball = world.balls[0]!;
    ball.lock = 0;
    let banks = 0;
    world.events.on('bounce', (event) => {
      if (event.x >= ARENA_W - WALL - ball.radius - 1) banks++;
    });
    // Fresh off the paddle, a bank is part of the steered route: it costs nothing.
    ball.guided = 3;
    ball.dryT = 0;
    ball.x = ARENA_W - 60;
    ball.y = 500;
    ball.vx = ball.speed;
    ball.vy = 0;
    runUntil(world, () => banks > 0, 2);
    expect(banks, 'one wall, one bank').toBe(1);
    expect(ball.guided, 'a fresh ball pays nothing for its bank').toBe(3);

    // Dry for a while, the same bank pays: a ball riding the walls drains and falls back.
    ball.guided = 3;
    ball.dryT = BALL_DRY_NUDGE + 0.5;
    ball.x = ARENA_W - 60;
    ball.y = 500;
    ball.vx = ball.speed;
    ball.vy = 0;
    banks = 0;
    runUntil(world, () => banks > 0, 2);
    expect(banks, 'one wall, one bank').toBe(1);
    expect(ball.guided, 'the dry bank spent one charge').toBe(2);
  });

  it('reloads the guidance when the paddle returns the ball', () => {
    const world = makeWorld({ homing: 3 }, { balls: 1, bot: false });
    startPlaying(world);
    const ball = world.balls[0]!;
    ball.guided = 0;
    ball.lock = 4242;
    ball.x = world.paddle.x;
    ball.y = PADDLE_Y - 30;
    ball.vx = 0;
    ball.vy = ball.speed;
    world.paddleBounce(ball);
    expect(ball.guided, 'a full magazine of 2 + level').toBe(5);
    expect(ball.lock, 'picks a fresh brick for the new trip').toBe(0);
  });

  it('reloads the guidance when a lost ball relaunches from the paddle', () => {
    const world = makeWorld({ homing: 3 }, { balls: 1, bot: false });
    startPlaying(world);
    clearCourt(world);
    const ball = world.balls[0]!;
    ball.guided = 0;
    ball.x = ARENA_W - 60;
    ball.y = 500;
    ball.vx = 0;
    ball.vy = ball.speed;
    runUntil(world, () => !ball.alive, 5);
    expect(ball.alive).toBe(false);
    runUntil(world, () => ball.alive, 3);
    expect(ball.alive).toBe(true);
    expect(ball.guided).toBe(5);
  });

  it('arms every ball as it is born, twins from 「球体分裂」 included', () => {
    const world = makeWorld({ homing: 3 }, { balls: 1 });
    startPlaying(world);
    expect(world.activateBuff('split')).toBe(true);
    dropCapsules(world);
    world.update(DT);
    const twins = world.balls.filter((ball) => ball.clone);
    expect(twins).toHaveLength(2);
    expect(twins.every((ball) => ball.guided === 5 && ball.lock === 0)).toBe(true);
  });

  it('still drifts a spent ball towards a brick once it has been dry for a while', () => {
    // One brick far to the left; the ball is bouncing on the right with nothing to hit.
    const world = makeWorld({ homing: 3 }, { balls: 1, bot: false });
    startPlaying(world);
    const keep = world.bricks.reduce((a, b) => (a.x < b.x ? a : b));
    for (const brick of world.bricks) if (brick !== keep) brick.dead = true;
    keep.baseY = 150;
    keep.y = 150;
    const ball = world.balls[0]!;
    ball.guided = 0;
    ball.dryT = BALL_ANTI_STALL + 1;
    ball.x = 640;
    ball.y = 400;
    ball.vx = 0;
    ball.vy = -ball.speed;
    dropCapsules(world);
    world.update(DT);
    const heading = headingOf(ball);
    // The brick is off to the left, so "towards it" is a turn to the left.
    expect(heading, 'starts bending towards the brick').toBeLessThan(UP);
    expect(heading, 'at the drift rate, not the guidance rate').toBeGreaterThanOrEqual(
      UP - ANTI_STALL_TURN * DT - 1e-9,
    );
    runUntil(
      world,
      () => {
        dropCapsules(world);
        return keep.dead;
      },
      14,
    );
    expect(keep.dead, 'reaches the brick on its own').toBe(true);
  });

  it('turns only while armed, over whole levels, and hits the brick it locked on', () => {
    let trips = 0;
    let onTarget = 0;
    let turnsWhileArmed = 0;
    for (const level of [1, 2, 4]) {
      for (const seed of [1, 2, 3]) {
        const world = makeWorld({ homing: 3 }, { level, seed, balls: 1 });
        if (world.level.modifier?.id === 'gravity') continue;
        startPlaying(world);
        const ball = world.balls[0]!;

        let rebounds = 0;
        let paddleReturns = 0;
        world.events.on('bounce', () => rebounds++);
        world.events.on('floorBounce', () => rebounds++);
        world.events.on('paddle', () => {
          rebounds++;
          paddleReturns++;
        });
        // Written by the hit listener, which TypeScript cannot see from here.
        const landed: { brick: Brick | null } = { brick: null };
        world.events.on('hit', (event) => {
          if (event.source === 'ball' && !landed.brick) landed.brick = event.brick;
        });

        // One trip: from the paddle until the first brick it touches.
        let trip: { lock: number } | null = { lock: 0 };
        for (let t = 0; t < 40 && world.state === 'playing'; t += DT) {
          dropCapsules(world);
          const flying = ball.alive && !ball.docked;
          rebounds = 0;
          landed.brick = null;
          const returnsBefore = paddleReturns;
          const armed = flying && ball.guided > 0;
          const dry = ball.dryT;
          const before = flying ? headingOf(ball) : 0;
          world.update(DT);
          if (paddleReturns !== returnsBefore) trip = { lock: 0 };
          // A trip that ends in the floor is over; the relaunch starts a fresh one, uncounted.
          if (!ball.alive || ball.docked) {
            trip = null;
            continue;
          }
          if (trip && trip.lock === 0) trip.lock = ball.lock;
          const brickHit = landed.brick as Brick | null;
          if (brickHit) {
            if (trip) {
              trips++;
              if (trip.lock === brickHit.id) onTarget++;
            }
            trip = null;
          }
          if (flying && Math.abs(angleDelta(before, headingOf(ball))) > 1e-9 && rebounds === 0) {
            // The sim adds the frame to dryT before steering, so a frame that crosses the line counts.
            expect(armed || dry + DT > BALL_ANTI_STALL, 'steered with nothing to steer for').toBe(true);
            if (armed) turnsWhileArmed++;
          }
        }
      }
    }
    expect(turnsWhileArmed).toBeGreaterThan(0);
    expect(trips).toBeGreaterThan(20);
    expect(onTarget / trips).toBeGreaterThan(0.9);
  });
});

// ───────────────────────── against the boss, in play ─────────────────────────

/** A character boss's level stood on — 灼华 on the tenth, 薇斯珀 the fifteenth, 绯樱 the twentieth — with the build's hand raised to show her. */
function makeFight(level: number, upgrades: Record<string, number>, seed = 1): World {
  const run = createRun('campaign', seed);
  Object.assign(run.upgrades, upgrades);
  run.stats = { ...computeStats(run.upgrades, 0), ballCount: 1 };
  const rng = new RNG(seed * 31 + level);
  return new World(run, buildLevel(level, rng), rng.fork(), { bot: true, character: true });
}

describe('guidance: against the boss, in play', () => {
  it('locks onto her from the launch, and spends its charges on blows to her — she is all there is to aim at', () => {
    for (const level of [10, 15, 20]) {
      const world = makeFight(level, { homing: 3 });
      expect(world.character, `level ${level}: she stands here`).not.toBeNull();
      expect(world.bricks, `level ${level}: an empty lattice where she stands`).toHaveLength(0);
      startPlaying(world);
      const ball = world.balls[0]!;
      let hits = 0;
      let onHer = 0;
      let armedFrames = 0;
      let lockless = 0;
      // A blow that lands clears its frame's lock, and the next is taken as the next frame opens:
      // that frame is not asked. Nor is a ball that was not already in flight as the frame opened —
      // one just launched, returned or reborn has not been steered yet.
      let spent = 0;
      world.events.on('hit', (event) => {
        if (event.source !== 'ball') return;
        hits++;
        // A blow to her carries no brick (`World.onCharacterPartHit`).
        if (event.brick === null) onHer++;
        spent++;
      });
      // ...and so does a paddle that returns it.
      world.events.on('paddle', () => spent++);
      // Twenty seconds: some of them pour bricks into the field from halfway through, so the lock
      // is watched on every armed frame rather than only at the hits.
      for (let t = 0; t < 20 && world.state === 'playing'; t += DT) {
        dropCapsules(world);
        spent = 0;
        const flying = ball.alive && !ball.docked;
        world.update(DT);
        if (!flying || !(ball.guided > 0)) continue;
        armedFrames++;
        if (spent > 0) continue;
        if (world.characterDiscs().some((disc) => disc.key === ball.lock)) continue;
        lockless++;
      }
      expect(hits, `level ${level}: it found something to hit`).toBeGreaterThan(10);
      expect(onHer, `level ${level}: blows that landed on her`).toBeGreaterThan(10);
      expect(armedFrames, `level ${level}: armed frames`).toBeGreaterThan(120);
      expect(lockless, `level ${level}: armed frames with nothing of her locked`).toBe(0);
    }
  });

  it('never locks the core while her shield holds it: a blow there is turned away, and spends a charge on nothing', () => {
    const world = makeFight(20, { homing: 3 });
    const her = world.character!;
    expect(her.def.core).not.toBeNull();
    expect(her.state.shielded).toBe(true);
    startPlaying(world);
    const ball = world.balls[0]!;
    let locked = 0;
    let shielded = 0;
    for (let t = 0; t < 40 && world.state === 'playing'; t += DT) {
      dropCapsules(world);
      world.update(DT);
      if (ball.lock >= 0) continue;
      const disc = world.characterDiscs().find((each) => each.key === ball.lock);
      expect(disc, `frame ${Math.round(t / DT)}: locked onto a disc that is drawn`).toBeDefined();
      locked++;
      if (!her.state.shielded) continue;
      shielded++;
      expect(disc!.id, 'the shielded core').not.toBe(her.def.core);
    }
    expect(locked).toBeGreaterThan(120);
    expect(shielded, 'the fight was watched while her shield stood').toBeGreaterThan(60);
  });

  it('never steers at a disc the walls have shut out', () => {
    const world = makeFight(25, { homing: 3 });
    const her = world.character!;
    expect(her.def.id).toBe('knight');
    startPlaying(world);
    const ball = world.balls[0]!;
    // The old unbounded knockback could walk a part clean above the ceiling; hold her head there
    // by hand and watch every armed frame: no charge may steer at what no ball can touch.
    her.state.look.head.dy = -400;
    let armedFrames = 0;
    let aimedOut = 0;
    for (let t = 0; t < 8 && world.state === 'playing'; t += DT) {
      dropCapsules(world);
      const flying = ball.alive && !ball.docked;
      world.update(DT);
      if (!flying || !(ball.guided > 0)) continue;
      armedFrames++;
      const disc = world.characterDiscs().find((each) => each.key === ball.lock);
      if (disc && disc.y + disc.radius < WALL) aimedOut++;
    }
    expect(armedFrames).toBeGreaterThan(60);
    expect(aimedOut, 'armed frames aimed past the ceiling').toBe(0);
  });

  it('is as it ever was on the lattice: its parts are bricks among the rest, and what it summons is still seen to', () => {
    const world = makeWorld({ homing: 3 }, { level: 5, balls: 1 });
    startPlaying(world);
    const ball = world.balls[0]!;
    let onParts = 0;
    let onSummons = 0;
    for (let t = 0; t < 90 && world.state === 'playing'; t += DT) {
      dropCapsules(world);
      // A ball already in flight as the frame opened: its lock is where it is being steered.
      const flying = ball.alive && !ball.docked;
      world.update(DT);
      if (!flying || !(ball.guided > 0) || ball.lock <= 0) continue;
      const brick = world.bricks.find((each) => each.id === ball.lock);
      if (!brick) continue;
      if (brick.boss) onParts++;
      else onSummons++;
    }
    expect(onParts, 'armed frames locked onto a part of it').toBeGreaterThan(120);
    expect(onSummons, 'armed frames locked onto a brick it summoned').toBeGreaterThan(0);
  });
});

describe('guidance: hostile builds cannot strand a charged ball', () => {
  /**
   * The two builds the ceiling bug was found with, on their own seeds: a charged ball locked onto
   * a disc knocked out of the field, its charges never spent, riding the walls for the level.
   */
  const cases: { level: number; seed: number; balls: number; build: Record<string, number> }[] = [
    {
      level: 25,
      seed: 104,
      balls: 3,
      build: { homing: 2, orbital: 3, combo: 2, riposte: 1, momentum: 1, laststand: 3, crit: 1 },
    },
    { level: 30, seed: 245, balls: 3, build: { homing: 3, momentum: 1, shock: 1, laser: 4 } },
  ];

  for (const { level, seed, balls, build } of cases) {
    it(`keeps the charges moving — L${level} ${JSON.stringify(build)}`, () => {
      const run = createRun('campaign', seed);
      Object.assign(run.upgrades, build);
      run.stats = { ...computeStats(run.upgrades, 0), ballCount: balls };
      const rng = new RNG(seed * 31 + level);
      const world = new World(run, buildLevel(level, rng), rng.fork(), { bot: true, character: true });
      expect(world.character).not.toBeNull();
      startPlaying(world);
      // A charge that sits still frame after frame is a charge steering at nothing: contacts and
      // wall banks both spend, the paddle reloads — so an unchanged count for long is a strand.
      const seen = new Map<number, { guided: number; held: number }>();
      let worst = 0;
      for (let f = 0; f < 60 * 120 && world.state === 'playing'; f++) {
        world.update(DT);
        for (const ball of world.balls) {
          if (!ball.alive || ball.docked) {
            seen.delete(ball.id);
            continue;
          }
          const prev = seen.get(ball.id);
          const held = prev && ball.guided === prev.guided && ball.guided > 0 ? prev.held + DT : 0;
          seen.set(ball.id, { guided: ball.guided, held });
          worst = Math.max(worst, held);
        }
      }
      expect(worst, 'seconds an unchanged charge count was held').toBeLessThan(8);
    });
  }
});
