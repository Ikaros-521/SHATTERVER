import { THEME_FACTS, type ThemeId } from '../render/themes/catalog';
import type { ThemeColors, ThemePartKind } from '../render/themes/types';

/**
 * Procedural thumbnails for the theme shelf.
 *
 * The shop is DOM, so a theme's preview cannot be the WebGL scene itself. These small canvas
 * drawings stand in for it: a set's three parts on one strip, and a tile per part. They only
 * have to say what a theme looks like — its colours, its shapes — and the real thing plays
 * behind the shop the moment it is equipped.
 *
 * They carry no text, so there is nothing here for the platform's review to read (AGENTS.md §3),
 * and they are drawn from the theme's data alone: the painters and shaders are never imported.
 */

type Ctx = CanvasRenderingContext2D;
type ScenePainter = (ctx: Ctx, w: number, h: number, c: ThemeColors) => void;
type PartPainter = (ctx: Ctx, x: number, y: number, size: number, c: ThemeColors) => void;

/** The set's preview strip, and each part's tile, in device pixels (shown at about half). */
const STRIP_W = 300;
const STRIP_H = 140;
const TILE = 96;

const TAU = Math.PI * 2;
const cache = new Map<string, string>();

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;
const rgba = (hex: number, alpha: number): string =>
  `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${alpha})`;

function make(width: number, height: number, paint: (ctx: Ctx) => void): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  paint(ctx);
  return canvas.toDataURL();
}

function polygon(ctx: Ctx, points: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** A rod with round ends, lying along x. */
function capsule(ctx: Ctx, x: number, y: number, len: number, thick: number): void {
  const r = thick / 2;
  ctx.beginPath();
  ctx.moveTo(x - len + r, y - r);
  ctx.lineTo(x + len - r, y - r);
  ctx.arc(x + len - r, y, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x - len + r, y + r);
  ctx.arc(x - len + r, y, r, Math.PI / 2, Math.PI * 1.5);
  ctx.closePath();
}

/** The sky and ground of every thumbnail: the theme's depths, with its colour glowing above. */
function base(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, css(c.depths[0]));
  g.addColorStop(1, css(c.depths[2]));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.5, 0, 0, w * 0.5, 0, w * 0.7);
  glow.addColorStop(0, rgba(c.primary, 0.2));
  glow.addColorStop(1, rgba(c.primary, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

// ───────────────────────────── scenes ─────────────────────────────

function sakuraScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  base(ctx, w, h, c);
  const m = Math.min(w, h);
  // The moon, in its halo.
  const mx = w * 0.76;
  const my = h * 0.28;
  disc(ctx, mx, my, m * 0.3, rgba(c.secondary, 0.2));
  disc(ctx, mx, my, m * 0.25, rgba(c.secondary, 0.16));
  disc(ctx, mx, my, m * 0.14, '#fff3e4');
  // Hills, then the nearer ridge, then the pond.
  ctx.fillStyle = '#2b1d58';
  polygon(ctx, [
    [0, h * 0.72],
    [w * 0.18, h * 0.5],
    [w * 0.36, h * 0.66],
    [w * 0.56, h * 0.46],
    [w * 0.78, h * 0.68],
    [w, h * 0.54],
    [w, h],
    [0, h],
  ]);
  ctx.fill();
  ctx.fillStyle = '#170f3c';
  polygon(ctx, [
    [0, h * 0.86],
    [w * 0.26, h * 0.68],
    [w * 0.5, h * 0.84],
    [w * 0.74, h * 0.66],
    [w, h * 0.8],
    [w, h],
    [0, h],
  ]);
  ctx.fill();
  ctx.fillStyle = '#120c30';
  ctx.fillRect(0, h * 0.87, w, h * 0.13);
  ctx.fillStyle = rgba(c.highlight, 0.3);
  ctx.fillRect(w * 0.745, h * 0.87, w * 0.03, h * 0.12);
  // Blossom in the upper corners.
  const bloom: readonly (readonly [number, number])[] = [
    [0.04, 0.12],
    [0.2, 0.04],
    [0.11, 0.32],
    [0.44, 0.05],
    [0.96, 0.07],
    [0.9, 0.3],
  ];
  bloom.forEach(([x, y], i) =>
    disc(
      ctx,
      w * x,
      h * y,
      m * (0.1 + (i % 3) * 0.03),
      i % 2 ? 'rgba(244,160,200,0.55)' : 'rgba(214,140,220,0.5)',
    ),
  );
  // A torii at the left.
  const tx = w * 0.16;
  const ty = h * 0.84;
  const s = m * 0.26;
  ctx.fillStyle = '#6b1626';
  ctx.fillRect(tx - s * 0.3, ty - s, s * 0.07, s);
  ctx.fillRect(tx + s * 0.23, ty - s, s * 0.07, s);
  ctx.fillRect(tx - s * 0.42, ty - s * 0.78, s * 0.84, s * 0.06);
  ctx.fillRect(tx - s * 0.36, ty - s, s * 0.72, s * 0.07);
}

function oceanScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  base(ctx, w, h, c);
  const m = Math.min(w, h);
  // Shafts of daylight, slanting down.
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = css(c.highlight);
  for (let i = 0; i < 4; i++) {
    const x = w * (0.22 + i * 0.2);
    polygon(ctx, [
      [x, 0],
      [x + w * 0.05, 0],
      [x - w * 0.07, h],
      [x - w * 0.12, h],
    ]);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The temple.
  const cx = w * 0.5;
  const ground = h * 0.78;
  const s = m * 0.5;
  ctx.fillStyle = '#0b3a6a';
  ctx.fillRect(cx - s * 0.52, ground - s * 0.05, s * 1.04, s * 0.05);
  for (let i = 0; i < 5; i++) {
    const x = cx + (i - 2) * s * 0.2;
    const tall = i === 2 ? 0.45 : i === 1 || i === 3 ? 0.8 : 1;
    ctx.fillRect(x - s * 0.03, ground - s * 0.05 - s * 0.42 * tall, s * 0.06, s * 0.42 * tall);
  }
  ctx.fillRect(cx - s * 0.46, ground - s * 0.52, s * 0.92, s * 0.05);
  polygon(ctx, [
    [cx - s * 0.5, ground - s * 0.52],
    [cx + s * 0.5, ground - s * 0.52],
    [cx, ground - s * 0.7],
  ]);
  ctx.fill();
  // Its one light.
  const g = ctx.createRadialGradient(cx, ground - s * 0.14, 0, cx, ground - s * 0.14, s * 0.22);
  g.addColorStop(0, rgba(c.highlight, 0.9));
  g.addColorStop(0.3, rgba(c.primary, 0.5));
  g.addColorStop(1, rgba(c.primary, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - s * 0.3, ground - s * 0.4, s * 0.6, s * 0.4);
  ctx.fillStyle = css(c.highlight);
  ctx.fillRect(cx - s * 0.035, ground - s * 0.2, s * 0.07, s * 0.15);
  // Weed and coral, thick at the sides.
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = w * 0.5 + side * w * (0.36 + i * 0.05);
      ctx.strokeStyle = i === 0 ? '#d9717a' : '#2fb9a8';
      ctx.lineWidth = m * 0.03;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.bezierCurveTo(
        x - m * 0.06,
        h * 0.8,
        x + m * 0.06,
        h * 0.7,
        x + (i - 1) * m * 0.05,
        h * (0.46 + i * 0.08),
      );
      ctx.stroke();
    }
  }
  ctx.strokeStyle = rgba(c.highlight, 0.6);
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(w * (0.14 + i * 0.19), h * (0.2 + ((i * 7) % 5) * 0.13), 2 + (i % 3) * 1.5, 0, TAU);
    ctx.stroke();
  }
}

function forestScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  base(ctx, w, h, c);
  const m = Math.min(w, h);
  // Daylight coming down, in shafts.
  const sun = ctx.createRadialGradient(w * 0.55, 0, 0, w * 0.55, 0, w * 0.6);
  sun.addColorStop(0, 'rgba(255,244,190,0.5)');
  sun.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = '#f4ffcf';
  for (let i = 0; i < 4; i++) {
    const x = w * (0.3 + i * 0.13);
    polygon(ctx, [
      [x, 0],
      [x + w * 0.035, 0],
      [x - w * 0.07, h],
      [x - w * 0.1, h],
    ]);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The far wood, and the floor.
  ctx.fillStyle = '#14402a';
  for (let i = 0; i < 9; i++) ctx.fillRect(w * (0.06 + i * 0.11), h * 0.2, w * 0.016, h * 0.6);
  ctx.fillStyle = '#0d2e1a';
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
  // A fall on the right.
  ctx.fillStyle = 'rgba(205,245,250,0.85)';
  ctx.fillRect(w * 0.84, h * 0.16, w * 0.05, h * 0.62);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(w * 0.855, h * 0.16, w * 0.012, h * 0.62);
  // A hut with one lit window.
  const hx = w * 0.66;
  const hy = h * 0.78;
  const s = m * 0.2;
  ctx.fillStyle = '#3a3022';
  ctx.fillRect(hx - s * 0.5, hy - s * 0.6, s, s * 0.6);
  ctx.fillStyle = '#1d4a2c';
  polygon(ctx, [
    [hx - s * 0.62, hy - s * 0.6],
    [hx + s * 0.62, hy - s * 0.6],
    [hx, hy - s * 1.1],
  ]);
  ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(hx - s * 0.12, hy - s * 0.42, s * 0.24, s * 0.22);
  // Two ancients flanking it all.
  ctx.fillStyle = '#2a2014';
  for (const side of [-1, 1]) {
    const x = w * 0.5 + side * w * 0.44;
    polygon(ctx, [
      [x - w * 0.035, 0],
      [x + w * 0.035, 0],
      [x + w * 0.06, h],
      [x - w * 0.06, h],
    ]);
    ctx.fill();
  }
  // Fireflies.
  for (let i = 0; i < 7; i++) {
    disc(ctx, w * (0.12 + i * 0.12), h * (0.3 + ((i * 5) % 7) * 0.08), m * 0.012, 'rgba(226,255,180,0.95)');
  }
}

function wastelandScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  const m = Math.min(w, h);
  const ground = h * 0.74;
  // Dusk: plum overhead, amber where the sun goes down.
  const sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, css(c.depths[0]));
  sky.addColorStop(0.55, '#6e2830');
  sky.addColorStop(1, '#e2702c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, ground);

  // The sun, low on the right, with dust across its lower half.
  const sx = w * 0.78;
  const sy = h * 0.5;
  const sr = m * 0.2;
  const glow = ctx.createRadialGradient(sx, sy, sr * 0.4, sx, sy, sr * 2.6);
  glow.addColorStop(0, rgba(c.primary, 0.55));
  glow.addColorStop(1, rgba(c.primary, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, ground);
  disc(ctx, sx, sy, sr, '#ffd79a');
  ctx.fillStyle = 'rgba(120,36,34,0.5)';
  ctx.fillRect(sx - sr, sy + sr * 0.12, sr * 2, sr * 0.2);
  ctx.fillRect(sx - sr, sy + sr * 0.55, sr * 2, sr * 0.16);

  // Two ranges of flat-topped buttes, each further one paler.
  const range = (colour: string, tops: readonly (readonly [number, number, number])[]): void => {
    ctx.fillStyle = colour;
    for (const [at, half0, tall] of tops) {
      const half = w * half0;
      const top = ground - m * tall;
      polygon(ctx, [
        [w * at - half - m * 0.02, ground],
        [w * at - half, top],
        [w * at + half, top],
        [w * at + half + m * 0.02, ground],
      ]);
      ctx.fill();
    }
  };
  range('#55222a', [
    [0.14, 0.07, 0.2],
    [0.46, 0.1, 0.14],
    [0.93, 0.06, 0.24],
  ]);
  range('#2a1016', [
    [0.3, 0.06, 0.11],
    [0.62, 0.08, 0.08],
    [0.86, 0.05, 0.13],
  ]);

  // Two poles and the wire hanging between them.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1a0c0c';
  ctx.lineWidth = Math.max(1.5, m * 0.012);
  for (const px of [w * 0.22, w * 0.52]) {
    ctx.beginPath();
    ctx.moveTo(px, ground);
    ctx.lineTo(px, ground - m * 0.17);
    ctx.moveTo(px - m * 0.03, ground - m * 0.155);
    ctx.lineTo(px + m * 0.03, ground - m * 0.155);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(w * 0.22, ground - m * 0.165);
  ctx.quadraticCurveTo(w * 0.37, ground - m * 0.11, w * 0.52, ground - m * 0.165);
  ctx.lineWidth = Math.max(1, m * 0.007);
  ctx.stroke();

  // The wind pump, its wheel over the sun.
  const wheelX = w * 0.83;
  const wheelY = ground - m * 0.3;
  ctx.lineWidth = Math.max(1.5, m * 0.014);
  ctx.beginPath();
  ctx.moveTo(wheelX + m * 0.03, ground);
  ctx.lineTo(wheelX + m * 0.006, wheelY);
  ctx.moveTo(wheelX + m * 0.1, ground);
  ctx.lineTo(wheelX + m * 0.03, wheelY);
  ctx.moveTo(wheelX + m * 0.03, wheelY + m * 0.01);
  ctx.lineTo(wheelX + m * 0.14, wheelY + m * 0.03);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i * TAU) / 14 + 0.2;
    ctx.moveTo(wheelX + Math.cos(a) * m * 0.045, wheelY + Math.sin(a) * m * 0.045);
    ctx.lineTo(wheelX + Math.cos(a) * m * 0.09, wheelY + Math.sin(a) * m * 0.09);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(wheelX, wheelY, m * 0.088, 0, TAU);
  ctx.stroke();

  // The ground: cracked earth, dry grass at either foot.
  ctx.fillStyle = css(c.depths[1]);
  ctx.fillRect(0, ground, w, h - ground);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const x = w * (0.03 + i * 0.115);
    const y = ground + (h - ground) * (0.15 + ((i * 5) % 7) * 0.11);
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.05, y + (h - ground) * 0.12);
    ctx.lineTo(x + w * 0.03, y + (h - ground) * 0.3);
  }
  ctx.stroke();
  ctx.strokeStyle = '#c9a45a';
  ctx.lineWidth = Math.max(1, m * 0.01);
  ctx.beginPath();
  for (const at of [0.06, 0.95]) {
    for (let i = 0; i < 5; i++) {
      ctx.moveTo(w * at, h);
      ctx.quadraticCurveTo(
        w * at + (i - 2) * m * 0.01,
        h - m * 0.07,
        w * at + (i - 1.5) * m * 0.025,
        h - m * (0.1 + (i % 3) * 0.03),
      );
    }
  }
  ctx.stroke();
}

function cloudseaScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  const m = Math.min(w, h);
  const sea = h * 0.62;
  const floor = h * 0.84;
  // Day: cobalt overhead, paling to a warm white along the cloud line.
  const sky = ctx.createLinearGradient(0, 0, 0, sea);
  sky.addColorStop(0, css(c.depths[0]));
  sky.addColorStop(0.5, css(c.depths[1]));
  sky.addColorStop(1, '#ece4d2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, sea);

  // The light, high and a touch right of centre.
  const lx = w * 0.56;
  const ly = -m * 0.04;
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, m * 0.8);
  glow.addColorStop(0, rgba(c.primary, 0.65));
  glow.addColorStop(1, rgba(c.primary, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, sea);
  disc(ctx, lx, ly, m * 0.1, '#fffaf0');

  // The sea of cloud: a white floor with mounds standing up out of it.
  ctx.fillStyle = '#f2efe8';
  ctx.fillRect(0, sea - m * 0.01, w, h - sea + m * 0.01);
  const mound = (x: number, rx: number, ry: number): void => {
    const g = ctx.createLinearGradient(0, sea - ry, 0, sea + ry);
    g.addColorStop(0, '#fffdf8');
    g.addColorStop(1, '#b4c1e2');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, sea, rx, ry, 0, 0, TAU);
    ctx.fill();
  };
  mound(w * 0.5, w * 0.36, m * 0.07);
  mound(w * 0.38, w * 0.2, m * 0.13);
  mound(w * 0.62, w * 0.22, m * 0.15);

  // The terrace of white stone the landmarks stand on, its edge catching the light.
  ctx.fillStyle = '#dfe2ee';
  ctx.fillRect(0, floor, w, h - floor);
  ctx.fillStyle = '#fbf9f3';
  ctx.fillRect(0, floor, w, Math.max(1.5, m * 0.014));

  // The great arbor at the left: a dark trunk under masses of gold-green leaf.
  ctx.fillStyle = '#4a3a2c';
  polygon(ctx, [
    [w * 0.13, floor],
    [w * 0.15, floor - m * 0.44],
    [w * 0.19, floor - m * 0.44],
    [w * 0.22, floor],
  ]);
  ctx.fill();
  const crown: readonly (readonly [number, number, number, string])[] = [
    [0.16, 0.44, 0.21, '#6f8a3c'],
    [0.06, 0.38, 0.15, '#7f9a44'],
    [0.26, 0.36, 0.16, '#7f9a44'],
    [0.11, 0.26, 0.14, '#a8ad4e'],
    [0.21, 0.24, 0.13, '#c9bf58'],
    [0.16, 0.15, 0.1, '#f3dc8a'],
  ];
  for (const [x, y, r, colour] of crown) disc(ctx, w * x, h * y, m * r, colour);

  // The colonnade at the right: white columns, one broken short and one a stump, the beam over
  // the two whole ones.
  const half = m * 0.02;
  const column = (x: number, head: number): void => {
    const g = ctx.createLinearGradient(x - half, 0, x + half, 0);
    g.addColorStop(0, '#93a4d6');
    g.addColorStop(0.35, '#ffffff');
    g.addColorStop(1, '#93a4d6');
    ctx.fillStyle = g;
    ctx.fillRect(x - half, head, half * 2, floor - head);
    ctx.fillStyle = '#f6f6fb';
    ctx.fillRect(x - half * 1.5, head, half * 3, m * 0.012);
    ctx.fillRect(x - half * 1.5, floor - m * 0.014, half * 3, m * 0.014);
  };
  const beam = h * 0.5;
  for (const [i, head] of [h * 0.66, beam, beam, h * 0.74].entries()) column(w * (0.64 + i * 0.08), head);
  ctx.fillStyle = '#f1f1f7';
  ctx.fillRect(w * 0.69, beam - m * 0.05, w * 0.14, m * 0.05);
  ctx.fillStyle = css(c.primary);
  ctx.fillRect(w * 0.69, beam - m * 0.05, w * 0.14, Math.max(1, m * 0.008));
}

/** A cumulus in the flat: its shaded base under lit lobes, about `s` half wide, stood on (x, y). */
function cumulus(ctx: Ctx, x: number, y: number, s: number): void {
  const lobes: readonly (readonly [number, number, number])[] = [
    [-0.5, 0.04, 0.3],
    [-0.16, -0.2, 0.4],
    [0.28, -0.1, 0.36],
    [0.6, 0.06, 0.26],
  ];
  ctx.fillStyle = '#a9bcdc';
  ctx.beginPath();
  ctx.moveTo(x - 0.66 * s, y);
  ctx.lineTo(x + 0.7 * s, y);
  ctx.lineTo(x + 0.7 * s, y - 0.1 * s);
  ctx.lineTo(x - 0.66 * s, y - 0.1 * s);
  ctx.closePath();
  ctx.fill();
  for (const [dx, dy, r] of lobes)
    disc(ctx, x + dx * s + r * s * 0.07, y + dy * s + r * s * 0.07, r * s, '#a9bcdc');
  for (const [dx, dy, r] of lobes)
    disc(ctx, x + dx * s - r * s * 0.1, y + dy * s - r * s * 0.12, r * s * 0.88, '#ffffff');
}

