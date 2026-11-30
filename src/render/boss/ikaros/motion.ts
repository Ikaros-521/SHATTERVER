import type { StageMotion } from '../stage/source';

/**
 * How 伊卡洛斯 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a slow breath, and a lean that follows her sway — and nothing is
 * moved against anything else.
 *
 * PLACEHOLDER: her light stands where 苏棠's does, over 苏棠's cut, until her own sheet is cut;
 * the anchors below are re-read off that cut then.
 */
export const ikarosMotion: StageMotion = {
  // She hangs in the air she fell through: the whole of her rises and settles, a little.
  bob: (time) => Math.sin(time * 1.05) * 1.3,
  // A breath: less than a hundredth of her height, in and out — enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 0.7 + 0.4) * 0.5,
    y: Math.sin(frame.time * 1.05) * 0.3,
  }),
  // Her collar glows cool white at her throat, and her wings throw their pink on either side —
  // brighter from her third picture, the one her battle halo lights.
  lights: (stage) => [
    {
      x: -17,
      y: 117,
      reach: 130,
      color: 0xf4f9ff,
      alpha: 0.13 * (stage >= 2 ? 1.3 : 1),
      sharp: 0.3,
    },
    {
      x: -84,
      y: 40,
      reach: 120,
      color: 0xff9ad5,
      alpha: 0.11 * (stage >= 2 ? 1.25 : 1),
      sharp: 0.3,
    },
  ],
  // She is a painting: a blow brightens her a little, it does not wash her out — she is struck
  // many times a second, and a whole picture lit by every blow is all light.
  flash: 0.14,
  // A change of picture is a moment: a breath of light as the new one settles.
  changeFlash: 0.45,
};
