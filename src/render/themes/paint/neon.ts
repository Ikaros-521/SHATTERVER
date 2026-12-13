import type { Color } from '../../batch';
import { SHAPE_PLATE, SHAPE_PIXELS, SHAPE_ZIG } from '../../shaders/sprites';

import type { BallPainter, PaddlePainter } from '../types';
import { breathe } from './common';

/**
 * The set's colours, in the frame's own units: the frame is tone mapped, so a colour that should
 * come out a strong pink or cyan goes in far hotter than the hex it will read as.
 */
const PINK: Color = [1.95, 0.07, 1.55];
const CYAN: Color = [0.1, 1.75, 2.05];
const LEMON: Color = [2.1, 1.85, 0.2];
const BLACK: Color = [0.05, 0.04, 0.045];

/** What overdrive does to the plate: its body colour is feedback, so the theme steps aside for it. */
const OVERDRIVE: Color = [0.62, 0.84, 0.9];

/** 错位双框. The collision box is the plate itself: black, all four corners cut, in a frame that
 * has slipped a frame — a cyan plate shifted left and cut on one diagonal under a pink one shifted
 * right and cut on the other, so each corner shows one colour only. A lemon zigzag runs through
 * it. The slivers and the ring are the theme's effects. */
export const paintNeonPaddle: PaddlePainter = (pen, f, c): void => {
  const rest = breathe(f.time, 1.6);
  const open = f.hit;
  const body = f.overdrive ? OVERDRIVE : BLACK;
  const warm = f.overdrive ? OVERDRIVE : PINK;
  const cool = f.overdrive ? OVERDRIVE : CYAN;

  // The two frames, each a little past the collision box on every side and a little off it.
  pen.sprite(SHAPE_PLATE, f.x - 1.6, f.y, f.hw + 1.8, f.hh + 1.8, 0, cool, 1, {
    p0: 0.6,
    p1: 10,
    p2: 0,
    flash: open * 0.2,
    halo: 0.25 + 0.4 * open,
    pad: 6,
  });
  pen.sprite(SHAPE_PLATE, f.x + 1.6, f.y, f.hw + 1.8, f.hh + 1.8, 0, warm, 1, {
    p0: 0.6,
    p1: 5,
    p2: 0,
    flash: open * 0.2,
    halo: 0.25 + 0.4 * open,
    pad: 6,
  });

  // The body set into them, cut at all four corners: through each cut one frame alone shows.
  pen.sprite(SHAPE_PLATE, f.x, f.y, f.hw + 0.2, f.hh - 0.6, 0, body, 1, {
    p0: 0.5,
    p1: 15,
    p2: 0.6,
    flash: open * 0.15,
    pad: 4,
  });

  // The zigzag through its heart, in lemon: the one warm note drawn across the black.
  pen.sprite(SHAPE_ZIG, f.x, f.y, f.hw * 0.72, f.hh - 1, 0, LEMON, 1, {
    p0: 6,
    p1: 0.28,
    p2: 0,
    flash: open * 0.3,
    halo: 0.15 + 0.3 * open,
    pad: 3,
  });

  // Light on the plate only when a ball lands, and a wash of pink under it at rest.
  pen.light(f.x, f.y, f.hw * 0.8, 9, c.primary, 0.25 * open, 0.5);
  pen.light(f.x, f.y + f.hh + 5, f.hw * 1.1, 8 + 2 * rest, c.primary, 0.1 + 0.3 * open, 0.3);
};

/**
 * 像素核心. Two clusters of squares turning against each other about the stock hot core, and far
 * enough out to clear it: the stock glow layers are additive and go on over everything a painter
 * draws, so anything within about one and a half radii of the centre is bleached by them. The
 * pink one is drawn a little off the cyan one, as a picture that has slipped a frame is.
 */
export const paintNeonBall: BallPainter = (pen, f): void => {
  const a = f.alpha;
  const spin = f.time * 0.8 + f.x * 0.02;
  const far = f.r * 2.3;
  pen.sprite(SHAPE_PIXELS, f.x + 1.2, f.y, far, far, spin, PINK, a, {
    p0: 4,
    p1: 0.62,
    p2: 0.37,
    halo: 0.2,
    pad: 6,
  });
  pen.sprite(SHAPE_PIXELS, f.x - 1.2, f.y, far * 0.82, far * 0.82, -spin * 1.3, CYAN, 0.85 * a, {
    p0: 4,
    p1: 0.5,
    p2: 0.71,
    halo: 0.15,
    pad: 6,
  });
};
