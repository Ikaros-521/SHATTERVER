import type { StageMotion } from '../stage/source';

/**
 * How 苏棠 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a slow breath, and a lean that follows her sway — and nothing is
 * moved against anything else.
 */
export const floreMotion: StageMotion = {
  // She hangs in the air above her fallen petals: the whole of her rises and settles, a little.
  bob: (time) => Math.sin(time * 1.1) * 1.2,
  // A breath: less than a hundredth of her height, in and out — enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 0.75 + 0.2) * 0.5,
    y: Math.sin(frame.time * 1.1) * 0.3,
  }),
  // Her flower core glows warm gold at her chest, a touch brighter once her pictures begin to
  // cry out; her own rose halo hangs off her hair to one side, cooler than her core.
  lights: (stage) => [
    {
      x: -17,
      y: 117,
      reach: 130,
      color: 0xffe08a,
      alpha: 0.15 * (stage >= 2 ? 1.25 : 1),
      sharp: 0.3,
    },
    {
      x: -84,
      y: 40,
      reach: 110,
      color: 0xff9ec7,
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
