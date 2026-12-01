import type { StageMotion } from '../stage/source';

/**
 * How 阿斯特蕾亚 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a quick breath, and a lean that follows her sway — and nothing is
 * moved against anything else. She is the cast's quickest, so her breath is too.
 */
export const astraeaMotion: StageMotion = {
  // She stands on the air in front of the gate: a fighter's bounce, a little quicker than the
  // rest of the cast's drift.
  bob: (time) => Math.sin(time * 1.35) * 1.4,
  // A breath: less than a hundredth of her height, in and out — enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 0.9 + 0.5) * 0.5,
    y: Math.sin(frame.time * 1.35) * 0.3,
  }),
  // Her collar glows warm gold at her throat; her shield throws its blue from her right side —
  // from the fourth picture on, that side has no shield to light, and the blue goes out with it.
  lights: (stage) => [
    {
      x: 1,
      y: 32,
      reach: 120,
      color: 0xffd27a,
      alpha: 0.14 * (stage >= 2 ? 1.25 : 1),
      sharp: 0.3,
    },
    {
      x: 64,
      y: 42,
      reach: 130,
      color: 0x7fb8ff,
      alpha: stage < 3 ? 0.13 * (stage === 2 ? 1.5 : 1) : 0,
      sharp: 0.35,
    },
  ],
  // She is a painting: a blow brightens her a little, it does not wash her out — she is struck
  // many times a second, and a whole picture lit by every blow is all light.
  flash: 0.14,
  // A change of picture is a moment: a breath of light as the new one settles — and the one
  // where her shield comes off her is the brightest of them.
  changeFlash: 0.45,
};
