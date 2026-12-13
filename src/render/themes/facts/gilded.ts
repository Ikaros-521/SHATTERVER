import type { ThemeFacts } from '../types';

/**
 * GILDED as the shop, the save and the wallet mirror know it: names, prices and colours, and
 * nothing a renderer needs. The scene and the recipes it throws live in `../art/gilded`.
 *
 * An original look that takes after the black and gold of a cup final: a night washed with gold,
 * laurel branches, gems set in rings, crimson underfoot. No name, mark or artwork of any one game
 * is used.
 */
export const GILDED: ThemeFacts<'gilded'> = {
  id: 'gilded',
  name: '鎏金之夜',
  en: 'GILDED NIGHT',
  desc: '黑金与绛红的庆典之夜：鎏金黑曜、鎏金菱核，金色尘埃在光里缓缓飘浮。',
  price: 4800,
  colors: {
    primary: 0xe8b84a,
    secondary: 0x9e1b32,
    highlight: 0xfff1c9,
    accent: 0xe8b84a,
    depths: [0x0b0810, 0x1a1020, 0x2c1a2a],
  },
  paddle: {
    price: 1200,
    name: '鎏金黑曜',
    en: 'GILDED OBSIDIAN',
    desc: '弹板主题：黑曜石色的板身描着金边，对角两角斜切，板心一颗绛红菱形宝石，接球时绽出金光。',
  },
  ball: {
    price: 1600,
    name: '鎏金菱核',
    en: 'GILDED GEM CORE',
    desc: '球体主题：金色菱形宝石绕着白热核心缓缓转动，外面一道绛红细环反向旋转。',
    glow: { glow: 0xffcf6a, trail: 0xffe9b0, core: 0xfff6e0 },
    // As with every ring: the stock glow stays a comet's, and only its bloom is eased, or the
    // white heart would wash the thin lines out to where the ring is drawn.
    halo: [0.74, 0.52],
  },
  bg: {
    price: 3000,
    name: '鎏金庆典',
    en: 'GILDED GALA',
    desc: '背景主题：黑金夜色里金色光线自高处缓缓转动，左侧两枝月桂枝叶向上舒展，右侧一枚金色圆章，绛红地毯上的金色网格延伸到远处。',
  },
};
