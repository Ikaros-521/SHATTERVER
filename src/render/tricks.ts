import { clamp } from '../core/math';
import { ARENA_W, PADDLE_H, WALL } from '../game/config';
import { FAN_STEP, TRICK_CENTER, TRICK_COLORS, trickAngle, trickKind } from '../game/fusion';
import type { TrickPlay } from '../game/tricks';
import type { World } from '../game/world';
import type { Pen } from './batch';

/** A forecast of the opening direction only. Follow one real return through the visual noise. */
export function drawTricks(pen: Pen, world: World, play: TrickPlay, time: number): void {
  const p = world.paddle;
  const top = p.y - PADDLE_H / 2;
  const pulse = 0.65 + 0.2 * Math.sin(time * 8);
  const { pierce, fan, spin } = TRICK_COLORS;
  for (let i = 0; i < 2; i++) {
    const x = p.x + (i ? 9 : -9);
    const y = p.y + 19;
    pen.ring(x, y, 5, 1.5, 0xffdd81, 0.62);
    if (play.charge > i) pen.disc(x, y, 4, pierce, 1, 0.2);
  }
  if (play.reflectUntil > world.time) pen.stroke(p.x, p.y, p.halfW + 6, 13, fan, 3, pulse, 13);
  if (play.focus) {
    const { x, y } = play.focus;
    pen.ring(x, y, 24, 2.2, pierce, pulse);
    pen.ring(x, y, 18, 1, 0xffffff, 0.72);
  }
  for (const [, x, y] of play.pending) pen.ring(x, y, 10 + pulse * 5, 2, 0xffac36, pulse);
  if (play.satellites.length === 2) {
    const [a, b] = play.satellites;
    pen.beam(a.x, a.y, b.x, b.y, 1.25, spin, 0.6);
    for (const { x, y } of play.satellites) {
      pen.disc(x, y, 15, spin, 0.75, 0.9);
      pen.disc(x, y, 8, 0xffdcf5, 0.9, 0.65);
      pen.ring(x, y, 18, 1.3, spin, 0.7);
    }
  }

  let eta = 0.52,
    landing = 0,
    radius = 0;
  for (const ball of world.balls) {
    if (!play.eligible(ball)) continue;
    const shot = play.flight(ball);
    if (shot) pen.ring(ball.x, ball.y, ball.radius + 6, 2.5, TRICK_COLORS[shot], 1);
    if (!play.armed || ball.vy <= 0) continue;
    const dt = (top - ball.radius - ball.y) / ball.vy;
    if (dt < 0 || dt > eta) continue;
    const left = WALL + ball.radius,
      right = ARENA_W - left;
    let x = ball.x + ball.vx * dt;
    if (x < left) x = 2 * left - x;
    if (x > right) x = 2 * right - x;
    landing = x;
    eta = dt;
    radius = ball.radius;
  }
  if (!play.armed) return;
  const center = TRICK_CENTER * p.halfW;
  const mid = top - 4;
  const speed = play.swipeSpeed;
  const sliding = trickKind(0, speed) === 'spin';
  for (const side of [-1, 1]) {
    pen.beam(p.x + side * center, mid, p.x + side * p.halfW, mid, 2.4, sliding ? spin : fan, pulse);
  }
  pen.beam(p.x - center, mid, p.x + center, mid, 3.5, sliding ? spin : pierce, 0.96);
  if (!radius) return;
  const off = clamp((landing - p.x) / p.halfW, -1, 1);
  const kind = trickKind(off, speed);
  const color = TRICK_COLORS[kind];
  const y = top - radius;
  pen.ring(landing, y, 8, 2, color, pulse);
  if (Math.abs(landing - p.x) > p.halfW + radius) return;
  const angle = trickAngle(kind, off, speed);
  const spread = kind === 'fan' ? 2 : 0;
  for (let i = -spread; i <= spread; i++) {
    const count = i === 0 ? 9 : 6;
    for (let j = 1; j <= count; j++) {
      const distance = 17 * j;
      const a = angle + i * FAN_STEP + (kind === 'spin' ? Math.sign(angle) * j * 0.015 : 0);
      const x = landing + Math.sin(a) * distance;
      if (x < WALL || x > ARENA_W - WALL) break;
      pen.disc(x, y - Math.cos(a) * distance, i === 0 ? 3.6 : 2.6, color, 1 - j / (count + 2), 0.54);
    }
  }
}
