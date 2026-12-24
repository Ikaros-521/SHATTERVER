/**
 * Theme sprites: the cosmetic themes' own instanced shapes, in a program of their own.
 *
 * Petals, blossoms, bubbles, leaves, crests of water, fans, boughs, gems, arcs of light,
 * little fish, gears, tumbleweeds, lengths of riveted steel, puffs of dust, feathers, round
 * melons, small worlds, and — for the flat graphic looks — cut-corner plates, slanted bars,
 * chevrons, flat diamonds, stars, pixel clusters and zigzags; and, for the winter set, sticks
 * of candy, round mints and snowflakes. They share the
 * instance shader's vertex layout — a theme sprite is one instance,
 * written through `Pen.sprite` into the sprite batches — but nothing else: the game's own shapes
 * (bricks, the paddle, glows, rings, strokes) never run this code, and this code never runs for
 * a player who wears no theme. The renderer compiles the program the first time a frame has a
 * sprite to draw, and keeps a failure here to the sprites (see `renderer.ts`): a theme may lose
 * its looks on some GPU, the game never loses its frame.
 *
 * Instance layout: the same 20 floats as `shaders/instances`. Each shape reads its own subset:
 *   aPos      x, y, quad half-width, quad half-height
 *   aRotColor rotation, r, g, b
 *   aShape    alpha, shape, shape half-width, shape half-height
 *   aParm     p0, p1, FLAG_MIRROR, flash
 *   aExtra    halo, p2, -, -
 */

export const SHAPE_PETAL = 0;
export const SHAPE_BLOSSOM = 1;
export const SHAPE_BUBBLE = 2;
export const SHAPE_LEAF = 3;
export const SHAPE_CURL = 4;
export const SHAPE_FAN = 5;
export const SHAPE_BRANCH = 6;
export const SHAPE_CRYSTAL = 7;
export const SHAPE_ARC = 8;
export const SHAPE_FISH = 9;
export const SHAPE_GEAR = 10;
export const SHAPE_TUMBLE = 11;
export const SHAPE_GIRDER = 12;
export const SHAPE_PUFF = 13;
export const SHAPE_FEATHER = 14;
export const SHAPE_MELON = 15;
export const SHAPE_PLATE = 16;
export const SHAPE_SLASH = 17;
export const SHAPE_CHEVRON = 18;
export const SHAPE_DIAMOND = 19;
export const SHAPE_STAR = 20;
export const SHAPE_PIXELS = 21;
export const SHAPE_ZIG = 22;
export const SHAPE_PLANET = 23;
export const SHAPE_CANE = 24;
export const SHAPE_MINT = 25;
export const SHAPE_SNOWFLAKE = 26;

/** Sprite flag: the shape is mirrored across its own vertical axis. */
export const FLAG_MIRROR = 1;

/** How many shapes the program knows: anything at or past this draws nothing. */
export const SPRITE_SHAPES = 27;

/** The instance shader's vertex stage, plus the third shape parameter it never needed. */
export const SPRITE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aPos;
layout(location = 2) in vec4 aRotColor;
layout(location = 3) in vec4 aShape;
layout(location = 4) in vec4 aParm;
layout(location = 5) in vec4 aExtra;

// world → device pixel: scale, then translate (device px, y down)
uniform vec4 uView;
uniform vec2 uResolution;

out vec2 vLocal;
out vec2 vCenter;
flat out vec2 vQuad;
flat out vec4 vColor;
flat out vec4 vParm;
flat out vec4 vParm2;
flat out float vHalo;

void main() {
  vec2 local = aCorner * aPos.zw;
  float c = cos(aRotColor.x);
  float s = sin(aRotColor.x);
  vec2 world = aPos.xy + vec2(c * local.x - s * local.y, s * local.x + c * local.y);
  vec2 px = world * uView.x + uView.yz;
  gl_Position = vec4(px.x / uResolution.x * 2.0 - 1.0, 1.0 - px.y / uResolution.y * 2.0, 0.0, 1.0);
  vLocal = local;
  vCenter = aPos.xy;
  vQuad = aPos.zw;
  vColor = vec4(aRotColor.yzw, aShape.x);
  vParm = vec4(aShape.y, aShape.zw, aParm.x);
  vParm2 = vec4(aParm.y, aParm.z, aParm.w, aExtra.y);
  vHalo = aExtra.x;
}
`;

export const SPRITE_FRAG = `#version 300 es
precision highp float;

in vec2 vLocal;
in vec2 vCenter;
flat in vec2 vQuad;
flat in vec4 vColor;
flat in vec4 vParm;
flat in vec4 vParm2;
flat in float vHalo;

uniform float uTime;
// World units per device pixel: keeps edges antialiased at any window size.
uniform float uPixel;

out vec4 outColor;

const float TAU = 6.2831853;
const float HALF_TAU = 3.14159265;

float sdTriangle(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
  vec2 e0 = p1 - p0;
  vec2 e1 = p2 - p1;
  vec2 e2 = p0 - p2;
  vec2 v0 = p - p0;
  vec2 v1 = p - p1;
  vec2 v2 = p - p2;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(
    min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
    vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x))
  );
  return -sqrt(d.x) * sign(d.y);
}
/** The distance from p to the segment a-b. Unsigned. */
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * t);
}
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// ── theme sprites ──────────────────────────────────────────────────────────────────
// Shapes for the cosmetic themes. All return (premultiplied colour, coverage): a body carries
// its coverage in alpha and is alpha blended; a light returns 0 there and simply adds, beneath
// whatever the alpha-blended batch draws after it. Distances are in world units.

/** 0..1 coverage of a signed distance, antialiased across about one device pixel. */
float cover(float d, float px) {
  float aa = max(fwidth(d), px);
  return 1.0 - smoothstep(-aa, aa, d);
}

/**
 * The soft additive falloff just outside a shape. It is gone by 2.5 world units out, which the
 * default padded quad always holds: a halo that reached the quad's edge would show that edge.
 */
float bleed(float d, float reach) {
  float r = min(reach, 2.5);
  return exp(-max(d, 0.0) * 0.12) * (1.0 - smoothstep(0.0, r, d));
}

/** q, unless it is the exact centre: atan(0, 0) is undefined, and one undefined pixel spreads. */
vec2 offCentre(vec2 q) {
  return dot(q, q) > 1e-8 ? q : vec2(1e-4, 0.0);
}

