import type { StageMotion } from '../stage/source';

/**
 * How 卡奥斯 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a child's quick drift, in and out of the dark she brought with her
 * — and nothing is moved against anything else.
 */
export const chaosMotion: StageMotion = {
  // She hangs in the water the sky fell into: the whole of her rises and settles, a little and
  // often, the way something floats rather than stands.
  bob: (time) => Math.sin(time * 1.25) * 1.2,
  // A breath: less than a hundredth of her height, in and out — enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 1.0 + 0.5) * 0.5,
    y: Math.sin(frame.time * 1.25) * 0.3,
  }),
  // Her eyes throw their violet about her brow — brighter once her pictures begin to change, for
  // every change of hers is an waking. Her steel wings throw a cold lavender about her middle —
  // dark in the picture where they shattered, and from the fourth picture on the cream feathers
  // she grew back throw their own warm light beside them.
  lights: (stage) => [
    {
      x: 0,
      y: -48,
      reach: 52,
      color: 0xc9a6ff,
      alpha: 0.13 * (stage >= 2 ? 1.25 : 1),
      sharp: 0.35,
    },
    {
      x: -38,
      y: 58,
      reach: 120,
      color: 0x8f7bff,
      alpha: stage === 2 ? 0.04 : 0.1,
      sharp: 0.3,
    },
    ...(stage >= 3
      ? [
          {
            x: 34,
            y: 62,
            reach: 90,
            color: 0xfff0c8,
            alpha: stage === 3 ? 0.08 : 0.13,
            sharp: 0.3,
          },
        ]
      : []),
  ],
  // She is a painting: a blow brightens her a little, it does not wash her out — she is struck
  // many times a second, and a whole picture lit by every blow is all light.
  flash: 0.14,
  // A change of picture is an evolution: the brightest breath of light of the cast's, as what she
  // is becoming settles over what she was.
  changeFlash: 0.5,
};
