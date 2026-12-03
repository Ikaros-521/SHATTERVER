import { describe, expect, it } from 'vitest';
import {
  chargeOf,
  FLIGHT,
  FLIGHT_FIELDS,
  flightLanding,
  hasFlight,
  isLive,
  isSpent,
  MAX_REBOUNDS,
  offWalls,
  startFlight,
  stepFlight,
  WALL_HIT,
  type FlightDrift,
  type Walls,
} from '../src/game/bulletFlight';
import type { ShotSpec } from '../src/game/bossShots';
import type { Bullet } from '../src/game/entities';

/**
 * The flight modules: how a shot flies beyond a straight line, each module on its own and
 * composed — stepped here exactly as the world steps a bullet, against numbers worked out by hand.
 */

const DT = 1 / 60;
const PADDLE = { x: 360, y: 890 };

function shot(over: Partial<Bullet> = {}): Bullet {
  return { id: 0, x: 0, y: 0, vx: 0, vy: 240, r: 8, dead: false, ...over };
}

/** Flies a bullet the way the world does — its modules, then its velocity and what they added — for a while. */
function fly(bullet: Bullet, seconds: number, paddle = PADDLE): Bullet {
  const drift: FlightDrift = { dx: 0, dy: 0 };
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    drift.dx = 0;
    drift.dy = 0;
    stepFlight(bullet, DT, paddle, drift);
    bullet.x += bullet.vx * DT + drift.dx;
    bullet.y += bullet.vy * DT + drift.dy;
  }
  return bullet;
}

const speed = (bullet: Bullet): number => Math.hypot(bullet.vx, bullet.vy);
/** A heading in radians, 0 along +x and π/2 straight down. */
const heading = (bullet: Bullet): number => Math.atan2(bullet.vy, bullet.vx);

describe('the flight modules', () => {
  it('are named for the field of the shot they read, and read no field that is not a flight', () => {
    for (const module of FLIGHT) expect(FLIGHT_FIELDS, module.name).toContain(module.name);
    // A module may lean on more than its own field — the seek on `turn`, the dash on `top` — and
    // a field may be no module at all: a time to live is only waited out.
    expect(FLIGHT.map((module) => module.name)).toEqual(['turn', 'seek', 'accel', 'sway']);
  });

  it('leave the plain bullet alone: no age is ever put on it, and nothing of it is touched', () => {
    const plain = shot({ x: 100, y: 200 });
    expect(isLive(plain)).toBe(false);
    const before = { ...plain };
    const drift: FlightDrift = { dx: 0, dy: 0 };
    stepFlight(plain, DT, PADDLE, drift);
    expect(plain).toEqual(before);
    expect(drift).toEqual({ dx: 0, dy: 0 });
    expect(hasFlight({})).toBe(false);
    // A fuse, a look or a colour is not a flight: the orb and the star fly as they always did.
    const orb: ShotSpec = { fuse: 1.15, visual: 'orb', tint: 0xff0000 };
    expect(hasFlight(orb)).toBe(false);
    expect(hasFlight({ ttl: 3 })).toBe(true);
    expect(hasFlight({ turn: 1 })).toBe(true);
  });

  it('start a shot with its fields copied, its age at nought, and what yields to a Slow Field scaled to the pace', () => {
    const bullet = shot();
    startFlight(
      bullet,
      { turn: 1.2, accel: 300, top: 540, hold: 0.6, sway: 40, swayRate: 4, seek: 1, ttl: 5 },
      0.5,
    );
    expect(isLive(bullet)).toBe(true);
    expect(bullet.age).toBe(0);
    // Its pace and everything that moves with it halved; its clocks just as long.
    expect(bullet.turn).toBeCloseTo(0.6, 10);
    expect(bullet.accel).toBeCloseTo(150, 10);
    expect(bullet.top).toBeCloseTo(270, 10);
    expect(bullet.sway).toBeCloseTo(20, 10);
    expect(bullet.swayRate).toBe(4);
    expect(bullet.hold).toBe(0.6);
    expect(bullet.seek).toBe(1);
    expect(bullet.ttl).toBe(5);
    // Nothing named, nothing put on: no field is left on the bullet as an undefined key that
    // would read as its own.
    const bare = shot();
    startFlight(bare, { ttl: 2 }, 1);
    expect(Object.keys(bare).sort()).toEqual(['age', 'dead', 'id', 'r', 'ttl', 'vx', 'vy', 'x', 'y']);
  });
});