// A sakura petal lying along x: narrow at its base (-1), round and notched at the tip (+1).
// p0 notch depth, p1 edge softness.
vec4 spPetal(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float flash, float halo) {
  vec2 q = p / h;
  float w = 0.30 + 0.70 * smoothstep(-1.0, 0.6, q.x);
  vec2 e = vec2(q.x, q.y / max(w, 0.04));
  float d = (length(e) - 1.0) * w * h.y;
  float cut = length((q - vec2(1.0 + 0.5 * p0, 0.0)) * h) - 0.55 * p0 * h.y;
  d = max(d, -cut);
  float aa = max(fwidth(d), uPixel) + p1 * min(h.x, h.y) * 0.6;
  float m = 1.0 - smoothstep(-aa, aa, d);
  // Lit from the tip: the outer half carries the pale colour, a crease runs down the middle.
  float tip = smoothstep(-0.9, 1.0, q.x);
  vec3 col = mix(rgb * 0.72, mix(rgb, vec3(1.0), 0.55), tip);
  col *= 1.0 - 0.16 * exp(-abs(q.y) * 9.0) * tip;
  col += rgb * flash * 0.6;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.4) * bleed(d, min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// A flower seen from above: p0 petals at bloom p1 (0 closed, 1 open), around a pale heart.
vec4 spBlossom(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float flash, float halo) {
  vec2 q = offCentre(p / h);
  float r = length(q);
  float ang = atan(q.y, q.x);
  float n = max(p0, 3.0);
  float wave = 0.5 + 0.5 * cos(ang * n);
  float edge = (0.5 + 0.5 * pow(wave, 0.7)) * p1 + 0.35 * (1.0 - p1);
  float d = (r - edge) * h.y;
  float m = cover(d, uPixel);
  // Petal creases: radial lines in the valleys between petals.
  float crease = pow(1.0 - wave, 6.0) * smoothstep(0.25, 0.9, r);
  vec3 col = mix(mix(rgb, vec3(1.0), 0.62), rgb * 0.80, smoothstep(0.85, 0.15, r));
  col *= 1.0 - 0.22 * crease;
  float heart = 1.0 - smoothstep(0.13, 0.19, r);
  col = mix(col, mix(vec3(1.0, 0.93, 0.6), rgb, 0.25), heart);
  col += rgb * flash * 0.5;
  return vec4((col * m + rgb * bleed(d, min(h.x, h.y) * 0.8) * halo) * alpha, m * alpha);
}

// A soap-thin bubble: p0 rim thickness (of the radius), p1 strength of the two specular highlights.
vec4 spBubble(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float flash, float halo) {
  vec2 q = offCentre(p / h);
  float r = length(q);
  float ang = atan(q.y, q.x);
  float aa = max(fwidth(r), uPixel / h.y);
  float band = 1.0 - smoothstep(p0 * 0.4, p0 * 1.6, abs(r - 0.90));
  float line = band * (0.55 + 0.45 * cos(ang - 2.5));
  float body = (1.0 - smoothstep(0.0, 0.9, r)) * 0.14;
  float s1 = 1.0 - smoothstep(0.0, 0.30 + aa, length(q - vec2(-0.42, -0.46)));
  float s2 = 1.0 - smoothstep(0.0, 0.14 + aa, length(q - vec2(0.40, 0.52)));
  float s = (s1 + s2 * 0.6) * p1;
  vec3 col = mix(rgb, vec3(1.0), 0.6) * line * 1.4 + rgb * body + vec3(1.0) * s;
  col += rgb * flash;
  float a = clamp(line + body * 0.6 + s, 0.0, 1.0);
  return vec4((col + rgb * halo * band * 0.5) * alpha, a * alpha);
}

// A leaf lying along x. p0 pointiness of the two tips, p1 strength of the veins.
vec4 spLeaf(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float flash, float halo) {
  vec2 q = p / h;
  float ex = 2.4 + 2.4 * clamp(p0, 0.0, 1.0);
  float ax = max(abs(q.x), 1e-4);
  float f = pow(ax, ex) + pow(abs(q.y) / 0.58, 2.0) - 1.0;
  vec2 g = vec2(ex * pow(ax, ex - 1.0), 2.0 * q.y / (0.58 * 0.58));
  float d = f / max(length(g), 1e-4) * h.y;
  float m = cover(d, uPixel);
  // Folded along the midrib: the lower half catches more light.
  float fold = smoothstep(-0.25, 0.25, q.y);
  vec3 col = mix(rgb * 0.72, rgb * 1.22 + vec3(0.03), fold);
  float mid = 1.0 - smoothstep(0.0, 0.035 + uPixel / h.y, abs(q.y));
  float ribs = 1.0 - smoothstep(0.0, 0.05, abs(fract(q.x * 2.6 - abs(q.y) * 1.3) - 0.5));
  ribs *= step(0.06, abs(q.y)) * (1.0 - step(0.5, abs(q.y)));
  col = mix(col, mix(rgb, vec3(1.0), 0.55), clamp(mid + ribs * 0.45, 0.0, 1.0) * p1);
  col *= 0.8 + 0.2 * smoothstep(-1.0, 1.0, q.x);
  col += rgb * flash * 0.6;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// A crest of water: a column rising from the base of the box that hooks over at the top and
// curls back down the other side. p0 thickness in world units, p1 sweep in radians (how far the
// hook turns past its start on the left), p2 taper of the tip (0 needle, 1 as thick as the base).
vec4 spCurl(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  float R = h.x * 0.82;
  vec2 c = vec2(0.0, -h.y + R);
  vec2 pc = p - c;
  float sweep = max(p1, 0.2);
  // Angular position relative to the middle of the arc, so the interval never wraps.
  float bearing = mod(atan(pc.y, pc.x) + TAU, TAU);
  float u = mod(bearing - (HALF_TAU + sweep * 0.5) + TAU, TAU);
  if (u > HALF_TAU) u -= TAU;
  float len = length(pc);
  float k = clamp((u + sweep * 0.5) / sweep, 0.0, 1.0);
  float thick = mix(p0, p0 * p2, k);
  float dArc = abs(len - R) - thick;
  if (abs(u) > sweep * 0.5) {
    float end = u > 0.0 ? sweep * 0.5 : -sweep * 0.5;
    vec2 tip = c + R * vec2(cos(HALF_TAU + sweep * 0.5 + end), sin(HALF_TAU + sweep * 0.5 + end));
    dArc = length(p - tip) - mix(p0, p0 * p2, end > 0.0 ? 1.0 : 0.0);
  }
  // The straight run up the left side, from the base to where the arc begins. Its distance is
  // taken beyond the segment's two ends only: between them it is the plain sideways distance.
  float dy = max(0.0, max(c.y - p.y, p.y - h.y));
  float dRun = length(vec2(p.x + R, dy)) - p0;
  float onArc = step(dArc, dRun);
  float d = min(dArc, dRun);
  float m = cover(d, uPixel);
  float along = mix(clamp((h.y - p.y) / max(h.y - c.y, 1.0), 0.0, 1.0) * 0.3, 0.3 + 0.7 * k, onArc);
  // Across the band: -1 its inner side, +1 the outer skin.
  float off = clamp(mix(-(p.x + R) / max(p0, 0.1), (len - R) / max(thick, 0.1), onArc), -1.0, 1.0);
  // The outer skin and the curling tip turn to foam.
  float foam = clamp(smoothstep(-0.2, 0.9, off) * 0.5 + smoothstep(0.45, 1.0, along) * 0.6, 0.0, 1.0);
  vec3 col = mix(rgb * 0.8, mix(rgb, vec3(1.0), 0.7), foam);
  col += rgb * flash;
  float a = mix(0.86, 0.45, along * along);
  return vec4((col * m + mix(rgb, vec3(1.0), 0.4) * bleed(d, min(h.x, h.y) * 0.7) * halo) * alpha, m * a * alpha);
}

// A folding fan opened upwards from the origin: p0 half-angle in radians, p1 number of ribs,
// p2 brightness of the ribs. The paper is translucent, densest near the pivot.
vec4 spFan(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = offCentre(p / h);
  float r = length(q);
  float half0 = max(p0, 0.05);
  float ang = atan(q.x, -q.y);
  float d = max(r - 1.0, (abs(ang) - half0) * max(r, 0.05)) * h.y;
  float m = cover(d, uPixel);
  float u = (ang / half0 * 0.5 + 0.5) * max(p1 - 1.0, 1.0);
  float rib = 1.0 - smoothstep(0.0, 0.07 + fwidth(u), abs(u - floor(u + 0.5)));
  float edge = 1.0 - smoothstep(0.0, 0.025 + fwidth(r), abs(r - 0.985));
  vec3 col = mix(rgb, vec3(1.0), 0.35 + 0.4 * r);
  col += mix(rgb, vec3(1.0), 0.3) * (rib * p2 + edge * 0.9) * 1.6 + rgb * flash * 0.8;
  float a = m * (0.42 + 0.30 * (1.0 - r));
  return vec4((col * a + rgb * m * halo) * alpha, a * alpha);
}

// A bough lying along x: a rod whose centreline bows by p1, p0 thick as a share of the half
// height, with bark grain to the strength of p2. Lit from above.
vec4 spBranch(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = p / h;
  float yc = p1 * q.x * q.x;
  float rad = max(p0, 0.05) * h.y;
  float dx = max(abs(q.x) - 0.90, 0.0) * h.x;
  float dy = (q.y - yc) * h.y;
  float d = length(vec2(dx, dy)) - rad;
  float m = cover(d, uPixel);
  float side = clamp(dy / rad, -1.0, 1.0);
  float streak = vnoise(vec2(q.x * 3.0, side * 2.2));
  float fleck = vnoise(vec2(q.x * 9.0, side * 5.0 + 7.0));
  vec3 col = rgb * (1.0 - 0.30 * side) * (0.82 + 0.36 * streak) * (1.0 - 0.22 * p2 * fleck);
  // A lit ridge along the top edge.
  col += mix(rgb, vec3(1.0), 0.6) * (1.0 - smoothstep(-rad * 0.95, -rad * 0.55, dy)) * 0.22;
  col += rgb * flash * 0.7;
  return vec4((col * m + rgb * bleed(d, min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// A cut gem with p0 sides and a vertex pointing up, lit from the upper left: every facet takes a
// different share of the light. Light pools in the middle, and p1 is the strength of a slow swirl
// inside it, at phase p2 radians.
vec4 spCrystal(
  vec2 p,
  vec2 h,
  vec3 rgb,
  float alpha,
  float p0,
  float p1,
  float p2,
  float flash,
  float halo
) {
  vec2 q = offCentre(p / h);
  float r = length(q);
  float n = max(floor(p0 + 0.5), 3.0);
  float an = HALF_TAU / n;
  float a = atan(q.x, -q.y);
  // Each sector is centred halfway between two vertices, on an edge's normal. Taken from the
  // diagonal (an from vertical) that puts a vertex dead centre at the top.
  float bn = mod(a, 2.0 * an) - an;
  float d = (cos(bn) * r - cos(an)) * h.y;
  float m = cover(d, uPixel);
  float sector = floor(a / (2.0 * an));
  // Every facet takes its own share of a light from the upper left.
  float lit = 0.5 + 0.5 * cos(((sector + 0.5) / n) * TAU + 2.2);
  float dIn = (cos(bn) * r - cos(an) * 0.52) * h.y;
  float table = cover(dIn, uPixel);
  float core = pow(max(1.0 - r, 0.0), 1.6);
  float swirl = vnoise(vec2(a * 1.2 + p2, r * 2.6 - p2 * 0.6));
  vec3 col = rgb * (0.3 + 0.95 * lit);
  col = mix(col, mix(rgb, vec3(1.0), 0.35) * (0.6 + 0.5 * lit), table * 0.6);
  // The swirl of light inside stays the stone's own colour, a shade paler; only its very heart
  // warms towards white, and only a little.
  col += mix(rgb, vec3(1.0), 0.2) * p1 * swirl * core * 0.55;
  col += mix(rgb, vec3(1.0), 0.85) * pow(core, 3.0) * 0.22;
  col += vec3(1.0) * flash * 0.8;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.3) * bleed(d, min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// A band of light on a circle: p0 thickness (of the radius), from angle p1, sweeping p2 radians
// (either way). Bright at the head of the sweep, fading to nothing at its tail. A pure light.
vec4 spArc(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = offCentre(p / h);
  float r = length(q);
  float u = mod(atan(q.y, q.x) - p1 + TAU, TAU);
  float len = max(abs(p2), 1e-3);
  float aa = fwidth(u) + 0.01;
  float win = smoothstep(0.0, aa, u) * (1.0 - smoothstep(len, len + aa, u));
  float band = 1.0 - smoothstep(p0 * 0.5, p0 * 1.5, abs(r - 0.88));
  float head = p2 >= 0.0 ? 1.0 - u / len : u / len;
  float m = band * win;
  return vec4((mix(rgb, vec3(1.0), 0.35) * (0.6 + 0.6 * head) + rgb * flash) * m * alpha, 0.0);
}

// A small fish heading along +x: a lens of a body, a forked tail, one bright eye. p2 is the
// phase of the tail's flick.
vec4 spFish(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = p / h;
  float tail = sin(p2 * 9.0) * 0.10;
  float d = min(
    length((q - vec2(0.12, 0.0)) * vec2(1.0, 2.1)) - 0.62,
    sdTriangle(q, vec2(-0.28, 0.0), vec2(-0.96, 0.42 + tail), vec2(-0.96, -0.42 + tail))
  ) * h.y;
  float m = cover(d, uPixel);
  vec3 col = mix(rgb * 0.7, mix(rgb, vec3(1.0), 0.45), smoothstep(-0.3, 0.6, -q.y));
  col = mix(col, vec3(1.0), 1.0 - smoothstep(0.05, 0.085, length(q - vec2(0.46, -0.08))));
  col += rgb * flash * 0.6;
  return vec4((col * m + rgb * bleed(d, min(h.x, h.y) * 0.8) * halo) * alpha, m * alpha);
}

// Steel and rust, as every iron shape below is coloured: the passed colour is the rust, and the
// metal under it is that colour drained to a dark grey a touch on the cool side. It is kept dark
// on purpose: the frame is tone-mapped and bloomed, which lifts a mid grey to near white.
vec3 ironSteel(vec3 rgb) {
  return mix(vec3(dot(rgb, vec3(0.30, 0.55, 0.15))), rgb, 0.15) * 0.36 + vec3(0.012, 0.03, 0.055);
}

// A gear or a nut lying flat, lit on its bevels. p0 teeth; p1 tooth depth as a share of the radius
// (0 is a disc, 0.13 with six teeth a hexagonal nut); p2 the bore as a share of the radius, under
// a tenth of which it is a solid head. A positive bore draws a wheel — the ring joined to a small
// nut of a hub by spokes — and a negative one a plain ring, for a core to show through it.
vec4 spGear(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = offCentre(p / h);
  float r = length(q);
  float a = atan(q.y, q.x);
  float n = max(floor(p0 + 0.5), 3.0);
  float depth = clamp(p1, 0.0, 0.45);
  // Flat-topped teeth: the outline steps down over the last third of the way into a valley.
  float tooth = abs(fract(a / TAU * n + 0.5) - 0.5) * 2.0;
  float valley = smoothstep(0.62, 0.96, tooth);
  float outline = 1.0 - depth * valley;
  float d = (r - outline) * h.y;
  // A narrow bevel along the outline: on a wheel as small as a paddle's, a wider one would be
  // most of its face, and read as a pale disc rather than iron.
  float rim = 1.0 - smoothstep(0.0, 0.045, outline - r);
  float bore = abs(p2);
  if (bore > 0.1) {
    // The space inside the ring: the bore, less whatever crosses it — a wheel's spokes and hub.
    float open = (r - bore) * h.y;
    if (p2 > 0.0) {
      float spokes = clamp(floor(n * 0.5 + 0.5), 3.0, 5.0);
      float across = (fract(a / TAU * spokes + 0.5) - 0.5) * (TAU / spokes) * r;
      // A spoke runs from under the hub to under the ring, so neither joint can show.
      float spoke = max(abs(across) - 0.08, max(0.22 - r, r - bore + 0.03)) * h.y;
      float hubTooth = abs(fract(a / TAU * 6.0 + 0.5) - 0.5) * 2.0;
      float hub = (r - 0.27 * (1.0 - 0.13 * smoothstep(0.62, 0.96, hubTooth))) * h.y;
      open = max(open, -min(spoke, hub));
    }
    d = max(d, -open);
  }
  float m = cover(d, uPixel);
  // Steel on the faces, rust in blotches. A wheel is brightest at its teeth and a solid head at
  // its rim, where the light catches the bevel; the valleys keep the shadow between them.
  float rust = smoothstep(0.50, 0.68, vnoise(q * 3.3 + 7.0)) * (0.6 + 0.4 * vnoise(q * 1.1 + 1.0));
  vec3 col = mix(ironSteel(rgb), rgb * (0.62 + 0.5 * vnoise(q * 9.0)), rust);
  col *= mix(0.80 + 0.20 * (1.0 - r), 0.62 + 0.40 * smoothstep(bore, 1.0, r), step(0.1, bore));
  col *= 1.0 - 0.26 * valley;
  col += mix(rgb, vec3(1.0), 0.72) * rim * (1.0 - 0.45 * rust) * 0.42;
  col += mix(rgb, vec3(1.0), 0.5) * flash * 0.8;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.4) * bleed(d, min(h.x, h.y) * 0.8) * halo) * alpha, m * alpha);
}

// A tumbleweed: a loose ball of twigs. Each stem is the rim of a tilted hoop — the way a hoop
// about a ball looks from where you stand — so every one of them spans the ball and crosses the
// rest inside it. p0 stem thickness in world units, p1 how many there are (0..1).
vec4 spTumble(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = offCentre(p / h);
  float r = length(q);
  float thick = max(p0, 0.5);
  // The nearest rim of any hoop. Each distance is made unsigned before the least is taken: the
  // hoops are nested, and the least signed one would only ever be the innermost hoop's depth.
  float d = 1e5;
  float shade = 0.7;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= p1 * 8.0) break;
    float fi = float(i);
    float ang = hash11(fi + 2.0) * TAU;
    float squash = 0.18 + 0.70 * hash11(fi + 9.0);
    float reach = 0.80 + 0.22 * hash11(fi * 1.7 + 21.0);
    vec2 e = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * (q - (vec2(hash11(fi + 31.0), hash11(fi + 41.0)) - 0.5) * 0.16);
    // Bowed out of round by the stem's own crookedness.
    float wob = 1.0 + 0.07 * sin(atan(e.y, e.x) * 3.0 + fi * 2.1);
    float di = abs((length(vec2(e.x, e.y / squash)) - wob * reach) * squash * h.y);
    if (di < d) {
      d = di;
      shade = 0.62 + 0.5 * hash11(fi * 4.7 + 5.0);
    }
  }
  d -= thick;
  float m = cover(d, uPixel);
  vec3 col = rgb * shade * (0.58 + 0.50 * r);
  col += rgb * flash * 0.6;
  return vec4((col * m + rgb * bleed(d, thick * 3.0) * halo) * alpha, m * alpha);
}

// A length of riveted steel plate lying along x, lit from the sky above it: a pale rim along its
// top face, rust in blotches and in streaks running down, bolted through its middle. p0 strength
// of the rust, p1 number of rivets (none under one), p2 strength of the seams between lengths.
vec4 spGirder(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  // True distances in world units, so the bar's worn corners are as round at any length.
  float k = min(h.y * 0.36, 2.6);
  vec2 e = vec2(h.x, h.y * 0.94);
  vec2 w = abs(p) - e + k;
  float d = length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - k;
  float m = cover(d, uPixel);
  float across = clamp(p.y / h.y * 0.5 + 0.5, 0.0, 1.0);
  float blotch = vnoise(vec2(p.x * 0.045, p.y * 0.09) + 3.0);
  float streak = vnoise(vec2(p.x * 0.23, p.y * 0.02 + 1.0));
  float rust = smoothstep(0.44, 0.62, blotch * 0.6 + streak * 0.4) * clamp(p0, 0.0, 1.0);
  vec3 steel = ironSteel(rgb) * (1.0 - 0.40 * across);
  vec3 col = mix(steel, rgb * (0.62 + 0.5 * vnoise(p * 0.5)), rust);
  // The bevel of each face: a thin line of sky light along the top, shadow along the bottom.
  float top = 1.0 - smoothstep(0.0, 1.6, p.y + e.y);
  float bottom = smoothstep(0.0, 1.8, p.y - (e.y - 1.8));
  col += mix(rgb, vec3(1.0), 0.70) * top * (0.50 - 0.22 * rust);
  col *= 1.0 - 0.55 * bottom;
  // Rivets: a head every so often along the middle, lit on top and in shadow below.
  float n = max(floor(p1 + 0.5), 1.0);
  float rr = min(1.4, h.y * 0.2);
  vec2 rp = vec2((fract((p.x / h.x + 1.0) * 0.5 * n + 0.5) - 0.5) * (2.0 * h.x / n), p.y);
  float head = cover(length(rp) - rr, uPixel) * step(1.0, p1);
  col = mix(col, mix(vec3(0.08, 0.08, 0.09), vec3(0.78, 0.76, 0.72), clamp(0.5 - 0.5 * rp.y / rr, 0.0, 1.0)) * (1.0 - 0.4 * rust), head);
  // Seams: the bar is bolted together from three lengths of plate.
  float seamD = abs(fract((p.x / h.x) * 1.5 + 0.5) - 0.5) / 1.5 * h.x;
  float seam = (1.0 - smoothstep(0.0, max(fwidth(p.x), uPixel) * 1.6, seamD)) * step(abs(p.x), e.x - 3.0);
  col *= 1.0 - 0.55 * seam * clamp(p2, 0.0, 1.0);
  col += mix(rgb, vec3(1.0), 0.6) * flash * 0.55;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.4) * bleed(d, min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// A puff of dust: a soft, matte cloud, ragged at its rim and thinning towards it. p0 hardness of
// the middle (0 hazy, 1 dense), p1 its opacity, p2 the seed of its raggedness.
vec4 spPuff(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = offCentre(p / h);
  float r = length(q);
  float ragged = vnoise(q * 3.6 + p2 * 6.0);
  float edge = r + (ragged - 0.5) * 0.55;
  float m = clamp(1.0 - smoothstep(mix(0.55, 0.05, p0), 1.0, edge), 0.0, 1.0) * clamp(p1, 0.0, 1.0);
  vec3 col = rgb * (0.82 + 0.36 * ragged) * (1.0 + flash * 0.5);
  return vec4((col * m + rgb * halo * m * 0.2) * alpha, m * alpha);
}

// A white feather lying along +x, its quill at the root (-1) and its tip at +1: the vane widens to
// a third of the way along and comes to a soft point, broader on one side of the quill than on the
// other (as a flight feather's is), with one barb split to a side, so it does not read as a leaf.
// p0 depth of the splits, p1 how much of the passed colour the tip takes (a blush), p2 strength of
// the pale line along its edge, which keeps a white feather legible over a white cloud. rgb is
// that blush colour.
vec4 spFeather(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = p / h;
  float t = clamp((q.x + 1.0) * 0.5, 0.0, 1.0);
  float v = clamp((t - 0.15) / 0.85, 0.0, 1.0);
  // The vane's half-width as a share of the box: widest a third of the way along. The vane under
  // the quill is the broader one; the vane over it takes two thirds of that.
  float w = pow(max(sin(3.14159265 * min(v * 1.04, 1.0)), 0.0), 0.55) * (0.94 - 0.20 * v);
  float split = clamp(p0, 0.0, 1.0) * 0.40;
  w *= 1.0 - split * (1.0 - smoothstep(0.0, 0.05, abs(v - 0.60))) * step(0.0, q.y);
  w *= 1.0 - split * (1.0 - smoothstep(0.0, 0.05, abs(v - 0.78))) * step(q.y, 0.0);
  float vane = (abs(q.y) - w * mix(0.66, 1.0, step(0.0, q.y))) * h.y;
  // Past its point the vane is gone: only the quill runs on.
  vane = max(vane, (v - 0.965) * 1.7 * h.x);
  float shaft = length(vec2(max(abs(p.x) - h.x * 0.92, 0.0), p.y)) - max(0.45, h.y * 0.075);
  // White, blushed towards the tip, a shade deeper along its lower edge, streaked with barbs.
  vec3 col = mix(vec3(0.97, 0.975, 0.985), rgb * 1.04 + vec3(0.16, 0.12, 0.13), clamp(p1, 0.0, 1.0) * smoothstep(0.30, 1.0, v));
  col *= 1.0 - 0.13 * smoothstep(-0.2, 0.9, q.y / max(w, 0.08));
  col *= 0.95 + 0.09 * vnoise(vec2(t * 22.0, q.y * 2.0 + 4.0));
  // The line along its edge, a pixel within the vane's rim.
  float rim = exp(-pow((vane + 0.55) / 0.6, 2.0)) * clamp(p2, 0.0, 1.0);
  col = mix(col, mix(rgb, vec3(1.0), 0.30) * 0.74, rim);
  // The quill: a shade warmer than the vane.
  float quill = cover(shaft, uPixel);
  col = mix(col, mix(rgb, vec3(1.0), 0.55) * 0.90, quill);
  float m = max(cover(vane, uPixel), quill);
  col += rgb * flash * 0.6;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.6) * bleed(min(vane, shaft), min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// A whole round melon. Lit from the upper left, with its dark stripes running from stem to flower
// end, so they close up towards the top and the bottom and slide round as p1 turns. p0 strength of
// the stripes, p1 how far they have rolled (radians), p2 the light pooled at its heart. rgb is the
// rind between them.
vec4 spMelon(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = p / h;
  float unit = min(h.x, h.y);
  float r = length(q);
  float d = (r - 0.94) * unit;
  float m = cover(d, uPixel);
  // On the sphere, z towards the eye, and the light from the upper left and a little in front.
  vec2 e = q / 0.94;
  vec3 n = vec3(e, sqrt(max(1.0 - dot(e, e), 0.0)));
  vec3 l = vec3(-0.50, -0.62, 0.60) / 0.98;
  float lit = clamp(dot(n, l), 0.0, 1.0);
  // Longitude about the upright axis: what the stripes follow. They wander a little as they go.
  float lon = atan(n.x, n.z) + p1 + 0.16 * vnoise(vec2(n.y * 2.4, 7.3));
  // Distance to the middle of the nearest stripe, as a share of the gap between two. Zero there,
  // half-way between them: it runs on across the wrap, so no seam shows where the angle turns.
  float tri = abs(fract(lon * 9.0 / TAU + 0.5) - 0.5);
  float aa = max(fwidth(tri), 0.004);
  float band = 1.0 - smoothstep(0.17 - aa, 0.17 + aa, tri);
  // Every stripe runs together at the stem and at the flower's end.
  band = max(band, (1.0 - smoothstep(0.0, 0.14, length(n.xz))) * 0.8);
  vec3 flesh = rgb * (0.50 + 0.80 * lit);
  vec3 stripe = (rgb * 0.30 + vec3(0.0, 0.012, 0.02)) * (0.55 + 0.75 * lit);
  vec3 col = mix(flesh, stripe, band * clamp(p0, 0.0, 1.0));
  // Sky light along the lower rim, and one highlight from the upper left.
  col += vec3(0.42, 0.56, 0.78) * smoothstep(0.80, 0.93, r) * clamp(0.3 + 0.7 * (n.x * 0.6 + n.y * 0.8), 0.0, 1.0) * 0.45;
  vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
  col += vec3(1.0, 0.99, 0.96) * pow(max(dot(n, hv), 0.0), 26.0) * 0.55;
  // The scar where the stem was.
  col = mix(col, vec3(0.80, 0.82, 0.58) * (0.7 + 0.5 * lit), cover(length(q - vec2(0.0, -0.78)) * unit - unit * 0.10, uPixel) * 0.9);
  // Light pooled at the heart.
  col += mix(rgb, vec3(1.0), 0.75) * pow(max(1.0 - r / 0.94, 0.0), 2.0) * 0.55 * clamp(p2, 0.0, 1.0);
  col += rgb * flash * 0.6;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.4) * bleed(d, unit * 0.8) * halo) * alpha, m * alpha);
}

// A whole small world seen square on: sea and land under a drift of cloud, lit from the upper
// left, with a rim of air along its limb. p0 is the share of land, p1 turns the globe (the land
// wanders east and the cloud drifts a little faster), p2 the strength of the cloud. rgb is the sea.
vec4 spPlanet(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = p / h;
  float unit = min(h.x, h.y);
  float r = length(q);
  float d = (r - 0.94) * unit;
  float m = cover(d, uPixel);
  // On the sphere, z toward the eye, and the light from the upper left and a little in front.
  vec2 e = q / 0.94;
  vec3 n = vec3(e, sqrt(max(1.0 - dot(e, e), 0.0)));
  vec3 l = vec3(-0.50, -0.62, 0.60) / 0.98;
  float lit = clamp(dot(n, l), 0.0, 1.0);
  // The land: blotches of two sizes, wandering east as the globe turns.
  float share = clamp(p0, 0.0, 1.0);
  vec2 g = vec2(n.x * 2.6 + p1 * 0.6, n.y * 2.6);
  float landN = vnoise(g) * 0.62 + vnoise(g * 2.3 + 7.0) * 0.38;
  float land = smoothstep(0.62 - share * 0.28, 0.64 - share * 0.28, landN);
  float shelf = smoothstep(0.50, 0.62, landN) * (1.0 - land);
  vec3 sea = mix(rgb * 0.36, rgb, shelf * 0.7);
  vec3 ground = mix(vec3(0.16, 0.34, 0.14), vec3(0.44, 0.38, 0.24), vnoise(g * 1.7 + 21.0));
  vec3 col = mix(sea, ground * (0.35 + 0.85 * lit), land);
  col = mix(col, sea, shelf * 0.35);
  col *= 0.22 + 0.62 * lit;
  // White polar caps, so the little world reads as an Earth and not as any ball.
  float cap = smoothstep(0.74, 0.86, abs(n.y));
  col = mix(col, vec3(0.88, 0.92, 0.97) * (0.30 + 0.55 * lit), cap * 0.85);
  // The cloud, torn and drifting a little faster than the land under it.
  float cloud = smoothstep(0.52, 0.72, vnoise(g * 1.4 + vec2(p1 * 0.35, 3.0)) * 0.6 + vnoise(g * 3.1 + 11.0) * 0.4) * clamp(p2, 0.0, 1.0);
  col = mix(col, vec3(0.84, 0.88, 0.95) * (0.12 + 0.60 * lit), cloud * 0.85);
  // Air lying thick toward the limb, and one highlight from the light.
  col += vec3(0.30, 0.55, 1.05) * pow(1.0 - n.z, 3.0) * (0.14 + 0.38 * lit);
  vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
  col += vec3(1.0, 0.99, 0.96) * pow(max(dot(n, hv), 0.0), 30.0) * 0.30;
  col += rgb * flash * 0.5;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.4) * bleed(d, unit * 0.9) * halo) * alpha, m * alpha);
}

