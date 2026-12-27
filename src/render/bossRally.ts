import { clamp, TAU } from '../core/math';
import { caughtRing, RALLY_BLUE, RALLY_GOLD, RALLY_Y, ringPosition, type BossRally } from '../game/bossRally';
import type { Pen } from './batch';

const WHITE = 0xfff7e2;

/** A shrinking pair of brackets counts down at the actual contact line. */
function target(pen: Pen, x: number, left: number, color: number, covered: boolean, next: boolean) {
  const y = RALLY_Y;
  const fade = next ? 1 : 0.55;
  const close = clamp(left / 1.8, 0, 1);
  const half = 19 + 39 * close;
  pen.light(x, y + 2, half + 17, 22, color, fade * (covered ? 0.76 : 0.38), 0.32);
  const arrowY = y - 34 - 12 * close;
  for (const side of [-1, 1]) {
    const edge = x + side * half;
    pen.surface(edge, y - 5, 2.2, 12, color, { alpha: fade, radius: 2 });
    pen.surface(edge - side * 6, y + 5, 8, 2.2, color, { alpha: fade, radius: 2 });
    if (next) {
      const rot = (-side * Math.PI) / 4;
      pen.surface(x + side * 7, arrowY, 12, 5, 0x161222, { rot, radius: 3 });
      pen.surface(x + side * 7, arrowY, 11, 3, covered ? WHITE : color, { rot, radius: 2 });
    }
  }
  if (next) {
    pen.beam(x, y - 155, x, y - 40, 2.5, color, 0.35);
    pen.beam(x - half, y, x + half, y, 4, color, covered ? 1 : 0.58);
    if (covered) pen.disc(x, arrowY + 6, 13, color, 0.8);
  }
}

function ring(pen: Pen, rally: BossRally, index: number, x: number, blue: boolean) {
  const color = blue ? RALLY_BLUE : RALLY_GOLD;
  const next = index === rally.index;
  const intensity = next ? 1 : 0.58;
  const { age } = rally;
  const here = ringPosition(rally, index, x, age);
  // The trail and preview both sample the same path, even across the bank.
  let prev = here;
  for (let i = 1; i <= 11; i++) {
    const t = age - i * 0.024;
    if (t < 0) break;
    const p = ringPosition(rally, index, x, t);
    const f = (12 - i) / 12;
    pen.beam(prev.x, prev.y, p.x, p.y, 8 * f, color, intensity * f * 0.5);
    prev = p;
  }
  if (next) {
    const left = rally.beats[index].at - age;
    for (let j = 1; j <= 12; j++) {
      const p = ringPosition(rally, index, x, age + (left * j) / 13);
      pen.disc(p.x, p.y, 4, color, 0.72, 0.8);
    }
  }
  const cx = here.x;
  const cy = here.y;
  const r = next ? 17 : 13;
  pen.surface(cx, cy, r + 2, r + 2, 0x161222, { radius: r + 2, alpha: 0.92 });
  pen.ring(cx, cy, r, 3.2, color, intensity);
  pen.ring(cx, cy, r - 4, 1.1, WHITE, intensity * 0.75);
  pen.light(cx, cy, 27, 27, color, 0.32 * intensity);
  if (blue) {
    for (let i = 0; i < 3; i++) {
      const angle = (TAU * i) / 3 - Math.PI / 2;
      pen.disc(cx + 6 * Math.cos(angle), cy + 6 * Math.sin(angle), 4, WHITE, 1);
    }
  } else {
    pen.surface(cx, cy, 5, 5, WHITE, { rot: Math.PI / 4, radius: 1 });
  }
  if (!next) return;
  for (let i = 0; i < 3; i++) {
    const a = age * 3 + (i * TAU) / 3;
    pen.disc(cx + r * Math.cos(a), cy + r * Math.sin(a), 4, WHITE, 0.95);
  }
}

export function drawRally(pen: Pen, rally: BossRally, paddle: { x: number; halfW: number }): void {
  const { beats, age, index } = rally;
  const beat = beats[index];
  const held = caughtRing(beat, paddle);
  const after = beats[index + 1];
  if (after) target(pen, after.x, after.at - age, RALLY_GOLD, false, false);
  target(pen, beat.x, beat.at - age, RALLY_GOLD, held === 'gold', true);
  if (beat.alternate !== undefined) {
    target(pen, beat.alternate, beat.at - age, RALLY_BLUE, held === 'blue', true);
    ring(pen, rally, index, beat.alternate, true);
  }
  for (let i = beats.length - 1; i >= index; i--) ring(pen, rally, i, beats[i].x, false);
}