/** A whole round melon of radius `r`, lit from the upper left. */
function melon(ctx: Ctx, x: number, y: number, r: number): void {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r * 1.1);
  g.addColorStop(0, '#6fd47c');
  g.addColorStop(1, '#2a8a3c');
  disc(ctx, x, y, r, g);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = '#16582a';
  for (const at of [-0.5, 0, 0.5]) {
    ctx.beginPath();
    ctx.ellipse(x + at * r, y, r * 0.11, r * (1 - Math.abs(at) * 0.6), 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  disc(ctx, x - r * 0.45, y - r * 0.5, r * 0.16, 'rgba(255,255,255,0.8)');
}

function plumeScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  const m = Math.min(w, h);
  const ground = h * 0.7;
  // A summer sky: deep overhead, pale at the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, css(c.depths[1]));
  sky.addColorStop(0.72, '#7ab7ea');
  sky.addColorStop(1, '#d3e9f9');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, ground);
  // The light she came down by, off the top of the frame.
  const glow = ctx.createRadialGradient(w * 0.5, -h * 0.25, 0, w * 0.5, -h * 0.25, h * 1.2);
  glow.addColorStop(0, 'rgba(255,250,240,0.6)');
  glow.addColorStop(1, 'rgba(255,250,240,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, ground);

  cumulus(ctx, w * 0.27, ground - m * 0.2, m * 0.4);
  cumulus(ctx, w * 0.76, ground - m * 0.22, m * 0.44);

  // Far hills in the day's haze, then the meadow.
  ctx.fillStyle = '#86a9b2';
  polygon(ctx, [
    [0, ground - h * 0.06],
    [w * 0.22, ground - h * 0.13],
    [w * 0.46, ground - h * 0.07],
    [w * 0.72, ground - h * 0.14],
    [w, ground - h * 0.08],
    [w, ground],
    [0, ground],
  ]);
  ctx.fill();
  ctx.fillStyle = '#37752f';
  ctx.fillRect(0, ground, w, h - ground);

  // The great tree on the left: its trunk, then the leaf masses, lit towards the upper left.
  const tx = w * 0.17;
  const ty = ground + m * 0.02;
  const s = m * 0.68;
  ctx.fillStyle = '#4a3323';
  ctx.fillRect(tx - s * 0.035, ty - s * 0.46, s * 0.07, s * 0.46);
  const masses: readonly (readonly [number, number, number])[] = [
    [0, 0.6, 0.3],
    [-0.3, 0.64, 0.24],
    [0.3, 0.64, 0.24],
    [-0.14, 0.82, 0.2],
    [0.18, 0.84, 0.18],
    [-0.08, 0.98, 0.15],
    [0.06, 1.04, 0.11],
  ];
  for (const [dx, dy, r] of masses) disc(ctx, tx + dx * s, ty - dy * s, r * s, '#1f5a2a');
  for (const [dx, dy, r] of masses)
    disc(ctx, tx + dx * s - r * s * 0.14, ty - dy * s - r * s * 0.14, r * s * 0.7, '#4f9a3c');

  // The melon patch on the right: a fence, and melons lying before it.
  const fx = w * 0.66;
  const fh = m * 0.17;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6b4d30';
  ctx.lineWidth = Math.max(1, m * 0.012);
  for (let i = 0; i < 6; i++) {
    const px = fx + i * w * 0.056;
    ctx.beginPath();
    ctx.moveTo(px, ground + m * 0.01);
    ctx.lineTo(px, ground - fh);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(fx - m * 0.01, ground - fh * 0.72);
  ctx.lineTo(fx + 5 * w * 0.056 + m * 0.01, ground - fh * 0.72);
  ctx.moveTo(fx - m * 0.01, ground - fh * 0.3);
  ctx.lineTo(fx + 5 * w * 0.056 + m * 0.01, ground - fh * 0.3);
  ctx.stroke();
  for (const at of [0.67, 0.75, 0.84, 0.93]) melon(ctx, w * at, ground + m * 0.1, m * 0.06);

  // Feathers, always coming down.
  const drift: readonly (readonly [number, number, number, number])[] = [
    [0.07, 0.12, 0.14, 0.6],
    [0.46, 0.08, 0.11, 2.2],
    [0.58, 0.3, 0.13, 0.9],
    [0.9, 0.16, 0.12, 2.6],
    [0.33, 0.36, 0.1, 1.4],
  ];
  for (const [at, up, len, turn] of drift)
    feather(ctx, w * at, h * up, len * m, turn, '#fffdfd', css(c.primary));
}

// ───────────────────────────── the flat, slanted sets ─────────────────────────────

/** A plate about (x, y), half `len` long and `thick` across, `cut` off each corner its mask
 * names: 1 the top left, 2 the top right, 4 the bottom right, 8 the bottom left. The path is
 * left open, for the caller to fill or stroke. */
function plate(ctx: Ctx, x: number, y: number, len: number, thick: number, cut: number, mask = 15): void {
  const k = Math.min(cut, len, thick / 2);
  const l = mask & 1 ? k : 0;
  const r = mask & 2 ? k : 0;
  const b = mask & 4 ? k : 0;
  const f = mask & 8 ? k : 0;
  polygon(ctx, [
    [x - len + l, y - thick / 2],
    [x + len - r, y - thick / 2],
    [x + len, y - thick / 2 + r],
    [x + len, y + thick / 2 - b],
    [x + len - b, y + thick / 2],
    [x - len + f, y + thick / 2],
    [x - len, y + thick / 2 - f],
    [x - len, y - thick / 2 + l],
  ]);
}

/** A bar rising one unit for every two across (falling, when `falling`), from (x, y): `len`
 * along it, `thick` across. */
function slash(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  thick: number,
  style: string,
  falling = false,
): void {
  const dx = 2 / Math.hypot(2, 1);
  const dy = (falling ? 1 : -1) / Math.hypot(2, 1);
  const nx = -dy * thick * 0.5;
  const ny = dx * thick * 0.5;
  ctx.fillStyle = style;
  polygon(ctx, [
    [x + nx, y + ny],
    [x + dx * len + nx, y + dy * len + ny],
    [x + dx * len - nx, y + dy * len - ny],
    [x - nx, y - ny],
  ]);
  ctx.fill();
}

/** A chevron with its point at (x, y): `wide` across, `drop` from the point down to its ends. */
function chevron(
  ctx: Ctx,
  x: number,
  y: number,
  wide: number,
  drop: number,
  thick: number,
  style: string,
): void {
  ctx.strokeStyle = style;
  ctx.lineWidth = thick;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(x - wide / 2, y + drop);
  ctx.lineTo(x, y);
  ctx.lineTo(x + wide / 2, y + drop);
  ctx.stroke();
}

/** A four-point sparkle about (x, y): two thin diamonds crossed. */
function sparkle(ctx: Ctx, x: number, y: number, r: number, style: string): void {
  const w = r * 0.28;
  ctx.fillStyle = style;
  for (const [a, b] of [
    [r, w],
    [w, r],
  ]) {
    polygon(ctx, [
      [x, y - a],
      [x + b, y],
      [x, y + a],
      [x - b, y],
    ]);
    ctx.fill();
  }
}

function valorScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  const m = Math.min(w, h);
  // The navy hall, lighter towards the upper right.
  const g = ctx.createLinearGradient(0, h, w, 0);
  g.addColorStop(0, css(c.depths[0]));
  g.addColorStop(1, css(c.depths[2]));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // The stands: a dot for every seat that has its light on, tier on tier.
  ctx.fillStyle = rgba(c.highlight, 0.3);
  for (let tier = 0; tier < 5; tier++)
    for (let i = 0; i < 30; i++) {
      if ((i * 7 + tier * 5) % 4 === 0) continue;
      ctx.fillRect(w * 0.03 + i * w * 0.033, h * 0.08 + tier * h * 0.085, m * 0.012, m * 0.012);
    }
  // The floor, and the red line at its far edge.
  ctx.fillStyle = rgba(c.depths[0], 0.78);
  ctx.fillRect(0, h * 0.8, w, h * 0.2);
  ctx.fillStyle = rgba(c.primary, 0.9);
  ctx.fillRect(0, h * 0.8 - m * 0.01, w, m * 0.02);
  // A red slab running up the diagonal with a ivory line over it, and a roof line on the far side.
  slash(ctx, -m * 0.1, h * 1.04, w * 0.62, m * 0.12, css(c.primary));
  slash(ctx, -m * 0.1, h * 1.04 - m * 0.15, w * 0.62, m * 0.016, css(c.highlight));
  slash(ctx, w * 0.38, -m * 0.06, w * 0.62, m * 0.014, css(c.highlight));
  // The badge: a plate with every corner cut, holding a red half-diamond and two ivory bars.
  ctx.save();
  plate(ctx, w * 0.2, h * 0.36, m * 0.13, m * 0.2, m * 0.05);
  ctx.fillStyle = css(c.depths[0]);
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = css(c.primary);
  polygon(ctx, [
    [w * 0.16, h * 0.36 - m * 0.07],
    [w * 0.23, h * 0.36],
    [w * 0.16, h * 0.36 + m * 0.07],
    [w * 0.09, h * 0.36],
  ]);
  ctx.fill();
  ctx.fillStyle = css(c.highlight);
  ctx.fillRect(w * 0.235, h * 0.36 - m * 0.028, m * 0.1, m * 0.02);
  ctx.fillRect(w * 0.235, h * 0.36 + m * 0.008, m * 0.07, m * 0.02);
  ctx.restore();
  plate(ctx, w * 0.2, h * 0.36, m * 0.13, m * 0.2, m * 0.05);
  ctx.strokeStyle = css(c.highlight);
  ctx.lineWidth = m * 0.014;
  ctx.stroke();
  // Chevrons stacked in the right column: two in ivory, the lowest in red.
  for (let i = 0; i < 3; i++)
    chevron(
      ctx,
      w * 0.84,
      h * 0.4 + i * m * 0.13,
      m * 0.3,
      m * 0.1,
      m * 0.055,
      i === 2 ? css(c.primary) : css(c.highlight),
    );
}

function gildedScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  const m = Math.min(w, h);
  ctx.fillStyle = css(c.depths[0]);
  ctx.fillRect(0, 0, w, h);
  // Gold from high above the field: a wash, and rays that fall from it.
  const wash = ctx.createRadialGradient(w * 0.5, -h * 0.3, 0, w * 0.5, -h * 0.3, h * 1.5);
  wash.addColorStop(0, rgba(c.primary, 0.5));
  wash.addColorStop(1, rgba(c.primary, 0));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = rgba(c.primary, 0.1);
  for (let i = -5; i <= 5; i++) {
    const s = i / 5;
    polygon(ctx, [
      [w * 0.5 + s * w * 0.05, 0],
      [w * 0.5 + s * w * 0.05 + w * 0.02, 0],
      [w * 0.5 + s * w * 0.62 + w * 0.06, h * 0.8],
      [w * 0.5 + s * w * 0.62 - w * 0.02, h * 0.8],
    ]);
    ctx.fill();
  }
  // Gold dust.
  ctx.fillStyle = rgba(c.highlight, 0.7);
  for (let i = 0; i < 26; i++) {
    ctx.fillRect((((i * 61) % 97) / 97) * w, (((i * 37 + 11) % 89) / 89) * h * 0.78, m * 0.014, m * 0.014);
  }
  // The crimson carpet, the gold line at its far edge, and the grid ruled on it.
  const carpet = ctx.createLinearGradient(0, h * 0.8, 0, h);
  carpet.addColorStop(0, '#3a0c18');
  carpet.addColorStop(1, '#1c060d');
  ctx.fillStyle = carpet;
  ctx.fillRect(0, h * 0.8, w, h * 0.2);
  ctx.strokeStyle = rgba(c.primary, 0.9);
  ctx.lineWidth = m * 0.014;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.8);
  ctx.lineTo(w, h * 0.8);
  ctx.stroke();
  ctx.strokeStyle = rgba(c.primary, 0.28);
  ctx.lineWidth = 1;
  for (const at of [0.12, 0.3, 0.7, 0.88]) {
    ctx.beginPath();
    ctx.moveTo(w * at, h * 0.8);
    ctx.lineTo(w * 0.5 + (at - 0.5) * w * 0.16, h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, h * 0.9);
  ctx.lineTo(w, h * 0.9);
  ctx.stroke();
  // Two laurel branches rising from the foot, open towards the top, a leaf at every step.
  const bx = w * 0.24;
  const by = h * 0.46;
  const reach = m * 0.24;
  const gold = css(c.primary);
  ctx.strokeStyle = gold;
  ctx.lineWidth = m * 0.016;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(bx, by, reach, Math.PI * 0.56, Math.PI * 1.38);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx, by, reach, Math.PI * 1.62, Math.PI * 2.44);
  ctx.stroke();
  ctx.fillStyle = gold;
  for (let i = 0; i < 9; i++) {
    for (const side of [1, -1]) {
      const a = Math.PI * (0.62 + i * 0.085) + (side > 0 ? 0 : Math.PI * 1.76 - i * Math.PI * 0.17);
      ctx.beginPath();
      ctx.ellipse(
        bx + Math.cos(a) * reach,
        by + Math.sin(a) * reach,
        m * 0.034,
        m * 0.013,
        a + Math.PI / 2 + (i % 2 ? 0.9 : -0.7),
        0,
        TAU,
      );
      ctx.fill();
    }
  }
  // The medallion: two gold rings, a tick outside every thirty degrees, a gem at its heart.
  const mx = w * 0.82;
  const my = h * 0.58;
  const mr = m * 0.19;
  ctx.strokeStyle = gold;
  ctx.lineWidth = m * 0.02;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = m * 0.008;
  ctx.beginPath();
  ctx.arc(mx, my, mr * 0.8, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = m * 0.014;
  ctx.lineCap = 'butt';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(a) * mr * 1.06, my + Math.sin(a) * mr * 1.06);
    ctx.lineTo(mx + Math.cos(a) * mr * 1.22, my + Math.sin(a) * mr * 1.22);
    ctx.stroke();
  }
  gem(ctx, mx, my, mr * 0.42, c);
}

function neonScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  const m = Math.min(w, h);
  const ground = h * 0.8;
  const sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, css(c.depths[0]));
  sky.addColorStop(1, css(c.depths[2]));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // The sun in bands, its pink and cyan parts split off either side, setting behind the city.
  const sx = w * 0.8;
  const sy = ground;
  const sr = m * 0.36;
  ctx.lineWidth = m * 0.02;
  const fringes: readonly (readonly [number, string])[] = [
    [-m * 0.02, css(c.primary)],
    [m * 0.02, css(c.secondary)],
  ];
  for (const [shift, tone] of fringes) {
    ctx.strokeStyle = tone;
    ctx.beginPath();
    ctx.arc(sx + shift, sy, sr, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, sr, Math.PI, TAU);
  ctx.clip();
  const sun = ctx.createLinearGradient(0, sy - sr, 0, sy);
  sun.addColorStop(0, '#f2d23a');
  sun.addColorStop(0.5, css(c.primary));
  sun.addColorStop(1, '#5a1d73');
  ctx.fillStyle = sun;
  ctx.fillRect(sx - sr, sy - sr, sr * 2, sr);
  // Its cut lines, opening wider the lower they lie: each one shows the sky again.
  ctx.fillStyle = sky;
  for (let k = 0; k < 6; k++)
    ctx.fillRect(sx - sr, sy - sr * 0.5 + k * sr * 0.09, sr * 2, sr * (0.012 + 0.028 * k));
  ctx.restore();
  // A far street, a haze before the sun, then the near one: dark, edged in two colours, lit.
  ctx.fillStyle = rgba(c.depths[2], 0.55);
  for (const [x0, wide, tall] of [
    [0.1, 0.1, 0.6],
    [0.33, 0.12, 0.72],
    [0.55, 0.1, 0.56],
    [0.7, 0.14, 0.62],
  ])
    ctx.fillRect(w * x0, ground - m * tall, w * wide, m * tall);
  let lot = 7;
  for (const [x0, wide, tall] of [
    [0.0, 0.08, 0.2],
    [0.09, 0.06, 0.34],
    [0.17, 0.08, 0.46],
    [0.27, 0.06, 0.3],
    [0.36, 0.09, 0.52],
    [0.47, 0.07, 0.36],
    [0.56, 0.06, 0.44],
    [0.64, 0.08, 0.26],
    [0.87, 0.08, 0.32],
    [0.95, 0.06, 0.22],
  ]) {
    const left = w * x0;
    const top = ground - m * tall;
    ctx.fillStyle = '#0d0618';
    ctx.fillRect(left, top, w * wide, m * tall);
    const edge = m * 0.014;
    ctx.fillStyle = css(c.secondary);
    ctx.fillRect(left, top, edge, m * tall);
    ctx.fillStyle = css(c.primary);
    ctx.fillRect(left + w * wide - edge, top, edge, m * tall);
    const pane = m * 0.026;
    for (let py = top + pane; py < ground - pane; py += pane * 2)
      for (let px = left + pane * 1.4; px < left + w * wide - pane * 1.4; px += pane * 2) {
        lot = (lot * 1103515245 + 12345) & 0x7fffffff;
        if (lot % 1000 > 380) continue;
        ctx.fillStyle = css(lot % 3 === 0 ? c.highlight : lot % 3 === 1 ? c.primary : c.secondary);
        ctx.fillRect(px, py, pane, pane);
      }
  }
  // The ground under the line: pink along the line, ruled in cyan.
  ctx.fillStyle = '#0c0514';
  ctx.fillRect(0, ground, w, h - ground);
  ctx.fillStyle = rgba(c.primary, 0.9);
  ctx.fillRect(0, ground - m * 0.008, w, m * 0.016);
  ctx.strokeStyle = rgba(c.secondary, 0.6);
  ctx.lineWidth = m * 0.012;
  for (const at of [0.06, 0.2, 0.36, 0.64, 0.8, 0.94]) {
    ctx.beginPath();
    ctx.moveTo(w * at, ground);
    ctx.lineTo(w * 0.5 + (at - 0.5) * w * 0.2, h);
    ctx.stroke();
  }
  for (const at of [0.86, 0.93]) ctx.fillRect(0, h * at, w, m * 0.01);
  // Bars that have slipped out of place, and scanlines over all of it.
  ctx.fillStyle = css(c.primary);
  ctx.fillRect(0, h * 0.3, w * 0.3, m * 0.02);
  ctx.fillStyle = css(c.highlight);
  ctx.fillRect(w * 0.1, h * 0.62, w * 0.26, m * 0.022);
  ctx.fillStyle = css(c.secondary);
  ctx.fillRect(w * 0.55, h * 0.2, w * 0.16, m * 0.02);
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
}

function twinfallScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  base(ctx, w, h, c);
  const m = Math.min(w, h);
  // The dusk, warming to gold along the horizon.
  const band = ctx.createLinearGradient(0, h * 0.52, 0, h * 0.86);
  band.addColorStop(0, rgba(0xe8b84a, 0));
  band.addColorStop(1, rgba(0xe8b84a, 0.3));
  ctx.fillStyle = band;
  ctx.fillRect(0, h * 0.52, w, h * 0.34);
  // The twin worlds, low and touching, each rimmed in the blue of its air.
  for (const side of [-1, 1]) {
    const x = w * 0.5 + side * m * 0.155;
    const y = h * 0.74;
    const r = m * 0.165;
    const sea = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
    sea.addColorStop(0, '#6ea8e8');
    sea.addColorStop(1, '#152a52');
    disc(ctx, x, y, r, sea);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
    ctx.fillStyle = 'rgba(64, 140, 84, 0.75)';
    ctx.fillRect(x - r * 0.7, y - r * 0.5, r * 0.62, r * 0.5);
    ctx.fillRect(x + r * 0.15, y + r * 0.1, r * 0.7, r * 0.55);
    ctx.restore();
    ctx.lineWidth = m * 0.014;
    ctx.strokeStyle = 'rgba(130, 200, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
  }
  // The star where they touch: a knot of light, a level ray and its halo.
  const sx = w * 0.5;
  const sy = h * 0.74 - m * 0.045;
  const burst = ctx.createRadialGradient(sx, sy, 0, sx, sy, m * 0.24);
  burst.addColorStop(0, 'rgba(255, 244, 214, 0.95)');
  burst.addColorStop(1, 'rgba(255, 244, 214, 0)');
  ctx.fillStyle = burst;
  ctx.fillRect(sx - m * 0.24, sy - m * 0.24, m * 0.48, m * 0.48);
  ctx.fillStyle = '#fff6dc';
  ctx.fillRect(sx - m * 0.16, sy - m * 0.008, m * 0.32, m * 0.016);
  disc(ctx, sx, sy, m * 0.02, '#fff6dc');
  // The near ridge, black against the dusk.
  ctx.fillStyle = '#0d0918';
  polygon(ctx, [
    [0, h * 0.9],
    [w * 0.3, h * 0.82],
    [w * 0.55, h * 0.92],
    [w * 0.8, h * 0.84],
    [w, h * 0.9],
    [w, h],
    [0, h],
  ]);
  ctx.fill();
  // The great tree in the left column, a gold vein in its trunk.
  ctx.fillStyle = '#16301f';
  ctx.fillRect(w * 0.135, h * 0.66, m * 0.022, m * 0.17);
  ctx.fillStyle = rgba(0xe8b84a, 0.8);
  ctx.fillRect(w * 0.142, h * 0.68, m * 0.008, m * 0.13);
  disc(ctx, w * 0.15, h * 0.58, m * 0.11, 'rgba(46, 122, 68, 0.85)');
  disc(ctx, w * 0.21, h * 0.63, m * 0.07, 'rgba(46, 122, 68, 0.8)');
  // The white tower in the right column, its lamp shedding light about it.
  const lamp = ctx.createRadialGradient(w * 0.865, h * 0.49, 0, w * 0.865, h * 0.49, m * 0.1);
  lamp.addColorStop(0, 'rgba(255, 240, 205, 0.8)');
  lamp.addColorStop(1, 'rgba(255, 240, 205, 0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(w * 0.765, h * 0.39, m * 0.2, m * 0.2);
  ctx.fillStyle = 'rgba(226, 224, 214, 0.75)';
  ctx.fillRect(w * 0.853, h * 0.5, m * 0.026, m * 0.3);
  ctx.fillStyle = 'rgba(226, 224, 214, 0.92)';
  ctx.fillRect(w * 0.846, h * 0.478, m * 0.04, m * 0.024);
}