// ── flat graphic shapes ─────────────────────────────────────────────────────────────
// The seven below share one manner: flat fills, hard edges, no texture. They are for the looks
// that take after a screen's own drawing rather than after anything in the world.

// A flat plate with cut corners, the look of a screen's own panel. p0 is the cut, as a share of
// the shorter half extent (0 a plain rectangle); p1 says which corners are cut, as a sum of 1
// top left, 2 top right, 4 bottom right and 8 bottom left (15 all four, 5 and 10 the two
// diagonals); p2 is the strength of its bevel: a thin line of light along the top and the left,
// a shadow along the bottom and the right. A shade lighter along its top.
vec4 spPlate(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  float unit = min(h.x, h.y);
  float k = clamp(p0, 0.0, 1.0) * unit;
  vec2 ap = abs(p);
  vec2 w = ap - h;
  float d = length(max(w, 0.0)) + min(max(w.x, w.y), 0.0);
  // Each cut is the half plane beyond a line laid across its corner at 45 degrees.
  float pick = floor(p1 + 0.5);
  float bit = mix(mix(1.0, 8.0, step(0.0, p.y)), mix(2.0, 4.0, step(0.0, p.y)), step(0.0, p.x));
  float cutOn = mod(floor(pick / bit + 0.001), 2.0);
  float cut = (mix(ap.y - ap.x, ap.x + ap.y, step(0.0, p.x)) - (h.x + h.y - k)) * 0.7071068;
  // The two coverages are taken apart and mixed, not the distances first: where a cut corner's
  // quarter meets one that is left square, the joined distance would step across that line, and
  // the width of its antialiasing with it.
  float m = mix(cover(d, uPixel), cover(max(d, cut), uPixel), cutOn);
  d = max(d, cut - 1e5 * (1.0 - cutOn));
  vec3 col = rgb * (1.06 - 0.12 * clamp(p.y / max(h.y, 1e-3) * 0.5 + 0.5, 0.0, 1.0));
  float bevel = clamp(p2, 0.0, 1.0);
  float lw = max(uPixel * 1.6, unit * 0.05);
  col += mix(rgb, vec3(1.0), 0.8) * (1.0 - smoothstep(lw * 0.35, lw, h.y + p.y)) * 0.75 * bevel;
  col += mix(rgb, vec3(1.0), 0.8) * (1.0 - smoothstep(lw * 0.35, lw, h.x + p.x)) * 0.45 * bevel;
  col *= 1.0 - 0.38 * bevel * (1.0 - smoothstep(lw * 0.35, lw, h.y - p.y));
  col *= 1.0 - 0.22 * bevel * (1.0 - smoothstep(lw * 0.35, lw, h.x - p.x));
  col += rgb * flash * 0.7;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, unit * 0.9) * halo) * alpha, m * alpha);
}

