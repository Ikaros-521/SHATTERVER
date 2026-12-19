import { PK_FIRE, PK_RING, PK_SHARD } from '../../particles';
import type { ThemeArt } from '../types';

/**
 * 双界黄昏 — a story told once around the sky, in four acts on one clock, so the scene turns
 * without a cut: dusk, with the two worlds hanging far apart and the beams of the towers holding
 * the light up; the closing, the sky going cold violet; the touch, a star where they meet, a ring
 * thrown out and the seam of them torn open; and the one world made of the two, cracked and
 * cooling to violet, with shards adrift. A great tree stands in the left column, a white city
 * under its tower in the right, and once in a while a small craft gets away over the ridge.
 *
 * The middle of the field is left to air: the worlds play under it, the shards drift in the
 * columns, and what glows inside the field is kept down so nothing reads as a target.
 *
 * Copy note: the shop's currency wording and the platform's review vocabulary both apply to
 * everything here (see AGENTS.md §2). This source is a string, and strings ship: the comments
 * below are read by the release scanner as surely as any name.
 */
export const TWINFALL_ART: ThemeArt<'twinfall'> = {
  id: 'twinfall',
  scene: {
    helpers: `
// The set's colours, in the frame's own units: the frame is tone mapped, so a colour that should
// come out a strong gold or a strong green goes in far hotter than the hex it will read as.
const vec3 GOLD = vec3(1.90, 0.73, 0.22);
const vec3 AMBER = vec3(1.10, 0.42, 0.12);
const vec3 ICE = vec3(0.35, 1.25, 1.55);
const vec3 BONE = vec3(1.25, 1.22, 1.14);
const vec3 LEAF = vec3(0.14, 0.62, 0.26);
const vec3 EMBER = vec3(1.70, 0.45, 0.10);
const vec3 PLUM = vec3(0.75, 0.28, 0.95);

// A line of half width w along the zero of d, antialiased by the pixel passed in.
float stroke(float d, float w, float pixel) {
  return 1.0 - smoothstep(max(w - pixel, 0.0), w + pixel, abs(d));
}

// Sparse stars on a jittered grid, each on its own twinkle. The low step keeps only the brightest.
vec3 stars(vec2 p, float pixel) {
  vec2 g = p / 0.085;
  vec2 id = floor(g);
  vec2 f = (fract(g) - 0.5) * 0.085;
  float lot = hash21(id + 5.0);
  vec2 o = (vec2(hash21(id + 1.3), hash21(id + 2.7)) - 0.5) * 0.06;
  float r = 0.0014 + 0.0022 * hash21(id + 9.1);
  float tw = 0.55 + 0.45 * sin(uTime * (0.6 + hash21(id + 3.3) * 1.4) + lot * 40.0);
  float dd = length(f - o);
  float pt = 1.0 - smoothstep(r - pixel, r + pixel, dd);
  pt += exp(-dd / (r * 6.0)) * 0.30;
  vec3 tint = mix(vec3(0.70, 0.80, 1.0), vec3(1.0, 0.85, 0.70), hash21(id + 7.7));
  float keep = step(lot, uDetail > 0.5 ? 1.0 : 0.90);
  return tint * pt * tw * 0.50 * keep * step(0.80, lot);
}

// The great tree, limb by limb: each from its foot to its tip, with its radius at each end. The
// trunk first, then the boughs it forks into, the low ones before the high ones, each in two pieces,
// and last the roots it stands on, which carry no vein.
const int LIMBS = 18;
const vec4 LIMB[18] = vec4[18](
  vec4(-0.03, -0.06, -0.03, 0.26),
  vec4(-0.05, 0.18, -0.26, 0.36),
  vec4(-0.26, 0.36, -0.36, 0.56),
  vec4(0.00, 0.18, 0.24, 0.36),
  vec4(0.24, 0.36, 0.38, 0.54),
  vec4(-0.04, 0.24, -0.20, 0.54),
  vec4(-0.20, 0.54, -0.24, 0.80),
  vec4(0.00, 0.25, 0.18, 0.56),
  vec4(0.18, 0.56, 0.26, 0.82),
  vec4(-0.03, 0.26, 0.02, 0.60),
  vec4(0.02, 0.60, -0.06, 0.88),
  vec4(0.02, 0.60, 0.12, 0.86),
  vec4(-0.24, 0.64, -0.32, 0.80),
  vec4(0.26, 0.66, 0.36, 0.80),
  vec4(-0.05, 0.06, -0.40, -0.012),
  vec4(0.00, 0.06, 0.37, -0.012),
  vec4(-0.06, 0.05, -0.16, -0.028),
  vec4(0.01, 0.05, 0.16, -0.030)
);
const vec2 LRAD[18] = vec2[18](
  vec2(0.115, 0.070),
  vec2(0.048, 0.028), vec2(0.028, 0.010),
  vec2(0.048, 0.028), vec2(0.028, 0.010),
  vec2(0.040, 0.022), vec2(0.022, 0.008),
  vec2(0.040, 0.022), vec2(0.022, 0.008),
  vec2(0.044, 0.024),
  vec2(0.024, 0.008), vec2(0.024, 0.008),
  vec2(0.012, 0.004), vec2(0.012, 0.004),
  vec2(0.040, 0.006), vec2(0.040, 0.006), vec2(0.026, 0.004), vec2(0.026, 0.004)
);
// Where in the beat each limb's vein runs: the share of the beat at which its light sets out from
// the foot, and the share at which it reaches the tip. A bough's sets out as the trunk's passes
// the height it springs from.
const vec2 SWEEP[18] = vec2[18](
  vec2(0.02, 0.50),
  vec2(0.34, 0.60), vec2(0.58, 0.80),
  vec2(0.34, 0.60), vec2(0.58, 0.80),
  vec2(0.46, 0.72), vec2(0.70, 0.92),
  vec2(0.46, 0.72), vec2(0.70, 0.92),
  vec2(0.48, 0.70),
  vec2(0.68, 0.90), vec2(0.68, 0.90),
  vec2(0.88, 1.00), vec2(0.88, 1.00),
  vec2(-1.0, 0.0), vec2(-1.0, 0.0), vec2(-1.0, 0.0), vec2(-1.0, 0.0)
);

// The crown, as masses of leaves: the middle of each and its radius. A broad dome, wider than it
// is tall, sitting low over the fork.
const vec3 BLOB[12] = vec3[12](
  vec3(0.05, 0.60, 0.30),
  vec3(-0.20, 0.56, 0.17), vec3(0.30, 0.58, 0.17),
  vec3(-0.10, 0.74, 0.16), vec3(0.20, 0.76, 0.16),
  vec3(0.05, 0.82, 0.14),
  vec3(-0.14, 0.44, 0.13), vec3(0.24, 0.45, 0.13),
  vec3(-0.30, 0.64, 0.08), vec3(0.40, 0.64, 0.08),
  vec3(-0.02, 0.90, 0.06), vec3(0.12, 0.90, 0.06)
);

// How far p is from the crown: the masses taken together, with a ragged edge of leaves on them.
float crown(vec2 p) {
  float d = 1e5;
  for (int i = 0; i < 12; i++) d = min(d, length(p - BLOB[i].xy) - BLOB[i].z);
  return d + (fbm(p * 8.0 + 3.0) - 0.5) * 0.06 + (vnoise(p * 24.0) - 0.5) * 0.02;
}

// A floating shard: a level top on a lumpy foot. p is taken from the shard's middle, w its half width.
float shard(vec2 p, float w) {
  float top = sdBox(p - vec2(0.0, 0.012), vec2(w, 0.014));
  float foot = min(sdCircle(p - vec2(-w * 0.45, -0.012), w * 0.50), sdCircle(p - vec2(w * 0.40, -0.020), w * 0.42));
  return min(top, min(foot, sdCircle(p - vec2(w * 0.02, -0.045), w * 0.34)));
}

// The white city of the right column is drawn in the body; nothing of it needs a helper.
`,
    body: `
// ── the lie of the land ──
// How much of a column stands beside the arena. The tree, the city and the shards live in the
// columns once each is a quarter of the field's height wide, and not before.
float colW = max(ext.x - 0.75, 0.0);
float colMid = (ext.x + 0.75) * 0.5;
float room = smoothstep(0.17, 0.28, colW);
// One pixel of the window, in these units: everything flat and hard is antialiased by it.
float pixel = max(fwidth(vUv.x) * uCss.x / uArena.w, 1e-5);
// Where the HUD's panel over the right column ends, as a height in the scene: it is a fixed number
// of pixels tall from the top of the window. Nothing that has to be seen is placed above it.
float panelRight = 1.0 - 650.0 * ext.y / uCss.y;
float ridgeY = wobble(mid, -0.74, 0.035, 2.2);

// ── the loop: four acts over 84 seconds ──
// I. Dusk, two worlds hanging apart over the ridge. II. They close on each other while the beams
// hold the sky up. III. They touch: a star where they meet, and the seam of them tears open.
// IV. The one world made of the two, cracked and glowing, with the shards of it adrift. Every
// element below is drawn from weights that slide between the acts, so one turns into the next
// without a cut.
float t = fract(uTime / 84.0);
float w1 = (1.0 - smoothstep(0.24, 0.34, t)) + smoothstep(0.86, 0.96, t);
float w2 = smoothstep(0.24, 0.34, t) * (1.0 - smoothstep(0.500, 0.515, t));
float w3 = smoothstep(0.500, 0.515, t) * (1.0 - smoothstep(0.58, 0.66, t));
float w4 = smoothstep(0.58, 0.66, t) * (1.0 - smoothstep(0.86, 0.96, t));
float wsum = max(w1 + w2 + w3 + w4, 1e-4);
w1 /= wsum;
w2 /= wsum;
w3 /= wsum;
w4 /= wsum;
// How far the closing has gone over the second act: 1 is the moment they touch.
float close = smoothstep(0.34, 0.500, t);
// The moment they touch, and what it throws: a star at the point of contact, a veil of light, a
// ring running out of it, the seam torn open after, and the shards lifted off the ground.
float star = smoothstep(0.492, 0.5005, t) * (1.0 - smoothstep(0.502, 0.514, t));
// the rays of it go first, the knot hangs on a little longer
float ray = 1.0 - smoothstep(0.502, 0.512, t);
float vk = (t - 0.5025) / 0.004;
float veil = exp(-vk * vk);
float ringT = clamp((t - 0.500) / 0.075, 0.0, 1.0);
float ringOn = smoothstep(0.500, 0.502, t) * (1.0 - smoothstep(0.570, 0.578, t));
float tear = smoothstep(0.503, 0.515, t) * (1.0 - smoothstep(0.62, 0.74, t));
float crackOn = smoothstep(0.503, 0.530, t) * (1.0 - smoothstep(0.80, 0.90, t));
float lift4 = smoothstep(0.500, 0.560, t) * (1.0 - smoothstep(0.62, 0.86, t));

// ── the twinWorlds ──
// Each a globe hanging under the field, one to the left and one to the right: far out at dusk,
// sliding in over the second act until they touch under the middle, then sunk into each other.
// On a narrow window there are no columns to stand them in, so they come in smaller and lower.
float reach = w1 * mix(1.00, 1.75, wide)
  + w2 * mix(mix(0.80, 1.30, wide), mix(0.52, 0.91, wide), close)
  + w3 * mix(0.34, 0.70, wide)
  + w4 * mix(0.36, 0.72, wide);
float down = w1 * mix(0.62, 1.92, wide)
  + w2 * mix(mix(0.62, 1.75, wide), mix(0.62, 1.79, wide), close)
  + w3 * mix(0.72, 1.90, wide)
  + w4 * mix(0.76, 1.96, wide);
float rad = w1 * mix(0.52, 1.50, wide)
  + w2 * mix(0.52, 1.50, wide)
  + w3 * mix(0.56, 1.70, wide)
  + w4 * mix(0.55, 1.66, wide);
vec2 wcL = vec2(-reach, -down);
vec2 wcR = vec2(reach, -down);
float wdL = length(far - wcL) - rad;
float wdR = length(far - wcR) - rad;
float wd = min(wdL, wdR);
vec2 wc = wdL < wdR ? wcL : wcR;
// The notch between them once they have sunk into each other, and the height at which they touched.
float notchY = -down + sqrt(max(rad * rad - reach * reach, 0.0));
float touchY = mix(-0.62, -0.60, wide);
// The height of the nearer limb overhead: the sky is graded from it.
float limbY = -down + sqrt(max(rad * rad - (far.x - wc.x) * (far.x - wc.x), 0.0));
float above = far.y - limbY;

// ── the sky: amber on the ridge at dusk, cold violet while they close, lit from below as they tear ──
vec3 skyTop = w1 * vec3(0.012, 0.009, 0.040) + w2 * vec3(0.008, 0.008, 0.034) + w3 * vec3(0.034, 0.016, 0.044) + w4 * vec3(0.030, 0.012, 0.058);
vec3 skyMid = w1 * vec3(0.075, 0.036, 0.110) + w2 * vec3(0.050, 0.040, 0.120) + w3 * vec3(0.190, 0.070, 0.130) + w4 * vec3(0.120, 0.048, 0.140);
vec3 skyLow = w1 * vec3(0.40, 0.15, 0.06) + w2 * vec3(0.10, 0.16, 0.30) + w3 * vec3(1.05, 0.40, 0.12) + w4 * vec3(0.30, 0.10, 0.22);
col = mix(skyLow, skyMid, smoothstep(-0.05, 0.26, above));
col = mix(col, skyTop, smoothstep(0.30, 0.95, above));
// a slow wash of high cloud
col += skyMid * 0.35 * (fbm(far * 1.3 + vec2(uTime * 0.006, 0.0)) - 0.5);
// stars, more the higher, drowned while the worlds strike
col += stars(far, pixel) * smoothstep(0.30, 0.75, above) * (1.0 - 0.75 * w3) * lift;
// the last of the sun behind the ridge at dusk
col += AMBER * 0.30 * w1 * exp(-max(mid.y - ridgeY, 0.0) / 0.12);

// ── the worlds themselves ──
// Each is a lit globe: sea and land under drifting cloud, the sun high over its shoulder, air glowing
// along its limb and lights on its night side. Only the nearer of the two is drawn at any point, so
// that where they have sunk into each other the one gives over to the other along the middle.
// The last seconds of the approach: the limbs about to meet run hot, and arcs leap the gap.
float heat = smoothstep(0.455, 0.500, t) * (1.0 - smoothstep(0.500, 0.515, t));
// After the touch a wave of light runs out from it over both of them, and the crust cracks behind it.
float waveR = 0.10 + 2.2 * smoothstep(0.500, 0.600, t);
float waveOn = step(0.500, t) * (1.0 - smoothstep(0.62, 0.70, t));
for (int k = 0; k < 2; k++) {
  vec2 c = k == 0 ? wcL : wcR;
  float wdk = length(far - c) - rad;
  if (wdk < 0.02 && wdk <= wd + 0.001) {
    float fs = k == 0 ? 1.0 : -1.0;
    // the unit disc of this one, its middle toward us, turning slowly
    vec2 q = (far - c) / rad;
    float depth = -wdk;
    vec3 n = vec3(q, sqrt(max(1.0 - dot(q, q), 0.0)));
    vec2 p = q + vec2(uTime * 0.0035, 0.0) + fs * 2.7;
    // On a narrow window the worlds have no columns to sit in, so they play inside the field, where
    // the plate lays its shadow over everything: the rims carry their shape there, and what glows in
    // their crust is kept down.
    float field = 1.0 - smoothstep(0.74, 0.84, abs(a.x));
    float boost = mix(0.85, 1.0, wide);
    float crackK = mix(1.0 - 0.6 * field, 1.0, wide);

    // ── the ground: continents with sharp coasts and a shelf of shallow water along them ──
    vec2 warp = vec2(fbm(p * 2.6 + 1.3), fbm(p * 2.6 + 7.9)) - 0.5;
    float h = fbm(p * 5.2 + warp * 1.1) + 0.10 * (vnoise(p * 23.0 + 4.0) - 0.5);
    float land = smoothstep(0.49, 0.515, h);
    float shelf = smoothstep(0.455, 0.49, h) * (1.0 - land);
    vec3 sea = mix(vec3(0.010, 0.060, 0.255), vec3(0.035, 0.225, 0.440), shelf * 0.8 + 0.25 * smoothstep(0.3, 0.6, fbm(p * 7.0 + 3.3)));
    vec3 ground = mix(vec3(0.050, 0.125, 0.045), vec3(0.210, 0.155, 0.085), smoothstep(0.35, 0.65, fbm(p * 3.1 + 12.3)));
    ground = mix(ground, vec3(0.34, 0.31, 0.26), smoothstep(0.56, 0.64, h) * 0.6);
    vec3 albedo = mix(sea, ground, land);

    // ── cloud in two layers, thick and torn with a high streak of cirrus over it, and its shadow on
    // the ground under it ──
    vec2 cw = vec2(fbm(p * 3.4 + 5.1), fbm(p * 3.4 + 9.7)) - 0.5;
    vec2 drift = vec2(uTime * 0.006, 0.0);
    float thick = fbm(p * 9.5 + cw * 1.6 + drift);
    float cirr = fbm(vec2(p.x * 5.0, p.y * 20.0) + cw * 2.0 + 3.0);
    float cloud = clamp(smoothstep(0.55, 0.67, thick) * 0.92 + smoothstep(0.62, 0.78, cirr) * 0.30, 0.0, 1.0);
    float shade = smoothstep(0.55, 0.67, fbm((p + vec2(0.016, -0.014)) * 9.5 + cw * 1.6 + drift));
    albedo *= 1.0 - 0.30 * shade * (1.0 - cloud * 0.6);

    // ── the light: the sun high and a little to one side, a ring of dusk along the line of day and
    // night, a glint on the water, air lying thick toward the limb and skimming light from behind ──
    vec3 L = normalize(vec3(0.22, 0.62, 0.76));
    float ndl = dot(n, L);
    float day = smoothstep(-0.08, 0.30, ndl);
    float glint = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 34.0) * (1.0 - land) * (1.0 - cloud) * day;
    vec3 face = albedo * (0.035 + 1.05 * day);
    float duskK = ndl / 0.11;
    face += vec3(0.55, 0.22, 0.06) * exp(-duskK * duskK) * 0.16;
    face += vec3(0.30, 0.40, 0.52) * glint * 0.7;
    face = mix(face, vec3(0.84, 0.89, 0.96) * (0.05 + 0.72 * day), cloud);
    float limbAir = pow(1.0 - n.z, 2.2);
    face = mix(face, vec3(0.22, 0.46, 1.00) * (0.10 + 0.55 * day), limbAir * (0.35 + 0.5 * day));
    face += vec3(0.55, 0.85, 1.40) * pow(1.0 - n.z, 9.0) * 0.55;

    // ── the night side: clusters of lights on the land, and only out in the columns, where nothing
    // in play could be taken for one ──
    float night = 1.0 - smoothstep(-0.02, 0.16, ndl);
    if (night > 0.01 && uDetail > 0.5) {
      vec2 g = q * 150.0 + fs * 37.0;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float lot = hash21(id + 13.0);
      vec2 o = (vec2(hash21(id + 4.1), hash21(id + 8.3)) - 0.5) * 0.7;
      float town = smoothstep(0.55, 0.80, fbm(p * 13.0 + 21.0));
      float lit = step(0.70, lot) * land * (1.0 - cloud * 0.8) * town * night;
      face += vec3(1.6, 0.95, 0.42) * (1.0 - smoothstep(0.10, 0.28, length(f - o))) * lit * 0.9 * smoothstep(0.03, 0.10, depth) * smoothstep(0.75, 0.84, abs(far.x)) * step(0.5, wide) * (1.0 - 0.6 * w4);
    }

    // ── the last of the approach: the limb nearest the other glows with the heat of it, and the
    // stretch where the two already lie one over the other below the line of sight stays dark, so
    // that they read as two and not as one, until the seam of melt takes its place ──
    float nearTouch = exp(-length(far - vec2(0.0, touchY)) / 0.34);
    face += vec3(1.8, 0.70, 0.18) * heat * nearTouch * 0.28 * (1.0 - smoothstep(0.02, 0.18, depth)) * crackK;
    face *= 1.0 - 0.75 * heat * exp(-abs(far.x) / 0.07) * (1.0 - smoothstep(touchY - 0.04, touchY + 0.03, far.y));

    // ── the crust, once they have struck ──
    if (crackOn > 0.003) {
      vec2 from = far - vec2(0.0, touchY);
      float run = length(from);
      // cracked only where the wave has passed, and lit by it as it passes
      float behind = 1.0 - smoothstep(waveR - 0.06, waveR + 0.02, run);
      float open = behind * crackOn;
      float wr = (run - waveR) / 0.020;
      float wave = exp(-wr * wr) * waveOn;
      face += vec3(2.2, 1.3, 0.6) * wave * 0.30 * crackK;
      // the network, its lines bent out of true
      vec2 cp = far * 3.4 + (vec2(fbm(far * 4.0 + 1.0), fbm(far * 4.0 + 7.0)) - 0.5) * 0.55;
      vec2 ci = floor(cp);
      vec2 cf = fract(cp);
      float best = 9.0;
      float next = 9.0;
      vec2 bid = vec2(0.0);
      for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
          vec2 o = vec2(float(i), float(j));
          vec2 r = o + vec2(hash21(ci + o + 2.0), hash21(ci + o + 7.0)) - cf;
          float dd = dot(r, r);
          if (dd < best) {
            next = best;
            best = dd;
            bid = ci + o;
          } else if (dd < next) {
            next = dd;
          }
        }
      }
      float eu = (sqrt(next) - sqrt(best)) / 3.4;
      float lot = hash21(bid + 31.0);
      vec3 tint = lot < 0.28 ? LEAF : (lot < 0.52 ? vec3(0.30, 0.55, 0.78) : (lot < 0.76 ? EMBER : PLUM));
      // each plate of crust sits low toward its edges
      float trough = smoothstep(0.0, 0.055, eu);
      face *= mix(1.0, 0.42 + 0.50 * trough, open * (0.65 + 0.35 * w4));
      // and takes a sky of its own as they merge, the ground still showing faintly through it
      face = mix(face, tint * (0.05 + 0.11 * fbm(far * 6.0 + bid)) * (0.5 + 1.1 * h) * (0.6 + 0.9 * trough), 0.7 * w4 * open * crackK);
      // a bright lip along each seam, and the glow in the seam itself: white-hot near the touch,
      // cooling to a magenta that runs over the whole of it
      float lip = (eu - 0.009) / 0.004;
      face += face * 0.5 * exp(-lip * lip) * open;
      float wid = 0.0035 + 0.006 * vnoise(far * 26.0 + 3.0) + 0.004 * (1.0 - w4);
      float core = 1.0 - smoothstep(0.0, wid, eu);
      float halo = 1.0 - smoothstep(0.0, wid * 2.6, eu);
      float throb = 0.80 + 0.20 * sin(uTime * 1.6 + lot * 20.0);
      vec3 hot = mix(vec3(2.4, 1.10, 0.28) * (0.5 + 1.0 * exp(-run * 1.6)), vec3(1.7, 0.40, 1.25), w4) * throb;
      vec3 cool = mix(vec3(1.20, 0.25, 0.05), PLUM, w4);
      face += (hot * 1.2 * core + cool * 0.5 * halo) * open * crackK;
      face += BONE * 0.7 * (1.0 - smoothstep(0.0, wid * 0.35, eu)) * open * crackK;
      // fine branches, only near the great ones
      float fine = 1.0 - abs(2.0 * vnoise(far * 34.0 + 7.0) - 1.0);
      float branch = smoothstep(0.93, 1.0, fine) * (1.0 - smoothstep(0.015, 0.075, eu));
      face += cool * 0.7 * branch * open * crackK * (0.6 + 0.4 * vnoise(far * 60.0));
    }
    face *= boost;
    col = mix(col, face, fill(wdk));
  }
}
// Air over their limbs, in two falls, and the bright line of the limb itself: brighter the nearer
// they come. Where they have sunk into each other the two outlines run together into one neck.
float neck = max(0.12 * (w3 + w4), 1e-4);
float blend = clamp(0.5 + 0.5 * (wdR - wdL) / neck, 0.0, 1.0);
float outline = mix(wdR, wdL, blend) - neck * blend * (1.0 - blend);
float airK = (0.35 + 0.45 * w2 * close + 0.25 * w3 + 0.10 * w4) * mix(1.0 + 1.8 * (1.0 - smoothstep(0.74, 0.84, abs(a.x))), 1.0, wide);
vec3 airTint = mix(vec3(0.25, 0.55, 1.10), vec3(1.00, 0.60, 0.40), w3 * 0.5);
col += airTint * airK * (exp(-max(outline, 0.0) / 0.060) * 0.7 + exp(-max(outline, 0.0) / 0.016) * 0.5) * smoothstep(-0.004, 0.004, outline);
vec3 rimTint = mix(mix(vec3(0.55, 0.90, 1.40), vec3(1.60, 1.20, 0.80), w3), vec3(1.20, 0.50, 1.10), w4);
float shiver = 1.0 + 0.25 * w2 * close * sin(uTime * 7.0 + far.y * 30.0);
col += rimTint * (0.45 + 0.40 * w2 * close + 0.60 * w3 + 0.10 * w4) * shiver * exp(-abs(outline) / (0.0035 + pixel)) * lift * mix(1.0 + 1.8 * (1.0 - smoothstep(0.74, 0.84, abs(a.x))), 1.0, wide);

// ── the last of the approach: the limbs about to meet run hot, and arcs leap the gap between them ──
if (heat > 0.003) {
  float toward = exp(-length(far - vec2(0.0, touchY)) / 0.42);
  float flick = 0.65 + 0.35 * vnoise(vec2(far.y * 30.0 - uTime * 9.0, 3.0));
  col += vec3(2.4, 1.10, 0.35) * heat * toward * flick * (exp(-abs(outline) / 0.010) * 0.7 + exp(-max(outline, 0.0) / 0.070) * 0.25) * lift;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float on = step(0.45, hash11(fi * 7.0 + floor(uTime * 14.0)));
    float y = touchY - 0.03 - 0.075 * fi;
    float gx = reach - sqrt(max(rad * rad - (y + down) * (y + down), 0.0));
    vec2 a0 = vec2(-gx, y);
    vec2 b0 = vec2(gx, y + 0.01);
    vec2 mid = (a0 + b0) * 0.5 + vec2(0.0, (vnoise(vec2(fi * 3.0, uTime * 14.0)) - 0.5) * 0.09);
    float ad = min(sdSegment(far, a0, mid), sdSegment(far, mid, b0));
    col += (ICE * 1.2 + BONE * 0.8) * on * heat * (exp(-ad / (0.002 + pixel)) + 0.2 * exp(-ad / 0.014)) * step(0.0, gx) * lift;
  }
}

// ── the star where they touch: a small knot of white in a cold halo, and for the first beat a long
// level ray with a short upright one and fine rings of lens light about it ──
if (star > 0.001) {
  vec2 d = far - vec2(0.0, touchY);
  float r = length(d);
  vec3 flash = BONE * (exp(-r / 0.009) * 3.0 + exp(-r / 0.045) * 0.55) + ICE * 0.30 * exp(-r / 0.16);
  vec3 rays = BONE * (exp(-(abs(d.y) / 0.0028 + abs(d.x) / 0.80)) * 1.8 + exp(-(abs(d.y) / 0.016 + abs(d.x) / 0.34)) * 0.30);
  rays += BONE * exp(-(abs(d.x) / 0.0028 + abs(d.y) / 0.15)) * 0.9;
  rays += ICE * 0.22 * exp(-abs(r - 0.20) / 0.007) + ICE * 0.08 * exp(-abs(r - 0.34) / 0.010);
  col += (flash + rays * ray) * star * lift;
}

// ── what the touch throws: a thin ring running out from it with a wake of light behind it, a second
// within it, and spray of melt thrown out along the line of it, each drop a head with a tail ──
if (ringOn > 0.001) {
  vec2 from = far - vec2(0.0, touchY);
  float run = length(from);
  float ringR = 0.05 + 3.2 * pow(ringT, 0.55);
  float broken = 0.70 + 0.30 * vnoise(vec2(atan(from.y, from.x) * 9.0, 2.0));
  float overBricks = smoothstep(0.74, 0.84, abs(a.x));
  float show = 1.0 - (1.0 - overBricks) * smoothstep(-0.30, -0.05, a.y);
  float fall = pow(1.0 - ringT, 1.4);
  col += BONE * exp(-abs(run - ringR) / (0.0035 + pixel)) * broken * 1.0 * fall * ringOn * show * lift;
  col += ICE * 0.16 * exp(-max(ringR - run, 0.0) / 0.16) * step(run, ringR) * fall * ringOn * show * lift;
  col += ICE * 0.30 * exp(-abs(run - ringR * 0.86) / (0.004 + pixel)) * broken * fall * ringOn * show * lift;
}
if (t > 0.500 && t < 0.548) {
  float tau = (t - 0.500) * 84.0;
  float fade = exp(-tau / 1.1);
  float over = 1.0 - (1.0 - smoothstep(0.74, 0.84, abs(a.x))) * smoothstep(-0.10, 0.20, a.y);
  vec2 origin = vec2(0.0, touchY);
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float side = mod(fi, 2.0) < 0.5 ? -1.0 : 1.0;
    float up = (hash11(fi + 5.0) - 0.5) * 0.7;
    float run = (0.45 + 0.95 * hash11(fi + 9.0)) * tau / (1.0 + tau * 0.9);
    vec2 at = origin + vec2(side * run, up * run - 0.30 * run * run);
    vec2 tail = at - vec2(side, up) * (0.05 + 0.16 * tau / (1.0 + tau));
    vec2 pa = far - tail;
    vec2 ba = at - tail;
    float along = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float d = length(pa - ba * along);
    float headK = exp(-tau / 1.0) * (0.6 + 0.4 * hash11(fi + 2.0));
    vec3 drop = mix(vec3(1.5, 0.40, 0.08), vec3(2.8, 1.7, 0.7), headK);
    float comet = along * along * along;
    col += drop * 1.1 * comet * (exp(-max(d, 0.0) / (0.0015 + pixel * 0.6)) + 0.18 * exp(-max(d, 0.0) / 0.010)) * fade * over * lift;
    // the head of it, a spark with a little glow of its own
    float hd = length(far - at);
    col += (BONE * 1.6 * exp(-hd / (0.003 + pixel)) + vec3(2.0, 0.8, 0.2) * 0.5 * exp(-hd / 0.022)) * headK * fade * over * lift;
  }
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float ang = hash11(fi + 31.0) * 6.283185;
    float run = (0.8 + 1.6 * hash11(fi + 17.0)) * tau / (1.0 + tau * 2.5);
    vec2 vel = vec2(cos(ang), sin(ang));
    vec2 at = origin + vel * run + vec2(0.0, -0.25 * tau * tau);
    float sd = sdSegment(far, at - vel * 0.03 * tau, at);
    col += mix(EMBER, BONE, 0.5) * 1.2 * exp(-max(sd, 0.0) / (0.0015 + pixel * 0.6)) * fade * over * lift;
  }
}

// ── the seam where they sank into each other: torn open and molten, the crust about it in plates ──
if (tear > 0.003) {
  float wob = (vnoise(vec2(far.y * 7.0, 3.0)) - 0.5) * 0.060 + (vnoise(vec2(far.y * 19.0, 8.0)) - 0.5) * 0.024 + (vnoise(vec2(far.y * 47.0, 2.0)) - 0.5) * 0.008;
  float seamD = abs(far.x - wob);
  float along = (1.0 - smoothstep(notchY - 0.13, notchY - 0.005, far.y)) * smoothstep(-1.30, -1.00, far.y);
  float width = 0.010 + 0.020 * vnoise(vec2(far.y * 5.0, 11.0));
  float churn = 0.70 + 0.30 * vnoise(vec2(far.x * 90.0, far.y * 26.0 - uTime * 2.4));
  float inField = 1.0 - mix(0.55, 0.40, wide) * (1.0 - smoothstep(0.74, 0.84, abs(a.x)));
  float cool = mix(1.0, 0.45, w4);
  // the melt: white at the heart of it, orange, then red at the lips; cooling to a magenta with the rest
  vec3 meltK = mix(vec3(1.0, 1.0, 1.0), vec3(0.92, 0.62, 2.4), w4);
  vec3 melt = (vec3(2.6, 1.7, 0.75) * exp(-seamD / (width * 0.30)) + vec3(2.2, 0.80, 0.16) * exp(-seamD / width) + vec3(0.9, 0.12, 0.02) * exp(-seamD / (width * 3.0))) * meltK;
  col += melt * along * tear * churn * cool * lift * inField;
  // a pool of it where the two are welded together at the notch
  vec2 pd = (far - vec2(wob * 0.3, notchY + 0.015)) / vec2(0.13, 0.055);
  float pool = exp(-dot(pd, pd));
  col += (vec3(2.2, 1.3, 0.45) * churn + vec3(1.2, 0.25, 0.05)) * meltK * pool * tear * cool * lift * inField;
  // and a soft column of its glow standing over the notch
  float plume = exp(-abs(far.x - wob * 0.5) / (0.022 + 0.03 * vnoise(vec2(far.y * 9.0 - uTime * 0.6, 5.0)))) * exp(-max(notchY - far.y, 0.0) / 0.10) * (1.0 - smoothstep(notchY, notchY + 0.06, far.y));
  col += vec3(2.0, 0.9, 0.30) * meltK * plume * 0.35 * tear * churn * cool * lift * inField;
  // the crust about it split into plates, the glow showing between them
  float zone = exp(-seamD / 0.16) * along;
  float plate = smoothstep(0.55, 0.62, fbm(vec2(far.x * 15.0, far.y * 7.0) + 4.0));
  col *= 1.0 - 0.55 * zone * plate * tear;
  float gap = 1.0 - abs(2.0 * vnoise(vec2(far.x * 22.0, far.y * 9.0) + 17.0) - 1.0);
  col += vec3(1.5, 0.55, 0.12) * meltK * smoothstep(0.93, 1.0, gap) * zone * tear * churn * cool * lift * inField;
  // smoke rolling up out of it
  float smoke = smoothstep(0.35, 0.75, fbm(vec2(far.x * 5.0, far.y * 4.0 + uTime * 0.10))) * exp(-abs(far.x) / 0.22) * smoothstep(notchY - 0.05, notchY + 0.25, far.y);
  col *= 1.0 - 0.55 * smoke * tear;
}

// ── shards of the crust thrown up out of the seam, dark slivers with a rim that still glows, hanging
// in the air after ──
if (t > 0.506 && t < 0.90) {
  float tau = (t - 0.506) * 84.0;
  float fly = smoothstep(0.506, 0.560, t);
  float fade = 1.0 - smoothstep(0.80, 0.90, t);
  float over = 1.0 - (1.0 - smoothstep(0.74, 0.84, abs(a.x))) * smoothstep(-0.10, 0.20, a.y);
  for (int i = 0; i < 9; i++) {
    if (uDetail < 0.5 && i >= 5) break;
    float fi = float(i);
    float side = mod(fi, 2.0) < 0.5 ? -1.0 : 1.0;
    float ang = (0.22 + 0.60 * hash11(fi + 21.0)) * side;
    // and not all at once: each leaves the seam a beat after the last
    float gone = smoothstep(0.506 + 0.014 * hash11(fi + 3.0), 0.566 + 0.014 * hash11(fi + 3.0), t);
    float dist = (0.20 + 0.50 * hash11(fi + 5.0)) * (0.30 + 0.70 * gone);
    vec2 at = vec2(0.0, notchY) + vec2(sin(ang), cos(ang)) * dist;
    at.y += 0.025 * sin(uTime * 0.9 + fi * 1.7);
    // the streak of its throwing, behind it while it is new
    vec2 back = vec2(0.0, notchY) + (at - vec2(0.0, notchY)) * 0.62;
    float streak = sdSegment(far, back, at);
    col += vec3(1.6, 0.7, 0.2) * 0.5 * exp(-max(streak, 0.0) / (0.0025 + pixel)) * exp(-tau / 0.35) * fade * over * lift;
    // each turns over slowly in the air, and no two are cut the same: a sliver of four uneven sides
    float spin = uTime * (0.25 + 0.35 * hash11(fi + 4.0)) * side + fi;
    vec2 s = far - at;
    s = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * s;
    // cut thin, like a flake of crust and not a block
    s.y *= 1.6;
    float sz = 0.016 + 0.028 * hash11(fi + 8.0);
    vec2 v0 = vec2(-sz * (0.8 + 0.5 * hash11(fi + 1.0)), -sz * 0.40);
    vec2 v1 = vec2(sz * (0.7 + 0.6 * hash11(fi + 6.0)), -sz * (0.3 + 0.4 * hash11(fi + 11.0)));
    vec2 v2 = vec2(sz * (0.1 + 0.5 * hash11(fi + 13.0)), sz * (0.6 + 0.5 * hash11(fi + 14.0)));
    vec2 v3 = vec2(-sz * (0.4 + 0.5 * hash11(fi + 15.0)), sz * 0.45);
    float d = min(sdTriangle(s, v0, v1, v2), sdTriangle(s, v0, v2, v3));
    float solid = fill(d) * fade * over;
    // dark crust, one face of it the lighter for the glow beneath
    float lit = 0.7 + 0.6 * smoothstep(-sz, sz, s.y + s.x * 0.5) * (0.5 + 0.5 * hash11(fi + 2.0));
    col = mix(col, vec3(0.030, 0.025, 0.024) * lit, solid);
    float ember = (0.25 + 0.45 * exp(-tau / 4.0)) * (1.0 - 0.8 * w4);
    col += EMBER * 0.6 * ember * exp(-abs(d + 0.002) / (0.0025 + pixel)) * fade * over * lift;
    // a seam of light across the face of it
    vec2 lineDir = vec2(hash11(fi + 23.0) - 0.5, hash11(fi + 24.0) - 0.5);
    float cd = abs(dot(s, normalize(lineDir + vec2(1e-3, 0.0))));
    col += vec3(2.0, 0.8, 0.2) * 0.6 * ember * exp(-cd / (0.0012 + pixel * 0.7)) * solid * fade * over * lift;
  }
}

// ── shards adrift in the sky, each with a skin of another sky on its level top ──
for (int i = 0; i < 3; i++) {
  if (uDetail < 0.5 && i == 2) break;
  float fi = float(i);
  // where each sits when there are columns, and where when there are none
  vec2 wide0 = fi < 0.5 ? vec2(-1.66, -0.40) : (fi < 1.5 ? vec2(1.10, 0.04) : vec2(1.68, -0.22));
  vec2 tall0 = vec2(-0.40 + 0.70 * fi, -1.24 - 0.06 * fi);
  vec2 at = mix(tall0, wide0, room);
  at.y += 0.012 * sin(uTime * 0.5 + fi * 2.0) + 0.45 * lift4;
  at.x += 0.003 * w2 * sin(uTime * 37.0 + fi * 1.3);
  vec2 s = far - at;
  float d = shard(s, 0.090 - 0.012 * fi);
  vec3 tint = fi < 0.5 ? LEAF : (fi < 1.5 ? vec3(0.45, 0.75, 0.95) : EMBER);
  vec3 rock = vec3(0.035, 0.030, 0.028);
  vec3 skin = mix(rock, rock * 1.5 + tint * 0.05, smoothstep(0.0, 0.6, fbm(s * 40.0 + fi)));
  skin = mix(skin, tint * 0.45, smoothstep(0.006, 0.022, s.y));
  col = mix(col, skin, fill(d));
  // a cold light held under it
  col += ICE * 0.10 * exp(-max(d, 0.0) / 0.06) * (1.0 - smoothstep(-0.02, 0.03, s.y)) * lift;
}

// ── the ridge in front: near black, with the last of the light caught on its crest ──
{
  float d = mid.y - ridgeY;
  col = mix(col, vec3(0.010, 0.009, 0.012), fill(d));
  col += AMBER * 0.30 * exp(-abs(d) / 0.003) * (1.0 - fill(d)) * (1.0 - 0.6 * w4);
}

// ── two towers flanking the view, each throwing a column of light up at the sky ──
for (int i = 0; i < 2; i++) {
  float side = i == 0 ? -1.0 : 1.0;
  float tx = side * mix(0.52, 1.80, room);
  float top = mix(-1.03, -0.24, room);
  float foot = mix(-1.75, -0.72, room);
  float up = near.y - top;
  float beamK = (0.22 + 1.0 * w2 + 0.45 * w3) * (1.0 - w4);
  float reach = exp(-abs(near.x - tx) / (0.014 + 0.050 * clamp(up / 1.2, 0.0, 1.0))) * smoothstep(0.0, 0.03, up);
  reach *= exp(-max(up, 0.0) / (room > 0.5 ? 0.55 : 0.22));
  float pulse = 0.65 + 0.35 * smoothstep(0.70, 1.0, fract(up * 2.2 - uTime * 0.35)) * w2;
  col += ICE * reach * beamK * 0.55 * pulse * lift;
  // the tower: a tapering shaft of gunmetal with a lamp for a head
  float shaft = sdTapered(near, vec2(tx, foot), vec2(tx, top), 0.030, 0.015);
  float head = sdBox(near - vec2(tx, top + 0.012), vec2(0.022, 0.014));
  vec3 steel = vec3(0.055, 0.060, 0.068) * (0.7 + 0.6 * smoothstep(-0.03, 0.03, near.x - tx));
  col = mix(col, steel, fill(min(shaft, head)));
  col += ICE * (0.8 + 3.0 * beamK) * exp(-length(near - vec2(tx, top + 0.012)) / 0.030) * lift;
}

// ── left column: the great tree, lit from within ──
if (room > 0.001) {
  float k = clamp(colW * 0.92, 0.42, 1.0);
  vec2 e = (mid - vec2(-colMid + 0.06, -0.72)) / k;
  // nothing of it beyond this box
  if (e.x > -0.70 && e.x < 0.70 && e.y > -0.25 && e.y < 1.25) {
    float beat = fract(uTime * 0.42);
    // the crown: masses of leaves lit from within, brightest over the fork, flecked with pink
    float cd = crown(e);
    float mass = fbm(e * 7.0 + vec2(0.0, uTime * 0.012));
    vec2 q = (e - vec2(-0.02, 0.30)) / vec2(0.34, 0.36);
    float well = exp(-dot(q, q) * 1.3);
    vec3 emer = vec3(0.120, 0.780, 0.400);
    vec3 leaf = mix(vec3(0.020, 0.075, 0.090), vec3(0.060, 0.300, 0.290), smoothstep(0.30, 0.70, mass));
    leaf = mix(leaf, emer, smoothstep(0.48, 0.80, mass) * (0.30 + 0.70 * well));
    leaf = mix(leaf, vec3(0.140, 0.480, 0.680), 0.40 * smoothstep(0.60, 0.85, fbm(e * 11.0 + 8.0)) * smoothstep(0.62, 0.92, e.y));
    leaf *= 1.0 - 0.45 * smoothstep(-0.07, 0.0, cd);
    // calm at dusk, bright while the beams hold, drained once the heart is gone
    float treeK = 0.80 + 0.30 * w2 + 0.25 * w3 - 0.28 * w4;
    leaf = mix(leaf, vec3(0.045, 0.105, 0.110), 0.45 * w4);
    leaf *= treeK;
    // flecks of pink deep in the leaves
    vec2 g = e / 0.024;
    vec2 id = floor(g);
    vec2 f = (fract(g) - 0.5) * 0.024;
    float lot = hash21(id + 17.0);
    vec2 o = (vec2(hash21(id + 1.7), hash21(id + 4.3)) - 0.5) * 0.018;
    float tw = 0.55 + 0.45 * sin(uTime * 0.8 + lot * 30.0);
    // violet in the thin of the leaves at the crown's lower edges, pink in clusters, not only dots
    leaf = mix(leaf, vec3(0.070, 0.040, 0.150), 0.50 * (1.0 - smoothstep(0.30, 0.55, mass)) * (1.0 - well));
    leaf += vec3(1.30, 0.42, 0.80) * (exp(-length(f - o) / 0.0024) + 0.10 * exp(-length(f - o) / 0.016)) * step(0.78, lot) * smoothstep(0.42, 0.70, mass) * tw * (1.0 - 0.6 * w4);
    float inside = fill(cd);
    col = mix(col, leaf, inside * room);
    col += emer * 0.16 * treeK * exp(-max(cd, 0.0) / 0.09) * room * lift;

    // the wood: trunk, buttresses and boughs, green bark lit at its edges
    float wood = 1e5;
    float nh = 0.0;
    vec2 nn = vec2(0.0);
    vec2 nb = vec2(1.0, 0.0);
    float r0 = 0.01;
    float r1 = 0.01;
    vec2 sweep = vec2(-1.0, 0.0);
    float kept = 1.0;
    for (int i = 0; i < LIMBS; i++) {
      vec2 pa = e - LIMB[i].xy;
      vec2 ba = LIMB[i].zw - LIMB[i].xy;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
      vec2 n = pa - ba * h;
      float dn = length(n) - mix(LRAD[i].x, LRAD[i].y, h);
      if (dn < wood) {
        wood = dn;
        nh = h;
        nn = n;
        nb = ba;
        r0 = LRAD[i].x;
        r1 = LRAD[i].y;
        sweep = SWEEP[i];
        // the three boughs that keep their light once the heart is gone
        kept = (i == 1 || i == 3 || i == 9) ? 1.0 : 0.0;
      }
    }
    float len = max(length(nb), 1e-4);
    vec2 across = vec2(-nb.y, nb.x) / len;
    float radius = mix(r0, r1, nh);
    float rr = clamp(length(nn) / max(radius, 1e-4), 0.0, 1.3);
    float grain = vnoise(vec2(dot(nn, across) * 160.0, nh * len * 6.0));
    // bark: dark at the core of the limb, green toward its edges, a thread of emerald light on them
    vec3 bark = mix(vec3(0.008, 0.034, 0.026), vec3(0.030, 0.190, 0.100), smoothstep(0.0, 1.0, rr));
    bark *= 0.62 + 0.76 * grain;
    bark += vec3(0.14, 0.90, 0.40) * 0.55 * smoothstep(0.72, 1.0, rr);
    float inWood = fill(wood);
    col = mix(col, bark, inWood * room);
    col += emer * 0.12 * treeK * exp(-max(wood, 0.0) / 0.05) * room * lift;

    // the vein: gold running up the trunk and out along the boughs, one beat at a time. It is all
    // but dark between beats: a line held low, so that the bloom does not wash the bark with it,
    // and a knot of light where the beat has got to, with a tail behind and a stain around it.
    // A twig holds less of it than a bough.
    float front = (beat - sweep.x) / max(sweep.y - sweep.x, 1e-3);
    float behind = front - nh;
    float pulse = exp(-max(behind, 0.0) / 0.28) * step(0.0, behind);
    float coreW = clamp(radius * 0.30, 0.0016, 0.011);
    float coreD = length(nn - across * (coreW * 0.9 * sin(nh * 11.0 + 1.3)));
    float thin = smoothstep(0.007, 0.026, radius) * step(0.0, sweep.x);
    float flowK = (0.80 + 0.25 * w2 + 0.25 * w3) * (1.0 - 0.85 * w4 * (1.0 - kept)) * (1.0 + 1.5 * veil) * thin;
    float underLeaf = inside * smoothstep(0.34, 0.50, e.y);
    col += (GOLD * (0.22 + 1.30 * pulse) + BONE * 0.45 * pulse * pulse) * exp(-coreD / (coreW * 0.55)) * flowK * inWood * (1.0 - 0.55 * underLeaf) * room * lift;
    col += GOLD * 0.30 * pulse * exp(-coreD / (coreW * 1.8)) * flowK * inWood * room * lift;
    // leaves in front of the boughs, so they sit in the crown and not on it
    col = mix(col, leaf, inWood * room * (0.10 + 0.72 * underLeaf));

    // the heart: a knot of light set in the trunk under the fork. It is torn out at the strike,
    // and what is left is a dark socket with embers in it until the next dusk.
    float heartOn = 1.0 - smoothstep(0.503, 0.530, t) * (1.0 - smoothstep(0.90, 0.985, t));
    float fk = (t - 0.505) / 0.005;
    float flare = exp(-fk * fk);
    float hd = sdEllipse(e - vec2(-0.03, 0.20), vec2(0.030, 0.040));
    float throb = 0.80 + 0.20 * exp(-beat / 0.12);
    col = mix(col, mix(GOLD, BONE * 1.2, 0.22) * (0.95 * throb + 4.0 * flare) * heartOn + vec3(0.004, 0.006, 0.006) * (1.0 - heartOn), fill(hd) * room);
    col += GOLD * (0.30 * throb * heartOn + 1.5 * flare) * exp(-max(hd, 0.0) / 0.10) * room * lift;
    col += EMBER * 0.55 * (1.0 - heartOn) * (0.7 + 0.3 * sin(uTime * 2.1)) * exp(-abs(hd) / 0.006) * room * lift;
    col += PLUM * 0.10 * (1.0 - heartOn) * exp(-max(hd, 0.0) / 0.08) * room * lift;
  }
}

// ── a small craft getting away, once in a while, with a tail of light ──
{
  float ps = fract(uTime / 31.0 + 0.35);
  if (ps < 0.22) {
    float k = ps / 0.22;
    vec2 head = mix(vec2(-ext.x - 0.3, 0.62), vec2(ext.x + 0.3, 0.44), k);
    vec2 dir = normalize(vec2(2.0 * ext.x + 0.6, -0.18));
    float tail = sdSegment(far, head - dir * 0.22, head);
    float fade = sin(k * 3.14159);
    col += vec3(1.0, 0.8, 0.55) * (exp(-length(far - head) / 0.006) * 1.3 + exp(-tail / 0.0035) * 0.5) * fade * lift;
  }
}

// ── right column: the white city under its one tower ──
// A round city seen from a height: rings of pale blocks about a tall tower on a flared foot, the
// light of it running out along the avenues and breaking over the tower's head. Dim at dusk, lit
// with the dawn.
if (room > 0.001) {
  float k = clamp(colW * 0.92, 0.42, 1.0);
  vec2 s = (mid - vec2(colMid, -0.70)) / k;
  if (s.x > -0.64 && s.x < 0.64 && s.y > -0.02 && s.y < 1.45) {
    float cityK = 0.20 + 0.20 * w2 + 0.45 * w3 + 1.0 * w4;
    float winK = 0.30 + 0.25 * w2 + 0.40 * w3 + 1.0 * w4;
    // the head of the tower stays under the panel
    float top = min(0.70, (panelRight + 0.70) / k - 0.06);
    // low mountains standing behind it, low enough to let the worlds show over them
    float farM = 0.13 + 0.10 * fbm(vec2(s.x * 2.4 + 5.0, 1.3)) + 0.05 * vnoise(vec2(s.x * 7.0 + 5.0, 2.0));
    col = mix(col, vec3(0.030, 0.038, 0.062) * (0.6 + 0.8 * cityK), fill(s.y - farM) * room);
    float nearM = 0.06 + 0.07 * fbm(vec2(s.x * 3.6 + 11.0, 7.0)) + 0.03 * vnoise(vec2(s.x * 11.0 + 11.0, 4.0));
    col = mix(col, vec3(0.014, 0.015, 0.020), fill(s.y - nearM) * room);
    // the disc of the city, lying on the ground
    float de = (length(vec2(s.x / 0.53, (s.y - 0.10) / 0.122)) - 1.0) * 0.12;
    float onDisc = fill(de + 0.004);
    col = mix(col, vec3(0.034, 0.036, 0.044) * (0.7 + 0.6 * cityK), fill(de) * room);
    // light running out from the foot of the tower along the avenues
    float ave = 1e5;
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.785398;
      vec2 dir = vec2(cos(ang), sin(ang));
      ave = min(ave, sdSegment(s, dir * vec2(0.075, 0.017) + vec2(0.0, 0.10), dir * vec2(0.52, 0.118) + vec2(0.0, 0.10)));
    }
    col += mix(ICE * 0.5, BONE, 0.4 + 0.6 * w4) * (0.10 + 0.30 * w3 + 0.55 * w4) * exp(-abs(ave) / (0.0025 + pixel)) * onDisc * room * lift;
    col += BONE * 0.10 * w4 * exp(-abs(ave) / 0.012) * onDisc * room * lift;
    // two low ring walls, drawn soft
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      float rr = 0.37 + 0.14 * fi;
      float rd = abs(length(vec2(s.x / rr, (s.y - 0.10) / (0.086 + 0.032 * fi))) - 1.0) * rr;
      col = mix(col, BONE * (0.10 + 0.30 * cityK), (1.0 - smoothstep(0.005, 0.005 + pixel, abs(rd))) * room);
    }
    // cloud catching the light, and the light breaking over the tower's head with rays of it
    float cl = smoothstep(0.42, 0.72, fbm(vec2(s.x * 2.6, s.y * 3.2) + vec2(uTime * 0.008, 0.0) + fbm(vec2(s.x * 5.0, s.y * 6.0) + 3.0) * 0.6));
    float nearHead = exp(-length(s - vec2(0.0, top + 0.22)) / 0.45);
    col += (AMBER * 0.45 + BONE * 0.20) * cl * nearHead * (0.25 + 0.35 * w3 + 0.75 * w4) * room * lift;
    vec2 h = s - vec2(0.0, top + 0.02);
    float hr = length(h);
    float burst = 0.10 + 0.20 * w2 + 0.40 * w3 + 0.60 * w4;
    col += vec3(1.0, 0.90, 0.72) * burst * (exp(-hr / 0.045) * 0.40 + exp(-hr / 0.30) * 0.30) * room * lift;
    // a few soft rays fanning up from it, hardly there at dusk
    float rayK = 0.03 + 0.12 * w2 + 0.35 * w3 + 0.55 * w4;
    for (int i = 0; i < 7; i++) {
      float ang = 0.61 + 1.92 * float(i) / 6.0;
      vec2 dir = vec2(cos(ang), sin(ang));
      float along = max(dot(h, dir), 0.0);
      float across = abs(dot(h, vec2(-dir.y, dir.x)));
      float sway = 0.6 + 0.4 * sin(uTime * 0.5 + float(i) * 1.3);
      col += vec3(1.0, 0.92, 0.76) * rayK * sway * exp(-across / (0.030 + 0.060 * along)) * exp(-along / 0.50) * room * lift;
    }
    // rings of pale blocks, the back rows set down first
    for (int pass = 0; pass < 2; pass++) {
      for (int r = 0; r < 3; r++) {
        float fr = float(r);
        float rx = 0.14 + 0.13 * fr;
        float ry = 0.032 + 0.030 * fr;
        float n = 12.0 + 11.0 * fr;
        for (int i = 0; i < 36; i++) {
          if (float(i) >= n) break;
          float fi = float(i) + fr * 13.0;
          float ang = (float(i) + 0.5 * (hash11(fi + 2.0) - 0.5)) * 6.283185 / n;
          vec2 p = vec2(cos(ang) * rx, 0.10 + sin(ang) * ry);
          if ((p.y > 0.10) != (pass == 0)) continue;
          float lot = hash11(fi + 7.0);
          float bw = (0.012 + 0.013 * fr) * (0.7 + 0.6 * hash11(fi + 1.0));
          float bh = (0.016 + 0.015 * fr) * (0.6 + 0.8 * lot);
          float d = sdBox(s - vec2(p.x, p.y + bh * 0.5), vec2(bw, bh * 0.5));
          // a few of the inner ones carry a dome
          if (lot > 0.86 && fr < 1.5) d = min(d, length((s - vec2(p.x, p.y + bh)) * vec2(1.0, 1.4)) - bw * 0.8);
          float solid = fill(d);
          // the top of each lit, the face toward us in a cool shade
          float tone = smoothstep(bh * 0.2, bh * 0.95, s.y - p.y);
          vec3 block = mix(vec3(0.62, 0.72, 0.92) * 0.30, BONE * 0.46, tone);
          col = mix(col, block * (0.30 + 1.15 * cityK), solid * room);
          // a warm window or two
          vec2 w1 = vec2(p.x - bw * 0.35, p.y + bh * 0.45);
          vec2 w2 = vec2(p.x + bw * 0.35, p.y + bh * 0.55);
          float win = exp(-length(s - w1) / (0.0022 + pixel)) + exp(-length(s - w2) / (0.0022 + pixel)) * step(0.4, lot);
          col += GOLD * win * winK * (0.35 + 0.65 * hash11(fi + 9.0)) * (0.75 + 0.25 * sin(uTime * 0.8 + fi)) * solid * room * lift;
        }
      }
    }
    // the tower: a tall slab seen a little from its left, standing on a flared foot. The face
    // toward us, and a narrower one in shade on the right.
    float hw = 0.040 + 0.100 * pow(clamp((0.36 - s.y) / 0.26, 0.0, 1.0), 2.4);
    float tw = max(max(-hw - s.x, s.x - hw * 1.3), max(0.085 - s.y, s.y - top));
    float solid = fill(tw);
    float climb = clamp((s.y - 0.10) / (top - 0.10), 0.0, 1.0);
    float flank = smoothstep(hw * 0.6 - pixel, hw * 0.6 + pixel, s.x);
    vec3 stone = mix(BONE * (0.24 + 0.46 * climb), vec3(0.55, 0.66, 0.88) * (0.14 + 0.30 * climb), flank) * (0.25 + 0.85 * cityK);
    // fine grooves up the shaft
    stone *= 0.92 + 0.08 * vnoise(vec2(s.x * 260.0, 3.0));
    col = mix(col, stone, solid * room);
    // its edges catching the light from behind
    col += BONE * (0.25 + 0.8 * cityK) * (exp(-abs(s.x + hw) / (0.0025 + pixel)) + 0.7 * exp(-abs(s.x - hw * 1.3) / (0.0025 + pixel))) * solid * step(0.13, s.y) * room * lift;
    // a long ornament of gold set up its shaded side, with a coal of red light in the head of it
    vec2 g = s - vec2(0.040, 0.0);
    float gd = min(sdBox(g - vec2(0.0, top - 0.175), vec2(0.007, 0.095)), length(g - vec2(0.0, top - 0.115)) - 0.015);
    col = mix(col, mix(BONE, GOLD, 0.6) * (0.55 + 0.9 * cityK), fill(gd) * room);
    float throb = 0.80 + 0.20 * sin(uTime * 2.2);
    col += vec3(1.9, 0.70, 0.30) * (0.6 + 1.8 * w4) * throb * (exp(-length(g - vec2(0.0, top - 0.115)) / 0.007) + 0.25 * exp(-length(g - vec2(0.0, top - 0.115)) / 0.035)) * room * lift;
  }
}

// ── the veil of the strike, and the edges of the view falling away into the dark ──
col += vec3(0.90, 0.60, 0.45) * veil * 0.10;
col *= 1.0 - 0.30 * smoothstep(0.7, 2.2, length(a * vec2(0.5, 0.8)));
`,
  },
  effects: {
    ambient: [
      {
        // Fine gold dust adrift over the dusk, making slowly for the right.
        kind: 'mote',
        count: [8, 14, 22],
        colors: [0xe8b84a, 0xf2e9d8, 0xa78bff],
        drift: [2, 5],
        wind: [10, 30],
        sway: 5,
        size: [1.0, 2.2],
        spin: [0, 0],
      },
    ],
    paddleTrail: {
      // Slivers of bark off the trailing end of the bough.
      kind: PK_SHARD,
      count: 1,
      color: 0x2e5a38,
      speed: [30, 100],
      life: [0.25, 0.5],
      size: [6, 2],
      spread: 0.7,
      offset: [-8, 8, -6, 6],
      drag: 2.2,
      rotV: 9,
    },
    paddleSpark: {
      // Now and then a coal of the vein's own light comes loose.
      burst: {
        kind: PK_FIRE,
        count: 1,
        color: 0xe8b84a,
        speed: [20, 60],
        life: [0.5, 0.9],
        size: [2.2, 0.8],
        drag: 1.6,
        intensity: 1.8,
      },
      chance: 0.06,
    },
    ballTrail: {
      // Cool sparks, the colour of the worlds' air.
      kind: PK_FIRE,
      count: 1,
      color: 0xa9d0ff,
      speed: [20, 90],
      life: [0.2, 0.45],
      size: [2.6, 0.8],
      drag: 2.6,
      intensity: 2.0,
      stride: 30,
    },
    paddleHit: [
      {
        // The whole vein flares: a ring of gold.
        kind: PK_RING,
        count: 1,
        color: 0xe8b84a,
        speed: [0, 0],
        life: [0.3, 0.3],
        size: [10, 10],
        reach: 120,
        alpha: 0.85,
      },
      {
        // Slivers of bark knocked loose.
        kind: PK_SHARD,
        count: 8,
        color: 0x58c98a,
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
        color: 0xe8b84a,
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
        color: 0xa9d0ff,
        speed: [0, 0],
        life: [0.26, 0.26],
        size: [4, 4],
        reach: 54,
        alpha: 0.7,
      },
      {
        kind: PK_SHARD,
        count: 3,
        color: 0xf2e9d8,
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
