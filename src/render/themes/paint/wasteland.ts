import { TAU } from '../../../core/math';
import { SHAPE_ARC, SHAPE_GEAR, SHAPE_GIRDER } from '../../shaders/sprites';

import type { BallPainter, PaddlePainter } from '../types';
import { breathe, leanOf } from './common';

/** The rust on the theme's iron: every steel shape takes it and lays its bare metal under it. */
const RUST = 0xd2632b;

/** What overdrive does to the iron: its body colour is feedback, so the theme steps aside for it. */
const OVERDRIVE = 0x9fd7e6;

/**
 * 锈蚀钢梁. The collision box is the beam itself: a length of riveted steel plate, rust in
 * blotches and in streaks, a pale rim of sky light along its top. A hex nut caps either end. In
 * the middle a gear turns with the paddle's travel, as though the beam ran along a rack, and
 * jumps a tooth when a ball lands. The dust and the sparks are the theme's effects.
 */
export const paintWastelandPaddle: PaddlePainter = (pen, f, c): void => {
  const rest = breathe(f.time, 1.4);
  const open = f.hit;
  const lean = leanOf(f.vx);

  // The beam, on the collision box and no thicker. Dark steel that keeps its own colour under the
  // frame's bloom: it lights up when a ball lands, and only then.
  pen.sprite(SHAPE_GIRDER, f.x, f.y, f.hw, f.hh, 0, f.overdrive ? OVERDRIVE : RUST, 1, {
    p0: 0.85,
    p1: 9,
    p2: 1,
    flash: open * 0.6,
    halo: 0.5 * open,
    pad: 6,
  });

  // A nut on either end, set a little further out on a landing and leaning with a swipe.
  const nut = f.hh * 1.18;
  for (const side of [-1, 1]) {
    pen.sprite(
      SHAPE_GEAR,
      f.x + side * (f.hw - nut * 0.2 + 2 + 3 * open),
      f.y + side * lean * 1.2,
      nut,
      nut,
      side * 0.26,
      f.overdrive ? OVERDRIVE : RUST,
      1,
      { p0: 6, p1: 0.13, p2: -0.42, flash: open * 0.4, halo: 0.12 + 0.4 * open, pad: 6 },
    );
  }

  // The gear: it turns as the paddle travels, a tooth further on a landing.
  const gear = f.hh * 1.62;
  const grown = gear * (1 + 0.06 * open);
  pen.sprite(
    SHAPE_GEAR,
    f.x,
    f.y,
    grown,
    grown,
    f.x / gear + open * (TAU / 9),
    f.overdrive ? OVERDRIVE : RUST,
    1,
    {
      p0: 9,
      p1: 0.2,
      p2: 0.56,
      flash: open * 0.5,
      halo: 0.1 + 0.55 * open,
      pad: 7,
    },
  );

  // Heat in the hub — only when a ball lands: at rest the gear is iron, and any light laid over
  // it lifts the whole wheel to a pale disc — and a wash of dusty light under the beam.
  pen.light(f.x, f.y, gear * 0.9, gear * 0.9, c.primary, 0.9 * open, 0.55);
  pen.light(f.x, f.y + f.hh + 5, f.hw * 1.22, 13 + 3 * rest, c.primary, 0.22 + 0.5 * open, 0.3);
};

/**
 * 齿轮核心. A toothed steel ring about the stock hot core, and far enough out to clear it: the
 * stock glow layers are additive and go on over everything a painter draws, so anything within
 * about one and a half radii of the centre is bleached by them. The ring is dark iron from 1.6 to
 * 2 radii, where the glow has thinned enough to leave it its colour and lights it from within. A
 * sweep of light goes round just outside it.
 */
export const paintWastelandBall: BallPainter = (pen, f, c): void => {
  const a = f.alpha;
  const spin = f.time * 1.5 + f.x * 0.02;
  const ring = f.r * 2.0;
  pen.sprite(SHAPE_GEAR, f.x, f.y, ring, ring, spin, c.secondary, a, {
    p0: 10,
    p1: 0.16,
    p2: -0.8,
    halo: 0.15,
    pad: 6,
  });
  pen.sprite(SHAPE_ARC, f.x, f.y, ring * 1.05, ring * 1.05, 0, c.highlight, 0.5 * a, {
    p0: 0.05,
    p1: -spin,
    p2: 2.0,
  });
};
