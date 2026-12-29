/**
 * The training ground's own copy, in the four interface languages.
 *
 * Deliberately not in the shared `i18n` dictionaries: the whole feature — panel, logic, and
 * these strings — must tree-shake out of the WeChat package without a trace, and a shared-dict
 * entry would ride along in every build. The tables are keyed by the zh table, so the other
 * three cannot drift out of step at compile time, and `tests/training.test.ts` walks all four
 * against the release-copy red lines (`check:package` also scans the Toy bundle that carries
 * them now).
 */

import { getLang, type Lang } from '../core/i18n';

const zh = {
  title: '训练场',
  sub: '挑一个 Boss、配一套开局构筑，反复磨。这里的对局不计入战绩，也不上传榜单。',
  note: '训练对局不计入战绩与榜单',
  level: '关卡',
  boss: '出战 Boss',
  bossHint: '可任选 Boss 站上任意 Boss 关；角色 Boss 的耐打随自身曲线，弹幕按所在关卡逐级解锁。',
  difficulty: '难度',
  starter: '初始协议',
  build: '开局强化',
  buildHint: '点选随开局携带的强化：再点升级，满级后再点移除。「随机配齐 {n}」按战役节奏一次配满这一关的份数，再按一次重新分配。',
  buildCount: '已配 {n} 份',
  buildRandom: '随机配齐 {n}',
  buildAmplify: '连击增幅套装',
  buildClear: '清空',
  party: '伙伴',
  partyHint: '点选随开局携带的伙伴（最多 3 位，点击顺序即出手顺序）；携带后可切换自动或手动出手。',
  partyAuto: '自动',
  partyManual: '手动',
  start: '开始训练',
  summaryTitle: '上次训练',
  cleared: '通过',
  failed: '未通过',
  statTime: '用时',
  statBoss: 'Boss 剩余',
  statShield: '护盾剩余',
  levelN: '第 {n} 关',
  nativeTag: '常驻',
} as const;

export type TrainingKey = keyof typeof zh;

const en: Record<TrainingKey, string> = {
  title: 'TRAINING GROUND',
  sub: 'Pick a boss, build an opening loadout, and grind the same fight. Runs here set no records and reach no leaderboard.',
  note: 'Training runs are never recorded or submitted',
  level: 'LEVEL',
  boss: 'BOSS',
  bossHint:
    'Any boss may take any boss level. A character keeps her own durability; her attacks unlock by the level she stands on.',
  difficulty: 'DIFFICULTY',
  starter: 'PROTOCOL',
  build: 'OPENING BUILD',
  buildHint:
    'Click to bring an upgrade in: click again to raise it, once more at max to drop it. Random fill deals the {n} picks this sector owes; press it again to re-deal.',
  buildCount: '{n} picks',
  buildRandom: 'RANDOM FILL {n}',
  buildAmplify: 'Combo preset',
  buildClear: 'CLEAR',
  party: 'COMPANIONS',
  partyHint:
    'Click companions to carry them (three at most, in click order); once carried, switch each between throwing on her own and waiting for you.',
  partyAuto: 'Auto',
  partyManual: 'Manual',
  start: 'START RUN',
  summaryTitle: 'LAST RUN',
  cleared: 'CLEARED',
  failed: 'FAILED',
  statTime: 'TIME',
  statBoss: 'BOSS LEFT',
  statShield: 'SHIELD',
  levelN: 'SECTOR {n}',
  nativeTag: 'HOME',
};

const ja: Record<TrainingKey, string> = {
  title: 'トレーニング',
  sub: 'ボスを決め、開幕のビルドを組み、同じ一戦を繰り返す。ここでの対戦は戦績に記録されず、ランキングにも反映されません。',
  note: 'トレーニングの対戦は戦績・ランキングに記録されません',
  level: 'ステージ',
  boss: '出戦ボス',
  bossHint: 'どのボスでもどのボスステージに立てます。キャラボスの耐久は自身の曲線のまま、弾幕はそのステージで解放されます。',
  difficulty: '難易度',
  starter: '初期プロトコル',
  build: '開幕強化',
  buildHint:
    '持ち込む強化をクリックで選択：もう一度でレベルアップ、最大レベルからは解除。「ランダム配布 {n}」はこのステージの分を一括で配ります。もう一度押すと配り直し。',
  buildCount: '{n} 付与',
  buildRandom: 'ランダム配布 {n}',
  buildAmplify: 'コンボ強化セット',
  buildClear: 'クリア',
  party: '仲間',
  partyHint: '連れて行く仲間をクリック（最大3人、クリック順が順番）。連れて行ったら自動か手動を切り替えられます。',
  partyAuto: '自動',
  partyManual: '手動',
  start: 'トレーニング開始',
  summaryTitle: '前回の結果',
  cleared: '突破',
  failed: '未突破',
  statTime: '時間',
  statBoss: 'ボス残存',
  statShield: 'シールド残存',
  levelN: '第 {n} ステージ',
  nativeTag: '定位置',
};

const ko: Record<TrainingKey, string> = {
  title: '훈련장',
  sub: '보스를 정하고 시작 빌드를 꾸려 같은 전투를 반복합니다. 훈련은 전적에 기록되지 않고 순위에도 오르지 않습니다.',
  note: '훈련 전투는 전적과 순위에 기록되지 않습니다',
  level: '스테이지',
  boss: '출전 보스',
  bossHint: '어떤 보스든 어느 보스 스테이지에나 설 수 있습니다. 캐릭터 보스의 내구도는 자신의 곡선을 따르고, 탄막은 위치한 스테이지에 따라 해금됩니다.',
  difficulty: '난이도',
  starter: '초기 프로토콜',
  build: '시작 강화',
  buildHint:
    '가져갈 강화를 클릭해 선택: 다시 누르면 레벨 업, 만렙에서 한 번 더 누르면 해제. 「랜덤 채우기 {n}」은 이 스테이지 몫을 한 번에 채웁니다. 다시 누르면 다시 뿌립니다.',
  buildCount: '{n}개 부여',
  buildRandom: '랜덤 채우기 {n}',
  buildAmplify: '콤보 강화 세트',
  buildClear: '비우기',
  party: '동료',
  partyHint: '데려갈 동료를 클릭하세요 (최대 3명, 클릭 순서가 순번). 데려간 뒤 자동과 수동을 전환할 수 있습니다.',
  partyAuto: '자동',
  partyManual: '수동',
  start: '훈련 시작',
  summaryTitle: '지난 훈련',
  cleared: '통과',
  failed: '미통과',
  statTime: '시간',
  statBoss: '보스 잔여',
  statShield: '방어막 잔여',
  levelN: '제 {n} 스테이지',
  nativeTag: '본진',
};

const DICTS: Record<Lang, Record<TrainingKey, string>> = { zh, en, ja, ko };

/** The training copy in the current language, with `{n}`-style holes filled. */
export function tr(key: TrainingKey, params: Record<string, string | number> = {}): string {
  let text = DICTS[getLang()][key] ?? zh[key];
  for (const [name, value] of Object.entries(params)) {
    text = text.replace(`{${name}}`, String(value));
  }
  return text;
}

/** Every training copy table, for tests that walk the red lines. Test-only. */
export function trainingDicts(): Record<Lang, Record<TrainingKey, string>> {
  return DICTS;
}
