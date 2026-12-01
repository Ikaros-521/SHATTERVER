import type { StageMotion } from '../stage/source';

/**
 * How 伊卡洛斯 moves and what light she throws, over her stage pictures: the one page of her
 * rendering that is hers and not the template's. Her pictures are whole drawings, so all that
 * moves is the whole of her — a slow breath, and a lean that follows her sway — and nothing is
 * moved against anything else.
 *
 * The light is placed off her cut (`layout.ts`, eyes 20 apart, the middle between them the
 * origin): her collar two dozen units under it, her wings' roots about eighty to either side
 * and fifty-six down, the watermelon she gathers up in her last picture at her left hip.
 */
export const ikarosMotion: StageMotion = {
  // She hangs in the air she fell through: the whole of her rises and settles, a little.
  bob: (time) => Math.sin(time * 1.05) * 1.3,
  // A breath: less than a hundredth of her height, in and out — enough that she is not a sticker.
  move: (frame) => ({
    x: Math.sin(frame.time * 0.7 + 0.4) * 0.5,
    y: Math.sin(frame.time * 1.05) * 0.3,
  }),
  lights: (stage) => {
    // Her wings throw their pink while they stand: most at their fullest (her third picture),
    // guttering through the two that follow, and hardly anything once they are furled.
    const wing = [1, 1.1, 1.35, 0.85, 0.45, 0.4][stage] ?? 1;
    return [
      {
        x: 0,
        y: 24,
        reach: 80,
        color: 0xf4f9ff,
        alpha: 0.13 * (stage >= 2 && stage <= 4 ? 1.3 : 1),
        sharp: 0.3,
      },
      {
        x: -78,
        y: 56,
        reach: 125,
        color: 0xff9ad5,
        alpha: 0.12 * wing,
        sharp: 0.3,
      },
      {
        x: 78,
        y: 56,
        reach: 125,
        color: 0xff9ad5,
        alpha: 0.12 * wing,
        sharp: 0.3,
      },
      // The watermelon, in the one picture that has it: a cool green the rest of her never wears.
      ...(stage === 5
        ? [
            {
              x: -37,
              y: 66,
              reach: 90,
              color: 0x6fcf7a,
              alpha: 0.14,
              sharp: 0.3,
            },
          ]
        : []),
    ];
  },
  // She is a painting: a blow brightens her a little, it does not wash her out — she is struck
  // many times a second, and a whole picture lit by every blow is all light.
  flash: 0.14,
  // A change of picture is a moment: a breath of light as the new one settles.
  changeFlash: 0.45,
};
