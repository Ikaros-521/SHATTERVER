/** Static content definitions: chapters, level mutators, bosses, elemental reactions, combo tiers. */

import type { CharacterAttack } from '../bossShots';

export interface ChapterDef {
  name: string;
  en: string;
  /** Background palette (nebula low, nebula high, deep base) as 0xRRGGBB. */
  bg: [number, number, number];
  /** Brick colours, cycled by row. */
  bricks: number[];
  accent: number;
  places: string[];
}

export const CHAPTERS: ChapterDef[] = [
  {
    name: '霓虹都市',
    en: 'NEON CITY',
    bg: [0x123a6e, 0x7a1450, 0x050816],
    bricks: [0x27e0ff, 0xff2fb0, 0x3d7bff, 0x20f0c8],
    accent: 0x27e0ff,
    places: ['霓虹街区', '数据高速', '全息广场', '脉冲高塔', '量子车站', '镜像大厦', '电网枢纽', '午夜商场'],
  },
  {
    name: '熔火核心',
    en: 'SOLAR CORE',
    bg: [0x8a1f0a, 0x6b3a06, 0x120404],
    bricks: [0xff7a2f, 0xffc93c, 0xff3d5a, 0xffe08a],
    accent: 0xff7a2f,
    places: ['熔岩管线', '日冕井', '过载炉', '赤铁矿带', '灼热回廊', '喷发口', '灰烬储罐'],
  },
  {
    name: '虚空深渊',
    en: 'VOID RIFT',
    bg: [0x2a0f6e, 0x5a0a6a, 0x04140f],
    bricks: [0xb06bff, 0x4dffc3, 0xff4df0, 0x8fa8ff],
    accent: 0xb06bff,
    places: ['虚空回廊', '奇点边缘', '静默之海', '裂隙深处', '湮灭之地', '零度空间', '梦境残骸'],
  },
  {
    name: '月夜古径',
    en: 'MOONLIT TRAIL',
    bg: [0x101c48, 0x341636, 0x060712],
    bricks: [0x9adfff, 0xffe08a, 0xff7a55, 0x5a8cff],
    accent: 0x9adfff,
    places: ['灯笼坡道', '月下石阶', '红叶山径', '风铃渡口', '苔石小径', '古径深处', '夜枫坂'],
  },
  {
    name: '灰岭石城',
    en: 'GREY RIDGE',
    bg: [0x252e42, 0x3d3148, 0x070a10],
    bricks: [0xcdd6e4, 0x9fc0ff, 0xe8d9a8, 0x7d95c9],
    accent: 0x9fc0ff,
    places: ['石阶长道', '白垩塔楼', '风蚀高台', '石桥古道', '静默回廊', '石城深处', '观景平台'],
  },
  {
    name: '花影庭园',
    en: 'BLOOM GARDEN',
    bg: [0x1e4d3a, 0x6e1450, 0x07120a],
    bricks: [0xff9ec7, 0xffc8dc, 0x9fe88a, 0xffe08a],
    accent: 0xff9ec7,
    places: ['繁花小径', '藤蔓回廊', '蜜露泉台', '风铃花架', '落瓣长阶', '温室花房', '花芯深处'],
  },
  {
    name: '落星之野',
    en: 'STARFALL FIELD',
    bg: [0x0d2140, 0x4a1a4e, 0x060910],
    bricks: [0x9adfff, 0xff9ad5, 0xfff0a8, 0x7dffe0],
    accent: 0xff9ad5,
    places: ['星痕洼地', '麦浪边缘', '风车草坡', '陨星小径', '夜原驿站', '流火坡道', '坠星之地'],
  },
  {
    name: '云端航路',
    en: 'CLOUD COURSE',
    bg: [0x14406e, 0x4f86c9, 0x070d1c],
    bricks: [0x7ec8ff, 0xd6f0ff, 0xffd98a, 0xb9a8ff],
    accent: 0x7ec8ff,
    places: ['雾桥栈道', '信号灯塔', '雷云层带', '浮空码头', '风廊滑翔道', '静电平原', '航路尽头'],
  },
  {
    name: '穹界之门',
    en: 'SKY GATE',
    bg: [0x1a2a4e, 0x6e5a14, 0x070a12],
    bricks: [0xffd27a, 0xff6a5a, 0x9adfff, 0xfff0a8],
    accent: 0xffd27a,
    places: ['云顶天梯', '黄金前庭', '门扉回廊', '静风平台', '光之长阶', '门后之光', '穹界正门'],
  },
  {
    name: '深黑之海',
    en: 'DEEP BLACK SEA',
    bg: [0x0e1c3e, 0x3a1660, 0x04070f],
    bricks: [0x9f8cff, 0x58e8d8, 0xffd98a, 0xc8b0ff],
    accent: 0x9f8cff,
    places: ['沉光海沟', '静水回廊', '渊底石阶', '深海泉眼', '暗流层带', '浮灯海台', '海心深处'],
  },
  {
    name: '发条钟塔',
    en: 'CLOCKWORK TOWER',
    bg: [0x11202e, 0x39566b, 0x05080d],
    bricks: [0xa9e4ff, 0xffd97a, 0xeef8ff, 0x7fc9de],
    accent: 0xffe36b,
    places: ['钟塔外围', '齿轮回廊', '风廊站台', '钟摆天井', '避雷平台', '停摆机房', '钟心之室'],
  },
];

