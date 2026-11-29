import type { ThemeFacts } from '../types';

/**
 * WASTELAND as the shop, the save and the wallet mirror know it: names, prices and colours, and
 * nothing a renderer needs. The scene and the recipes it throws live in `../art/wasteland`.
 */
export const WASTELAND: ThemeFacts<'wasteland'> = {
  id: 'wasteland',
  name: '锈色荒原',
  en: 'RUST WASTELAND',
  desc: '橙红色的黄昏荒原：锈蚀钢梁、齿轮核心与落日下的台地。',
  price: 4800,
  colors: {
    primary: 0xf5a93f,
    secondary: 0xd2632b,
    highlight: 0xffe6b8,
    accent: 0xff9a45,
    depths: [0x140809, 0x33140f, 0x6b2a14],
  },
  paddle: {
    price: 1200,
    name: '锈蚀钢梁',
    en: 'RUST GIRDER',
    desc: '弹板主题：一段铆接的锈蚀钢梁，两端六角螺帽，中央齿轮随移动滚动，扬起沙尘。',
  },
  ball: {
    price: 1600,
    name: '齿轮核心',
    en: 'GEAR CORE',
    desc: '球体主题：带齿的钢环裹着炽白核心，拖尾迸出火星。',
    glow: { glow: 0xff8f3a, trail: 0xffc070, core: 0xfff0d2 },
    // Less of the stock bloom than a comet's: it is additive, and would bleach the steel ring
    // about the core into a pale halo.
    halo: [0.72, 0.36],
  },
  bg: {
    price: 3000,
    name: '黄昏荒原',
    en: 'DUSK BADLANDS',
    desc: '背景主题：落日下的台地与裂纹大地，电线杆一路远去，风车仍在慢转。',
  },
};
