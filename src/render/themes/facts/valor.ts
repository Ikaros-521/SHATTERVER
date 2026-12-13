import type { ThemeFacts } from '../types';

/**
 * VALOR as the shop, the save and the wallet mirror know it: names, prices and colours, and
 * nothing a renderer needs. The scene and the recipes it throws live in `../art/valor`.
 *
 * An original look that takes after the flat, slanted drawing of a stage before a match: red,
 * bone and deep blue, cut corners and lines one unit up for every two across. No name, mark or
 * artwork of any one game is used.
 */
export const VALOR: ThemeFacts<'valor'> = {
  id: 'valor',
  name: '绯红赛场',
  en: 'CRIMSON ARENA',
  desc: '深蓝看台配斜切红板与米白细线：绯框白板、菱环核心，看台灯点缓缓明灭。',
  price: 4800,
  colors: {
    primary: 0xff4655,
    secondary: 0x3de0d2,
    highlight: 0xece8e1,
    accent: 0xff4655,
    depths: [0x0f1923, 0x1f2b34, 0x39434b],
  },
  paddle: {
    price: 1200,
    name: '绯框白板',
    en: 'CUT-CORNER PLATE',
    desc: '弹板主题：四角斜切的米白板描着红边，板心一颗青色菱心，接球时亮起放大。',
  },
  ball: {
    price: 1600,
    name: '菱环核心',
    en: 'DIAMOND RING CORE',
    desc: '球体主题：红色菱环绕着白热核心缓缓转动，身后散落红色光点。',
    glow: { glow: 0xff6a76, trail: 0xffd9dc, core: 0xfff3ee },
    // A ring has no face of its own, so the stock glow stays a comet's; only its bloom is eased,
    // or the white heart would wash the thin lines out to where the ring is drawn.
    halo: [0.72, 0.5],
  },
  bg: {
    price: 3000,
    name: '深蓝赛场',
    en: 'DEEP BLUE STAGE',
    desc: '背景主题：深蓝场地与红色斜板，看台灯点明灭，地面网格延伸到远处的一条红线，光条斜斜掠过两侧。',
  },
};