describe('a curl', () => {
  it('flies a circle of radius speed ÷ turn, turning clockwise for a positive turn', () => {
    // Straight down at 240, turning 1.2 radians a second: a circle of radius 200, its centre 200 to
    // the left — a quarter turn brings it level with where it started and 200 to the left.
    // Seventy-eight steps is a quarter turn to within a hair.
    const bullet = shot();
    startFlight(bullet, { turn: 1.2 });
    fly(bullet, 78 * DT);
    // Round by the quarter-turn point — 200 to the left, 200 down, a hair under for the step it
    // took turned — and still 200√2 from where it started, as the far end of a quarter arc is.
    expect(bullet.x).toBeCloseTo(-200, -1);
    expect(bullet.y).toBeCloseTo(200, -1);
    expect(Math.hypot(bullet.x, bullet.y)).toBeCloseTo(200 * Math.SQRT2, -1);
    expect(speed(bullet)).toBeCloseTo(240, 9);
    // Turned a quarter: what went down now goes left.
    expect(heading(bullet)).toBeCloseTo(Math.PI, 1);
    // A negative turn curls the other way, about a centre to the right.
    const back = shot();
    startFlight(back, { turn: -1.2 });
    fly(back, 78 * DT);
    expect(back.x).toBeCloseTo(200, -1);
    expect(heading(back)).toBeCloseTo(0, 1);
  });

  it('keeps its circle, only smaller in time, when a Slow Field slows it', () => {
    // Both its pace and its turn scaled by the same 0.5: half the speed around half the circle in
    // twice the time, to the same place — near enough to be the same path to the eye, a step's
    // worth of the polygon it walks apart.
    const plain = shot();
    startFlight(plain, { turn: 1.2 }, 1);
    fly(plain, 1);
    const slowed = shot({ vx: 0, vy: 120 });
    startFlight(slowed, { turn: 1.2 }, 0.5);
    fly(slowed, 2);
    expect(slowed.x).toBeCloseTo(plain.x, -1);
    expect(slowed.y).toBeCloseTo(plain.y, -1);
  });
});

describe('a seek', () => {
  it('steers towards the paddle no faster than its turn, and flies straight once its time is up', () => {
    // Thrown straight down from well above and to the left of the paddle: the way to it is a turn
    // towards +x, which on this screen is a smaller heading.
    const bullet = shot({ x: 200, y: 200, vy: 240, turn: 1.0 });
    startFlight(bullet, { seek: 1, turn: 1.0 });
    fly(bullet, 0.5);
    const midway = heading(bullet);
    expect(midway).toBeLessThan(Math.PI / 2);
    expect(midway).toBeGreaterThan(Math.PI / 2 - 0.51);
    fly(bullet, 0.5);
    const spent = heading(bullet);
    // Past its second: it holds whatever course it had, wherever the paddle goes.
    fly(bullet, 2, { x: 700, y: 890 });
    expect(heading(bullet)).toBeCloseTo(spent, 9);
  });

  it('turns no faster than a seek without a turn of its own is given one', () => {
    const bullet = shot({ x: 200, y: 200, vy: 240 });
    startFlight(bullet, { seek: 5 });
    fly(bullet, 0.1);
    expect(Math.PI / 2 - heading(bullet)).toBeGreaterThan(0.1);
    expect(Math.PI / 2 - heading(bullet)).toBeLessThan(0.2);
  });

  it('makes a turn named with it only how fast it may steer: it curls not at all, before or after', () => {
    // Dead ahead of the paddle, with a curl named against the clock: nothing to steer for, and
    // no curl either while it seeks or once it has stopped.
    const bullet = shot({ x: 360, y: 200 });
    startFlight(bullet, { seek: 0.1, turn: -2 });
    fly(bullet, 0.5);
    expect(heading(bullet)).toBeCloseTo(Math.PI / 2, 6);
    expect(speed(bullet)).toBe(240);
    // Off to one side, with the same turn: it steers towards the paddle — a smaller heading —
    // however the turn was signed.
    const off = shot({ x: 200, y: 200 });
    startFlight(off, { seek: 1, turn: -1 });
    fly(off, 0.5);
    expect(heading(off)).toBeLessThan(Math.PI / 2);
    expect(heading(off)).toBeGreaterThan(Math.PI / 2 - 0.51);
  });
});

