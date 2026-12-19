import type { ThemeFacts } from '../types';

/**
 * TWINFALL as the shop, the save and the wallet mirror know it: names, prices and colours, and
 * nothing a renderer needs. The scene and the recipes it throws live in `../art/twinfall`.
 *
 * An original look that takes after the closing of a story told in the sky: two blue worlds drift
 * together over a dusk, touch in a burst of light, and settle into one cracked planet, while a
 * great tree and a white tower watch from the side columns. No film, mark or character of any
 * studio is used, and every name here is our own.
 */
export const TWINFALL: ThemeFacts<'twinfall'> = {
  id: 'twinfall',
  name: '双界黄昏',
  en: 'DUSKFALL',
  desc: '暮色里的双星：巨树与白塔静立两侧，两颗行星相触的一刻星芒绽开，拼合的大地裂出金红的光。',
  price: 4800,
  colors: {
    primary: 0xa78bff,
    secondary: 0x58c98a,
    highlight: 0xf2e9d8,
    accent: 0xe8b84a,
    depths: [0x100c1c, 0x1e1633, 0x342752],
  },
  paddle: {
    price: 1200,
    name: '流金巨枝',
    en: 'GILDED BOUGH',
    desc: '弹板主题：墨绿枝干描着翠绿边线，一道金色脉络在枝内流动，流光过处叶芽亮起，接球时整条脉络亮起。',
  },
  ball: {
    price: 1600,
    name: '蔚蓝行星',
    en: 'AZURE WORLD',
    desc: '球体主题：深蓝海面上浮着云，陆块与蓝色大气边清晰可见，缓缓转动。',
    glow: { glow: 0x6fa8ff, trail: 0xbcd8ff, core: 0xf2f7ff },
    // The planet is a body with a face of its own, so it takes less of the stock glow than a
    // comet (that glow is additive, and would bleach the sea into a pale disc), and it turns its
    // hot heart down to a soft light pooled inside the crust.
    halo: [0.55, 0.4],
    coreLight: 0.2,
  },
  bg: {
    price: 3000,
    name: '双星暮色',
    en: 'TWIN DUSK',
    desc: '背景主题：两颗行星自地平线两侧靠拢，相触绽出星芒，接缝亮成金红光河，此后拼合的星球蒙上紫色裂纹，巨树与白塔静立两侧。',
  },
};
