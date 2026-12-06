import type { ThemeFacts } from '../types';

/**
 * CLOUDSEA as the shop, the save and the wallet mirror know it: names, prices and colours, and
 * nothing a renderer needs. The scene and the recipes it throws live in `../art/cloudsea`.
 */
export const CLOUDSEA: ThemeFacts<'cloudsea'> = {
  id: 'cloudsea',
  name: '云上古城',
  en: 'SKYBORNE RUINS',
  desc: '蓝金色的云上晴空：棱光薄翼、金环光珠与云海之上的白石遗迹。',
  price: 4800,
  colors: {
    primary: 0xf6d98e,
    secondary: 0x8fb0ee,
    highlight: 0xfffbef,
    accent: 0xf3d27a,
    depths: [0x0a1a40, 0x1d4480, 0x6fa3dc],
  },
  paddle: {
    price: 1200,
    name: '棱光薄翼',
    en: 'PRISM WINGS',
    desc: '弹板主题：几片透光的棱彩薄翼自弹板两侧舒展，接球时轻轻扇动，散出虹彩小泡。',
  },
  ball: {
    price: 1600,
    name: '金环光珠',
    en: 'GOLD-RINGED ORB',
    desc: '球体主题：金白色的光珠外绕一圈细蓝环，三颗棱彩小珠随它流转，身后飘着虹彩小泡。',
    glow: { glow: 0xf6d98e, trail: 0xffe7a8, core: 0xfff6dc },
    // A little less of the stock bloom than a comet's: the ring and the beads ride at two radii,
    // and a full bloom washes them out to a pale disc.
    halo: [0.85, 0.6],
  },
  bg: {
    price: 3000,
    name: '云海遗迹',
    en: 'CLOUD SEA RUINS',
    desc: '背景主题：云海之上的晴空，白石柱廊立在云间，一棵巨树伸向天光，金色的叶子缓缓飘落。',
  },
};