// A bar along x whose ends lean: the brisk stroke of a speed line. p0 is the lean, as how far
// each end runs on for every unit of height it rises (0.6 a forward stroke, a negative value a
// backward one); p1 draws its two ends out to points (0 cut with the lean, 1 a long diamond);
// p2 thins its colour from the head at +x back to the tail at -x. Its upper edge carries a
// line of light.
vec4 spSlash(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = p / h;
  float lean = clamp(p0, -3.0, 3.0);
  float u = q.x + lean * q.y;
  float reach = 1.0 - clamp(p1, 0.0, 1.0) * abs(q.y);
  float side = (abs(u) - reach) * h.x / sqrt(1.0 + lean * lean * h.x * h.x / max(h.y * h.y, 1e-6));
  float d = max(side, (abs(q.y) - 1.0) * h.y);
  float m = cover(d, uPixel);
  float t = clamp((q.x + 1.0) * 0.5, 0.0, 1.0);
  vec3 col = rgb * (1.0 - clamp(p2, 0.0, 1.0) * (1.0 - t) * 0.85 + 0.45 * t * t * t);
  col += mix(rgb, vec3(1.0), 0.7) * (1.0 - smoothstep(0.0, max(uPixel * 1.5, h.y * 0.28), h.y + p.y)) * 0.32 * clamp(h.y * 0.4, 0.0, 1.0);
  col += rgb * flash * 0.7;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// A chevron, point up: the mark of a step up, stacked p1 high in the box (1 to 6). p0 is the
// thickness of each, as a share of its own band's height; p2 lights its outer edge. Each runs
// from just under its band's top down to the band's foot, cut off flush at the box's sides.
vec4 spChevron(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  float n = clamp(floor(p1 + 0.5), 1.0, 6.0);
  float band = 2.0 * h.y / n;
  float yc = mod(p.y + h.y, band);
  float thick = clamp(p0, 0.08, 0.86);
  float drop = band * (1.0 - thick - 0.07);
  float outer = band * 0.07 + abs(p.x) / h.x * drop;
  // Across the arms the distance is taken square to them, so the coverage is even along them.
  float square0 = drop / max(sqrt(h.x * h.x + drop * drop), 1e-5);
  // Square to the box's top and bottom as well: a band's foot would otherwise wrap round into
  // the padding above the box.
  float d = max(max((outer - yc) * square0, (yc - outer - band * thick) * square0), max(abs(p.x) - h.x, abs(p.y) - h.y));
  // The width of the antialiasing is worked out rather than read off the neighbours: the bands
  // repeat, and across the line where one ends the distance steps, which would read as a feather.
  float aa = uPixel * (square0 + drop / max(h.x, 1e-5) * square0);
  // Nothing past the box itself: a band's foot would otherwise wrap round into the row above it.
  float m = (1.0 - smoothstep(-aa, aa, d)) * step(abs(p.x), h.x) * step(abs(p.y), h.y);
  float across = clamp((yc - outer) / max(band * thick, 1e-3), 0.0, 1.0);
  vec3 col = rgb * (1.0 + 0.42 * clamp(p2, 0.0, 1.0) * (1.0 - across) - 0.16 * across);
  col += rgb * flash * 0.7;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// A flat diamond folded along both its axes: four facets, each with its own share of the light
// from above. p0 is the contrast between them (0 a flat lozenge); p1 opens a smaller diamond
// through its middle, as a share of its half extents, for what is behind to show; p2 turns which
// facet is lit brightest, in quarter turns.
vec4 spDiamond(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = p / h;
  float unit = min(h.x, h.y) * 0.7071068;
  float d = (abs(q.x) + abs(q.y) - 1.0) * unit;
  float hole = clamp(p1, 0.0, 0.95);
  d = max(d, (hole - abs(q.x) - abs(q.y)) * unit - 1e5 * step(hole, 0.02));
  float m = cover(d, uPixel);
  float quadrant = step(0.0, q.x) + 2.0 * step(0.0, q.y);
  float tone = 0.775 + 0.225 * cos((quadrant - floor(p2 + 0.5)) * HALF_TAU + 0.6);
  float contrast = clamp(p0, 0.0, 1.0);
  vec3 col = rgb * (1.0 - 0.24 * contrast + 0.5 * contrast * tone);
  float crease = 1.0 - smoothstep(0.0, max(uPixel, unit * 0.05), min(abs(p.x), abs(p.y)));
  col += mix(rgb, vec3(1.0), 0.6) * crease * 0.3 * contrast;
  col += rgb * flash * 0.7;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, unit * 1.2) * halo) * alpha, m * alpha);
}

