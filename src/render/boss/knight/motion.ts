import type { StageMotion } from '../stage/source';

/**
 * How 诺瓦 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her nine pictures are nine drawings of her
 * wearing through, so all that moves is the whole of her — a slow breath, and a lean that
 * follows her sway — and nothing is moved against anything else.
 */
export const knightMotion: StageMotion = {
  // She stands her ground: the whole of her rises and settles, a little.
  bob: (time) => Math.sin(time * 1.25) * 1.2,
  // A breath: too little to see as a change of size, enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 0.85 + 0.3) * 0.6,
    y: Math.sin(frame.time * 1.25) * 0.3,
  }),
  // Her light is her own cold steel against her silver armour, and the blue sigil she carries;
  // it gutters as she weakens — out almost entirely by her last picture, so the change of
  // picture reads as more than a change of tone.
  lights: (stage) => [
    {
      x: -30,
      y: 96,
      reach: 110,
      color: 0xcfe0ff,
      alpha: Math.max(0.02, 0.15 - 0.018 * stage),
      sharp: 0.3,
    },
    {
      x: 96,
      y: 30,
      reach: 90,
      color: 0x6fb9ff,
      alpha: Math.max(0.01, 0.09 - 0.011 * stage),
      sharp: 0.3,
    },
  ],
  // She is a painting: a blow brightens her a little, it does not wash her out — she is struck
  // many times a second, and a whole picture lit by every blow is all light.
  flash: 0.14,
  // A change of picture is a moment: a breath of light as the new one settles.
  changeFlash: 0.45,
};
