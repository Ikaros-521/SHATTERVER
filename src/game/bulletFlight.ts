import type { Bullet, FlightSpec } from './entities';

/**
 * How a projectile flies beyond a straight line: the flight modules.
 *
 * A plain bullet carries none of this, and is stepped exactly as it always was. A shot whose table
 * entry names any field of `FlightSpec` is given an age as it is thrown, and from then on every
 * module whose field it carries moves it a little each step, in the order of `FLIGHT`: it curls, it
 * steers towards the paddle, it gathers speed, it weaves. They compose — a shot may curl and gather
 * speed at once — because each reads only its own fields off the bullet.
 *
 * Nothing here knows who threw the shot or what it looks like. The shot module names the flight
 * (`ShotSpec`), the world steps it (`updateBullets`), the renderer reads it to draw where it is
 * headed, and the bot flies a copy of it forward to see where it lands.
 *
 * What the walls do to a shot is here too (`offWalls`), once, for every shot however it flies: the
 * world keeps a real one inside the arena by it, and the lookahead below flies a copy by the same
 * rule — so where a ricochet is going is one answer, not two that can drift apart.
 */

/** How far this step moved the bullet beyond its own velocity: what the weaving module adds. */
export interface FlightDrift {
  dx: number;
  dy: number;
}

export interface FlightModule {
  /** The field of the shot it reads, which is also its name in a table entry. */
  readonly name: keyof FlightSpec;
  /** Whether this bullet is the module's to move. */
  reads(bullet: Bullet): boolean;
  step(bullet: Bullet, dt: number, paddle: { x: number; y: number }, drift: FlightDrift): void;
}

/** How fast a seeking shot turns when its entry names no `turn`: radians a second. */
const SEEK_TURN = 1.7;
/** How fast a weaving shot swings when its entry names no `swayRate`: radians a second. */
const SWAY_RATE = 4.5;

/** Turns a bullet's velocity by `angle` radians: positive is clockwise on the screen. */
function veer(bullet: Bullet, angle: number): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const vx = bullet.vx;
  bullet.vx = vx * c - bullet.vy * s;
  bullet.vy = vx * s + bullet.vy * c;
}

/** The short way round from one heading to another: −π..π. */
function shortest(by: number): number {
  while (by > Math.PI) by -= Math.PI * 2;
  while (by < -Math.PI) by += Math.PI * 2;
  return by;
}

/**
 * A steady curl: the shot's heading turns `turn` radians a second, so it flies a circle of radius
 * speed ÷ turn — the same circle every time, which is what makes it fair to read. Not on a shot
 * that seeks: there `turn` is only how fast the seeking may turn it.
 */
const curl: FlightModule = {
  name: 'turn',
  reads: (bullet) => bullet.turn !== undefined && bullet.seek === undefined,
  step(bullet, dt) {
    veer(bullet, bullet.turn! * dt);
  },
};

/**
 * A seek: for its first `seek` seconds the shot steers towards the paddle, turning no faster than
 * `turn` radians a second, and flies straight from then on — for good, whatever it was named. It
 * is thrown a long way above the paddle and its steering ends well before it arrives, so there is
 * always time to step out of its way.
 */
const seek: FlightModule = {
  name: 'seek',
  reads: (bullet) => bullet.seek !== undefined,
  step(bullet, dt, paddle) {
    if ((bullet.age ?? 0) >= bullet.seek!) return;
    const want = Math.atan2(paddle.y - bullet.y, paddle.x - bullet.x);
    const by = shortest(want - Math.atan2(bullet.vy, bullet.vx));
    // The most it may turn this step is a size, never a direction: a `turn` named the wrong way
    // round must not send it veering off.
    const most = Math.abs(bullet.turn ?? SEEK_TURN) * dt;
    veer(bullet, Math.max(-most, Math.min(most, by)));
  },
};

/**
 * A change of pace: after `hold` seconds adrift, the shot gains `accel` units a second squared
 * along its heading until it is going `top`, and keeps that speed. A negative `accel` slackens
 * towards `top` instead — a shot thrown fast that settles into a slow drift.
 */
const pace: FlightModule = {
  name: 'accel',
  reads: (bullet) => bullet.accel !== undefined,
  step(bullet, dt) {
    if ((bullet.age ?? 0) < (bullet.hold ?? 0)) return;
    const speed = Math.hypot(bullet.vx, bullet.vy);
    if (speed <= 0) return;
    const gain = bullet.accel! * dt;
    const next =
      gain > 0 ? Math.min(bullet.top ?? Infinity, speed + gain) : Math.max(bullet.top ?? 0, speed + gain);
    const by = next / speed;
    bullet.vx *= by;
    bullet.vy *= by;
  },
};

/**
 * A weave: the shot's path bends `sway` units to either side of its course, `swayRate` radians a
 * second — a sine wave laid along its heading. It adds to where the shot goes, never to its own
 * velocity, so the shot's reported pace stays its forward one. How far it swings each step is the
 * sine taken between where the step began and where it ended, not a sample of it, so the path is
 * that same wave at any frame rate — and the same one the bot's lookahead flies.
 */