export type ModifierId = 'gravity' | 'rush' | 'regen' | 'stealth' | 'flak' | 'gold';

/** A level-wide rule change ("变异"). Announced in the level banner. */
export interface ModifierDef {
  id: ModifierId;
  name: string;
  en: string;
  desc: string;
  color: number;
}

export const MODIFIERS: ModifierDef[] = [
  {
    id: 'gravity',
    name: '重力乱流',
    en: 'GRAVITY WELL',
    desc: '球体受到向下的引力，轨迹弯曲成弧线。',
    color: 0x9be8ff,
  },
  {
    id: 'rush',
    name: '高压协议',
    en: 'OVERPRESSURE',
    desc: '砖墙下沉 +50%。球速 +25%，伤害 +25%。',
    color: 0xff5c8a,
  },
  {
    id: 'regen',
    name: '再生装甲',
    en: 'REGENERATING',
    desc: '砖块每秒回复 2.5% 生命，异常状态可抑制再生。',
    color: 0x8dff5a,
  },
  {
    id: 'stealth',
    name: '光学迷彩',
    en: 'CLOAKED',
    desc: '40% 的砖块处于隐形状态，被击中后才会显形。',
    color: 0xc9d6ff,
  },
  {
    id: 'flak',
    name: '火力网',
    en: 'FLAK ZONE',
    desc: '炮台向挡板发射弹幕。用挡板拦截即可，漏到底部会损失生命。',
    color: 0xffe14d,
  },
  { id: 'gold', name: '黄金潮', en: 'GOLD RUSH', desc: '碎晶掉落 ×2，金砖大量出现。', color: 0xffc93c },
];

export type SummonKind = 'wings' | 'row' | 'cross' | 'fill';

export interface BossDef {
  id: string;
  name: string;
  en: string;
  title: string;
  /**
   * ASCII body on the 12-column lattice:
   * `#` armour · `@` core (lots of HP) · `t` turret (shoots at the paddle)
   */
  rows: string[];
  color: number;
  coreColor: number;
  /** Horizontal sway amplitude (world units) and angular frequency. */
  ampX: number;
  sway: number;
  /** Vertical bob amplitude and angular frequency. */
  ampY: number;
  bob: number;
  /** Seconds between shots. The boss fires on one shared clock from a random turret. */
  shootInterval: number;
  /**
   * What else it throws, in the turns between its plain shots — the same table a character's
   * attacks are (`bossShots.ts`), thrown from its turrets. It may list everything it ever will:
   * what it has on a level follows from the level and the phase (`latticeBoss.ts`), so on the
   * fifth level, where it is first met, none of it has come to it yet. Left out: the plain shot only.
   */
  attacks?: readonly CharacterAttack[];
  summonInterval: number;
  summon: SummonKind;
  /** Seconds before the boss loses patience and starts descending. */
  enrage: number;
}

