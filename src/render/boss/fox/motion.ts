import type { StageMotion } from '../stage/source';

/**
 * How 灼华 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a slow breath, and a lean that follows her sway — and nothing is
 * moved against anything else.
 */
export const foxMotion: StageMotion = {
  // She hangs in the air: the whole of her rises and settles, a little.
  bob: (time) => Math.sin(time * 1.2) * 1.2,
  // A breath: a hundredth of her height, in and out — too little to see as a change of size,
  // enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 0.9 + 0.2) * 0.6,
    y: Math.sin(frame.time * 1.2) * 0.3,
  }),
  // Her foxfire hangs about her, cold azure against her warm gold; a touch brighter once the
  // mask is on (her last two pictures).
  lights: (stage) => [
    {
      x: -72,
      y: 40,
      reach: 120,
      color: 0x9adfff,
      alpha: 0.16 * (stage >= 2 ? 1.3 : 1),
      sharp: 0.3,
    },
    {
      x: 88,
      y: 96,
      reach: 100,
      color: 0xffe08a,
      alpha: 0.1,
      sharp: 0.3,
    },
  ],
  // She is a painting: a blow brightens her a little, it does not wash her out — she is struck
  // many times a second, and a whole picture lit by every blow is all light.
  flash: 0.14,
  // A change of picture is a moment: a breath of light as the new one settles.
  changeFlash: 0.45,
};