function snowlightScene(ctx: Ctx, w: number, h: number, c: ThemeColors): void {
  base(ctx, w, h, c);
  const m = Math.min(w, h);
  const lot = (i: number, k: number): number => {
    const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  // The stars, each a point of white or pale gold.
  for (let i = 0; i < 26; i++) {
    disc(ctx, lot(i, 1) * w, lot(i, 2) * h * 0.5, m * (0.006 + 0.006 * lot(i, 3)), lot(i, 4) < 0.3 ? '#ffe9b8' : '#eef4ff');
  }
  // The aurora: two ribbons waving across the upper sky, mint along their lower edge, violet above.
  for (const [yc, phase, reach] of [
    [0.27, 0.0, 0.2],
    [0.4, 2.1, 0.16],
  ] as const) {
    const wave = (x: number): number => Math.sin((x / w) * Math.PI * 1.7 + phase) * h * 0.035;
    ctx.beginPath();
    ctx.moveTo(0, h * yc + wave(0));
    for (let i = 1; i <= 24; i++) ctx.lineTo((w * i) / 24, h * yc + wave((w * i) / 24));
    for (let i = 24; i >= 0; i--) ctx.lineTo((w * i) / 24, h * (yc - reach) + wave((w * i) / 24) * 0.6);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, h * (yc - reach), 0, h * yc);
    g.addColorStop(0, 'rgba(150, 120, 220, 0)');
    g.addColorStop(0.45, 'rgba(150, 120, 220, 0.22)');
    g.addColorStop(0.86, 'rgba(95, 230, 180, 0.5)');
    g.addColorStop(1, 'rgba(140, 255, 210, 0.7)');
    ctx.fillStyle = g;
    ctx.fill();
    // Rays standing up from its lower edge, kept within the ribbon.
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = `rgba(150, 255, 215, ${0.05 + 0.1 * lot(i, phase + 5)})`;
      const x = ((i + 0.5) / 12) * w;
      ctx.fillRect(x - m * 0.012, h * (yc - reach * (0.5 + 0.5 * lot(i, 9))), m * 0.024, h * reach);
    }
    ctx.restore();
  }
  // The range under snow, with the line of snow along its crests.
  const crest = [
    [0, 0.64],
    [0.18, 0.56],
    [0.36, 0.63],
    [0.52, 0.55],
    [0.72, 0.64],
    [0.88, 0.58],
    [1, 0.63],
  ] as const;
  const ridge = (drop: number): [number, number][] =>
    crest.map(([fx, fy]) => [fx * w, (fy + drop) * h]);
  ctx.fillStyle = '#243757';
  polygon(ctx, [...ridge(0), [w, h], [0, h]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(168, 190, 224, 0.8)';
  polygon(ctx, [...ridge(0), ...ridge(0.035).reverse()]);
  ctx.fill();
  // The drift.
  const snow = ctx.createLinearGradient(0, h * 0.76, 0, h);
  snow.addColorStop(0, '#c4d2e8');
  snow.addColorStop(1, '#7f98c0');
  ctx.fillStyle = snow;
  ctx.fillRect(0, h * 0.76, w, h * 0.24);
  // The woods along the foot of the range, some with one warm lamp on them.
  for (let i = 0; i < 14; i++) {
    const x = ((i + 0.5) / 14) * w;
    const s = m * (0.05 + 0.035 * lot(i, 6));
    ctx.fillStyle = '#0c1c28';
    polygon(ctx, [
      [x - s * 0.55, h * 0.8],
      [x + s * 0.55, h * 0.8],
      [x, h * 0.8 - s * 1.5],
    ]);
    ctx.fill();
    if (lot(i, 7) < 0.36) disc(ctx, x, h * 0.8 - s * 1.05, m * 0.012, '#ffd27a');
  }
  // The lit spruce in the left column: tiers of boughs with snow on their upper slopes and a
  // string of lamps under each rim, a star over the top and gifts at its foot.
  const tx = w * 0.17;
  const foot = h * 0.875;
  const th = m * 0.62;
  const lamps = ['#ff5a6a', '#ffcf6a', '#7fe0ff', '#fff2d0'];
  ctx.fillStyle = '#4a3020';
  ctx.fillRect(tx - m * 0.018, foot - th * 0.16, m * 0.036, th * 0.18);
  const lampAt: [number, number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const u = i / 4;
    const yc = foot - th * (0.86 - u * 0.72);
    const half = m * (0.045 + 0.095 * u);
    const tier = m * 0.1 + m * 0.07 * u;
    ctx.fillStyle = '#123a2b';
    polygon(ctx, [
      [tx - half, yc + tier],
      [tx + half, yc + tier],
      [tx, yc - tier],
    ]);
    ctx.fill();
    // Snow on the upper slope of the tier only: a third of it or so, as in the scene itself, so the
    // tree reads green with snow on it and not as a white one.
    ctx.fillStyle = 'rgba(240, 246, 255, 0.93)';
    polygon(ctx, [
      [tx - half * 0.68, yc - tier * 0.1],
      [tx + half * 0.68, yc - tier * 0.1],
      [tx, yc - tier * 0.96],
    ]);
    ctx.fill();
    // The boughs showing through under the snow, in a ragged line.
    ctx.fillStyle = '#16452f';
    polygon(ctx, [
      [tx - half * 0.72, yc + tier],
      [tx + half * 0.72, yc + tier],
      [tx + half * 0.7, yc - tier * 0.02],
      [tx + half * 0.42, yc + tier * 0.1],
      [tx + half * 0.14, yc - tier * 0.26],
      [tx - half * 0.18, yc + tier * 0.06],
      [tx - half * 0.46, yc - tier * 0.22],
      [tx - half * 0.72, yc + tier * 0.04],
    ]);
    ctx.fill();
    for (const side of [-1, 1]) {
      for (const along of [0.46, 0.84]) {
        lampAt.push([tx + side * half * along, yc + tier * (1 - along) + m * 0.006, lot(i * 7 + side + 3, along)]);
      }
    }
  }
  for (const [lx, ly, pick] of lampAt) disc(ctx, lx, ly, m * 0.013, lamps[Math.min(3, Math.floor(pick * 4))]!);
  // Gifts at its foot.
  const gifts: readonly (readonly [number, number, string, string])[] = [
    [-0.1, 0.085, '#d8303f', '#ffd166'],
    [0.085, 0.07, '#2f9e62', '#9fe3ff'],
    [-0.005, 0.055, '#4a78c8', '#ff8a94'],
  ];
  for (const [dx, size, paper, ribbon] of gifts) {
    const gx = tx + dx * m;
    const gs = size * m;
    ctx.fillStyle = paper;
    ctx.fillRect(gx - gs / 2, foot - gs * 0.78, gs, gs * 0.78);
    ctx.fillStyle = ribbon;
    ctx.fillRect(gx - gs * 0.08, foot - gs * 0.78, gs * 0.16, gs * 0.78);
    ctx.fillRect(gx - gs / 2, foot - gs * 0.78, gs, gs * 0.14);
    disc(ctx, gx - gs * 0.14, foot - gs * 0.86, gs * 0.15, ribbon);
    disc(ctx, gx + gs * 0.14, foot - gs * 0.86, gs * 0.15, ribbon);
  }
  // The star over the top.
  const top = foot - th;
  const star = ctx.createRadialGradient(tx, top, 0, tx, top, m * 0.11);
  star.addColorStop(0, 'rgba(255, 236, 170, 0.9)');
  star.addColorStop(1, 'rgba(255, 236, 170, 0)');
  ctx.fillStyle = star;
  ctx.fillRect(tx - m * 0.11, top - m * 0.11, m * 0.22, m * 0.22);
  sparkle(ctx, tx, top, m * 0.06, '#fff6dc');
  // The wreath in the right column: pine with berries, a bow and two bells under it.
  const wx = w * 0.84;
  const wy = h * 0.47;
  const wr = m * 0.125;
  ctx.fillStyle = '#d8303f';
  ctx.fillRect(wx - m * 0.008, wy - wr - m * 0.05, m * 0.016, m * 0.05);
  ctx.lineWidth = m * 0.05;
  ctx.strokeStyle = '#1d5c3c';
  ctx.beginPath();
  ctx.arc(wx, wy, wr, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(214, 228, 246, 0.5)';
  ctx.lineWidth = m * 0.016;
  ctx.beginPath();
  ctx.arc(wx, wy, wr - m * 0.012, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6 + 0.5;
    disc(ctx, wx + Math.cos(a) * wr, wy + Math.sin(a) * wr, m * 0.016, '#e2333f');
  }
  for (const side of [-1, 1]) disc(ctx, wx + side * m * 0.03, wy + wr + m * 0.012, m * 0.026, '#e2333f');
  disc(ctx, wx, wy + wr + m * 0.014, m * 0.012, '#b81f2e');
  for (const [dx, dy] of [
    [-0.022, 0.058],
    [0.024, 0.066],
  ] as const) {
    disc(ctx, wx + dx * m, wy + wr + dy * m, m * 0.024, '#f3c766');
    disc(ctx, wx + dx * m - m * 0.007, wy + wr + dy * m - m * 0.007, m * 0.006, '#fff4d6');
    ctx.fillStyle = '#7a4a10';
    ctx.fillRect(wx + dx * m - m * 0.022, wy + wr + dy * m + m * 0.018, m * 0.044, m * 0.008);
  }
}

const SCENES: Record<ThemeId, ScenePainter> = {
  sakura: sakuraScene,
  ocean: oceanScene,
  forest: forestScene,
  wasteland: wastelandScene,
  cloudsea: cloudseaScene,
  valor: valorScene,
  gilded: gildedScene,
  neon: neonScene,
  plume: plumeScene,
  twinfall: twinfallScene,
  snowlight: snowlightScene,
};

// ───────────────────────────── paddles ─────────────────────────────
// Each is drawn about (x, y): `len` is its half length, `thick` its thickness.

/** A gear's outline: `teeth` flat-topped ones about (x, y), from `root` to `tip`, turned by `turn`. */
function gearPath(
  ctx: Ctx,
  x: number,
  y: number,
  teeth: number,
  root: number,
  tip: number,
  turn: number,
): void {
  const step = TAU / teeth;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = turn + i * step;
    const corners: readonly (readonly [number, number])[] = [
      [a - step * 0.5, root],
      [a - step * 0.22, root],
      [a - step * 0.16, tip],
      [a + step * 0.16, tip],
      [a + step * 0.22, root],
    ];
    corners.forEach(([ang, rad], k) => {
      const px = x + Math.cos(ang) * rad;
      const py = y + Math.sin(ang) * rad;
      if (i === 0 && k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
  }
  ctx.closePath();
}

/** Where rust has got through, as a share of the half length either way and how far it spreads. */
const RUST_PATCHES: readonly (readonly [number, number])[] = [
  [-0.74, 0.16],
  [-0.42, 0.09],
  [0.36, 0.2],
  [0.8, 0.1],
];

function wastelandPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  const rust = css(c.secondary);
  // The beam: steel with sky light along its top, rusted in patches, riveted through its middle.
  const steel = ctx.createLinearGradient(0, y - thick / 2, 0, y + thick / 2);
  steel.addColorStop(0, '#cdd3db');
  steel.addColorStop(0.28, '#5c636f');
  steel.addColorStop(1, '#272c35');
  ctx.save();
  ctx.shadowColor = rust;
  ctx.shadowBlur = thick * 0.9;
  ctx.fillStyle = steel;
  capsule(ctx, x, y, len, thick);
  ctx.fill();
  ctx.restore();
  ctx.save();
  capsule(ctx, x, y, len, thick);
  ctx.clip();
  ctx.fillStyle = rgba(c.secondary, 0.75);
  for (const [at, spread] of RUST_PATCHES) {
    ctx.beginPath();
    ctx.ellipse(x + len * at, y + thick * 0.12, len * spread, thick * 0.3, 0, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 9; i++) {
    const at = ((i + 0.5) / 9) * 2 - 1;
    if (Math.abs(at) < 0.2) continue;
    disc(ctx, x + len * at, y, Math.max(0.8, thick * 0.1), '#c9c6c0');
  }
  ctx.restore();

  // A hex nut capping either end; a gear in the middle, on a hub.
  for (const side of [-1, 1]) {
    const nx = x + side * (len + thick * 0.55);
    gearPath(ctx, nx, y, 6, thick * 0.98, thick * 1.1, side * 0.26);
    ctx.fillStyle = rust;
    ctx.fill();
    gearPath(ctx, nx, y, 6, thick * 0.42, thick * 0.5, side * 0.26);
    ctx.fillStyle = css(c.depths[1]);
    ctx.fill();
  }
  const root = thick * 1.3;
  const tip = thick * 1.7;
  gearPath(ctx, x, y, 9, root, tip, 0.17);
  ctx.fillStyle = rust;
  ctx.fill();
  gearPath(ctx, x, y, 9, root * 0.62, root, 0.17);
  ctx.fillStyle = 'rgba(255,230,184,0.35)';
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const a = 0.17 + (i * TAU) / 4 + TAU / 8;
    ctx.strokeStyle = rust;
    ctx.lineWidth = Math.max(1, thick * 0.16);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * thick * 0.3, y + Math.sin(a) * thick * 0.3);
    ctx.lineTo(x + Math.cos(a) * root * 0.7, y + Math.sin(a) * root * 0.7);
    ctx.stroke();
  }
  gearPath(ctx, x, y, 6, 0, thick * 0.32, 0.4);
  ctx.fillStyle = css(c.highlight);
  ctx.fill();
}
type ThumbPaddle = (ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors) => void;

/** The collision box as a bar of light in the theme's colours. */
function bar(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors, alpha = 1): void {
  const g = ctx.createLinearGradient(x - len, 0, x + len, 0);
  g.addColorStop(0, css(c.secondary));
  g.addColorStop(0.5, css(c.primary));
  g.addColorStop(1, css(c.secondary));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = css(c.primary);
  ctx.shadowBlur = thick * 1.6;
  ctx.fillStyle = g;
  capsule(ctx, x, y, len, thick);
  ctx.fill();
  ctx.restore();
}

function blossom(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5 - Math.PI / 2;
    disc(ctx, x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5, css(c.primary));
  }
  disc(ctx, x, y, r * 0.32, '#fff0c8');
}

function sakuraPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  for (const side of [-1, 1]) {
    // A fan opened upwards from either end, leaning out.
    const px = x + side * len * 0.9;
    const reach = thick * 3.4;
    const from = -Math.PI / 2 + (side > 0 ? -0.9 : -0.4);
    const to = -Math.PI / 2 + (side > 0 ? 0.4 : 0.9);
    ctx.beginPath();
    ctx.moveTo(px, y);
    ctx.arc(px, y, reach, from, to);
    ctx.closePath();
    ctx.fillStyle = rgba(c.secondary, 0.4);
    ctx.fill();
    ctx.strokeStyle = rgba(c.highlight, 0.9);
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= 4; i++) {
      const a = from + ((to - from) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px + Math.cos(a) * reach, y + Math.sin(a) * reach);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(px, y, reach, from, to);
    ctx.stroke();
    blossom(ctx, x + side * len * 0.66, y, thick * 0.95, c);
  }
  bar(ctx, x, y, len, thick, c);
}

function oceanPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  bar(ctx, x, y, len, thick, c, 0.85);
  for (const side of [-1, 1]) {
    // A crest rising from the tip and hooking over, away from the paddle.
    const bx = x + side * len;
    const rise = thick * 3.2;
    const out = thick * 1.9;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = css(c.primary);
    ctx.shadowBlur = thick;
    for (const [width, stroke] of [
      [thick * 0.7, css(c.primary)],
      [thick * 0.22, css(c.highlight)],
    ] as const) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(bx - side * thick * 0.4, y + thick * 0.4);
      ctx.bezierCurveTo(
        bx,
        y - rise * 0.4,
        bx + side * out * 0.2,
        y - rise,
        bx + side * out,
        y - rise * 0.92,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.strokeStyle = rgba(c.highlight, 0.8);
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x + (i - 1) * len * 0.5, y - thick * (1.6 + i * 0.5), thick * 0.22 + i, 0, TAU);
    ctx.stroke();
  }
}

function forestPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  // The bough: bowed up at its ends, a lighter ridge along its top.
  const bow = thick * 0.9;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [width, stroke, lift, blur] of [
    [thick, '#8a6440', 0, thick],
    [thick * 0.3, '#b98d5c', thick * 0.18, 0],
  ] as const) {
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = blur;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x - len, y - bow - lift);
    ctx.quadraticCurveTo(x, y + bow * 0.5 - lift, x + len, y - bow - lift);
    ctx.stroke();
  }
  ctx.restore();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lx = x + side * len * (0.58 + i * 0.18);
      const ly = y - bow * 0.5 + (i === 1 ? thick * 1.2 : -thick * 1.2);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(side * (i === 1 ? 0.6 : -0.6));
      ctx.fillStyle = css(i === 1 ? c.primary : c.secondary);
      ctx.beginPath();
      ctx.ellipse(0, 0, thick * 1.1, thick * 0.45, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
  // The life gem.
  const g = ctx.createLinearGradient(x, y - thick * 1.3, x, y + thick * 1.3);
  g.addColorStop(0, css(c.highlight));
  g.addColorStop(1, css(c.secondary));
  ctx.save();
  ctx.shadowColor = css(c.primary);
  ctx.shadowBlur = thick * 2;
  ctx.fillStyle = g;
  polygon(ctx, [
    [x, y - thick * 1.3],
    [x + thick * 0.85, y],
    [x, y + thick * 1.3],
    [x - thick * 0.85, y],
  ]);
  ctx.fill();
  ctx.restore();
}

/** A thin wing's membrane: where along the half length it roots, its reach in thicknesses, its lean from upright, its half-angle, its tint. */
const PRISM_WINGS: readonly (readonly [number, number, number, number, string])[] = [
  [0.4, 3.6, 0.1, 0.4, 'rgba(185,194,245,0.55)'],
  [0.66, 4.8, 0.42, 0.44, 'rgba(189,245,220,0.55)'],
  [0.9, 4.2, 0.8, 0.42, 'rgba(255,217,207,0.55)'],
];

function cloudseaPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  // Three films of thin wing a side, the outer ones leaning further out, each its own tint.
  for (const side of [-1, 1]) {
    for (const [root, reach, lean, half, tint] of PRISM_WINGS) {
      const px = x + side * len * root;
      const r = thick * reach;
      const mid = -Math.PI / 2 + side * lean;
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.arc(px, y, r, mid - half, mid + half);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 3; i++) {
        const a = mid - half + (half * 2 * i) / 3;
        ctx.beginPath();
        ctx.moveTo(px, y);
        ctx.lineTo(px + Math.cos(a) * r, y + Math.sin(a) * r);
        ctx.stroke();
      }
    }
  }
  // The bar: white light in a gold bloom.
  const g = ctx.createLinearGradient(0, y - thick / 2, 0, y + thick / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, css(c.depths[2]));
  ctx.save();
  ctx.shadowColor = css(c.primary);
  ctx.shadowBlur = thick * 1.6;
  ctx.fillStyle = g;
  capsule(ctx, x, y, len, thick);
  ctx.fill();
  ctx.restore();
  // The blue bead the wings grow from.
  disc(ctx, x, y, thick * 0.62, css(c.secondary));
  disc(ctx, x - thick * 0.18, y - thick * 0.18, thick * 0.2, 'rgba(255,255,255,0.9)');
}

function valorPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  // The frame in red, the face in ivory, every corner cut; a mint diamond at the heart.
  plate(ctx, x, y, len + thick * 0.22, thick * 1.44, thick * 0.5);
  ctx.fillStyle = css(c.primary);
  ctx.fill();
  plate(ctx, x, y, len, thick, thick * 0.44);
  ctx.fillStyle = css(c.highlight);
  ctx.fill();
  ctx.fillStyle = css(c.secondary);
  polygon(ctx, [
    [x, y - thick * 0.36],
    [x + thick * 0.36, y],
    [x, y + thick * 0.36],
    [x - thick * 0.36, y],
  ]);
  ctx.fill();
}

function gildedPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  // An obsidian plate in a gold frame, the top left and bottom right corners cut; a gem at the
  // heart and a sparkle at either end.
  plate(ctx, x, y, len + thick * 0.2, thick * 1.4, thick * 0.5, 5);
  ctx.fillStyle = css(c.primary);
  ctx.fill();
  plate(ctx, x, y, len, thick, thick * 0.46, 5);
  ctx.fillStyle = '#0d0a10';
  ctx.fill();
  gem(ctx, x, y, thick * 0.5, c);
  for (const side of [-1, 1]) sparkle(ctx, x + side * len * 0.58, y, thick * 0.3, css(c.highlight));
}

function neonPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  // Two frames that have slipped a frame: cyan to the left, pink to the right, each cut on its
  // own diagonal; the black plate over them; a lemon zigzag through it.
  plate(ctx, x - thick * 0.16, y, len + thick * 0.16, thick * 1.3, thick * 0.55, 10);
  ctx.fillStyle = css(c.secondary);
  ctx.fill();
  plate(ctx, x + thick * 0.16, y, len + thick * 0.16, thick * 1.3, thick * 0.55, 5);
  ctx.fillStyle = css(c.primary);
  ctx.fill();
  plate(ctx, x, y, len - thick * 0.04, thick * 0.94, thick * 0.5);
  ctx.fillStyle = '#0d0618';
  ctx.fill();
  ctx.strokeStyle = css(c.highlight);
  ctx.lineWidth = thick * 0.16;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (let i = 0; i <= 12; i++)
    ctx.lineTo(x - len * 0.7 + (i / 12) * len * 1.4, y + (i % 2 ? thick * 0.26 : -thick * 0.26));
  ctx.stroke();
}

function twinfallPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  // A dark bough in a green rim, a thread of gold running along inside it, buds on its top edge.
  capsule(ctx, x, y, len + thick * 0.25, thick * 1.5);
  ctx.fillStyle = css(c.secondary);
  ctx.fill();
  capsule(ctx, x, y, len, thick);
  ctx.fillStyle = '#122b1a';
  ctx.fill();
  // The vein, brightest at its middle.
  const vein = ctx.createLinearGradient(x - len, y, x + len, y);
  vein.addColorStop(0, rgba(0xe8b84a, 0.15));
  vein.addColorStop(0.5, 'rgba(255, 214, 120, 0.9)');
  vein.addColorStop(1, rgba(0xe8b84a, 0.15));
  ctx.strokeStyle = vein;
  ctx.lineWidth = thick * 0.24;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - len * 0.92, y);
  ctx.lineTo(x + len * 0.92, y);
  ctx.stroke();
  // The leaf buds along the top.
  for (const u of [-0.55, 0.05, 0.6]) disc(ctx, x + u * len, y - thick * 0.62, thick * 0.13, '#ffd678');
}

function snowlightPaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  // A stick of candy: red under white stripes wound slantwise, a ridge of snow along its top, a
  // shade under it and a line of gloss above its middle.
  const span = len + thick;
  ctx.save();
  capsule(ctx, x, y, len, thick);
  ctx.clip();
  ctx.fillStyle = '#e2374a';
  ctx.fillRect(x - span, y - thick, span * 2, thick * 2);
  ctx.fillStyle = '#fbfdff';
  const step = thick * 1.15;
  for (let sx = x - span; sx < x + span; sx += step * 2) {
    polygon(ctx, [
      [sx, y + thick],
      [sx + step, y + thick],
      [sx + step + thick * 1.2, y - thick],
      [sx + thick * 1.2, y - thick],
    ]);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(90, 10, 20, 0.26)';
  ctx.fillRect(x - span, y + thick * 0.3, span * 2, thick);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.fillRect(x - span, y - thick * 0.46, span * 2, thick * 0.1);
  ctx.fillStyle = '#f4f8ff';
  ctx.fillRect(x - span, y - thick, span * 2, thick * 0.36);
  ctx.restore();
  for (const side of [-1, 1]) sparkle(ctx, x + side * len * 0.86, y - thick * 0.9, thick * 1.1, css(c.highlight));
}

const PADDLES: Record<ThemeId, ThumbPaddle> = {
  sakura: sakuraPaddle,
  ocean: oceanPaddle,
  forest: forestPaddle,
  wasteland: wastelandPaddle,
  cloudsea: cloudseaPaddle,
  valor: valorPaddle,
  gilded: gildedPaddle,
  neon: neonPaddle,
  plume: plumePaddle,
  twinfall: twinfallPaddle,
  snowlight: snowlightPaddle,
};

// ───────────────────────────── balls ─────────────────────────────
// Each is drawn about (x, y); `size` is its radius.

function halo(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.8);
  g.addColorStop(0, rgba(c.primary, 0.55));
  g.addColorStop(1, rgba(c.primary, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.8, 0, TAU);
  ctx.fill();
}

/** A cut stone pointing up, in a diagonal light. */
function gem(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors, tall = 1.2): void {
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, css(c.highlight));
  g.addColorStop(0.45, css(c.primary));
  g.addColorStop(1, css(c.secondary));
  ctx.fillStyle = g;
  polygon(ctx, [
    [x, y - r * tall],
    [x + r, y],
    [x, y + r * tall],
    [x - r, y],
  ]);
  ctx.fill();
  ctx.fillStyle = rgba(c.highlight, 0.55);
  polygon(ctx, [
    [x, y - r * tall * 0.5],
    [x + r * 0.5, y],
    [x, y + r * tall * 0.5],
    [x - r * 0.5, y],
  ]);
  ctx.fill();
}

function sakuraBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  halo(ctx, x, y, r, c);
  ctx.strokeStyle = rgba(c.primary, 0.8);
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.85, 0, TAU);
  ctx.stroke();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, css(c.primary));
  disc(ctx, x, y, r, g);
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 - 0.4;
    ctx.save();
    ctx.translate(x + Math.cos(a) * r * 1.55, y + Math.sin(a) * r * 1.55);
    ctx.rotate(a);
    ctx.fillStyle = css(c.highlight);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.42, r * 0.24, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function oceanBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  halo(ctx, x, y, r * 0.9, c);
  // The skin of water.
  ctx.strokeStyle = rgba(c.highlight, 0.75);
  ctx.lineWidth = r * 0.1;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.6, 0, TAU);
  ctx.stroke();
  gem(ctx, x, y, r, c);
  disc(ctx, x - r * 0.62, y - r * 0.62, r * 0.22, 'rgba(255,255,255,0.95)');
}

function forestBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  halo(ctx, x, y, r * 0.9, c);
  ctx.strokeStyle = rgba(c.primary, 0.75);
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.6, 0, TAU);
  ctx.stroke();
  gem(ctx, x, y, r, c);
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 0.5;
    disc(ctx, x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6, r * 0.14, css(c.highlight));
  }
}

function wastelandBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  halo(ctx, x, y, r * 0.9, c);
  // A toothed steel ring, well outside the core it rides around.
  gearPath(ctx, x, y, 10, r * 1.68, r * 2.0, 0.3);
  ctx.moveTo(x + r * 1.6, y);
  ctx.arc(x, y, r * 1.6, 0, TAU);
  ctx.fillStyle = css(c.secondary);
  ctx.fill('evenodd');
  const core = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r * 1.58);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.6, css(c.primary));
  core.addColorStop(1, rgba(c.secondary, 0.9));
  disc(ctx, x, y, r * 1.58, core);
  // Sparks thrown off it.
  for (let i = 0; i < 5; i++) {
    const a = 1.1 + i * 1.3;
    const d = r * (2.25 + (i % 2) * 0.35);
    disc(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.09, css(c.highlight));
  }
}

function cloudseaBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  halo(ctx, x, y, r * 0.9, c);
  // The thin blue ring, well outside the core.
  ctx.strokeStyle = '#5f8fee';
  ctx.lineWidth = Math.max(1.5, r * 0.14);
  ctx.beginPath();
  ctx.arc(x, y, r * 1.9, 0, TAU);
  ctx.stroke();
  // The core: white at its heart, gold at its rim.
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r * 1.5);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, css(c.primary));
  g.addColorStop(1, rgba(c.primary, 0));
  disc(ctx, x, y, r * 1.5, g);
  // Three beads riding the ring, each its own tint.
  const tints: readonly string[] = ['#b9c2f5', '#bdf5dc', '#ffd9cf'];
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 0.6;
    const bx = x + Math.cos(a) * r * 2.2;
    const by = y + Math.sin(a) * r * 2.2;
    disc(ctx, bx, by, r * 0.34, tints[i] ?? '#ffffff');
    disc(ctx, bx - r * 0.1, by - r * 0.1, r * 0.11, 'rgba(255,255,255,0.95)');
  }
}

/**
 * A feather lying along +x from (x, y), `len` long: a white vane that widens a third of the way
 * along and comes to a point, blushed to `blush` at its tip, with its quill through the middle.
 * The edge is only faintly lined: a strong line is all that shows of a feather this small.
 */
function feather(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  turn: number,
  fill = '#fffdfd',
  blush = '#f7a7a1',
): void {
  const vane = (t: number): number =>
    Math.max(Math.sin(Math.PI * Math.min(((t - 0.15) / 0.85) * 1.04, 1)), 0) ** 0.55 * 0.15 * len;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const steps = 10;
  for (let i = 1; i <= steps; i++) ctx.lineTo((i / steps) * len, -vane(i / steps));
  for (let i = steps; i >= 1; i--) ctx.lineTo((i / steps) * len, vane(i / steps));
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, fill);
  g.addColorStop(0.62, fill);
  g.addColorStop(1, blush);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(176,140,150,0.4)';
  ctx.lineWidth = 0.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len * 0.92, 0);
  ctx.strokeStyle = 'rgba(232,198,206,0.95)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

