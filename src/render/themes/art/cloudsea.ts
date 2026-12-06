import { PK_BUBBLE, PK_FIRE, PK_RING } from '../../particles';
import type { ThemeArt } from '../types';

/**
 * 云海遗迹 — a terrace of white marble above a sea of cloud. The light comes from high
 * overhead; tall mounds of cloud stand up out of the sea, and a flock of white wings crosses
 * the sky. On the left a great arbor leans out of the terrace, its crown in gold-green leaf;
 * on the right a colonnade stands among the clouds, one column broken, the beam over the
 * other two broken off.
 *
 * The lie of the land is set by the HUD, not by taste: the right column's stats panel grows
 * downward from the window's top as the run's numbers do, so nothing that has to be seen is
 * placed above a.y -0.30 there; the left column's build panel is short but can grow, so the
 * arbor's crown stops at a.y 0.00. The landmarks' horizon sits at a.y -0.74, below the arena's
 * foot, so their lower halves stand in the sea of cloud that fills the foot of the view.
 *
 * Copy note: the shop's currency wording and the platform's review vocabulary both apply to
 * everything here (see AGENTS.md §2). This source is a string, and strings ship: the comments
 * below are read by the release scanner as surely as any name.
 */
export const CLOUDSEA_ART: ThemeArt<'cloudsea'> = {
  id: 'cloudsea',
  scene: {
    helpers: `
// A standing column of the colonnade: its outline in s, which is measured from its foot on the
// steps. It is h tall and rad wide, a little wider at the foot, with the rings of its base and —
// when whole — the necking ring, the cushion and the square slab of its capital. The second value
// is how far across the shaft the point lies, -1..1, and 0 off it.
vec2 ruinColumn(vec2 s, float h, float rad, float whole) {
  float t = clamp(s.y / h, 0.0, 1.0);
  float wide0 = rad * (1.0 + 0.12 * (1.0 - t));
  float d = sdRoundBox(s - vec2(0.0, h * 0.5), vec2(wide0, h * 0.5), rad * 0.6);
  float across = clamp(s.x / wide0, -1.0, 1.0) * step(abs(s.x), wide0) * step(0.0, s.y) * step(s.y, h);
  // The base: two rings over a square plinth.
  d = min(d, sdRoundBox(s - vec2(0.0, 0.008), vec2(rad * 1.30, 0.007), 0.004));
  d = min(d, sdRoundBox(s - vec2(0.0, 0.021), vec2(rad * 1.16, 0.006), 0.004));
  d = min(d, sdBox(s - vec2(0.0, -0.006), vec2(rad * 1.45, 0.007)));
  if (whole > 0.5) {
    // The capital: a necking ring, a cushion that flares out, and the slab that carries the beam.
    d = min(d, sdBox(s - vec2(0.0, h - 0.012), vec2(rad * 1.10, 0.0035)));
    d = min(d, sdRoundBox(s - vec2(0.0, h + 0.012), vec2(rad * 1.36, 0.014), 0.010));
    d = min(d, sdBox(s - vec2(0.0, h + 0.034), vec2(rad * 1.52, 0.009)));
  }
  return vec2(d, across);
}

// White marble, lit from the left and a little from above: a shaft rounds away into blue shade on
// its right, is fluted, and is streaked where rain has run down it. The stone runs darker than
// the clouds behind it, or the two read as one white.
vec3 marbleOf(vec2 s, float across, float seed) {
  float round0 = sqrt(max(1.0 - across * across, 0.0));
  float shade = 0.52 + 0.48 * round0 - 0.16 * across;
  shade *= 0.95 + 0.05 * abs(fract((across * 0.5 + 0.5) * 10.0) - 0.5) * 2.0;
  vec3 stone = vec3(0.88, 0.89, 0.93) * (0.52 + 0.52 * shade);
  stone *= mix(vec3(0.55, 0.62, 0.82), vec3(1.0), smoothstep(0.35, 1.0, shade));
  stone *= 0.93 + 0.12 * vnoise(vec2(s.x * 70.0 + seed, s.y * 5.0));
  return stone;
}

// The crown of the great arbor, in its own frame (see the body). Twelve masses of leaf, the lowest
// wide and the highest small. The first value is the distance to the nearest of them, its edge
// ragged; the second pair is the direction out of that mass, for the light.
vec3 arborCrown(vec2 s) {  const vec4 LOBES[12] = vec4[12](
    vec4(0.00, 0.60, 0.27, 0.22),
    vec4(-0.10, 0.75, 0.31, 0.27),
    vec4(-0.41, 0.66, 0.25, 0.22),
    vec4(0.27, 0.70, 0.27, 0.24),
    vec4(-0.27, 0.90, 0.23, 0.20),
    vec4(0.07, 0.95, 0.23, 0.20),
    vec4(0.41, 0.82, 0.18, 0.16),
    vec4(-0.51, 0.80, 0.17, 0.15),
    vec4(-0.31, 1.05, 0.14, 0.12),
    vec4(0.23, 1.06, 0.13, 0.11),
    vec4(0.53, 0.70, 0.12, 0.11),
    vec4(-0.59, 0.62, 0.11, 0.10)
  );
  float d = 1e5;
  vec2 out0 = vec2(0.0, 1.0);
  for (int i = 0; i < 12; i++) {
    vec4 lobe = LOBES[i];
    vec2 q = (s - lobe.xy) / lobe.zw;
    float di = (length(q) - 1.0) * min(lobe.z, lobe.w);
    if (di < d) {
      d = di;
      vec2 g = q / lobe.zw;
      out0 = g / max(length(g), 1e-5);
    }
  }
  // A rim of leaf, not an ellipse.
  d += (vnoise(s * 34.0 + 7.0) - 0.5) * 0.030;
  return vec3(d, out0);
}
`,
    body: `
// ── the lie of the land ──
// How much of a column stands beside the arena. The landmarks live in the columns once each is a
// quarter of the field's height wide, and not before: at a lesser width there is no room for them.
float colW = max(ext.x - 0.75, 0.0);
float colMid = (ext.x + 0.75) * 0.5;
float room = smoothstep(0.17, 0.28, colW);
// Where the sea of cloud meets the sky, and where the terrace of stone begins: the terrace sits
// below the arena's foot, so what stands on it rises out of the cloud sea at the foot of the view.
float seaHorizon = -0.30;
float terraceY = -0.74;

// ── the sky, high and clear: cobalt overhead, paling to a grey-warm band along the cloud line ──
float skyT = smoothstep(seaHorizon - 0.05, ext.y + 0.25, a.y);
col = mix(vec3(0.62, 0.66, 0.68), vec3(0.16, 0.40, 0.80), smoothstep(0.0, 0.30, skyT));
col = mix(col, vec3(0.05, 0.20, 0.60), smoothstep(0.30, 1.0, skyT));

// ── the light, high and a touch right of centre, and its rays coming down through the air ──
vec2 sunP = vec2(0.12, ext.y + 0.30);
float md = length((far - sunP) * vec2(1.0, 0.85));
col += vec3(1.0, 0.93, 0.76) * exp(-md * 2.2) * 0.55 * lift;
col += vec3(0.90, 0.80, 0.60) * exp(-md * 0.8) * 0.22 * lift;
// The disc itself, bright enough that the tone mapping leaves it white.
col += vec3(1.0, 0.95, 0.82) * exp(-md * 9.0) * 1.5 * lift;
if (uDetail > 0.5) {
  float bearing = atan(mid.x - sunP.x, sunP.y - mid.y);
  float fan = pow(0.5 + 0.5 * sin(bearing * 24.0 + vnoise(vec2(bearing * 5.0, uTime * 0.05)) * 3.0), 7.0);
  col += vec3(1.0, 0.92, 0.72) * fan * exp(-length(mid - sunP) * 0.9) * 0.22 * lift;
}

// ── threads of high cloud: thin wisps drawn along their length, coming on slowly ──
if (uDetail > 0.5) {
  vec2 cw = vec2(far.x * 1.1 - uTime * 0.004, far.y * 20.0);
  float thread = vnoise(cw + vec2(vnoise(cw * 0.23 + 9.0) * 0.9, 0.0));
  float band = (1.0 - smoothstep(0.012, 0.030, abs(thread - 0.62))) * smoothstep(seaHorizon + 0.10, seaHorizon + 0.45, far.y) * (1.0 - smoothstep(0.85, 1.30, far.y));
  col = mix(col, vec3(1.02, 1.00, 0.97), band * 0.50);
}

// ── a flock crossing far off: white wings that beat, wheeling together ──
float span = ext.x * 2.0 + 0.8;
for (int i = 0; i < 8; i++) {
  if (uDetail < 0.5 && i >= 4) break;
  float fi = float(i);
  float ph = uTime * (0.020 + 0.006 * fract(fi * 0.618)) + fi * 0.37;
  vec2 f = vec2(
    mod(ph, span) - ext.x - 0.4,
    0.34 + 0.22 * fract(fi * 0.754) - 0.16 * ph / span + 0.04 * sin(uTime * 0.7 + fi)
  );
  vec2 q = far - f;
  float flap = 0.5 + 0.5 * sin(uTime * 6.0 + fi * 1.9);
  float wing = min(
    sdSegment(q, vec2(0.0, 0.0), vec2(-0.013, 0.004 + 0.008 * flap)) - 0.0022,
    sdSegment(q, vec2(0.0, 0.0), vec2(0.013, 0.004 + 0.008 * flap)) - 0.0022
  );
  col = mix(col, vec3(1.05, 1.04, 1.00), fill(wing) * 0.85);
}

// ── the sea of cloud, from its horizon down: mounds that shrink towards it, lit from above and
// towards the light ──
// On the sea's plane a mound's place is where it lies across the sea over how far off it is, so
// the mounds crowd together and shrink as they recede. The texture thins out at the horizon, where
// the sea is one bright haze.
float depth = seaHorizon - far.y;
if (depth > -0.02) {
  float z = depth + 0.05;
  vec2 plane = vec2(far.x * 1.6 / z, 0.55 / z) + vec2(uTime * 0.010, 0.0);
  float n = uDetail > 0.5 ? fbm(plane + 3.0) : vnoise(plane * 0.6 + 3.0) * 0.7 + 0.15;
  float m = uDetail > 0.5 ? fbm(plane + 2.6) : vnoise(plane * 0.6 + 2.74) * 0.7 + 0.15;
  float lit = clamp(0.55 + (n - m) * 4.0 + (n - 0.5) * 1.2, 0.0, 1.0);
  vec3 sea = mix(vec3(0.42, 0.48, 0.62), vec3(1.26, 1.18, 1.00), lit) * lift;
  float thin = smoothstep(0.0, 0.09, depth);
  sea = mix(vec3(0.98, 0.95, 0.88) * lift, sea, thin);
  // On from the horizon down: fill() reads a distance that is negative inside, so it is taken away from one.
  col = mix(col, sea, (1.0 - fill(depth)) * mix(0.6, 1.0, thin));
}
// The haze along the horizon, where the sea and the sky are one colour.
col += vec3(1.0, 0.95, 0.82) * exp(-abs(far.y - seaHorizon) * 10.0) * 0.30 * lift;

// ── the near banks: tall mounds standing up out of the sea, lit on top, blue in their bellies ──
{
  vec2 b = mid;
  b.x -= uTime * 0.006;
  float d = 0.0;
  float up = 0.0;
  // (centre x, centre y, reach across, reach up): a chain of them along the sea's horizon,
  // tallest at the window's edges and lowest behind the field.
  const vec4 MOUNDS[9] = vec4[9](
    vec4(-1.66, -0.56, 0.34, 0.26),
    vec4(-1.14, -0.62, 0.30, 0.21),
    vec4(-0.80, -0.66, 0.22, 0.14),
    vec4(1.72, -0.57, 0.32, 0.25),
    vec4(1.20, -0.64, 0.34, 0.20),
    vec4(0.86, -0.67, 0.20, 0.13),
    vec4(0.02, -0.69, 0.50, 0.12),
    vec4(-0.34, -0.66, 0.30, 0.14),
    vec4(0.38, -0.66, 0.28, 0.14)
  );
  for (int i = 0; i < 9; i++) {
    if (uDetail < 0.5 && i >= 6) break;
    vec4 mound = MOUNDS[i];
    vec2 q = (b - mound.xy) / mound.zw;
    float di = 1.0 - length(q);
    if (di > d) {
      d = di;
      up = clamp(q.y * 0.5 + 0.5, 0.0, 1.0);
    }
  }
  float edge = d + (vnoise(b * vec2(9.0, 7.0) + uTime * 0.02) - 0.5) * 0.26;
  float bank = smoothstep(0.0, 0.12, edge) * smoothstep(-0.86, -0.66, b.y);
  float billow = vnoise(b * vec2(15.0, 11.0) + vec2(uTime * 0.03, 0.0));
  float lit = clamp(up * 1.25 + (billow - 0.5) * 0.5 + 0.10, 0.0, 1.0);
  vec3 cloud = mix(vec3(0.50, 0.56, 0.72), vec3(1.30, 1.24, 1.12), pow(lit, 1.3)) * lift;
  // A warm rim where the light is, on the mounds' sunlit side.
  cloud += vec3(0.16, 0.08, 0.0) * lit * smoothstep(0.2, 0.9, (far.x - sunP.x) * -1.0 + 0.5) * lift;
  col = mix(col, cloud, bank * 0.95);
}

// ── the terrace of white stone the landmarks stand on, one either side of the field ──
// It lies below the terrace line: fill() of a distance that runs negative downwards.
float onTerrace = fill(mid.y - terraceY) * smoothstep(0.75, 0.80, abs(mid.x)) * room;
if (onTerrace > 0.001) {
  float into = terraceY - mid.y;
  // Paving in rows, the rows deeper the nearer they are, each stone its own shade of white.
  float rowPos = pow(into * 3.2, 0.75);
  float row = floor(rowPos * 1.8);
  float rowF = fract(rowPos * 1.8);
  float jointY = 1.0 - smoothstep(0.0, 0.07, min(rowF, 1.0 - rowF));
  float colPos = mid.x * 9.0 + hash11(row * 3.7 + sign(mid.x)) * 0.8;
  float jointX = 1.0 - smoothstep(0.90, 0.97, abs(fract(colPos) - 0.5) * 2.0);
  float tone = 0.90 + 0.10 * hash11(row * 17.3 + floor(colPos) * 5.1);
  vec3 pave = vec3(0.88, 0.89, 0.93) * tone * (0.96 + 0.06 * vnoise(mid * vec2(40.0, 30.0)));
  pave = mix(pave, vec3(0.42, 0.47, 0.60), max(jointY, jointX * smoothstep(0.03, 0.08, into)) * 0.55);
  // The light from overhead lying on the floor, falling off towards the window's foot.
  pave *= 1.0 - 0.20 * smoothstep(0.0, 0.42, into);
  col = mix(col, pave * lift, onTerrace);
  // The terrace's back edge: a pale curb over the sea.
  col += vec3(1.0, 0.97, 0.90) * fill(abs(mid.y - terraceY) - 0.0045) * smoothstep(0.75, 0.80, abs(mid.x)) * room * 0.35 * lift;
}

// ── the great arbor, left: a leaning trunk, boughs that spread, and a crown in leaf ──
// Its crown stops at a.y 0.00, under the build panel at its fullest; its base sits on the terrace.
{
  float k = clamp(colW * 0.9, 0.42, 1.0);
  vec2 t = (mid - vec2(-colMid, terraceY + 0.008)) / k;
  // The shadow it lays on the terrace.
  col *= 1.0 - 0.30 * exp(-length((t - vec2(0.05, 0.0)) * vec2(5.0, 11.0))) * room;
  if (room > 0.001 && t.x > -0.95 && t.x < 0.95 && t.y > -0.02 && t.y < 1.15) {
    float bark = vnoise(vec2(t.x * 46.0, t.y * 3.0));
    vec3 wood = vec3(0.26, 0.20, 0.15) * (0.78 + 0.44 * bark);
    // Lit from the upper right, where the light is.
    wood += vec3(0.95, 0.85, 0.58) * smoothstep(-0.03, 0.06, t.x + 0.05 - t.y * 0.09) * 0.45;
    float d = sdTapered(t, vec2(0.0, -0.02), vec2(-0.05, 0.42), 0.060, 0.040);
    d = min(d, sdTapered(t, vec2(-0.05, 0.38), vec2(-0.36, 0.62), 0.030, 0.012));
    d = min(d, sdTapered(t, vec2(-0.04, 0.41), vec2(0.28, 0.68), 0.030, 0.012));
    d = min(d, sdTapered(t, vec2(-0.05, 0.44), vec2(-0.10, 0.76), 0.028, 0.012));
    if (uDetail > 0.5) {
      d = min(d, sdTapered(t, vec2(-0.36, 0.62), vec2(-0.50, 0.78), 0.013, 0.006));
      d = min(d, sdTapered(t, vec2(0.28, 0.68), vec2(0.44, 0.83), 0.013, 0.006));
    }
    // Roots spreading at the foot.
    d = min(d, sdTapered(t, vec2(-0.02, 0.04), vec2(-0.16, -0.005), 0.030, 0.010));
    d = min(d, sdTapered(t, vec2(0.02, 0.04), vec2(0.17, -0.005), 0.030, 0.010));
    col = mix(col, wood, fill(d) * room);
    // The crown: deep green in its shade, gold where the light takes a mass whole.
    vec3 crown = arborCrown(t);
    float lit = clamp(dot(crown.xy, vec2(0.42, 0.91)) * 0.5 + 0.5, 0.0, 1.0);
    lit = clamp(lit + 0.24 * (1.0 - smoothstep(-0.22, 0.0, crown.x)), 0.0, 1.0);
    lit = clamp(lit + 0.26 * smoothstep(0.12, 0.48, -crown.x), 0.0, 1.0);
    vec3 leaf = mix(vec3(0.16, 0.34, 0.16), vec3(1.05, 0.80, 0.25), pow(lit, 1.5));
    float leaves = vnoise(t * 44.0) * 0.65 + vnoise(t * 97.0 + 5.0) * 0.35;
    leaf *= 0.78 + 0.40 * leaves;
    // A few leaves catch the light and hold it: round dots, each a soft disc.
    vec2 cell = floor(t * 80.0) + 0.5;
    float glint = (1.0 - smoothstep(0.0, 0.16, length(t * 80.0 - cell))) * step(0.972, hash21(cell));
    leaf += vec3(1.2, 1.05, 0.6) * glint * 0.9 * lift;
    col = mix(col, leaf, fill(crown.x) * room * 0.94);
  }
}

// ── the colonnade, right: white columns on their steps, one broken, the beam broken over two ──
// The whole order keeps inside the right column and below a.y -0.29, under the stats panel at its
// fullest; its steps run down from the sea's horizon onto the terrace.
{
  float k = clamp(colW * 0.9, 0.42, 1.0);
  vec2 r = (mid - vec2(colMid, terraceY + 0.008)) / k;
  if (room > 0.001 && abs(r.x) < 0.52 && r.y > -0.03 && r.y < 0.62) {
    // Three steps: the tread catches the light, the riser under it is in shade.
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float top = 0.012 + fi * 0.023;
      float stepD = sdBox(r - vec2(0.0, top - 0.0115), vec2(0.46 - fi * 0.03, 0.0115));
      vec3 stone = vec3(0.86, 0.87, 0.91) * (1.0 - 0.05 * fi);
      float tread = 1.0 - smoothstep(0.0, 0.007, top - r.y);
      stone = mix(stone * vec3(0.55, 0.60, 0.74), vec3(1.04, 1.03, 1.0), tread);
      stone *= 0.92 + 0.12 * vnoise(vec2(r.x * 50.0, r.y * 20.0));
      col = mix(col, stone * lift, fill(stepD) * room);
    }
    // Four columns: the first lost its top, the last is a stump, the two between carry the beam.
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float cx = (fi - 1.5) * 0.19;
      float hgt = fi == 0.0 ? 0.20 : (fi == 3.0 ? 0.10 : 0.26);
      vec2 c = ruinColumn(r - vec2(cx, 0.068), hgt, 0.030, (fi == 1.0 || fi == 2.0) ? 1.0 : 0.0);
      float d = c.x;
      if (fi == 0.0) {
        // Its break is jagged.
        float jag = (hash21(vec2(floor((r.x - cx) * 150.0), 2.0)) - 0.5) * 0.04;
        d = max(d, r.y - (0.068 + hgt + jag));
      }
      if (fi == 3.0) {
        float jag = (hash21(vec2(floor((r.x - cx) * 150.0), 5.0)) - 0.5) * 0.03;
        d = max(d, r.y - (0.068 + hgt + jag));
      }
      col = mix(col, marbleOf(r - vec2(cx, 0.068), c.y, fi * 3.0) * lift, fill(d) * room);
      // The shadow each lays to its right, away from the light.
      col *= 1.0 - 0.12 * exp(-length((r - vec2(cx + 0.045, 0.0)) * vec2(9.0, 30.0))) * room;
    }
    // The beam over the two whole columns: three fasciae, broken off past the second.
    {
      vec2 b = r - vec2(0.0, 0.068 + 0.26 + 0.026);
      float end = 0.19 + (vnoise(vec2(r.y * 60.0, 3.0)) - 0.5) * 0.05;
      float beam = sdBox(b, vec2(0.30, 0.009));
      beam = min(beam, sdBox(b - vec2(0.0, 0.016), vec2(0.30, 0.007)));
      beam = min(beam, sdBox(b - vec2(0.0, 0.029), vec2(0.30, 0.006)));
      beam = max(beam, max(-0.14 - r.x, r.x - end));
      vec3 stone = vec3(0.90, 0.91, 0.95) * (0.86 + 0.16 * smoothstep(-0.009, 0.035, b.y));
      stone *= 0.92 + 0.10 * vnoise(vec2(r.x * 30.0, r.y * 40.0));
      col = mix(col, stone * lift, fill(beam) * room);
      // A line of gold along its top, and the shadow it throws on what is under it.
      col += vec3(0.95, 0.78, 0.34) * fill(abs(b.y - 0.035) - 0.0022) * step(-0.14, r.x) * step(r.x, end) * room * lift;
    }
    // A drum fallen on the lower step, and a piece of a capital beside it.
    vec2 f = mat2(0.94, -0.34, 0.34, 0.94) * (r - vec2(-0.37, 0.030));
    float drum = sdRoundBox(f, vec2(0.050, 0.023), 0.019);
    float chunk = sdRoundBox(r - vec2(0.37, 0.036), vec2(0.038, 0.020), 0.008);
    vec3 fallen = vec3(0.90, 0.91, 0.95) * (0.80 + 0.26 * smoothstep(-0.02, 0.02, f.y));
    fallen = mix(fallen, vec3(0.58, 0.62, 0.76) * 0.9, smoothstep(-0.02, 0.0, -(r.y - 0.036)) * 0.4);
    col = mix(col, fallen * lift, fill(min(drum, chunk)) * room);
  }
}

// ── veils of cloud creeping over the terrace's foot and across the window's ──
{
  vec2 ww = vec2(near.x * 1.8 - uTime * 0.045, near.y * 14.0);
  float wisp = smoothstep(0.60, 0.86, vnoise(ww + 1.0) * 0.6 + vnoise(ww * 2.3 + vec2(uTime * 0.03, 0.0)) * 0.4);
  col = mix(col, vec3(1.05, 1.04, 1.02) * lift, wisp * (1.0 - smoothstep(-0.90, -0.78, near.y)) * 0.55);
}

// ── the edges of the view fall away ──
col *= 1.0 - 0.22 * smoothstep(0.8, 2.3, length(a * vec2(0.5, 0.8)));
`,
  },
  effects: {
    ambient: [
      {
        // Leaves off the great arbor, gold in the light.
        kind: 'leaf',
        count: [4, 8, 12],
        colors: [0xf6d98e, 0xffe9a8, 0xd8b45e, 0xfff3c8],
        drift: [16, 30],
        wind: [14, 36],
        sway: 22,
        size: [6, 10],
        spin: [1.2, 3.2],
      },
      {
        // The light overhead, come down as motes.
        kind: 'firefly',
        count: [7, 12, 18],
        colors: [0xfff1c2, 0xffe09a],
        drift: [3, 8],
        wind: [-4, 4],
        sway: 14,
        size: [2, 3.6],
        spin: [0, 0],
      },
      {
        // Dust with the thin film of a soap bubble in it.
        kind: 'mote',
        count: [8, 14, 22],
        colors: [0xdfe8ff, 0xe6fff2, 0xffe6ee],
        drift: [2, 6],
        wind: [-4, 4],
        sway: 6,
        size: [1.2, 2.4],
        spin: [0, 0],
      },
    ],
    paddleTrail: {
      kind: PK_BUBBLE,
      count: 1,
      color: 0xe3e0ff,
      speed: [10, 50],
      life: [0.5, 0.9],
      size: [2.4, 4],
      offset: [-10, 10, -10, 0],
      grav: -60,
      drag: 2.0,
      alpha: 0.8,
    },
    paddleSpark: {
      burst: {
        kind: PK_FIRE,
        count: 1,
        color: 0xfff1c2,
        speed: [8, 30],
        life: [0.6, 1.1],
        size: [3, 1.2],
        drag: 1.6,
        intensity: 1.6,
      },
      chance: 0.3,
    },
    ballTrail: {
      kind: PK_BUBBLE,
      count: 1,
      color: 0xe9e4ff,
      speed: [10, 50],
      life: [0.5, 0.95],
      size: [2.4, 3.8],
      grav: -70,
      drag: 2.0,
      alpha: 0.8,
      stride: 48,
    },
    paddleHit: [
      {
        kind: PK_RING,
        count: 1,
        color: 0xf6d98e,
        speed: [0, 0],
        life: [0.36, 0.36],
        size: [14, 14],
        reach: 132,
        alpha: 0.8,
      },
      {
        kind: PK_BUBBLE,
        count: 6,
        color: 0xdfe6ff,
        speed: [80, 260],
        life: [0.5, 1.0],
        size: [2.4, 4.4],
        spread: 1.2,
        offset: [-16, 16, -8, 0],
        grav: -150,
        drag: 2.2,
      },
      {
        kind: PK_FIRE,
        count: 5,
        color: 0xfff1c2,
        speed: [60, 200],
        life: [0.5, 1.0],
        size: [3.2, 1],
        spread: Math.PI,
        drag: 2.0,
        intensity: 1.8,
      },
    ],
    bounce: [
      {
        kind: PK_RING,
        count: 1,
        color: 0x8fb0ee,
        speed: [0, 0],
        life: [0.3, 0.3],
        size: [6, 6],
        reach: 62,
        alpha: 0.75,
      },
      {
        kind: PK_BUBBLE,
        count: 2,
        color: 0xe9e4ff,
        speed: [30, 120],
        life: [0.4, 0.8],
        size: [2.2, 3.6],
        spread: 1.4,
        grav: -80,
        drag: 2.2,
      },
    ],
  },
};
