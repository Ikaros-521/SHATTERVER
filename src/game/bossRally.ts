import { clamp } from '../core/math';
import { ARENA_W, PADDLE_H, PADDLE_Y, WALL } from './config';
import type { ShotOrigin } from './damageLog';

export const RALLY_LEVELS = { bank: 5, crossing: 10, orbit: 15, fork: 20 } as const;
export type RallyKind = keyof typeof RALLY_LEVELS;
export const RALLY_GOLD = 0xffc545;
export const RALLY_BLUE = 0x4adfff;
export const RALLY_Y = PADDLE_Y - PADDLE_H / 2 - 14;
const CENTER = ARENA_W / 2;

export interface RallyBeat {
  /** Impact time on the enemy clock, including the wind-up. */
  at: number;
  x: number;
  /** Two ends of one stroke. Either end alone is a complete block. */
  alternate?: number;
}

export interface BossRally {
  kind: RallyKind;
  origin: ShotOrigin;
  from: { x: number; y: number };
  beats: RallyBeat[];
  age: number;
  index: number;
}

/** Later bosses rotate the three advanced patterns, starting on a different one each sector. */
export function rallyKind(level: number, turn: number): RallyKind {
  if (level < RALLY_LEVELS.crossing) return 'bank';
  if (level < RALLY_LEVELS.orbit) return 'crossing';
  if (level < RALLY_LEVELS.fork) return turn % 2 === 0 ? 'orbit' : 'crossing';
  const rotation = ['fork', 'crossing', 'orbit'] as const;
  return rotation[(Math.floor((level - RALLY_LEVELS.fork) / 5) + turn) % rotation.length];
}

/** Lock every landing when the tell appears. Pace stretches the whole phrase, including gaps. */
export function rallyBeats(kind: RallyKind, paddleX: number, pace: number): RallyBeat[] {
  const dir = paddleX < CENTER ? 1 : -1;
  const anchor = clamp(paddleX, 200, ARENA_W - 200);
  const beat = (at: number, x: number): RallyBeat => ({ at: at / pace, x });
  switch (kind) {
    case 'bank':
      return [beat(2.15, paddleX + dir * 154)];
    case 'crossing':
      return [beat(2, anchor + dir * 110), beat(2.84, anchor - dir * 110)];
    case 'orbit': {
      const first = anchor + dir * 94;
      return [beat(1.95, first), beat(2.65, anchor - dir * 94), beat(3.35, first)];
    }
    case 'fork':
      return [{ ...beat(2.25, CENTER - 164), alternate: CENTER + 164 }];
  }
}

export function caughtRing(beat: RallyBeat, paddle: { x: number; halfW: number }): 'gold' | 'blue' | null {
  const reach = paddle.halfW + 20;
  const gold = Math.abs(paddle.x - beat.x);
  const blue = beat.alternate === undefined ? Infinity : Math.abs(paddle.x - beat.alternate);
  if (Math.min(gold, blue) > reach) return null;
  return blue < gold ? 'blue' : 'gold';
}

/** All paths end with a straight descent, exactly over the lit bracket. */
export function ringPosition(rally: BossRally, index: number, x: number, age: number) {
  const { from, kind, beats } = rally;
  const t = clamp(age / beats[index].at, 0, 1);
  const u = Math.min(1, t / 0.74);
  const y = from.y + (RALLY_Y - from.y) * t;
  if (kind === 'bank') {
    const wall = x > CENTER ? ARENA_W - WALL - 22 : WALL + 22;
    const bounce = 0.5;
    const along =
      u < bounce
        ? from.x + (wall - from.x) * (u / bounce)
        : wall + (x - wall) * ((u - bounce) / (1 - bounce));
    return { x: along, y };
  }
  const ease = u * u * (3 - 2 * u);
  const mid = from.x + (x - from.x) * ease;
  const wave = Math.sin(u * Math.PI);
  if (kind === 'orbit') {
    const angle = (age / beats[0].at) * Math.PI * 2 + index * ((2 * Math.PI) / 3);
    return { x: mid + wave * Math.cos(angle) * 110, y: y + wave * Math.sin(angle) * 62 };
  }
  const side = x < (kind === 'fork' ? CENTER : (beats[0].x + beats[1].x) / 2) ? -1 : 1;
  const bend = kind === 'fork' ? 88 : -156;
  return { x: mid + side * bend * wave, y };
}
