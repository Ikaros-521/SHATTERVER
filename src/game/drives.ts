import type { Starter } from './starters';

/** A primary replaces the usual opening grants. The two upgrades are ordinary draft picks. */
const definitions = [
  {
    id: 'starcore',
    name: '聚能星球',
    en: 'STAR CORE',
    color: 0xffc249,
    desc: '击碎砖块加速蓄力。星球蓄满后沿挡板正上方贯穿砖阵。',
    upgrades: ['bigball', 'split'],
  },
  {
    id: 'crescent',
    name: '弧光斩',
    en: 'CRESCENT',
    color: 0x82ffe2,
    desc: '两端亮起时接主球挥出光弧。横滑接球打出交叉双弧。',
    upgrades: ['calibration', 'shock'],
  },
  {
    id: 'flarejet',
    name: '熔流喷涌',
    en: 'FLARE',
    color: 0xff8652,
    desc: '挡板周期喷出扇形火焰。移动扫过砖阵，接主球加快下一轮。',
    upgrades: ['wide', 'fire'],
  },
  {
    id: 'tidejet',
    name: '潮汐水柱',
    en: 'TIDAL JET',
    color: 0x5ecfff,
    desc: '水柱周期冲刷砖块。移动水柱托起主球，加速送回上方。',
    upgrades: ['frost', 'shock'],
  },
  {
    id: 'coalesce',
    name: '星球吞并',
    en: 'COALESCE',
    color: 0xd09bff,
    desc: '靠近的主球自动合成巨球。命中三次或到时散开，放出子球。',
    upgrades: ['multiball', 'explosive'],
  },
] as const;

export type Drive = (typeof definitions)[number] & Starter;
export type DriveId = Drive['id'];
export const DRIVES: Drive[] = definitions.map((d) => ({ ...d, grants: {}, crystals: 0 }));
export function driveById(id: string | null): Drive | undefined {
  return DRIVES.find((d) => d.id === id);
}
