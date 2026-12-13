import { PK_FIRE, PK_RING, PK_SHARD } from '../../particles';
import type { ThemeArt } from '../types';

/**
 * 错帧霓虹 — a neon night city that has slipped a frame. The air is indigo over violet, with
 * scanlines over all of it. A sun in bands stands in the right column, its pink and cyan parts
 * split off either side; the city stands along the ground line in two streets, the near one dark
 * and edged in neon with lit windows; the floor under the line is ruled in cyan. Thin bars jump
 * across the columns now and then, and a card whose picture has not come through sits in the
 * left one.
 *
 * The middle of the field is left to the air and the city.
 */
export const NEON_ART: ThemeArt<'neon'> = {
  id: 'neon',
  scene: {
    helpers: `
// The set's colours, in the frame's own units: the frame is tone mapped, so a colour that should
// come out a strong pink goes in far hotter than the hex it will read as.
const vec3 PINK = vec3(1.95, 0.07, 1.55);
const vec3 CYAN = vec3(0.10, 1.75, 2.05);
const vec3 LEMON = vec3(2.10, 1.85, 0.20);

// A plate cut at its top left and its bottom right. q is measured from its centre.
float cardPlate(vec2 q, vec2 h, float cut) {
  float d = max(abs(q.x) - h.x, abs(q.y) - h.y);
  d = max(d, (-q.x + q.y - (h.x + h.y - cut)) * 0.7071);
  d = max(d, (q.x - q.y - (h.x + h.y - cut)) * 0.7071);
  return d;
}

// A card whose picture has not come through: a plate cut at its top left and bottom right, its
// left edge split off in cyan and its right in pink, and three signal bars across it that jump
// sideways now and then. The colour, and how much of the pixel it covers: it is drawn opaque.
vec4 glitchCard(vec2 w, float k) {
  vec2 h = vec2(0.26, 0.17) * k;
  float cut = 0.06 * k;
  float left = fill(cardPlate(w + vec2(0.008 * k, 0.0), h, cut));
  float right = fill(cardPlate(w - vec2(0.008 * k, 0.0), h, cut));
  float face = fill(cardPlate(w, h, cut) + 0.006 * k);
  vec3 c = mix(CYAN, PINK, step(0.0, w.x));
  float a = max(left, right);
  c = mix(c, vec3(0.020, 0.010, 0.045), face);
  a = max(a, face);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    // Each bar draws lots every three quarters of a second or so, and a third of the time it jumps.
    float slot = floor(uTime * 1.3 + fi * 0.37);
    float jump = step(0.7, hash11(slot * 3.1 + fi));
    float off = (hash11(slot * 7.7 + fi) - 0.5) * 0.10 * k * jump;
    float len = h.x * (1.8 - fi * 0.45);
    vec2 b = vec2(-h.x + 0.045 * k + len * 0.5 + off, h.y - 0.075 * k - fi * 0.085 * k);
    float bar = fill(sdBox(w - b, vec2(len * 0.5, 0.014 * k)));
    c = mix(c, fi < 0.5 ? LEMON : (fi < 1.5 ? PINK : CYAN), bar);
    a = max(a, bar);
  }
  return vec4(c, a);
}

// How much of the pixel the city covers at x, hy above its own ground: a street of flat-topped
// blocks, each so far into its cell and so wide and so tall as its own lots have it, the tallest
// rising rise from the ground. A block may reach back out of its cell into the one before it.
float neonSkyline(float x, float hy, float span, float seed, float rise, float pixel) {
  float u = mod(x, span) / span * 7.0;
  float cell = floor(u);
  float aa = pixel * 7.0 / span;
  float cover = 0.0;
  for (int k = -1; k <= 0; k++) {
    float c = cell + float(k);
    float at = 0.2 + 0.3 * hash11(c * 7.31 + seed);
    float wid = 0.26 + 0.12 * hash11(c * 3.77 + seed + 1.0);
    float hgt = 0.10 + 0.30 * hash11(c * 5.13 + seed + 2.0);
    float side = 1.0 - smoothstep(0.0, aa, abs(u - c - at) - wid);
    cover = max(cover, side * fill(hy - hgt * rise));
  }
  return cover;
}

// The windows of the city: a lit one here and there in a grid of small panes, a few of them dim.
vec3 neonWindows(float x, float y, float pixel) {
  vec2 g = vec2(x, y) / vec2(0.030, 0.026);
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float lot = hash21(id);
  float pane = max(abs(f.x) - 0.26, abs(f.y) - 0.30);
  float on = step(lot, 0.34) * (1.0 - smoothstep(0.0, pixel / 0.030, pane));
  float dim = 0.65 + 0.35 * step(0.5, fract(uTime * 0.07 + hash21(id + 5.0)));
  return mix(PINK, mix(CYAN, LEMON, step(0.7, lot)), step(0.15, lot)) * on * dim;
}

// A sun in bands, lemon at its top through pink to purple at its foot, cut by lines that open
// wider the lower they lie. The colour, and how much of the pixel it covers.
vec4 retroSun(vec2 q, float r, float pixel) {
  float l = length(q) / r;
  float down = -q.y / r;
  float cover = 1.0 - smoothstep(0.0, pixel / r, l - 1.0);
  vec3 tint = mix(mix(vec3(1.70, 1.20, 0.12), PINK, smoothstep(-0.9, 0.5, down)), vec3(0.35, 0.05, 0.45), smoothstep(0.55, 1.0, down));
  float gap = mix(0.0, 0.42, smoothstep(0.0, 0.9, down));
  float cut = smoothstep(0.0, pixel / r * 1.5, abs(fract(q.y / r * 7.0 + 0.5) - 0.5) - gap);
  return vec4(tint, cover * mix(1.0, cut, smoothstep(0.05, -0.05, down)));
}
`,
    body: `
// ── the lie of the city ──
// How much of a column stands beside the arena. The sun and the card live in the columns once
// each is a quarter of the field's height wide, and not before.
float colW = max(ext.x - 0.75, 0.0);
float colMid = (ext.x + 0.75) * 0.5;
float room = smoothstep(0.17, 0.28, colW);
float groundY = -0.70;
// One pixel of the window, in these units: everything flat and hard is antialiased by it.
float pixel = max(fwidth(vUv.x) * uCss.x / uArena.w, 1e-5);
// Where the HUD's panels over the columns end, as heights in the scene: they are a fixed number
// of pixels tall from the top of the window, so they reach further down a short window. On the
// right the panel keeps its foot at a set height on a tall window, where notices stack above it.
// Nothing that has to be seen is placed above them.
float panelLeft = 1.0 - 236.0 * ext.y / uCss.y;
float panelRight = 1.0 - 650.0 * ext.y / uCss.y;

// ── the air: indigo overhead, violet towards the ground, lit pink along the ground line ──
col = mix(vec3(0.047, 0.020, 0.105), vec3(0.140, 0.033, 0.223), smoothstep(1.10, -0.72, far.y));
col += PINK * 0.10 * exp(-abs(far.y - groundY) * 5.0);
// Scanlines over all of it: every other row of the half-resolution frame, four window pixels a pair.
col *= 1.0 - 0.10 * step(0.5, fract(floor((1.0 - vUv.y) * uCss.y) / 4.0));

// ── right column: the sun in bands, its pink and cyan parts split off either side of it ──
// As large as the room between the HUD's panel above it and the ground below allows.
{
  float top = min(-0.20, panelRight - 0.03);
  float rad = min(colW * 0.44, (top - groundY) * 0.5);
  float show = smoothstep(0.12, 0.20, rad) * room;
  vec2 q = mid - vec2(colMid, groundY + rad + 0.01);
  vec4 s = retroSun(q, rad, pixel);
  // Its two colours show only where they stick out past the disc: laid under the whole of it
  // they would add to white in its cut lines.
  float whole = 1.0 - smoothstep(0.0, pixel / rad, length(q) / rad - 1.0);
  float fringe = retroSun(q + vec2(0.013, 0.0), rad, pixel).a * (1.0 - whole);
  col += PINK * fringe * 0.6 * show;
  fringe = retroSun(q - vec2(0.013, 0.0), rad, pixel).a * (1.0 - whole);
  col += CYAN * fringe * 0.6 * show;
  col = mix(col, s.rgb, s.a * show);
}

// ── the city: a far street of blocks, lighter, then a near one, dark, edged in neon ──
// Under the field it is kept to a murmur, so the bricks and the ball keep the eye.
float outside = smoothstep(0.74, 0.84, abs(mid.x));
// The far street is a haze: the sun behind it glows through it, and is not cut into pieces by it.
float farCity = neonSkyline(mid.x * 1.3, mid.y - groundY, 3.1, 1.0, 1.3, pixel);
col = mix(col, vec3(0.085, 0.036, 0.170), farCity * mix(0.3, 0.6, outside));
float nearCity = neonSkyline(mid.x, mid.y - groundY, 2.3, 7.0, 1.25, pixel);
float edgeR = neonSkyline(mid.x + 3.0 * pixel, mid.y - groundY, 2.3, 7.0, 1.25, pixel);
float edgeL = neonSkyline(mid.x - 3.0 * pixel, mid.y - groundY, 2.3, 7.0, 1.25, pixel);
col = mix(col, vec3(0.022, 0.010, 0.050), nearCity);
// A block's right-hand edge in pink and its left in cyan, as a picture off its frame is printed.
col += PINK * max(nearCity - edgeR, 0.0) * mix(0.3, 0.9, outside);
col += CYAN * max(nearCity - edgeL, 0.0) * mix(0.3, 0.9, outside);
col += neonWindows(mid.x, mid.y, pixel) * nearCity * mix(0.3, 1.0, outside);

// ── the ground line: pink, brighter in the columns; and the floor under it, ruled in cyan ──
col += PINK * (1.0 - smoothstep(0.0, pixel * 1.3, abs(mid.y - groundY))) * mix(0.6, 1.2, smoothstep(0.74, 0.84, abs(mid.x))) * lift;
float into = groundY - mid.y;
col = mix(col, vec3(0.040, 0.012, 0.080), fill(-into));
if (into > 0.0) {
  // On the floor's plane: where it lies across the land over how far off it is.
  float z = into + 0.13;
  float dx = abs(fract(mid.x / z * 1.5 + 0.5) - 0.5) / 1.5 * z;
  float dy = abs(fract(0.40 / z + 0.5) - 0.5) / 0.40 * z * z;
  // The lines thin out into the distance, and are dropped once two would fall on one pixel.
  float show = smoothstep(0.0, 0.09, into) * smoothstep(2.0 * pixel, 5.0 * pixel, z / 1.5) * smoothstep(2.0 * pixel, 5.0 * pixel, z * z / 0.40);
  float grid = max(1.0 - smoothstep(0.0, pixel * 1.4, dx), 1.0 - smoothstep(0.0, pixel * 1.4, dy));
  col += CYAN * grid * show * mix(0.28, 0.55, outside);
}

// ── glitch slices: thin bars that jump to a new lane and a new length every so often ──
for (int i = 0; i < 6; i++) {
  if (uDetail < 0.5 && i >= 4) break;
  float fi = float(i);
  float rate = 0.5 + 0.6 * hash11(fi + 3.0);
  float slot = floor(uTime * rate + fi * 0.61);
  float on = step(hash11(slot * 5.3 + fi), 0.5);
  float side = hash11(slot * 3.7 + fi + 4.0) < 0.5 ? -1.0 : 1.0;
  vec2 q = vec2(far.x * side, far.y);
  float start = 0.80 + hash11(slot * 7.9 + fi) * max(colW - 0.10, 0.0);
  float wid = (0.12 + 0.5 * hash11(slot * 11.3 + fi)) * colW;
  float y = (hash11(slot * 9.1 + fi + 2.0) - 0.5) * 2.1;
  float d = max(max(start - q.x, q.x - (start + wid)), abs(q.y - y) - 0.003 - 0.010 * hash11(slot * 13.7 + fi));
  float m = mod(slot + fi, 3.0);
  col = mix(col, m < 0.5 ? PINK : (m < 1.5 ? CYAN : LEMON), fill(d) * on * room * 0.85);
}

// ── left column: the card whose picture has not come through, under the HUD's panel ──
if (room > 0.001) {
  float k = clamp(colW * 0.95, 0.42, 1.05);
  vec4 g = glitchCard(mid - vec2(-colMid, min(0.02, panelLeft - 0.05 - 0.17 * k)), k);
  col = mix(col, g.rgb, g.a * room);
}

// ── a tall window: the card drawn on the floor under the field ──
{
  float drop = ext.y - 1.0;
  float show = smoothstep(0.14, 0.34, drop);
  vec2 s = near - vec2(0.0, -(1.0 + drop * 0.48));
  vec4 g = glitchCard(s, clamp(drop * 1.4, 0.42, 1.05));
  col = mix(col, g.rgb, g.a * show);
}

// ── the edges of the view fall away into the dark ──
col *= 1.0 - 0.34 * smoothstep(0.7, 2.2, length(a * vec2(0.5, 0.8)));
`,
  },
  effects: {
    ambient: [
      {
        // Bits of the picture still coming down.
        kind: 'mote',
        count: [10, 18, 28],
        colors: [0xff3df0, 0x3de8ff, 0xffe03d],
        drift: [4, 12],
        wind: [6, 20],
        sway: 10,
        size: [1.4, 2.8],
        spin: [0, 0],
      },
    ],
    paddleTrail: {
      // A pink sliver or two off its trailing end.
      kind: PK_SHARD,
      count: 1,
      color: 0xff3df0,
      speed: [20, 90],
      life: [0.25, 0.55],
      size: [3.4, 1.2],
      drag: 2.2,
      rotV: 9,
    },
    ballTrail: {
      // Bits of it left behind: scattered, not a dotted line.
      kind: PK_SHARD,
      count: 1,
      color: 0xff6cf3,
      speed: [20, 90],
      life: [0.25, 0.55],
      size: [3.6, 1.2],
      drag: 2.6,
      rotV: 12,
      stride: 26,
    },
    paddleHit: [
      {
        kind: PK_RING,
        count: 1,
        color: 0x3de8ff,
        speed: [0, 0],
        life: [0.34, 0.34],
        size: [10, 10],
        reach: 120,
        alpha: 0.85,
      },
      {
        kind: PK_SHARD,
        count: 8,
        color: 0xff3df0,
        speed: [150, 380],
        life: [0.4, 0.8],
        size: [8, 2.5],
        spread: 1.25,
        offset: [-18, 18, -8, 0],
        grav: 480,
        drag: 1.5,
        rotV: 16,
      },
      {
        kind: PK_FIRE,
        count: 6,
        color: 0xffe03d,
        speed: [80, 260],
        life: [0.4, 0.9],
        size: [3, 1],
        spread: Math.PI,
        drag: 2.0,
        intensity: 1.9,
      },
    ],
    bounce: [
      {
        kind: PK_RING,
        count: 1,
        color: 0xff3df0,
        speed: [0, 0],
        life: [0.28, 0.28],
        size: [4, 4],
        reach: 54,
        alpha: 0.7,
      },
      {
        kind: PK_SHARD,
        count: 3,
        color: 0x3de8ff,
        speed: [60, 200],
        life: [0.3, 0.7],
        size: [6, 2],
        spread: 1.4,
        grav: 420,
        drag: 2.0,
        rotV: 14,
      },
    ],
  },
};
