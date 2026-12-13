import type { Color } from '../../batch';
import { SHAPE_DIAMOND, SHAPE_PLATE } from '../../shaders/sprites';

import type { BallPainter, PaddlePainter } from '../types';
import { breathe } from './common';

/**
 * The set's red and bone, in the frame's own units: the frame is tone mapped, so a colour that
 * should come out a strong red goes in hotter than the hex it will read as — and a bone any
 * hotter than this would bloom, and wash the thin red frame round it out.
 */
const RED: Color = [1.45, 0.1, 0.12];
const BONE: Color = [1.05, 1.02, 0.97];
const MINT: Color = [0.12, 1.3, 0.72];

/** What overdrive does to the plate: its body colour is feedback, so the theme steps aside for it. */
const OVERDRIVE: Color = [0.62, 0.84, 0.9];

/** 绯框白板. The collision box is the plate itself: bone, its four corners cut, in a red frame
 * two units wide. At its heart a mint diamond, the ball's own mark, which grows and lights when a
 * ball lands. The slivers and the ring are the theme's effects. */
export const paintValorPaddle: PaddlePainter = (pen, f, c): void => {
  const rest = breathe(f.time, 1.6);
  const open = f.hit;
  const face = f.overdrive ? OVERDRIVE : BONE;
  const trim = f.overdrive ? OVERDRIVE : RED;

  // The frame, a little past the collision box on every side; the face set into it. Both are
  // cut at all four corners, the frame's cuts set back so its width holds all the way round.
  pen.sprite(SHAPE_PLATE, f.x, f.y, f.hw + 2.2, f.hh + 2.2, 0, trim, 1, {
    p0: 0.8,
    p1: 15,
    p2: 0.5,
    flash: open * 0.15,
    halo: 0.2 + 0.3 * open,
    pad: 6,
  });
  pen.sprite(SHAPE_PLATE, f.x, f.y, f.hw - 0.2, f.hh - 0.2, 0, face, 1, {
    p0: 0.82,
    p1: 15,
    p2: 0.9,
    flash: open * 0.2,
    pad: 4,
  });

  // The mark at its heart: a mint diamond, the ball's own, and the one cool note on the plate.
  // It grows a third and lights when a ball lands.
  const heart = 5.5 * (1 + 0.35 * open);
  pen.sprite(SHAPE_DIAMOND, f.x, f.y, heart, heart, 0, MINT, 1, {
    p0: 1,
    p2: 2,
    flash: open * 0.35,
    halo: 0.15 + 0.35 * open,
    pad: 4,
  });

  // Light on the plate only when a ball lands, and a wash of red under it at rest.
  pen.light(f.x, f.y, f.hw * 0.8, 9, c.primary, 0.22 * open, 0.5);
  pen.light(f.x, f.y + f.hh + 5, f.hw * 1.1, 9 + 2 * rest, c.primary, 0.1 + 0.3 * open, 0.3);
};

/**
 * 菱环核心. A red diamond ring turning slowly about the stock hot core, and far enough out to
 * clear it: the stock glow layers are additive and go on over everything a painter draws, so
 * anything within about one and a half radii of the centre is bleached by them. The ring is a
 * thin one, so it reads as a line drawn round the light and not as a second body.
 */
export const paintValorBall: BallPainter = (pen, f): void => {
  const a = f.alpha;
  const spin = f.time * 1.4 + f.x * 0.02;
  const ring = f.r * 2.4;
  pen.sprite(SHAPE_DIAMOND, f.x, f.y, ring, ring, spin, RED, a, {
    p0: 1,
    p1: 0.74,
    p2: 0,
    halo: 0.18,
    pad: 6,
  });
};
