import { PK_FIRE, PK_RING, PK_SHARD } from '../../particles';
import type { ThemeArt } from '../types';

/**
 * SNOWLIGHT — a night of snow under an aurora. The sky is indigo, going teal towards a horizon
 * lit by the snow, with stars that twinkle and two curtains of aurora hanging in it and turning
 * slowly; once in a while a falling star crosses it. A range of mountains stands under snow at
 * the back, a row of small spruces along its foot, some with one warm lamp on them, and a drift
 * of snow runs from there to the bottom of the view, glinting. In the left column stands the
 * set's landmark, `litSpruce`: a tall spruce in tiered skirts, snow on every skirt, a string of
 * little lamps chasing along under each rim, glass balls hanging from its tips, a star over the
 * top and gifts at its foot. In the right hangs a wreath of pine with berries, a bow, two bells
 * and gifts on the snow below. A window with no room for either is a tall one: there the aurora
 * is lifted over the field and two unlit spruces stand close to the eye in its lower corners.
 *
 * The middle of the field is left to the night: the aurora and the far lamps are dimmed over it,
 * and nothing in it is lit that could be taken for a ball or a shot.
 *
 * Two rules learned on this scene, for the next one. `fill()` reads its antialiasing off the
 * neighbouring pixels, which is undefined inside a branch only some of them took: everything
 * drawn under an `if` or after a `continue` goes through `cover(d, pixel)` with the pixel worked
 * out once, or thin bright lines appear along the edge of every culling box. And a light that is
 * to sit inside a silhouette must not be clipped to it by its distance — the clip passes where
 * the silhouette does, which is where the light is, and nothing is left.
 *
 * Copy note: this source is a string, and strings ship. The comments are read by the release
 * scanner as surely as any name (see AGENTS.md §2), so they keep to the set's own words.
 */