const weave: FlightModule = {
  name: 'sway',
  reads: (bullet) => bullet.sway !== undefined,
  step(bullet, dt, _paddle, drift) {
    const rate = bullet.swayRate ?? SWAY_RATE;
    const age = bullet.age ?? 0;
    const swing = bullet.sway! * (Math.sin(rate * age) - Math.sin(rate * (age - dt)));
    const heading = Math.atan2(bullet.vy, bullet.vx);
    drift.dx += -Math.sin(heading) * swing;
    drift.dy += Math.cos(heading) * swing;
  },
};

/**
 * Every way a shot may fly, in the order they run each step. A new one is an entry here and a
 * field on the shot: the world steps them all alike and never hears of one in particular.
 */
export const FLIGHT: readonly FlightModule[] = [curl, seek, pace, weave];

/** The fields of a shot that give it a flight: a table entry naming any of them throws a live shot. */
export const FLIGHT_FIELDS: readonly (keyof FlightSpec)[] = [
  'turn',
  'accel',
  'top',
  'hold',
  'sway',
  'swayRate',
  'seek',
  'ttl',
];

/** Whether a shot's entry names a flight at all. */
export function hasFlight(spec: FlightSpec): boolean {
  return FLIGHT_FIELDS.some((field) => spec[field] !== undefined);
}

/**
 * Puts a shot's flight onto the projectile as it is thrown: its fields copied across, its age
 * started at zero, and what yields to a Slow Field scaled by `pace` — its turn and its swing no
 * less than its speed, so a slowed shot flies the same path, only slower.
 */
export function startFlight(bullet: Bullet, spec: FlightSpec, pace = 1): void {
  bullet.age = 0;
  if (spec.turn !== undefined) bullet.turn = spec.turn * pace;
  if (spec.accel !== undefined) bullet.accel = spec.accel * pace;
  if (spec.top !== undefined) bullet.top = spec.top * pace;
  if (spec.hold !== undefined) bullet.hold = spec.hold;
  if (spec.sway !== undefined) bullet.sway = spec.sway * pace;
  if (spec.swayRate !== undefined) bullet.swayRate = spec.swayRate;
  if (spec.seek !== undefined) bullet.seek = spec.seek;
  if (spec.ttl !== undefined) bullet.ttl = spec.ttl;
}

/** Whether a bullet has a flight to step at all. The plain bullet has not, and is never touched. */
export const isLive = (bullet: Bullet): boolean => bullet.age !== undefined;

/** The walls a shot is kept inside of, in world units: the two sides and the ceiling. */
export interface Walls {
  left: number;
  right: number;
  top: number;
}

/**
 * How many walls a shot may come off. The first turns it away like a ball; the next one it meets
 * breaks it. A ring's petals ricochet once and come down, or shatter on the far wall — never
 * ping-pong over the arena until the field is full of them.
 */
export const MAX_REBOUNDS = 1;

/**
 * The least share of its pace a shot keeps falling with once a side wall has turned it away. A
 * shot thrown dead along the wall would otherwise run from side to side for ever; tilted to this,
 * it is on its way down.
 */
const MIN_DESCENT = 0.5;

/** The wall a shot met last step — which, where, and whether it broke on it. Reused: read it before the next call. */
export const WALL_HIT: {
  wall: 'none' | 'left' | 'right' | 'top';
  x: number;
  y: number;
  nx: number;
  ny: number;
  broken: boolean;
} = { wall: 'none', x: 0, y: 0, nx: 0, ny: 0, broken: false };

/**
 * One wall met: turned away from, or broken on where it stands once its rebounds are spent. A
 * corner crossed in one step meets two walls as one contact — the turn off the ceiling belongs to
 * the same rebound as the turn off the side, and neither counts the contact twice.
 */
function meet(
  bullet: Bullet,
  wall: 'left' | 'right' | 'top',
  x: number,
  y: number,
  nx: number,
  ny: number,
  sameContact = false,
): void {
  WALL_HIT.wall = wall;
  WALL_HIT.x = x;
  WALL_HIT.y = y;
  WALL_HIT.nx = nx;
  WALL_HIT.ny = ny;
  bullet.x = x;
  bullet.y = y;
  WALL_HIT.broken = !sameContact && (bullet.rebounds ?? 0) >= MAX_REBOUNDS;
  if (WALL_HIT.broken) return;
  if (!sameContact) bullet.rebounds = (bullet.rebounds ?? 0) + 1;
  if (ny === 0) {
    bullet.vx = nx * Math.abs(bullet.vx);
    // A shot leaving a side wall no flatter than the least descent — unless it is on its way up
    // to the ceiling, which brings it down of its own.
    const speed = Math.hypot(bullet.vx, bullet.vy);
    if (bullet.vy >= 0 && bullet.vy < MIN_DESCENT * speed) {
      bullet.vy = MIN_DESCENT * speed;
      bullet.vx = nx * Math.sqrt(speed * speed - bullet.vy * bullet.vy);
    }
  } else {
    bullet.vy = ny * Math.abs(bullet.vy);
  }
}

