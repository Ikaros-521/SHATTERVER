import { PK_FIRE, PK_RING, PK_SHARD } from '../../particles';
import type { ThemeArt } from '../types';

/**
 * 鎏金之夜 — the night of a final, in black, gold and crimson. The air is near black, washed with
 * gold from high above the field and crossed by rays that turn very slowly; gold dust hangs in
 * it. The floor is a crimson carpet ruled in gold, running back to a gold line. In the left column
 * two laurel branches rise from the foot and bend towards each other at the top without meeting; in the right a medallion of
 * gold rings with a crimson gem at its heart. Streaks of gold run up the diagonals low in the
 * columns, nearest to the eye.
 *
 * Nothing here is a star: the marks are gems, rings and leaves, so the set reads as an award and
 * as nothing else. The middle of the field is left to air and the floor.
 *
 * Copy note: the shop's currency wording and the platform's review vocabulary both apply to
 * everything here (see AGENTS.md §2). This source is a string, and strings ship: the comments
 * below are read by the release scanner as surely as any name.
 */
export const GILDED_ART: ThemeArt<'gilded'> = {
  id: 'gilded',
  scene: {
    helpers: `
// The set's colours, in the frame's own units: the frame is tone mapped, so a colour that should
// come out a rich gold goes in far hotter than the hex it will read as.
const vec3 GOLD = vec3(1.90, 0.73, 0.22);
const vec3 PALE = vec3(2.10, 1.55, 0.80);
const vec3 CRIMSON = vec3(0.52, 0.085, 0.135);

// The set's own diagonal, one unit up for every two across.
const vec2 ALONG = vec2(2.0, 1.0) / 2.2360680;

// A gem: a flat diamond of radius r, a vertex at its top.
float gemMark(vec2 p, float r) {
  return (abs(p.x) + abs(p.y) - r) * 0.7071;
}

// Gold dust: sparse motes, each on by its own lot and flaring on its own clock.
vec3 airGold(vec2 p, float pixel) {
  vec2 id = floor(p / 0.105);
  vec2 f = fract(p / 0.105) - 0.5 - (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.7;
  float lot = hash21(id + 11.0);
  float flare = pow(0.5 + 0.5 * sin(uTime * (0.8 + 1.8 * hash21(id + 29.0)) + lot * 40.0), 3.0);
  float d = length(f) * 0.105;
  return mix(GOLD, PALE, step(0.6, lot)) * step(lot, 0.55) * flare * (1.0 - smoothstep(0.0035 - pixel, 0.0035 + pixel, d)) * 1.3;
}

// Two laurel branches, as an award shows them: a stem rising from the foot on either side and
// bending in towards the top without meeting, a leaf at every step along it. Each leaf is the
// lens two circles make, pointed at both ends. The first part of the result is the stems, the
// second the leaves. r is how far the stems stand from the centre; p is measured from it.
vec2 laurelBranches(vec2 p, float r) {
  vec2 q = offCentre(p);
  vec2 m = vec2(abs(q.x), q.y);
  float len = length(m);
  float ang = atan(m.y, m.x);
  float stem = max(abs(len - r) - 0.0045, max(-1.40 - ang, ang - 1.00) * len);
  float leaves = 1e5;
  float ll = 0.105 * r;
  float lw = 0.036 * r;
  float rr = (ll + lw) * 0.5;
  float k = (ll - lw) * 0.5;
  for (int i = 0; i < 11; i++) {
    float fi = float(i);
    float th = -1.30 + (fi + 0.5) * 0.209;
    // Each leaf stands off the stem on the side its own number gives it: one leaning out from
    // the centre, the next in towards it, as a spray has them.
    float phi = th + 1.5707963 - (mod(fi, 2.0) < 1.0 ? 0.95 : -0.75);
    vec2 axis = vec2(cos(phi), sin(phi));
    vec2 l = m - r * vec2(cos(th), sin(th)) - axis * (ll * 0.85);
    vec2 v = mat2(cos(phi), -sin(phi), sin(phi), cos(phi)) * l;
    leaves = min(leaves, max(length(v - vec2(k, 0.0)) - rr, length(v + vec2(k, 0.0)) - rr));
  }
  return vec2(stem, leaves);
}
`,
    body: `
// ── the lie of the hall ──
// How much of a column stands beside the arena. The branches and the medallion live in the
// columns once each is a quarter of the field's height wide, and not before.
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

// ── the night: black at the top, crimson towards the floor, washed with gold from high above ──
col = mix(vec3(0.034, 0.013, 0.017), vec3(0.008, 0.006, 0.011), smoothstep(-0.75, 1.3, far.y));
col += GOLD * 0.085 * exp(-length((far - vec2(0.0, 1.35)) * vec2(1.1, 0.8)));

// ── rays falling from high above the field, turning very slowly ──
{
  vec2 q = mid - vec2(0.0, 1.5);
  float bearing = atan(q.x, -q.y);
  float rays = pow(0.5 + 0.5 * sin(bearing * 26.0 + uTime * 0.08), 9.0);
  col += GOLD * rays * exp(-length(q * vec2(0.9, 0.45))) * 0.16 * lift;
}

// ── gold dust in the air ──
col += airGold(far, pixel) * (0.7 + 0.6 * uEnergy);

// ── the floor: a crimson carpet ruled in gold, running back to a gold line ──
float into = groundY - mid.y;
col = mix(col, vec3(0.075, 0.016, 0.026), fill(-into));
if (into > 0.0) {
  // On the floor's plane: where it lies across the land over how far off it is.
  float z = into + 0.13;
  float dx = abs(fract(mid.x / z * 1.5 + 0.5) - 0.5) / 1.5 * z;
  float dy = abs(fract(0.40 / z + 0.5) - 0.5) / 0.40 * z * z;
  // The lines thin out into the distance, and are dropped once two would fall on one pixel.
  float show = smoothstep(0.0, 0.09, into) * smoothstep(2.0 * pixel, 5.0 * pixel, z / 1.5) * smoothstep(2.0 * pixel, 5.0 * pixel, z * z / 0.40);
  float grid = max(1.0 - smoothstep(0.0, pixel * 1.3, dx), 1.0 - smoothstep(0.0, pixel * 1.3, dy));
  col += GOLD * grid * show * 0.16;
}
col += GOLD * (1.0 - smoothstep(0.0, pixel * 1.2, abs(mid.y - groundY))) * mix(0.25, 0.9, smoothstep(0.74, 0.84, abs(mid.x))) * lift;

// ── left column: two laurel branches, open towards the top ──
// They stand under the HUD's panel, as far up as that and their own height allow.
if (room > 0.001) {
  float k = clamp(colW * 0.95, 0.42, 1.05);
  vec2 w = mid - vec2(-colMid, min(0.08, panelLeft - 0.05 - 0.40 * k));
  vec2 d = laurelBranches(w, 0.30 * k);
  col = mix(col, GOLD, fill(d.x) * room * 0.85);
  // The leaves take the light one after another as a waxy surface does.
  col = mix(col, mix(GOLD, PALE, 0.4), fill(d.y) * room * (0.72 + 0.28 * sin(uTime * 0.9 + w.x * 9.0)));
}

// ── right column: the medallion ──
// Two gold rings, a tick outside every thirty degrees, and a crimson gem set in pale gold at its
// heart. As large as the room between the HUD's panel above it and the floor below allows,
// and no wider than the column it stands in: on a narrow window the column gives first.
{
  float top = min(-0.20, panelRight - 0.03);
  float k = clamp(min((top - groundY) * 0.5, (ext.x - colMid - 0.04) * 0.8), 0.0, 0.25);
  float show = smoothstep(0.10, 0.18, k) * room;
  vec2 q = mid - vec2(colMid, groundY + k + 0.02);
  float r = length(q);
  col = mix(col, GOLD, fill(abs(r - k) - 0.0065) * show);
  col = mix(col, GOLD * 0.75, fill(abs(r - k * 0.80) - 0.0025) * show);
  float spoke = mod(atan(q.y, q.x) + 0.2618, 0.5236) - 0.2618;
  float tick = max(abs(spoke) * r - 0.0045, abs(r - k * 1.13) - k * 0.09);
  col = mix(col, GOLD, fill(tick) * show * 0.9);
  float g = gemMark(q, k * 0.40);
  col = mix(col, CRIMSON, fill(g) * show);
  col = mix(col, PALE, fill(abs(g) - 0.005) * show * lift);
}

// ── streaks of gold running up the diagonals of both columns, low, nearest to the eye ──
for (int i = 0; i < 8; i++) {
  if (uDetail < 0.5 && i >= 5) break;
  float fi = float(i);
  float side = mod(fi, 2.0) < 1.0 ? -1.0 : 1.0;
  vec2 q = vec2(near.x * side, near.y);
  float row = floor(fi * 0.5);
  float len = 0.30 + 0.40 * hash11(fi + 3.0);
  float speed = 0.03 + 0.035 * hash11(fi + 9.0);
  float span = 2.0 * colW + len;
  float slide = mod(uTime * speed + hash11(fi + 17.0) * span, span) - span * 0.5;
  vec2 c = vec2(-colMid, -0.84 + mod(row, 2.0) * 0.34 + (hash11(fi + 23.0) - 0.5) * 0.10) + ALONG * slide;
  float thick = 0.0035 + 0.003 * hash11(fi + 31.0);
  float d = max(max(sdTapered(q - c, -ALONG * len * 0.5, ALONG * len * 0.36, thick * 0.35, thick), q.x + 0.80), q.y + 0.06);
  col = mix(col, mix(GOLD, PALE, hash11(fi + 41.0)), fill(d) * room * 0.3);
}

// ── a tall window: one gem drawn on the floor under the field ──
{
  float drop = ext.y - 1.0;
  float show = smoothstep(0.14, 0.34, drop);
  vec2 s = near - vec2(0.0, -(1.0 + drop * 0.46));
  float g = gemMark(s, 0.05 + drop * 0.07);
  col = mix(col, CRIMSON, fill(g) * show * 0.8);
  col = mix(col, GOLD, fill(abs(g) - 0.007) * show * 0.6);
}

// ── the edges of the view fall away into the dark ──
col *= 1.0 - 0.36 * smoothstep(0.7, 2.2, length(a * vec2(0.5, 0.8)));
`,
  },
  effects: {
    ambient: [
      {
        // Embers of gold drifting up through the rays.
        kind: 'firefly',
        count: [8, 14, 22],
        colors: [0xe8b84a, 0xffe9a8, 0xd98a3c],
        drift: [4, 12],
        wind: [6, 20],
        sway: 10,
        size: [1.4, 2.8],
        spin: [0, 0],
      },
    ],
    paddleTrail: {
      // A spark or two off its trailing end.
      kind: PK_FIRE,
      count: 1,
      color: 0xe8b84a,
      speed: [20, 90],
      life: [0.25, 0.55],
      size: [2.6, 0.8],
      drag: 2.2,
      intensity: 1.9,
    },
    ballTrail: {
      // Gold dust, scattered: not a dotted line.
      kind: PK_FIRE,
      count: 1,
      color: 0xffd27a,
      speed: [20, 90],
      life: [0.25, 0.55],
      size: [2.8, 0.8],
      drag: 2.6,
      intensity: 2.0,
      stride: 28,
    },
    paddleHit: [
      {
        kind: PK_RING,
        count: 1,
        color: 0xe8b84a,
        speed: [0, 0],
        life: [0.34, 0.34],
        size: [10, 10],
        reach: 124,
        alpha: 0.85,
      },
      {
        kind: PK_SHARD,
        count: 8,
        color: 0xffe9a8,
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
        count: 7,
        color: 0xffd27a,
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
        color: 0xe8b84a,
        speed: [0, 0],
        life: [0.28, 0.28],
        size: [4, 4],
        reach: 56,
        alpha: 0.7,
      },
      {
        kind: PK_FIRE,
        count: 3,
        color: 0xffd27a,
        speed: [60, 200],
        life: [0.3, 0.7],
        size: [2.8, 1],
        spread: 1.4,
        drag: 2.0,
        intensity: 1.9,
      },
    ],
  },
};
