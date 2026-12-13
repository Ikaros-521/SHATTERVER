import { PK_FIRE, PK_RING, PK_SHARD } from '../../particles';
import type { ThemeArt } from '../types';

/**
 * 绯红赛场 — a stage before a match, drawn flat: deep blue air printed with a sheet of dots, the
 * stands behind the field as a field of little lights each on its own clock, a floor of grid
 * lines running back to a red edge. In the left column a badge — a plate with cut corners, a red
 * diamond and two lines where its title goes — over a red slab that rises along the set's
 * diagonal; in the right a stack of three chevrons that light in turn. Streaks run up the
 * diagonals of both columns, nearest to the eye.
 *
 * Everything is drawn on the set's own diagonal, one unit up for every two across, and cut at
 * its corners: the manner of a score board, not of the world. The middle of the field is left to
 * air and the floor.
 *
 * Copy note: the shop's currency wording and the platform's review vocabulary both apply to
 * everything here (see AGENTS.md §2). This source is a string, and strings ship: the comments
 * below are read by the release scanner as surely as any name.
 */
export const VALOR_ART: ThemeArt<'valor'> = {
  id: 'valor',
  scene: {
    helpers: `
// The set's colours, in the frame's own units: the frame is tone mapped, so a colour that should
// come out a strong red goes in far hotter than the hex it will read as.
const vec3 RED = vec3(1.90, 0.14, 0.17);
const vec3 MINT = vec3(0.19, 1.50, 0.80);
const vec3 BONE = vec3(1.62, 1.58, 1.50);

// The set's own diagonal, one unit up for every two across: along it, and square to it.
const vec2 ALONG = vec2(2.0, 1.0) / 2.2360680;
const vec2 ACROSS = vec2(-1.0, 2.0) / 2.2360680;

// A chevron with its point at the origin of s and its arms falling to s.y = drop at s.x = ±halfW,
// thick measured straight down. Across the arms the distance is taken square to them, so the
// edge comes out as wide all along.
float chevronMark(vec2 s, float halfW, float drop, float thick) {
  float outer = abs(s.x) / halfW * drop;
  float square0 = drop / sqrt(halfW * halfW + drop * drop);
  return max(max((outer - s.y) * square0, (s.y - outer - thick) * square0), abs(s.x) - halfW);
}

// A plate lying along the diagonal: a band v thick whose middle line lies v0 across the origin,
// cut off flush where p.x passes x0 ± halfW.
float slashPlate(vec2 p, float v0, float thick, float x0, float halfW) {
  return max(abs(dot(p, ACROSS) - v0) - thick * 0.5, abs(p.x - x0) - halfW);
}

// A sheet of dots turned to the diagonal, cell apart, each a share of its cell wide. Its edge is
// antialiased by the pixel passed in, never read off the neighbours: the cells repeat.
float halftone(vec2 p, float cell, float pixel) {
  vec2 g = vec2(dot(p, ALONG), dot(p, ACROSS)) / cell;
  vec2 f = fract(g) - 0.5;
  return 1.0 - smoothstep(0.17 * cell - pixel, 0.17 * cell + pixel, length(f) * cell);
}

// The stands behind the field: tiers of small lights, each on by its own lot and fading up and
// down on its own clock. Three in ten take the set's colours, the rest bone.
vec3 standLights(vec2 p, float detail, float pixel) {
  // A tier is half again as tall as a seat is wide, so the lights fall into rows.
  vec2 cell = vec2(0.036, 0.060);
  vec2 id = floor(p / cell);
  vec2 f = (fract(p / cell) - 0.5) * cell - (vec2(hash21(id * 1.7 + 3.1), hash21(id * 2.3 + 7.7)) - 0.5) * cell * 0.4;
  float lot = hash21(id + 11.0);
  float rate = 0.5 + 1.6 * hash21(id + 29.0);
  float lit = step(lot, detail > 0.5 ? 0.46 : 0.30) * smoothstep(0.45, 1.0, 0.5 + 0.5 * sin(uTime * rate + lot * 40.0));
  float r = 0.0075;
  vec3 tint = lot > 0.80 ? RED : (lot > 0.66 ? MINT : BONE);
  return tint * lit * (1.0 - smoothstep(r - pixel, r + pixel, length(f))) * 0.42;
}
`,
    body: `
// ── the lie of the stage ──
// How much of a column stands beside the arena. The badge, the slab and the chevron stack live in
// the columns once each is a quarter of the field's height wide, and not before.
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
float panelRight = 1.0 - 650.0 * ext.y / uCss.y;
float panelLeft = 1.0 - 236.0 * ext.y / uCss.y;

// ── the hall: deep blue, lighter along the diagonal that runs up from the lower left ──
col = mix(vec3(0.030, 0.046, 0.064), vec3(0.080, 0.118, 0.150), smoothstep(-1.3, 1.5, dot(far, ALONG)));
col += vec3(0.11, 0.12, 0.13) * exp(-length((far - vec2(-ext.x, ext.y)) * vec2(0.7, 0.9)));

// ── a sheet of dots printed on the air, towards the sides of the window ──
if (uDetail > 0.5) col += BONE * halftone(far, 0.030, pixel) * smoothstep(0.55, 1.0, abs(a.x)) * 0.045;

// ── the stands behind the field: little lights, each on its own clock ──
{
  float band = smoothstep(-0.46, -0.34, far.y) * (1.0 - smoothstep(0.40, 0.54, far.y));
  // Under the field only up behind its brick rows: the open middle stays clear air.
  band *= mix(smoothstep(0.08, 0.22, far.y), 1.0, smoothstep(0.72, 0.80, abs(far.x)));
  col += standLights(far, uDetail, pixel) * band * (0.7 + 0.6 * uEnergy);
}

// ── the floor: a grid running back to a red line at its far edge ──
float into = groundY - mid.y;
col = mix(col, vec3(0.034, 0.050, 0.068), fill(-into));
if (into > 0.0) {
  // On the floor's plane: where it lies across the land over how far off it is.
  float z = into + 0.13;
  float dx = abs(fract(mid.x / z * 1.5 + 0.5) - 0.5) / 1.5 * z;
  float dy = abs(fract(0.40 / z + 0.5) - 0.5) / 0.40 * z * z;
  // The lines thin out into the distance, and are dropped once two would fall on one pixel.
  float show = smoothstep(0.0, 0.09, into) * smoothstep(2.0 * pixel, 5.0 * pixel, z / 1.5) * smoothstep(2.0 * pixel, 5.0 * pixel, z * z / 0.40);
  float grid = max(1.0 - smoothstep(0.0, pixel * 1.3, dx), 1.0 - smoothstep(0.0, pixel * 1.3, dy));
  col += BONE * grid * show * 0.11;
}
// The red line at the floor's far edge: whole in the columns, a thread under the field.
{
  float d = abs(mid.y - groundY);
  float outside = smoothstep(0.74, 0.84, abs(mid.x));
  col += RED * ((1.0 - smoothstep(0.0, pixel * 1.2, d)) * mix(0.30, 0.95, outside) + exp(-d * 20.0) * 0.16 * mix(0.3, 1.0, outside)) * lift;
}

// ── left column: the badge, a plate with cut corners ──
// A red diamond in a bone square, two lines where its title goes and a red diagonal at its foot.
// It stands under the HUD's panel, as far up as that and its own height allow.
if (room > 0.001) {
  float k = clamp(colW * 0.92, 0.42, 1.0);
  vec2 e = (mid - vec2(-colMid, min(0.30, panelLeft - 0.04 - 0.32 * k))) / k;
  float plate = max(max(abs(e.x), abs(e.y)) - 0.32, abs(e.x) + abs(e.y) - 0.52);
  col = mix(col, vec3(0.026, 0.040, 0.055), fill(plate) * room);
  col = mix(col, BONE, fill(abs(plate) - 0.007) * 0.85 * room);
  float gem = (abs(e.x + 0.13) + abs(e.y + 0.03)) * 0.7071;
  col = mix(col, RED, fill(gem - 0.135) * room * lift);
  col = mix(col, BONE, fill(gem - 0.045) * 0.9 * room);
  float title = min(sdBox(e - vec2(0.12, -0.015), vec2(0.125, 0.017)), sdBox(e - vec2(0.09, 0.055), vec2(0.095, 0.009)));
  col = mix(col, BONE, fill(title) * 0.85 * room);
  float stripe = max(slashPlate(e + vec2(0.0, 0.225), 0.0, 0.022, 0.0, 0.30), plate);
  col = mix(col, RED, fill(stripe) * room * 0.95);
}

// ── left column: the red slab, rising along the diagonal under the badge ──
// A bone line above it and a thinner red one below: the band the badge stands over.
{
  float v0 = dot(vec2(-colMid, -0.46), ACROSS);
  float x0 = -(0.80 + ext.x) * 0.5;
  float half0 = (ext.x - 0.80) * 0.5 + 0.05;
  col = mix(col, RED, fill(slashPlate(mid, v0, 0.17, x0, half0)) * room * lift);
  col = mix(col, BONE, fill(slashPlate(mid, v0 + 0.125, 0.013, x0, half0)) * room * 0.8);
  col = mix(col, RED * 0.55, fill(slashPlate(mid, v0 - 0.125, 0.008, x0, half0)) * room * 0.8);
}

// ── right column: the chevron stack ──
// Three chevrons over the floor line, the lowest red and solid, the others drawn in bone. Each
// brightens and lifts a little in turn, the way a mark does when a step is gained. The stack is
// as tall as the room between the HUD's panel above it and the floor below, so it always shows.
{
  float top = min(-0.26, panelRight - 0.03);
  float k = (top - groundY - 0.13) / 0.60;
  float show = smoothstep(0.12, 0.30, k) * room;
  vec2 s = (mid - vec2(colMid, groundY + 0.10)) / clamp(k, 0.12, 1.15);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float rise = 0.5 + 0.5 * sin(uTime * 1.5 - fi * 1.1);
    float d = chevronMark(vec2(s.x, 0.06 + fi * 0.175 + 0.012 * rise - s.y), 0.36, 0.115, 0.062);
    if (i == 0) col = mix(col, RED, fill(d) * show * lift);
    else col = mix(col, BONE, fill(abs(d) - 0.010) * show * (0.45 + 0.5 * rise));
  }
  // A bone line climbing over it, and a red stripe lying on the floor beneath.
  float x0 = (0.80 + ext.x) * 0.5;
  float half0 = (ext.x - 0.80) * 0.5 + 0.05;
  col = mix(col, BONE, fill(slashPlate(mid, dot(vec2(colMid, -0.40), ACROSS) + 0.30, 0.010, x0, half0)) * room * 0.55);
  col = mix(col, RED, fill(slashPlate(mid, dot(vec2(colMid, -0.92), ACROSS), 0.07, x0, half0)) * room * 0.9 * lift);
}

// ── two thin lines laid across the top corners, rising the same way as everything else ──
for (int i = 0; i < 2; i++) {
  float side = i == 0 ? 1.0 : -1.0;
  vec2 m = vec2(mid.x * side, mid.y);
  float d = slashPlate(m, dot(vec2(-(ext.x - 0.05), 0.60), ACROSS), 0.009, -(0.75 + ext.x) * 0.5, (ext.x - 0.75) * 0.5 + 0.1);
  col = mix(col, BONE, fill(d) * room * 0.35);
}

// ── streaks running up the diagonals of both columns, the nearest thing to the eye ──
// In pairs, one either side, in two rows low in the columns, and never above the badge.
for (int i = 0; i < 8; i++) {
  if (uDetail < 0.5 && i >= 5) break;
  float fi = float(i);
  float side = mod(fi, 2.0) < 1.0 ? -1.0 : 1.0;
  vec2 q = vec2(near.x * side, near.y);
  float row = floor(fi * 0.5);
  float len = 0.36 + 0.44 * hash11(fi + 3.0);
  float speed = 0.045 + 0.05 * hash11(fi + 9.0);
  float span = 2.0 * colW + len;
  float slide = mod(uTime * speed + hash11(fi + 17.0) * span, span) - span * 0.5;
  vec2 c = vec2(-colMid, -0.88 + mod(row, 2.0) * 0.40 + (hash11(fi + 23.0) - 0.5) * 0.10) + ALONG * slide;
  float thick = 0.004 + 0.004 * hash11(fi + 31.0);
  // Fine at its tail, as wide as it gets a third of the way from its head.
  float d = max(max(sdTapered(q - c, -ALONG * len * 0.5, ALONG * len * 0.36, thick * 0.35, thick), q.x + 0.80), q.y + 0.06);
  float red = mod(fi, 3.0) < 1.0 ? 1.0 : 0.0;
  col = mix(col, mix(BONE, RED, red), fill(d) * room * mix(0.22, 0.55, red));
}

// ── a tall window: one chevron drawn on the floor under the field ──
{
  float drop = ext.y - 1.0;
  float show = smoothstep(0.14, 0.34, drop);
  vec2 s = (near - vec2(0.0, -(1.0 + drop * 0.46))) / (0.5 + drop * 0.8);
  float d = chevronMark(vec2(s.x, 0.12 - s.y), 0.24, 0.12, 0.05);
  col = mix(col, BONE, fill(abs(d) - 0.012) * show * 0.5);
}

// ── the edges of the view fall away into the dark ──
col *= 1.0 - 0.30 * smoothstep(0.7, 2.2, length(a * vec2(0.5, 0.8)));
`,
  },
  effects: {
    ambient: [
      {
        // Dust in the light over the stage, making for the right with the air.
        kind: 'mote',
        count: [10, 18, 28],
        colors: [0xece8e1, 0xff8a94],
        drift: [2, 6],
        wind: [18, 46],
        sway: 4,
        size: [1.2, 2.4],
        spin: [0, 0],
      },
    ],
    paddleTrail: {
      // A sliver or two off its trailing end.
      kind: PK_SHARD,
      count: 1,
      color: 0xff4655,
      speed: [30, 110],
      life: [0.25, 0.5],
      size: [6, 2],
      spread: 0.7,
      offset: [-8, 8, -6, 6],
      drag: 2.2,
      rotV: 9,
    },
    ballTrail: {
      // Sparks, scattered: not a dotted line.
      kind: PK_FIRE,
      count: 1,
      color: 0xff6a76,
      speed: [20, 90],
      life: [0.2, 0.45],
      size: [2.6, 0.8],
      drag: 2.6,
      intensity: 2.0,
      stride: 26,
    },
    paddleHit: [
      {
        kind: PK_RING,
        count: 1,
        color: 0xff4655,
        speed: [0, 0],
        life: [0.3, 0.3],
        size: [10, 10],
        reach: 120,
        alpha: 0.85,
      },
      {
        // Slivers of the plate's bone face knocked loose.
        kind: PK_SHARD,
        count: 8,
        color: 0xece8e1,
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
        color: 0xff6a76,
        speed: [80, 260],
        life: [0.35, 0.8],
        size: [3, 1],
        spread: Math.PI,
        drag: 2.0,
        intensity: 1.8,
      },
    ],
    bounce: [
      {
        kind: PK_RING,
        count: 1,
        color: 0xff4655,
        speed: [0, 0],
        life: [0.26, 0.26],
        size: [4, 4],
        reach: 54,
        alpha: 0.7,
      },
      {
        kind: PK_SHARD,
        count: 3,
        color: 0xece8e1,
        speed: [90, 240],
        life: [0.25, 0.55],
        size: [6, 2],
        spread: 1.2,
        drag: 2.0,
        rotV: 12,
      },
    ],
  },
};