describe('a change of pace', () => {
  it('drifts for its hold, then gathers speed along its heading up to its top, and keeps it', () => {
    const bullet = shot({ vy: 110 });
    startFlight(bullet, { accel: 900, top: 560, hold: 0.8 });
    fly(bullet, 0.7);
    expect(speed(bullet)).toBeCloseTo(110, 9);
    expect(chargeOf(bullet)).toBeCloseTo(0.7 / 0.8, 6);
    fly(bullet, 0.3);
    // Thirteen steps of gathering past its hold: 110 + 900 × 13/60, and its charge spent.
    expect(speed(bullet)).toBeCloseTo(305, 6);
    expect(chargeOf(bullet)).toBe(1);
    fly(bullet, 3);
    expect(speed(bullet)).toBe(560);
    // All along the course it was thrown on: no drift sideways.
    expect(bullet.x).toBeCloseTo(0, 6);
    expect(bullet.vy).toBeGreaterThan(0);
  });

  it('slackens towards its top when its accel is negative, and never past it', () => {
    const bullet = shot({ vy: 400 });
    startFlight(bullet, { accel: -300, top: 120 });
    fly(bullet, 4);
    expect(speed(bullet)).toBe(120);
  });

  it('is no change at all without an accel, however long it holds', () => {
    expect(chargeOf(shot())).toBe(0);
    const bullet = shot();
    startFlight(bullet, { hold: 2 });
    fly(bullet, 1);
    expect(speed(bullet)).toBe(240);
  });
});

describe('a weave', () => {
  it('bends its path a sine wave about its course: a swing of `sway` to either side, `swayRate` a second', () => {
    const bullet = shot({ vy: 200 });
    startFlight(bullet, { sway: 40, swayRate: 4 });
    // Twenty-four steps is 0.4 seconds of its swing: exactly 40 sin(1.6) to the side — the wave
    // itself, to the digit, at any step — and as far along as 200 goes in 0.4 seconds.
    fly(bullet, 24 * DT);
    expect(Math.abs(bullet.x)).toBeCloseTo(40 * Math.sin(1.6), 5);
    expect(bullet.y).toBeCloseTo(80, 6);
    // Forty-seven steps is near enough half a swing: back over its course.
    fly(bullet, 23 * DT);
    expect(Math.abs(bullet.x)).toBeLessThan(1);
    // And its own velocity is untouched: the reported pace is its forward one.
    expect(bullet.vx).toBe(0);
    expect(bullet.vy).toBe(200);
  });
});

describe('composed', () => {
  it('curls and gathers speed at once, each reading only its own fields', () => {
    const bullet = shot();
    startFlight(bullet, { turn: 1.2, accel: 300, top: 480 });
    fly(bullet, 0.5);
    expect(heading(bullet)).toBeCloseTo(Math.PI / 2 + 0.6, 6);
    expect(speed(bullet)).toBeCloseTo(390, 6);
  });
});

