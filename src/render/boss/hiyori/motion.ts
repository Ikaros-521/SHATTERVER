import type { StageMotion } from '../stage/source';

/**
 * How 日和 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a small, patient drift, the way someone stands their ground
 * unhurried — and nothing is moved against anything else.
 */
export const hiyoriMotion: StageMotion = {
  // She stands on the air a little unsteadily, like a girl on a tower ledge: the whole of her
  // rises and settles, gently and a shade quickly.
  bob: (time) => Math.sin(time * 1.15) * 1.4,
  // A breath: a hundredth of her height, in and out — enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 0.9 + 0.3) * 0.6,
    y: Math.sin(frame.time * 1.15 + 0.8) * 0.3,
  }),
  // The clock on her back throws its gold about her crown and shoulders; her wings throw their
  // pale daylight-blue about her middle. Both warm a little as her pictures begin to change —
  // the clock winds itself as she wears — and the last picture, eyes closed, is the quietest
  // of all: the clock still lit, the wings gone to a whisper.
  lights: (stage) => [
    {
      x: 0,
      y: -46,
      reach: 54,
      color: 0xffd76a,
      alpha: 0.1 + 0.02 * Math.min(stage, 4),
      sharp: 0.35,
    },
    {
      x: -30,
      y: 56,
      reach: 110,
      color: 0x9fd8f0,
      alpha: stage >= 5 ? 0.04 : 0.09,
      sharp: 0.3,
    },
    {
      x: 34,
      y: 60,
      reach: 96,
      color: 0xdff2ff,
      alpha: stage >= 2 && stage < 5 ? 0.07 : 0.05,
      sharp: 0.3,
    },
  ],
  // She is a painting: a blow brightens her a little, it does not wash her out.
  flash: 0.14,
  // A change of picture is a bell struck: one clear breath of light, the clock's own gold.
  changeFlash: 0.45,
};
