/**
 * 中文文案 — the canonical locale and the shape every other locale must match.
 *
 * UI copy lives here; game-content copy (upgrade names, level names, …) stays canonical in the
 * `game/` modules and is overridden per locale through `content-types.ts`. `{name}`-style
 * placeholders in values are filled by `t()`.
 */

/**
 * One tutorial slide. `art` names an illustration from `ui/tutorialArt.ts` shown above the text;
 * `mutators` renders the level-mutator grid under the page text.
 */
export interface TutorialPage {
  eyebrow: string;
  title: string;
  html: string;
  art?: string;
  mutators?: boolean;
}

/**
 * One entry of the in-game changelog. `notes` may carry `<b>` highlights and nothing else — they
 * are set as HTML. `version` and `date` are language-neutral and must agree in every locale, and
 * the first entry must be the running version; `tests/changelog.test.ts` enforces both.
 */
export interface ChangelogEntry {
  /** Package version without the leading `v`, e.g. `0.3.0`. */
  version: string;
  /** Release date, `YYYY-MM-DD`. */
  date: string;
  /** One line naming the release. */
  title: string;
  notes: string[];
}

/**
 * The character bosses' copy, written within the platform-review vocabulary (AGENTS.md §2.7):
 * the fights talk in garden and stargazing imagery, and no line reads as innuendo out of
 * context — a few of the originals did, and the Toy review flagged them (Nov 2026). The web and
 * the platform package share this one set of lines; the review events of 2026-11-30 ended with
 * the whole cast's copy back in the platform build (AGENTS.md §2.9), so these plates are read
 * there too.
 */
type CharacterBossPlate = {
  name: string;
  title: string;
  code: string;
  armor: string;
  shieldUp: string;
  lines: {
    intro: string;
    phase2: string;
    phase3: string;
    phase4: string;
    partDown: string;
    defeated: string;
    /**
     * A skill's cast, announced as it leaves her (`attack.cry`). Only the bosses whose attacks
     * carry a cry say one — the rest of the plates leave it out.
     */
    skillPlunge?: string;
    skillSong?: string;
    skillUranus?: string;
    skillApollo?: string;
    skillMedusa?: string;
    skillChimera?: string;
    skillPandora?: string;
    skillInferno?: string;
    skillGale?: string;
    skillBolt?: string;
    skillTempest?: string;
    skillCube?: string;
    skillRewind?: string;
  };
};

/** The plates, by boss id — the shape of `characterBoss` in every locale, platform or web. */
export type CharacterBossCopy = Record<
  'fox' | 'hiyou' | 'vesper' | 'knight' | 'flore' | 'ikaros' | 'nymph' | 'astraea' | 'chaos' | 'hiyori',
  CharacterBossPlate
>;

const characterBossCopy: CharacterBossCopy = {
  fox: {
    name: '焰狐·灼华',
    title: '月夜古径的守焰人',
    code: 'EMBER',
    armor: '焰装完整度',
    shieldUp: '焰光未熄',
    lines: {
      intro: '月亮升起来了。请留步——让焰光为你引一段路。',
      phase2: '有点意思。那焰光，便再亮几分。',
      phase3: '面具落下来了。这一段路，由我亲自提灯。',
      phase4: '尾巴上的火都点着了。仔细看好落点。',
      partDown: '衣袖沾了些灰……不碍事，火还没有熄。',
      defeated: '火尽了。今夜的路，就送到这里。',
    },
  },
  knight: {
    name: '白银骑士·诺瓦',
    title: '灰岭石城的守誓者',
    code: 'NOA',
    armor: '银装完整度',
    shieldUp: '誓约未熄',
    lines: {
      intro: '止步。这道门后，是我守护的东西。',
      phase2: '有份量。那便认真相待。',
      phase3: '银装会碎，誓约不断。',
      phase4: '石城未倒，誓约还在。',
      partDown: '还站着，就还没输。',
      defeated: '誓约……托付给你了。',
    },
  },
  hiyou: {
    name: '樱之誓约·绯樱',
    title: '崩界绽放的誓约之樱',
    code: 'HIYOU',
    armor: '装甲完整度',
    shieldUp: '护盾未破',
    lines: {
      intro: '又有人闯进我的樱园了。请便——就让花瓣为你引路。',
      phase2: '有点意思。那就，继续吧。',
      phase3: '护盾放下了。看清楚，这才是樱园的主人。',
      phase4: '下一击之后，天空会开满樱花。',
      partDown: '装甲……碎了一片，不碍事。',
      defeated: '花落了。这一局，是你赢了。',
    },
  },
  vesper: {
    name: '星炉占星师·薇斯珀',
    title: '熔火核心的守炉人',
    code: 'VESPER',
    armor: '星装完整度',
    shieldUp: '星炉未破',
    lines: {
      intro: '星炉已沸。请坐，让我为你占上一卦。',
      phase2: '有点意思。可星轨从不为谁拐弯。',
      phase3: '炉盖开了——当心，别被星屑烫到。',
      partDown: '碎了一角。无妨，不过是换一种方式发光。',
      phase4: '也罢。让你看看，一整片星空有多重。',
      defeated: '这一卦……是我输了。夜还长，后会有期。',
    },
  },
  flore: {
    name: '繁花·苏棠',
    title: '花影庭园的守园人',
    code: 'FLORA',
    armor: '花装完整度',
    shieldUp: '花期未尽',
    lines: {
      intro: '花园开着呢。远来的客人，要来一朵花吗？',
      phase2: '有点意思。那就让花开得更盛一些。',
      phase3: '花芯亮起来了——接下来，每一朵都朝你转。',
      phase4: '满园的花，都到花期了。',
      partDown: '落了几片花瓣……不碍事，园子还在。',
      defeated: '花谢了。这一园春色，就托付给你了。',
    },
  },
  ikaros: {
    name: '空之女王·伊卡洛斯',
    title: '落星之野的天降来客',
    code: 'ALPHA',
    armor: '翼装完整度',
    shieldUp: '羽翼未折',
    lines: {
      intro: '坠落完成。α型号·伊卡洛斯，在此降落。……你，就是对手吗。',
      phase2: '解析完毕。输出，提升。',
      phase3: '双翼已展开。这里，就是天空。',
      phase4: '乌拉诺斯系统，启动。',
      partDown: '翼装受损……已记录。不影响飞行。',
      defeated: '战斗结束……西瓜，掉在地上了。还好——还是圆的。',
      skillUranus: '坠落吧——乌拉诺斯系统！',
      skillApollo: '锁定——阿波罗！',
    },
  },
  nymph: {
    name: '电子之翼·妮姆芙',
    title: '云端航路的入侵者',
    code: 'BETA',
    armor: '薄翼完整度',
    shieldUp: '信号在线',
    lines: {
      intro: '又来一只虫子。……哼，想过去，先过我这关。',
      phase2: '……有点本事。那我认真一点。',
      phase3: '翅膀没了又怎样。歌声，还在。',
      phase4: '听见了吗——这是翅膀重新长出来的声音。',
      partDown: '才、才没事呢。只是信号断了一下。',
      defeated: '我输了……哼，才不是想帮你。苹果糖，要不要一人一半。',
      skillSong: '听好了——Paradise Song♪',
    },
  },
  astraea: {
    name: '黄金之翼·阿斯特蕾亚',
    title: '穹界之门追来的客人',
    code: 'DELTA',
    armor: '金装完整度',
    shieldUp: '光盾未破',
    lines: {
      intro: '找到你了！西纳普斯的命令……呃，命令是什么来着？算了——先打一场！',
      phase2: '唔，盾上有裂痕了？没关系，还能挡！',
      phase3: '盾、盾碎了！……没事没事，我还有光斩！',
      phase4: '认真起来了——接下来不会手下留情！',
      partDown: '护甲掉了一块……没关系，还能打。',
      defeated: '肚子饿了……任务什么的，以后再说！先吃饭——门那边，随时再来。',
      skillPlunge: '看好了——超振动光子剑！',
    },
  },
  chaos: {
    name: '漆黑之翼·卡奥斯',
    title: '深黑之海浮上的来客',
    code: 'EPSILON',
    armor: '钢翼完整度',
    shieldUp: '深黑之海未醒',
    lines: {
      intro: '……找到了。从深黑之海里浮上来的、新的对手。……陪我玩吧，一直玩下去。',
      phase2: '进化——翅膀变多了。这一次，会变得更强。',
      phase3: '还不够……再吸收一点，就能变成「好孩子」了……',
      phase4: '想明白了。不用再吸收了——剩下的，全部给你看。',
      partDown: '翼装掉了……没关系，还会再长出来。',
      defeated: '谢谢你……原来不用变强，也可以一起玩。下次……换你找我。',
      skillMedusa: '看好了——美杜莎！',
      skillChimera: '燃起来吧——奇美拉！',
      skillPandora: '进化——潘多拉系统！',
      skillInferno: '聚起来——落下吧。',
    },
  },
  hiyori: {
    name: '古钟之风·日和',
    title: '发条钟塔醒来的做梦人',
    code: 'ZETA',
    armor: '风装完整度',
    shieldUp: '钟摆未停',
    lines: {
      intro: '起风了呢。……您来了。我是日和。这一场，我会认真陪您打完——请多指教。',
      phase2: '钟塔走了第一格。……风，变大了。',
      phase3: '两件装置都开起来了。……请不要留手。',
      phase4: '还差一点……这一次，我想站到最后。',
      partDown: '翅膀歪了一点……没关系，风还在。',
      defeated: '钟停了……原来输掉，也可以这么安心。那个……下一场，也请多指教。',
      skillGale: '起风了——得墨忒耳！',
      skillBolt: '敲响吧——古钟雷击！',
      skillTempest: '风与雷，一起——风暴！',
      skillCube: '这一块空间，先关上了。',
      skillRewind: '让我……再做一次同样的梦。',
    },
  },
};