// A star of p0 points, the first straight up: flat and crisp, a touch lighter at its heart. p1
// is the reach of the valleys between the points, as a share of the points' own (0.38 a true
// five-point star, 0.7 a plump one); p2 lays a line of light along the upper side of each point.
vec4 spStar(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  float n = clamp(floor(p0 + 0.5), 3.0, 12.0);
  float reach = h.y;
  float inner = reach * clamp(p1, 0.12, 0.95);
  float sector = TAU / n;
  vec2 q = offCentre(p);
  float swing = atan(q.x, -q.y);
  float k = floor(swing / sector + 0.5);
  float tipA = k * sector;
  vec2 tip = reach * vec2(sin(tipA), -cos(tipA));
  vec2 before = inner * vec2(sin(tipA - sector * 0.5), -cos(tipA - sector * 0.5));
  vec2 after = inner * vec2(sin(tipA + sector * 0.5), -cos(tipA + sector * 0.5));
  float toBefore = sdSeg(q, before, tip);
  float toAfter = sdSeg(q, tip, after);
  // Its sign from where the point lies against the outline's own reach on its bearing: the star
  // is its own shadow from the centre, so that is the same test as which side of an edge it is on.
  float u = abs(swing - tipA);
  float rim = reach * inner * sin(sector * 0.5) / max(reach * sin(u) + inner * sin(sector * 0.5 - u), 1e-5);
  float d = min(toBefore, toAfter) * sign(length(q) - rim);
  float m = cover(d, uPixel);
  float heart = 1.0 - smoothstep(0.0, reach, length(q));
  vec3 col = rgb * (0.84 + 0.28 * heart);
  col += mix(rgb, vec3(1.0), 0.7) * clamp(p2, 0.0, 1.0) * 0.55 * (1.0 - smoothstep(0.0, max(uPixel * 1.5, reach * 0.06), toBefore)) * step(toBefore, toAfter);
  col += rgb * flash * 0.7;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, reach * 0.8) * halo) * alpha, m * alpha);
}

