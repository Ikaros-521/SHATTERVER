import type { StageMotion } from '../stage/source';

/**
 * How 妮姆芙 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a quick little breath, quicker than the cast's, as if she were
 * hovering on her thin wings — and nothing is moved against anything else.
 *
 * PLACEHOLDER: her light stands where 苏棠's does, over 苏棠's cut, until her own sheet is cut;
 * the anchors below are re-read off that cut then.
 */
export const nymphMotion: StageMotion = {
  // She flits where the sky queen hangs: the whole of her rises and settles, a little and often.
  bob: (time) => Math.sin(time * 1.6) * 1.1,
  // A breath: less than a hundredth of her height, in and out — enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 1.1 + 0.5) * 0.6,
    y: Math.sin(frame.time * 1.6) * 0.3,
  }),
  // Her headband's mechanical ears glow pale at either temple, and her wings throw their blue
  // about her — gone dark in the picture that has lost them, and brightest in the one that has
  // grown them back.
  lights: (stage) => [
    {
      x: -17,
      y: 117,
      reach: 120,
      color: 0xdff3ff,
      alpha: 0.12 * (stage >= 2 ? 1.25 : 1),
      sharp: 0.3,
    },
    {
      x: -84,
      y: 40,
      reach: 130,
      color: 0x7ec8ff,
      alpha: 0.1 * (stage === 3 ? 0.35 : stage >= 4 ? 1.5 : 1),
      sharp: 0.3,
    },
  ],
  // She is a painting: a blow brightens her a little, it does not wash her out — she is struck
  // many times a second, and a whole picture lit by every blow is all light.
  flash: 0.14,
  // A change of picture is a moment: a breath of light as the new one settles.
  changeFlash: 0.45,
};
