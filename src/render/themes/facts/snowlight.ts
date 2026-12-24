import type { ThemeFacts } from '../types';

/**
 * SNOWLIGHT as the shop, the save and the wallet mirror know it: names, prices and colours, and
 * nothing a renderer needs. The scene and the recipes it throws live in `../art/snowlight`.
 *
 * An original look: a night of snow under an aurora, a spruce strung with lamps in one column and
 * a wreath with bells in the other, and the paddle and the ball as peppermint sweets. No season,
 * feast or mark of anyone's is named by anything here, on purpose: the set is winter and sweets,
 * and the platform's review reads names as squarely as it reads pictures (see AGENTS.md §2).
 */
export const SNOWLIGHT: ThemeFacts<'snowlight'> = {
  id: 'snowlight',
  name: '雪夜灯树',
  en: 'SNOWLIGHT EVE',
  desc: '极光下的雪夜：一株挂满彩灯的云杉亮着暖光，松枝花环垂着铃铛，远处雪岭的林线上有零星灯火，雪片缓缓飘落。',
  price: 4800,
  colors: {
    primary: 0x5fe6b4,
    secondary: 0x2f9e62,
    highlight: 0xf6fbff,
    accent: 0xf3c766,
    depths: [0x060b1c, 0x0c1834, 0x173258],
  },
  paddle: {
    price: 1200,
    name: '薄荷糖杖',
    en: 'PEPPERMINT CANE',
    desc: '弹板主题：红白斜纹的薄荷糖杖，顶上覆着一道雪；接球时糖纹轻轻一滑、两端亮起星芒。',
  },
  ball: {
    price: 1600,
    name: '薄荷糖球',
    en: 'PEPPERMINT SWIRL',
    desc: '球体主题：白色薄荷糖盘，红色纹路自中心旋出，随飞行缓缓转动。',
    glow: { glow: 0xff6472, trail: 0xffb3ba, core: 0xfff4ec },
    // The sweet is a body with a face of its own: the stock hot centre, laid over it additively,
    // would wash the arms out of its middle, so it is turned down to a gloss, and the wide halo
    // and the bloom stay low so the disc reads as a sweet and not as a lamp.
    halo: [0.55, 0.34],
    coreLight: 0.1,
  },
  bg: {
    price: 3000,
    name: '极光雪夜',
    en: 'AURORA SNOWFALL',
    desc: '背景主题：极光与星子在夜空缓缓流动，雪岭下是一片亮着零星灯火的林线，左侧灯树上的彩灯逐颗流动，右侧花环轻轻摆动。',
  },
};