// A cluster of square pixels, as a screen prints them when it slips: p0 by p0 cells over the box,
// each on or off by its own lot, on to the share p1, from a table p2 picks. A hair of space
// between them, so each reads as one. Flat colour and nothing else.
vec4 spPixels(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  float n = clamp(floor(p0 + 0.5), 2.0, 10.0);
  vec2 cell = (p + h) / (2.0 * h) * n;
  vec2 id = floor(cell);
  vec2 f = fract(cell) - 0.5;
  // The padding round the box falls in cells of a row and a column past the grid: they stay off.
  float inside = step(0.0, id.x) * step(id.x, n - 0.5) * step(0.0, id.y) * step(id.y, n - 0.5);
  float on = step(hash21(id + vec2(p2 * 37.0, p2 * 11.0)), clamp(p1, 0.0, 1.0)) * inside;
  vec2 size = h / n;
  float d = max((abs(f.x) - 0.46) * size.x * 2.0, (abs(f.y) - 0.46) * size.y * 2.0);
  // As wide as a pixel and a half, by arithmetic: the cells repeat, and across the line where
  // one ends the distance steps, which would read as a feather.
  float m = (1.0 - smoothstep(-uPixel * 1.5, uPixel * 1.5, d)) * on;
  return vec4((rgb * (1.0 + flash * 0.7) * m + rgb * bleed(d + (1.0 - on) * 80.0, min(h.x, h.y) * 0.6) * halo) * alpha, m * alpha);
}