describe('time to live', () => {
  it('is up at its ttl, and not before; a shot with none never is', () => {
    const bullet = shot();
    startFlight(bullet, { ttl: 2 });
    fly(bullet, 1.9);
    expect(isSpent(bullet)).toBe(false);
    fly(bullet, 0.2);
    expect(isSpent(bullet)).toBe(true);
    expect(isSpent(shot())).toBe(false);
  });
});

describe('the walls', () => {
  const walls: Walls = { left: 6, right: 714, top: 6 };

  it('turn a shot away from each of the three like a ball, and count the rebound', () => {
    const cases: [Partial<Bullet>, 'left' | 'right' | 'top', number, number][] = [
      // Just inside the left wall, going into it and down: turned back to the right, still going down.
      [{ x: 13, y: 300, vx: -220, vy: 150 }, 'left', 1, 150],
      [{ x: 707, y: 300, vx: 220, vy: 150 }, 'right', -1, 150],
      // Off the ceiling: one thrown upwards comes back down.
      [{ x: 300, y: 13, vx: 60, vy: -200 }, 'top', 60, 1],
    ];
    for (const [over, wall, vx, vy] of cases) {
      const bullet = shot(over);
      expect(offWalls(bullet, walls), wall).toBe(true);
      expect(WALL_HIT.wall, wall).toBe(wall);
      expect(WALL_HIT.broken, wall).toBe(false);
      expect(bullet.rebounds, wall).toBe(1);
      expect(Math.sign(bullet.vx), `${wall}: vx`).toBe(Math.sign(vx));
      // Down the wall's way: its own pace kept.
      if (vy === 1) expect(bullet.vy, wall).toBe(200);
      else expect(bullet.vy, wall).toBe(vy);
      expect(speed(bullet), wall).toBeCloseTo(speed(shot(over)), 9);
    }
    // In the open, nothing happens: no wall, and no rebound counted.
    const free = shot({ x: 300, y: 300 });
    expect(offWalls(free, walls)).toBe(false);
    expect(WALL_HIT.wall).toBe('none');
    expect('rebounds' in free).toBe(false);
    // The shot is kept inside however far past the wall a long step took it.
    const through = shot({ x: -40, y: 300, vx: -220, vy: 150 });
    offWalls(through, walls);
    expect(through.x).toBe(14);
  });

  it('break a shot on the wall after its rebounds, where it stands, and turn it no further', () => {
    expect(MAX_REBOUNDS).toBe(1);
    // Already off one wall: the next one it meets is the end of it, whichever wall that is.
    const cases: [Partial<Bullet>, boolean][] = [
      [{ x: 13, y: 300, vx: -220, vy: 150 }, false],
      [{ x: 300, y: 13, vx: 60, vy: -200 }, true],
    ];
    for (const [over, ceiling] of cases) {
      const bullet = shot({ ...over, rebounds: MAX_REBOUNDS });
      expect(offWalls(bullet, walls)).toBe(true);
      expect(WALL_HIT.broken).toBe(true);
      // Left where it met the wall, still headed into it: the world pops it there.
      expect(bullet.x).toBe(ceiling ? 300 : 14);
      expect(bullet.y).toBe(ceiling ? 14 : 300);
      expect(bullet.vx).toBe(over.vx);
      expect(bullet.vy).toBe(over.vy);
      expect(bullet.rebounds).toBe(MAX_REBOUNDS);
    }
  });

  it('count a corner crossed in one step as one rebound, not two', () => {
    // Into the top-left corner in a single step: both walls are met, but it is one contact —
    // the turn off the ceiling belongs to the same rebound as the turn off the side.
    const corner = shot({ x: 12, y: 12, vx: -100, vy: -100 });
    expect(offWalls(corner, walls)).toBe(true);
    expect(WALL_HIT.broken).toBe(false);
    expect(corner.rebounds).toBe(1);
    expect(corner.vx).toBeGreaterThan(0);
    expect(corner.vy).toBeGreaterThan(0);
    // And having spent its one rebound, the next wall it meets breaks it — corner or plain.
    corner.x = walls.right - 4;
    offWalls(corner, walls);
    expect(WALL_HIT.broken).toBe(true);
  });

  it('leave no shot flatter than the least descent off a side wall, and only one that is on its way down', () => {
    // Dead along the wall: it comes off it falling at half its pace — about 30 degrees — and so is
    // on its way to the floor rather than side to side for ever.
    const flat = shot({ x: 13, y: 300, vx: -220, vy: 0 });
    offWalls(flat, walls);
    expect(flat.vy).toBeCloseTo(0.5 * 220, 9);
    expect(flat.vx).toBeCloseTo(Math.sqrt(220 ** 2 - 110 ** 2), 9);
    expect(speed(flat)).toBeCloseTo(220, 9);
    // A shallow shot, well under the least descent, is brought up to it...
    const shallow = shot({ x: 13, y: 300, vx: -220, vy: 20 });
    offWalls(shallow, walls);
    expect(shallow.vy).toBeCloseTo(0.5 * Math.hypot(220, 20), 9);
    // ...a steeper one keeps the angle it came in at, mirrored...
    const steep = shot({ x: 13, y: 300, vx: -220, vy: 150 });
    offWalls(steep, walls);
    expect(steep.vx).toBe(220);
    expect(steep.vy).toBe(150);
    // ...and one on its way up keeps its course too: the ceiling will bring it down.
    const rising = shot({ x: 13, y: 300, vx: -220, vy: -20 });
    offWalls(rising, walls);
    expect(rising.vx).toBe(220);
    expect(rising.vy).toBe(-20);
    // The ceiling turns a shot straight back the way it came, whatever its angle.
    const up = shot({ x: 300, y: 13, vx: 0, vy: -240 });
    offWalls(up, walls);
    expect(up.vx).toBe(0);
    expect(up.vy).toBe(240);
  });

  it('are where the world and the lookahead agree: a ricochet lands where flying it by hand has it land', () => {
    // Thrown straight up from mid-field: off the ceiling and all the way back down the same column.
    const up = shot({ x: 300, y: 300, vx: 0, vy: -200 });
    startFlight(up, { ttl: 9 });
    const landing = flightLanding(up, PADDLE, walls);
    expect(landing).not.toBeNull();
    // Up 286 and down 876 at 200: 5.8 seconds, to within the lookahead's own step.
    expect(landing!.t).toBeCloseTo((286 + 876) / 200, 1);
    expect(landing!.x).toBeCloseTo(300, 6);
    // Flung into a wall, already off one: the next wall is the end of it, and it never lands.
    const spent = shot({ x: 40, y: 300, vx: -220, vy: 0, rebounds: 1 });
    startFlight(spent, { ttl: 9 });
    expect(flightLanding(spent, PADDLE, walls)).toBeNull();
    // Shots the walls have a hand in: each lands where flying it out by hand has it land — or
    // breaks on its second wall where the hand has it break.
    const byHand = (bullet: Bullet): { t: number; x: number } | null => {
      for (let i = 0; i < 3000; i++) {
        const t = i * DT;
        bullet.x += bullet.vx * DT;
        bullet.y += bullet.vy * DT;
        offWalls(bullet, walls);
        if (WALL_HIT.broken || isSpent(bullet)) return null;
        if (bullet.vy > 0 && bullet.y >= PADDLE.y) return { t, x: bullet.x };
      }
      return null;
    };
    const cases: [Partial<Bullet>, boolean][] = [
      // Along the left wall from low down: turned off it, and down before the far wall.
      [{ x: 40, y: 600, vx: -220, vy: 0 }, true],
      // Up and a little to the right: back off the ceiling, and down before the right wall.
      [{ x: 300, y: 300, vx: 40, vy: -200 }, true],
      // Down the right wall from high up: off it, and down before the left wall.
      [{ x: 700, y: 150, vx: 60, vy: 200 }, true],
      // Up and out: off the side wall, then broken on the ceiling.
      [{ x: 650, y: 200, vx: 200, vy: -120 }, false],
    ];
    for (const [over, lands] of cases) {
      const a = shot(over);
      const b = shot(over);
      startFlight(a, { ttl: 9 });
      startFlight(b, { ttl: 9 });
      const found = flightLanding(a, PADDLE, walls);
      const hand = byHand(b);
      expect(found !== null, JSON.stringify(over)).toBe(lands);
      expect(hand !== null, JSON.stringify(over)).toBe(lands);
      if (!found || !hand) continue;
      // The lookahead steps at half this rate, so it stops up to half a step of its own past the
      // line: a few units along the course.
      expect(found.x).toBeCloseTo(hand.x, -1);
      expect(found.t).toBeCloseTo(hand.t, 1);
    }
  });
});

