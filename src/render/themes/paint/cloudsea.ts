import { TAU } from '../../../core/math';
import { SHAPE_ARC, SHAPE_BUBBLE, SHAPE_CRYSTAL, SHAPE_FAN } from '../../shaders/sprites';

import type { BallPainter, PaddlePainter } from '../types';
import { breathe, leanOf } from './common';

/**
 * The tints the thin wings take one after another, the way the film of a soap bubble does:
 * lavender, mint, peach.
 */
const TINTS: readonly number[] = [0xb9c2f5, 0xbdf5dc, 0xffd9cf];
const tintAt = (i: number): number => TINTS[i % TINTS.length] ?? 0xffffff;

/** The bar's own colour: white marble light. */
const MARBLE = 0xfdfcff;

/** The ring about the ball: the blue of a shield's face. */
const RING = 0x5f8fee;

/**
 * One blade a side: where along the half length it roots, how far it reaches in world units, how
 * far it leans out from upright (radians), and its half-width as a share of its reach. The blades
 * fan out like feather vanes, not like a folding fan: long, thin, and each leaning further out
 * than the one inside it.
 */
const WINGS: readonly (readonly [number, number, number, number])[] = [
  [0.42, 52, 0.38, 0.115],
  [0.7, 44, 0.62, 0.13],
  [0.94, 36, 0.85, 0.15],
];

/**
 * 棱光薄翼. The collision box is a bar of white light with a bead of blue at its heart. From
 * three roots along either half a long blade of thin wing rises, each leaning further out than the
 * one inside it, each its own tint, so where they overlap the colour shifts. A landing stands
 * them up and lengthens them; a swipe leans them all a touch its way. The bubbles are the theme's
 * effects.
 */
export const paintCloudseaPaddle: PaddlePainter = (pen, f, c): void => {
  const rest = breathe(f.time, 1.9);
  const open = f.hit;
  const lean = leanOf(f.vx);

  pen.surface(f.x, f.y, f.hw, f.hh, f.overdrive ? 0xc8fbff : MARBLE, {
    radius: f.hh,
    flash: open * 0.35,
    halo: 0.3 + 0.12 * rest + 0.6 * open,
  });
  // Gold gathered along the middle of the bar.
  pen.light(f.x, f.y, f.hw * (0.62 + 0.05 * rest), f.hh * 0.8, c.primary, 0.16 + 0.4 * open, 0.6);

  for (const side of [-1, 1]) {
    for (const [k, wing] of WINGS.entries()) {
      const [root, reach, tilt, slim] = wing;
      // Every blade stands further upright and reaches further on a landing.
      const axis = side * (tilt * (1 - 0.35 * open) + 0.03 * lean);
      const len = reach * (1 + 0.12 * open);
      pen.sprite(SHAPE_FAN, f.x + side * f.hw * root, f.y, len, len, axis, tintAt(k), 0.62 + 0.3 * open, {
        p0: slim * (1 - 0.18 * open),
        p1: 13,
        p2: 0.35 + 0.5 * open,
        flash: open * 0.25,
        halo: 0.16 + 0.35 * open,
        pad: 4,
      });
    }
  }

  // The bead the wings grow from.
  pen.sprite(SHAPE_CRYSTAL, f.x, f.y, f.hh * 0.85, f.hh * 1.05, 0, c.secondary, 1, {
    p0: 6,
    p1: 0.5,
    p2: f.time * 0.8,
    halo: 0.25 + 0.4 * open,
    pad: 4,
  });

  // The light underneath: a wide wash of gold.
  pen.light(f.x, f.y + f.hh + 5, f.hw * 1.28, 14 + 3 * rest, c.primary, 0.28 + 0.5 * open, 0.3);
};

/**
 * 金环光珠. The stock glow layers wear gold and go on over everything here, so the centre is a
 * gold-white bead. A thin blue ring rides at about two radii, where the glow has thinned enough to
 * leave it its colour, with a sweep of gold light just beyond it and three soap-thin beads going
 * round, each its own tint.
 */
export const paintCloudseaBall: BallPainter = (pen, f, c): void => {
  const a = f.alpha;
  const spin = f.time * 1.1 + f.x * 0.004;
  const ring = f.r * 1.9;
  pen.ring(f.x, f.y, ring, 1.3, RING, 0.85 * a);
  pen.sprite(SHAPE_ARC, f.x, f.y, f.r * 2.3, f.r * 2.3, 0, c.primary, 0.7 * a, {
    p0: 0.035,
    p1: spin,
    p2: 2.2,
  });
  for (let i = 0; i < 3; i++) {
    const t = f.time * 1.6 + (i * TAU) / 3;
    pen.sprite(
      SHAPE_BUBBLE,
      f.x + Math.cos(t) * ring * 1.14,
      f.y + Math.sin(t) * ring * 1.14,
      f.r * 0.5,
      f.r * 0.5,
      0,
      tintAt(i),
      0.95 * a,
      { p0: 0.14, p1: 1, pad: 3 },
    );
  }
};