export const SNOWLIGHT_ART: ThemeArt<'snowlight'> = {
  id: 'snowlight',
  scene: {
    helpers: `
// The set's colours, in the frame's own units: the frame is tone mapped, so a colour that should
// come out a rich gold or a deep berry goes in far hotter than the hex it will read as, and the
// snow sits low, or the bloom would wash the whole field white.
const vec3 GOLD = vec3(1.90, 0.73, 0.22);
const vec3 BERRY = vec3(0.62, 0.045, 0.085);
const vec3 SNOW = vec3(0.40, 0.49, 0.64);
const vec3 ICE = vec3(0.20, 0.75, 1.05);
const vec3 PINE = vec3(0.022, 0.105, 0.072);

// A line of half width w along the zero of d, antialiased by the pixel passed in.
float stroke(float d, float w, float pixel) {
  return 1.0 - smoothstep(max(w - pixel, 0.0), w + pixel, abs(d));
}

// Coverage of a shape from a distance, antialiased across the pixel passed in. fill() reads its
// antialiasing off the neighbours, which is undefined inside a branch some of them did not take;
// everything drawn under a branch goes through this instead.
float cover(float d, float pixel) {
  return 1.0 - smoothstep(-pixel, pixel, d);
}

// Sparse stars on a jittered grid, each on its own twinkle. The low step keeps fewer.
vec3 stars(vec2 p, float pixel) {
  vec2 g = p / 0.095;
  vec2 id = floor(g);
  vec2 f = (fract(g) - 0.5) * 0.095;
  float lot = hash21(id + 41.0);
  vec2 o = (vec2(hash21(id + 1.9), hash21(id + 3.4)) - 0.5) * 0.07;
  float r = 0.0012 + 0.0020 * hash21(id + 7.2);
  float tw = 0.50 + 0.50 * sin(uTime * (0.5 + hash21(id + 5.6) * 1.5) + lot * 44.0);
  float dd = length(f - o);
  float pt = 1.0 - smoothstep(r - pixel, r + pixel, dd);
  pt += exp(-dd / (r * 5.0)) * 0.28;
  vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.90, 0.74), hash21(id + 9.3));
  float keep = step(lot, uDetail > 0.5 ? 1.0 : 0.92);
  return tint * pt * tw * 0.42 * keep * step(0.84, lot);
}

// The aurora: curtains of light hanging in the high sky, each along a spine that waves slowly,
// bright along its lower edge and thinning away upwards, green at the bottom turning to violet at
// the top, and broken into rays along its length. rise lifts the whole curtain.
vec3 aurora(vec2 p, float t, float rise) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    if (uDetail < 0.5 && i == 1) break;
    float fi = float(i);
    float spine = 0.70 - 0.17 * fi + rise
      + (0.085 + 0.04 * fi) * sin(p.x * (1.1 + 0.7 * fi) + t * 0.10 + fi * 2.4)
      + 0.04 * sin(p.x * (2.6 - 0.5 * fi) - t * 0.065 + fi * 1.3);
    float up = (p.y - spine) / (0.24 + 0.08 * fi);
    float hang = smoothstep(-0.05, 0.0, up) * exp(-max(up, 0.0) * 1.7);
    float rays = 0.30 + 0.70 * vnoise(vec2(p.x * 9.0 + fi * 13.0 - t * 0.05, fi * 5.0 + up * 0.35));
    rays *= 0.55 + 0.45 * vnoise(vec2(p.x * 31.0 - fi * 7.0, fi * 3.0 + up));
    float stretch = smoothstep(0.18, 0.62, vnoise(vec2(p.x * 0.9 - t * 0.02 + fi * 4.0, 2.0 + fi)));
    vec3 tint = mix(vec3(0.06, 0.80, 0.42), vec3(0.34, 0.12, 0.62), clamp(up, 0.0, 1.0));
    sum += tint * hang * rays * stretch;
  }
  return sum;
}

// A spruce as a silhouette: three tiers of boughs, each set a little higher and narrower than the
// one below, the top one coming to a point. p is measured from the foot of the tree, h its height
// and w the half width of its lowest tier. Returns the distance to the tree.
float spruce(vec2 p, float h, float w) {
  float d = 1e5;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float tw = w * (1.0 - 0.27 * fk);
    float fy = h * (0.02 + 0.30 * fk);
    float ty = h * (0.56 + 0.22 * fk);
    d = min(d, sdTriangle(p, vec2(-tw, fy), vec2(tw, fy), vec2(0.0, ty)));
  }
  return d;
}

// A gift box standing on y = 0 about x = 0 in p: w its half width, h its height. The first part of
// the result is the box, the second the ribbon that crosses it, the third the line of its lid.
vec3 gift(vec2 p, float w, float h) {
  float d = sdBox(p - vec2(0.0, h * 0.5), vec2(w, h * 0.5));
  float ribbon = min(abs(p.x), abs(p.y - h * 0.5)) - w * 0.14;
  return vec3(d, ribbon, p.y - h * 0.88);
}

// A small bell: a round crown over a flared mouth. p is taken from the middle of the crown, r its radius.
float bell(vec2 p, float r) {
  float crown = length((p - vec2(0.0, r * 0.20)) * vec2(1.0, 1.1)) - r;
  float mouth = sdTapered(p, vec2(0.0, -r * 0.30), vec2(0.0, -r * 0.80), r * 0.80, r * 1.12);
  float lip = sdBox(p - vec2(0.0, -r * 0.84), vec2(r * 1.18, r * 0.12));
  return min(crown, min(mouth, lip));
}

// A bow about (0, 0), its loops spread along x, each reaching r from the knot: two loops, the
// knot between them and two tails below. The first part of the result is the whole bow, the second
// the fold that runs along the lower side of each loop, the third the knot.
vec3 ribbon(vec2 p, float r) {
  vec2 l = vec2(abs(p.x), p.y);
  vec2 q = mat2(0.925, -0.380, 0.380, 0.925) * (l - vec2(0.62 * r, 0.10 * r));
  float loop = (length(q / vec2(0.66 * r, 0.36 * r)) - 1.0) * 0.36 * r;
  float knot = sdRoundBox(p, vec2(0.20 * r, 0.19 * r), 0.06 * r);
  float tails = sdTapered(l, vec2(0.10 * r, -0.14 * r), vec2(0.46 * r, -0.82 * r), 0.15 * r, 0.16 * r);
  float fold = sdSegment(l, vec2(0.24 * r, -0.09 * r), vec2(1.02 * r, 0.03 * r)) - 0.022 * r;
  return vec3(min(loop, min(knot, tails)), fold, knot);
}

// One gift drawn into col: the box, its ribbon and bow, the lid's edge, and snow lying on the lid.
// p is taken from the middle of the box's foot; pixel is the window's pixel in p's own units.
void drawGift(inout vec3 col, vec2 p, float w, float h, vec3 paper, vec3 ribbonColor, float room, float pixel) {
  vec3 g = gift(p, w, h);
  float solid = cover(g.x, pixel) * room;
  col = mix(col, paper * (0.78 + 0.42 * smoothstep(0.0, h, p.y)), solid);
  col = mix(col, ribbonColor, cover(g.y, pixel) * solid);
  col *= 1.0 - 0.30 * stroke(g.z, 0.004, pixel) * solid;
  // the bow on the lid: two loops and the knot between them
  vec3 b = ribbon(p - vec2(0.0, h + w * 0.06), w * 0.46);
  float on = cover(b.x, pixel) * room;
  col = mix(col, ribbonColor * (0.85 + 0.35 * smoothstep(0.0, w * 0.5, abs(p.x))), on);
  col = mix(col, ribbonColor * 0.60, cover(b.y, pixel) * on);
  // snow on the lid, kept off the bow
  float cap = max(abs(p.x) - (w + 0.005), max(h - p.y, p.y - (h + 0.014 + 0.006 * vnoise(vec2(p.x * 60.0, 3.0)))));
  cap = max(cap, 0.004 - b.x);
  col = mix(col, SNOW, cover(cap, pixel) * room);
}

// ── the two landmarks ──
// The set's own landmark: a tall spruce in tiered skirts of boughs, snow on every skirt, a string of
// little lamps under each rim and a glass ball or two hanging from its tips; a star over the top and
// gifts at its foot. e is taken from the middle of the tree's foot, in its own units (the tree is
// about 2h tall and 0.9 wide), h how tall it may stand, px one pixel of the window in those units
// and lift how much the frame's lights are up. Everything in here is drawn under a branch, so it
// is antialiased by that pixel and never by fill().
void litSpruce(inout vec3 col, vec2 e, float h, float px, float room, float lift) {
  // the height from one skirt to the next
  float rise = (h - 0.25) / 7.0;
  col += GOLD * 0.055 * exp(-length((e - vec2(0.0, h * 0.42)) * vec2(1.5, 1.0)) / 0.62) * room * lift;
  // the mound of snow it stands in
  col = mix(col, SNOW * 0.92, cover(sdEllipse(e, vec2(0.40, 0.040)), px) * room);

  // the skirts, the top one first, so each lower one lies over the foot of the one above it
  for (int i = 7; i >= 0; i--) {
    float fi = float(i);
    float yc = 0.085 + rise * fi;
    float w = 0.44 * (1.0 - 0.108 * fi);
    float pk = 0.145 * (1.0 - 0.06 * fi);
    float sg = 0.066 * (1.0 - 0.06 * fi);
    float ax = abs(e.x);
    if (ax > w || e.y < yc - sg - 0.004 || e.y > yc + pk + 0.004) continue;
    float s = ax / w;
    float s1 = pow(1.0 - s, 0.8);
    float s2 = pow(s, 1.6);
    // the boughs hang loose: both edges of the skirt are ragged
    float ragTop = (vnoise(vec2(e.x * 46.0 + fi * 7.0, fi * 3.1)) - 0.5) * 0.016 + (vnoise(vec2(e.x * 120.0, fi * 9.0)) - 0.5) * 0.007;
    float ragBot = (vnoise(vec2(e.x * 52.0 + fi * 11.0, fi * 5.7)) - 0.5) * 0.018 + (vnoise(vec2(e.x * 130.0 + 3.0, fi)) - 0.5) * 0.008;
    float topY = yc + pk * s1 + ragTop;
    float botY = yc - sg * (1.0 - s2) + ragBot;
    float d = max(max(botY - e.y, e.y - topY), ax - w);
    float inside = cover(d, px);
    if (inside > 0.0) {
      // needles: streaks that run with the slope of the bough
      float needle = vnoise(vec2(e.x * 70.0 - e.y * 40.0 + fi * 13.0, e.y * 190.0));
      float deep = smoothstep(0.0, 0.045, e.y - botY);
      vec3 leaf = PINE * 1.35 * (0.46 + 0.54 * needle + 0.50 * s * s) * (0.50 + 0.50 * deep)
        + vec3(0.010, 0.024, 0.046) * (1.0 - deep);
      // the sky's light on the tips
      leaf += vec3(0.040, 0.070, 0.110) * smoothstep(0.78, 1.0, s) * deep;
      // snow lying on the skirt: thick at the peak, thin at the tips, in patches
      float snowT = (0.030 * s1 + 0.009) * smoothstep(0.26, 0.50, vnoise(vec2(e.x * 20.0 + fi * 9.0, fi * 2.3)))
        + 0.006 * vnoise(vec2(e.x * 60.0, fi * 4.0));
      float snow = cover(topY - snowT - e.y, px);
      // the shadow the snow throws on the needles just under it
      leaf *= 1.0 - 0.45 * cover(topY - snowT - 0.014 - e.y, px) * (1.0 - snow);
      leaf = mix(leaf, SNOW * (0.80 + 0.30 * needle), snow);
      col = mix(col, leaf, inside * room);
    }
  }

  // the lamps: under each rim, towards its tips, where the skirt below does not hide them.
  // Colours in turn, each on its own share of a chase that runs along the row.
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float yc = 0.085 + rise * fi;
    float w = 0.44 * (1.0 - 0.108 * fi);
    float sg = 0.066 * (1.0 - 0.06 * fi);
    if (abs(e.x) > w + 0.05 || e.y < yc - sg - 0.06 || e.y > yc + 0.03) continue;
    for (int j = 0; j < 6; j++) {
      float fj = float(j);
      // the widest skirts carry a third lamp a side, except where a glass ball hangs
      if (fj >= 4.0 && (w < 0.30 || (fi < 5.5 && mod(fi, 2.0) > 0.5 && mod(fj, 2.0) > 0.5))) continue;
      float side = mod(fj, 2.0) < 1.0 ? -1.0 : 1.0;
      float sj = 0.56 + 0.185 * floor(fj * 0.5);
      vec2 b = e - vec2(side * w * sj, yc - sg * (1.0 - pow(sj, 1.6)) - 0.012);
      float bd = length(b);
      float pick = hash11(fi * 9.0 + fj * 3.0);
      vec3 lamp = pick < 0.34 ? BERRY * 1.7 : (pick < 0.62 ? GOLD * 0.9 : (pick < 0.84 ? ICE : vec3(1.0, 0.9, 0.75)));
      float chase = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * 2.3 - fj * 1.1 - fi * 0.9), 2.0);
      col += lamp * (cover(bd - 0.0085, px) * 1.25 + exp(-max(bd, 0.0) / 0.030) * 0.30) * chase * room * lift;
    }
  }

  // glass balls hanging from the tips of three skirts
  for (int i = 1; i < 6; i += 2) {
    float fi = float(i);
    float yc = 0.085 + rise * fi;
    float w = 0.44 * (1.0 - 0.108 * fi);
    float sg = 0.066 * (1.0 - 0.06 * fi);
    float side = mod(fi, 4.0) < 1.5 ? 1.0 : -1.0;
    float r = 0.017;
    vec2 b = e - vec2(side * w * 0.93, yc - sg * (1.0 - pow(0.93, 1.6)) - 0.012 - r - 0.004);
    float d = length(b) - r;
    float on = cover(d, px);
    if (on > 0.0) {
      vec3 glass = fi < 1.5 ? GOLD * 0.75 : (fi < 3.5 ? BERRY * 1.6 : ICE * 0.95);
      float lit = 1.0 - smoothstep(0.0, r * 1.7, length(b - vec2(-r * 0.35, r * 0.35)));
      col = mix(col, glass * (0.30 + 0.80 * lit), on * room);
      col += vec3(1.0) * cover(length(b - vec2(-r * 0.42, r * 0.45)) - 0.0035, px) * room;
      col = mix(col, GOLD * 0.9, cover(sdBox(b - vec2(0.0, r + 0.004), vec2(0.006, 0.005)), px) * room);
    }
  }

  // the trunk
  float trunk = sdBox(e - vec2(0.0, 0.055), vec2(0.034, 0.085));
  col = mix(col, vec3(0.070, 0.042, 0.026) * (0.7 + 0.6 * smoothstep(-0.034, 0.034, -e.x)), cover(trunk, px) * room);

  // gifts at its foot
  drawGift(col, e - vec2(-0.250, 0.0), 0.125, 0.165, BERRY * 0.95, GOLD * 0.62, room, px);
  drawGift(col, e - vec2(0.225, 0.0), 0.112, 0.140, vec3(0.030, 0.190, 0.100), ICE * 0.55, room, px);
  drawGift(col, e - vec2(-0.020, 0.0), 0.082, 0.102, vec3(0.150, 0.250, 0.440), BERRY * 1.2, room, px);

  // the star over the top: a knot of white in four rays of gold, breathing
  vec2 st = e - vec2(0.0, h - 0.062);
  vec2 dg = vec2(st.x + st.y, st.x - st.y) * 0.7071;
  float pulse = 0.80 + 0.20 * sin(uTime * 1.7);
  float rays = exp(-(abs(st.x) * 30.0 + abs(st.y) * 75.0)) + exp(-(abs(st.x) * 95.0 + abs(st.y) * 22.0));
  rays += 0.35 * (exp(-(abs(dg.x) * 26.0 + abs(dg.y) * 95.0)) + exp(-(abs(dg.x) * 95.0 + abs(dg.y) * 26.0)));
  float sr = length(st);
  col += GOLD * 0.30 * exp(-max(sr, 0.0) / 0.075) * pulse * room * lift;
  col += (GOLD * 0.8 + vec3(0.8, 0.8, 0.78)) * (rays * 0.80 + exp(-sr / 0.009) * 1.1) * pulse * room * lift;
}


// The other: a ring of pine boughs with berries set in it, a bow at its foot and two bells under
// that, and gifts standing on the snow to either side of the bells. q is taken from the ring's
// middle in its own units (the ring is half a unit across), turned about the point it hangs from.
// The whole of it runs from the hook at q.y 0.36 down to the snow at q.y -0.50: 0.86 units, which
// is what its caller fits between the HUD's panel and the floor.
void hangingWreath(inout vec3 col, vec2 q, float px, float room) {
  vec2 oq = offCentre(q);
  float rr = length(oq);
  float ang = atan(oq.y, oq.x);
  // the ring of boughs, its edges ragged with needles, the boughs lying one over another round it
  float ringD = abs(rr - 0.250) - 0.054 + (vnoise(q * 55.0) - 0.5) * 0.018 + (vnoise(q * 130.0) - 0.5) * 0.008;
  float weave = vnoise(vec2(ang * 9.0, rr * 70.0));
  vec3 bough = PINE * (0.80 + 1.00 * weave) + vec3(0.020, 0.110, 0.055) * smoothstep(0.55, 0.90, vnoise(q * 160.0));
  // frost caught on its upper side
  bough = mix(bough, SNOW * 0.85, smoothstep(0.55, 0.90, vnoise(q * 60.0 + 7.0)) * smoothstep(-0.08, 0.18, q.y) * 0.55);
  col = mix(col, bough, cover(ringD, px) * room);
  // berries
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float ba = 0.55 + fi * 0.88;
    vec2 bp = vec2(cos(ba), sin(ba)) * (0.250 + (mod(fi, 2.0) < 1.0 ? 0.014 : -0.014));
    vec2 b = q - bp;
    float on = cover(length(b) - 0.020, px) * room;
    col = mix(col, BERRY * (0.9 + 0.6 * (1.0 - smoothstep(0.0, 0.030, length(b - vec2(-0.007, 0.008))))), on);
    col += vec3(0.85, 0.90, 1.0) * cover(length(b - vec2(-0.007, 0.008)) - 0.005, px) * room;
  }
  // the ribbon it hangs by
  col = mix(col, BERRY * 1.1, cover(sdBox(q - vec2(0.0, 0.312), vec2(0.012, 0.020)), px) * room);
  // the bow at its foot
  vec3 bw = ribbon(q - vec2(0.0, -0.290), 0.090);
  float on = cover(bw.x, px) * room;
  float light = 0.80 + 0.45 * smoothstep(-0.06, 0.07, q.y + 0.290 + 0.25 * abs(q.x));
  col = mix(col, BERRY * 1.25 * light, on);
  col = mix(col, BERRY * 0.55, cover(bw.y, px) * on);
  col = mix(col, BERRY * 1.45, cover(bw.z, px) * room);
  // two bells under the bow, the one on the right a little lower: each is seen from a little
  // below, so it shows the dark of its mouth with the ball within, which is what reads as a bell
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 b = q - (fi < 0.5 ? vec2(-0.047, -0.404) : vec2(0.048, -0.414));
    float r = 0.034;
    float d = bell(b, r);
    float on = cover(d, px) * room;
    float shade = 0.60 + 0.80 * smoothstep(-0.030, 0.014, b.x);
    col = mix(col, GOLD * 0.52 * shade, on);
    // the line where the mouth begins and a glint on the crown
    col *= 1.0 - 0.35 * stroke(b.y + r * 0.30, 0.002, px) * on;
    col += vec3(1.0, 0.95, 0.85) * cover(length(b - vec2(-0.014, 0.016)) - 0.0065, px) * room;
    // the mouth: the half of an ellipse that lies under the lip, dark, with the ball within
    vec2 mo = (b - vec2(0.0, -r * 0.84)) / vec2(r * 1.14, r * 0.17);
    float mouth = max((length(mo) - 1.0) * r * 0.17, b.y + r * 0.84);
    col = mix(col, vec3(0.070, 0.036, 0.010), cover(mouth, px) * room);
    col = mix(col, GOLD * 0.60 * shade, cover(length(b - vec2(0.0, -r * 0.84)) - r * 0.15, px) * room);
    // the lip in a brighter gold, and the rim that closes the edge of the mouth
    col = mix(col, GOLD * 0.95 * shade, cover(sdBox(b - vec2(0.0, -r * 0.785), vec2(r * 1.15, r * 0.045)) - 0.002, px) * room);
    float rimD = max(abs(length(mo) - 0.92) * r * 0.17 - r * 0.03, b.y + r * 0.86);
    col = mix(col, GOLD * 0.80 * shade, cover(rimD, px) * room);
  }
  // gifts on the snow to either side
  // beside the bells, not under them: the column has more width than it has height under the panel
  drawGift(col, q - vec2(-0.235, -0.435), 0.115, 0.130, vec3(0.030, 0.190, 0.100), ICE * 0.55, room, px);
  drawGift(col, q - vec2(0.225, -0.450), 0.088, 0.100, vec3(0.150, 0.250, 0.440), BERRY * 1.2, room, px);
}`,
    body: `
// ── the lie of the land ──
// How much of a column stands beside the arena. The spruce and the wreath live in the columns once
// each is a quarter of the field's height wide, and not before.
float colW = max(ext.x - 0.75, 0.0);
float colMid = (ext.x + 0.75) * 0.5;
float room = smoothstep(0.17, 0.28, colW);
// One pixel of the window, in these units: everything flat and hard is antialiased by it.
float pixel = max(fwidth(vUv.x) * uCss.x / uArena.w, 1e-5);
// Where the HUD's panel over the left column ends, as a height in the scene: it is a fixed number
// of pixels tall from the top of the window. Nothing that has to be seen is placed above it.
float panelLeft = 1.0 - 236.0 * ext.y / uCss.y;
float groundY = wobble(mid, -0.755, 0.016, 2.4);
// How much of a point lies over the field: the scenery in it is kept calm, so nothing reads as a target.
float inField = 1.0 - smoothstep(0.74, 0.84, abs(a.x));

// A window with no columns is a tall one: its sky reaches well above the field, and the aurora is
// lifted into that spare sky, over the rows of bricks, at its full strength.
float auroraRise = 0.34 * clamp(ext.y - 1.0, 0.0, 1.2) * (1.0 - room);
float fieldDim = mix(1.0, 1.0 - 0.55 * inField, room);

// ── the sky: indigo at the top, teal towards a horizon lit by the snow ──
col = mix(vec3(0.085, 0.150, 0.205), vec3(0.018, 0.044, 0.090), smoothstep(-0.64, 0.10, far.y));
col = mix(col, vec3(0.006, 0.012, 0.036), smoothstep(0.10, 0.98, far.y));
col += stars(far, pixel) * smoothstep(-0.10, 0.30, far.y) * lift;
col += aurora(far, uTime, auroraRise) * (0.44 + 0.26 * uEnergy) * fieldDim * lift;

// ── the range: mountains under snow, hazy with their distance ──
{
  float x = far.x;
  float m0 = vnoise(vec2(x * 1.5, 4.3)) * 0.5 + vnoise(vec2(x * 3.7, 8.1)) * 0.3 + vnoise(vec2(x * 9.0, 2.2)) * 0.2;
  float m1 = vnoise(vec2((x + 0.02) * 1.5, 4.3)) * 0.5 + vnoise(vec2((x + 0.02) * 3.7, 8.1)) * 0.3 + vnoise(vec2((x + 0.02) * 9.0, 2.2)) * 0.2;
  float crest = -0.49 + 0.17 * m0;
  float slope = (m1 - m0) / 0.02;
  float d = far.y - crest;
  float up = clamp((far.y + 0.64) / 0.32, 0.0, 1.0);
  // lit where the face falls away to the right, in shade where it rises
  float lit = 0.80 - 0.45 * clamp(slope * 0.9, -1.0, 1.0);
  vec3 face = mix(vec3(0.070, 0.105, 0.170), vec3(0.230, 0.300, 0.410), up * up) * lit;
  col = mix(col, face, fill(d));
  // the crest line catching the sky
  col += SNOW * 0.30 * exp(-abs(d) / 0.0035) * (1.0 - fill(d));
}

// ── the forest edge: a row of small spruces standing along the foot of the range ──
{
  float cw = 0.105;
  float ci = floor(mid.x / cw);
  float d = 1e5;
  float tone = 0.5;
  float tall = 0.0;
  vec2 lampAt = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    float id = ci + float(j);
    float lot = hash11(id * 1.7 + 3.0);
    float h = 0.085 + 0.075 * lot;
    vec2 c = vec2((id + 0.5 + (hash11(id + 9.0) - 0.5) * 0.5) * cw, -0.712 - 0.012 * hash11(id + 5.0));
    float td = spruce(mid - c, h, 0.040 + 0.018 * lot);
    if (td < d) {
      d = td;
      tone = lot;
      tall = (mid.y - c.y) / h;
      lampAt = c + vec2(0.0, h * 0.60);
    }
  }
  vec3 pine = mix(vec3(0.010, 0.040, 0.050), vec3(0.020, 0.075, 0.085), tone);
  col = mix(col, pine, fill(d));
  // snow caught on the boughs of its upper half: a pale rim along the outline there
  float rim = fill(d + 0.007 + pixel) - fill(d);
  col = mix(col, SNOW * 0.62, rim * smoothstep(0.30, 0.75, tall));
  // a warm lamp on some of them, far off, hung within the tree where it shows against the dark
  // needles, and kept faint over the field
  vec2 lb = mid - lampAt;
  float ll = step(0.66, tone);
  col += GOLD * 0.9 * (cover(length(lb) - 0.0032, pixel) + exp(-max(length(lb), 0.0) / 0.011) * 0.35) * ll * lift * (1.0 - 0.5 * inField);
}

// ── the snow: a drift from the forest's foot to the bottom of the view ──
{
  float d = mid.y - groundY;
  float drift = fbm(mid * vec2(1.6, 5.0) + 3.0);
  vec3 snow = mix(vec3(0.205, 0.270, 0.375), vec3(0.105, 0.150, 0.240), smoothstep(-0.78, -1.05, mid.y));
  snow *= 0.86 + 0.28 * drift;
  col = mix(col, snow, fill(d));
  // the line of the drift's crest catching the sky
  col += SNOW * 0.35 * exp(-abs(d) / 0.004) * (1.0 - fill(d));
  // glints: points of ice lighting up one at a time
  vec2 g = mid / 0.034;
  vec2 gi = floor(g);
  vec2 gf = (fract(g) - 0.5) * 0.034;
  float lot = hash21(gi + 23.0);
  vec2 o = (vec2(hash21(gi + 2.9), hash21(gi + 6.1)) - 0.5) * 0.026;
  float tw = pow(0.5 + 0.5 * sin(uTime * (0.9 + hash21(gi + 8.8) * 1.6) + lot * 50.0), 6.0);
  float spark = 1.0 - smoothstep(0.0012 - pixel, 0.0012 + pixel, length(gf - o));
  col += vec3(0.75, 0.88, 1.10) * spark * step(0.90, lot) * tw * fill(d - 0.02) * lift;
}

// ── left column: the lit spruce ──
// The set's landmark (litSpruce, below in the helpers), standing under the HUD's panel, as tall as
// that and its own height allow. Only the part of the window it can lie in calls it: the tree
// antialiases itself by the pixel, never by fill(), so a branch costs nothing here.
if (room > 0.001) {
  float k = clamp(colW * 0.95, 0.40, 1.05);
  vec2 e = (mid - vec2(-colMid + 0.02, -0.762)) / k;
  float h = min(1.26, panelLeft - 0.11 + 0.762) / k;
  if (e.x > -0.64 && e.x < 0.64 && e.y > -0.12 && e.y < h + 0.14) {
    litSpruce(col, e, h, pixel / k, room, lift);
  }
}

// ── right column: the wreath ──
// It hangs from a ribbon over the floor, the gifts on the snow, and swings, very little. The
// panel above it in the HUD is about 490px of window tall and carries its toasts in front of it;
// the hook stays under a line a little below both, and the wreath takes whatever room that line
// and the floor leave, never more than the column is wide.
if (room > 0.001) {
  // a.y counts the field's half height and ext.y / uCss.y is one field height, so a line a given
  // number of window pixels down from the field's top is twice that many here
  float top = 1.0 - 1120.0 * ext.y / uCss.y;
  float floorY = -0.95;
  float k = clamp((top - floorY) / 0.86, 0.30, clamp(colW * 0.90, 0.40, 1.0));
  // it turns about the point it hangs from
  float swing = 0.030 * sin(uTime * 0.7);
  vec2 s = mid - vec2(colMid, floorY + 1.15 * k);
  vec2 q = mat2(cos(swing), -sin(swing), sin(swing), cos(swing)) * (s / k) + vec2(0.0, 0.325);
  if (q.x > -0.40 && q.x < 0.40 && q.y > -0.60 && q.y < 0.36) hangingWreath(col, q, pixel / k, room);
}

// ── once in a while a falling star crosses the high sky ──
{
  float ps = fract(uTime / 29.0 + 0.62);
  if (ps < 0.085) {
    float u = ps / 0.085;
    vec2 head = mix(vec2(-ext.x - 0.2, 0.98), vec2(ext.x + 0.2, 0.52), u);
    vec2 dir = normalize(vec2(2.0 * ext.x + 0.4, -0.46));
    float tail = sdSegment(far, head - dir * 0.26, head);
    float fade = sin(u * 3.14159);
    col += vec3(0.85, 0.92, 1.10) * (exp(-length(far - head) / 0.006) * 1.1 + exp(-max(tail, 0.0) / 0.0035) * 0.45) * fade * lift * (1.0 - 0.7 * inField);
  }
}

// ── near the eye: a drift of snow heaped in the lower corners of the view ──
{
  float farOff = (abs(near.x) - ext.x) / 0.46;
  float nearOff = (abs(near.x) - ext.x) / 0.16;
  float heap = 0.11 * exp(-farOff * farOff) + 0.05 * exp(-nearOff * nearOff);
  float d = near.y - (-ext.y + heap);
  vec3 snow = vec3(0.215, 0.280, 0.390) * (0.88 + 0.24 * vnoise(near * vec2(9.0, 14.0)));
  col = mix(col, snow, fill(d) * room);
  col += SNOW * 0.30 * exp(-abs(d) / 0.004) * (1.0 - fill(d)) * room;
}

// ── where there are no columns: two young spruces close to the eye, in the lower corners ──
// The set's landmark is a lit spruce; a window with no room beside the field gets a pair of unlit
// ones at its foot instead. They are kept dim and carry no lamps: they are scenery, and nothing in
// the field may read as a target. Everything here is drawn under a branch, so by the pixel.
float young = (1.0 - room) * smoothstep(0.80, 0.86, ext.y);
if (young > 0.001) {
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 e = near - vec2((fi < 0.5 ? -1.0 : 1.0) * (ext.x - 0.135), -0.735 - 0.012 * fi);
    float h = 0.215 - 0.022 * fi;
    float d = spruce(e, h, 0.088);
    float body = cover(d, pixel) * young;
    col = mix(col, PINE * 1.1 + vec3(0.010, 0.022, 0.040), body);
    // snow caught on the boughs of its upper half
    float rim = (cover(d + 0.006 + pixel, pixel) - cover(d, pixel)) * young;
    col = mix(col, SNOW * 0.70, rim * smoothstep(0.25, 0.70, e.y / h));
    col = mix(col, vec3(0.060, 0.038, 0.024), cover(sdBox(e - vec2(0.0, -0.012), vec2(0.012, 0.016)), pixel) * young);
  }
}

// ── the edges of the view fall away into the dark ──
col *= 1.0 - 0.36 * smoothstep(0.7, 2.2, length(a * vec2(0.5, 0.8)));`,
  },
  effects: {
    ambient: [
      {
        // Flakes near the eye: six-armed, turning as they come down.
        kind: 'snowflake',
        count: [10, 18, 26],
        colors: [0xeef5ff, 0xd8e8ff, 0xfff6ea],
        drift: [16, 34],
        wind: [-6, 22],
        sway: 14,
        size: [3.5, 7.5],
        spin: [0.6, 1.8],
      },
      {
        // Fine snow further off: points, not flakes.
        kind: 'mote',
        count: [22, 36, 50],
        colors: [0xbfd4f2, 0xdce9fb],
        drift: [9, 20],
        wind: [-4, 12],
        sway: 8,
        size: [1.0, 2.0],
        spin: [0, 0],
      },
    ],
    paddleTrail: {
      // A grain of sugar-snow off its trailing end.
      kind: PK_SHARD,
      count: 1,
      color: 0xf6fbff,
      speed: [15, 60],
      life: [0.3, 0.6],
      size: [2.4, 0.8],
      grav: 140,
      drag: 2.4,
    },
    paddleSpark: {
      // Now and then a spark of the candy's red.
      burst: {
        kind: PK_FIRE,
        count: 1,
        color: 0xff6472,
        speed: [20, 90],
        life: [0.25, 0.55],
        size: [2.8, 0.8],
        drag: 2.2,
        intensity: 1.7,
      },
      chance: 0.28,
    },
    ballTrail: {
      // A soft pink light, scattered: not a dotted line.
      kind: PK_FIRE,
      count: 1,
      color: 0xff9aa6,
      speed: [20, 90],
      life: [0.25, 0.55],
      size: [2.8, 0.8],
      drag: 2.6,
      intensity: 1.6,
      stride: 30,
    },
    paddleHit: [
      {
        kind: PK_RING,
        count: 1,
        color: 0xff6472,
        speed: [0, 0],
        life: [0.34, 0.34],
        size: [10, 10],
        reach: 124,
        alpha: 0.85,
      },
      {
        // Snow shaken off the ridge along its top.
        kind: PK_SHARD,
        count: 9,
        color: 0xf6fbff,
        speed: [140, 360],
        life: [0.4, 0.8],
        size: [7, 2.2],
        spread: 1.25,
        offset: [-18, 18, -8, 0],
        grav: 480,
        drag: 1.5,
        rotV: 16,
      },
      {
        kind: PK_FIRE,
        count: 6,
        color: 0xffd27a,
        speed: [80, 240],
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
        color: 0xff6472,
        speed: [0, 0],
        life: [0.28, 0.28],
        size: [4, 4],
        reach: 56,
        alpha: 0.7,
      },
      {
        kind: PK_SHARD,
        count: 3,
        color: 0xf6fbff,
        speed: [60, 180],
        life: [0.3, 0.7],
        size: [3, 1],
        spread: 1.4,
        grav: 260,
        drag: 2.0,
        rotV: 12,
      },
    ],
  },
};