// A zigzag running along x: a hard flat strip that climbs and falls p0 times across the box, its
// crests at the top and its troughs at the bottom. p1 is its thickness as a share of the half
// height; p2 drains its colour from the head at +x back to the tail at -x.
vec4 spZig(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  float n = clamp(floor(p0 + 0.5), 1.0, 8.0);
  float half0 = h.x / n;
  float thick = clamp(p1, 0.05, 0.9) * h.y;
  float amp = max(h.y - thick, 0.0);
  float x = mod(p.x + h.x, 2.0 * half0);
  float slope = 2.0 * amp / max(half0, 1e-4);
  float line = -amp + slope * min(x, 2.0 * half0 - x);
  float d = abs(p.y - line) / sqrt(1.0 + slope * slope) - thick;
  // The width of the antialiasing is worked out, not read off the neighbours: the line repeats,
  // and across the line where one rise meets the last fall the distance steps.
  float aa = uPixel * (1.0 + slope) / sqrt(1.0 + slope * slope);
  // Nothing past the box: the line repeats, so it would run on into the padding at either end.
  float m = (1.0 - smoothstep(-aa, aa, d)) * step(abs(p.x), h.x);
  float t = clamp((p.x + h.x) / (2.0 * h.x), 0.0, 1.0);
  vec3 col = rgb * (1.0 - clamp(p2, 0.0, 1.0) * (1.0 - t) * 0.8);
  col += rgb * flash * 0.7;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, min(h.x, h.y) * 0.9) * halo) * alpha, m * alpha);
}

// ── winter sweets ──────────────────────────────────────────────────────────────────
// The three below are for the set of a snowy night: a stick of candy for the paddle, a round mint
// for the ball and a flake of snow for what falls. Each is a lit body, not a flat mark.

// A stick of candy: a round-ended bar wound with diagonal white stripes, drawn as a rod lit from
// above, with a line of gloss along its upper side and a shade along its lower. p0 is the roundness
// of its ends, as a share of the half height (1 a full capsule, 0 a plain bar); p1 slides the
// stripes along the rod, counted in stripes; p2 lays a ridge of snow along its top edge, thinning
// away before either end (0 none). rgb is the ground between the stripes.
vec4 spCane(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  float unit = min(h.x, h.y);
  float r = clamp(p0, 0.0, 1.0) * h.y;
  vec2 w = abs(p) - h + vec2(r, 0.0);
  float d = length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - r;
  float m = cover(d, uPixel);
  vec2 q = p / h;
  // The stripes: one for every two and a bit of the rod's thickness, measured across their slope.
  // The width of their antialiasing is arithmetic: they repeat, and reading it off the neighbours
  // would feather them.
  float period = unit * 2.3;
  float tri = abs(fract((p.x + p.y) / period + p1) - 0.5);
  float aa = max(uPixel * 1.4142 / period, 0.004);
  float stripe = 1.0 - smoothstep(0.21 - aa, 0.21 + aa, tri);
  // A rod lit from above: bright along its upper third, in shade below.
  float lit = 1.0 - 0.42 * smoothstep(-0.5, 1.0, q.y);
  vec3 col = mix(rgb * (0.72 + 0.50 * lit), vec3(0.98, 1.00, 1.10) * (0.70 + 0.40 * lit), stripe);
  // The gloss lies mostly on the white stripes: laid on the red ones at the same strength it
  // would turn them pink.
  float gloss = (q.y + 0.42) * 3.2;
  col += vec3(0.90, 0.92, 0.98) * exp(-gloss * gloss) * (0.06 + 0.22 * stripe);
  // The ridge of snow: white, a little blue in its shade, its foot uneven.
  float cap = -h.y + p2 * h.y * (0.60 + 0.32 * vnoise(vec2(p.x * 0.11, 3.0))) * smoothstep(h.x, h.x * 0.80, abs(p.x));
  float snow = 1.0 - smoothstep(-uPixel, uPixel, p.y - cap);
  col = mix(col, vec3(0.80, 0.87, 1.04) * (0.92 + 0.14 * vnoise(vec2(p.x * 0.07, 9.0))), snow);
  col += rgb * flash * 0.7;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, unit * 0.9) * halo) * alpha, m * alpha);
}