function plumePaddle(ctx: Ctx, x: number, y: number, len: number, thick: number, c: ThemeColors): void {
  const reach = thick * 0.52;
  // The flight feathers: shortest and steepest at the middle, longest and flattest at the tips.
  const n = Math.max(3, Math.round(len / 11));
  for (const side of [-1, 1]) {
    for (let i = n - 1; i >= 0; i--) {
      const u = (i + 0.6) / (n - 0.4);
      const length = reach * (1.9 + 2.8 * u ** 1.25);
      const angle = 1.3 - 1.26 * u ** 1.2;
      feather(
        ctx,
        x + side * len * u,
        y + thick * 0.1,
        length,
        side > 0 ? angle : Math.PI - angle,
        '#fffdfd',
        css(c.primary),
      );
    }
  }
  // The arm of the wing: white, warmed to pink along its lower edge.
  const g = ctx.createLinearGradient(0, y - thick / 2, 0, y + thick / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#ffd9e0');
  ctx.save();
  ctx.shadowColor = rgba(c.primary, 0.55);
  ctx.shadowBlur = thick * 0.9;
  ctx.fillStyle = g;
  capsule(ctx, x, y, len, thick);
  ctx.fill();
  ctx.restore();
  // The coverts over their roots, then her silver ring at the middle.
  for (const side of [-1, 1]) {
    for (let i = 2; i >= 0; i--) {
      const u = (i + 0.7) / 2.7;
      const length = reach * (1.4 + u);
      const angle = 1.2 - 0.9 * u;
      feather(
        ctx,
        x + side * len * u,
        y + thick * 0.36,
        length,
        side > 0 ? angle : Math.PI - angle,
        '#fffdfd',
      );
    }
  }
  const ring = thick * 0.26;
  ctx.strokeStyle = '#e3cfc6';
  ctx.lineWidth = Math.max(1, thick * 0.07);
  ctx.beginPath();
  ctx.arc(x, y, ring, 0, TAU);
  ctx.stroke();
  disc(ctx, x, y, ring * 0.42, css(c.primary));
}

function plumeBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  // A soft ring of pink light well outside the rind, and the melon whole inside it.
  ctx.strokeStyle = rgba(c.primary, 0.6);
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.7, 0, TAU);
  ctx.stroke();
  melon(ctx, x, y, r * 1.12);
  // A feather or two left behind it.
  feather(ctx, x - r * 1.9, y + r * 1.5, r * 1.1, -0.6, '#fffdfd', css(c.primary));
  feather(ctx, x + r * 1.2, y + r * 2.0, r * 0.9, -1.9, '#fffdfd', css(c.primary));
}

function valorBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  halo(ctx, x, y, r, c);
  // A thin red diamond ring well outside the hot core, which stays white.
  ctx.strokeStyle = css(c.primary);
  ctx.lineWidth = r * 0.3;
  ctx.lineJoin = 'miter';
  polygon(ctx, [
    [x, y - r * 1.9],
    [x + r * 1.9, y],
    [x, y + r * 1.9],
    [x - r * 1.9, y],
  ]);
  ctx.stroke();
  disc(ctx, x, y, r * 0.95, css(c.highlight));
  disc(ctx, x, y, r * 0.6, '#ffffff');
}

function gildedBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  halo(ctx, x, y, r, c);
  ctx.strokeStyle = css(c.primary);
  ctx.lineWidth = r * 0.34;
  ctx.lineJoin = 'miter';
  polygon(ctx, [
    [x, y - r * 1.75],
    [x + r * 1.75, y],
    [x, y + r * 1.75],
    [x - r * 1.75, y],
  ]);
  ctx.stroke();
  // The thin crimson ring outside it, turned the other way.
  ctx.strokeStyle = css(c.secondary);
  ctx.lineWidth = r * 0.14;
  ctx.strokeRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
  disc(ctx, x, y, r * 0.95, css(c.highlight));
  disc(ctx, x, y, r * 0.6, '#ffffff');
}

function neonBall(ctx: Ctx, x: number, y: number, r: number, c: ThemeColors): void {
  halo(ctx, x, y, r, c);
  // Two clusters of squares, the pink one set a little off the cyan one.
  const cell = r * 1.05;
  for (let i = -2; i < 2; i++)
    for (let j = -2; j < 2; j++) {
      const lot = ((i + 7) * 31 + (j + 11) * 17) % 10;
      if (lot > 5) continue;
      ctx.fillStyle = css(lot < 2 ? c.highlight : lot < 4 ? c.secondary : c.primary);
      ctx.fillRect(
        x + (i + 0.5) * cell - cell * 0.42 + (lot % 2 ? r * 0.12 : -r * 0.12),
        y + (j + 0.5) * cell - cell * 0.42,
        cell * 0.84,
        cell * 0.84,
      );
    }
  disc(ctx, x, y, r * 0.95, css(c.highlight));
  disc(ctx, x, y, r * 0.6, '#ffffff');
}

function twinfallBall(ctx: Ctx, x: number, y: number, r: number, _c: ThemeColors): void {
  // A small world: sea, land, a drift of cloud and a rim of air.
  const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.2);
  glow.addColorStop(0, 'rgba(111, 168, 255, 0.4)');
  glow.addColorStop(1, 'rgba(111, 168, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, TAU);
  ctx.fill();
  const sea = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
  sea.addColorStop(0, '#6ea8e8');
  sea.addColorStop(1, '#152a52');
  disc(ctx, x, y, r, sea);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = 'rgba(64, 140, 84, 0.85)';
  ctx.fillRect(x - r * 0.8, y - r * 0.45, r * 0.75, r * 0.6);
  ctx.fillRect(x + r * 0.2, y + r * 0.05, r * 0.8, r * 0.6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(x - r * 0.9, y + r * 0.25, r * 1.9, r * 0.16);
  ctx.fillRect(x - r * 0.5, y - r * 0.75, r * 1.4, r * 0.14);
  ctx.restore();
  ctx.lineWidth = r * 0.12;
  ctx.strokeStyle = 'rgba(130, 200, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.97, 0, TAU);
  ctx.stroke();
}

function snowlightBall(ctx: Ctx, x: number, y: number, r: number, _c: ThemeColors): void {
  // A round mint: white, with arms of red winding out from its middle.
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.2);
  glow.addColorStop(0, 'rgba(255, 100, 114, 0.45)');
  glow.addColorStop(1, 'rgba(255, 100, 114, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, TAU);
  ctx.fill();
  const face = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  face.addColorStop(0, '#ffffff');
  face.addColorStop(1, '#dfe5f0');
  disc(ctx, x, y, r, face);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.95, 0, TAU);
  ctx.clip();
  ctx.translate(x, y);
  ctx.fillStyle = '#e2333f';
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * TAU) / 5);
    ctx.beginPath();
    ctx.moveTo(r * 0.08, 0);
    ctx.bezierCurveTo(r * 0.45, r * 0.02, r * 0.72, -r * 0.3, r, -r * 0.42);
    ctx.lineTo(r * 1.05, r * 0.1);
    ctx.bezierCurveTo(r * 0.7, r * 0.16, r * 0.4, r * 0.2, r * 0.08, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // The groove where it is pressed, and a highlight from the upper left.
  ctx.lineWidth = r * 0.1;
  ctx.strokeStyle = 'rgba(150, 162, 188, 0.5)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.93, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.4, y - r * 0.46, r * 0.24, r * 0.13, -0.7, 0, TAU);
  ctx.fill();
}

const BALLS: Record<ThemeId, PartPainter> = {
  sakura: sakuraBall,
  ocean: oceanBall,
  forest: forestBall,
  wasteland: wastelandBall,
  cloudsea: cloudseaBall,
  valor: valorBall,
  gilded: gildedBall,
  neon: neonBall,
  plume: plumeBall,
  twinfall: twinfallBall,
  snowlight: snowlightBall,
};

// ───────────────────────────── entry ─────────────────────────────

/** The art id of a theme's preview strip: `theme:<id>`. */
export const themeArtId = (theme: ThemeId): string => `theme:${theme}`;

/** The art id of one part's tile: `theme:<id>:<paddle|ball|bg>`. */
export const themePartArtId = (theme: ThemeId, kind: ThemePartKind): string => `theme:${theme}:${kind}`;

/**
 * The thumbnail for a theme art id as a data URL, or null when the id is not one. Results are
 * cached: a thumbnail is drawn once and shown as many times as the shop re-renders.
 */
export function themeArt(id: string): string | null {
  const cached = cache.get(id);
  if (cached !== undefined) return cached || null;
  const [kind, themeId, part] = id.split(':');
  const theme = kind === 'theme' ? THEME_FACTS.find((entry) => entry.id === themeId) : undefined;
  if (!theme) return null;
  const c = theme.colors;
  const scene = SCENES[theme.id];
  const paddle = PADDLES[theme.id];
  const ball = BALLS[theme.id];
  const url =
    part === undefined
      ? // The set: its scene, its ball above its paddle.
        make(STRIP_W, STRIP_H, (ctx) => {
          scene(ctx, STRIP_W, STRIP_H, c);
          ball(ctx, STRIP_W / 2, STRIP_H * 0.4, 13, c);
          paddle(ctx, STRIP_W / 2, STRIP_H * 0.85, 86, 11, c);
        })
      : part === 'bg'
        ? make(TILE, TILE, (ctx) => scene(ctx, TILE, TILE, c))
        : part === 'paddle' || part === 'ball'
          ? // A part on its own, over a dimmed scene so it is what the eye lands on.
            make(TILE, TILE, (ctx) => {
              scene(ctx, TILE, TILE, c);
              ctx.fillStyle = 'rgba(5,6,15,0.5)';
              ctx.fillRect(0, 0, TILE, TILE);
              if (part === 'paddle') paddle(ctx, TILE / 2, 54, 31, 9, c);
              else ball(ctx, TILE / 2, TILE / 2, 13, c);
            })
          : null;
  if (!url) return null;
  cache.set(id, url);
  return url;
}
