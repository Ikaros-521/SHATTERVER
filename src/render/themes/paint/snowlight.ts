import type { Color } from '../../batch';
import { SHAPE_CANE, SHAPE_MINT, SHAPE_STAR } from '../../shaders/sprites';

import type { BallPainter, PaddlePainter } from '../types';
import { breathe } from './common';

/**
 * The set's colours, in the frame's own units: the frame is tone mapped, so a colour that should
 * come out a candy red goes in hotter than the hex it will read as.
 */
const CANDY: Color = [0.92, 0.04, 0.055];
/** What overdrive does to the cane: its body colour is feedback, so the theme steps aside for it. */
const OVERDRIVE: Color = [0.45, 0.85, 1.0];

/** Seconds for the stripes to creep by one of their own widths while the cane is at rest. */
const CREEP = 1 / 16;

/**
 * 薄荷糖杖. The collision box is the cane itself: round-ended, wound with red and white stripes
 * that creep along it all the while and slide a little way when a ball lands, with a ridge of snow
 * lying along its top edge and a sparkle at either end. Overdrive turns the ground of it to ice,
 * since its own colour is feedback. The sugar shaken off it and the ring are the theme's effects.
 */
export const paintSnowlightPaddle: PaddlePainter = (pen, f, c): void => {
  const rest = breathe(f.time, 1.4);
  const open = f.hit;
  const ground = f.overdrive ? OVERDRIVE : CANDY;

  pen.sprite(SHAPE_CANE, f.x, f.y, f.hw, f.hh, 0, ground, 1, {
    p0: 1,
    p1: f.time * CREEP + open * 0.12,
    p2: 0.6,
    flash: open * 0.06,
    halo: 0.18 + 0.2 * open,
    pad: 5,
  });

  // A sparkle at either end, each on its own clock, so the cane never quite sits still.
  for (const side of [-1, 1]) {
    const twinkle = 0.55 + 0.45 * Math.sin(f.time * 2.3 + side * 1.7);
    const spark = 5.5 * (0.7 + 0.5 * twinkle) * (1 + 0.2 * open);
    pen.sprite(
      SHAPE_STAR,
      f.x + side * f.hw * 0.82,
      f.y - f.hh * 0.2,
      spark,
      spark,
      0,
      c.highlight,
      0.5 + 0.5 * twinkle,
      { p0: 4, p1: 0.22, p2: 0.3, halo: 0.3 * twinkle, pad: 3 },
    );
  }

  // Light on the cane only when a ball lands, and a wash of its own colour under it at rest.
  pen.light(f.x, f.y, f.hw * 0.8, 9, ground, 0.1 * open, 0.5);
  pen.light(f.x, f.y + f.hh + 5, f.hw * 1.1, 8 + 2 * rest, ground, 0.06 + 0.14 * open, 0.3);
};

/**
 * 薄荷糖球. A round white sweet with arms of red winding out from its middle, turning with the
 * distance the ball has covered. It is drawn whole: the stock glow layers are additive and go on
 * over it, so the set turns them down to a gloss and a soft red bloom, and what finds the ball
 * against the snow is the disc itself.
 */
export const paintSnowlightBall: BallPainter = (pen, f): void => {
  const a = f.alpha;
  const roll = (f.x - f.y) * 0.012 + f.time * 0.5;
  const r = f.r * 1.16;
  pen.sprite(SHAPE_MINT, f.x, f.y, r, r, 0, CANDY, a, {
    p0: 1,
    p1: roll,
    p2: 0.3,
    halo: 0.14,
    pad: 5,
  });
};