// A round mint: a white sweet with arms of colour winding out from its middle, swept round as they
// go the way the stripes of a pinwheel are, and turning with p1. Lit from the upper left like a
// little world, with a ring of shade just inside its rim where the sweet is pressed. p0 is how much
// of the arms the passed colour fills, p2 the light pooled at its heart. rgb is the colour of the arms.
vec4 spMint(vec2 p, vec2 h, vec3 rgb, float alpha, float p0, float p1, float p2, float flash, float halo) {
  vec2 q = p / h;
  float unit = min(h.x, h.y);
  float r = length(q);
  float d = (r - 0.94) * unit;
  float m = cover(d, uPixel);
  // The arms: five, each turning back through a share of a turn on its way out to the rim.
  float sweep = atan(offCentre(q).y, offCentre(q).x) + p1 + 2.2 * r;
  float tri = abs(fract(sweep * 5.0 / TAU + 0.5) - 0.5);
  float aa = max(fwidth(tri), 0.012);
  float arm = (1.0 - smoothstep(0.17 - aa, 0.17 + aa, tri)) * clamp(p0, 0.0, 1.0);
  // On the face of the sweet, z toward the eye, and the light from the upper left and a little in front.
  vec2 e = q / 0.94;
  vec3 n = vec3(e, sqrt(max(1.0 - dot(e, e), 0.0)));
  vec3 l = vec3(-0.50, -0.62, 0.60) / 0.98;
  float lit = clamp(dot(n, l), 0.0, 1.0);
  float shade = 0.55 + 0.55 * lit;
  vec3 col = mix(vec3(1.22, 1.26, 1.40) * shade, rgb * (0.62 + 0.46 * lit), arm);
  // The pressed rim: shade in the groove, light on the slope outside it.
  col *= 1.0 - 0.24 * smoothstep(0.78, 0.88, r) * (1.0 - smoothstep(0.90, 0.945, r));
  col += mix(rgb, vec3(1.0), 0.7) * smoothstep(0.89, 0.945, r) * 0.35 * (0.3 + 0.7 * lit);
  vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
  col += vec3(1.0, 0.99, 0.96) * pow(max(dot(n, hv), 0.0), 22.0) * 0.5;
  col += mix(rgb, vec3(1.0), 0.85) * pow(max(1.0 - r / 0.94, 0.0), 2.0) * 0.4 * clamp(p2, 0.0, 1.0);
  col += rgb * flash * 0.5;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.6) * bleed(d, unit * 0.9) * halo) * alpha, m * alpha);
}

// A snowflake: six arms from a small plate at the middle, each with a tick set off either side of
// it part-way out, as a flake of snow grows them. Flat and crisp, a touch brighter at its heart.
// p0 is the share of the shorter half extent the arms reach; p1 the heaviness of the arms, 0 fine
// and 1 stout. p2 is not read.
vec4 spSnowflake(
  vec2 p,
  vec2 h,
  vec3 rgb,
  float alpha,
  float p0,
  float p1,
  float p2,
  float flash,
  float halo
) {
  float unit = min(h.x, h.y);
  float reach = unit * clamp(p0, 0.2, 1.0) * 0.96;
  vec2 o = offCentre(p);
  // Folded into one sixth of the flake, about the arm that points up: u across that arm (either
  // side the same), w along it, both as a share of the reach.
  float sector = TAU / 6.0;
  float swing = mod(atan(o.x, -o.y) + sector * 0.5, sector) - sector * 0.5;
  vec2 v = vec2(abs(sin(swing)), cos(swing)) * (length(o) / reach);
  float stout = 0.045 + 0.045 * clamp(p1, 0.0, 1.0);
  float armD = length(vec2(v.x, clamp(v.y, 0.12, 1.0) - v.y)) - stout * (1.0 - 0.45 * v.y);
  float tickD = sdSeg(v, vec2(0.0, 0.50), vec2(0.31, 0.68)) - stout * 0.72;
  float d = (min(min(armD, tickD), length(v) - 0.15)) * reach;
  float m = cover(d, uPixel);
  float heart = 1.0 - smoothstep(0.0, reach, length(o));
  vec3 col = rgb * (0.80 + 0.30 * heart);
  col += rgb * flash * 0.7;
  return vec4((col * m + mix(rgb, vec3(1.0), 0.5) * bleed(d, unit * 0.8) * halo) * alpha, m * alpha);
}

void main() {
  int shape = int(vParm.x + 0.5);
  vec2 half_ = vParm.yz;
  float p0 = vParm.w;
  float p1 = vParm2.x;
  float flags = vParm2.y;
  float flash = vParm2.z;
  float p2 = vParm2.w;
  vec3 rgb = vColor.rgb;
  float alpha = vColor.a;

  // A theme sprite: mirrored first, so every shape below is written for one handedness.
  vec2 lp = mod(floor(flags + 0.5), 2.0) >= 1.0 ? vec2(-vLocal.x, vLocal.y) : vLocal;
  if (shape == 0) outColor = spPetal(lp, half_, rgb, alpha, p0, p1, flash, vHalo);
  else if (shape == 1) outColor = spBlossom(lp, half_, rgb, alpha, p0, p1, flash, vHalo);
  else if (shape == 2) outColor = spBubble(lp, half_, rgb, alpha, p0, p1, flash, vHalo);
  else if (shape == 3) outColor = spLeaf(lp, half_, rgb, alpha, p0, p1, flash, vHalo);
  else if (shape == 4) outColor = spCurl(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 5) outColor = spFan(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 6) outColor = spBranch(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 7) outColor = spCrystal(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 8) outColor = spArc(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 9) outColor = spFish(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 10) outColor = spGear(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 11) outColor = spTumble(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 12) outColor = spGirder(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 13) outColor = spPuff(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 14) outColor = spFeather(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 15) outColor = spMelon(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 16) outColor = spPlate(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 17) outColor = spSlash(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 18) outColor = spChevron(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 19) outColor = spDiamond(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 20) outColor = spStar(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 21) outColor = spPixels(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 22) outColor = spZig(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 23) outColor = spPlanet(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 24) outColor = spCane(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 25) outColor = spMint(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else if (shape == 26) outColor = spSnowflake(lp, half_, rgb, alpha, p0, p1, p2, flash, vHalo);
  else outColor = vec4(0.0);
}
`;