/**
 * Keeps a shot inside the walls once the caller has moved it: off a wall it is turned away like a
 * ball — the sides and the ceiling alike — and a shot that has already come off `MAX_REBOUNDS`
 * walls is broken by the next. Says whether it met one at all; which, and whether it broke, is
 * left in `WALL_HIT`. The world steps a shot by this and so does the lookahead below, so the two
 * can never disagree about where a ricochet is going.
 */
export function offWalls(bullet: Bullet, walls: Walls): boolean {
  WALL_HIT.wall = 'none';
  WALL_HIT.broken = false;
  const r = bullet.r;
  let met = false;
  let side = false;
  if (bullet.x < walls.left + r) {
    met = true;
    side = true;
    meet(bullet, 'left', walls.left + r, bullet.y, 1, 0);
  } else if (bullet.x > walls.right - r) {
    met = true;
    side = true;
    meet(bullet, 'right', walls.right - r, bullet.y, -1, 0);
  }
  if (!WALL_HIT.broken && bullet.y < walls.top + r) {
    met = true;
    meet(bullet, 'top', bullet.x, walls.top + r, 0, 1, side);
  }
  return met;
}

/**
 * Advances a shot's flight one step: its age, then every module that is its own. What the modules
 * add beyond the shot's velocity is left in `drift`, for the caller to move it by — the caller
 * owns where the bullet goes, so the walls and the floor are still its business.
 */
export function stepFlight(
  bullet: Bullet,
  dt: number,
  paddle: { x: number; y: number },
  drift: FlightDrift,
): void {
  const age = bullet.age;
  if (age === undefined) return;
  bullet.age = age + dt;
  for (const module of FLIGHT) if (module.reads(bullet)) module.step(bullet, dt, paddle, drift);
}

/**
 * No shot with a flight outstays this, whatever its entry says: one curling in a circle too small
 * to reach the floor would otherwise hang over the arena for good.
 */
const MAX_AGE = 10;

/** Whether a shot's time is up: gone at its `ttl`, and at `MAX_AGE` whatever it says, wherever it has got to. */
export const isSpent = (bullet: Bullet): boolean =>
  (bullet.age ?? 0) >= Math.min(bullet.ttl ?? Infinity, MAX_AGE);

/** How far into its dash a shot is, 0..1: through its `hold`, and one from then on. Not dashing: 0. */
export function chargeOf(bullet: Bullet): number {
  if (bullet.accel === undefined || bullet.accel <= 0) return 0;
  const hold = bullet.hold ?? 0;
  return hold > 0 ? Math.min(1, (bullet.age ?? 0) / hold) : 1;
}

/** A step of the lookahead below: fine enough to land within a paddle's width, cheap enough for every bullet every frame. */
const LOOK_DT = 1 / 30;
/** How far ahead the lookahead flies a shot before giving up on it. */
const LOOK_LIMIT = 8;

/** A scratch shot, reused: the lookahead runs for every live bullet every frame the bot plays. */
const ghost: Bullet = { id: 0, x: 0, y: 0, vx: 0, vy: 0, r: 0, dead: false };
const drift: FlightDrift = { dx: 0, dy: 0 };

/**
 * Where a live shot crosses the paddle's line, by flying a copy of it forward just as the world
 * would step it — every curl, weave and change of pace included, every wall turned off — with the
 * paddle held where it is (a seeking shot is assumed to keep chasing that spot). Null where it
 * never gets there: spent, broken on a wall, or still going when the lookahead gives up.
 */
export function flightLanding(
  bullet: Bullet,
  paddle: { x: number; y: number },
  walls: Walls,
): { t: number; x: number } | null {
  ghost.x = bullet.x;
  ghost.y = bullet.y;
  ghost.vx = bullet.vx;
  ghost.vy = bullet.vy;
  ghost.r = bullet.r;
  ghost.age = bullet.age;
  ghost.turn = bullet.turn;
  ghost.seek = bullet.seek;
  ghost.accel = bullet.accel;
  ghost.top = bullet.top;
  ghost.hold = bullet.hold;
  ghost.sway = bullet.sway;
  ghost.swayRate = bullet.swayRate;
  ghost.ttl = bullet.ttl;
  ghost.rebounds = bullet.rebounds;
  for (let t = 0; t < LOOK_LIMIT; t += LOOK_DT) {
    drift.dx = 0;
    drift.dy = 0;
    stepFlight(ghost, LOOK_DT, paddle, drift);
    ghost.x += ghost.vx * LOOK_DT + drift.dx;
    ghost.y += ghost.vy * LOOK_DT + drift.dy;
    // Off the walls it comes back in — until one breaks it — as the world turns it.
    offWalls(ghost, walls);
    if (WALL_HIT.broken) return null;
    if (isSpent(ghost)) return null;
    if (ghost.vy > 0 && ghost.y >= paddle.y) return { t: t + LOOK_DT, x: ghost.x };
  }
  return null;
}