export const BOSSES: BossDef[] = [
  {
    id: 'warden',
    name: '守望者·零式',
    en: 'WARDEN-0',
    title: '霓虹都市的注视者',
    rows: [
      '....####....',
      '..##tttt##..',
      '.###@@@@###.',
      '##t#@##@#t##',
      '.###@@@@###.',
      '..##tttt##..',
      '....####....',
    ],
    color: 0x27e0ff,
    coreColor: 0xff2fb0,
    ampX: 110,
    sway: 0.9,
    ampY: 14,
    bob: 2.2,
    shootInterval: 2.2,
    summonInterval: 9,
    summon: 'wings',
    enrage: 70,
    // Its patterns climb the ladder one rung at a time: the curtain and the ring from the tenth
    // level, the closing fan from the fifteenth, the told-of beams from the twentieth, the stream
    // from the twenty-fifth. So the boss of the fifth level throws none of them, and the one the
    // endless mode meets on the twentieth — and every fifteenth level after — has more each time,
    // and throws it wider.
    attacks: [
      { kind: 'sweep', shot: { radius: 8, visual: 'mote', tint: 0x7de9ff } },
      { kind: 'ring', phase: 2, shot: { radius: 8, visual: 'mote', tint: 0x7de9ff } },
      { kind: 'fan', shot: { radius: 8, visual: 'mote', tint: 0x7de9ff } },
      { kind: 'laser', shot: { damage: 1 } },
      { kind: 'stream', level: 25, shot: { radius: 8, visual: 'mote', tint: 0x7de9ff } },
    ],
  },
  {
    id: 'solar',
    name: '熔阳之心',
    en: 'SOLAR HEART',
    title: '永不停歇的过载炉',
    rows: [
      '#....tt....#',
      '.#..####..#.',
      '..##@@@@##..',
      'tt#@@@@@@#tt',
      '..##@@@@##..',
      '.#..####..#.',
      '#....tt....#',
    ],
    color: 0xff7a2f,
    coreColor: 0xffe14d,
    ampX: 150,
    sway: 0.6,
    ampY: 40,
    bob: 1.4,
    shootInterval: 1.9,
    summonInterval: 7,
    summon: 'row',
    enrage: 80,
    // The furnace's: a ring of sparks from its second phase — tenth-level stuff, so it is the one
    // thing here it has standing in for 薇斯珀 — then, from the fifteenth level, arcs that curl
    // back into a cross, a winding spiral of three arms, and the marks: spots told of low over
    // the paddle's ground that burst into showers of sparks where they stood.
    attacks: [
      { kind: 'ring', phase: 2, shot: { radius: 8, visual: 'mote', tint: 0xffb057 } },
      { kind: 'arc', shots: 5, shot: { radius: 8, visual: 'shard', tint: 0xffb057 } },
      { kind: 'spiral', phase: 2, shot: { radius: 8, visual: 'mote', tint: 0xffb057 } },
      { kind: 'bloom', shot: { radius: 6, visual: 'mote', tint: 0xffb057 } },
    ],
  },
  {
    id: 'sovereign',
    name: '虚空君主',
    en: 'VOID SOVEREIGN',
    title: '深渊尽头的王座',
    rows: [
      '##...##...##',
      '###..##..###',
      '####@##@####',
      '##t#@##@#t##',
      '############',
      '.#.##tt##.#.',
      '..########..',
    ],
    color: 0xb06bff,
    coreColor: 0x4dffc3,
    ampX: 190,
    sway: 1.3,
    ampY: 26,
    bob: 3,
    shootInterval: 1.5,
    summonInterval: 6,
    summon: 'cross',
    enrage: 90,
    // The throne at the bottom of the abyss has the ladder's last rung, the stream, and — from
    // the thirtieth level, where the endless mode first brings it round to it — what moves: a
    // stream that drifts and then dashes, and a pair of shots that steer towards the paddle.
    attacks: [
      { kind: 'fan', shots: 5, shot: { radius: 8, visual: 'mote', tint: 0xc9a6ff } },
      { kind: 'sweep', gaps: 2, shot: { radius: 8, visual: 'mote', tint: 0xc9a6ff } },
      { kind: 'spiral', phase: 2, shot: { radius: 8, visual: 'mote', tint: 0xc9a6ff } },
      {
        kind: 'stream',
        level: 30,
        waves: 4,
        shot: { radius: 8, visual: 'dart', tint: 0xc9a6ff, speed: 120, accel: 900, top: 540, hold: 0.7 },
      },
      {
        kind: 'fan',
        level: 30,
        shots: 2,
        spread: 1,
        shot: { radius: 8, visual: 'seeker', tint: 0xc9a6ff, seek: 1.2, turn: 1.6, speed: 240 },
      },
    ],
  },
  {
    id: 'moon',
    name: '望月灯壳',
    en: 'MOON LANTERN',
    title: '月夜古径的守夜灯',
    rows: [
      '...######...',
      '..########..',
      '.##@@##@@##.',
      '.#t#@@@@#t#.',
      '.##@@##@@##.',
      '..########..',
      '...######...',
    ],
    color: 0x9adfff,
    coreColor: 0xffe08a,
    ampX: 170,
    sway: 1.0,
    ampY: 30,
    bob: 2.2,
    // The moon over water is the patient one of the roster: it stands on the campaign's
    // fiftieth wherever the characters are off (the platform package), and at that rank its
    // old patience ran out before a modest build could finish it — the crush that followed was
    // a wall, not a boss. Deep in the endless mode the same patience only reads as a longer
    // first minute.
    shootInterval: 1.85,
    summonInterval: 7,
    summon: 'wings',
    enrage: 120,
    // The moon over the last chapter hangs where the fourth character stands in the campaign, so
    // what it throws matters in the endless mode, from the fortieth level on. Its own: the
    // lanterns — hung foxfire that waits, then dashes — and the tenth-level curtain and fan.
    attacks: [
      {
        kind: 'lanterns',
        shot: { radius: 8, visual: 'foxfire', tint: 0x9adfff, speed: 110, accel: 800, top: 540, hold: 0.6 },
      },
      { kind: 'sweep', gaps: 2, shot: { radius: 8, visual: 'mote', tint: 0x9adfff } },
      { kind: 'fan', shots: 5, shot: { radius: 8, visual: 'mote', tint: 0x9adfff } },
    ],
  },
  {
    id: 'bastion',
    name: '灰岭守望者',
    en: 'GREY WATCH',
    title: '灰岭石城的守望者',
    rows: [
      '..########..',
      '.###@@@@###.',
      '.##@@@@@@##.',
      '.#t#@##@#t#.',
      '.##@@@@@@##.',
      '.###@@@@###.',
      '..########..',
    ],
    color: 0x9fc0ff,
    coreColor: 0xffd76b,
    ampX: 140,
    sway: 0.8,
    ampY: 28,
    bob: 2.4,
    // The watch is the patient one under the tower: it stands on the campaign's fifty-fifth
    // wherever the characters are off (the platform package), and at that rank its old patience
    // ran out before a modest build could finish it — the crush that followed was a wall, not a
    // boss. Deep in the endless mode the same patience only reads as a longer first minute.
    shootInterval: 1.85,
    summonInterval: 7,
    summon: 'row',
    enrage: 120,
    // The keep the campaign's last character stands in front of shows in the endless mode, from
    // the fiftieth level on. Its own: the curtain dropped a column at a time, and — from the
    // thirtieth level, one lap before that — the stream, the ladder's last rung.
    attacks: [
      { kind: 'sweep', shot: { radius: 8, visual: 'mote', tint: 0xbcd2ff } },
      { kind: 'fan', shots: 4, shot: { radius: 8, visual: 'mote', tint: 0xbcd2ff } },
      { kind: 'stream', level: 30, shot: { radius: 8, visual: 'mote', tint: 0xbcd2ff } },
    ],
  },
  {
    id: 'isles',
    name: '星屑列岛',
    en: 'STARDUST ISLES',
    title: '深空散落的孤柱',
    // Three island pillars held apart on purpose: two empty columns (177 world units edge to
    // edge) between neighbours, so the splash family — status spread at 140–150, the blast
    // protocol's reach at any rung the campaign offers — cannot cross, and the chain's long
    // arc pays a whole jump for the bridge. The lattice's one sparse body: what the AoE
    // builds meet, met at last by something their radius does not answer. The stub bridges
    // (the lone cells jutting into the corridors at 177, never 118) keep every corridor
    // broken without handing the spread a foothold.
    rows: [
      '##...@@.....',
      '#t#..@@...##',
      '##...@t..###',
      '.#...@@...##',
      '###..@@..#t#',
      '#t...@@..###',
      '.....@@...##',
    ],
    color: 0x58e8a8,
    coreColor: 0xf2ffb8,
    ampX: 120,
    sway: 0.8,
    ampY: 16,
    bob: 2.0,
    shootInterval: 1.7,
    // The rhythm window: on this clock the isles call stardust into their own empty cells and
    // stand whole for a breath — dense, and worth a blast's full reach again — until the
    // fillers, plain bricks all, are knocked back out.
    summonInterval: 12,
    summon: 'fill',
    enrage: 80,
    attacks: [
      { kind: 'ring', phase: 2, shot: { radius: 8, visual: 'mote', tint: 0x8ff2c6 } },
      { kind: 'fan', shot: { radius: 8, visual: 'mote', tint: 0x8ff2c6 } },
      { kind: 'laser', shot: { damage: 1 } },
      { kind: 'bloom', shot: { radius: 6, visual: 'mote', tint: 0x8ff2c6 } },
    ],
  },
];

