import type { ThemeFacts } from '../types';

/**
 * PLUME as the shop, the save and the wallet mirror know it: names, prices and colours, and
 * nothing a renderer needs. The scene and the recipes it throws live in `../art/plume`.
 */
export const PLUME: ThemeFacts<'plume'> = {
  id: 'plume',
  name: '天降晴空',
  en: 'FEATHERED SKY',
  desc: '蓝白色的夏日晴空：白羽双翼、翠纹圆瓜与丘上大树，白色羽毛缓缓飘落。',
  price: 4800,
  colors: {
    primary: 0xf7a7a1,
    secondary: 0x6197e8,
    highlight: 0xfffafb,
    accent: 0xff9db4,
    depths: [0x0e2d5c, 0x1b4f8e, 0x3f8fd0],
  },
  paddle: {
    price: 1200,
    name: '白羽双翼',
    en: 'WHITE WINGS',
    desc: '弹板主题：一对自中央舒展的白羽翼，羽尖带着淡粉，接球时张翼扬起几片羽毛。',
  },
  ball: {
    price: 1600,
    name: '翠纹圆瓜',
    en: 'ROUND MELON',
    desc: '球体主题：圆滚滚的西瓜裹着深绿瓜纹，泛着柔和的光，身后跟着小小的羽毛。',
    glow: { glow: 0xffb9cf, trail: 0xffd3de, core: 0xfff6f8 },
    // The melon is a body with a face of its own, so it takes less of the stock glow than a comet
    // (that glow is additive, and would bleach the rind into a pale disc), and it turns its hot
    // heart down to a soft light pooled inside the rind.
    halo: [0.62, 0.36],
    coreLight: 0.16,
  },
  bg: {
    price: 3000,
    name: '夏日晴空',
    en: 'SUMMER SKY',
    desc: '背景主题：小镇上空的夏日晴空，白云缓缓飘过，丘上大树与瓜田立在两侧，白色羽毛不断落下。',
  },
};
