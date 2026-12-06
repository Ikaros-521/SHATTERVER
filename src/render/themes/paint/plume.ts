import { SHAPE_FEATHER, SHAPE_MELON } from '../../shaders/sprites';

import type { BallPainter, PaddlePainter } from '../types';
import { breathe, leanOf } from './common';

/** The vane is white; this is the blush its tip takes. */
const BLUSH = 0xf7a7a1;
/** The arm of the wing: a feather white, and pink along its underside (the lower of the two). */
const ARM = 0xeadfe4;
const ARM_UNDER = 0xf6c2cf;
/** Her ring, in silver, with a bead on it. */
const RING = 0xe3cfc6;
/** The rind of the melon, between its stripes. */
const RIND = 0x46ad55;
/** What overdrive does to a body: its colour is feedback, so the theme steps aside for it. */
const OVERDRIVE = 0xc8fbff;

/** World units between the roots of two flight feathers along the arm. */
const STRIDE = 8;
/** A flight feather's half-width as a share of its length: wide enough that neighbours overlap. */
const VANE = 0.165;

/**
 * 白羽双翼. The collision box is the wing's arm: a bar of white that breathes at rest and flares
 * when a ball lands. The flight feathers hang from under it, shortest and steepest at the middle
 * and longest at the tips, where they point almost straight out; the coverts peek from under its
 * lower edge over their roots. A landing fans the feathers out and throws a few loose (as
 * particles, see the theme's effects); they ease back. Her silver ring sits at the middle.
 */
export const paintPlumePaddle: PaddlePainter = (pen, f, c): void => {
  const rest = breathe(f.time, 2.0);
  const open = f.hit;
  const lean = leanOf(f.vx);
  const hh = f.hh;

  // The light the wings shed under themselves.
  pen.light(f.x, f.y + hh + 4, f.hw * 1.2, 11 + 2 * rest, c.primary, 0.14 + 0.5 * open, 0.3);

  // The flight feathers. There is one every so often along the arm, however long the arm has
  // grown, so a wide one is never sparse. The outermost go down first: each nearer the middle
  // lies over the root of the one beyond it.
  const count = Math.max(4, Math.round(f.hw / STRIDE));
  for (const side of [-1, 1]) {
    for (let i = count - 1; i >= 0; i--) {
      // 0 at the middle of the arm, 1 at its tip.
      const u = (i + 0.6) / (count - 0.4);
      const length = hh * (2.0 + 2.9 * Math.pow(u, 1.25)) * (1 + 0.24 * open);
      const flutter = Math.sin(f.time * 3.1 + i * 1.7 + side) * 0.03 * (0.5 + f.move);
      const angle = 1.38 - 1.34 * Math.pow(u, 1.15) - 0.33 * open + side * lean * 0.1 + flutter;
      const rot = side > 0 ? angle : Math.PI - angle;
      pen.sprite(
        SHAPE_FEATHER,
        f.x + side * f.hw * u + Math.cos(rot) * length * 0.5,
        f.y + hh * 0.2 + Math.sin(rot) * length * 0.5,
        length * 0.5,
        length * VANE,
        rot,
        BLUSH,
        0.97,
        {
          p0: 0.7,
          p1: 0.5 + 0.25 * u,
          p2: 0.9,
          flash: open * 0.35,
          halo: 0.14 + 0.3 * open,
        },
      );
    }
  }

  // The arm itself, on the collision box and no thicker: its underside in pink, the box's own
  // glow kept low so the white does not blow out and swallow the feathers' roots.
  pen.surface(f.x, f.y + hh * 0.32, f.hw - hh * 0.2, hh, ARM_UNDER, { radius: hh, halo: 0.3 * open });
  pen.surface(f.x, f.y, f.hw, hh * 0.94, f.overdrive ? OVERDRIVE : ARM, {
    radius: hh * 0.94,
    flash: open * 0.5,
    halo: 0.6 * open,
  });

  // The coverts: short feathers whose roots are hidden under the arm.
  const small = Math.max(3, Math.round(f.hw / (STRIDE * 1.5)));
  for (const side of [-1, 1]) {
    for (let i = small - 1; i >= 0; i--) {
      const u = (i + 0.7) / (small - 0.3);
      const length = hh * (1.5 + 1.0 * u) * (1 + 0.14 * open);
      const angle = 1.25 - 0.8 * u - 0.2 * open + side * lean * 0.08;
      const rot = side > 0 ? angle : Math.PI - angle;
      pen.sprite(
        SHAPE_FEATHER,
        f.x + side * f.hw * u + Math.cos(rot) * length * 0.5,
        f.y + hh * 0.72 + Math.sin(rot) * length * 0.5,
        length * 0.5,
        length * 0.2,
        rot,
        BLUSH,
        1,
        { p0: 0.4, p1: 0.35, p2: 0.8, flash: open * 0.35, halo: 0.1 + 0.25 * open },
      );
    }
  }

  // Her silver ring, at the root of the wings.
  const ring = hh * 0.52;
  pen.stroke(f.x, f.y, ring, ring, RING, 1.4, 0.95, ring);
  pen.surface(f.x, f.y, ring * 0.42, ring * 0.42, c.primary, { radius: ring * 0.42, halo: 0.4 + 0.5 * open });
};

/**
 * 翠纹圆瓜. A whole round melon just past the stock glow's hot centre, which the theme turns down
 * to a light pooled inside the rind: the stripes roll as it travels. A soft ring of pink light
 * hangs about it, well outside the rind, where the stock bloom has thinned: the ball is small, and
 * the ring is what finds it among the feathers.
 */
export const paintPlumeBall: BallPainter = (pen, f, c): void => {
  const a = f.alpha;
  // The rind rolls with the distance the ball has covered.
  const roll = (f.x - f.y) * 0.016 + f.time * 0.15;
  const r = f.r * 1.12;
  pen.sprite(SHAPE_MELON, f.x, f.y, r, r, 0, RIND, a, { p0: 1, p1: roll, p2: 0.55, halo: 0.22 });
  pen.ring(f.x, f.y, f.r * 1.7, 2.4, c.primary, 0.5 * a);
};
