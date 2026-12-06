import { PK_FEATHER, PK_FIRE, PK_RING } from '../../particles';
import type { ThemeArt } from '../types';

/**
 * 天降晴空 — a summer sky over a little town. Two cumulus stand under the HUD's panels, one to a
 * side; a great tree on the left, a melon patch by a fence on the right, and the town's roofs on
 * the horizon between them. The sky is deep overhead and pale only in a narrow band at the
 * horizon, so the field's dark plate stays a deep blue behind the bricks. White feathers always
 * come down.
 *
 * The middle of the field is left to sky.
 *
 * Copy note: the shop's currency wording and the platform's review vocabulary both apply to
 * everything here (see AGENTS.md §2). This source is a string, and strings ship: the comments
 * below are read by the release scanner as surely as any name.
 */
export const PLUME_ART: ThemeArt<'plume'> = {
  id: 'plume',
  scene: {
    helpers: `
// Where a puff of a cumulus cloud stands, and how far it reaches: a heap of round puffs. The first
// four are the body, set along the base; the next four sit on the body's shoulders; the last three
// on top of those. Each is rooted well inside the puffs under it, so its arch ends inside theirs
// and the outline never drops away in a cliff. seed turns the lot a little.
void cumulusPuff(int i, float seed, out vec2 c, out float r) {
  float fi = float(i);
  float j = hash11(seed + fi * 3.1) - 0.5;
  if (i < 4) {
    c = vec2((fi - 1.5) * 0.455 + j * 0.04, 0.02);
    r = fi < 0.5 || fi > 2.5 ? 0.46 + 0.06 * hash11(seed + fi * 5.3) : 0.48 + 0.10 * hash11(seed + fi * 5.3);
  } else if (i < 8) {
    c = vec2((fi - 5.5) * 0.38 + j * 0.04, 0.27 + 0.07 * hash11(seed + fi * 7.7));
    r = 0.29 + 0.09 * hash11(seed + fi * 5.3);
  } else {
    c = vec2((fi - 9.0) * 0.36 + j * 0.04, 0.44 + 0.10 * hash11(seed + fi * 7.7));
    r = 0.26 + 0.12 * hash11(seed + fi * 5.3);
  }
}

// A cumulus cloud. The first value stands in for a distance to its edge (negative inside, like
// every sd* here, so fill() reads it the right way round), the second how much of the light from
// the upper left reaches it.
//
// The cloud is a skyline. Every puff is an arch, and the cloud is all that lies under the highest
// arch over a column, down to the one flat base. So no part of it can be enclosed, come what may:
// sky walled in by cloud would take an outline folding back over itself, and a skyline cannot. (An
// outline pushed about by a noise read at every point can, and did: a swell bridged a bite and left
// a hole of sky in the middle of the cloud.)
//
// The light is each puff's own, as on the ball it stands for: bright towards the upper left, in
// shade below and to the right, and soft about it. Where a puff of a higher tier holds a point its
// light lies over the tiers' under it, so every lobe throws its shade on the ones below.
//
// s is measured from the middle of the base, in units of the cloud's half width, y up. chew is how
// much of the outline's wander a cloud of this size takes.
vec2 cumulus(vec2 s, float seed, float detail, float chew) {
  float top = -1e5;
  float left = 1e5;
  float right = -1e5;
  // The tier of the puff whose light holds here (none: -1), how far into it this lies (the square
  // of its offset from the puff's middle; under 1: inside), and that light.
  int tier = -1;
  float q2 = 4.0;
  float lit = 0.62;
  for (int i = 0; i < 11; i++) {
    vec2 c;
    float r;
    cumulusPuff(i, seed, c, r);
    vec2 p = (s - c) / r;
    float p2 = dot(p, p);
    // The arch over this column, joined to the rest without a corner...
    if (abs(p.x) < 1.0) {
      float arch = c.y + r * sqrt(1.0 - p.x * p.x);
      float w = clamp(0.5 - 0.5 * (arch - top) / 0.06, 0.0, 1.0);
      top = mix(arch, top, w) + 0.06 * w * (1.0 - w);
    }
    // ...and how far the puff reaches to either side at this height.
    if (abs(p.y) < 1.0) {
      float reach = r * sqrt(1.0 - p.y * p.y);
      left = min(left, c.x - reach);
      right = max(right, c.x + reach);
    }
    int row = i < 4 ? 0 : (i < 8 ? 1 : 2);
    if (p2 < 1.0 && (row > tier || (row == tier && p2 < q2))) {
      tier = row;
      q2 = p2;
      lit = 0.52 + 0.48 * smoothstep(-0.55, 0.90, dot(p * inversesqrt(max(p2, 1e-6)), vec2(-0.50, 0.866)));
    }
  }
  // The outline is not quite compass-drawn: it wanders a little along the top, slowly.
  vec2 ww = vec2(s.x * 3.1 + uTime * 0.004, seed * 3.0);
  top += ((detail > 0.5 ? fbm(ww) : vnoise(ww) * 0.7 + 0.15) - 0.5) * 0.10 * chew;
  float d = min(top - s.y, min(s.x - left, right - s.x));
  // Every column stops at the one flat base.
  d = min(d * 0.75, (s.y + 0.04) / 0.10);
  float light = mix(0.66, lit, smoothstep(1.0, 0.35, q2));
  light *= mix(0.50, 1.0, smoothstep(-0.04, 0.26, s.y));
  return vec2(-d, light);
}

// The great tree, standing at the origin with its foot at y 0: a trunk that forks into three
// boughs under a canopy of leaf masses, thirteen filling the crown and eight smaller ones about
// its rim to break its outline, the lit ones towards the upper left. Its crown is at about 1.18 h.
// x of the result is the distance to the wood, y the distance to the canopy, z how much light the
// nearest leaf mass takes, w where in that mass this is (its bottom -1, its top 1).
vec4 greatTree(vec2 s, float h, float detail) {
  vec2 w = s / h;
  float wood = sdTapered(w, vec2(0.0, -0.05), vec2(0.0, 0.50), 0.050, 0.032);
  wood = min(wood, sdTapered(w, vec2(0.0, 0.38), vec2(-0.24, 0.64), 0.024, 0.011));
  wood = min(wood, sdTapered(w, vec2(0.0, 0.40), vec2(0.25, 0.66), 0.024, 0.011));
  wood = min(wood, sdTapered(w, vec2(0.0, 0.46), vec2(0.02, 0.76), 0.020, 0.009));
  if (detail > 0.5) {
    wood = min(wood, sdTapered(w, vec2(-0.13, 0.53), vec2(-0.36, 0.72), 0.012, 0.005));
    wood = min(wood, sdTapered(w, vec2(0.14, 0.55), vec2(0.38, 0.70), 0.012, 0.005));
  }
  float leaf = sdEllipse(w - vec2(0.0, 0.74), vec2(0.34, 0.20));
  float lit = 0.5;
  float within = 0.0;
  int count = detail > 0.5 ? 21 : 13;
  for (int i = 0; i < 21; i++) {
    if (i >= count) break;
    float fi = float(i);
    // A mass: where it sits about the crown, how round it is, and how much light it takes.
    vec2 c;
    vec2 r;
    if (fi < 12.5) {
      c = vec2((hash11(fi + 3.0) - 0.5) * 0.84, 0.58 + 0.38 * hash11(fi + 11.0));
      r = vec2(0.15 + 0.13 * hash11(fi + 23.0), 0.11 + 0.09 * hash11(fi + 31.0));
      c.x *= mix(1.0, 0.6, smoothstep(0.84, 0.96, c.y));
    } else {
      // About the rim: over the top from left to right, each a little its own way.
      float ang = 3.14159265 * (1.0 - (fi - 12.5) / 8.0);
      float reach = 0.47 + 0.07 * hash11(fi + 41.0);
      c = vec2(cos(ang) * reach, 0.72 + sin(ang) * reach * 0.62);
      r = vec2(0.12 + 0.05 * hash11(fi + 23.0), 0.09 + 0.04 * hash11(fi + 31.0));
    }
    vec2 q = w - c;
    // Its edge is leafy, not a true ellipse.
    float d = sdEllipse(q, r) + 0.03 * (vnoise(w * 28.0 + fi * 7.0) - 0.5);
    if (d < leaf) {
      leaf = d;
      lit = 0.35 + 0.65 * clamp(0.6 - c.x * 1.6 + (c.y - 0.76) * 1.1, 0.0, 1.0);
      within = q.y / r.y;
    }
  }
  return vec4(wood * h, leaf * h, lit, within);
}

// A melon lying at the origin, r across, lit from the upper left and striped from stem to end. x
// is the distance to it, the rest its colour there. seed turns the stripes a little.
vec4 patchMelon(vec2 s, float r, float seed) {
  vec2 q = s / r;
  vec3 n = vec3(q, sqrt(max(1.0 - dot(q, q), 0.0)));
  vec3 l = vec3(-0.50, -0.62, 0.60) / 0.98;
  float lit = clamp(dot(n, l), 0.0, 1.0);
  // Zero at the middle of a stripe, half-way between two: it runs on across the wrap.
  float tri = abs(fract(asin(clamp(q.x, -1.0, 1.0)) * 5.0 / 3.14159265 + 0.5 + seed) - 0.5);
  float band = 1.0 - smoothstep(0.15, 0.15 + max(fwidth(tri), 0.01), tri);
  vec3 col = mix(vec3(0.27, 0.66, 0.31) * (0.55 + 0.75 * lit), vec3(0.06, 0.19, 0.08) * (0.6 + 0.7 * lit), band);
  vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
  col += vec3(1.0, 0.99, 0.96) * pow(max(dot(n, hv), 0.0), 22.0) * 0.5;
  return vec4((length(q) - 1.0) * r, col);
}

// A tuft of grass rooted at the origin: leaves fanning up from it, each bent by a wind that runs
// along +x. A tuft is about size tall.
float grassTuft(vec2 s, float size, float seed, float detail) {
  float d = 1e5;
  for (int i = 0; i < 7; i++) {
    if (detail < 0.5 && i >= 4) break;
    float fi = float(i);
    float u = (fi + 0.5) / 7.0 - 0.5;
    float len = size * (0.55 + 0.60 * hash11(seed + fi * 3.1));
    float lean = u * 1.6 + (hash11(seed + fi * 7.7) - 0.5) * 0.8 + 0.45;
    float sway = sin(uTime * 1.4 + seed * 6.0 + fi * 1.3) * 0.09 + sin(uTime * 2.9 + fi) * 0.03;
    vec2 foot = vec2(u * size * 0.26, 0.0);
    vec2 tip = foot + vec2((lean + sway) * len * 0.42, len);
    vec2 midway = foot + vec2((lean + sway) * len * 0.09, len * 0.55);
    float wide = max(size * 0.045, 0.004);
    d = min(d, sdTapered(s, foot, midway, wide, wide * 0.62));
    d = min(d, sdTapered(s, midway, tip, wide * 0.62, 0.0006));
  }
  return d;
}
`,
    body: `
// ── the lie of the land ──
// How much of a column stands beside the arena. The landmarks live in the columns once each is a
// quarter of the field's height wide, and not before: at a lesser width there is no room for them.
float colW = max(ext.x - 0.75, 0.0);
float colMid = (ext.x + 0.75) * 0.5;
float room = smoothstep(0.17, 0.28, colW);
// Where the build card over the left column ends, as a height in the scene: the card is a number
// of pixels tall from the top of the window (it grows by a row with every six upgrades; eighteen
// are allowed for here), so it reaches further down the scene on a short window. Nothing that has
// to be seen is placed above it.
float cardY = 1.0 - 274.0 * ext.y / uCss.y;
float horizonY = -0.575;
float groundY = -0.545;

// ── the sky ──
// Deep overhead, down to a narrow pale band at the horizon. A wide pale band would sit behind the
// field's lower half, where its plate lets two fifths of the scene through.
float skyT = smoothstep(horizonY - 0.01, horizonY + 0.62, a.y);
vec3 sky = mix(vec3(0.72, 0.85, 0.98), vec3(0.10, 0.32, 0.80), pow(skyT, 0.55));
col = sky;

// ── streaks of high cloud, thin and far above the land ──
vec2 cw = vec2(far.x * 1.2 + uTime * 0.004, far.y * 7.5);
float cl = uDetail > 0.5 ? fbm(cw + 2.0) : vnoise(cw + 2.0) * 0.7 + 0.15;
float cirrus = smoothstep(0.55, 0.80, cl) * smoothstep(0.30, 0.85, far.y);
col = mix(col, vec3(0.90, 0.94, 1.0), cirrus * 0.30 * mix(0.5, 1.0, wide));

// ── the light she came down by: a soft glow off the top of the frame, over the field's crown ──
vec2 lp = (a - vec2(0.0, ext.y + 0.55)) * vec2(0.95, 0.80);
float ldist = length(lp);
col += vec3(1.0, 0.97, 0.92) * exp(-ldist * 1.3) * 0.28 * lift;
if (uDetail > 0.5) {
  float bearing = atan(a.x, ext.y + 0.55 - a.y);
  float ray = pow(0.5 + 0.5 * sin(bearing * 20.0 + vnoise(vec2(bearing * 4.0, uTime * 0.05)) * 3.0), 8.0);
  col += vec3(1.0, 0.97, 0.92) * ray * exp(-ldist * 1.1) * smoothstep(0.0, 0.25, ldist) * 0.09 * lift;
}

// ── three small clouds a long way off, hazier for the distance ──
// A cloud's outline swells up to a fifth of a unit past its arches, so each box is drawn that far
// outside them: anything nearer would cut the cloud off along the box. They stand in the open sky
// of the columns, high up, and never drift in over the arena.
for (int i = 0; i < 3; i++) {
  float fi = float(i);
  float side = fi < 1.5 ? -1.0 : 1.0;
  float hw = 0.12 + 0.05 * hash11(fi + 5.0);
  float beyond = max(colMid + colW * (0.19 + 0.11 * fi), 0.75 + hw * 1.4);
  float above = fi < 0.5 ? 0.50 : (fi < 1.5 ? 0.24 : 0.56);
  vec2 c = vec2(side * beyond, above);
  vec2 s = (far - c) / hw;
  if (abs(s.x) < 1.95 && s.y > -0.3 && s.y < 1.8) {
      // Swelled less than the great ones: a cloud this small keeps a smoother outline for the distance.
    vec2 k = cumulus(s, 71.0 + fi * 13.0, uDetail, 0.6);
    vec3 puff = mix(vec3(0.66, 0.74, 0.88), vec3(0.98, 0.985, 0.99), k.y);
    col = mix(col, mix(puff, sky, 0.28), fillCulled(k.x * hw * 1.3) * room);
  }
}

// ── the two cumulus that carry the sky, one to a side, under the HUD's panels ──
for (int i = 0; i < 2; i++) {
  float fi = float(i);
  float hw = 0.42 + 0.05 * fi;
  vec2 c = vec2((fi < 0.5 ? -1.0 : 1.0) * (colMid + 0.04), -0.415 + 0.02 * fi);
  vec2 s = (mid - c) / hw;
  if (abs(s.x) < 1.95 && s.y > -0.3 && s.y < 1.8) {
    vec2 k = cumulus(s, 11.0 + fi * 17.0, uDetail, 1.0);
    vec3 puff = mix(vec3(0.60, 0.70, 0.87), vec3(1.0, 0.995, 0.985), k.y) * (0.95 + 0.10 * k.y);
    col = mix(col, puff * (0.92 + 0.08 * lift), fillCulled(k.x * hw * 1.3));
  }
}

// ── the far hills: a long ridge in the day's haze ──
float hFar = wobble(far, 0.025, 0.075, 1.5);
float topFar = horizonY + hFar;
vec3 hill = mix(vec3(0.36, 0.55, 0.62), vec3(0.50, 0.68, 0.74), smoothstep(0.08, 0.0, far.y - horizonY));
col = mix(col, hill, fill(far.y - topFar));
// The haze along the horizon, lying over the hills' foot.
col += vec3(0.80, 0.88, 0.98) * exp(-abs(far.y - horizonY) * 24.0) * 0.26 * fill(far.y - topFar);

// ── the town: roofs along the horizon, in the right column ──
if (room > 0.01) {
  vec2 s = vec2(far.x - colMid, far.y - horizonY);
  if (abs(s.x) < colW * 0.56 && s.y > -0.004 && s.y < 0.07) {
    float span = 0.062;
    float u = s.x / span;
    float cell = floor(u + 0.5);
    float px = (u - cell) * span;
    float hgt = 0.014 + 0.018 * hash11(cell * 9.1 + 1.0);
    float wid = 0.019 + 0.009 * hash11(cell * 5.3 + 2.0);
    float body = max(sdBox(vec2(px, s.y - hgt * 0.5), vec2(wid, hgt * 0.5)), hash11(cell * 3.7 + 4.0) - 0.82);
    float roof = max(
      sdTriangle(vec2(px, s.y), vec2(-wid - 0.004, hgt), vec2(wid + 0.004, hgt), vec2(0.0, hgt + 0.013)),
      hash11(cell * 3.7 + 4.0) - 0.82
    );
    col = mix(col, mix(vec3(0.60, 0.64, 0.72), vec3(0.78, 0.80, 0.85), hash11(cell * 13.0)), fillCulled(body) * room);
    col = mix(col, vec3(0.46, 0.34, 0.38), fillCulled(roof) * room);
  }
}

// ── the ground: meadow grass, lighter far off. Its far edge is not a ruled line ──
float shore = wobble(mid, groundY - 0.005, 0.010, 5.0);
float into = shore - mid.y;
vec3 meadow = mix(vec3(0.30, 0.53, 0.23), vec3(0.10, 0.29, 0.12), smoothstep(0.0, 0.50, into));
meadow *= 0.90 + 0.20 * vnoise(mid * vec2(16.0, 30.0));
col = mix(col, meadow, fill(-into));

// ── the great tree on the left, as tall as the room under the build card, and no wider than its column ──
{
  float hgt = min(0.50, min((cardY - 0.04 - groundY) / 1.18, colW * 0.58));
  if (hgt > 0.16) {
    vec2 s = mid - vec2(-colMid, groundY + 0.005);
    // Its shadow on the meadow, thrown away from the light: long towards the lower right.
    vec2 sh = s - vec2(hgt * 0.20, -hgt * 0.004);
    if (abs(sh.x) < hgt * 0.62 && abs(sh.y) < hgt * 0.07) {
      col = mix(col, col * vec3(0.70, 0.78, 0.80), fillCulled(sdEllipse(sh, vec2(hgt * 0.56, hgt * 0.030))) * 0.8 * room);
    }
    if (abs(s.x) < hgt * 0.86 && s.y > -hgt * 0.10 && s.y < hgt * 1.22) {
      vec4 tree = greatTree(s, hgt, uDetail);
      col = mix(col, vec3(0.27, 0.18, 0.11) * (0.86 + 0.26 * vnoise(s * 40.0)), fillCulled(tree.x) * room);
      vec3 leaf = mix(vec3(0.075, 0.215, 0.095), vec3(0.37, 0.63, 0.25), tree.z);
      // The leaves in clumps, and each mass a little darker under its own lower edge.
      leaf *= 0.84 + 0.30 * vnoise(s * 26.0 + 3.0);
      leaf *= 0.93 + 0.14 * vnoise(s * 72.0);
      leaf *= mix(0.76, 1.10, smoothstep(-0.9, 0.5, tree.w));
      col = mix(col, leaf, fillCulled(tree.y) * room);
    }
  }
}

// ── the melon patch on the right: a fence, and melons lying in a row before it ──
{
  float k = clamp(colW / 1.1, 0.45, 1.0);
  vec2 p = (mid - vec2(colMid, groundY - 0.03)) / k;
  if (abs(p.x) < 0.70 && p.y > -0.22 && p.y < 0.16) {
    // The soil they lie on.
    col = mix(
      col,
      vec3(0.27, 0.19, 0.11) * (0.9 + 0.2 * vnoise(p * 9.0)),
      fillCulled(sdEllipse(p - vec2(0.02, -0.07), vec2(0.56, 0.085))) * room
    );
    // The fence: a post every so often along the ground, two rails running through them.
    float u = (p.x + 0.50) / 0.125;
    float cell = floor(u + 0.5);
    float post = max(sdBox(vec2((u - cell) * 0.125, p.y - 0.058), vec2(0.007, 0.058)), abs(p.x) - 0.50);
    float rails = max(min(abs(p.y - 0.036), abs(p.y - 0.082)) - 0.0045, abs(p.x) - 0.565);
    col = mix(col, vec3(0.42, 0.30, 0.18), fillCulled(min(post, rails)) * room);
    // The melons, each on its shadow, and leaves between them.
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec2 at = vec2(-0.42 + fi * 0.165 + (hash11(fi + 2.0) - 0.5) * 0.05, -0.028 - 0.055 * hash11(fi + 6.0));
      float r = 0.036 + 0.012 * hash11(fi + 9.0);
      vec2 q = p - at;
      if (abs(q.x) < r * 1.6 && q.y > -r * 1.6 && q.y < r * 1.3) {
        vec2 lq = q - vec2(-0.075 + fi * 0.03, 0.035);
        col = mix(
          col,
          vec3(0.10, 0.30, 0.12) * (0.8 + 0.4 * hash11(fi + 15.0)),
          fillCulled(sdEllipse(lq, vec2(0.030, 0.016))) * room
        );
        col = mix(col, vec3(0.05, 0.14, 0.06), fillCulled(sdEllipse(q - vec2(0.006, -r * 0.62), vec2(r * 1.25, r * 0.40))) * room);
        vec4 m = patchMelon(q, r, fi);
        col = mix(col, m.gba, fillCulled(m.r) * room);
      }
    }
  }
}

// ── the near grass: a band below the arena's foot, with tufts along its crest ──
// In rows, each further forward and coarser than the last; the lower rows show only on a tall window.
float crest = wobble(near, -1.0, 0.035, 2.0) - 0.12 * smoothstep(0.0, 1.0, abs(near.x) / max(ext.x, 0.2));
float below = near.y - crest;
vec3 coarse = mix(vec3(0.085, 0.235, 0.095), vec3(0.035, 0.105, 0.05), smoothstep(0.0, 0.45, below));
coarse *= 0.88 + 0.24 * vnoise(near * vec2(34.0, 60.0));
col = mix(col, coarse, fill(below));
for (int i = 0; i < 21; i++) {
  if (uDetail < 0.5 && i >= 14) break;
  float fi = float(i);
  float row = floor(fi / 7.0);
  float size = 0.055 + row * 0.045;
  float across = -1.0 + ((fi - row * 7.0) + 0.5) / 7.0 * 2.0 + (hash11(fi + 3.0) - 0.5) * 0.2;
  vec2 s = near - vec2(across * ext.x, -1.0 - row * 0.24 - hash11(fi + 7.0) * 0.06);
  if (abs(s.x) < size && s.y > -0.01 && s.y < size * 1.15) {
    vec3 tuft = mix(vec3(0.09, 0.26, 0.11), vec3(0.40, 0.68, 0.27), smoothstep(0.0, size, s.y)) * (0.86 + 0.28 * hash11(fi + 11.0));
    col = mix(col, tuft, fillCulled(grassTuft(s, size, fi * 3.7, uDetail)));
  }
}

// ── the edges of the view fall away into the dark ──
col *= 1.0 - 0.20 * smoothstep(0.8, 2.2, length(a * vec2(0.5, 0.8)));
`,
  },
  effects: {
    ambient: [
      {
        // White feathers, always coming down.
        kind: 'feather',
        count: [6, 10, 16],
        colors: [0xf7a7a1, 0xe5c2c5, 0xf2b8c6],
        drift: [16, 34],
        wind: [6, 22],
        sway: 16,
        size: [9, 19],
        spin: [-0.9, 0.9],
      },
      {
        // A few motes with a sheen of every colour, blinking on their own rhythms.
        kind: 'firefly',
        count: [3, 6, 9],
        colors: [0xcff5e6, 0xe6e0f6, 0xffe9e0, 0xdcebfa],
        drift: [2, 6],
        wind: [-6, 6],
        sway: 8,
        size: [1.6, 3.0],
        spin: [0, 0],
      },
    ],
    paddleTrail: {
      // A small feather come loose off the trailing end, rocking as it falls.
      kind: PK_FEATHER,
      count: 1,
      color: 0xf7cfd6,
      speed: [6, 26],
      life: [1.1, 1.9],
      size: [7, 3.5],
      spread: 1.0,
      offset: [-8, 8, -4, 2],
      grav: 26,
      drag: 1.6,
      rotV: 1.6,
      alpha: 0.85,
    },
    paddleSpark: {
      burst: {
        // A mote of that sheen, now and then.
        kind: PK_FIRE,
        count: 1,
        color: 0xe6e0f6,
        speed: [10, 40],
        life: [0.7, 1.3],
        size: [2.4, 0.8],
        drag: 1.1,
        grav: -18,
        intensity: 1.5,
      },
      chance: 0.2,
    },
    paddleIdle: {
      burst: {
        // At rest a wing still moults one, every so often.
        kind: PK_FEATHER,
        count: 1,
        color: 0xf7cfd6,
        speed: [8, 22],
        life: [1.6, 2.6],
        size: [8, 4],
        grav: 22,
        drag: 1.4,
        rotV: 1.4,
        alpha: 0.8,
      },
      every: 3.2,
    },
    ballTrail: {
      // A feather left behind every so often, not a dotted line. White on the field's deep blue
      // shows more than a petal does, so they come a little further apart.
      kind: PK_FEATHER,
      count: 1,
      color: 0xf7cfd6,
      speed: [14, 44],
      life: [0.5, 0.9],
      size: [5.5, 2.6],
      drag: 2.6,
      grav: 40,
      rotV: 2.4,
      alpha: 0.9,
      stride: 46,
    },
    paddleHit: [
      {
        // Feathers knocked off the wings.
        kind: PK_FEATHER,
        count: 5,
        color: 0xf7cfd6,
        speed: [110, 300],
        life: [1.0, 1.8],
        size: [8, 4],
        spread: 1.15,
        offset: [-18, 18, -6, 0],
        grav: 210,
        drag: 2.2,
        rotV: 3.2,
        alpha: 0.9,
      },
      {
        kind: PK_RING,
        count: 1,
        color: 0xf7a7a1,
        speed: [0, 0],
        life: [0.32, 0.32],
        size: [10, 10],
        reach: 96,
        alpha: 0.8,
      },
      {
        kind: PK_FIRE,
        count: 5,
        color: 0xffc4d2,
        speed: [70, 230],
        life: [0.35, 0.8],
        size: [3, 1],
        spread: Math.PI,
        drag: 2.0,
        intensity: 2.0,
      },
    ],
    bounce: [
      {
        kind: PK_RING,
        count: 1,
        color: 0xffb9cf,
        speed: [0, 0],
        life: [0.28, 0.28],
        size: [5, 5],
        reach: 54,
        alpha: 0.75,
      },
      {
        kind: PK_FEATHER,
        count: 1,
        color: 0xf7cfd6,
        speed: [30, 110],
        life: [0.6, 1.1],
        size: [6, 3],
        spread: 1.2,
        grav: 60,
        drag: 2.0,
        rotV: 2.6,
        alpha: 0.85,
      },
    ],
  },
};
