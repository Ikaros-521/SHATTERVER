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
 * would step it — every curl, weave and change of pace included — with the paddle held where it
 * is (a seeking shot is assumed to keep chasing that spot). Null where it never gets there: spent,
 * out of the top, come apart on a wall, or still going when the lookahead gives up.
 */
export function flightLanding(
  bullet: Bullet,
  paddle: { x: number; y: number },
  walls: { left: number; right: number },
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
  ghost.brittle = bullet.brittle;
  for (let t = 0; t < LOOK_LIMIT; t += LOOK_DT) {
    drift.dx = 0;
    drift.dy = 0;
    stepFlight(ghost, LOOK_DT, paddle, drift);
    ghost.x += ghost.vx * LOOK_DT + drift.dx;
    ghost.y += ghost.vy * LOOK_DT + drift.dy;
    // A brittle shot is gone where it meets a wall, as the world breaks it.
    if (ghost.brittle && (ghost.x < walls.left + ghost.r || ghost.x > walls.right - ghost.r)) return null;
    // Off the side walls it comes back in, as the world turns it.
    if (ghost.x < walls.left + ghost.r) {
      ghost.x = walls.left + ghost.r;
      ghost.vx = Math.abs(ghost.vx);
    } else if (ghost.x > walls.right - ghost.r) {
      ghost.x = walls.right - ghost.r;
      ghost.vx = -Math.abs(ghost.vx);
    }
    if (isSpent(ghost)) return null;
    if (ghost.vy > 0 && ghost.y >= paddle.y) return { t: t + LOOK_DT, x: ghost.x };
  }
  return null;
}
