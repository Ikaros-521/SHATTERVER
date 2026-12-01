import type { StageMotion } from '../stage/source';

/**
 * How 妮姆芙 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a quick little breath, quicker than the cast's, as if she were
 * hovering on her thin wings — and nothing is moved against anything else.
 */
export const nymphMotion: StageMotion = {
  // She flits where the sky queen hangs: the whole of her rises and settles, a little and often.
  bob: (time) => Math.sin(time * 1.6) * 1.1,
  // A breath: less than a hundredth of her height, in and out — enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 1.1 + 0.5) * 0.6,
    y: Math.sin(frame.time * 1.6) * 0.3,
  }),
  // Her headband's mechanical ears glow pale at her brow, brighter once her pictures begin to
  // sing; her wings throw their blue about her middle — dark in the picture that has lost them,
  // half back in the one that grows the first, brightest when both are home. The caramel apple
  // she leaves with gives its own warm light to the last picture alone.
  lights: (stage) => [
    {
      x: 0,
      y: -4,
      reach: 55,
      color: 0xdff3ff,
      alpha: 0.13 * (stage >= 2 ? 1.25 : 1),
      sharp: 0.35,
    },
    {
      x: -34,
      y: 72,
      reach: 125,
      color: 0x7ec8ff,
      alpha: stage === 3 ? 0.03 : stage === 4 ? 0.08 : stage === 5 ? 0.15 : 0.1,
      sharp: 0.3,
    },
    ...(stage === 5
      ? [
          {
            x: -6,
            y: 52,
            reach: 55,
            color: 0xffc86b,
            alpha: 0.13,
            sharp: 0.35,
          },
        ]
      : []),
  ],
  // She is a painting: a blow brightens her a little, it does not wash her out — she is struck
  // many times a second, and a whole picture lit by every blow is all light.
  flash: 0.14,
  // A change of picture is a moment: a breath of light as the new one settles.
  changeFlash: 0.45,
};
