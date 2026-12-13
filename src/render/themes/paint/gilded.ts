import type { Color } from '../../batch';
import { SHAPE_DIAMOND, SHAPE_PLATE, SHAPE_STAR } from '../../shaders/sprites';

import type { BallPainter, PaddlePainter } from '../types';
import { breathe } from './common';

/**
 * The set's gold, in the frame's own units: the frame is tone mapped, so a colour that should
 * come out a rich gold goes in far hotter than the hex it will read as.
 */
const GOLD: Color = [1.9, 0.73, 0.22];
const PALE: Color = [2.1, 1.55, 0.8];
const CRIMSON: Color = [0.52, 0.085, 0.135];
const BLACK: Color = [0.05, 0.04, 0.045];

/** What overdrive does to the plate: its body colour is feedback, so the theme steps aside for it. */
const OVERDRIVE: Color = [0.62, 0.84, 0.9];

/** 鎏金黑曜. The collision box is the plate itself: black, two of its corners cut (the top left and
 * the bottom right), in a gold frame. At its heart a crimson gem in pale gold, which flares when a
 * ball lands, and a four-point sparkle at either end. The sparks and the ring are the theme's
 * effects. */
export const paintGildedPaddle: PaddlePainter = (pen, f, c): void => {
  const rest = breathe(f.time, 1.1);
  const open = f.hit;
  const body = f.overdrive ? OVERDRIVE : BLACK;
  const trim = f.overdrive ? OVERDRIVE : GOLD;

  // The frame, a little past the collision box on every side; the body set into it. Both are cut
  // in the same two corners, the frame's cut set back so its width holds along it.
  pen.sprite(SHAPE_PLATE, f.x, f.y, f.hw + 2.6, f.hh + 2.6, 0, trim, 1, {
    p0: 0.5,
    p1: 5,
    p2: 0.9,
    flash: open * 0.2,
    halo: 0.25 + 0.4 * open,
    pad: 6,
  });
  pen.sprite(SHAPE_PLATE, f.x, f.y, f.hw - 0.2, f.hh - 0.2, 0, body, 1, {
    p0: 0.52,
    p1: 5,
    p2: 1,
    flash: open * 0.15,
    pad: 4,
  });

  // The gem at its heart, in a pale setting: it grows a third and flares when a ball lands.
  const gem = 7.5 * (1 + 0.3 * open);
  pen.sprite(SHAPE_DIAMOND, f.x, f.y, gem, gem, 0, PALE, 1, {
    p0: 1,
    p2: 2,
    flash: open * 0.4,
    halo: 0.2 + 0.4 * open,
    pad: 4,
  });
  pen.sprite(SHAPE_DIAMOND, f.x, f.y, gem * 0.62, gem * 0.62, 0, c.secondary, 1, { p0: 1, p2: 2, pad: 3 });

  // A sparkle at either end, each on its own clock, so the plate never quite sits still.
  for (const side of [-1, 1]) {
    const twinkle = 0.55 + 0.45 * Math.sin(f.time * 2.3 + side * 1.7);
    const spark = 5.5 * (0.7 + 0.5 * twinkle);
    pen.sprite(
      SHAPE_STAR,
      f.x + side * f.hw * 0.58,
      f.y,
      spark,
      spark,
      0,
      c.highlight,
      0.55 + 0.45 * twinkle,
      { p0: 4, p1: 0.22, p2: 0, halo: 0.3 * twinkle, pad: 3 },
    );
  }

  // Light on the plate only when a ball lands, and a wash of gold under it at rest.
  pen.light(f.x, f.y, f.hw * 0.8, 9, c.primary, 0.25 * open, 0.5);
  pen.light(f.x, f.y + f.hh + 5, f.hw * 1.1, 8 + 2 * rest, c.primary, 0.1 + 0.3 * open, 0.3);
};

/**
 * 鎏金菱核. A gold gem turning slowly about the stock hot core, and far enough out to
 * clear it: the stock glow layers are additive and go on over everything a painter
 * draws, so anything within about one and a half radii of the centre is bleached by them. A thin
 * crimson ring turns the other way outside it.
 */
export const paintGildedBall: BallPainter = (pen, f): void => {
  const a = f.alpha;
  const spin = f.time * 1.1 + f.x * 0.02;
  const gem = f.r * 2.3;
  pen.sprite(SHAPE_DIAMOND, f.x, f.y, gem, gem, spin, GOLD, a, {
    p0: 1,
    p1: 0.5,
    p2: 0,
    halo: 0.2,
    pad: 6,
  });
  pen.sprite(SHAPE_DIAMOND, f.x, f.y, gem * 1.16, gem * 1.16, -spin * 0.6 + 0.785, CRIMSON, 0.9 * a, {
    p0: 0,
    p1: 0.88,
    halo: 0.1,
    pad: 6,
  });
};