export type ReactionId = 'melt' | 'overload' | 'superconduct' | 'venom';

export interface ReactionDef {
  id: ReactionId;
  name: string;
  en: string;
  recipe: string;
  desc: string;
  color: number;
}

/** Elemental reactions. They unlock automatically once the build owns both elements. */
export const REACTIONS: ReactionDef[] = [
  {
    id: 'melt',
    name: '融化',
    en: 'MELT',
    recipe: '冰 + 火',
    desc: '冰与火相遇的瞬间造成 120% 攻击力伤害，并融化冰冻。',
    color: 0xff9a5c,
  },
  {
    id: 'overload',
    name: '过载',
    en: 'OVERLOAD',
    recipe: '火 + 雷',
    desc: '雷电击中灼烧中的砖块时引发爆炸。',
    color: 0xffe14d,
  },
  {
    id: 'superconduct',
    name: '超导',
    en: 'SUPERCONDUCT',
    recipe: '冰 + 雷',
    desc: '雷电击中冻结的砖块：闪电链额外跳跃 2 次，伤害提升至 90%，并传播冰冻。',
    color: 0x9be8ff,
  },
  {
    id: 'venom',
    name: '剧爆',
    en: 'CORROSION BLAST',
    recipe: '腐蚀 + 火',
    desc: '火焰引爆腐蚀中的砖块，造成大范围爆炸。',
    color: 0x8dff5a,
  },
];

export interface ComboTier {
  at: number;
  name: string;
  cn: string;
  color: number;
}

/** Ascending. `comboTierOf` returns the index into this table. */
export const COMBO_TIERS: ComboTier[] = [
  { at: 10, name: 'HOT', cn: '热度上升', color: 0xffe14d },
  { at: 30, name: 'BLAZING', cn: '炽热', color: 0xffa02f },
  { at: 60, name: 'RADIANT', cn: '炫目', color: 0xff6b1a },
  { at: 100, name: 'FEROCIOUS', cn: '凶猛', color: 0xff3d5a },
  { at: 200, name: 'GODLIKE', cn: '如神一般', color: 0xff2fb0 },
  { at: 400, name: 'TRANSCENDENT', cn: '超越', color: 0xb06bff },
  { at: 800, name: 'COSMIC', cn: '宇宙级', color: 0x6b8cff },
  { at: 1500, name: 'SINGULAR', cn: '奇点', color: 0x27e0ff },
  { at: 3000, name: 'BEYOND', cn: '不可名状', color: 0xffffff },
];