export const zh = {
  common: {
    back: '返回',
    /** Joins a list of names inside a sentence. */
    listSep: '、',
  },
  meta: {
    title: '碎界 SHATTERVERSE',
    description: '碎界 SHATTERVERSE — 以离谱构筑与拉满爽感为核心的肉鸽打砖块。',
    htmlLang: 'zh-CN',
  },
  boot: {
    temporary: __XHS__ ? '存档暂不可用，本次进度仅在当前页面保留。' : '',
    canvasLabel: '游戏画面',
    noscript: '需要启用 JavaScript 才能运行《碎界》。',
    fatalTitle: '碎界',
    fatalCannotStart: '无法启动',
    fatalErrored: '启动时出错',
    fatalNoWebgl:
      '当前浏览器或设备不支持 WebGL2。请使用最新版 Chrome、Edge 或 Firefox，并确认已开启硬件加速。',
    fatalGeneric: '请刷新页面重试。如果问题持续，请把下面的信息反馈给开发者。',
  },
  rally: {
    bank: '接住金环，充满花式',
    crossing: '跟着亮起的落点接两次',
    orbit: '按亮起顺序往返接三次',
    bonus: '接完充满花式 · 漏接不扣盾',
    fork: '选一边 · 金环蓄满花式，蓝环回击三球',
    triple: '三球回击',
    title: 'Boss 光环',
    rules:
      '把挡板移到亮起的括号下。漏接首环会损失一格护盾，之后的环漏接只会结束本组。每接住一个金环就送出一颗回击球，整组接完可充满花式。双色同时落下时任选一边，金环充满花式，蓝环送出三颗回击球。',
    tip: '用挡板接住亮圈。双色同时落下时任选一边。',
  },
  drive: {
    primaries: '主攻协议',
    classic: '常规协议',
    combos: '强化融合',
    try: '选择主攻协议，直接体验两项强化同时生效的效果。',
    jet: '每轮喷流可清除一个普通光点。亮圈仍需用挡板接住。',
    starcore: { bigball: '主球命中也蓄力。星球变大，可挡一个普通光点', split: '同时放出两颗小星球' },
    crescent: { calibration: '完美接球也能打出双弧', shock: '每道光弧可触发一次闪电链' },
    flarejet: { wide: '火焰扇面加宽', fire: '喷流附加灼烧' },
    tidejet: { frost: '水柱冻结命中的砖块', shock: '水柱周期触发闪电链' },
    coalesce: { multiball: '最多三颗主球合并', explosive: '巨球散开时爆炸' },
  },
  arcade: {
    title: '融合场',
    intro: '正式对局中集齐同组强化即可融合。这里可直接体验六套预设。',
    local: '星标能力仅在融合场生效。仅记录本机用时，不计入战绩和榜单。',
    ready: '花式就绪',
    aim: '中间贯穿 · 两侧散射 · 快滑旋转',
    move: '移动挡板，再完美接球一次',
    charge: '用挡板正中接主球，移动挡板后再完美接球一次。下次接主球即可出招。',
    how: '开场接主球就能出招。两次完美接球可再充满，中间要移动挡板。连在一起的球只算一次。',
    pierce: '贯穿球',
    fan: '散射球',
    spin: '旋转球',
    pierceTip: '中间接住 · 直线贯穿',
    fanTip: '两侧接住 · 散开五球',
    spinTip: '快滑或按住方向键 · 撞墙爆裂',
    fused: '融合 · {name}',
    slots: '星标能力 {n}/{max}',
    unlocks: '1 星装备 · 3 星双槽 · 6 星挑战',
    earn: '获得星标可解锁融合场能力「{name}」',
    use: '装备「{name}」进入融合场',
    recursion: '万花筒',
    recursionDesc: '花式球首次命中时向四周分裂。',
    supernova: '星爆',
    supernovaDesc: '花式球首次命中时引发三次爆炸。',
    rebound: '全面弹反',
    reboundDesc: '花式击球后 2.5 秒内弹回挡板拦下的光点。',
    eventhorizon: '引力球',
    eventhorizonDesc: '花式球吸收碎片，命中时生成黑洞并爆裂。',
    perpetuum: '能量循环',
    perpetuumDesc: '超载期间接主球延长 0.5 秒，累计上限 3 秒。',
    pinpoint: '聚焦',
    pinpointDesc: '花式击球标记目标，引导其他上升的球。',
    network: '闪电网络',
    networkDesc: '球体之间产生闪电，沿途的砖块受到伤害。',
    twins: '双子星',
    twinsDesc: '两颗光球环绕主球，持续扫过附近的砖块。',
    crystal: '冰晶折射',
    crystalDesc: '激光击中冻结砖块后向周围折射，至多四道。',
    delay: '延迟引爆',
    delayDesc: '时停中暂存至多 18 次普通爆炸，在恢复时集中引爆。',
    fireworks: '烟花盛宴',
    fireworksDesc: '分裂球消失时引发范围爆炸。',
    collapse: '星体坍缩',
    collapseDesc: '黑洞结束时追加一次大范围爆炸。',
    master: '三式挑战',
    masterDesc: '在同一关用出贯穿、散射、旋转三种招式并通过关卡。',
    six: '集齐 6 枚星标开启',
    target: '击败{name}',
    results: '花式击球 {n} 次 · 招式 {k}/3',
    play: '开始挑战',
    retry: '再试一次',
    won: '挑战通过',
    lost: '挑战未通过',
  },
  research: {
    today: '今日轮换',
    tomorrow: '明日',
    ring: '轮换累计通过 {n}/{total} 天点亮星环',
    lit: '星环已点亮 · 累计 {n} 天',
    gained: '本局研究 +{n}',
    keep: '结算时持有「{name}」可常驻开启',
    title: '流派研究',
    track: '追踪流派',
    untrack: '取消追踪',
    tracking: '追踪中',
    library: '构筑记录',
    peaks: '记录每张卡在对局结算时的最高等级。前置强化需在同一局集齐。',
    hint: '追踪后，选卡时会标记所需强化。',
    next: '下一步 · {name} Lv{n}',
    ready: '构筑已完成',
    unlocked: '试炼已开放',
    unlock: '对局结算时持有「{name}」即可开启试炼',
    trial: '流派试炼',
    start: '开始试炼',
    again: '再次试炼',
    choose: '选择协议',
    rule: '用预设构筑击败{name}。完成额外目标可获得星标。',
    local: '试炼仅记录本机进度，不计入战绩和榜单。',
    best: '最快 {time} 秒',
    newBest: '新纪录',
    won: '试炼通过',
    failed: '试炼未通过',
    star: '已获星标',
    clearCount: '通过 {n}/{total}',
    swarm: '连波最高 {n} 波',
    recursion: '同屏球体（含分裂）',
    supernova: '限时（秒）',
    rebound: '弹反次数',
    eventhorizon: '最高连击',
    perpetuum: '超载次数',
    pinpoint: '完美接球',
  },
  menu: {
    tagline: '越打越离谱的肉鸽打砖块',
    daily: '每日挑战',
    dailyBest: '今日最佳 {score}',
    play: '开始游戏',
    campaign: '开始闯关',
    endless: '无尽模式',
    swarm: '连波模式',
    tutorial: '新手说明',
    codex: '图鉴',
    collection: '画廊',
    history: '战绩排行',
    cloud: __XHS__ ? '小红书排行榜' : '云端排行榜',
    club: '游戏圈',
    settings: '设置',
    help: __XHS__ ? '滑动控制挡板 · 轻触提示释放超载 · 点右上角暂停' : '移动鼠标 控制挡板 · <kbd>空格</kbd>/点击 超载 · <kbd>P</kbd> 暂停',
    recordsEmpty: '还没有记录。第一局，从这里开始。',
    recordCampaignDepth: '闯关最深 {n}',
    recordBossNote: '（击败 BOSS ×{n}）',
    recordEndlessDepth: '无尽最深 第 {n} 关',
    recordBestScore: '最高分 {n}',
    recordFrenzy: '狂潮最高 {n} 波',
    recordWins: '通关 {n} 次',
    recordRuns: '已打 {n} 局',
    season: '赛季{tag} · 余{d}天',
    seasonSettled: '上届名次 #{rank} · 发放✦{n}',
    seasonSettledPlain: '上届参与 · 发放✦{n}',
  },
  hud: {
    shield: '护盾',
    build: '构筑',
    buildEmpty: '每通过一关，三选一。',
    keySpace: '空格',
    odReady: '超载就绪 · 点击',

    keyCompanion: 'E',
    companionReady: '伙伴就绪 · E 或点击徽记',
    companionSelf: '对本人减半',
    phase: '阶段 {n} · PHASE {n}',
    enraged: '狂暴 ENRAGED',
    statDamage: '总伤害',
    statBalls: '球体',
    statComboBonus: '连击加成',
    statCrit: '暴击率',
    statAttack: '攻击力',
    statCritMult: '暴击伤害',
    statLuck: '幸运',
    statCrystal: '碎晶加成',
    statsToggle: '属性',
    buffs: '增益',
    pauseAria: '暂停',
    wave: '波次 {n}/{total}',
    waveShort: '第 {n} 波',
    xp: '经验 {pct}%',
  },
  // 护盾受损的记录与说明：来源标签、应对提示与颜色图例（`ui/causeText.ts` 组装，HUD 与结算页显示）。
  log: {
    title: '护盾记录',
    taken: '受创 {n}',
    // 受损渠道的名字；`debug` 不进任何可见文案，只是调试钩子的占位。
    kinds: { bullet: '弹幕', beam: '光束', strike: '光域打击', breach: '越线', debug: '调试' },
    bossTurret: '炮台',
    breachLabel: '砖块越线',
    from: '{boss} · {move}',
    // 招式名：图案注册表的键对应的中文名，沿用图鉴与规则页的用词。
    moves: {
      bank: '折光回环',
      crossing: '双灯交错',
      orbit: '星轨折返',
      fork: '双色分流',
      aimed: '瞄准弹幕',
      volley: '连发',
      orb: '重球',
      rain: '散落',
      ring: '环射',
      sweep: '横幕',
      lanterns: '悬停骤落',
      fan: '扇形',
      arc: '弧线',
      spiral: '螺旋',
      bloom: '绽放',
      laser: '光束',
      stream: '连射',
      song: '光域打击',
      plunge: '跃斩',
      arrow: '光矢',
      jam: '干扰',
      steal: '夺取',
      lance: '钢翼光道',
      inferno: '聚合火球',
      gale: '疾风',
      bolt: '古钟雷击',
      tempest: '风暴',
    },
    // 带喊招名的技能，直接显示招名（图鉴同款）。
    skills: {
      skillUranus: '乌拉诺斯系统',
      skillApollo: '阿波罗',
      skillSong: 'Paradise Song',
      skillPlunge: '跃斩',
      skillMedusa: '美杜莎',
      skillChimera: '奇美拉',
      skillPandora: '潘多拉系统',
      skillInferno: '聚合火球',
      skillGale: '疾风',
      skillBolt: '古钟雷击',
      skillTempest: '风暴',
      skillCube: '立方体穹盾',
      skillRewind: '时空回溯',
    },
    // 打出伤害的四个分类（`DamageSource`），结算页的伤害构成用。
    dealt: { ball: '球体直击', trigger: '触发', dot: '持续伤害', area: '区域' },
    // 每个受损渠道的第一条应对提示，一局只出现一次。
    tips: {
      bullet: '弹幕漏到底部会受损。用挡板拦截，或用球与激光清掉它们。',
      beam: '预告光柱亮起后挡进任意一道，这一轮就都被挡下；一道不占，头一道落下时会受损。',
      strike: '亮起的地面会连续打击：挡板顶在光下可以接住每一击；挡板不在光下，每一击都会受损。',
      breach: '砖块沉过红色警戒线会击穿护盾。优先拆掉最低的一排。',
    },
    legendTitle: '颜色说明',
    legendDealt: '打出的伤害',
    legendTaken: '受到的打击',
    legend: {
      ball: '球体直击',
      proc: '触发 · 爆炸、闪电、光束、碎片',
      zone: '区域 · 黑洞、火池',
      dot: '腐蚀（绿）/ 灼烧（橙）',
      crit: '暴击',
      execute: '终结',
      bullet: '弹幕漏接',
      beamTaken: '光束',
      strikeTaken: '光域打击',
      breach: '砖块越线',
    },
  },
  // A character boss, each by the name her fight knows her by (`game/character.ts`).
  characterBoss: characterBossCopy,
  // What each companion throws on the player's side (`game/companions.ts`), by boss id. She
  // herself keeps the name her fight knows her by (`characterBoss.<id>.name`).
  companion: {
    fox: {
      skills: {
        lanterns: {
          name: '悬灯焰光',
          desc: '在挡板上方悬起 6 盏青蓝灯焰，停顿蓄势后逐颗加速飞向最低的砖块或部位，每次造成 230% 攻击力伤害并清除命中的敌方光点。',
        },
      },
    },
    vesper: {
      skills: {
        fan: {
          name: '星灯',
          desc: '从挡板上方呈扇形放出 8 点星灯，每次造成 170% 攻击力伤害并清除沿途命中的敌方光点。',
        },
      },
    },
    hiyou: {
      skills: {
        burst: {
          name: '花瓣迸发',
          desc: '核心光球沿挡板所在的列上升，命中处迸散出 8 片花瓣并清除范围及沿途命中的敌方光点，每次造成 130% 攻击力伤害。',
        },
      },
    },
    knight: {
      skills: {
        beam: {
          name: '誓约光带',
          desc: '2.5 秒内一道跟随挡板的窄幅光柱，每 0.5 秒对列内最低目标造成 300% 攻击力伤害，并清掉穿过的光点。',
        },
      },
    },
    flore: {
      skills: {
        bloom: {
          name: '花影绽放',
          desc: '在场上最密集处标下 5 个光点，依次绽放，每朵对范围内目标造成 100% 攻击力伤害（最多 10 次）并清除敌方光点。',
        },
      },
    },
    ikaros: {
      skills: {
        arrow: {
          name: '阿波罗',
          desc: '从挡板射出 1 支紫焰巨箭，落在光点最密处炸开：清除范围内所有敌方光点，对落点与邻近目标各造成 350% 攻击力伤害，范围内其余目标各受 175% 溅射伤害。',
        },
        aegis: {
          name: '埃癸斯',
          desc: '在挡板一线横贯全场展开埃癸斯的六边面板，持续 8 秒：下落的敌方光点撞上面板当场清除，其余攻击也由埃癸斯替护盾承受，护盾不受影响。每挡一次消耗一面，至多 6 面；趁势出手时 8 面，手动趁势时 9 面；手动释放随时可以，自动释放会等到有光点落下时立刻展开。',
        },
      },
    },
    nymph: {
      skills: {
        song: {
          name: '乐园之歌',
          desc: '从挡板上方倾泻绿色光锥至目标区域，清除光锥内的敌方光点，并按节拍对区域内目标造成 125% 攻击力伤害，最多 8 次。',
        },
        hack: {
          name: '黑客领域',
          desc: '在场地中段横跨展开一道黑客领域，持续 8 秒：落进领域的敌方光点被改写成回击光点，掉头飞向所在一列最低的目标，每颗造成 120% 攻击力伤害，并清掉沿途的敌方光点。至多改写 6 颗；趁势出手时 8 颗，手动趁势时 9 颗。手动释放随时可以，自动释放会等到有光点落下时立刻展开。',
        },
      },
    },
    astraea: {
      skills: {
        plunge: {
          name: '超振动光子剑',
          desc: '从下方向上升起贯穿全场的蓝白色宽幅光束，穿透砖块与首领并清除束内敌方光点，按节拍造成 150% 攻击力伤害，最多 8 次。',
        },
      },
    },
    chaos: {
      skills: {
        inferno: {
          name: '聚合火球',
          desc: '在挡板上方聚起 1 颗黑紫焰球，悬停一拍后砸向场上最密处并炸开：清除范围内所有敌方光点，对落点与邻近目标各造成 300% 攻击力伤害，范围内其余目标各受 120% 溅射伤害。',
        },
        chimera: {
          name: '奇美拉',
          desc: '向光点最密处掷出一颗奇美拉火球，悬停一拍后绽开成燃烧余烬：持续 2.6 秒的余烬不断清除范围内的敌方光点，并按节拍打击范围内最低的目标，每次造成 120% 攻击力伤害，至多 4 次。趁势出手时 5 次，手动趁势时 6 次。',
        },
      },
    },
    hiyori: {
      skills: {
        rewind: {
          name: '时空回溯',
          desc: '古钟倒转，护盾回到 6 秒前的状态，至多回补 2 格；趁势出手时回溯更久、至多 3 格。这段时间护盾没有受损就不会出手，会等到受损后再回溯。',
        },
        ward: {
          name: '立方体穹盾',
          desc: '在挡板一线横贯全场立起 6 面穹盾，持续 8 秒：下落的敌方光点撞上穹盾当场清除，其余攻击也由穹盾替护盾承受，护盾不受影响。每挡一次消耗一面，面数耗尽或到时收起。趁势出手时 8 面，手动趁势时 9 面；手动释放随时可以，自动释放会等到有光点落下时立刻立起。',
        },
        bolt: {
          name: '古钟雷击',
          desc: '在场上目标最密的 3 列落下雷击：每列先亮 0.45 秒提示，再连落 2 道，击中该列最高的目标，每次造成 160% 攻击力伤害，并清掉这一列落点以上的敌方光点。趁势出手时共 8 道，手动趁势时 9 道。',
        },
      },
    },
    skillTip: '点一下切换她携带时用的技能',
    boost: '趁势',
    boostNote: '手动释放：完美接球、完美格挡或弹反后 2 秒内效果 +50%；自动释放仅在完美接球或弹反后 +25%。',
  },
  starter: {
    modeCampaign: '闯关',
    modeEndless: '无尽',
    modeSwarm: '连波',
    title: '选择初始协议',

    partyTitle: '伙伴',
    sub: '协议决定这局构筑的起点。之后的每一次三选一，都由你决定。',
    campaignEyebrow: 'CAMPAIGN · 55 SECTORS · 11 BOSSES',
    endlessEyebrow: 'ENDLESS · 没有终点',
    swarmEyebrow: 'SWARM · 波浪不停 · 伤害换协议',
    crystals: '+{n} 碎晶',
    diffRowLabel: '难度',
    optionsRowLabel: '开局选项',
    speedNormal: '标准速度',
    speedDouble: '二倍速',
    speedTriple: '三倍速',
    speedHint: '无尽与连波的时钟倍率，点按在标准、二倍、三倍间循环：场上一切随倍速，分数与奖励照常',
    autoOd: '自动超载',
    autoOdOn: '开',
    autoOdOff: '关',
    autoOdHint: '超载能量一满就自动释放，不用再按空格或点击；关闭后由你决定何时释放',
    frenzy: '狂潮',
    frenzyOn: '开',
    frenzyOff: '关',
    frenzyHint: '连波的改版：砖墙落得更快更密，落地即可击碎，高品质协议更早出现；排行榜与连波分开',
    frenzyEyebrow: 'SWARM · 狂潮 · 砖落不停 · 落地即碎',
    sort: {
      label: '排序',
      default: '默认',
      frequent: '常用',
      name: '名称',
    },
  },
  draft: {
    title: '选择一项强化',
    eyebrow: 'SECTOR {code} CLEAR',
    swarmEyebrow: '连波 · 第 {n} 波',
    frenzyEyebrow: '连波·狂潮 · 第 {n} 波',
    amplifiers: '增幅研究',
    amplifierHint: '选一项增幅会用掉本次强化机会。',
    reroll: '刷新',
    skip: '跳过',
    newUpgrade: 'NEW · 新强化',
    maxed: '满级',
    // A wave sector's clear bonus, shown on each of the drafts it granted.
    rewardEyebrow: 'SECTOR {code} CLEAR · 关卡奖励 {n}/{total}',
    rewardTitle: '关卡结束奖励',
    rewardCrystals: '碎晶 +{n}',
    rewardShield: '护盾 +{n}',
    rewardPicks: '强化选择 ×{n}',
    // The build strip under the cards: every owned upgrade, each one a discard away.
    build: '当前构筑',
    buildHint: '点击图标可丢弃',
    buildToggle: '丢弃',
    discardAsk: '移除「{name}」？本局无法找回。',
    discardAskLower: '丢弃「{name}」Lv{lv}？将降为 Lv{next}。',
    discardAskDeps: '「{deps}」需要它，也会从本次选项中移除。',
    discardConfirm: '确认丢弃',
    discardCancel: '取消',
    discardLocked: '先丢弃「{deps}」，才能移除「{name}」。',
    discardBack: '知道了',
    // 卡面右上角的禁用角标：付碎晶禁用一张，本局不再刷出。
    pin: __TOY__ ? '' : '钉选',
    ban: '禁用',
    banHint: '禁用后本局不再刷出',
    banConfirm: '确认禁用',
    banCancel: '取消',
  },
  pause: {
    supplyLevel: '第 {n} 关',
    supplyResume: '继续对局后生效',
    supplyDone: '已兑换',
    guide: '玩法说明',
    supplyHint: '护盾即时恢复，其他效果在发球后生效。不占用选卡机会。',
    supplyShort: '还差 {n}',
    supplyLeft: '兑换后剩余 {n}',
    supplyFull: '护盾已满',
    exchange: '碎晶兑换',
    levels: '每 2 关限一次',
    waves: '每 5 波限一次',
    waitLevels: '还需推进 {n} 关',
    waitWaves: '还需推进 {n} 波',
    repair: '护盾 +1',
    boost: '增伤 25% · 6 秒',
    stop: '时停 2 秒',
    pulse: '清除当前砖块 · 无掉落',
    weaken: '可命中部件剩余耐久 −12%',
    launch: '发球后可用',
    title: '已暂停',
    resume: '继续',
    settings: '设置',
    abandon: '放弃本局',
  },
  // 意外关闭后回到主页时的续局询问：接着玩，或弃局。
  resume: {
    title: '继续上局',
    body: '上次的对局停在第 {n} 关，还没有打完。要接着玩吗？',
    continue: '继续上局',
    discard: '弃局',
  },
  over: {
    titleWon: '深渊已被碾碎',
    titleLost: '护盾击穿',
    subWon: '十一个 BOSS，五十五个扇区，一套离谱到没边的构筑。',
    diffSuffix: '{name}难度 · ',
    speedSuffix: '二倍速 · ',
    speedTripleSuffix: '三倍速 · ',
    frenzySuffix: '狂潮 · ',
    campaignMode: '闯关模式',
    endlessMode: '无尽模式',
    swarmMode: '连波模式',
    stopAt: '止步 {code}{name}',
    tileScore: '最终得分',
    tileLevel: '抵达关卡',
    tileDamage: '总伤害',
    tileCombo: '最高连击',
    tileBricks: '击碎砖块',
    tileTime: '存活时间',
    endlessLevel: '第 {n} 关',
    newRecord: '新纪录',
    rankNote: '历史第 {rank} 名 · 共 {total} 局',
    timelineTip: '{level} {name} · {time} 秒 · 受创 {n}',
    causeTitle: '击穿原因',
    causeLast: '最后一击',
    causeTimeline: '击穿前 10 秒',
    causeTaken: '本局受创',
    causeDealt: '伤害构成',
    causeTip: '应对：{tip}',
    causeClean: '护盾未受损',
    copyDiag: __XHS__ ? '查看诊断信息' : '复制诊断信息',
    diagCopied: '已复制诊断信息 ✓',
    diagManual: __XHS__ ? '可选中下方文本，轻触文本框外关闭。' : '复制未成功，请手动复制下方文本',
    quotes: [
      '护盾碎了，板还在。下一颗，站稳再接。',
      '有的光要接，有的光要让开——先分清颜色，再选站位。',
      '碎掉的只是护盾，构筑还在。下一颗照样接。',
      '漏掉的每一颗都记着数——现在知道要防的是哪一路了。',
      '砖沉过警戒线会击穿护盾——优先拆最低的一排。',
      '再打一局就好。这一局的经验都记在记录里。',
      '只是一次没接住。回去看看击穿原因，再来一局。',
      '看清楚是谁的那一招——下次站到它够不着的位置。',
      '越深的关卡越要一颗一颗接，这一局也是练习。',
      '把记录多看一眼——对手的招式都会先预告。',
      '慢一点，稳一点。优先接住最低的砖。',
      '每一局都会记进战绩。',
    ],
    retry: '再来一局',
    saveShot: '保存战绩截图',
    shotSaved: '已请求保存 ✓',
    shotFailed: '生成失败',
    viewHistory: '查看战绩',
    cloudBoard: __XHS__ ? '小红书排行榜' : '云端榜单',
    backToMenu: '返回主菜单',
  },
  history: {
    title: '战绩排行',
    summary: '本地共 {runs} 局 · 通关 {wins} 次 · 累计击碎 {bricks} 块砖',
    tabCampaign: '闯关',
    tabEndless: '无尽',
    tabSwarm: '连波',
    tabFrenzy: '狂潮',
    emptyCampaign: '还没有闯关记录。第一局，从主菜单开始。',
    emptyEndless: '还没有无尽模式记录。',
    emptySwarm: '还没有连波记录。',
    emptyFrenzy: '还没有狂潮记录。',
    whereWon: '通关 {code} {name}',
    whereLost: '止步 {code} {name}',
    whereEndless: '第 {level} 关',
    whereSwarm: '连波 第 {level} 波',
    whereFrenzy: '连波·狂潮 第 {level} 波',
    chipLatest: '最新',
    metaRow: '{where} · 连击 {combo} · 伤害 {damage} · {time} · {date}',
    stats: '连击 {combo} · 伤害 {damage} · {time} · {date}',
  },
  cloud: {
    xhsAnonymous: __XHS__ ? '未显示昵称' : '',
    xhsUnavailable: __XHS__ ? '排行榜暂不可用，可查看本机战绩。' : '',
    xhsReadFailed: __XHS__ ? '榜单读取失败，请稍后重试。' : '',
    xhsRankFailed: __XHS__ ? '暂未获取个人名次' : '',
    xhsOverLimit: __XHS__ ? '我的名次 · 500+' : '',
    xhsNoScore: __XHS__ ? '本期暂无成绩' : '',
    xhsNotPlaying: __XHS__ ? '尚未参与' : '',
    xhsFailed: __XHS__ ? '成绩未能上传。' : '',
    xhsPending: __XHS__ ? '本局成绩待确认。' : '',
    xhsPartial: __XHS__ ? '部分榜单已更新。' : '',
    title: __XHS__ ? '小红书排行榜' : '云端排行榜',
    sub: __XHS__ ? '计分对局结束后自动上传。展示前 100 名，昵称由小红书提供。' : '成绩自动上传。总榜混合所有难度，难度与模式各有独立榜单（需在服务后台创建后自动出现）。',
    nicknameLabel: '昵称',
    nicknamePlaceholder: '3–16 位英文字母、数字或下划线',
    saveName: '保存昵称',
    noteRule: '云榜昵称需 {min}–{max} 位英文字母、数字或下划线。',
    noteOk: '可以使用「{name}」。',
    toyEyebrow: __XHS__ || __WECHAT__ ? '' : 'CLOUD · BILIBILI TOY',
    toySub: __XHS__ || __WECHAT__ ? '' : '成绩自动上传到B站排行榜：总榜 / 本周 / 今日，另有无尽、战役与深渊榜。',
    toyNote: __XHS__ || __WECHAT__ ? '' : '云榜显示你的B站昵称（支持中文），无需另外设置。',
    toyNoteNamed: __XHS__ || __WECHAT__ ? '' : '云榜显示你的B站昵称：{name}',
    askEyebrow: 'CLOUD · NICKNAME',
    askTitle: '设置云榜昵称',
    askSub: '你的成绩会上传到云端排行榜。设置一个昵称，后续比分都会记在它名下。',
    askSkip: '稍后再说',
    askSaved: '已保存，后续比分将记在「{name}」名下。',
    noNickname:
      '还没有设置昵称。不设置的话，云榜会显示服务器自动分配的 Player_ 编号。只能使用 {min}–{max} 位英文字母、数字或下划线。',
    pendingNickname: '「{name}」会在下一局成绩上传后出现在云榜上。',
    currentNickname: '当前昵称：{name}',
    saving: '正在保存…',
    loading: '读取中…',
    offline: '连不上云榜。成绩和昵称都还在本机，网络恢复后打开这里再试。',
    emptyBoard: '这个榜还没有成绩。打一局，你就是第一条。',
    you: '你',
    streak: '最高连击 {n}',
    totalEntries: '共 {n} 条',
    myRank: '你排第 {rank}',
    seasonRewards:
      '结算按当月名次发放：总榜 ✦{overallTop}／{overallHigh} · 无尽 ✦{endlessTop}／{endlessHigh} · 深渊 ✦{abyssTop}／{abyssHigh} · 战役 ✦{campaignTop}／{campaignHigh} · 连波 ✦{swarmTop}／{swarmHigh}（前10／前100名）· 参与即得 ✦{play}',
    myRankOf: '你排第 {rank} / {total}',
  },
  codex: {
    title: '图鉴',
    tabUpgrades: '强化',
    tabReactions: '元素反应',
    tabBuffs: '增益',
    tabBosses: 'Boss',
    tabRules: '玩法',
    progressUpgrades: '已遇到 {n} / {total} 种强化。同体系的强化更容易一起出现。',
    progressReactions: '同时拥有两种元素时自动解锁。反应按固定节奏触发，不会每一下都炸。',
    progressBuffs:
      '关卡中砖块会不定期掉落增益胶囊；胶囊垂直落下，要用挡板接住才生效，漏掉就没了（磁力会把它吸向挡板），接住后生效数秒。增益只在当前关卡有效。',
    buffTimed: '{n} 秒',
    buffInstant: '即时',
    progressBosses: '站到落点标记下，弹幕基本都能接住。',
    progressRules: '三十秒上手，一辈子变强。',
    tabRelics: '拾遗',
    progressRelics: '拾得 {n}/{total} 块回响碎片。',
    relicLocked: '尚未拾得。多打几局，它会在结算时悄悄出现。',
    relicLine: {
      shatter: '碎裂之日',
      keepers: '界中之人',
      regions: '四域行记',
      ferry: '渡灯人',
      wings: '坠天之翼',
      notes: '拾光小笺',
    },
    relic: {
      sh1: '第一道裂纹｜界的第一道裂纹出现在无人仰望的高天。没有巨响——世界只是像一只旧瓷碗，安静地裂开了一线。',
      sh2: '屏息之夜｜裂纹蔓延的那一夜，所有灯火同时暗了一瞬。后来的人把那一瞬，称作「屏息」。',
      sh3: '悬停的砖｜碎落的块从未坠地。它们悬停在离开原位的地方，成了今日场上一格格沉默的砖。击碎它们，光尘便会归位。',
      'kp-vesper': '持灯人｜星灯的持灯人。她的灯不照路，只照那些悬停的碎块——传说碎块里，还睡着旧世界的黄昏。',
      'kp-knight': '银装的誓约｜白银的守望者驻在灰岭石城。他的誓约只有一行：石城未倒，守望不停。',
      'kp-fox':
        '旧阶的焰｜焰狐守着一段没有名字的旧阶。她的焰光不为照明，是在为某个约定计时——灯灭之前，总会有人来接班。',
      'kp-astraea':
        '最硬的一张牌｜粉发的守护者握着界内最硬的一拳，却把最软的一颗心留给同行的人。该护住的东西，一样都不能少。',
      'kp-nymph':
        '口是心非的电流｜她嘴上把所有人赶走，指尖却一次一次把通信接回来。后来她终于明白：在意一个人，不用先征得谁的同意。',
      'kp-ikaros':
        '想成为的翅膀｜她从前只会服从，后来只学会了一件事——把想守护的人，送到想去的地方。据说，那便是翅膀的用处。',
      'rg-sakura': '无尽花期｜樱色的高地上花期没有尽头。据说只要折扇一开，落樱就会把裂痕再盖住一季。',
      'rg-sea': '退潮的灯｜深海的古城里潮汐的灯仍亮着。每亮一次，水就往旧世界的方向退回一寸。',
      'rg-forest': '搬运的根｜幽绿的森林里没有风，树影却一直晃动。守林的人说，那是根在底下，把碎块往深处搬。',
      'rg-rust': '无灰的齿轮｜锈色荒原最安静。风车转了数不清的年头，齿轮上却不落一粒灰——有人在打理这片荒原。',
      lm1: '窄板｜传说碎裂之后，有人造了一叶窄板，追着一盏光走。不为渡海——只为把散落的光尘，一颗一颗接回家。',
      lm2: '旧痕｜渡灯人不说话。板上的旧痕一层叠着一层——那是一颗光，又一颗光，落下来的地方。',
      lm3: '灯还亮｜光尘攒够了会怎样？渡灯人不知道，也不问。路还长，灯还亮，这就够走下去了。',
      w1: '会哭的机器｜界碎那天，最精密的翼也坠了下来。她不懂疼，却在望向同伴停住的方向时，第一次停了下来——那道指令，程序里原本就没有。',
      w2: '写不出的程序｜愿望是一种奇怪的程序：谁也写不出它，它却推着人走得很远。留下来的老住户说，它比任何引擎都可靠，从没坏过一次。',
      w3: '自己选的天空｜锁链解开那天，没有人给她指方向。她在碎块之间绕了三圈，然后朝着自己选定的那片天，飞了下去。',
      n1: '再来一颗｜接空一百颗也没关系。光不笑话谁，它只会再回来一次。站稳，再接。',
      n2: '第一颗｜没有人天生就是千连。所有的千连，都始于某一颗摇摇晃晃的第一颗。',
      n3: '灯也歇夜｜停一下不丢人。灯在夜里也要歇着，天亮了，自然会接着亮。',
      n4: '你自己的旧痕｜别人的分数是别人的路。你板上的旧痕才是你的——一颗一颗，都是你亲手接回来的。',
    },
    bossGroupCharacter: '角色类 BOSS · 战役',
    bossGroupLattice: '砖阵 BOSS',
    bossLevel: '第 {n} 关',
    bossEndless: '无尽第 {n} 关起',
    maxLevel: '最高 Lv {n}',
    unique: '唯一',
    undiscovered: '未遇到',
    requiresAny: '需要其中一项 {list}',
    requires: '需要 {list}',
    maxedDesc: '满级：{desc}',
    nextLevel: '下一级：{desc}',
    notOwned: '尚未获得',
    ruleTarget: '目标',
    ruleTargetBody:
      '清空每一关的砖块。砖墙会不断下沉，<b>沉过红色警戒线</b>的砖块会击碎一点护盾；护盾归零，本局结束。',
    ruleCatch: '接球与瞄准',
    ruleCatchBody:
      '球落到底部<b>不会丢失</b>，稍后从挡板重新发射。用挡板的不同位置接球可以控制回弹角度：边缘打出大角度，中心垂直弹回。正中接球是<b>完美接球</b>，大量充能。',
    ruleBullets: '弹幕',
    ruleBulletsBody:
      '炮台与 BOSS 会发射弹幕。<b>用挡板拦截</b>即可，漏到底部才会损失护盾。球和激光也能摧毁弹幕。',
    ruleOverdrive: '超载',
    ruleOverdriveBody: '击中与接球会为挡板充能。充满后按 <b>空格</b> 或点击，获得数秒的伤害与速度爆发。',
    ruleBuild: '构筑',
    ruleBuildBody:
      '每通过一关三选一，共 {n} 种强化、5 个稀有度。同体系的强化更容易一起出现；传说与神话以对应体系的强化为前提。集齐两种元素会自动解锁<b>元素反应</b>。',
    ruleBuffs: '临时增益',
    ruleBuffsBody:
      '击碎砖块会不定期掉落<b>增益胶囊</b>——球体分裂、球体巨化、延展挡板、时停……胶囊会垂直落下，要用挡板接住才生效，漏掉就没了；拥有磁力时会被吸向挡板。生效期间画面里会同步显示剩余时间。增益只在当前关卡有效；「共振」体系的强化能让它们出现得更勤、持续得更久。',
    bossDesc: {
      warden:
        '弹幕的开山课：横幕一列列落下、留出空档，炮台持续施压，最后一程时环形弹从四面八方展开。它没有部件可拆，全看落点节奏——跟着落点提示走位，站在空档下就能全接。',
      fox: '整幅立绘随战局三段换图：站姿、俯身、面具覆面。她掷出的每一发都是摇曳的焰光——成排摆着弧线、扇形收拢落下、悬灯焰光在半空停一拍再逐颗窜落。弹会拐弯，落点提示已把弧线算好；两侧的尾巴又小又脆，先拆掉能让她安静大半。',
      vesper:
        '星灯连发与缓慢的重球交替而来，第二阶段起星幕一列列压下，随后环状星雨在四周散开；最后一程星灯一次倾泻八发。重球被挡下就不会裂开，先拆星灯能掐断连发；裙摆最耐打、头最脆——瞄准有回报。',
      hiyou:
        '花扇张成收拢的十字弧线，光片悬停后骤然窜落；最后一程三臂螺旋、追踪光点与环绕弹幕一起上。她的核心有护盾护着，第三阶段才永久落下——前期多拆部件，拆得越多她越安静。',
      solar:
        '永不停歇的过载炉：第二阶段起环状火花环绕释放，深处还有回卷成十字的弧线弹。火花触墙反弹一次、再撞才碎，朝上那颗会被顶墙送回正下方——别久站它正下方；炉身砖层很厚，靠持续输出慢慢拆。',
      sovereign:
        '深渊王座是弹幕的期末考：横幕留出双空档、三臂螺旋缓转，悬停后窜落的光片与一对追踪光点同期登场。所有落点都有标记，读标记要比反应快；王座层层叠甲，得靠持续输出慢慢拆。',
      moon: '无尽深处相遇的满月灯壳：焰光悬灯一排排挂起再逐颗窜落，星幕留出空档压下。招式与第 10 关的焰狐同源、密度更高——第 10 关的应对在这里原样适用，只是更快。',
      knight:
        '护面压下的白银骑士：九张画按战局递进——她越弱，画越沉。招牌是连射光束，一连发逐波重新瞄准，站定原地反而接得住；重物悬停后骤落，光弧会拐回来十字合围，终幕九连光束逐波追随。裙摆最厚、护面最脆——瞄准有回报。',
      bastion:
        '灰岭石城的守望者：横幕一列列压下留出空档，炮台持续施压，深处还有连发——每一发都重新瞄准。跟着落点提示走，站在空档下就能全接；石墙层层叠甲，靠持续输出慢慢拆。',
      isles: __TOY__
        ? ''
        : '星屑列岛的三根柱：柱与柱之间留着空档，范围系的波及跨不过空档，得一根一根拆；连锁能跨过去，每跨一次多扣一跳。空档会拦住笔直的球，跟着落点提示走位；每隔一阵星屑填满空档，三根柱短暂连成一片——这时范围系强化最有效。',
      flore:
        '整幅立绘随战局五段换图：睁眼、闭目、惊呼、蜷身、眩晕。招牌是定点绽放——低处亮起光标，随后绽成五瓣小淋浴，离开光标就接不到；花苞悬停后炸开成扇，花瓣扇会摆着弧线收拢。第三阶段起三臂螺旋与预告光柱同上，最后一程一连发逐波重新瞄准。裙摆最耐打、头最脆——瞄准有回报。',
      ikaros:
        '整幅立绘随战局六段换图：静立、备战、全展、翼损、力竭、收翼。招牌是散射连发「阿尔忒弥斯」——光羽发出后直飞不拐弯，在挡板上方散成一片，站好位置把落点接住；重装核心「赫拉克勒斯」悬停一拍后骤落，绽开成一片会拐弯的光矢；预告光柱亮起后击发，挡在道内就能挡下，离开光道反而受损。第三阶段起环射、光矢连发与三臂螺旋同上，最后一程「乌拉诺斯系统」三重环射一次倾泻，随后是逐发重新瞄准的散射连射。腿部最耐打、头最脆——瞄准有回报。',
      nymph:
        '整幅立绘随战局六段换图：抱臂、入侵、歌唱、失翼、新生、和解。她会放下干扰力场——预告后在场上亮起一片圆形光域，飞进去的光球会被带偏、被拖向下方，绕开它走就好；招牌是「Paradise Song」——从口中倾泻出一道绿光（芯是白的），落在挡板所在的一片地面上按拍打击：挡板顶在光下就把每一拍整拍接住，站得稳就不受损；挡板不在，每一拍照常落下、护盾照常受损；飞进光波里的球也会被吞掉、要等一等才从挡板重新发出；「Aphrodite」是干扰光柱，亮起后击发，挡在道内就能挡下，离开光道反而受损。她的光点都会蛇形游走，落点标记已把弧线算好；浮游终端会悬停一拍再逐个窜落。最后一程「全盘入侵」一次点亮六处光标，随后逐个炸开；被夺走的光球会化作她的光点坠落——接住它，球就立刻回来。裙摆最耐打、头最脆——瞄准有回报。',
      astraea:
        '整幅立绘随战局六段换图：登场、认真、盾裂、失盾、力竭、收场。她是出手最快、却算不准的一位——「Chrysaor」光斩会左右摇摆着落下，突进会悬停一拍再窜出。招牌是跃斩——挡板站过的地方亮起光标，一拍后光斩落在那里，离开光标就接不到。第三阶段起是她的大招：挡板所在的一片地面先亮起蓝白色预告、挂一拍，随后一道蓝白色的宽光斩顺着整条亮道直落下来、钉在原地按拍持续打击；它不是光点，切不碎、也弹不回去——挡板顶在光下就把每一拍整拍接住，站得稳就不受损；挡板不在，每一拍照常落下、护盾照常受损；碰到它的球也会被吞掉、要等一等才从挡板重新发出。她的光盾是一个可击破的部位，很硬，但第三阶段开场必定破碎、碎成一圈碎片，此后横扫与掷盾不再出现。裙摆最耐打、头最脆——瞄准有回报。',
      chaos:
        '整幅立绘随战局六段换图：漂游、立定、碎裂、新生、跪地张臂。阶段切换与换图同步——前三次换图各开启一个新阶段，每进一个新阶段，她先把为新形态留着的那一招放出来。平时反复使的是「钢翼光道」：翼尖先亮出一条光道，随后钢翼沿道一次落下，挡板压在光道内就能挡下。「美杜莎」是从她的头、身、裙三个位置同时发出的分身连发，两波接连落下，像场上突然多出了几个她；「奇美拉」是悬停一拍的火球，绽开成一片燃烧的余烬；钢翼的刃会摆着弧线落下、也会回卷成十字。第三阶段起，翅膀会聚拢成「聚合火球」——近乎一块挡板宽的黑紫色火球，缓缓压向挡板原先站的位置，落到护盾线时炸开的范围覆盖全场，波及的光球会被送回挡板重新出发，场上至少留两颗：用挡板接住，它就在挡板上散开、不扣护盾；只躲开落点不算躲开。最后一程「潘多拉系统」三重环射一次倾泻，随后是逐发重新瞄准的钢刃连发。她还会把深黑之海的碎块浮回墙上拆开的位置。她的光点都会蛇形游走，落点标记已把弧线算好。裙摆最耐打、头最脆——瞄准有回报。',
      hiyori:
        '整幅立绘随战局六段换图：静立、戒备、前倾、后仰、拄杖、阖眼。她会挥杖起风——全场刮起一阵横风，飞行中的光球都会顺着风向慢慢拐弯；风不是攻击，挡不住、也不扣护盾，读着风向调整站位就好。背后的古钟会放雷：光道亮出后一记雷击落下，挡板压在光道内就能挡下。古钟还会撑起一座蓝色立方体——六面各挡下一次打击，第六次后碎开，隔一阵重新撑起。她的铃铛会悬停一拍再骤落，绽开成一片小铃光。第三阶段起「风暴」来了——横风之下三道光道接连落雷，抱住中间那道光道，整轮都接得住。最后一张图首次亮起时，古钟会倒转一次：磨掉的部分会一点点长回来、画面随之退回，一局只发生一次。她抛出的光羽与风刃都会蛇形游走，落点标记已把弧线算好。裙摆最耐打、头最脆——瞄准有回报。',
    },
    ruleRiposte: __TOY__ ? '' : '弹反与完美格挡',
    ruleRiposteBody: __TOY__
      ? ''
      : '装<b>弹反协议</b>后，挡板正面拦下的光点会被自动打回。正中拦下是<b>完美格挡</b>：与完美接球同一判定，充能最多。挡板上方的小格是剩余弹反次数，随时间回充。',
    rulePins: __TOY__ ? '' : '钉选与禁用',
    rulePinsBody: __TOY__
      ? ''
      : '三选一里可以花碎晶「<b>钉选</b>」想要的卡：被钉的卡在「刷新」时不会被换走，至多两张，本次选卡结束后释放；没用上的钉选会退还碎晶。也可以花碎晶「<b>禁用</b>」不想要的卡，本局绝迹。',
    ruleMechanisms: __TOY__ ? '' : '机关砖',
    ruleMechanismsBody: __TOY__
      ? ''
      : '越深的墙里越多：<b>发条砖</b>左右摆动；<b>传送砖</b>成对出现，把球送到同伴处；<b>护盾发生器</b>替邻砖挡下打击，本身被击碎时护盾一起消失；<b>分裂砖</b>碎成两半。',
    ruleCompanions: __TOY__ ? '' : '伙伴',
    ruleCompanionsBody: __TOY__
      ? ''
      : '商店可解锁伙伴，随行至多三位，各自蓄能约 90 秒。蓄满后点她的头像出手；在完美接球或弹反后的时机手动出手，加成更多。',
    ruleSwarm: __TOY__ ? '' : '连波',
    ruleSwarmBody: __TOY__
      ? ''
      : '主菜单的第四种玩法：砖块一波接一波涌入，打出伤害攒出强化，站得越深名次越高。',
    ruleCrystals: '碎晶',
    ruleCrystalsBody: '击碎砖块掉落碎晶，可用于<b>刷新</b>三选一，或<b>跳过</b>换取更多碎晶。',
  },
  collection: {
    title: __TOY__ ? '' : '画廊',
    tabCards: '闪卡',
    groupBoss: 'BOSS 闪卡 · 击败点亮',
    groupRelics: '拾遗手稿',
    progressRelics: __TOY__ ? '' : '已拾得 {n} / {total} 块',
    relicLocked: __TOY__ ? '' : '尚未拾得',
    tabAchievements: __TOY__ ? '' : '成就',
    progressCards: '已点亮 {n} / {total} 张',
    cardLocked: '尚未击败',
    cardObtained: '新卡点亮',
    relicObtained: '拾得手稿',
    revealHint: '点按任意处继续',
    badgeNew: 'NEW',
    cardSkill: {
      fox: '悬灯焰光',
      hiyou: '花扇十字弧线',
      vesper: '星灯倾泻',
      knight: '九连光束',
      flore: '定点绽放',
      ikaros: '乌拉诺斯系统',
      nymph: 'Paradise Song',
      astraea: '超振动光子剑',
      chaos: '潘多拉系统',
      hiyori: '古钟风暴',
    },
  },
  settings: {
    title: '设置',
    language: '语言',
    music: '音乐音量',
    sfx: '音效音量',
    shake: '屏幕震动',
    flashes: '闪烁效果',
    paddleFx: '接球特效',
    glow: '光圈特效',
    quality: '画质',
    qualityLow: '低 · 流畅优先',
    qualityMedium: '中',
    qualityHigh: '高 · 全特效',
    seed: '固定种子',
    seedPlaceholder: '留空则每局随机',
    perfHead: '性能诊断',
    perfButton: '检测渲染耗时',
    perfCollecting: '正在采集…',
    perfLine: '平均 {fps} fps · 低帧 {low} fps · 卡顿 {jank}%',
    perfAdjusted:
      '实际生效：{tier}。本机帧率不足时游戏会自动降档并记住；手动选择画质后，会按你的选择重新尝试。',
    perfGaveUp: '检测到帧率偏低，但降低画质并不能改善——多半是系统省电模式限制了帧率，与画质无关。',
    perfFail: '未能测得渲染耗时。',
    gpuLine: 'GPU 每帧约 {ms} ms — {parts}（每个通道含约 0.1ms 测量开销）',
    gpuComposite: '合成',
    gpuBackdrop: '背景',
    gpuLights: '光效',
    gpuSurfaces: '砖与球',
    gpuBloom: '泛光',
    gpuNebula: '星云',
    gpuText: '数字',
    done: '完成',
  },
  callouts: {
    perfectSub: '完美接球',
    blockSub: '完美格挡',
    bossDownSub: '首领击破',
    enragedSub: 'BOSS 狂暴',
    phaseSub: '阶段 {n}',
    overdriveSub: '超载',
    timeStopSub: '时停',
    sectorClearSub: '关卡清除',
    waveClearSub: '下一波即将开始',
    waveCount: '共 {n} 波',
    buffSub: '{name} · 增益 {n} 秒',
    buffTwinSub: '{name} · 双共振 {n} 秒',
    dodgeSub: '护盾未受损',
    reactionToast: '元素反应 · {name}',
    reactionDetail: '{recipe}：{desc}',
    difficultyToast: '{name}难度 · {en}',
    speedToast: '二倍速 · 2× SPEED',
    speedToastBody: '本局场上一切速度翻倍，分数与奖励照常',
    speedTripleToast: '三倍速 · 3× SPEED',
    speedTripleToastBody: '本局场上一切速度三倍，分数与奖励照常',
    frenzyToast: '狂潮 · FRENZY',
    frenzyToastBody: '砖墙落得更快更密，落地即可击碎；高品质协议更早出现',
    firstToastTitle: __XHS__ ? '左右滑动控制挡板' : '移动鼠标控制挡板',
    firstToastBody: '球落到底部不会丢失。用挡板边缘接球可以打出大角度，正中接球大量充能。',
    bannerMutator: '变异 · {name} — {desc}',
    qualityAdjustedTitle: '画质已自动调整',
    qualityAdjustedBody: '本机帧率不足，现为「{tier}」，已为这台设备记住。可在设置里手动改回',
    qualityGaveUpTitle: '已回到最合适的画质',
    qualityGaveUpBody: '降低画质并没有提高帧率，卡顿另有原因（常见于系统省电模式限制帧率）',
    contextLostTitle: '图形驱动已断开',
    contextLostBody: '显卡上下文丢失，已自动暂停。建议刷新页面后继续。',
  },
  governor: {
    qualityHigh: '高',
    qualityMedium: '中',
    qualityLow: '低',
    scaled: '{name}（{pct}% 渲染分辨率）',
  },
  tutorial: {
    sub: '一分钟了解碎界的规则、护盾、强化与变异。',
    skip: '跳过',
    prev: '上一步',
    next: '下一步',
    start: '开始游戏',
    dotsLabel: '说明页',
    pageAria: '第 {n} 页',
    pages: [
      // The annotation keeps `mutators` readable on every page despite only one page carrying it.
      ...([
        {
          eyebrow: 'TUTORIAL · 01',
          title: '欢迎来到碎界',
          html: `
      <p>《碎界》是一款<b>越打越离谱的肉鸽打砖块</b>：击碎每一关的砖块，一路把挡板和球养成你的离谱流派。</p>
      <p>闯关模式共 55 个扇区、11 个 BOSS；无尽模式没有终点，越往深走越难。</p>
      <p>下面几页一分钟就能翻完。赶时间也可以随时点<b>跳过</b>——之后随时能在主菜单的「新手说明」里回来看。</p>`,
        },
        {
          eyebrow: 'TUTORIAL · 02',
          title: '挡板与球',
          art: 'paddle',
          html: `
      <p>移动<b>鼠标或手指</b>控制挡板。球落到底部<b>不会丢失</b>，稍后会从挡板重新发射。</p>
      <p>用挡板的不同位置接球控制回弹角度：<b>边缘</b>打出大角度，<b>中心</b>垂直弹回。正中接球是<b>完美接球</b>，充能最多。</p>
      <p><b>超载</b>：击中砖块和接球都会为挡板充能。充满后按 <kbd>空格</kbd> 或点击提示按钮（触屏时位于场地左上角），获得 {overdrive} 秒的伤害与速度爆发。</p>
      <p>电脑端随时可按 <kbd>P</kbd> 或 <kbd>Esc</kbd> 暂停。</p>`,
        },
        {
          eyebrow: 'TUTORIAL · 03',
          title: '护盾与受损',
          art: 'danger',
          html: __TOY__
            ? `
      <p>画面左上角那排发光小格就是你的<b>护盾</b>（生命值）：开局 {maxHp} 格，部分强化能提高上限。</p>
      <p>护盾只从两个地方掉：</p>
      <ul>
        <li><b>警戒线</b>——砖墙一直在下沉，沉过底部红色警戒线的砖块被击碎，护盾 −1。</li>
        <li><b>弹幕</b>——炮台与 BOSS 会朝挡板发射弹幕。用挡板拦截即可，漏到底部护盾 −1。</li>
      </ul>
      <p>每次受损后有约 1 秒的缓冲，不会连续受损；超载能量会损失一部分。连击默认清零，选用「连击接力」后可保留部分连击。</p>
      <p>回复途径：击败 BOSS 护盾 +1；关卡内偶尔掉落红心，接住即回复 1 格。<b>护盾归零，本局结束。</b></p>`
            : `
      <p>画面左上角那排发光小格就是你的<b>护盾</b>（生命值）：开局 {maxHp} 格，部分强化能提高上限。</p>
      <p>护盾只从三个地方掉：</p>
      <ul>
        <li><b>警戒线</b>——砖墙一直在下沉，沉过底部红色警戒线的砖块被击碎，护盾 −1。</li>
        <li><b>弹幕</b>——炮台与 BOSS 会朝挡板发射弹幕。用挡板拦截即可，漏到底部护盾 −1。</li>
        <li><b>光束与地面招式</b>——光束挡不住，站开就打不到；地面招式会在亮起的预告处按拍落下，离开那里即可。</li>
      </ul>
      <p>每次受损后有约 1 秒的缓冲，不会连续受损；超载能量会损失一部分。连击默认清零，选用「连击接力」后可保留部分连击。</p>
      <p>回复途径：击败 BOSS 护盾 +1；关卡内偶尔掉落红心，接住即回复 1 格。<b>护盾归零，本局结束。</b></p>`,
        },
        {
          eyebrow: 'TUTORIAL · 04',
          title: '三选一强化',
          html: `
      <p>每通过一关进行<b>三选一</b>，所选强化只在本局内生效，一层层叠成流派。目前共有 {upgrades} 种强化、5 个稀有度：普通 → 稀有 → 史诗 → 传说 → 神话。</p>
      <p>强化分体系——球体 / 挡板 / 伤害 / 烈焰 / 极寒 / 雷霆 / 腐蚀 / 虚空 / 爆炸 / 激光 / 时空 / 贪婪 / 生存 / 超载 / 共振。<b>同体系的强化更容易一起出现</b>。</p>
      <p><b>元素反应</b>：同时拥有两种元素强化（冰、火、雷、腐蚀）会自动解锁组合效果，例如「冰 + 火」的融化。</p>
      <p><b>临时增益</b>：关卡里击碎砖块会不定期掉落<b>增益胶囊</b>——球体分裂、球体巨化、延展挡板、时停……胶囊会垂直落下，要用挡板接住才生效，漏掉就没了（磁力会把它吸向挡板）；接住后生效数秒，只在当前关卡有效。「共振」体系的强化专门与它们联动。</p>
      <p><b>碎晶</b>：击碎砖块掉落碎晶 ◆，可以在三选一里「刷新」选项，也可以「跳过」换取碎晶攒着用。</p>`,
        },
        {
          eyebrow: 'TUTORIAL · 05',
          title: '关卡变异与阻碍',
          art: 'threats',
          mutators: true,
          html: `
      <p>部分关卡开场会预告一条<b>变异</b>：整关的规则被改写，有的添乱，有的反而给甜头。</p>
      <p>更高的难度还会出现会<b>吞球的湮灭砖</b>；「深渊」难度每 16 秒还会抹掉一个多余的球。BOSS 战拖得越久越危险——超时进入<b>狂暴</b>后，BOSS 砖墙开始加速下沉。</p>`,
        },
        ...(__TOY__
          ? []
          : [
              {
                eyebrow: 'TUTORIAL · 06',
                title: '进阶机制速览',
                html: `
      <p><b>弹反</b>：装「弹反协议」后，挡板正面拦下的光点会被自动打回；<b>正中拦下</b>就是完美格挡。挡板上方的小格是剩余弹反次数，随时间回充。</p>
      <p><b>钉选与禁用</b>：三选一里可以花碎晶「钉选」想要的卡（刷新时不会被换走），也可以花碎晶「禁用」不想要的卡，本局绝迹。</p>
      <p><b>伙伴</b>：商店可解锁伙伴，随行至多三位，冷却各自独立；蓄满后点她的头像出手，在完美接球或弹反后出手加成更多。</p>
      <p><b>机关砖</b>：越深的墙里越多——发条砖左右摆动，传送砖把球送到同伴处，护盾发生器替邻砖挡下打击，分裂砖碎成两半。</p>
      <p><b>连波</b>：主菜单的第四种玩法——砖块一波接一波涌入，打出伤害攒出强化，站得越深名次越高。</p>`,
              },
            ]),
        {
          eyebrow: __TOY__ ? 'TUTORIAL · 06' : 'TUTORIAL · 07',
          title: '准备就绪',
          html: `
      <p>前几关节奏轻松，先把接球手感找回来。构筑成型之后，画面会越来越热闹。</p>
      <p>想查强化细节和元素反应：主菜单 →<b>图鉴</b>，「玩法」标签里有同样的规则速览。</p>
      <p>设置里可以调整音量、画质与屏幕震动；本机帧率不足时，游戏会自动降档保流畅。</p>
      <p>准备好了？点右下角，开一局。</p>`,
        },
      ] as TutorialPage[]),
    ],
  },
  changelog: {
    eyebrow: 'CHANGELOG · v{version}',
    title: '更新日志',
    sub: '以下是近几次更新的内容，之后可以随时点主菜单左下角的版本号回看。',
    latest: '最新',
    close: '知道了',
    menuLabel: '更新日志',
    menuAria: '查看更新日志',
    // Newest first. Write a release for players rather than from commit messages: what changed in
    // play, in the words the game itself uses for things, and within the platform review vocabulary
    // (no combat-flavoured terms, no inflated numbers, nothing that points off-platform).
    versions: [
      {
        version: '0.25.0',
        date: '2026-12-31',
        title: '对局碎晶兑换',
        notes: [
          '暂停页和选卡页新增碎晶兑换。',
          '可兑换护盾、临时增伤、时停或清除砖块。Boss 关可降低部件耐久。',
          '调整暂停页布局。',
        ],
      },
      {
        version: '0.24.0',
        date: '2026-12-30',
        title: '连波·狂潮',
        notes: [
          '连波新增狂潮改版，在开局界面的连波页签下开启。',
          '狂潮下砖墙落下更快更密，砖块落地即可击碎。',
          '狂潮下高品质协议更早出现。',
          '狂潮成绩不计入连波榜。',
        ],
      },
      {
        version: '0.23.0',
        date: '2026-12-30',
        title: '自动超载与连击增幅',
        notes: ['开局界面新增自动超载开关。', '选卡新增四项增幅：连击接力、光束扩展、脉冲加速、并行光路。'],
      },
      {
        version: '0.22.0',
        date: '2026-12-27',
        title: '主攻协议',
        notes: ['新增五种开局协议。', '融合场新增主攻预设。'],
      },
      {
        version: '0.21.0',
        date: '2026-12-27',
        title: 'Boss 光环',
        notes: ['新增四种 Boss 招式。', '新增光环落点提示和接招回击。'],
      },
      {
        version: '0.20.0',
        date: '2026-12-27',
        title: '花式击球与融合场',
        notes: ['新增花式击球和轨迹提示。', '新增六种强化融合和星标能力。', '新增融合场和三式挑战。'],
      },
      {
        version: '0.19.0',
        date: '2026-12-26',
        title: '流派研究与试炼',
        notes: [
          '新增每日轮换试炼和星环标记。',
          '新增 6 条流派路线和预设试炼。',
          '新增选卡追踪标记和今日任务入口。',
        ],
      },
      {
        version: '0.18.2',
        date: '2026-12-25',
        title: '三倍速',
        notes: [
          '<b>新速度档</b>：无尽与连波开局前的速度开关新增三倍速档位，点按在标准、二倍、三倍间循环，场上一切随倍速，分数与奖励照常。',
        ],
      },
      {
        version: '0.18.1',
        date: '2026-12-22',
        title: '社区入口',
        notes: [
          '<b>新入口</b>：主菜单新增「社区」，可以在游戏内看动态、聊玩法、提反馈。',
        ],
      },
      {
        version: '0.18.0',
        date: '2026-12-12',
        title: '第十一章「发条钟塔」与新的关底对手',
        notes: [
          '<b>新章节</b>：战役扩充到 55 个扇区，新增第十一章「发条钟塔」。',
          '<b>新对手</b>：第 55 关迎来新的关底对手，整幅立绘随战局换图。',
          '<b>新机制</b>：她会起风，全场横风让飞行中的光球顺风向拐弯；古钟放雷，光道预告、挡板可挡；蓝色立方体替她挡六次打击；最后一张图首次亮起时古钟倒转一次，磨掉的部分会一点点长回来。',
          '<b>无尽</b>：无尽关卡对手的轮换加入新成员，每五关一位。',
          '<b>图鉴</b>：图鉴新增她的弹幕应对。',
        ],
      },
      {
        version: '0.17.0',
        date: '2026-12-12',
        title: '第十章「深黑之海」与新的关卡对手',
        notes: [
          '<b>新章节</b>：战役扩充到 50 个扇区，新增第十章「深黑之海」。',
          '<b>新对手</b>：第 50 关迎来新的关卡对手，整幅立绘随战局换图。',
          '<b>新机制</b>：她的立绘随受损程度更换，阶段切换与换图同步。',
          '<b>新技能</b>：钢翼光道——先亮出光道，再沿道落下；挡板压在光道内即可挡下。',
          '<b>新技能</b>：聚合火球——大型火球落到护盾线时大范围炸开，波及的光球会被送回挡板重新出发，场上至少留两颗；用挡板接住即可挡下。',
          '<b>无尽</b>：无尽关卡对手的轮换加入新成员，每五关一位。',
          '<b>图鉴</b>：图鉴新增她的弹幕应对。',
        ],
      },
      {
        version: '0.16.0',
        date: '2026-12-07',
        title: '机关砖',
        notes: [
          '<b>机关砖</b>：战役第 8 关起，砖阵里会随机出现四种机关砖，每一种都会改变球路与打击顺序。',
          '<b>发条砖</b>：左右巡移的齿轮砖，球要追着它打。',
          '<b>传送砖</b>：成对相连——光球击中一块，便从另一块钻出；拆掉任何一块，这条路就断开。',
          '<b>护盾发生器</b>：为相邻砖块各挡下一次打击，灼烧与腐蚀可以烧穿护盾，先拆发生器也能一并破盾。',
          '<b>分裂砖</b>：击碎时裂成两块半大的碎砖。',
        ],
      },
      {
        version: '0.15.0',
        date: '2026-12-03',
        title: '受创追溯：护盾记录与击穿原因',
        notes: [
          '<b>护盾记录</b>：局内新增受创记录——每次护盾受损都会记下来自哪位对手的哪一招，受损后短暂展开，平时收成一行，不遮挡场地。',
          '<b>受创反馈</b>：护盾受损时挡板上方会浮现损失的护盾数，并按来源显示不同颜色——弹幕、光束、光域打击、越线各有一种颜色，护盾格同步闪同色。',
          '<b>伤害配色</b>：构筑自动打出的伤害（爆炸、闪电、光束、碎片等）改为青色数字，区域伤害（黑洞、火池）为蓝紫色，与直击的白、暴击的金、腐蚀的绿、灼烧的橙区分。',
          '<b>击穿原因</b>：对局结束页新增击穿原因——最后一击的来源、击穿前的受创时间线、本局受创构成、伤害构成，与一条对应的应对提示。',
          '<b>诊断信息</b>：结算页新增「复制诊断信息」——种子、关卡、构筑与完整受创记录一键复制，反馈问题更方便。',
          '<b>颜色说明</b>：暂停页新增颜色说明，随时查看各种颜色数字的含义。',
          '<b>更正</b>：Paradise Song 的光可以用挡板顶住、把每一击都接住（0.14.0 说明有误）；飞进光波里的球仍会被吞掉。',
        ],
      },
      {
        version: '0.14.0',
        date: '2026-12-02',
        title: '断点续玩、赛季与训练场',
        notes: [
          '<b>续玩</b>：对局进度在关卡与选卡边界自动存档；意外关闭后，开屏可选择继续上局或弃局。',
          '<b>训练场</b>：新增训练场——挑一个 Boss、配一套开局构筑，反复练习；训练对局不计入战绩，也不上传榜单。',
          '<b>赛季</b>：各排行榜按自然月开榜，届满按各榜名次分档自动发放。',
          '<b>成就</b>：新增 16 条档位成就，达成即自动发放，商店「进度」页可查。',
          '<b>拾遗</b>：新增 6 条故事线、23 块碎片，对局中拾得后收入图鉴。',
          '<b>新招式</b>：第 35 关对手新增「阿波罗」——紫焰光矢被挡板挡下时炸开，清除周围的弹幕；伊卡洛斯的伙伴技能也换成了「阿波罗」。',
          '<b>招式重做</b>：第 40 关对手新增干扰力场，Paradise Song 改为钉在固定区域按拍持续打击——挡不掉，飞进光波里的球也会被吞掉。',
          '<b>新招式</b>：第 45 关对手新增「超振动光子剑」——蓝白色预告亮起后，宽光斩直落钉住场地，按拍持续打击。',
          '<b>提示</b>：对手施展这些新招式前，会先喊出招式的名字。',
          '<b>难度调整</b>：深渊难度更难，但依然可以通关。',
        ],
      },
      {
        version: '0.13.0',
        date: '2026-12-01',
        title: '伙伴各自蓄能与出手演出',
        notes: [
          '<b>伙伴</b>：每位伙伴各自蓄能，蓄满即可出手，互不占用。',
          '<b>演出</b>：伙伴出手时会闪现她的立绘。',
          '<b>调整</b>：单档蓄能时间拉长，队伍的整体出手节奏与此前相当。',
        ],
      },
      {
        version: '0.12.0',
        date: '2026-12-01',
        title: '第九章「穹界之门」与新的关卡对手',
        notes: [
          '<b>新章节</b>：战役扩充到 45 个扇区，新增第九章「穹界之门」。',
          '<b>新对手</b>：第 45 关迎来新的关卡对手，整幅立绘随战局换图。',
          '<b>新机制</b>：她的光盾是可以击破的部位，第三阶段开场必定破碎。',
          '<b>无尽</b>：无尽关卡对手的轮换加入新成员，每五关一位。',
          '<b>图鉴</b>：图鉴新增她的弹幕应对。',
        ],
      },
      {
        version: '0.11.0',
        date: '2026-12-01',
        title: '伙伴系统',
        notes: [
          '<b>新功能</b>：伙伴。通关对应关卡后可携带该角色出战，也可在星尘商店兑换。',
          '<b>携带</b>：战前最多携带 3 位，席位随结识数量与通关进度开启。',
          '<b>出手</b>：全队共用一条冷却，约 30 秒一次；可设为自动出手，或按键、点击徽记手动出手。',
          '<b>趁势</b>：完美接球或弹反后 2 秒内出手，效果 +25%。',
        ],
      },
      {
        version: '0.10.0',
        date: '2026-12-01',
        title: '第八章「云端航路」与新的关卡对手',
        notes: [
          '<b>新章节</b>：战役扩充到 40 个扇区，新增第八章「云端航路」。',
          '<b>新对手</b>：第 40 关迎来新的关卡对手，整幅立绘随战局换图。',
          '<b>新外观</b>：新增方形光点的样式，她的弹幕都以这种外观呈现。',
          '<b>无尽</b>：无尽关卡对手的轮换加入新成员，每五关一位。',
          '<b>图鉴</b>：图鉴新增她的弹幕应对。',
        ],
      },
      {
        version: '0.9.0',
        date: '2026-11-30',
        title: '第七章「落星之野」与新的关卡对手',
        notes: [
          '<b>新章节</b>：战役扩充到 35 个扇区，新增第七章「落星之野」。',
          '<b>新对手</b>：第 35 关迎来新的关卡对手，整幅立绘随战局换图。',
          '<b>新外观</b>：新增羽毛样式的光点，她的弹幕都以羽毛外观呈现。',
          '<b>无尽</b>：无尽关卡对手的轮换加入新成员，每五关一位。',
          '<b>图鉴</b>：图鉴新增她的弹幕应对。',
        ],
      },
      {
        version: '0.8.0',
        date: '2026-11-30',
        title: '第六章「花影庭园」与新的关卡对手',
        notes: [
          '<b>新章节</b>：战役扩充到 30 个扇区，新增第六章「花影庭园」。',
          '<b>新对手</b>：第 30 关迎来新的关卡对手，整幅立绘随战局换图。',
          '<b>新外观</b>：新增花瓣样式的光点，她的弹幕都以花瓣外观呈现。',
          '<b>无尽</b>：无尽关卡对手的轮换加入新成员，每五关一位。',
          '<b>图鉴</b>：图鉴新增她的弹幕应对。',
          '<b>制导修复</b>：带制导的球长时间落空时，借墙反弹也消耗一次制导次数；修复了对阵角色对手时制导球贴着顶墙不落的问题。',
          '<b>难度调整</b>：第 15、25、30 关的关卡对手更耐打，战斗时长回到调整前的设计节奏。',
        ],
      },
      {
        version: '0.7.0',
        date: '2026-11-29',
        title: '第五章「灰岭石城」与 25 关战役',
        notes: [
          '<b>新章节</b>：战役扩充到 25 个扇区，新增第五章「灰岭石城」。',
          '<b>新关卡</b>：第 25 关比第 20 关更耐打，难度阶梯之后每五关一级。',
          '<b>新弹幕</b>：新增光束弹幕，落点全部有提示；站进落点空档就能接住。',
          '<b>图鉴</b>：图鉴新增 Boss 页，收录各关卡的弹幕应对。',
        ],
      },
      {
        version: '0.6.0',
        date: '2026-11-29',
        title: '第四章「月夜古径」与图鉴 Boss 页',
        notes: [
          '<b>新章节</b>：战役扩充到 20 个扇区，新增第四章「月夜古径」。',
          '<b>新关卡</b>：第 10 关与第 15 关迎来新的关卡对手。',
          '<b>关卡调整</b>：后期对手移到更深的关卡，越往深处越密集。',
          '<b>新弹幕</b>：新增悬灯式弹幕，先悬停再逐颗落下，落点有提示。',
          '<b>图鉴</b>：图鉴新增 Boss 页。',
          '<b>制导</b>：制导球会优先飞向关卡的对手。',
          '<b>反弹</b>：对手的弹触墙反弹一次，第二次撞墙碎裂。',
        ],
      },
      // Earlier releases describe other platforms' online services.
      ...(__XHS__ || __WECHAT__ ? [] : [{
        version: '0.5.0',
        date: '2026-11-26',
        title: '每日循环、涂装、自选协议与跨设备星尘',
        notes: [
          '<b>每日循环</b>：每天首个对局的星尘翻倍；每天三个任务，达成即发放、次日刷新。任务在商店「进度」页查看。',
          '<b>涂装</b>：星尘商店新增「涂装」页——四款球体涂装（星轨 / 熔金 / 极光 / 深空）与一款背景主题「霓虹回廊」，全部程序化生成；获得后可随时在原色与涂装间切换。',
          '<b>自选协议</b>：压轴协议「自选协议」上架——开局从普通/稀有强化里自选两张，自己写自己的起点。',
          '<b>补给试用</b>：还没拥有的补给可以先免费试一局，再决定要不要兑换。',
          '<b>跨设备星尘</b>：在B站 Toy 中游玩时，星尘余额会通过平台云存储自动同步，换设备也能接着用（仅限 Toy 环境，其余环境一切照旧）。',
        ],
      },
      {
        version: '0.4.0',
        date: '2026-11-26',
        title: '星尘商店：对局换星尘，兑换开局协议与携带补给',
        notes: [
          '<b>星尘商店</b>：主菜单新增「星尘商店」。对局结束按游玩时长与表现结算星尘，闯关通关另有加成。星尘只靠对局获得，只保存在本机。',
          '<b>开局协议 ×14</b>：壁垒、寒霜、时序、暴击、超载、时停、融化、虚空、轨道、雷云、雷霆、镜像、超导、剧爆——每个都是一个新的流派起点，其中三种开局即可触发元素反应。',
          '<b>携带补给 ×6</b>：碎晶箱、预充能、应急护盾、保底刷新、先手模块、续战核心。补给永久拥有，经携带槽位带进对局；槽位随战绩解锁（累计出击 10 局、通关闯关模式）。',
          '<b>里程碑 ×31</b>：首次完美接球、首次触发元素反应、各难度通关、无尽深度、连击峰值……全部自动发放，无需领取；首次选用一种强化，另有星尘。',
          '<b>心愿单</b>：锁定一件商品，主菜单与结算页常驻「还差多少星尘」。',
          '<b>首局礼</b>：完成第一局对局即得 250 星尘，加上对局所得，第一局结束就能兑换第一件补给。',
        ],
      },
      {
        version: '0.3.1',
        date: '2026-11-26',
        title: '榜单与操作修复',
        notes: [
          '<b>榜单读取更省</b>：打开云端榜单不再重复请求同一份数据，B站 Toy 共享的读取额度消耗大约减半。',
          '<b>深局分数显示还原</b>：超过 1600 万的成绩在 Toy 榜上显示真实分数，不再是被压缩后的近似值。',
          '<b>成绩自动补传</b>：网络波动导致上传中断的成绩会在后台自动重试；打开榜单或网络恢复时立即尝试。',
          '<b>弹层键盘修正</b>：教程与更新日志弹层打开时，Tab 键不再落到背后的菜单按钮。',
          '<b>重抽防误触</b>：快速双击重抽按钮，只扣除一次碎晶。',
          '<b>启动与昵称修复</b>：修复 B站 Toy 环境启动时昵称预取报错的问题；带后缀的较长昵称在重启后不再丢失。',
        ],
      },
      {
        version: '0.3.0',
        date: '2026-11-26',
        title: '制导重做 · 计分调整 · 手机端修复',
        notes: [
          '<b>制导重做</b>：制导核心与「制导蜂群」胶囊改为按次锁定。球每次回到挡板时装填若干次制导，拐弯命中一块砖即消耗一次，耗尽后下次触板再装填；制导核心的装填次数随等级提升（3 / 4 / 5 次）。球会优先锁定更快能打到的砖——借墙反弹也算一条路——落单的砖排在其后。',
          '<b>发射垂直向上</b>：开局与重生的新球从挡板正中垂直向上发射，停靠时也会居中排列——看到的位置就是发射的位置，把挡板移到砖块正下方就能精确命中。带制导的球例外：发射时仍会扇形散开寻找目标。',
          '<b>增益胶囊改为垂直掉落</b>：胶囊从砖块碎裂的位置直落，要用挡板接住才生效，落到地面就消失；拥有磁力时才会被吸向挡板。',
          '<b>计分调整（无尽模式）</b>：单块砖的计分设了上限——分数随清掉的砖块增长，不再随深层关卡砖块的强度指数膨胀，标准难度下约第 18 关起生效。闯关模式各难度的分数与之前逐位相同。',
          '<b>B站排行榜修复</b>：超深的无尽对局成绩超过榜单的分数上限时，不再全部并列在同一个封顶值上——1600 万以内的分数原样上榜，之上的按对数压缩，仍能分出先后。',
          '<b>手机竖屏</b>：连击读数去掉面板、变成不遮场的文字，连击归零时自动淡化；触屏端的超载提示按钮挪到场地左上角，避开拖动挡板的拇指，点按时也不会再把挡板拽过去。',
          '<b>增益栏修复</b>：对局结束的瞬间收回全部临时增益，增益栏不再残留上一局的图标。',
          '<b>更新日志</b>：新增本页面。以后每次更新，进入主菜单时会先弹出一次更新内容，看过即不再重复；随时可以点主菜单左下角的版本号回看。',
        ],
      },
      {
        version: '0.2.0',
        date: '2026-11-25',
        title: '卡池扩容：临时增益与共振体系',
        notes: [
          '<b>强化 39 → 56 种</b>：新增「共振」体系 5 张——共振线圈、增益天线、肾上腺素、双共振、永动引擎；另有弹性地板、闪避协议、缓速力场、精准校准、电容组、回收协议、过载余波、临界质量、雷云、腐蚀蔓延、野火、棱镜。',
          '<b>17 种临时增益</b>：关卡中砖块会不定期掉落增益胶囊，接住后生效数秒，只在当前关卡有效——球体分裂、球体巨化、延展挡板、时停、弹幕屏障……增益按局势出现：砖墙逼近警戒线时多为输出型，护盾见底时多为修复型。图鉴新增「增益」页。',
          '<b>难度等级</b>：开局可选标准 / 进阶 / 困难 / 噩梦 / 深渊五档，难度越高得分倍率越高；高难度会出现吞球的湮灭砖，深渊难度每 16 秒抹掉一个多余的球。',
          '<b>在线排行榜</b>：对局结束后成绩自动上传，可设置昵称；修复超长分数挤没昵称、数字从中间折行的问题。',
          '<b>新手说明</b>：首次进入自动弹出，六页图文讲解规则、护盾与强化；之后可在主菜单随时回看。',
          '<b>界面语言</b>：新增中文、English、日本語、한국어 四种界面语言，默认中文，可在设置中切换。',
          '<b>手机端优化</b>：竖屏专属布局与紧凑卡片，适配刘海屏与安全区；帧率不足时自动降低画质，暂停、选强化等静止画面降低刷新率以减少发热；修复部分设备上音效几乎全灭的问题。设置页新增性能诊断。',
        ],
      },
      {
        version: '0.1.0',
        date: '2026-11-25',
        title: '初版上线',
        notes: [
          '越打越离谱的肉鸽打砖块：55 个扇区的闯关模式与无尽模式，62 种强化、元素反应、11 个多部件 BOSS，以及本地战绩排行。',
        ],
      }]),
    ] as ChangelogEntry[],
  },
  scorecard: {
    report: 'RUN REPORT · 战绩报告',
    finalScore: '最终得分 · FINAL SCORE',
    newRecord: '新纪录 NEW RECORD',
    rank: '历史第 {rank} 名 · RANK #{rank}',
    localCount: '本地 {n} 局',
    clearedAll: '通关全部扇区',
    stoppedAt: '止步 {code} {name}',
    modeCampaign: 'CAMPAIGN · 闯关模式',
    modeEndless: 'ENDLESS · 无尽模式',
    modeCampaignShort: '闯关模式',
    modeEndlessShort: '无尽模式',
    tileLevel: '抵达关卡',
    tileDamage: '总伤害',
    tileCombo: '最高连击',
    tileBricks: '击碎砖块',
    tileTime: '存活时间',
    tileRank: '历史排名',
    endlessLevel: '第 {n} 关',
    rankOf: '第 {rank} / {total} 局',
    firstRun: '首次出击',
    build: 'FINAL BUILD · 最终构筑',
    noBuild: '白板开局 · 没有携带任何强化',
    tagline: '越打越离谱 · ROGUELITE BREAKOUT',
  },
  net: {
    boardAllTime: '总榜',
    boardWeekly: '本周',
    boardDaily: '今日',
    boardSeason: '赛季榜',
    boardEndless: '无尽榜',
    boardSwarm: '连波榜',
    boardFrenzy: '狂潮榜',
    boardCampaign: '战役榜',
    boardAbyss: '深渊榜',
    boardDiffStandard: '标准榜',
    boardDiffAdvanced: '进阶榜',
    boardDiffHard: '困难榜',
    boardDiffNightmare: '噩梦榜',
    boardGlobal: '全球榜',
    renamePending: '已保存「{name}」，会在第一次提交成绩后出现在云榜上。',
    renameApplied: '昵称已更新为「{name}」。',
    renameRejected: '昵称被拒绝：{error}',
    renameRateLimited: '操作太频繁，请稍后再试。',
    renameOffline: '连不上云榜，昵称只保存在本机。',
    renameFailed: '昵称未能保存：{error}',
    scoreZero: '本局没有得分，未上传。',
    uploadedRank: '已上传云榜 · 全球第 {rank} / {total}',
    uploaded: '已上传云榜',
    scoreRejected: '成绩未通过校验，已保存在本地。',
    scoreRateLimited: '提交过于频繁，本局成绩未能上传。',
    scoreOffline: '连不上云榜，成绩已保存在本地。',
    scoreFailed: '成绩未上传，已保存在本地。',
    toyNotLoggedIn: __XHS__ || __WECHAT__ ? '' : '还未登录B站，成绩已保存在本地。',
    toyFailed: __XHS__ || __WECHAT__ ? '' : '成绩未上传到B站，已保存在本地。',
    toyUnavailable: __XHS__ || __WECHAT__ ? '' : 'B站组件不可用，成绩已保存在本地。',
    nickEmpty: '昵称不能为空',
    nickLength: '昵称需为 {min}–{max} 个字符',
    nickCharset: '昵称只能使用英文字母、数字和下划线（云榜不支持中文、空格与表情）',
    nickBlocked: '这个昵称不可用，请换一个',
    nickReserved: '这个昵称被系统保留，请换一个',
    toyApiFailed: __XHS__ || __WECHAT__ ? '' : 'B站接口调用失败',
  },
  shop: {
    title: '星尘商店',
    sub: '星尘只通过对局获得。兑换协议、补给与涂装，让下一局的起点不一样。',
    menuEntry: '星尘商店',
    menuBadge: '可兑换',
    giftBadge: '首局礼 +250',
    stardustLine: '✦ {n}',
    wishLine: '心愿 {name} · 还差 {n}',
    tabProtocols: '协议',
    tabSupplies: '补给',

    tabCompanions: '伙伴',
    tabSkins: '涂装',
    tabProgress: '进度',
    buy: '兑换',
    owned: '已拥有',
    carried: '已携带',
    carry: '携带',
    equip: '装备',
    equipped: '已装备',
    unequip: '卸下',
    preview: '预览',
    previewTitle: '效果预览',
    previewClose: '关闭',
    wish: '设为心愿',
    wished: '取消心愿',
    slots: '携带 {used}/{limit}',
    slotCost: '占 {n} 个携带槽位',
    gateRuns: '累计出击 {n} 局解锁',
    gateClear: '通关闯关模式解锁',
    loadoutTitle: '携带补给',

    companion: {
      seats: '伙伴席位 {used}/{limit}',
      gateCompanions: '结识 3 位开启第 2 席',
      unlockNote: '通关第 {n} 关即可携带，也可在此兑换。',
      cleared: '已通关结识',
      auto: '自动',
      manual: '手动',
      autoTip: '蓄满后自动出手；会等一等完美接球或弹反的时机。',
      manualTip: '蓄满后等你出手：按 E 或点击局内徽记，用挡板位置瞄准。',
      moveLeft: '前移一位',
      moveRight: '后移一位',
      rule: '每位伙伴各自蓄能，约 90 秒蓄满一档，互不占用；蓄满即可出手。',
      self: '对本人效果减半',
    },
    headstartEyebrow: 'HEAD START · 开局补给',
    wildcardEyebrow: 'WILDCARD · 自选协议',
    secondWindSub: '续战核心 · 护盾补回 2 格',
    earnedLine: '星尘 +{n}',
    earnedRun: '对局 +{n}',
    earnedGift: '首局礼 +{n}',
    earnedFirstUse: '首次选用 +{n}',
    earnedMilestone: '里程碑 +{n}',
    earnedDaily: '今日任务 +{n}',
    earnedAchievements: '成就 +{n}',
    relicFound: '拾遗「{name}」已收入图鉴',
    earnedHalved: '今日对局星尘已达上限，超出部分减半',
    progressLine: '已达成 {n} / {total}',
    progressNote: '里程碑自动发放；首次选用一种强化时追加奖励。星尘只来自对局，仅在本机保存。',
    supply: {
      cache: { name: '碎晶箱', desc: '开局碎晶 +40。' },
      precharge: { name: '预充能', desc: '每关开局时，超载能量为一半。' },
      spare: { name: '应急护盾', desc: '护盾上限 +1。' },
      reroll: { name: '保底刷新', desc: '每次三选一的首次刷新免费。' },
      headstart: { name: '先手模块', desc: '开局先多选一次强化。' },
      secondwind: { name: '续战核心', desc: '本局首次护盾击穿时，补回 2 格护盾（每局一次）。' },
      trial: '试用',
      trialOn: '试用中',
    },
    skinGroup: { themes: '主题套装', ball: '球体涂装', paddle: '弹板涂装', bg: '背景主题' },
    skin: {
      classic: { name: '原色', desc: '最初的白色球体，不加任何修饰。' },
      startrail: { name: '星轨', desc: '冷白青的拖尾，像一颗星划过夜空。' },
      molten: { name: '熔金', desc: '金橙色的辉光包裹球体。' },
      aurora: { name: '极光', desc: '青紫渐变的辉光与拖尾。' },
      deepspace: { name: '深空', desc: '深蓝的辉光底色，衬出亮银核心。' },
      classicPaddle: { name: '原色弹板', desc: '出厂的冷白弹板，不加任何修饰。' },
      emberfall: { name: '余烬', desc: '弹板涂装：碳橙的板身带着未散的余温。' },
      frostline: { name: '霜线', desc: '弹板涂装：冰蓝钢体，冷冽如霜。' },
      duskveil: { name: '暮帷', desc: '弹板涂装：暮色的紫落在一块板上。' },
      neon: { name: '霓虹回廊', desc: '背景主题：每章的底色与强调色做霓虹偏移。' },
      sakura_paddle: {
        name: '夜樱折扇',
        desc: '弹板主题：粉色能量扇面，两端展开樱花扇骨，移动时洒落花瓣。',
      },
      sakura_ball: { name: '樱花核心', desc: '球体主题：粉白能量核心带着淡粉光环，拖尾化作飘落的花瓣。' },
      sakura_bg: { name: '夜樱庭院', desc: '背景主题：月下的庭园，远山、石灯笼与小桥，樱花缓缓飘落。' },
      ocean_paddle: {
        name: '潮汐水流',
        desc: '弹板主题：凝聚的水元素能量，两端水流向上卷曲，移动时冒出气泡。',
      },
      ocean_ball: { name: '深海水晶', desc: '球体主题：蓝色发光水晶裹在透明水球里，拖着气泡前行。' },
      ocean_bg: { name: '深海遗迹', desc: '背景主题：海面透下的光束里，沉睡的海底古城、珊瑚与海草。' },
      forest_paddle: {
        name: '翠叶枝条',
        desc: '弹板主题：一根弯曲的天然枝条，两侧生着叶片，中央嵌着生命宝石。',
      },
      forest_ball: { name: '生命宝石', desc: '球体主题：绿色生命宝石，内部流淌着能量，身后跟着萤火。' },
      forest_bg: { name: '幽绿森林', desc: '背景主题：古树、藤蔓与瀑布的幽绿森林，阳光穿过树叶，萤火漂浮。' },
      wasteland_paddle: {
        name: '锈蚀钢梁',
        desc: '弹板主题：一段铆接的锈蚀钢梁，两端六角螺帽，中央齿轮随移动滚动，扬起沙尘。',
      },
      wasteland_ball: { name: '齿轮核心', desc: '球体主题：带齿的钢环裹着炽白核心，拖尾迸出火星。' },
      wasteland_bg: {
        name: '黄昏荒原',
        desc: '背景主题：落日下的台地与裂纹大地，电线杆一路远去，风车仍在慢转。',
      },
      cloudsea_paddle: {
        name: '棱光薄翼',
        desc: '弹板主题：几片透光的棱彩薄翼自弹板两侧舒展，接球时轻轻扇动，散出虹彩小泡。',
      },
      cloudsea_ball: {
        name: '金环光珠',
        desc: '球体主题：金白色的光珠外绕一圈细蓝环，三颗棱彩小珠随它流转，身后飘着虹彩小泡。',
      },
      cloudsea_bg: {
        name: '云海遗迹',
        desc: '背景主题：云海之上的晴空，白石柱廊立在云间，一棵巨树伸向天光，金色的叶子缓缓飘落。',
      },
      plume_paddle: {
        name: '白羽双翼',
        desc: '弹板主题：一对自中央舒展的白羽翼，羽尖带着淡粉，接球时张翼扬起几片羽毛。',
      },
      plume_ball: {
        name: '翠纹圆瓜',
        desc: '球体主题：圆滚滚的西瓜裹着深绿瓜纹，泛着柔和的光，身后跟着小小的羽毛。',
      },
      plume_bg: {
        name: '夏日晴空',
        desc: '背景主题：小镇上空的夏日晴空，白云缓缓飘过，丘上大树与瓜田立在两侧，白色羽毛不断落下。',
      },

      valor_paddle: {
        name: '绯框白板',
        desc: '弹板主题：四角斜切的米白板描着红边，板心一颗青色菱心，接球时亮起放大。',
      },
      valor_ball: { name: '菱环核心', desc: '球体主题：红色菱环绕着白热核心缓缓转动，身后散落红色光点。' },
      valor_bg: {
        name: '深蓝赛场',
        desc: '背景主题：深蓝场地与红色斜板，看台灯点明灭，地面网格延伸到远处的一条红线，光条斜斜掠过两侧。',
      },
      gilded_paddle: {
        name: '鎏金黑曜',
        desc: '弹板主题：黑曜石色的板身描着金边，对角两角斜切，板心一颗绛红菱形宝石，接球时绽出金光。',
      },
      gilded_ball: {
        name: '鎏金菱核',
        desc: '球体主题：金色菱形宝石绕着白热核心缓缓转动，外面一道绛红细环反向旋转。',
      },
      gilded_bg: {
        name: '鎏金庆典',
        desc: '背景主题：黑金夜色里金色光线自高处缓缓转动，左侧两枝月桂枝叶向上舒展，右侧一枚金色圆章，绛红地毯上的金色网格延伸到远处。',
      },
      neon_paddle: {
        name: '错位双框',
        desc: '弹板主题：黑色板身，左缘青色、右缘品红，两边各错开一点像没对齐的画面，板心一道黄色折线。',
      },
      neon_ball: {
        name: '像素核心',
        desc: '球体主题：品红与青色的方块簇绕着白热核心错帧转动，身后散落品红光点。',
      },
      neon_bg: {
        name: '霓虹夜城',
        desc: '背景主题：霓虹夜城的楼群与灯窗，条纹太阳落向地平线，青色网格铺到远处一条品红线，光条错位闪动。',
      },
      twinfall_paddle: {
        name: '流金巨枝',
        desc: '弹板主题：墨绿枝干描着翠绿边线，一道金色脉络在枝内流动，流光过处叶芽亮起，接球时整条脉络亮起。',
      },
      twinfall_ball: {
        name: '蔚蓝行星',
        desc: '球体主题：深蓝海面上浮着云，陆块与蓝色大气边清晰可见，缓缓转动。',
      },
      twinfall_bg: {
        name: '双星暮色',
        desc: '背景主题：两颗行星自地平线两侧靠拢，相触绽出星芒，接缝亮成金红光河，此后拼合的星球蒙上紫色裂纹，巨树与白塔静立两侧。',
      },
      snowlight_paddle: {
        name: '薄荷糖杖',
        desc: '弹板主题：红白斜纹的薄荷糖杖，顶上覆着一道雪；接球时糖纹轻轻一滑、两端亮起星芒。',
      },
      snowlight_ball: {
        name: '薄荷糖球',
        desc: '球体主题：白色薄荷糖盘，红色纹路自中心旋出，随飞行缓缓转动。',
      },
      snowlight_bg: {
        name: '极光雪夜',
        desc: '背景主题：极光与星子在夜空缓缓流动，雪岭下是一片亮着零星灯火的林线，左侧灯树上的彩灯逐颗流动，右侧花环轻轻摆动。',
      },
    },
    theme: {
      buySet: '兑换套装',
      complete: '补齐套装',
      wear: '一键装备',
      worn: '套装已装备',
      part: { paddle: '弹板', ball: '球体', bg: '背景' },
      sakura: { name: '樱花物语', desc: '粉紫色的夜樱庭院：夜樱折扇、樱花核心与一轮明月。' },
      ocean: { name: '深海秘境', desc: '蓝青色的梦幻海底：潮汐水流、深海水晶与光束下的遗迹。' },
      forest: { name: '翠影森林', desc: '绿色的治愈森林：翠叶枝条、生命宝石与洒满光束的林间空地。' },
      wasteland: { name: '锈色荒原', desc: '橙红色的黄昏荒原：锈蚀钢梁、齿轮核心与落日下的台地。' },
      cloudsea: { name: '云上古城', desc: '蓝金色的云上晴空：棱光薄翼、金环光珠与云海之上的白石遗迹。' },
      plume: { name: '天降晴空', desc: '蓝白色的夏日晴空：白羽双翼、翠纹圆瓜与丘上大树，白色羽毛缓缓飘落。' },

      valor: {
        name: '绯红赛场',
        desc: '深蓝看台配斜切红板与米白细线：绯框白板、菱环核心，看台灯点缓缓明灭。',
      },
      gilded: {
        name: '鎏金之夜',
        desc: '黑金与绛红的庆典之夜：鎏金黑曜、鎏金菱核，金色尘埃在光里缓缓飘浮。',
      },
      neon: {
        name: '错帧霓虹',
        desc: '霓虹夜景掉了几帧：品红与青色错位的双色描边，像素核心，城市灯窗与条纹太阳。',
      },
      twinfall: {
        name: '双界黄昏',
        desc: '暮色里的双星：巨树与白塔静立两侧，两颗行星相触的一刻星芒绽开，拼合的大地裂出金红的光。',
      },
      snowlight: {
        name: '雪夜灯树',
        desc: '极光下的雪夜：一株挂满彩灯的云杉亮着暖光，松枝花环垂着铃铛，远处雪岭的林线上有零星灯火，雪片缓缓飘落。',
      },
    },
    ms: {
      perfect: '初次完美接球｜用挡板正中接回一颗球',
      capsule: '初次接住增益胶囊｜胶囊要用挡板去接',
      overdrive: '初次释放超载｜能量满时按空格或点击',
      reaction: '初次触发元素反应｜集齐两种元素自动解锁',
      boss: '初次击败 BOSS｜每章末尾的首领',
      flawless: '完美通关｜一整关没有受损',
      swift: '迅速清关｜20 秒内清空一关',
      styles: '换一种打法｜用四种初始协议各通关一次',
      win1: '初次通关｜赢下任意一局',
      win5: '渐入佳境｜累计通关 5 局',
      win15: '身经百战｜累计通关 15 局',
      'diff-standard': '标准通关｜以标准难度通关闯关模式',
      'diff-advanced': '进阶通关｜以进阶难度通关闯关模式',
      'diff-hard': '困难通关｜以困难难度通关闯关模式',
      'diff-nightmare': '噩梦通关｜以噩梦难度通关闯关模式',
      'diff-abyss': '深渊通关｜以深渊难度通关闯关模式',
      end10: '无尽 · 第 10 关｜无尽模式抵达第 10 关',
      end15: '无尽 · 第 15 关｜无尽模式抵达第 15 关',
      end20: '无尽 · 第 20 关｜无尽模式抵达第 20 关',
      end30: '无尽 · 第 30 关｜无尽模式抵达第 30 关',
      end50: '无尽 · 第 50 关｜无尽模式抵达第 50 关',
      sw10: '连波 · 第 10 波｜连波模式抵达第 10 波',
      sw20: '连波 · 第 20 波｜连波模式抵达第 20 波',
      sw30: '连波 · 第 30 波｜连波模式抵达第 30 波',
      combo100: '连击 100｜单局连击达到 100',
      combo300: '连击 300｜单局连击达到 300',
      combo1000: '连击 1000｜单局连击达到 1000',
      runs10: '出击 10 局｜累计完成 10 局',
      runs30: '出击 30 局｜累计完成 30 局',
      runs100: '出击 100 局｜累计完成 100 局',
      runs300: '出击 300 局｜累计完成 300 局',
      bricks1k: '击碎 1000｜累计击碎 1000 块砖',
      bricks10k: '击碎 10000｜累计击碎 10000 块砖',
      bricks100k: '击碎 100000｜累计击碎 100000 块砖',
    },
    daily: {
      kills: '击碎 {n} 块砖',
      perfects: '完美接球 {n}',
      overdrives: '释放超载 {n}',
      reactions: '触发元素反应 {n}',
      bosses: '击败 BOSS {n}',
      flawless: '完美通关 {n}',
      swift: '迅速清关 {n}',
      runs: '出击 {n} 局',
      win: '通关任意难度 {n} 次',
      combo: '单局连击达到 {n}',
      casts: '出手伙伴 {n} 次',
    },
    achTitle: '成就',
    achMaxed: '已全部达成',
    achNext: '当前 {v} · 下一档 {at}',
    ach: {
      parryRun: '弹返如风｜单局弹反光点的次数',
      blockRun: '纹丝不动｜单局完美格挡的次数',
      overdriveRun: '超载脉搏｜单局释放超载的次数',
      perfectRun: '接光如练｜单局完美接球的次数',
      flawlessRun: '一尘不染｜单局无伤通过的空间数',
      bossRun: '连战连捷｜单局击败的 BOSS 数量',
      bricks: '碎界人｜累计击碎的砖块',
      reactions: '元素学者｜累计触发的元素反应',
      perfects: '接光的修行｜累计完美接球的次数',
      bosses: '击败名录｜累计击败的 BOSS',
      runs: '摆渡旧客｜累计完成的对局',
      depth: '无尽远征｜无尽模式到达的最深记录',
      swarmRun: '连波不退｜单局连波抵达的波数',
      codex: '格物｜图鉴里发现过的强化种类',
      collection: '藏品架｜拥有的主题、补给与协议总数',
      companions: '同行者｜拥有伙伴的数量',
      alltier: '五境通关｜五种难度各通关一次战役',
    },
    dailyTitle: '今日任务',
    dailyNote: '每天三个任务，达成即发放，次日刷新。',
  },
};

/** The UI-dictionary shape every locale must implement (game content rides separately). */
export type UiDict = typeof zh;
