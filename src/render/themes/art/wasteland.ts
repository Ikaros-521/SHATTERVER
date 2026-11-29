import { PK_DUST, PK_FIRE, PK_RING, PK_SHARD } from '../../particles';
import type { ThemeArt } from '../types';

/**
 * 锈色荒原 — a quiet badland at dusk. A swollen sun stands low in the right, its lower half
 * eaten by dust; two ranges of flat-topped buttes wait in the haze, and a line of poles with
 * their wires hanging between them crosses the far ground. The earth is cracked mud plates.
 * A bus lies nose-down in the sand on the left, one tail lamp still lit, and on the right a wind
 * pump keeps turning, its wheel silhouetted against the sun. Dry grass leans into the wind.
 *
 * The middle of the field is left to sky and haze.
 *
 * Copy note: the shop's currency wording and the platform's review vocabulary both apply to
 * everything here (see AGENTS.md §2). This source is a string, and strings ship: the comments
 * below are read by the release scanner as surely as any name.
 */
export const WASTELAND_ART: ThemeArt<'wasteland'> = {
  id: 'wasteland',
  scene: {
    helpers: `
// A skyline of flat-topped buttes. The range repeats every span, and in each sixth of a span one
// butte stands as far along, as wide and as tall as its hash says: flat on top, falling away over
// a short steep slope at the sides. The result is its height above the range's foot, 0 in the gaps.
float skyline(float x, float span, float seed) {
  float u = mod(x, span) / span * 6.0;
  float cell = floor(u);
  float h = 0.0;
  // Its own sixth and the one before: a butte reaches back across the line.
  for (int k = -1; k <= 0; k++) {
    float c = cell + float(k);
    float at = 0.16 + 0.42 * hash11(c * 7.31 + seed);
    float wid = 0.15 + 0.19 * hash11(c * 3.77 + seed + 1.0);
    float hgt = 0.08 + 0.20 * hash11(c * 5.13 + seed + 2.0);
    h = max(h, hgt * (1.0 - smoothstep(wid, wid + 0.06, abs(u - cell - float(k) - at))));
  }
  return h;
}

// The cracks between plates of dried mud: how far this is from the nearest crack as a share of a
// plate's width, and which plate it lies on.
vec2 mudCracks(vec2 p) {
  vec2 ip = floor(p);
  vec2 fp = fract(p);
  float first = 8.0;
  float second = 8.0;
  vec2 plate = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 r = o + hash21(ip + o) * 0.7 + 0.15 - fp;
      float dd = dot(r, r);
      if (dd < first) {
        second = first;
        first = dd;
        plate = ip + o;
      } else if (dd < second) second = dd;
    }
  }
  return vec2(sqrt(second) - sqrt(first), hash21(plate + 17.0));
}

// A tuft of dry grass rooted at root: blades fanning up from it, each bent by the wind. s is
// measured from the root; a tuft is about size tall. The wind runs along +x.
float grassTuft(vec2 s, vec2 root, float size, float seed, float detail) {
  float d = 1e5;
  for (int i = 0; i < 8; i++) {
    if (detail < 0.5 && i >= 5) break;
    float fi = float(i);
    // Where along the root it sprouts, how long it is, and which way it leans.
    float u = (fi + 0.5) / 8.0 - 0.5;
    float len = size * (0.5 + 0.55 * hash11(seed + fi * 3.1));
    float lean = u * 1.9 + (hash11(seed + fi * 7.7) - 0.5) * 0.9 + 0.5;
    float sway = sin(uTime * 1.7 + seed * 6.0 + fi * 1.3) * 0.10 + sin(uTime * 3.1 + fi) * 0.04;
    vec2 foot = root + vec2(u * size * 0.3, 0.0);
    vec2 tip = foot + vec2((lean + sway) * len * 0.5, len);
    vec2 midway = foot + vec2((lean + sway) * len * 0.1, len * 0.55);
    float wide0 = max(size * 0.035, 0.0035);
    d = min(d, sdTapered(s, foot, midway, wide0, wide0 * 0.6));
    d = min(d, sdTapered(s, midway, tip, wide0 * 0.6, 0.0006));
  }
  return d;
}

// A wind pump standing at the origin, a tower tall: a four-legged tower seen from the side as two
// legs that converge, braced; a shaft out in front carrying a fourteen-sailed wheel; a tail vane
// behind. turn is the wheel's angle in radians. The first part of the result is the tower and
// vane, the second the wheel, so the wheel can be drawn over whatever it covers.
vec2 windPump(vec2 s, float turn) {
  float tower = 0.52;
  vec2 hub = vec2(-0.03, tower);
  float still = sdTapered(s, vec2(-0.088, 0.0), vec2(-0.018, tower - 0.03), 0.0075, 0.0055);
  still = min(still, sdTapered(s, vec2(0.088, 0.0), vec2(0.018, tower - 0.03), 0.0075, 0.0055));
  still = min(still, sdSegment(s, vec2(-0.018, tower - 0.03), vec2(0.018, tower - 0.03)) - 0.004);
  for (int i = 1; i <= 3; i++) {
    float k = float(i) * 0.25;
    float xa = mix(0.088, 0.018, k);
    float xb = mix(0.088, 0.018, k + 0.25);
    float ya = tower * k;
    float yb = tower * (k + 0.25);
    still = min(still, sdSegment(s, vec2(-xa, ya), vec2(xa, ya)) - 0.0032);
    if (uDetail > 0.5) {
      still = min(still, sdSegment(s, vec2(-xa, ya), vec2(xb, yb)) - 0.0024);
      still = min(still, sdSegment(s, vec2(xa, ya), vec2(-xb, yb)) - 0.0024);
    }
  }
  // The shaft out to the wheel, and the tail vane that keeps the wheel to the wind.
  still = min(still, sdSegment(s, vec2(0.0, tower - 0.03), hub) - 0.005);
  still = min(still, sdTapered(s, vec2(0.012, tower + 0.012), vec2(0.14, tower + 0.024), 0.0045, 0.003));
  vec2 v = s - vec2(0.148, tower + 0.022);
  still = min(still, sdBox(mat2(0.94, 0.34, -0.34, 0.94) * v, vec2(0.036, 0.028)) - 0.002);
  // The wheel: two rims and fourteen slats, each running from the inner rim out past the outer.
  vec2 c = s - hub;
  float r = length(c);
  float a = atan(c.y, c.x) + turn;
  float reach = 0.125;
  float wheel = min(abs(r - reach) - 0.004, abs(r - reach * 0.56) - 0.003);
  float slat = abs(fract(a / TAU * 14.0 + 0.5) - 0.5) * 2.0;
  float blade = max((slat - mix(0.42, 0.60, r / reach)) * r * (TAU / 28.0), abs(r - reach * 0.80) - reach * 0.235);
  wheel = min(wheel, blade);
  return vec2(still, min(wheel, r - 0.014));
}
`,
    body: `
// ── the lie of the land ──
// How much of a column stands beside the arena. The landmarks live in the columns once each is a
// quarter of the field's height wide, and not before: at a lesser width there is no room for them.
float colW = max(ext.x - 0.75, 0.0);
float colMid = (ext.x + 0.75) * 0.5;
float room = smoothstep(0.17, 0.28, colW);
float groundY = -0.70;
// Where the HUD's panel over the right column ends, as a height in the scene: the panel is a
// fixed number of pixels tall from the top of the window, so it reaches further down the scene on
// a short window. Nothing that has to be seen is placed above it.
float panelY = 1.0 - 872.0 * ext.y / uCss.y;
float sunX = mix(0.34, colMid, room);

// ── the sky: amber towards the sun, rose over it, plum before the first stars ──
// The amber is the sun's: brightest under it, died to a dull rose by the far side of the window,
// so that the light has a direction.
float skyT = smoothstep(-0.40, 0.90, a.y);
float skyU = smoothstep(0.70, 2.30, a.y);
vec3 lowSky = mix(vec3(0.40, 0.155, 0.165), vec3(0.84, 0.37, 0.13), exp(-abs(a.x - sunX) * 0.55));
col = mix(mix(lowSky, vec3(0.40, 0.14, 0.18), skyT), vec3(0.085, 0.045, 0.105), skyU);

// ── stars, coming out high up ──
vec2 sg = far * 26.0;
vec2 scell = floor(sg);
vec2 sat = fract(sg) - 0.5 - (vec2(hash21(scell + 1.3), hash21(scell + 7.7)) - 0.5) * 0.7;
float sh = hash21(scell);
float star = (1.0 - smoothstep(0.0, 0.07 + fwidth(sg.x), length(sat))) * step(0.90, sh);
star *= 0.55 + 0.45 * sin(uTime * (1.0 + sh * 2.0) + sh * 50.0);
col += vec3(1.0, 0.86, 0.74) * star * smoothstep(0.35, 1.2, a.y) * 0.7;

// ── the sun, low and swollen, its lower half eaten by dust ──
// On a window with room beside the arena it stands in the right column and the wind pump is drawn
// over it. A narrow window has no room: there it sits behind the field's dark plate and is kept
// faint, so it never competes with the bricks in front of it. It keeps below the HUD's panel, and
// is no taller than the ground under it allows, so it always sets into the land and not into the HUD.
float sunY = min(0.09, panelY - 0.05);
vec2 sunP = vec2(sunX, mix(0.40, sunY, room));
float sunR = mix(0.21, min(clamp(colW * 0.46, 0.25, 0.46), (sunY - groundY) * 0.56), room);
float md = length(far - sunP);
float band = vnoise(vec2(far.x * 5.0 + 1.3 + uTime * 0.004, far.y * 44.0));
float sunLow = smoothstep(sunP.y + sunR * 0.7, sunP.y - sunR, far.y);
float disc = 1.0 - smoothstep(sunR - 0.004, sunR, md);
disc *= 1.0 - sunLow * (1.0 - smoothstep(0.42, 0.58, band)) * 0.7;
col += vec3(0.95, 0.38, 0.13) * exp(-md * 2.6) * 0.55 * lift;
col += vec3(0.60, 0.20, 0.10) * exp(-md * 0.9) * 0.40 * lift;
col += mix(vec3(1.20, 0.40, 0.14), vec3(1.30, 0.90, 0.56), smoothstep(sunP.y - sunR, sunP.y + sunR, far.y))
  * disc * mix(0.40, 1.0, room) * lift;
// Streaks of its light fanning up through the dust above it, turning slowly as the dust moves.
if (uDetail > 0.5) {
  float bearing = atan(mid.x - sunP.x, sunP.y - mid.y);
  float fan = pow(0.5 + 0.5 * sin(bearing * 26.0 + vnoise(vec2(bearing * 5.0, uTime * 0.05)) * 3.0), 7.0);
  col += vec3(1.0, 0.55, 0.22) * fan * exp(-md * 1.3) * smoothstep(sunP.y, sunP.y + 0.3, mid.y) * 0.22 * lift * room;
}

// ── streaks of high cloud, lit from beneath where they pass the sun ──
vec2 cw = vec2(far.x * 1.4 + uTime * 0.004, far.y * 6.5);
float cl = uDetail > 0.5 ? fbm(cw + 2.0) : vnoise(cw + 2.0) * 0.7 + 0.15;
float cloud = smoothstep(0.48, 0.74, cl) * smoothstep(0.0, 0.35, far.y) * (1.0 - smoothstep(1.9, 2.6, far.y));
col = mix(col, mix(vec3(0.26, 0.10, 0.15), vec3(1.05, 0.50, 0.24), exp(-md * 1.4)), cloud * mix(0.42, 0.66, wide));

// ── the far range: buttes standing in the haze, the last of the sun along their tops ──
float footFar = -0.50;
float hFar = skyline(far.x, 4.8, 1.0);
float topFar = footFar + hFar;
col = mix(col, mix(vec3(0.34, 0.13, 0.15), vec3(0.52, 0.22, 0.19), smoothstep(0.22, 0.0, far.y - footFar)), fill(far.y - topFar));
col += vec3(1.00, 0.50, 0.22) * (1.0 - smoothstep(0.0, 0.012, topFar - far.y)) * step(far.y, topFar) * step(0.02, hFar) * 0.30;

// ── a line of poles across the far ground, wires hanging from one to the next ──
{
  float span = 0.46;
  float u = (far.x - 0.11) / span;
  float cell = floor(u + 0.5);
  float px = (u - cell) * span;
  float hgt = 0.135 + 0.02 * hash11(cell * 9.1 + 1.0);
  float lean = (hash11(cell * 6.1 + 9.0) - 0.5) * 0.3;
  vec2 s = vec2(px, far.y + 0.615);
  vec2 post = s - vec2(lean * s.y, 0.0);
  float pole = sdTapered(post, vec2(0.0, 0.0), vec2(0.0, hgt), 0.0050, 0.0040);
  pole = min(pole, sdBox(post - vec2(0.0, hgt - 0.016), vec2(0.022, 0.0026)));
  // Each wire runs from the top of one pole to the top of the next, hanging in a curve between.
  float t = px / span + 0.5;
  float from = mix(0.135 + 0.02 * hash11((cell - 1.0) * 9.1 + 1.0), hgt, step(0.0, px));
  float to = mix(hgt, 0.135 + 0.02 * hash11((cell + 1.0) * 9.1 + 1.0), step(0.0, px));
  float top = mix(from, to, t) - 0.034 * 4.0 * t * (1.0 - t);
  float sway = sin(uTime * 0.9 + far.x * 9.0) * 0.0012;
  float wires = min(abs(s.y - top + sway) - 0.0034, abs(s.y - top - 0.030 + sway) - 0.0030);
  col = mix(col, vec3(0.105, 0.055, 0.050), fill(min(pole, wires)) * 0.92);
}

// ── the haze along the horizon: dust in the air, lit from behind where the sun is ──
float footMid = -0.565;
col += vec3(0.85, 0.36, 0.13) * exp(-abs(mid.y - (footMid + 0.04)) * 9.0) * exp(-abs(mid.x - sunP.x) * 0.5) * 0.26 * lift;

// ── the near range: darker, lower, in front of the haze ──
float hMid = skyline(mid.x, 5.6, 40.0);
float topMid = footMid + hMid;
col = mix(col, mix(vec3(0.15, 0.065, 0.075), vec3(0.30, 0.13, 0.12), smoothstep(0.20, 0.0, mid.y - footMid)), fill(mid.y - topMid));
col += vec3(0.95, 0.45, 0.20) * (1.0 - smoothstep(0.0, 0.010, topMid - mid.y)) * step(mid.y, topMid) * step(0.02, hMid) * 0.28;

// ── the ground: cracked mud, its plates shrinking towards the horizon ──
// Its far edge is not a ruled line: it wanders a little, as the shore of a dried lake does.
float shore = wobble(mid, groundY - 0.006, 0.012, 7.0);
float into = shore - mid.y;
float onGround = fill(-into);
vec3 earth = mix(vec3(0.32, 0.14, 0.09), vec3(0.155, 0.078, 0.064), smoothstep(0.0, 0.55, into));
earth *= 0.92 + 0.16 * vnoise(mid * vec2(30.0, 60.0));
if (into > 0.0) {
  // On the ground's plane: a plate's place is where it lies across the land over how far off it is.
  float z = into + 0.055;
  vec2 plane = vec2(mid.x * 4.0 / z, 3.1 / z);
  vec2 coarse = mudCracks(plane);
  vec2 fine = mudCracks(plane * 2.6 + 5.0);
  float far0 = smoothstep(0.055, 0.11, into);
  float near0 = smoothstep(0.16, 0.30, into);
  float crack = (1.0 - smoothstep(0.045, 0.045 + max(fwidth(coarse.x), 0.02), coarse.x)) * far0;
  crack = max(crack, (1.0 - smoothstep(0.06, 0.06 + max(fwidth(fine.x), 0.02), fine.x)) * near0 * 0.8);
  // The plates do not all lie the same way: each takes its own share of the sky's light.
  earth *= 0.86 + 0.28 * mix(coarse.y, fine.y, near0 * 0.5);
  earth *= 1.0 - 0.62 * crack;
  earth += vec3(0.42, 0.20, 0.10) * crack * smoothstep(0.0, 0.5, into) * 0.25;
}
col = mix(col, earth, onGround);
// The sun's light lying on the ground under it, and dust moving along the ground.
col += vec3(0.55, 0.22, 0.08) * exp(-length((mid - vec2(sunP.x, groundY)) * vec2(1.1, 4.0))) * onGround * room * 0.30 * lift;
float wisp = vnoise(vec2(mid.x * 4.5 - uTime * 0.42, mid.y * 34.0 + 2.0));
float wisp2 = uDetail > 0.5 ? vnoise(vec2(mid.x * 10.0 - uTime * 0.7, mid.y * 60.0 + 7.0)) : 0.5;
col += vec3(0.62, 0.32, 0.16) * smoothstep(0.60, 0.86, wisp * 0.65 + wisp2 * 0.35)
  * exp(-abs(mid.y - (groundY - 0.01)) * 15.0) * 0.34 * lift;

// ── the bus that never came back: nose down in the sand, one tail lamp still lit ──
// The left column. Its lamp is the one light on the land: red, against all that amber.
{
  float k = clamp(colW * 1.12, 0.5, 1.25);
  float tip = 0.10;
  vec2 at = vec2(-colMid, groundY + 0.012);
  vec2 b = (mat2(cos(tip), sin(tip), -sin(tip), cos(tip)) * (mid - at)) / k;
  float shell = sdRoundBox(b - vec2(0.0, 0.215), vec2(0.31, 0.105), 0.04);
  shell = min(shell, sdBox(b - vec2(0.0, 0.10), vec2(0.29, 0.022)));
  float wheels = min(sdCircle(b - vec2(-0.195, 0.052), 0.052), sdCircle(b - vec2(0.20, 0.044), 0.052));
  float lampD = length(b - vec2(-0.294, 0.283));
  float headD = length(b - vec2(0.300, 0.150));
  float rust = smoothstep(0.50, 0.72, vnoise(b * 9.0 + 4.0) * 0.55 + vnoise(vec2(b.x * 34.0, b.y * 5.0 + 2.0)) * 0.45);
  vec3 paint = mix(vec3(0.19, 0.32, 0.32), vec3(0.31, 0.44, 0.42), smoothstep(0.11, 0.32, b.y));
  paint = mix(paint, vec3(0.45, 0.20, 0.09), rust * 0.85);
  // The last of the sun along its roof, and its own lamp bleeding red over the paint about it.
  paint += vec3(0.9, 0.42, 0.18) * (1.0 - smoothstep(0.0, 0.010, -shell)) * step(shell, 0.0) * smoothstep(0.26, 0.31, b.y) * 0.5;
  paint += vec3(0.95, 0.14, 0.05) * exp(-lampD * 12.0) * 0.6;
  col = mix(col, paint, fill(shell) * room);
  col = mix(col, vec3(0.62, 0.60, 0.52) * (1.0 - 0.6 * rust), fill(sdBox(b - vec2(0.0, 0.172), vec2(0.31, 0.010))) * room);
  float win = 1e5;
  for (int i = 0; i < 5; i++) {
    win = min(win, sdRoundBox(b - vec2(-0.235 + float(i) * 0.102, 0.264), vec2(0.043, 0.030), 0.008));
  }
  win = min(win, sdRoundBox(b - vec2(0.256, 0.222), vec2(0.027, 0.072), 0.008));
  col = mix(col, mix(vec3(0.075, 0.045, 0.05), vec3(0.46, 0.22, 0.17), smoothstep(0.234, 0.296, b.y)), fill(win) * room);
  col = mix(col, vec3(0.055, 0.045, 0.045), fill(wheels) * room);
  // Both lamps in their housings; the one at the back is still on.
  col = mix(col, vec3(0.12, 0.06, 0.055), (fill(lampD - 0.026) + fill(headD - 0.024)) * room);
  col = mix(col, vec3(0.30, 0.24, 0.20), fill(headD - 0.017) * room);
  float lit = 0.86 + 0.14 * sin(uTime * 2.2);
  col += vec3(1.9, 0.24, 0.07) * (1.0 - smoothstep(0.013, 0.016, lampD)) * lit * room * lift;
  col += vec3(1.3, 0.18, 0.05) * exp(-lampD * 15.0) * 0.8 * room * lift;
  col += vec3(0.8, 0.11, 0.03) * exp(-lampD * 4.5) * 0.28 * room * lift;
  // Sand drifted over both wheels.
  mat2 tipBack = mat2(cos(tip), -sin(tip), sin(tip), cos(tip));
  vec2 rearAt = at + k * (tipBack * vec2(-0.195, 0.0));
  vec2 frontAt = at + k * (tipBack * vec2(0.20, 0.0));
  float mound = min(
    sdEllipse(mid - rearAt + vec2(0.0, -0.014 * k), vec2(0.085 * k, 0.022 * k)),
    sdEllipse(mid - frontAt + vec2(0.0, -0.016 * k), vec2(0.085 * k, 0.026 * k))
  );
  col = mix(col, vec3(0.20, 0.10, 0.065), fill(mound) * room);
}

// ── the wind pump, still turning: a braced tower and a many-sailed wheel, over the sun ──
// The right column. The wheel goes down after the sun, so it is a silhouette against the disc as
// it goes round. The pump is as tall as the column is wide, and no taller than the room between
// the HUD's panel above it and the ground below, so the whole wheel always shows.
{
  float k = min(clamp(colW * 1.12, 0.5, 1.25), (panelY - 0.03 - groundY) / 0.645);
  vec2 pump = windPump((mid - vec2(colMid, groundY + 0.01)) / k, uTime * 0.5);
  col = mix(col, vec3(0.10, 0.052, 0.050), fill(pump.x) * room);
  col = mix(col, vec3(0.13, 0.07, 0.06), fill(pump.y) * room);
}

// ── rocks lying about the near ground, lit along their tops ──
for (int i = 0; i < 6; i++) {
  if (uDetail < 0.5 && i >= 3) break;
  float fi = float(i);
  float side = mod(fi, 2.0) < 1.0 ? -1.0 : 1.0;
  float row = floor(fi * 0.5);
  float reach = 0.03 + 0.035 * hash11(fi + 3.0) + row * 0.02;
  vec2 q = mid - vec2(side * (0.90 + row * 0.55 + hash11(fi + 31.0) * 0.2), -1.08 - row * 0.4 - hash11(fi + 7.0) * 0.12);
  if (abs(q.x) < reach * 1.8 && q.y > -reach * 1.5 && q.y < reach * 1.5) {
    float rock = fill(sdEllipse(q, vec2(reach * 1.4, reach * 0.8)));
    col = mix(col, vec3(0.085, 0.05, 0.045) * (0.8 + 0.5 * hash11(fi + 11.0)), rock);
    col += vec3(0.55, 0.28, 0.13) * rock * smoothstep(0.2, 0.9, -q.y / reach) * 0.35;
  }
}

// ── dry grass along the way: small on the far ground, larger towards the window's foot ──
// In pairs, one either side; each row further forward and coarser than the last. The first two
// rows stand on the far ground beside the arena; from the third on they are below it.
for (int i = 0; i < 12; i++) {
  if (uDetail < 0.5 && i >= 8) break;
  float fi = float(i);
  float side = mod(fi, 2.0) < 1.0 ? -1.0 : 1.0;
  float row = floor(fi * 0.5);
  float size = 0.04 + row * 0.026;
  float across = mix(0.88 + hash11(fi + 5.0) * 0.35, 0.25 + hash11(fi + 5.0) * (ext.x - 0.3), step(1.5, row));
  vec2 root = vec2(side * across, -0.705 - row * 0.16 - hash11(fi + 13.0) * 0.05);
  vec2 s = mid - root;
  if (abs(s.x) < size * 1.3 && s.y > -0.01 && s.y < size * 1.15) {
    // Straw, dark at the root and lit at the tips where the low sun comes through it.
    vec3 straw = mix(vec3(0.30, 0.20, 0.085), vec3(0.95, 0.70, 0.36), smoothstep(0.0, size, s.y));
    col = mix(col, straw, fill(grassTuft(s, vec2(0.0), size, fi * 3.7, uDetail)));
  }
}
// Two big ones right at the window's near corners, in the layer that moves most.
for (int i = 0; i < 2; i++) {
  float side = i == 0 ? -1.0 : 1.0;
  float size = 0.22;
  vec2 s = near - vec2(side * (ext.x - 0.02), -ext.y + 0.004);
  if (abs(s.x) < size * 1.3 && s.y > -0.01 && s.y < size * 1.15) {
    vec3 straw = mix(vec3(0.26, 0.17, 0.07), vec3(1.00, 0.74, 0.38), smoothstep(0.0, size, s.y));
    col = mix(col, straw, fill(grassTuft(s, vec2(0.0), size, 60.0 + float(i) * 9.0, uDetail)));
  }
}

// ── the edges of the view fall away into the dark ──
col *= 1.0 - 0.28 * smoothstep(0.7, 2.2, length(a * vec2(0.5, 0.8)));
`,
  },
  effects: {
    ambient: [
      {
        // Dust in the air, making for the right with everything else the wind carries.
        kind: 'mote',
        count: [10, 18, 28],
        colors: [0xe0b98a, 0xffd9a0],
        drift: [3, 9],
        wind: [16, 40],
        sway: 6,
        size: [1.2, 2.6],
        spin: [0, 0],
      },
      {
        // Straw torn off the grass and rolled along.
        kind: 'leaf',
        count: [3, 6, 9],
        colors: [0xf0d696, 0xffe9b0, 0xd8b26a],
        drift: [46, 90],
        wind: [70, 150],
        sway: 26,
        size: [4, 7],
        spin: [3, 7],
      },
      {
        // A tumbleweed or two, hopping along the ground in front of the arena's foot.
        kind: 'tumbleweed',
        count: [1, 1, 2],
        colors: [0xc59a58, 0xa8834a],
        drift: [170, 300],
        wind: [70, 150],
        sway: 0,
        size: [14, 24],
        spin: [0, 0],
      },
    ],
    paddleTrail: {
      kind: PK_DUST,
      count: 1,
      color: 0xdcb884,
      speed: [10, 50],
      life: [0.7, 1.2],
      size: [7, 20],
      spread: 1.1,
      offset: [-10, 10, -10, 0],
      grav: -14,
      drag: 1.8,
      rotV: 0.7,
      alpha: 0.6,
    },
    paddleSpark: {
      burst: {
        // The gear throws a spark now and then where it turns.
        kind: PK_FIRE,
        count: 1,
        color: 0xffb45a,
        speed: [30, 110],
        life: [0.35, 0.7],
        size: [2.6, 1],
        drag: 1.4,
        grav: 220,
        intensity: 2.2,
      },
      chance: 0.22,
    },
    paddleIdle: {
      burst: {
        // At rest it only smoulders: an ember drifting up off it.
        kind: PK_FIRE,
        count: 1,
        color: 0xffa04a,
        speed: [8, 30],
        life: [0.9, 1.6],
        size: [2.6, 0.8],
        drag: 1.2,
        grav: -26,
        intensity: 1.8,
      },
      every: 2.6,
    },
    ballTrail: {
      // Sparks, scattered: not a dotted line.
      kind: PK_FIRE,
      count: 1,
      color: 0xff8a2a,
      speed: [30, 130],
      life: [0.25, 0.6],
      size: [3.2, 1],
      drag: 2.4,
      grav: 90,
      intensity: 2.4,
      stride: 30,
    },
    paddleHit: [
      {
        kind: PK_DUST,
        count: 6,
        color: 0xdcb884,
        speed: [60, 200],
        life: [0.5, 1.0],
        size: [8, 26],
        spread: 1.3,
        offset: [-22, 22, -6, 2],
        grav: -10,
        drag: 3.0,
        rotV: 0.8,
        alpha: 0.6,
      },
      {
        // Flakes of rust knocked off the beam.
        kind: PK_SHARD,
        count: 7,
        color: 0xd2632b,
        speed: [140, 360],
        life: [0.5, 0.9],
        size: [7, 2.5],
        spread: 1.2,
        offset: [-16, 16, -8, 0],
        grav: 520,
        drag: 1.6,
        rotV: 14,
      },
      {
        kind: PK_RING,
        count: 1,
        color: 0xf5a93f,
        speed: [0, 0],
        life: [0.34, 0.34],
        size: [12, 12],
        reach: 132,
        alpha: 0.8,
      },
      {
        kind: PK_FIRE,
        count: 6,
        color: 0xffc070,
        speed: [80, 260],
        life: [0.4, 0.9],
        size: [3, 1],
        spread: Math.PI,
        drag: 2.0,
        intensity: 2.2,
      },
    ],
    bounce: [
      {
        kind: PK_RING,
        count: 1,
        color: 0xd2632b,
        speed: [0, 0],
        life: [0.3, 0.3],
        size: [5, 5],
        reach: 60,
        alpha: 0.75,
      },
      {
        kind: PK_FIRE,
        count: 2,
        color: 0xffb45a,
        speed: [50, 170],
        life: [0.3, 0.7],
        size: [2.8, 1],
        spread: 1.4,
        drag: 2.0,
        intensity: 2.2,
      },
    ],
  },
};