describe('the lookahead', () => {
  const walls: Walls = { left: 6, right: 714, top: 6 };

  it('lands a straight live shot where the plain arithmetic would', () => {
    const bullet = shot({ x: 300, y: 300, vy: 200 });
    startFlight(bullet, { ttl: 9 });
    const landing = flightLanding(bullet, PADDLE, walls);
    expect(landing).not.toBeNull();
    // To within a step of the lookahead's own.
    // To within a step of the lookahead's own.
    expect(landing!.t).toBeCloseTo((890 - 300) / 200, 1);
    expect(landing!.x).toBeCloseTo(300, 6);
  });

  it('sees where a curling shot comes down, which is not where it is pointing', () => {
    // A gentle curl to the left, 0.15 radians a second: a circle of radius 1333 about a point well
    // to the left, which crosses the paddle's line at x ≈ 162 — worked out from that circle.
    const bullet = shot({ x: 300, y: 300, vy: 200 });
    startFlight(bullet, { turn: 0.15, ttl: 9 });
    const landing = flightLanding(bullet, PADDLE, walls);
    expect(landing).not.toBeNull();
    const theta = Math.asin((PADDLE.y - 300) / (200 / 0.15));
    // Within a couple of units of the circle it walks: the polygon is a step wide.
    expect(landing!.x).toBeCloseTo(300 - 200 / 0.15 + (200 / 0.15) * Math.cos(theta), -1);
    expect(landing!.t).toBeCloseTo(theta / 0.15, 1);
    // The same answer as flying the shot out by hand, step by step, at twice the steps.
    const byHand = shot({ x: 300, y: 300, vy: 200 });
    startFlight(byHand, { turn: 0.15, ttl: 9 });
    for (let i = 0; i < 600 && byHand.y < PADDLE.y; i++) fly(byHand, DT);
    expect(landing!.x).toBeCloseTo(byHand.x, -1);
    expect(landing!.x).toBeLessThan(200);
  });

  it('flies a dash through its hold and its gathering speed', () => {
    const bullet = shot({ x: 300, y: 300, vy: 110 });
    startFlight(bullet, { accel: 900, top: 560, hold: 0.8 });
    const landing = flightLanding(bullet, PADDLE, walls);
    // 88 units in its hold, then 167 gathering to 560, then the last of 590-255 at 560: about 1.9s.
    expect(landing!.t).toBeGreaterThan(1.8);
    expect(landing!.t).toBeLessThan(2.0);
    expect(landing!.x).toBeCloseTo(300, 6);
  });

  it('gives up on a shot that comes to its end first', () => {
    const spent = shot({ x: 300, y: 300, vy: 100 });
    startFlight(spent, { ttl: 2 });
    expect(flightLanding(spent, PADDLE, walls)).toBeNull();
  });

  it('never moves the shot it looks at', () => {
    const bullet = shot({ x: 300, y: 300, turn: 0.9, sway: 30 });
    startFlight(bullet, { turn: 0.9, sway: 30, ttl: 9 });
    const before = { ...bullet };
    flightLanding(bullet, PADDLE, walls);
    expect(bullet).toEqual(before);
  });
});
