import type { ThemeFacts } from '../types';

/**
 * NEON as the shop, the save and the wallet mirror know it: names, prices and colours, and
 * nothing a renderer needs. The scene and the recipes it throws live in `../art/neon`.
 *
 * An original look that takes after the neon night city of an arcade cabinet: pink, cyan and
 * lemon over deep violet, edges split into their two colours as a picture that has slipped a
 * frame does. No name, mark or artwork of any one game is used.
 */
export const NEON: ThemeFacts<'neon'> = {
  id: 'neon',
  name: '错帧霓虹',
  en: 'GLITCH NEON',
  desc: '霓虹夜景掉了几帧：品红与青色错位的双色描边，像素核心，城市灯窗与条纹太阳。',
  price: 4800,
  colors: {
    primary: 0xff3df0,
    secondary: 0x3de8ff,
    highlight: 0xffe03d,
    accent: 0x3de8ff,
    depths: [0x120a1e, 0x22123a, 0x3a1a5c],
  },
  paddle: {
    price: 1200,
    name: '错位双框',
    en: 'SPLIT-FRAME PLATE',
    desc: '弹板主题：黑色板身，左缘青色、右缘品红，两边各错开一点像没对齐的画面，板心一道黄色折线。',
  },
  ball: {
    price: 1600,
    name: '像素核心',
    en: 'PIXEL CORE',
    desc: '球体主题：品红与青色的方块簇绕着白热核心错帧转动，身后散落品红光点。',
    glow: { glow: 0xff5cf0, trail: 0xffb4f6, core: 0xfff0fd },
    // The squares stand outside the stock glow's hot centre; a wider bloom would melt them.
    halo: [0.66, 0.46],
  },
  bg: {
    price: 3000,
    name: '霓虹夜城',
    en: 'NEON NIGHT CITY',
    desc: '背景主题：霓虹夜城的楼群与灯窗，条纹太阳落向地平线，青色网格铺到远处一条品红线，光条错位闪动。',
  },
};
