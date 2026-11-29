import { isSpent, offWalls, stepFlight, WALL_HIT, type FlightDrift } from '../src/game/bulletFlight';
import { ARENA_WALLS, PADDLE_H, PADDLE_Y } from '../src/game/config';
import type { Bullet } from '../src/game/entities';

/**
 * Where thrown shots come down, and whether one paddle can meet them: the fairness a pattern is
 * held to (`boss-patterns.test.ts` throws them against a recording field, `boss-barrage.test.ts`
 * through the world).
 */

const DT = 1 / 60;

/** How far a shot's centre may be from the paddle's and still be blocked: half the paddle, the shot, and the block box's own grace. */
export const REACH = 62 + 8 + 8;

/**
 * How fast the paddle closes on where it is put (`World.updatePaddle` eases it at this many a
 * second), with a moment's notice added: from `d` out, it is within reach of its mark in
 * ln(d ÷ REACH) ÷ 34 seconds.
 */
const PADDLE_EASE = 34;
const PADDLE_NOTICE = 0.05;

/** Landings that come down together — within a frame or two of each other, which no paddle can get between. */
const TOGETHER = 0.03;

export interface Landing {
  /** Seconds after the shot was thrown. */
  t: number;
  x: number;
}

/**
 * When a thrown shot crosses the paddle's line and where, by flying it exactly as the world steps
 * it — every wall it comes off, and the one that breaks it — or null where it never gets there.
 * The paddle is held where it was.
 */
export function lands(thrown: Bullet): Landing | null {
  const shot = { ...thrown };
  const drift: FlightDrift = { dx: 0, dy: 0 };
  for (let i = 0; i < 1500; i++) {
    drift.dx = 0;
    drift.dy = 0;
    stepFlight(shot, DT, { x: 360, y: PADDLE_Y }, drift);
    shot.x += shot.vx * DT + drift.dx;
    shot.y += shot.vy * DT + drift.dy;
    offWalls(shot, ARENA_WALLS);
    // Broken on a wall, spent, or past the paddle's block box without a landing: never gets there.
    if (WALL_HIT.broken || isSpent(shot) || shot.y > PADDLE_Y + PADDLE_H + 8) return null;
    if (shot.vy > 0 && shot.y >= PADDLE_Y) return { t: i * DT, x: shot.x };
  }
  return null;
}

/** Where a thrown shot crosses the paddle's line, or null where it never gets there. */
export function landsAt(thrown: Bullet): number | null {
  const landing = lands(thrown);
  return landing === null ? null : landing.x;
}

/**
 * Whether one paddle can meet every one of these landings: none two at once further apart than
 * its reach, and time enough between the rest to get from one to the next. Null where it can;
 * where it cannot, what it cannot do.
 */
export function coverable(landings: readonly Landing[]): string | null {
  const sorted = [...landings].sort((a, b) => a.t - b.t);
  let at: number | null = null;
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j < sorted.length && sorted[j]!.t - sorted[i]!.t < TOGETHER) j++;
    const together = sorted.slice(i, j);
    const first = Math.min(...together.map((landing) => landing.x));
    const last = Math.max(...together.map((landing) => landing.x));
    if (last - first > 2 * REACH)
      return `${together.length} land at ${first.toFixed(0)}..${last.toFixed(0)}, ${together[0]!.t.toFixed(2)}s in`;
    const mark = (first + last) / 2;
    if (at !== null) {
      const need = PADDLE_NOTICE + Math.log(Math.max(1, Math.abs(mark - at) / REACH)) / PADDLE_EASE;
      if (together[0]!.t - sorted[i - 1]!.t < need)
        return `no time from ${at.toFixed(0)} to ${mark.toFixed(0)} before ${together[0]!.t.toFixed(2)}s`;
    }
    at = mark;
    i = j;
  }
  return null;
}
