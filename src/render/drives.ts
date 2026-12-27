import { clamp, TAU } from '../core/math';
import { ARENA_W, WALL } from '../game/config';
import { arcDrop, DRIVE_Y, JET_DURATION, type DrivePlay, type Wave } from '../game/drivePlay';
import type { World } from '../game/world';
import type { Pen } from './batch';

function star(pen: Pen, x: number, y: number, r: number, time: number, flying: boolean): void {
  const color = 0xffa12e;
  if (flying) {
    pen.light(x, y + r, r, r * 1.95, 0xff6020, 0.47, 0.18);
    for (let i = -2; i <= 2; i++) {
      const tail = 1.6 - Math.abs(i) * 0.37;
      const px = x + i * r * 0.34;
      pen.beam(px, y, px, y + tail * r * 1.65, r * 0.18, color, 0.42, 0);
    }
  }
  pen.light(x, y, r * 1.65, r * 1.65, color, flying ? 0.67 : 0.38, 0.35);
  pen.ring(x, y, r, 3, color, 0.98);
  pen.ring(x, y, r * 0.77, 1.4, 0xffed98, 0.88);
  pen.disc(x, y, r * 0.66, 0xffeeb2, 1.2, 0.45);
  for (let i = 0; i < 12; i++) {
    const phase = (time * 1.65 + i * 0.618) % 1;
    const angle = (i * TAU) / 12 + time * 2 + phase * 1.2;
    const d = r * (1.6 - phase * 1.28);
    pen.disc(x + Math.cos(angle) * d, y + Math.sin(angle) * d, 3.4 + 2 * phase, 0xfff8cb, 0.9);
  }
}

function crescent(pen: Pen, wave: Wave): void {
  const { x, y, vx, radius } = wave;
  const color = vx < 0 ? 0x6da8ff : 0x4dfad5;
  for (let side = -1; side <= 1; side += 2) {
    let px = x,
      py = y;
    for (let k = 1; k <= 12; k++) {
      const u = k / 12;
      const nx = x + side * radius * u,
        ny = y + arcDrop(u);
      const width = 1 - u * u;
      pen.beam(px, py, nx, ny, 2 + 11 * width, color, 0.7, 0.36);
      pen.beam(px, py - width * 3, nx, ny - width * 3, 1.5 + width * 2, 0xeaffff, 0.9);
      if (k < 11) pen.beam(px - vx * 0.018, py + 22, nx - vx * 0.018, ny + 22, 5, color, width * 0.4);
      px = nx;
      py = ny;
    }
    pen.disc(px, py, 6, 0xffffff, 0.95);
  }
}

function plume(pen: Pen, drive: DrivePlay, x: number, time: number): void {
  const water = drive.def.id === 'tidejet';
  const t = JET_DURATION - drive.jet;
  const alpha = Math.min(1, t * 12 + 0.3, drive.jet * 8);
  const width = drive.width;
  const tint = water ? 0x2cabff : 0xff521c;
  const core = water ? 0x77f6ff : 0xffbf43;
  // Ribbons and flecks advance along the same column. Leave the middle transparent for balls.
  for (let lane = -2; lane <= 2; lane++) {
    let px = x + lane * 5;
    let py = DRIVE_Y + 10;
    for (let j = 1; j <= 16; j++) {
      const u = j / 16;
      const wave = Math.sin(u * 21 - time * 15 + lane * 2);
      const spread = water ? 0.83 : u;
      const nx = x + lane * width * 0.48 * spread + wave * (water ? 6 : 16 * u);
      const ny = DRIVE_Y * (1 - u) + WALL;
      const fade = (1 - u * 0.48) * alpha;
      if (nx >= WALL && nx <= ARENA_W - WALL) {
        pen.beam(px, py, nx, ny, water ? 14 : 18 + u * 16, tint, fade * 0.25, 0);
        if (water || (j + lane) % 2 === 0)
          pen.beam(px, py, nx, ny, water ? 2.7 : 5, core, fade * (0.36 + 0.16 * wave), 0.12);
      }
      px = nx;
      py = ny;
    }
  }
  for (let i = 0; i < 61; i++) {
    const u = (time * (0.82 + (i % 7) * 0.036) + i * 0.618) % 1;
    const offset = Math.sin(i * 17.37 + u * (water ? 0.7 : 2));
    const px = x + offset * width * (water ? 1 : u);
    if (px < WALL || px > ARENA_W - WALL) continue;
    const py = DRIVE_Y * (1 - u);
    const k = (1 - u * 0.74) * alpha;
    if (water) {
      if (i % 3 === 0) pen.ring(px, py, 3 + (i % 6), 1.6, core, k);
      else pen.light(px, py, 3.5, 15, core, k, 0.45);
    } else {
      pen.light(px, py, 10 + (i % 13), 34 + (i % 30), tint, k * 0.7, 0.28, offset * 0.2);
      pen.light(px, py + 11, 4, 13, core, k, 0.66);
    }
  }
  pen.light(x, DRIVE_Y, 42, 58, core, alpha * 0.85, 0.4);
}

export function drawDrive(pen: Pen, w: World, drive: DrivePlay): void {
  const x = w.paddle.x;
  const { id, color } = drive.def;
  const time = w.time;
  if (id === 'starcore') {
    const r = 7 + (drive.starRadius - 7) * drive.charge;
    star(pen, x, DRIVE_Y - r - 5, r, time, false);
    if (drive.charge > 0.77) {
      for (const sign of [-1, 1]) pen.beam(x + sign * r, DRIVE_Y - r, x + sign * r, 60, 2, color, 0.44);
    }
  }
  for (const wave of drive.waves) {
    if (id === 'crescent') crescent(pen, wave);
    else star(pen, wave.x, wave.y, wave.radius, time, true);
  }
  if (drive.jet > 0) plume(pen, drive, x, time);
  if (id === 'tidejet') {
    for (const b of w.balls)
      if (b.alive && drive.boosted(b)) pen.ring(b.x, b.y, b.radius + 5, 2.2, color, 0.95);
  }
  const m = drive.merge;
  if (m?.host.alive) {
    const b = m.host;
    pen.ring(b.x, b.y, b.radius + 4, 2.8, color, 1);
    for (let i = 0; i < 3 - m.hits; i++) {
      const a = (i * TAU) / 3 + time * 5;
      const r = b.radius + 9;
      pen.disc(b.x + r * Math.cos(a), b.y + r * Math.sin(a), 7, color, 1);
    }
  }
  if (id === 'crescent' || id === 'coalesce') {
    if (drive.ready && !m)
      for (const side of [-1, 1]) {
        const edge = x + side * w.paddle.halfW;
        pen.beam(edge - side * 8, DRIVE_Y + 14, edge + side * 7, DRIVE_Y - 2, 5, color, 0.92);
      }
  } else {
    const ratio = clamp(drive.jet > 0 ? drive.jet / JET_DURATION : drive.charge, 0, 1);
    const y = w.paddle.y + 33;
    pen.surface(x, y, 42, 2.5, 0x272a44, { radius: 2 });
    if (ratio > 0.025) pen.surface(x, y, 42 * ratio, 2.5, color, { radius: 2 });
  }
}
