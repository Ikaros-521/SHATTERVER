import { SHAPE_BRANCH, SHAPE_PLANET } from '../../shaders/sprites';

import type { Color } from '../../batch';
import type { BallPainter, PaddlePainter } from '../types';
import { breathe } from './common';

/**
 * The set's colours, in the frame's own units: the frame is tone mapped, so a colour that should
 * come out a strong gold or a strong green goes in hotter than the hex it will read as — and a
 * bone any hotter than the vein's would bloom, and wash the bark round it out.
 */
const BARK: Color = [0.1, 0.3, 0.16];
const RIM: Color = [0.22, 1.05, 0.45];
const GOLD: Color = [1.9, 0.73, 0.22];
// The sea sits low in HDR on purpose: the stock hot centre and the bloom both pile onto the ball
// after this body is drawn, and a bright sea would bleach to white and read as a light ball.
const SEA: Color = [0.14, 0.3, 0.66];
// The ring of air about the limb: cool, but below the bloom threshold, so it outlines the disc
// instead of glowing round it.
const AIR: Color = [0.4, 0.55, 0.78];
/** What overdrive does: the body's colour is feedback, so the theme steps aside for it. */
const OVERDRIVE_VEIN: Color = [0.62, 0.84, 0.9];
const OVERDRIVE_RIM: Color = [0.45, 0.85, 1.0];

/** Seconds for the vein's light to run from the butt of the bough to its tip. */
const BEAT = 1.6;
/** Where the leaf buds sit along the bough, as a share of the half length (-1 the butt, 1 the tip). */
const BUDS = [-0.55, 0.05, 0.6] as const;

/**
 * 流金巨枝. The collision box is the bough itself: dark moss bark in an emerald rim, a thread of
 * gold light running the whole length of it inside, and a bright head that travels along that
 * vein, beat after beat, from the butt to the tip. The leaf buds along its top edge light as the
 * head passes them. When a ball lands the whole vein flares and the head jumps to the middle.
 * The slivers and the ring are the theme's effects.
 */
export const paintTwinfallPaddle: PaddlePainter = (pen, f, c): void => {
  const rest = breathe(f.time, 1.6);
  const open = f.hit;
  const rim = f.overdrive ? OVERDRIVE_RIM : RIM;
  const vein = f.overdrive ? OVERDRIVE_VEIN : GOLD;

  // The rim, a shade larger than the bark on every side, so a green line shows all round and the
  // bough's ends end in it.
  pen.sprite(SHAPE_BRANCH, f.x, f.y, f.hw + 1.6, f.hh + 1.2, 0, rim, 1, {
    p0: 0.9,
    p1: 0,
    p2: 0.1,
    flash: open * 0.25,
    halo: 0.15 + 0.3 * open,
    pad: 5,
  });
  // The bark itself, with its grain: a rod that nearly fills the box.
  pen.sprite(SHAPE_BRANCH, f.x, f.y, f.hw, f.hh, 0, BARK, 1, {
    p0: 0.84,
    p1: 0,
    p2: 0.85,
    flash: open * 0.15,
    pad: 4,
  });

  // The vein: the whole length of it, dim at rest, alight when a ball lands.
  pen.light(f.x, f.y, f.hw * 0.92, Math.max(f.hh * 0.55, 1.4), vein, 0.1 + 0.5 * open, 0.55, 0, 0.5);

  // The head of the flow, with a short tail behind it. A landing holds it mid-bough, alight.
  const beat = open > 0.4 ? 0.5 : (f.time % BEAT) / BEAT;
  const headX = f.x - f.hw + 2 * f.hw * beat;
  pen.light(headX, f.y, 6 + 3 * open, Math.max(f.hh * 0.9, 1.6), vein, 0.55 + 0.45 * open, 0.75, 0, 0.85);
  pen.light(headX - 9, f.y, 9, Math.max(f.hh * 0.7, 1.2), vein, 0.2 + 0.3 * open, 0.5);

  // The leaf buds along the top edge, each lighting as the head passes, breathing at rest.
  for (const u of BUDS) {
    const when = (u + 1) / 2;
    const passed = Math.max(0, 1 - Math.abs(beat - when) / 0.08);
    const bud = 0.16 + 0.22 * rest + 0.6 * passed + 0.4 * open;
    pen.light(f.x + u * f.hw, f.y - f.hh - 1.5, 2.6, 2.6, rim, bud, 0.6);
  }

  // A wash of gold under the bough at rest, and more when a ball lands.
  pen.light(f.x, f.y + f.hh + 5, f.hw * 1.1, 9 + 2 * rest, c.primary, 0.1 + 0.3 * open, 0.3);
};

/**
 * 蔚蓝行星. A whole small world, just past the stock glow's hot centre, which the theme turns
 * down to a light pooled inside the crust: sea and land under a drift of cloud, an edge of air
 * along its limb, rolling slowly as it travels. A soft ring of cool light hangs about it, well
 * outside the limb, where the stock bloom has thinned: the ball is small, and the ring is what
 * finds it against the dusk.
 */
export const paintTwinfallBall: BallPainter = (pen, f): void => {
  const a = f.alpha;
  // The globe rolls with the distance the ball has covered.
  const roll = (f.x - f.y) * 0.016 + f.time * 0.12;
  const r = f.r * 1.12;
  pen.sprite(SHAPE_PLANET, f.x, f.y, r, r, 0, SEA, a, {
    p0: 0.5,
    p1: roll,
    p2: 0.45,
    halo: 0.12,
    pad: 5,
  });
  pen.ring(f.x, f.y, f.r * 1.7, 2.2, AIR, 0.4 * a);
};
