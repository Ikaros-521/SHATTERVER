import {
  BEAM_PADDING,
  BREAKPOINT_MULT,
  BREAKPOINT_OD_GAIN,
  LAST_STAND_BONUS,
  LAST_STAND_CAP,
  MARK_BONUS,
  MARK_CROSS_MULT,
  MARK_INTERVAL,
  PARRY_DAMAGE,
  PARRY_REFILL,
  PARRY_REBOUND_DAMAGE,
  PARRY_REBOUND_ENERGY,
  PULSE_RATE,
  relayPercent,
} from '../game/config';
import { b, pct } from '../game/upgrades/format';
import type { ContentOverrides } from './content-types';
import type { CharacterBossCopy, UiDict } from './zh';

/**
 * 한국어 로케일. UI 문안은 `zh.ts`와 같은 키 구조를 가지며, `content` 부분은 `game/` 쪽에
 * 중국어 정본이 있는 게임 내 문자열(업그레이드 이름·플레이버·설명, 스테이지 이름, 보스, 변이,
 * 원소 반응 등)의 한국어 덮어쓰기 테입니다.
 */
/**
 * The character bosses' copy, written within the platform-review vocabulary (AGENTS.md §2.7):
 * the fights talk in garden and stargazing imagery, and no line reads as innuendo out of
 * context — a few of the originals did, and the Toy review flagged them (Nov 2026). The web and
 * the platform package share this one set of lines.
 */
const characterBossCopy: CharacterBossCopy = {
  fox: {
    name: '불꽃여우·작화',
    title: '달빛 옛길의 화염 수호자',
    code: 'EMBER',
    armor: '염장 상태',
    shieldUp: '불빛 유지',
    lines: {
      intro: '달이 떴네요. 잠깐만 기다려요 — 불빛이 길을 비춰줄 거예요.',
      phase2: '제법하네요. 그럼 더 밝게 타올라 볼게요.',
      phase3: '가면을 썼어요. 이 앞은 제가 직접 등불을 들게요.',
      phase4: '꼬리마다 불이 붙었어요. 떨어지는 자리를 잘 보세요.',
      partDown: '소매에 먼지가 묻었지만…… 괜찮아요, 불은 아직 살아 있어요.',
      defeated: '불이 다 꺼졌어요…… 남은 길은 당신의 몫이에요.',
    },
  },
  knight: {
    name: '백은의 기사·노바',
    title: '회령 석성의 맹세 수호자',
    code: 'NOA',
    armor: '은빛 의장 온전도',
    shieldUp: '맹세는 꺼지지 않았다',
    lines: {
      intro: '멈추시오. 이 문 너머는 내가 지키는 것.',
      phase2: '제법 무겁군. 그럼 제대로 응수하지.',
      phase3: '은빛 의장은 부서져도, 맹세는 부서지지 않는다.',
      phase4: '성벽은 아직 서 있다. 마지막 한 수다.',
      partDown: '아직 서 있으면, 아직 진 것이 아니다.',
      defeated: '맹세는…… 그대에게 맡긴다.',
    },
  },
  hiyou: {
    name: '벚꽃 서약·희벚꽃',
    title: '무너지는 세계에 피어나는 서약의 벚꽃',
    code: 'HIYOU',
    armor: '장갑 게이지',
    shieldUp: '방어막 유지',
    lines: {
      intro: '또 내 벚꽃 정원에 온 손님이네. 좋아요 — 꽃잎이 길을 비춰줄 거예요.',
      phase2: '제법하네요. 계속 들어오세요.',
      phase3: '방어막을 내렸어요. 잘 보세요, 이게 제 실력이에요.',
      phase4: '다음 일격이 닿으면, 하늘 가득 벚꽃이 필 거예요.',
      partDown: '장갑에 금이 갔어요…… 조금 아리네요.',
      defeated: '꽃잎이 흩어졌어요…… 이번 승리는 당신의 거예요.',
    },
  },
  vesper: {
    name: '별화로 점성술사·베스퍼',
    title: '용암 핵의 화로지기',
    code: 'VESPER',
    armor: '별장식 상태',
    shieldUp: '가마솥 온전함',
    lines: {
      intro: '별화로가 끓고 있어. 앉아 봐. 너의 별을 점쳐 주지.',
      phase2: '흥미롭네. 하지만 별의 궤도는 누구를 위해서도 꺾이지 않아.',
      phase3: '뚜껑이 열렸어 — 조심해. 별가루가 뜨거우니까.',
      partDown: '한 조각 떨어졌네. 괜찮아. 빛나는 방식이 바뀌었을 뿐이야.',
      phase4: '좋아. 밤하늘 하나의 무게가 얼마나 되는지 보여 주지.',
      defeated: '이번 점괘는… 네가 이겼어. 밤은 아직 기니, 다시 만나자.',
    },
  },
  flore: {
    name: '만발·소당',
    title: '꽃그림 정원의 정원지기',
    code: 'FLORA',
    armor: '꽃장 상태',
    shieldUp: '아직 피어 있음',
    lines: {
      intro: '정원이 열렸어요. 먼 곳에서 온 손님 — 꽃 한 송이 어때요?',
      phase2: '제법하네요. 그럼 더 활짝 피워 볼게요.',
      phase3: '꽃심에 불이 붙었어요 — 이제부터는 모든 꽃이 당신을 향해 피어요.',
      phase4: '정원 가득한 꽃이 다 피는 계절이에요.',
      partDown: '꽃잎 몇 장이 떨어졌지만…… 괜찮아요, 정원은 아직 있어요.',
      defeated: '꽃은 졌어요…… 이 정원의 마지막 꽃은 당신의 거예요.',
    },
  },
  ikaros: {
    name: '하늘의 여왕·이카로스',
    title: '낙성의 들판에 내려온 손님',
    code: 'ALPHA',
    armor: '날개 상태',
    shieldUp: '날개는 그대로',
    lines: {
      intro: '낙하 완료. α형·이카로스, 여기에 착륙. ……당신이, 상대인가.',
      phase2: '해석 완료. 출력 상승.',
      phase3: '날개를 전개했다. 여기가, 하늘이다.',
      phase4: '우라노스 시스템, 기동.',
      partDown: '날개가 금이 갔다……기록했다. 비행에는 문제없다.',
      defeated: '끝났다……수박이 떨어졌다. 괜찮다——아직 동그랗다.',
      skillUranus: '쏟아져라 — 우라노스 시스템!',
      skillApollo: '조준 고정 — 아폴론!',
    },
  },
  nymph: {
    name: '전자의 날개·님프',
    title: '구름 항로에 들어온 손님',
    code: 'BETA',
    armor: '날개 상태',
    shieldUp: '신호 연결됨',
    lines: {
      intro: '또 벌레가 왔네. ……흥. 지나가고 싶으면 나를 먼저 넘어봐.',
      phase2: '……제법이네. 그럼 진심으로 해 줄게.',
      phase3: '날개가 없어져도 뭐어요. 노래는, 남아 있으니까.',
      phase4: '들려? ——날개가 다시 자라나는 소리.',
      partDown: '아, 아무것도 아니야. 신호가 잠깐 끊긴 것뿐이야.',
      defeated: '졌어…… 흥, 도와주고 싶었던 건 아니야. 사과사탕, 반씩 나눌래?',
      skillSong: '잘 들어 — Paradise Song♪',
    },
  },
  astraea: {
    name: '황금의 날개·아스트레아',
    title: '하늘 문에서 쫓아온 손님',
    code: 'DELTA',
    armor: '금장 상태',
    shieldUp: '빛방패는 멀쩡함',
    lines: {
      intro: '찾았다! 시냅스의 명령은……아, 명령이 뭐였더라? 됐다——일단 한 판!',
      phase2: '어? 방패에 금이 갔네? 괜찮아, 아직 막을 수 있어!',
      phase3: '방, 방패가 깨졌다! ……괜찮아, 빛의 일격은 아직 남았어!',
      phase4: '이제 진심이다——다음부터는 봐주지 않아!',
      partDown: '장갑 한 조각 떨어졌어……괜찮아, 아직 싸울 수 있어.',
      defeated: '배고파……임무는 나중에! 일단 밥——문 저편은 언제든 오세요.',
      skillPlunge: '잘 봐 — 초진동 포톤소드!',
    },
  },
  chaos: {
    name: '칠흑의 날개·카오스',
    title: '심흑의 바다에서 떠오른 손님',
    code: 'EPSILON',
    armor: '강철 날개 상태',
    shieldUp: '심흑의 바다는 잠들어 있음',
    lines: {
      intro: '……찾았다. 심흑의 바다에서 떠오른, 새로운 상대。……같이 놀아 줘. 계속, 계속.',
      phase2: '진화——날개가 늘었어. 이번엔, 더 강해져.',
      phase3: '아직 부족해……조금만 더 흡수하면, 「착한 아이」가 될 수 있는데……',
      phase4: '이제 알았어. 더 흡수하지 않아도 돼——남은 건, 전부 보여줄게.',
      partDown: '날개가 하나 떨어졌어……괜찮아, 다시 자라나니까.',
      defeated: '고마워……강해지지 않아도, 함께 놀아도 되는구나. 다음엔……나를 찾아와 줘.',
      skillMedusa: '잘 봐 — 메두사!',
      skillChimera: '타올라 — 키메라!',
      skillPandora: '진화 — 판도라 시스템!',
      skillInferno: '모아 — 떨어져.',
    },
  },
  hiyori: {
    name: '시계의 바람·히요리',
    title: '시계탑에서 깨어난 꿈꾸는 사람',
    code: 'ZETA',
    armor: '깃털 장비 완전도',
    shieldUp: '추는 아직 멈추지 않았다',
    lines: {
      intro: '「바람이 거세졌네요. ……왔군요. 히요리예요. 끝까지 함께할게요——잘 부탁드려요.」',
      phase2: '시계탑이 한 칸 갔어요. ……바람이 거세지고 있네요.',
      phase3: '두 장치, 모두 가동 중이에요. ……봐주지 않으셔도 돼요.',
      phase4: '조금만 더…… 이번엔 끝까지 서 있고 싶어요.',
      partDown: '깃털이 조금 기울었어요……괜찮아요, 바람은 아직 있으니까요.',
      defeated: '시계가 멈췄어요……지는 것도 이렇게 마음이 편한가 봐요. 저……다음에도 함께해 주세요.',
      skillGale: '불어라——데메테르!',
      skillBolt: '울려라——시계의 번개!',
      skillTempest: '바람과 번개, 함께——템페스트!',
      skillCube: '이 공간은, 닫혀 있어요.',
      skillRewind: '한 번만 더……같은 꿈을.',
    },
  },
};

export const ko: UiDict & { content: ContentOverrides } = {
  common: {
    back: '뒤로',
    /** Joins a list of names inside a sentence. */
    listSep: ', ',
  },
  meta: {
    title: '碎界 SHATTERVERSE',
    description: '碎界 SHATTERVERSE — 터무니없는 빌드와 극한의 쾌감을 추구하는 로그라이트 벽돌깨기.',
    htmlLang: 'ko',
  },
  boot: {
    temporary: __XHS__ ? '저장할 수 없습니다. 이 화면을 닫으면 진행 상황이 사라집니다.' : '',
    canvasLabel: '게임 화면',
    noscript: '『碎界』 실행에는 JavaScript가 필요합니다.',
    fatalTitle: '碎界',
    fatalCannotStart: '시작할 수 없음',
    fatalErrored: '시작 중 오류 발생',
    fatalNoWebgl:
      '이 브라우저나 기기는 WebGL2를 지원하지 않습니다. 최신 Chrome, Edge 또는 Firefox를 사용하고 하드웨어 가속이 켜져 있는지 확인해 주세요.',
    fatalGeneric:
      '페이지를 새로 고친 후 다시 시도해 주세요. 문제가 계속되면 아래 정보를 개발자에게 알려주세요.',
  },
  rally: {
    bank: '금빛 고리를 받아 기술 충전',
    crossing: '빛나는 위치에서 순서대로 두 번 받기',
    orbit: '빛나는 위치를 왕복하며 세 번 받기',
    bonus: '모두 받으면 기술 충전 · 놓쳐도 보호막 유지',
    fork: '금빛은 기술 충전, 파란빛은 공 3개 되받기',
    triple: '공 3개 되받기',
    title: '보스의 고리',
    rules:
      '빛나는 표시 아래로 패들을 옮기세요. 첫 고리를 놓치면 보호막이 한 칸 줄어듭니다. 그다음부터는 놓쳐도 해당 묶음만 끝납니다. 금빛 고리를 받을 때마다 공을 되받아치고, 모두 받으면 기술이 충전됩니다. 두 색이 동시에 내려오면 금빛으로 기술을 충전하거나 파란빛으로 공 3개를 되받아칠 수 있습니다.',
    tip: '빛나는 고리를 패들로 받으세요. 두 색이 동시에 내려오면 한쪽을 고르세요.',
  },
  drive: {
    primaries: '주력 프로토콜',
    classic: '기본 프로토콜',
    combos: '강화 융합',
    try: '주력 프로토콜과 전용 조합 강화 두 가지를 함께 체험하세요.',
    jet: '분출마다 일반 빛점 하나를 지울 수 있습니다. 빛나는 고리는 패들로 받으세요.',
    starcore: {
      bigball: '주 공이 맞아도 충전. 별이 커지고 일반 빛점 하나를 막음',
      split: '작은 별 두 개 추가 발사',
    },
    crescent: { calibration: '퍼펙트 캐치로도 두 줄기 발동', shock: '빛줄기마다 연쇄 번개 1회 발동 가능' },
    flarejet: { wide: '불길의 범위 확대', fire: '불길에 연소 추가' },
    tidejet: { frost: '물줄기에 닿은 블록 빙결', shock: '물줄기가 주기적으로 연쇄 번개 발동' },
    coalesce: { multiball: '주 공 최대 3개 합체', explosive: '분리할 때 폭발' },
  },
  arcade: {
    title: '융합 실험실',
    intro: '일반 플레이에서 두 강화를 모으면 융합됩니다. 여기서 여섯 조합을 바로 체험하세요.',
    local: '별 능력은 융합 실험실 전용입니다. 시간은 기기에만 저장되며 전적과 순위에 반영되지 않습니다.',
    ready: '기술 준비',
    aim: '중앙 관통 · 양쪽 확산 · 급이동 회전',
    move: '이동 후 중앙에서 한 번 더 받기',
    charge:
      '기본 공을 중앙에서 받고 패들을 이동한 다음 한 번 더 중앙에서 받으세요. 다음 기본 공에 기술이 발동합니다.',
    how: '첫 기본 공부터 기술을 씁니다. 완벽한 받기 2회 사이에 패들을 이동하면 재충전됩니다. 동시에 받은 공은 한 번만 셉니다.',
    pierce: '관통구',
    fan: '확산구',
    spin: '회전구',
    pierceTip: '중앙 · 관통',
    fanTip: '양쪽 · 5개 추가',
    spinTip: '급이동 또는 방향키 유지 · 벽에서 폭발',
    fused: '융합 · {name}',
    slots: '별 능력 {n}/{max}',
    unlocks: '별 1개 장착 · 3개 두 칸 · 6개 도전',
    earn: '별을 얻으면 융합 실험실에서 {name} 해제',
    use: '{name} 장착 후 융합 실험실로',
    recursion: '만화경',
    recursionDesc: '기술의 첫 명중 시 원형으로 분열합니다.',
    supernova: '별 폭발',
    supernovaDesc: '기술의 첫 명중 시 세 번 폭발합니다.',
    rebound: '연속 반사',
    reboundDesc: '기술 사용 후 2.5초 동안 막은 빛을 되돌립니다.',
    eventhorizon: '중력구',
    eventhorizonDesc: '기술로 조각을 모아 명중 시 블랙홀과 폭발을 일으킵니다.',
    perpetuum: '에너지 순환',
    perpetuumDesc: '기본 공을 받으면 오버드라이브가 0.5초씩 최대 3초 연장됩니다.',
    pinpoint: '집중',
    pinpointDesc: '기술로 목표를 표시해 상승하는 다른 공을 유도합니다.',
    network: '번개 그물',
    networkDesc: '공 사이에 번개가 이어져 경로의 블록에 피해를 줍니다.',
    twins: '쌍둥이별',
    twinsDesc: '두 빛 구체가 기본 공 주위를 돌며 주변 블록에 피해를 줍니다.',
    crystal: '빙정 굴절',
    crystalDesc: '레이저가 얼어붙은 블록에 닿으면 최대 네 방향으로 굴절됩니다.',
    delay: '지연 폭발',
    delayDesc: '시간 정지 중 일반 폭발을 최대 18번 저장하고 재개할 때 함께 터뜨립니다.',
    fireworks: '불꽃 축제',
    fireworksDesc: '분열한 공이 사라지면 주변에 폭발이 일어납니다.',
    collapse: '별 붕괴',
    collapseDesc: '블랙홀이 사라질 때 넓은 범위에 추가 폭발이 일어납니다.',
    master: '세 기술 도전',
    masterDesc: '한 스테이지에서 관통, 확산, 회전을 모두 사용하고 클리어하세요.',
    six: '별 6개로 해제',
    target: '{name} 클리어',
    results: '기술 {n}회 · {k}/3종',
    play: '도전 시작',
    retry: '다시 도전',
    won: '도전 성공',
    lost: '도전 미완료',
  },
  research: {
    today: '오늘의 도전',
    tomorrow: '내일',
    ring: '순환 도전 누적 {n}/{total}일 달성 시 별 고리',
    lit: '별 고리 획득 · 누적 {n}일',
    gained: '이번 연구 +{n}',
    keep: '{name} 보유 상태로 판을 마치면 상시 이용할 수 있습니다.',
    title: '빌드 연구',
    track: '빌드 추적',
    untrack: '추적 해제',
    tracking: '추적 중',
    library: '빌드 기록',
    peaks: '각 카드의 종료 시 최고 레벨을 기록합니다. 선행 조건은 한 판에서 모두 충족하세요.',
    hint: '추적하면 선택 시 필요한 강화가 표시됩니다.',
    next: '다음 · {name} Lv{n}',
    ready: '빌드 완성',
    unlocked: '도전 가능',
    unlock: '{name} 보유 상태로 판을 마치면 도전할 수 있습니다.',
    trial: '빌드 도전',
    start: '도전 시작',
    again: '다시 도전',
    choose: '프로토콜 선택',
    rule: '지정된 빌드로 {name} 클리어. 추가 목표를 달성하면 별을 획득합니다.',
    local: '도전 진행도는 기기에만 저장되며 전적과 순위에 반영되지 않습니다.',
    best: '최단 {time}초',
    newBest: '신기록',
    won: '도전 성공',
    failed: '도전 미완료',
    star: '별 획득',
    clearCount: '완료 {n}/{total}',
    swarm: '최고 {n} 웨이브',
    recursion: '동시 공 수 (분열 포함)',
    supernova: '제한 시간(초)',
    rebound: '받아치기 횟수',
    eventhorizon: '최고 콤보',
    perpetuum: '오버드라이브 횟수',
    pinpoint: '완벽한 받기',
  },
  menu: {
    tagline: '오래할수록 터무니없어지는 로그라이트 벽돌깨기',
    daily: '데일리 도전',
    dailyBest: '오늘의 최고 {score}',

    play: '게임 시작',
    campaign: '캠페인',
    endless: '엔드리스',
    swarm: '연파',
    tutorial: '게임 방법',
    codex: '도감',
    collection: '갤러리',
    history: '전적 랭킹',
    cloud: __XHS__ ? '샤오홍슈 랭킹' : '클라우드 랭킹',
    club: '게임 클럽',
    settings: '설정',
    help: __XHS__ ? '밀어서 이동 · 안내를 눌러 오버드라이브 · 오른쪽 위를 눌러 일시 정지' : '마우스로 패들 조작 · <kbd>Space</kbd>/클릭 오버드라이브 · <kbd>P</kbd> 일시정지',
    recordsEmpty: '아직 기록이 없습니다. 첫 판을 여기서 시작하세요.',
    recordCampaignDepth: '캠페인 최고 {n}',
    recordBossNote: ' (보스 격파 ×{n})',
    recordEndlessDepth: '엔드리스 최고 제{n}단',
    recordBestScore: '최고 점수 {n}',
    recordFrenzy: '질주 최고 {n} 웨이브',
    recordWins: '{n}회 클리어',
    recordRuns: '{n}판 플레이',
    season: '시즌 {tag} · 잔여 {d}일',
    seasonSettled: '지난 시즌 #{rank}위 · ✦{n}',
    seasonSettledPlain: '지난 시즌 참여 · ✦{n}',
  },
  hud: {
    shield: '실드',
    build: '빌드',
    buildEmpty: '한 스테이지를 클리어하면 3택.',
    keySpace: 'Space',
    odReady: '오버드라이브 준비됨 · 클릭',

    keyCompanion: 'E',
    companionReady: '동료 준비됨 · E 또는 배지 탭',
    companionSelf: '본인 상대로 절반',
    phase: 'PHASE {n}',
    enraged: '격노 ENRAGED',
    statDamage: '총 피해',
    statBalls: '공',
    statComboBonus: '콤보 보너스',
    statCrit: '치명타율',
    statAttack: '공격력',
    statCritMult: '치명타 피해',
    statLuck: '행운',
    statCrystal: '크리스털 보너스',
    statsToggle: '스탯',
    buffs: '파워업',
    pauseAria: '일시정지',
    wave: '웨이브 {n}/{total}',
    waveShort: '제 {n} 웨이브',
    xp: '경험치 {pct}%',
  },
  // 실드 손실 기록과 설명: 출처 표시, 대처 힌트, 색 범례(`ui/causeText.ts`가 조립, HUD와 결과
  // 화면이 표시).
  log: {
    title: '실드 기록',
    taken: '피격 {n}',
    // `debug`는 표시 문안에 들어가지 않는다: 테스트 훅의 자리표.
    kinds: { bullet: '탄막', beam: '빛 레인', strike: '빛 영역 타격', breach: '침범', debug: '디버그' },
    bossTurret: '포탑',
    breachLabel: '블록이 선을 넘었다',
    from: '{boss} · {move}',
    // 기술 이름: 패턴 등록부 키에 해당하는 한국어 이름. 도감·규칙 페이지의 용어를 따른다.
    moves: {
      bank: '굴절 고리',
      crossing: '교차하는 빛',
      orbit: '별의 궤도',
      fork: '두 갈래 빛',
      aimed: '조준 탄막',
      volley: '연발',
      orb: '무거운 구체',
      rain: '산탄',
      ring: '환형',
      sweep: '커튼',
      lanterns: '매달린 등 낙하',
      fan: '부채꼴',
      arc: '호선',
      spiral: '나선',
      bloom: '개화',
      laser: '빛 레인',
      stream: '연사',
      song: '빛 영역 타격',
      plunge: '약참',
      arrow: '빛살',
      jam: '방해',
      steal: '강탈',
      lance: '강익 레인',
      inferno: '집속 화구',
      gale: '돌풍',
      bolt: '시계의 번개',
      tempest: '템페스트',
    },
    // 외치는 기술은 도감과 같은 기술명을 그대로 낸다.
    skills: {
      skillUranus: '우라노스 시스템',
      skillApollo: '아폴로',
      skillSong: 'Paradise Song',
      skillPlunge: '약참',
      skillMedusa: '메두사',
      skillChimera: '키메라',
      skillPandora: '판도라 시스템',

      skillInferno: '집속 화구',

      skillGale: '돌풍',

      skillBolt: '시계의 번개',

      skillTempest: '템페스트',

      skillCube: '시계의 정육면체',
      skillRewind: '되감기',
    },
    dealt: { ball: '공 직격', trigger: '발동', dot: '지속 피해', area: '영역' },
    // 피격 경로별 첫 대처 힌트. 한 판에 한 번만 나타난다.
    tips: {
      bullet: '탄막이 바닥까지 흘러내리면 실드가 깎인다. 패들로 막거나 공과 레이저로 정리하자.',
      beam: '예고 레인이 빛나면 아무 레인 하나에만 서면 그 차례는 모두 막힌다. 어디에도 없으면 처음 떨어지는 레인에 하나 깎인다.',
      strike: '빛 아래에 패들을 두면 매 박자를 받아낼 수 있다. 비켜 서 있으면 매 박자 깎인다.',
      breach: '빨간 경고선을 넘은 블록은 실드를 깎는다. 가장 낮은 줄부터 부수자.',
    },
    legendTitle: '색 설명',
    legendDealt: '준 피해',
    legendTaken: '받은 피해',
    legend: {
      ball: '공 직격',
      proc: '발동 · 폭발, 번개, 레이저, 파편',
      zone: '영역 · 블랙홀, 불 웅덩이',
      dot: '부식(초록) / 발화(주황)',
      crit: '치명타',
      execute: '종결',
      bullet: '빗나간 탄막',
      beamTaken: '빛 레인의 일격',
      strikeTaken: '빛 영역에서 맞은 일격',
      breach: '선을 넘은 블록',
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
          name: '매달린 등불',
          desc: '패들 위에 푸른 등불 6개를 띄워 한 박자 모은 뒤 가장 낮은 대상으로 차례로 쇄도해 각각 공격력 230%의 피해를 주고 스친 적 광점을 지웁니다.',
        },
      },
    },
    vesper: {
      skills: {
        fan: {
          name: '별 등불',
          desc: '패들 위에서 부채꼴로 별 등불 8개를 쏘아 각각 공격력 170%의 피해를 주며 지나간 적 광점을 지웁니다.',
        },
      },
    },
    hiyou: {
      skills: {
        burst: {
          name: '꽃잎 폭발',
          desc: '코어 빛이 패들 열을 따라 올라가 맞은 자리에서 꽃잎 8장으로 흩어지며 범위와 경로의 적 광점을 지우고 각각 공격력 130%의 피해를 줍니다.',
        },
      },
    },
    knight: {
      skills: {
        beam: {
          name: '서약의 빛',
          desc: '2.5초 동안 패들을 따라가는 좁은 빛 기둥. 0.5초마다 열에서 가장 낮은 대상에게 공격력 300%의 피해를 주고 지나간 광점을 지웁니다.',
        },
      },
    },
    flore: {
      skills: {
        bloom: {
          name: '개화',
          desc: '장에서 가장 빽빽한 곳에 광점 5개를 찍어 차례로 피어나며 각각 공격력 100%의 피해(최대 10회)를 주고 적 광점도 지웁니다.',
        },
      },
    },
    ikaros: {
      skills: {
        arrow: {
          name: '아폴론',
          desc: '패들 위에서 거대한 보라색 화살 1발을 쏘아 탄막이 가장 빽빽한 곳에서 폭발합니다. 범위 안의 적 광점을 모두 지우고, 착지점과 주변에 각각 공격력 350%의 피해를 주며 범위 안의 다른 대상에게는 공격력 175%의 피해가 번집니다.',
        },
        aegis: {
          name: '아이기스',
          desc: '패들 높이에 장 전체를 가로지르는 육각 패널의 벽을 8초 동안 펼칩니다. 떨어지는 적 광점은 벽에 닿는 즉시 지워지고, 그 외의 공격도 아이기스가 실드 대신 받아 주어 실드는 줄지 않습니다. 막을 때마다 면을 1개 소모하며 최대 6개. 기세에 타면 8개, 수동으로 기세에 타면 9개. 수동은 언제든 쓸 수 있고, 자동은 광점이 떨어져 오면 바로 펼칩니다.',
        },
      },
    },
    nymph: {
      skills: {
        song: {
          name: '파라다이스 송',
          desc: '패들 위에서 초록빛 원뿔을 쏘아 올려 범위 안의 광점을 지우고, 대상에게 박자에 맞춰 최대 8회 공격력 125%의 피해를 줍니다.',
        },
        hack: {
          name: '해킹 영역',
          desc: '장 중간에 해킹 영역을 8초 동안 펼칩니다. 영역에 들어온 적 광점은 되받아친 광점으로 바뀌어, 있던 열에서 가장 낮은 대상으로 되돌아 날아가 각각 공격력 120%의 피해를 주고, 지나가는 길의 적 광점을 지웁니다. 최대 6개. 기세에 타면 8개, 수동으로 기세에 타면 9개. 수동은 언제든 쓸 수 있고, 자동은 광점이 떨어져 오면 바로 펼칩니다.',
        },
      },
    },
    astraea: {
      skills: {
        plunge: {
          name: '초진동 포톤소드',
          desc: '아래에서 푸른빛 넓은 빛 기둥을 올려 블록과 보스를 관통하며 기둥 안의 적 광점을 지우고, 열 안의 대상에게 박자에 맞춰 최대 8회 공격력 150%의 피해를 줍니다.',
        },
      },
    },
    chaos: {
      skills: {
        inferno: {
          name: '집속 화구',
          desc: '패들 위에 검보라 화구를 1개 모아 한 박자 멈춘 뒤 장에서 가장 빽빽한 곳으로 날아가 폭발합니다. 범위 안의 적 광점을 모두 지우고, 착지점과 주변에 각각 공격력 300%의 피해를 주며 범위 안의 다른 대상에게는 120%의 피해가 번집니다.',
        },
        chimera: {
          name: '키메라',
          desc: '광점이 가장 빽빽하게 모인 곳으로 키메라 화염구를 던지고, 한 박자 쉰 뒤 타오르는 잔불로 피어납니다. 2.6초 동안 잔불이 범위 안의 적 광점을 지우고, 범위 안의 가장 낮은 대상을 비트마다 때립니다. 각각 공격력 120%의 피해, 최대 4회. 기세에 타면 5회, 수동으로 기세에 타면 6회.',
        },
      },
    },
    hiyori: {
      skills: {
        rewind: {
          name: '되감기',
          desc: '시계를 되감아 실드를 6초 전 상태로 되돌립니다(최대 2 회복. 기세에乗하면 더 멀리 되돌려 최대 3 회복). 그동안 실드가 줄지 않았다면 바로 쓰지 않고 기다리다가, 줄어난 뒤에 되감습니다.',
        },
        ward: {
          name: '시계의 정육면체',
          desc: '패들 높이에 장 전체를 가로지르는 6면의 벽을 8초 동안 세웁니다. 떨어지는 적 광점은 벽에 닿는 즉시 지워지고, 그 외의 공격도 면이 실드 대신 받아 주어 실드는 줄지 않습니다. 막을 때마다 면을 1개 소모하며, 면이 다 하거나 시간이 끝나면 거둡니다. 기세에 타면 8개, 수동으로 기세에 타면 9개. 수동은 언제든 쓸 수 있고, 자동은 광점이 떨어져 오면 바로 세웁니다.',
        },
        bolt: {
          name: '시계의 번개',
          desc: '장의 대상이 가장 많은 3개 열에 번개를 내립니다. 각 열은 0.45초 동안 빛나 알린 뒤 2번씩 내리쳐, 열에서 가장 높은 대상에게 각각 공격력 160%의 피해를 주고 착지점 위로 떨어지는 적 광점을 지웁니다. 기세에 타면 모두 8번, 수동으로 기세에 타면 9번.',
        },
      },
    },
    skillTip: '탭하여 쓰는 기술을 전환합니다',
    boost: '기세',
    boostNote: '수동은 퍼펙트 캐치·블록·받아치기 후 2초 안에 +50%, 자동은 캐치나 받아치기 뒤에만 +25%.',
  },
  starter: {
    modeCampaign: '캠페인',
    modeEndless: '엔드리스',
    modeSwarm: '연파',
    title: '초기 프로토콜 선택',

    partyTitle: '동료',
    sub: '프로토콜은 빌드의 출발점입니다. 이후의 모든 3택은 당신이 결정합니다.',
    campaignEyebrow: 'CAMPAIGN · 55 SECTORS · 11 BOSSES',
    endlessEyebrow: 'ENDLESS · 끝이 없는 층',
    swarmEyebrow: 'SWARM · 멈추지 않는 웨이브 · 데미지로 프로토콜을',
    crystals: '+{n} 크리스털',
    diffRowLabel: '난이도',
    optionsRowLabel: '시작 옵션',
    speedNormal: '표준 속도',
    speedDouble: '2배속',
    speedTriple: '3배속',
    speedHint: '엔드리스와 웨이브의 속도 전환: 탭할 때마다 표준·2배·3배로 순환하며 필드의 모든 것이 그 배속이 되고 점수와 보상은 그대로',
    autoOd: '자동 오버드라이브',
    autoOdOn: '켬',
    autoOdOff: '끔',
    autoOdHint:
      '오버드라이브 게이지가 가득 차는 순간 자동으로 발동합니다. 스페이스나 탭은 필요 없습니다. 끄면 발동 타이밍은 직접 정합니다',
    frenzy: '질주',
    frenzyOn: '켬',
    frenzyOff: '끔',
    frenzyHint:
      '연파의 변형: 벽이 더 빠르고 촘촘하게 내려오며 착지와 동시에 부술 수 있고, 높은 등급의 프로토콜이 더 일찍 나옵니다. 연파 랭킹과 별도로 집계됩니다',
    frenzyEyebrow: 'SWARM · 질주 · 벽이 빠르게 · 착지와 동시에',
    sort: {
      label: '정렬',
      default: '기본',
      frequent: '자주 사용',
      name: '이름순',
    },
  },
  draft: {
    title: '업그레이드 하나를 선택',
    eyebrow: 'SECTOR {code} CLEAR',
    swarmEyebrow: '연파 · 제 {n} 웨이브',
    frenzyEyebrow: '연파 질주 · 제 {n} 웨이브',
    amplifiers: '증폭 연구',
    amplifierHint: '증폭을 선택하면 이번 강화 기회를 사용합니다.',
    reroll: '리롤',
    skip: '건너뛰기',
    newUpgrade: 'NEW',
    maxed: 'MAX',
    // A wave sector's clear bonus, shown on each of the drafts it granted.
    rewardEyebrow: 'SECTOR {code} CLEAR · 보상 {n}/{total}',
    rewardTitle: '섹터 클리어 보상',
    rewardCrystals: '크리스털 +{n}',
    rewardShield: '실드 +{n}',
    rewardPicks: '선택 횟수 ×{n}',
    // The build strip under the cards: every owned upgrade, each one a discard away.
    build: '현재 빌드',
    buildHint: '아이콘을 눌러 버리기',
    buildToggle: '버리기',
    discardAsk: '「{name}」을(를) 빼버릴까요? 이번 플레이에서는 되돌릴 수 없습니다.',
    discardAskLower: '「{name}」 Lv{lv}을(를) 버릴까요? Lv{next}으(로) 내려갑니다.',
    discardAskDeps: '「{deps}」의 필수 강화라 이번 선택지에서도 사라집니다.',
    discardConfirm: '버리기',
    discardCancel: '취소',
    discardLocked: '먼저 「{deps}」을(를) 버려야 「{name}」을(를) 버릴 수 있습니다.',
    discardBack: '확인',
    // The ban corner over an offered card: pay crystals and it never deals again this run.
    pin: __TOY__ ? '' : '고정',
    ban: '제외',
    banHint: '제외하면 이번 판에서 다시 나오지 않습니다',
    banConfirm: '제외 확인',
    banCancel: '취소',
  },
  pause: {
    supplyLevel: '{n} 스테이지',
    supplyResume: '재개 시 적용',
    supplyDone: '교환 완료',
    guide: '플레이 안내',
    supplyHint: '실드는 즉시 회복됩니다. 다른 효과는 발사 시 적용되며 카드도 선택할 수 있습니다.',
    supplyShort: '{n} 부족',
    supplyLeft: '교환 후 잔여 {n}',
    supplyFull: '실드 최대',
    exchange: '교환',
    levels: '2 스테이지마다 1회',
    waves: '5 웨이브마다 1회',
    waitLevels: '{n} 스테이지 후',
    waitWaves: '{n} 웨이브 후',
    repair: '실드 +1',
    boost: '피해량 +25% · 6초',
    stop: '시간 정지 2초',
    pulse: '블록 제거 · 드롭 없음',
    weaken: '노출 부위의 남은 내구도 −12%',
    launch: '출발 후 사용 가능',
    title: '일시정지',
    resume: '계속하기',
    settings: '설정',
    abandon: '이 판 포기',
  },
  // 실수로 닫힌 대국을 이어갈지 묻는 안내.
  resume: {
    title: '이어하기',
    body: '마지막 대국은 레벨 {n}에서 끝나지 않았습니다. 이어서 하시겠습니까?',
    continue: '이어서 하기',
    discard: '버리기',
  },
  over: {
    titleWon: '심연은 부서졌다',
    titleLost: '실드 파괴',
    subWon: '열한 보스, 쉰다섯 섹터, 터무니없기 짝이 없는 빌드.',
    diffSuffix: '{name} · ',
    speedSuffix: '2배속 · ',
    speedTripleSuffix: '3배속 · ',
    frenzySuffix: '질주 · ',
    campaignMode: '캠페인',
    endlessMode: '엔드리스',
    swarmMode: '연파',
    stopAt: '{code}{name}에서 종료',
    tileScore: '최종 점수',
    tileLevel: '도달 섹터',
    tileDamage: '총 피해',
    tileCombo: '최고 콤보',
    tileBricks: '파괴한 블록',
    tileTime: '생존 시간',
    endlessLevel: '제{n}단',
    newRecord: '신기록',
    rankNote: '역대 {rank}위 · 총 {total}판',
    timelineTip: '{level} {name} · {time}초 · 피격 {n}',
    causeTitle: '패배의 원인',
    causeLast: '마지막 일격',
    causeTimeline: '마지막 10초',
    causeTaken: '이 판의 받은 피해',
    causeDealt: '준 피해 구성',
    causeTip: '다음엔: {tip}',
    causeClean: '실드 무손상',
    copyDiag: __XHS__ ? '진단 정보 보기' : '진단 정보 복사',
    diagCopied: '진단 정보를 복사했습니다 ✓',
    diagManual: __XHS__ ? '아래 텍스트를 선택하세요. 상자 밖을 누르면 닫힙니다.' : '복사에 실패했습니다——아래 문단을 직접 복사해 주세요',
    quotes: [
      '실드는 깨졌지만 구성은 그대로. 다음 공도 같이 받습니다.',
      '받아낼 빛과 비켜설 빛이 있다——색으로 구분하고 자리를 고릅니다.',
      '깨진 것은 실드지 감각이 아니다. 감각은 아직 패들 위에 있다.',
      '놓친 공은 하나하나 세어 뒀다——이제 어떤 길을 막을지 알겠지.',
      '경고선을 넘은 블록은 실드를 깎습니다——가장 낮은 줄부터 부수세요.',
      '한 판 더 하면 됩니다. 이 판의 기록은 모두 남아 있습니다.',
      '한 공을 놓친 것뿐입니다. 패배 원인을 확인하고 한 판 더.',
      '누구의 기술이었는지 잘 보자——다음엔 그것이 닿지 않는 자리에 서면 된다.',
      '깊을수록 한 공씩 받아냅니다. 이 판도 연습의 하나입니다.',
      '기록을 한 번 더 보자. 적의 기술은 반드시 먼저 예고한다.',
      '조금 천천히, 조금 단단하게. 가장 낮은 블록부터 받아냅니다.',
      '모든 판은 기록에 남습니다.',
    ],
    retry: '한 판 더',
    saveShot: '전적 카드 저장',
    shotSaved: '저장을 요청했습니다 ✓',
    shotFailed: '생성 실패',
    viewHistory: '전적 보기',
    cloudBoard: __XHS__ ? '샤오홍슈 랭킹' : '클라우드 랭킹',
    backToMenu: '메인 메뉴',
  },
  history: {
    title: '전적 랭킹',
    summary: '로컬 {runs}판 · 클리어 {wins}회 · 누계 {bricks}개 블록 파괴',
    tabCampaign: '캠페인',
    tabEndless: '엔드리스',
    tabSwarm: '연파',
    tabFrenzy: '질주',
    emptyCampaign: '아직 캠페인 기록이 없습니다. 첫 판은 메인 메뉴에서.',
    emptyEndless: '아직 엔드리스 기록이 없습니다.',
    emptySwarm: '아직 연파 기록이 없습니다.',
    emptyFrenzy: '아직 질주 기록이 없습니다.',
    whereWon: '{code} {name} 정복',
    whereLost: '{code} {name}에서 종료',
    whereEndless: '제{level}단',
    whereSwarm: '연파 제{level}웨이브',
    whereFrenzy: '연파 질주 제{level}웨이브',
    chipLatest: '최신',
    metaRow: '{where} · 콤보 {combo} · 피해 {damage} · {time} · {date}',
    stats: '콤보 {combo} · 피해 {damage} · {time} · {date}',
  },
  cloud: {
    xhsAnonymous: __XHS__ ? '닉네임 없음' : '',
    xhsUnavailable: __XHS__ ? '랭킹을 이용할 수 없습니다. 기기 기록은 확인할 수 있습니다.' : '',
    xhsReadFailed: __XHS__ ? '랭킹을 불러오지 못했습니다. 잠시 후 다시 시도하세요.' : '',
    xhsRankFailed: __XHS__ ? '순위 확인 불가' : '',
    xhsOverLimit: __XHS__ ? '내 순위 · 500+' : '',
    xhsNoScore: __XHS__ ? '이번 기간 기록 없음' : '',
    xhsNotPlaying: __XHS__ ? '아직 참여하지 않음' : '',
    xhsFailed: __XHS__ ? '점수를 전송하지 못했습니다.' : '',
    xhsPending: __XHS__ ? '점수 반영 여부를 확인 중입니다.' : '',
    xhsPartial: __XHS__ ? '일부 랭킹이 갱신되었습니다.' : '',
    title: __XHS__ ? '샤오홍슈 랭킹' : '클라우드 랭킹',
    sub: __XHS__ ? '기록 대상 플레이가 끝나면 자동으로 전송합니다. 상위 100명의 닉네임은 샤오홍슈에서 제공합니다.' : '점수는 자동 업로드됩니다. 종합 랭킹은 모든 난이도가 섞이며, 난이도별·모드별 랭킹은 서비스 콘솔에서 만든 뒤 자동으로 나타납니다.',
    nicknameLabel: '닉네임',
    nicknamePlaceholder: '3~16자 영문, 숫자, 밑줄',
    saveName: '이름 저장',
    noteRule: '클라우드 닉네임은 {min}~{max}자의 영문, 숫자, 밑줄이어야 합니다.',
    noteOk: '「{name}」은 사용할 수 있습니다.',
    toyEyebrow: __XHS__ || __WECHAT__ ? '' : 'CLOUD · BILIBILI TOY',
    toySub: __XHS__ || __WECHAT__ ? '' :
      '점수는 빌리빌리 Toy 랭킹에 자동 업로드됩니다: 종합 / 주간 / 오늘 외에 엔드리스·캠페인·심연 랭킹이 있습니다.',
    toyNote: __XHS__ || __WECHAT__ ? '' : '클라우드에는 빌리빌리 닉네임이 표시됩니다. 설정이 필요 없습니다.',
    toyNoteNamed: __XHS__ || __WECHAT__ ? '' : '클라우드 표시명: 빌리빌리 닉네임 「{name}」',
    askEyebrow: 'CLOUD · NICKNAME',
    askTitle: '리더보드 닉네임 설정',
    askSub: '점수는 온라인 리더보드에 업로드됩니다. 기록될 닉네임을 정해 주세요.',
    askSkip: '나중에',
    askSaved: '저장했습니다. 점수가 "{name}" 이름으로 기록됩니다.',
    noNickname:
      '닉네임이 아직 없습니다. 설정하지 않으면 서버가 할당한 Player_ 번호가 표시됩니다. {min}~{max}자의 영문, 숫자, 밑줄만 가능합니다.',
    pendingNickname: '「{name}」은 다음 판 점수가 업로드된 후 클라우드에 나타납니다.',
    currentNickname: '현재 닉네임: {name}',
    saving: '저장 중…',
    loading: '불러오는 중…',
    offline:
      '클라우드에 연결할 수 없습니다. 점수와 닉네임은 이 기기에 저장되어 있으며, 연결이 회복되면 여기서 다시 시도하세요.',
    emptyBoard: '이 랭킹에는 아직 점수가 없습니다. 한 판 하면 첫 기록은 당신의 것.',
    you: '나',
    streak: '최고 콤보 {n}',
    totalEntries: '총 {n}건',
    myRank: '내 순위 #{rank}',
    seasonRewards:
      '월간 순위로 지급: 종합 ✦{overallTop}/{overallHigh} · 엔드리스 ✦{endlessTop}/{endlessHigh} · 심연 ✦{abyssTop}/{abyssHigh} · 캠페인 ✦{campaignTop}/{campaignHigh} · 연파 ✦{swarmTop}/{swarmHigh}（10위／100위）· 참여 시 ✦{play}',
    myRankOf: '내 순위 #{rank} / {total}',
  },
  codex: {
    title: '도감',
    tabUpgrades: '업그레이드',
    tabReactions: '원소 반응',
    tabBuffs: '파워업',
    tabBosses: 'Boss',
    tabRules: '기본',
    progressUpgrades: '{total}종 중 {n}종을 만났습니다. 같은 계열의 업그레이드는 함께 나올 확률이 높습니다.',
    progressReactions:
      '두 원소를 동시에 가지면 자동 해금. 반응은 고정된 리듬으로 발동하며 매번 터지지는 않습니다.',
    progressBuffs:
      '블록을 깨면 가끔 캡슐이 떨어집니다. 수직으로 떨어지는 캡슐을 패들로 받으면 몇 초간 효과가 있고, 해당 스테이지에서만 유효합니다.',
    buffTimed: '{n}초',
    buffInstant: '즉시',
    progressBosses: '낙하 지점 표시 아래에 서면, 대부분의 탄을 막을 수 있습니다.',
    progressRules: '30초면 익히고, 평생을 강해집니다.',
    tabRelics: '잔향',
    progressRelics: '{n}/{total}개의 잔향을 수집.',
    relicLocked: '아직 수집하지 못했습니다. 몇 판만 더 — 정산 때 조용히 나타납니다.',
    relicLine: {
      shatter: '깨어진 날',
      keepers: '경계의 사람들',
      regions: '네 지역의 기행',
      ferry: '등불 잇는 이',
      wings: '떨어진 날개',
      notes: '빛의 쪽지',
    },
    relic: {
      sh1: '첫 금｜아무도 올려다보지 않던 하늘에, 경계의 첫 금이 생겼습니다. 큰 소리는 없었다 — 세계는 오래 된 그릇처럼 조용히 갈라졌을 뿐입니다.',
      sh2: '숨죽인 밤｜금이 번진 그날 밤, 세상의 모든 불빛이 한순간 어두워졌습니다. 뒤사람들은 그 한순간을 "숨죽임"이라 불렀습니다.',
      sh3: '떠 있는 블록｜부서진 조각들은 끝내 땅에 닿지 않았습니다. 제자리를 떠난 그곳에 그대로 떠 있어, 오늘의 스테이지에 조용히 놓인 블록이 되었습니다. 깨뜨리면 빛의 먼지는 제자리로 돌아갑니다.',
      'kp-vesper':
        '등불 든 사람｜별불을 든 사람. 그녀의 등불은 길을 비추지 않고, 떠 있는 조각만 비춥니다 — 조각 속에는 옛 세계의 황혼이 아직 잠들어 있다 합니다.',
      'kp-knight':
        '은빛의 맹세｜은빛 파수꾼은 회령 석성에 섭니다. 맹세는 한 줄뿐: 석성이 서 있는 한, 파수는 멈추지 않습니다.',
      'kp-fox':
        '오래된 계단의 불빛｜불여우는 이름 없는 오래된 계단을 지킵니다. 불빛은 밝히는 것이 아니라, 어떤 약속의 시간을 재는 것 — 등불이 꺼지기 전에 누군가는 반드시 교대하러 옵니다.',
      'kp-astraea':
        '가장 단단한 한 장｜분홍 머리의 수호자는 경계에서 가장 단단한 주먹을 쥐고 있지만, 가장 물렁한 마음은 곁의 사람들을 위해 남겨둡니다. 지켜야 할 것은 하나도 남김없이.',
      'kp-nymph':
        '솔직하지 못한 전류｜입으로는 모두를 쫓아내면서도, 손끝은 몇 번이고 회선을 다시 이어 붙입니다. 그녀는 마침내 깨달았습니다 — 누군가를 아끼는 데는 프로그램의 허락이 필요 없다는 것을.',
      'kp-ikaros':
        '되고 싶었던 날개｜그녀는 한때 복종만 알았습니다. 그러다 단 하나, 더 잘 알게 되었습니다 — 지키고 싶은 사람을, 가고 싶은 곳까지 데려다주는 일. 그것이 날개의 쓰임이라 합니다.',
      'rg-sakura':
        '끝나지 않는 꽃기간｜벚꽃 빛 고원에서는 꽃기간이 끝나지 않습니다. 부채를 펼치면, 흩어진 꽃잎이 금을 한 철 더 덮어준다고 합니다.',
      'rg-sea':
        '조수의 등불｜심해의 옛 성에서는 조수의 등불이 아직 켜져 있습니다. 한 번 켜질 때마다 물은 옛 세계 쪽으로 한 뼘씩 물러갑니다.',
      'rg-forest':
        '나르는 뿌리｜푸른 숲에는 바람이 없는데도 그림자는 끊임없이 흔들립니다. 지키는 사람들은 말합니다 — 뿌리가 지하에서 조각을 깊은 곳으로 나르고 있다고.',
      'rg-rust':
        '먼지 없는 톱니｜녹빛 황야가 가장 고요합니다. 풍차는 헤아릴 수 없는 세월을 돌았지만 톱니에는 먼지 한 톨 쌓이지 않습니다 — 누군가 이 황야를 가꾸고 있습니다.',
      lm1: '좁은 판｜깨어진 뒤, 누군가가 좁은 판 하나를 만들어 한 점의 빛을 쫓았다고 합니다. 바다를 건너기 위해서가 아니라 — 흩어진 빛의 먼지를 하나씩 받아 집으로 돌려보내기 위해서였습니다.',
      lm2: '오래된 자국｜등불 잇는 이는 말이 없습니다. 판 위의 자국은 겹겹이 쌓입니다 — 하나의 빛, 또 하나의 빛, 그 빛이 내려앉은 자리의 기록입니다.',
      lm3: '등불은 아직 켜져 있습니다｜빛의 먼지가 충분히 모이면 어떻게 될까요? 등불 잇는 이는 모르고, 묻지도 않습니다. 길은 멀고, 등불은 켜져 있습니다 — 그걸로 계속 걸어가기에 충분합니다.',
      w1: '운 기계｜세계가 깨어진 날, 가장 정교한 날개도 떨어졌습니다. 그녀는 아픔을 몰랐습니다 — 그러나 동료가 멈춘 방향을 본 순간, 처음으로 멈춰 섰습니다. 프로그램에는 그 한 줄이 없었습니다.',
      w2: '쓸 수 없는 프로그램｜소원은 이상한 프로그램입니다: 아무도 쓸 수 없지만, 사람을 그 어떤 엔진보다 멀리까지 나아가게 합니다. 여기 남은 사람들은 말합니다 — 단 한 번도 고장 나지 않았다고.',
      w3: '스스로 고른 하늘｜사슬이 풀린 날, 아무도 방향을 가리키지 않았습니다. 그녀는 조각들 사이를 세 바퀴 돌더니, 스스로 고른 하늘을 향해 내려앉았습니다.',
      n1: '한 점 더｜백 번 놓쳐도 괜찮습니다. 빛은 누구를 조롱하지 않습니다. 한 번만 더 돌아옵니다. 자세를 잡고, 받아내면 됩니다.',
      n2: '첫 번째｜천 연속은 타고나는 것이 아닙니다. 모든 천 연속은 어느 흔들리던 첫 번째에서 시작되었습니다.',
      n3: '등불도 밤에는 쉽니다｜멈추는 것은 부끄러운 일이 아닙니다. 등불도 밤에는 쉬고, 날이 밝으면 저절로 다시 빛납니다.',
      n4: '당신만의 자국｜남의 점수는 남의 길입니다. 판 위의 자국은 당신 자신의 것 — 하나씩, 당신이 받아낸 빛의 기록입니다.',
    },
    bossGroupCharacter: '캐릭터 보스 · 캠페인',
    bossGroupLattice: '벽돌 보스',
    bossLevel: '레벨 {n}',
    bossEndless: '엔드리스 레벨 {n}부터',
    maxLevel: '최대 Lv{n}',
    unique: '유일',
    undiscovered: '미발견',
    requiresAny: '다음 중 하나 필요 {list}',
    requires: '필요: {list}',
    maxedDesc: '최대: {desc}',
    nextLevel: '다음 단계: {desc}',
    notOwned: '미보유',
    ruleTarget: '목표',
    ruleTargetBody:
      '각 스테이지의 블록을 모두 깨세요. 벽은 계속 가라앉고, <b>빨간 경고선</b>을 넘은 블록은 부서지며 실드를 1점 잃습니다. 실드가 0이 되면 그 판은 끝입니다.',
    ruleCatch: '받치기와 조준',
    ruleCatchBody:
      '바닥에 떨어진 공은 <b>사라지지 않습니다</b>. 잠시 후 패들에서 다시 발사됩니다. 패들의 어디로 받치는지에 따라 반사각이 달라집니다: 가장자리는 크게, 중앙은 수직으로. 정중앙의 <b>퍼펙트 캐치</b>는 충전량이 가장 큽니다.',
    ruleBullets: '탄막',
    ruleBulletsBody:
      '터렛과 보스는 패들을 향해 탄막을 쏩니다. <b>패들로 요격</b>하면 되고, 바닥으로 넘어간 것만큼 실드를 잃습니다. 공과 레이저로도 탄막을 파괴할 수 있습니다.',
    ruleOverdrive: '오버드라이브',
    ruleOverdriveBody:
      '명중과 받치기가 패들을 충전합니다. 가득 차면 <kbd>Space</kbd>나 클릭으로 수 초간 피해와 속도가 폭발합니다.',
    ruleBuild: '빌드',
    ruleBuildBody:
      '스테이지를 클리어할 때마다 3택. 총 {n}종·등급 5단계. 같은 계열은 함께 나오기 쉽고, 전설과 신화는 해당 계열의 포석이 전제됩니다. 두 원소를 모으면 <b>원소 반응</b>이 자동 해금됩니다.',
    ruleBuffs: '파워업',
    ruleBuffsBody:
      '블록을 깨면 가끔 <b>캡슐</b>이 떨어집니다——공 분열, 공 거대화, 패들 연장, 시간 정지 등. 캡슐은 수직으로 떨어지며, 패들로 받으면 몇 초간 효과가 이어지고 남은 시간이 화면에 표시됩니다. 놓치면 사라지고, 자력이 있으면 끌어당겨집니다. 효과는 해당 스테이지에서만 유효하고, 「공명」 계열의 업그레이드는 캡슐이 더 자주 나오고 더 오래 지속되게 합니다.',
    bossDesc: {
      warden:
        '탄막의 첫 수업: 가로막이 한 줄씩 틈을 남기고 떨어지고, 터렛은 끊임없이 압박하며, 마지막 주행엔 사방으로 환형 탄이 퍼집니다. 부술 부품이 없어 승부는 전부 낙하 리듬에 달려 있어요 — 표시를 따라가 틈 아래에 서면 전부 막을 수 있습니다.',
      fox: '전신 일러스트가 전투 중 세 번 바뀝니다 — 서 있다가, 몸을 기울이고, 가면을 씁니다. 쏘는 탄은 모두 흔들리는 불꽃: 여러 줄은 호를 그리고, 부채꼴은 모이며 떨어지고, 등롱은 공중에 한 박자 머문 뒤 하나씩 내달립니다. 탄은 휘어지지만 표시에 이미 호가 계산되어 있어요. 양옆의 꼬리는 작고 부서지기 쉬워요 — 먼저 부수면 싸움의 대부분이 조용해집니다.',
      vesper:
        '성등 연발과 느린 무거운 공이 번갈아 오고, 두 번째 페이즈부터 별의 장막이 한 줄씩 내려압박하며, 환형 별비가 사방으로 열리고 마지막엔 성등이 한 번에 여덟 발을 쏟아냅니다. 공은 막으면 쪼개지지 않아요 — 성등을 먼저 부수면 연발이 조용해집니다. 치마가 가장 단단하고 머리가 가장 약해요 — 조준할 가치가 있습니다.',
      hiyou:
        '화부채는 좁혀지는 십자 호로 열리고, 다트는 공중에 떴다가 한 번에 내려찍으며, 마지막엔 세 팔 나선과 따라오는 빛, 사방의 장막이 함께 옵니다. 코어는 방패에 보호되어 세 번째 페이즈에야 영구히 내려옵니다 — 초반에 부품을 많이 부술수록 그녀는 조용해집니다.',
      solar:
        '멈추지 않는 과부하의 용광로: 두 번째 페이즈부터 환형 불똥이 사방으로 터지고, 깊은 곳엔 십자로 되감기는 호선탄이 있어요. 불똥은 벽에 닿으면 한 번 튕기고 다음 벽에서 깨집니다. 정위로 쏜 한 발은 천장에서 바로 아래로 돌아옵니다 — 바로 아래에 오래 서지 마세요. 용광로 본체는 두껍습니다 — 안정적인 출력으로 천천히 갈아내세요.',
      sovereign:
        '심연의 왕좌는 탄막의 기말고사: 틈 두 개의 가로막, 느린 세 팔 나선, 떴다 내려찍는 다트, 추적하는 두 발이 한꺼번에 옵니다. 모든 낙하점에 표시가 있으니 반응보다 빨리 표시를 읽으세요. 왕좌는 겹겹의 장갑이라 꾸준한 출력으로 천천히 갈아내야 합니다.',
      moon: '엔드리스 깊은 곳에서 만나는 만월 등롱: 등롱 불빛이 한 줄씩 떠 있다가 하나씩 내려찍고, 별의 장막은 틈을 남기고 내려압박합니다. 10레벨 불꽃여우와 같은 유파에 더 촘촘한 밀도 — 거기서 통했던 대응이 그대로 통합니다. 다만 더 빠릅니다.',
      knight:
        '바이저를 내린 백은의 기사: 아홉 장의 그림이 전투마다 순서대로 나아가는 것 — 약해질수록 깊어집니다. 백기는 빛줄기 연사로, 한 줄이 물결마다 조준을 다시 잡습니다. 제자리에 서는 것이 가장 좋은 받아내기. 무거운 공은 공중에 머물다 떨어지고, 십자 빛은 휘어져 돌아오며, 마지막 한 수는 아홉 발이 물결마다 뒤쫓아옵니다. 치마가 가장 두껍고 바이저가 가장 약합니다 — 조준할 가치가 있습니다.',
      bastion:
        '회령 석성의 파수꾼: 가로막은 한 줄씩 틈을 남기고 내려압박하고, 터렛은 끊임없이 압박하며, 깊은 곳엔 한 발마다 조준을 다시 잡는 연사가 있습니다. 낙하 표시를 따라 틈 아래에 서면 전부 막을 수 있습니다. 누각은 겹겹의 장갑 — 꾸준한 출력으로 천천히 갈아내세요.',
      isles: __TOY__
        ? ''
        : '별가루 열도의 세 기둥: 기둥 사이에는 틈이 열려 있어 광역 계열의 범위는 틈을 넘지 못합니다 — 기둥을 하나씩 부셔야 합니다. 연쇄는 건널 수 있지만, 건널 때마다 도약 하나를 더 씁니다. 틈은 곧게 날아가는 공을 막으니 낙하 표시를 따라 움직이세요. 이따금 별가루가 틈을 채워 세 기둥이 잠시 이어집니다 — 그 동안 광역 계열 강화가 가장 큰 힘을 냅니다.',
      flore:
        '전체 일러스트가 전투에 따라 다섯 번 바뀝니다 — 뜬눈, 감은눈, 놀란 모습, 움츠린 모습, 어지러운 모습. 시그니처는 정점 개화 — 낮은 곳에 빛 표식이 켜지고, 하나씩 다섯 꽃잎의 작은 소나로 피어납니다. 표식 밖에 있으면 맞지 않아요. 꽃봉오리는 공중에 머물다 흩어지고, 꽃잎 부채는 흔들리며 모여듭니다. 세 번째 단계부터 세 팔 나선과 예고 빛기둥, 마지막 한 수는 아홉 발이 물결마다 조준을 다시 잡습니다. 치마가 가장 두껍고 머리가 가장 약합니다 — 조준할 가치가 있어요.',
      ikaros:
        '전체 일러스트가 전투에 따라 여섯 번 바뀝니다 — 정지, 대비, 전개, 날개 부스러짐, 지친 모습, 날개 접기. 시그니처는 「아르테미스」 — 발사된 빛깃털은 곧게 날아 패들이 있는 자리를 부채처럼 흩뿌리므로, 제자리를 잡아야 전부 받습니다. 중장 코어 「헤라클레스」는 한 박자 떠 있다가 떨어지며, 패들을 따라오며 휘어지는 빛살 무리로 갈라집니다. 예고 빛기둥은 켜진 뒤에 발사됩니다. 기둥 안에 서면 막을 수 있고, 밖에 있으면 깎입니다. 세 번째 단계부터 링과 빛살 부채, 세 팔 나선이 더해지고, 마지막은 「우라노스 시스템」으로 세 겹의 링을 한 번에, 이어서 깃털 하나하나 조준을 다시 잡는 연사. 다리가 가장 두껍고 머리가 가장 약합니다 — 조준할 가치가 있어요.',
      nymph:
        '전체 일러스트가 전투에 따라 여섯 번 바뀝니다 — 팔짱, 침입, 노래, 날개를 잃음, 날개가 다시 자람, 화해. 그녀는 간섭 영역을 깝니다 — 예고 뒤 원형 빛 영역이 켜지고, 그 안으로 들어간 공은 진로가 바뀌어 기울고 아래로 끌려갑니다. 돌아가면 안심. 시그니처는 「Paradise Song」 — 흰 심장을 품은 초록 빛이 입에서 쏟아져 나와 패들이 서 있는 바닥 한 구역에 내려앓아 몇 번이고 내리칩니다. 다른 공격과 마찬가지로, 패들이 빛 아래에 서서 받아내면 박자마다의 타격은 모두 막히고, 패들이 없으면 한 박자마다 그대로 떨어져 방패가 깎입니다. 빛 속으로 날아든 공도 한 박자 삼켜졌다가 패들에서 다시 나옵니다. 「Aphrodite」은 예고 빛기둥으로, 켜진 뒤에 발사됩니다. 기둥 안에 서면 막을 수 있고, 밖에 있으면 깎입니다. 그녀의 탄환은 모두 구부러져 날고, 착지 예측에 곡선까지 계산되어 있습니다. 부유 단말은 한 박자 멈췄다가 차례로 떨어집니다. 마지막은 「전체 침입」으로 여섯 표식을 한 번에 켜고 차례로 터뜨립니다. 빼앗긴 공은 그녀의 빛이 되어 떨어집니다 — 받아내면 바로 돌아옵니다. 치마가 가장 두껍고 머리가 가장 약합니다 — 조준할 가치가 있어요.',
      astraea:
        '전체 일러스트가 전투에 따라 여섯 번 바뀝니다 — 등장, 자세, 방패 금, 방패 상실, 무릎 꿇기, 마무리. 그녀는 가장 손이 빠르면서 가장 조준이 안 되는 상대 — 「Chrysaor」의 빛은 좌우로 흔들리며 내려오고, 돌진은 한 박자 떠 있다가 쏟아집니다. 시그니처는 도약 일격 — 패들이 있던 자리에 빛 표식이 켜지고, 한 박자 뒤 그 자리에 내려옵니다. 표식 밖에 있으면 맞지 않아요. 세 번째 단계부터는 그녀의 큰 기술 — 패들이 있던 바닥에 푸른 흰 빛의 예고가 먼저 켜지고 한 박자 뒤, 넓은 푸른 흰 빛날이 통째로 내려와 그 자리에 꽂혀 박자마다 때립니다. 빛점이 아니므로 잘게 부술 수도, 되받아칠 수도 없습니다 — 다른 공격과 마찬가지로, 패들이 빛 아래에 서서 받아내면 박자마다의 타격은 모두 막히고, 패들이 없으면 한 박자마다 그대로 떨어져 방패가 깎입니다. 닿은 공도 한 박자 삼켜졌다가 패들에서 다시 나옵니다. 빛방패는 부술 수 있는 부위로 매우 단단하지만, 세 번째 단계 개막과 함께 반드시 깨지며 파편의 고리로 흩어집니다. 이후 가로치기와 방패 던지기는 그녀의 순서에서 사라집니다. 치마가 가장 두껍고 머리가 가장 약합니다 — 조준할 가치가 있어요.',
      chaos:
        '전체 일러스트가 전투에 따라 여섯 번 바뀝니다 — 표류, 기립, 붕괴, 신생, 팔을 벌리고 무릎 꿇기. 단계 전환은 그림 변화와 동기화되어, 처음 세 번의 변화마다 새 단계가 시작되고 그 단계를 위해 아껴 둔 한 수를 먼저 씁니다. 전투 내내 반복해서 쓰는 것이 「강익 레인」 — 패들이 서 있던 자리에 레인이 켜지고, 이어 강철 날개가 그 레인을 따라 한 번 내려옵니다. 레인 안에 패들을 두고 있으면 막을 수 있습니다. 대표 기술은 「메두사」 — 머리·몸·치맛자락 세 곳에서 동시에 쏘는 분신 탄막이 두 파도로 이어지며, 마치 장에 그녀가 갑자기 여러 명 늘어난 것 같습니다; 「키메라」는 한 박자 떠 있는 화구로, 떨어지며 타는 불씨로 갈라집니다; 강철 날개는 흔들리며 내려오고 십자로 되감깁니다. 세 번째 단계부터는 날개가 하나로 모여 「집속 화구」가 됩니다 — 패들 하나 너비만 한 검보라색 화구가 패들이 서 있던 자리로 천천히 내려와, 실드 라인에 닿으면 판 전체를 뒤덮는 폭발이 일어나고, 폭풍에 닿은 공은 패들로 되돌아갑니다(장에는 항상 2개가 남습니다). 패들로 받아내면 패들 위에서 흩어져 실드가 깎이지 않고, 착지만 옆으로 피한 것으로는 피할 수 없습니다. 후반부에는 「판도라 시스템」의 삼중 고리 발사를 한 번에 쏟아낸 뒤, 쏠 때마다 조준을 바꾸는 강철 칼날 연사가 이어집니다. 부숴진 벽 자리에 심해의 조각을 떠올려 되돌려 놓기도 합니다. 그녀의 광점은 모두 뱀처럼 굽이치며, 착탄 표식에는 곡선까지 계산되어 있습니다. 치맛자락이 가장 두껍고 머리가 가장 약합니다 — 조준할 가치가 있어요.',
      hiyori:
        '한 장의 그림이 국면에 따라 여섯 단계로 바뀐다: 정지, 경계, 몸을 앞으로, 뒤로 젖힘, 지팡이에 기댐, 눈을 감음. 지팡이를 휘두르면 돌풍이 판 전체를 훑고, 날아가는 공은 바람 방향을 따라 천천히 휘어진다. 바람은 공격이 아니다——막을 수도 없고 실드도 줄지 않는다. 바람을 읽고 위치를 잡으면 된다. 등의 시계는 번개를 떨어뜨린다. 빛 레인이 표시된 뒤 한 번 떨어지고, 레인에 패들을 겹치면 막을 수 있다. 시계는 파란 정육면체도 펼친다. 여섯 면이 각각 한 번씩 타격을 대신 받아 여섯 번째에 부서지고, 잠시 후 다시 펼쳐진다. 방울은 한 박자 떠 있다가 급강하하며 작은 방울빛으로 퍼진다. 3단계부터는 「템페스트」——돌풍 아래 세 빛 레인에 번개가 차례로 떨어지고, 가운데 레인을 누르면 한꺼번에 막을 수 있다. 마지막 그림이 처음 떠오르는 순간, 시계가 단 한 번 거꾸로 돈다. 닳았던 부분이 조금씩 되돌아오고 그림도 함께 물러난다——한 판에 한 번뿐이다. 깃털빛과 바람의 초승달은 흔들리며 날고, 착지 표시에는 호선까지 계산되어 있다. 치마가 가장 단단하고 머리가 가장 약하다——조준은 보상이 된다.',
    },
    ruleRiposte: __TOY__ ? '' : '반격과 퍼펙트 블록',
    ruleRiposteBody: __TOY__
      ? ''
      : '<b>반격 프로토콜</b>을 소유하면 패들 정면으로 막은 탄환은 자동으로 되돌아갑니다. 정중앙으로 막는 것이 <b>퍼펙트 블록</b>——퍼펙트 캐치와 같은 판정으로 충전량도 최대. 패들 위의 작은 필은 남은 반격 횟수이며 시간이 지나면 채워집니다.',
    rulePins: __TOY__ ? '' : '고정과 제외',
    rulePinsBody: __TOY__
      ? ''
      : '3택에서 원하는 카드를 크리스털을 지불해 「<b>고정</b>」할 수 있습니다. 고정된 카드는 「리롤」을 해도 바뀌지 않습니다(최대 2장). 선택을 마치면 해제되며, 한 번도 쓰이지 않은 고정은 크리스털이 돌아옵니다. 원하지 않는 카드는 크리스털을 지불하고 「<b>제외</b>」하면 이 판에서는 다시 나오지 않습니다.',
    ruleMechanisms: __TOY__ ? '' : '장치 블록',
    ruleMechanismsBody: __TOY__
      ? ''
      : '깊은 벽일수록 많아집니다. <b>태엽 블록</b>은 좌우로 흔들리고, <b>전송 블록</b>은 짝과 이어져 공을 건네주며, <b>실드 발생기</b>는 이웃을 대신해 타격을 받고 파괴되면 실드도 깨지며, <b>분열 블록</b>은 반으로 갈라집니다.',
    ruleCompanions: __TOY__ ? '' : '동행자',
    ruleCompanionsBody: __TOY__
      ? ''
      : '상점에서 동행자를 해금할 수 있으며 최대 3명까지 동행합니다. 각자 약 90초의 전용 충전. 가득 차면 배지를 눌러 기술을 사용하세요——퍼펙트 캐치나 반격 직후의 수동 사용이 보너스가 큽니다.',
    ruleSwarm: __TOY__ ? '' : '연파',
    ruleSwarmBody: __TOY__
      ? ''
      : '메뉴의 네 번째 모드: 블록 물결이 잇달아 쏟아지고, 가한 피해로 카드를 뽑으며, 깊이 버틸수록 순위가 올라갑니다.',
    ruleCrystals: '크리스털',
    ruleCrystalsBody:
      '블록을 깨면 크리스털 ◆가 떨어집니다. 3택을 <b>리롤</b>하거나 <b>건너뛰기</b>로 모아둘 수 있습니다.',
  },
  collection: {
    title: __TOY__ ? '' : '갤러리',
    tabCards: '홀로 카드',
    groupBoss: 'BOSS 카드 · 격파로 점등',
    groupRelics: '유물 원고',
    progressRelics: __TOY__ ? '' : '획득 {n} / {total}개',
    relicLocked: __TOY__ ? '' : '미획득',
    tabAchievements: __TOY__ ? '' : '업적',
    progressCards: '획득 {n} / {total}장',
    cardLocked: '미격파',
    cardObtained: '새 카드 점등',
    relicObtained: '원고 획득',
    revealHint: '아무 곳이나 탭하여 계속',
    badgeNew: 'NEW',
    cardSkill: {
      fox: '등불 불빛',
      hiyou: '꽃부채 십자 아치',
      vesper: '별등 쏟아내기',
      knight: '9연 광선',
      flore: '지점 개화',
      ikaros: '우라노스 시스템',
      nymph: 'Paradise Song',
      astraea: '초진동 포톤소드',
      chaos: '판도라 시스템',
      hiyori: '시계 폭풍',
    },
  },
  settings: {
    title: '설정',
    language: '언어',
    music: '음악 음량',
    sfx: '효과음 음량',
    shake: '화면 흔들림',
    flashes: '플래시 효과',
    paddleFx: '캐치 효과',
    glow: '광륜 효과',
    quality: '화질',
    qualityLow: '낮음 · 쾌적 우선',
    qualityMedium: '중간',
    qualityHigh: '높음 · 풀 이펙트',
    seed: '시드 고정',
    seedPlaceholder: '비우면 판마다 무작위',
    perfHead: '성능 진단',
    perfButton: '렌더 시간 측정',
    perfCollecting: '수집 중…',
    perfLine: '평균 {fps} fps · 최저 5% {low} fps · 지연 프레임 {jank}%',
    perfAdjusted:
      '실제 적용: {tier}. 프레임 레이트가 부족하면 게임이 자동으로 단계를 내리고 기억합니다. 직접 선택하면 그 선택을 다시 시도합니다.',
    perfGaveUp:
      '프레임 레이트가 낮지만 화질을 낮춰도 개선되지 않습니다—대부분은 시스템 절전 모드의 프레임 제한 때문이며 화질과는 무관합니다.',
    perfFail: '렌더 시간을 측정하지 못했습니다.',
    gpuLine: 'GPU 프레임당 약 {ms} ms — {parts} (각 패스에 약 0.1ms 측정 오버헤드 포함)',
    gpuComposite: '합성',
    gpuBackdrop: '배경',
    gpuLights: '광효과',
    gpuSurfaces: '블록과 공',
    gpuBloom: '블룸',
    gpuNebula: '성운',
    gpuText: '숫자',
    done: '완료',
  },
  callouts: {
    perfectSub: '퍼펙트 캐치',
    blockSub: '퍼펙트 블록',
    bossDownSub: '보스 격파',
    enragedSub: '보스 격노',
    phaseSub: '제{n}단계',
    overdriveSub: '오버드라이브',
    timeStopSub: '시간 정지',
    sectorClearSub: '섹터 클리어',
    waveClearSub: '다음 웨이브로',
    waveCount: '총 {n}웨이브',
    buffSub: '{name} · {n}초',
    buffTwinSub: '{name} · 쌍공명 {n}초',
    dodgeSub: '실드 무사',
    reactionToast: '원소 반응 · {name}',
    reactionDetail: '{recipe}: {desc}',
    difficultyToast: '{en} · {name}',
    speedToast: '2배속 · 2×',
    speedToastBody: '이번 국은 필드의 모든 속도가 2배. 점수와 보상은 그대로.',
    speedTripleToast: '3배속 · 3×',
    speedTripleToastBody: '이번 국은 필드의 모든 속도가 3배. 점수와 보상은 그대로.',
    frenzyToast: '질주 · FRENZY',
    frenzyToastBody:
      '벽이 더 빠르고 촘촘하게 내려오며 착지와 동시에 부술 수 있습니다. 높은 등급의 프로토콜이 더 일찍 나옵니다.',
    firstToastTitle: __XHS__ ? '좌우로 밀어 패들 조작' : '마우스로 패들 조작',
    firstToastBody:
      '바닥에 떨어진 공은 사라지지 않습니다. 가장자리로 받으면 크게 튀고, 정중앙 캐치는 충전량이 최대입니다.',
    bannerMutator: '변이 · {name} — {desc}',
    qualityAdjustedTitle: '화질이 자동 조정되었습니다',
    qualityAdjustedBody:
      '프레임 레이트가 부족하여 「{tier}」로 전환했고 이 기기용으로 기억했습니다. 설정에서 언제든 바꿀 수 있습니다',
    qualityGaveUpTitle: '가장 적합한 화질로 조정했습니다',
    qualityGaveUpBody:
      '화질을 낮춰도 프레임 레이트가 오르지 않았습니다. 원인은 다른 곳에 있습니다(흔히 절전 모드의 프레임 제한)',
    contextLostTitle: '그래픽 드라이버 연결 끊김',
    contextLostBody: 'WebGL 컨텍스트가 손실되어 실행이 일시 중지되었습니다. 페이지를 새로고침하여 계속하세요',
  },
  governor: {
    qualityHigh: '높음',
    qualityMedium: '중간',
    qualityLow: '낮음',
    scaled: '{name} (렌더 해상도 {pct}%)',
  },
  tutorial: {
    sub: '규칙·실드·업그레이드·변이를 1분 동안.',
    skip: '건너뛰기',
    prev: '이전',
    next: '다음',
    start: '게임 시작',
    dotsLabel: '설명 페이지',
    pageAria: '{n}페이지',
    pages: [
      {
        eyebrow: 'TUTORIAL · 01',
        title: '碎界에 온 것을 환영합니다',
        html: `
      <p>『碎界』는 <b>오래할수록 터무니없어지는 로그라이트 벽돌깨기</b>입니다. 각 스테이지의 블록을 깨고 패들과 공을 당신만의 터무니없는 빌드로 키워 나가세요.</p>
      <p>캠페인은 55개 섹터와 11명의 보스. 엔드리스에는 끝이 없으며 깊이 들어갈수록 힘들어집니다.</p>
      <p>다음 몇 장은 1분이면 읽습니다. 급하면 언제든 <b>건너뛰기</b>——메인 메뉴의 「게임 방법」에서 언제든 다시 볼 수 있습니다.</p>`,
      },
      {
        eyebrow: 'TUTORIAL · 02',
        title: '패들과 공',
        art: 'paddle',
        html: `
      <p><b>마우스나 손가락</b>으로 패들을 조작합니다. 바닥에 떨어진 공은 <b>사라지지 않습니다</b>. 잠시 후 패들에서 다시 발사됩니다.</p>
      <p>받치는 위치가 반사각을 정합니다. <b>가장자리</b>는 크게, <b>중앙</b>은 수직으로. 정중앙은 <b>퍼펙트 캐치</b>로 충전량이 가장 큽니다.</p>
      <p><b>오버드라이브</b>: 명중과 받치기가 패들을 충전합니다. 가득 차면 <kbd>Space</kbd>나 안내 버튼(터치 화면에서는 필드 왼쪽 위)을 눌러 {overdrive}초간 피해와 속도가 폭발합니다.</p>
      <p>PC에서는 <kbd>P</kbd>나 <kbd>Esc</kbd>로 언제든 일시정지할 수 있습니다.</p>`,
      },
      {
        eyebrow: 'TUTORIAL · 03',
        title: '실드와 피격',
        art: 'danger',
        html: __TOY__
          ? `
      <p>화면 왼쪽 위의 빛나는 칸이 당신의 <b>실드</b>(생명)입니다. 초기값은 {maxHp}이고 일부 업그레이드로 상한을 높일 수 있습니다.</p>
      <p>실드가 줄어드는 길은 두 가지뿐입니다:</p>
      <ul>
        <li><b>경고선</b>—블록 벽은 계속 가라앉으며, 바닥의 빨간 경고선을 넘은 블록은 부서지며 실드 −1.</li>
        <li><b>탄막</b>—터렛과 보스는 패들을 향해 탄막을 쏩니다. 패들로 요격하면 되고 바닥으로 넘어가면 −1.</li>
      </ul>
      <p>피격 직후 약 1초의 무적 시간이 있어 연속으로 맞지는 않습니다. 오버드라이브 충전이 일부 줄고 콤보는 0이 됩니다. 콤보 릴레이가 있으면 콤보 일부가 유지됩니다.</p>
      <p>회복: 보스 격파 시 +1. 스테이지 안에서는 가끔 하트가 떨어지며, 받으면 +1. <b>실드가 0이 되면 그 판은 끝납니다.</b></p>`
          : `
      <p>화면 왼쪽 위의 빛나는 칸이 당신의 <b>실드</b>(생명)입니다. 초기값은 {maxHp}이고 일부 업그레이드로 상한을 높일 수 있습니다.</p>
      <p>실드가 줄어드는 길은 세 가지뿐입니다:</p>
      <ul>
        <li><b>경고선</b>—블록 벽은 계속 가라앉으며, 바닥의 빨간 경고선을 넘은 블록은 부서지며 실드 −1.</li>
        <li><b>탄막</b>—터렛과 보스는 패들을 향해 탄막을 쏩니다. 패들로 요격하면 되고 바닥으로 넘어가면 −1.</li>
        <li><b>빔과 지상기</b>—빔은 막을 수 없습니다. 비켜 서 있으면 맞지 않습니다. 지상기는 밝게 표시된 예고 위치에 박자마다 떨어집니다. 그곳을 비키면 빗나갑니다.</li>
      </ul>
      <p>피격 직후 약 1초의 무적 시간이 있어 연속으로 맞지는 않습니다. 오버드라이브 충전이 일부 줄고 콤보는 0이 됩니다. 콤보 릴레이가 있으면 콤보 일부가 유지됩니다.</p>
      <p>회복: 보스 격파 시 +1. 스테이지 안에서는 가끔 하트가 떨어지며, 받으면 +1. <b>실드가 0이 되면 그 판은 끝납니다.</b></p>`,
      },
      {
        eyebrow: 'TUTORIAL · 04',
        title: '3택 업그레이드',
        html: `
      <p>스테이지를 클리어할 때마다 <b>3택</b>. 선택한 업그레이드는 이 판에서만 유효하며 쌓여서 빌드가 됩니다. 총 {upgrades}종·등급 5단계: 커먼 → 레어 → 에픽 → 전설 → 신화.</p>
      <p>업그레이드에는 계열이 있습니다—공 / 패들 / 피해 / 화염 / 빙결 / 뇌전 / 부식 / 공허 / 폭발 / 레이저 / 시공 / 탐욕 / 생존 / 오버드라이브 / 공명. <b>같은 계열은 함께 나오기 쉽습니다</b>.</p>
      <p><b>원소 반응</b>: 두 원소(빙결·화염·뇌전·부식)를 동시에 가지면 조합 효과가 자동 해금됩니다. 예컨대 「빙결 + 화염」의 융해.</p>
      <p><b>파워업</b>: 스테이지 중 블록을 깨면 가끔 <b>캡슐</b>이 떨어집니다——공 분열, 공 거대화, 패들 연장, 시간 정지 등. 캡슐은 수직으로 떨어지므로 패들로 받아야 하고, 놓치면 사라집니다. 자력이 있으면 끌어당겨집니다. 받으면 몇 초간 효과가 있으며 해당 스테이지에서만 유효합니다. 「공명」 계열의 업그레이드는 이들과 연동됩니다.</p>
      <p><b>크리스털</b>: 블록을 깨면 크리스털 ◆가 떨어집니다. 3택을 「리롤」하거나 「건너뛰기」해서 모아둘 수도 있습니다.</p>`,
      },
      {
        eyebrow: 'TUTORIAL · 05',
        title: '스테이지 변이와 장애',
        art: 'threats',
        mutators: true,
        html: `
      <p>스테이지에 따라서는 개막에 <b>변이</b>가 공고됩니다: 스테이지 전체의 규칙이 다시 쓰이는 것으로, 성가신 것도 있고 오히려 이로운 것도 있습니다.</p>
      <p>높은 난이도에서는 공을 <b>삼키는 소멸 블록</b>도 등장합니다. 「심연」에서는 16초마다 남는 공이 하나 지워집니다. 보스전은 길어질수록 위험—시간 초과로 <b>격노</b>하면 보스 블록 벽이 가속하여 가라앉기 시작합니다.</p>`,
      },
      ...(__TOY__
        ? []
        : [
            {
              eyebrow: 'TUTORIAL · 06',
              title: '심층 메커니즘',
              html: `
      <p><b>반격</b>: 「반격 프로토콜」을 소유하면 패들 정면으로 막은 탄환은 자동으로 되돌아갑니다. <b>정중앙으로 막는 것</b>이 퍼펙트 블록. 패들 위의 작은 필은 남은 반격 횟수이며 시간이 지나면 채워집니다.</p>
      <p><b>고정과 제외</b>: 3택에서 원하는 카드를 크리스털을 지불해 「고정」할 수 있습니다(리롤을 해도 바뀌지 않습니다). 원하지 않는 카드는 크리스털을 지불해 「제외」하면 이 판에서는 더 이상 나오지 않습니다.</p>
      <p><b>동행자</b>: 상점에서 해금할 수 있고 최대 3명까지 동행합니다. 각자의 충전이 가득 차면 배지를 눌러 기술을 사용하세요——퍼펙트 캐치나 반격 직후라면 보너스가 커집니다.</p>
      <p><b>장치 블록</b>: 깊은 벽일수록 많아집니다——태엽 블록은 좌우로 흔들리고, 전송 블록은 공을 짝에게 건네주며, 실드 발생기는 이웃을 대신해 타격을 받고, 분열 블록은 반으로 갈라집니다.</p>
      <p><b>연파</b>: 메뉴의 네 번째 모드——블록 물결이 잇달아 쏟아지고, 가한 피해로 카드를 뽑으며, 깊이 버틸수록 순위가 올라갑니다.</p>`,
            },
          ]),
      {
        eyebrow: __TOY__ ? 'TUTORIAL · 06' : 'TUTORIAL · 07',
        title: '준비 완료',
        html: `
      <p>처음 몇 스테이지는 여유로운 템포입니다. 먼저 받치는 감각을 익히세요. 빌드가 형태를 갖추면 화면은 갈수록 후끈해집니다.</p>
      <p>업그레이드 상세와 원소 반응은 메인 메뉴 → <b>업그레이드 도감</b>. 「기본」 탭에 같은 규칙 요약이 있습니다.</p>
      <p>설정에서는 음량·화질·화면 흔들림을 조정할 수 있습니다. 프레임 레이트를 못 따라가는 기기에서는 게임이 자동으로 단계를 내려 쾌적함을 유지합니다.</p>
      <p>준비되었나요? 오른쪽 아래에서, 한 판 시작하세요.</p>`,
      },
    ],
  },
  changelog: {
    eyebrow: 'CHANGELOG · v{version}',
    title: '업데이트 내역',
    sub: '최근 업데이트 내용입니다. 메인 메뉴 왼쪽 아래의 버전 번호를 누르면 언제든 다시 볼 수 있습니다.',
    latest: '최신',
    close: '확인',
    menuLabel: '업데이트 내역',
    menuAria: '업데이트 내역 보기',
    versions: [
      {
        version: '0.25.0',
        date: '2026-12-31',
        title: '크리스털 교환',
        notes: [
          '일시 정지 및 강화 선택 화면에 크리스털 교환을 추가했습니다.',
          '실드 회복, 일시 피해량 증가, 시간 정지, 블록 제거를 지원합니다. 보스전에서는 부위 내구도가 감소합니다.',
          '일시 정지 화면 배치를 조정했습니다.',
        ],
      },
      {
        version: '0.24.0',
        date: '2026-12-30',
        title: '연파 질주',
        notes: [
          '연파에 변형 모드 질주를 추가했습니다. 시작 화면의 연파 탭에서 켤 수 있습니다.',
          '질주에서는 벽이 더 빠르고 촘촘하게 내려오며, 블록을 착지와 동시에 부술 수 있습니다.',
          '질주에서는 높은 등급의 프로토콜이 더 일찍 나옵니다.',
          '질주 점수는 연파 랭킹에 포함되지 않습니다.',
        ],
      },
      {
        version: '0.23.0',
        date: '2026-12-30',
        title: '자동 오버드라이브와 콤보 증폭',
        notes: [
          '시작 화면에 자동 오버드라이브 스위치를 추가.',
          '강화 선택에 4종의 증폭을 추가: 콤보 릴레이, 광선 확장, 펄스 가속, 병렬 광선.',
        ],
      },
      {
        version: '0.22.0',
        date: '2026-12-27',
        title: '주력 프로토콜',
        notes: ['시작 프로토콜 5종 추가.', '융합 실험실에 주력 프리셋 추가.'],
      },
      {
        version: '0.21.0',
        date: '2026-12-27',
        title: '보스의 고리',
        notes: ['보스 공격 패턴 4종 추가.', '고리 낙하 위치 표시와 되받아치기 추가.'],
      },
      {
        version: '0.20.0',
        date: '2026-12-27',
        title: '특수 타격과 융합 실험실',
        notes: [
          '특수 타격과 궤적 안내 추가.',
          '강화 융합 6종과 별 능력 추가.',
          '융합 실험실과 세 기술 도전 추가.',
        ],
      },
      {
        version: '0.19.0',
        date: '2026-12-26',
        title: '빌드 연구 및 도전',
        notes: [
          '일일 순환 도전 및 별 고리 표시 추가.',
          '빌드 경로 6종과 지정 빌드 도전 추가.',
          '강화 선택 시 추적 표시 및 일일 임무 바로가기 추가.',
        ],
      },
      {
        version: '0.18.2',
        date: '2026-12-25',
        title: '3배속',
        notes: [
          '<b>새 속도</b>: 엔드리스와 웨이브 시작 전 속도 전환에 3배속 단계가 추가됩니다. 탭할 때마다 표준·2배·3배로 순환하며 필드의 모든 것이 그 배속이 되고 점수와 보상은 그대로입니다.',
        ],
      },
      {
        version: '0.18.1',
        date: '2026-12-22',
        title: '커뮤니티 입구',
        notes: [
          '<b>새 입구</b>: 메인 메뉴에 「커뮤니티」가 추가됩니다. 게임 안에서 열어 다른 플레이어의 소식을 보고 소통할 수 있습니다.',
        ],
      },
      {
        version: '0.18.0',
        date: '2026-12-12',
        title: '제11장 「시계탑」과 새로운 상대',
        notes: [
          '<b>새 챕터</b>: 캠페인이 55 섹터로 확장되고 제11장 「시계탑」이 추가된다.',
          '<b>새 상대</b>: 55 레벨에 새로운 상대가 등장하고 그림 전체가 국면에 따라 바뀐다.',
          '<b>새 메커니즘</b>: 바람을 일으켜 날아가는 공을 휘게 하고, 빛 레인을 보인 뒤 번개를 떨어뜨리며(패들로 막을 수 있음), 파란 정육면체가 여섯 번까지 타격을 대신 받고, 마지막 그림이 처음 뜰 때 시계가 한 번 거꾸로 돌아 닳았던 부분이 조금씩 되돌아온다.',
          '<b>무한</b>: 무한 모드 상대 로테이션에 새 멤버가 들어오고, 5 레벨마다 한 명이다.',
          '<b>도감</b>: 도감에 그녀의 탄막 대처법이 추가된다.',
        ],
      },
      {
        version: '0.17.0',
        date: '2026-12-12',
        title: '제10장 「심흑의 바다」와 새로운 상대',
        notes: [
          '<b>새 챕터</b>：캠페인이 50개 섹터로. 제10장 「심흑의 바다」가 등장합니다.',
          '<b>새 상대</b>：50레벨에 새로운 상대가 등장. 입체 일러스트가 전투 중에 변화합니다.',
          '<b>새 메커니즘</b>：일러스트가 피해에 따라 바뀌고, 단계 전환은 그림 변화와 동기화됩니다.',
          '<b>새 스킬</b>：강익 레인 — 먼저 레인이 켜지고 이어 날개가 그 레인을 따라 내려옵니다. 레인 안에서 막을 수 있습니다.',
          '<b>새 스킬</b>：집속 화구 — 큰 화구가 실드 라인에서 넓은 범위로 터집니다. 패들로 받아내면 막을 수 있습니다.',
          '<b>엔드리스</b>：엔드리스 상대 로테이션에 새 멤버. 5레벨마다 한 명.',
          '<b>도감</b>：도감에 그녀의 탄막 대응을 추가.',
        ],
      },
      {
        version: '0.16.0',
        date: '2026-12-07',
        title: '장치 블록',
        notes: [
          '<b>장치 블록</b>: 캠페인 8단계부터 벽에 네 종류의 장치 블록이 섞입니다. 하나하나 공의 경로와 때리는 순서를 바꿉니다.',
          '<b>태엽 블록</b>: 행을 좌우로 오가는 톱니 블록입니다. 공이 그 뒤를 쫓습니다.',
          '<b>전송 블록</b>: 쌍으로 이어져 있습니다——한쪽을 맞은 공은 다른 쪽에서 나옵니다. 한쪽을 부수면 길이 끊깁니다.',
          '<b>방어 발생기</b>: 인접 블록에 한 번 맞아줄 방어를 줍니다. 발화와 부식은 방어를 관통하고, 발생기를 쓰러뜨리면 방어가 모두 깨집니다.',
          '<b>분열 블록</b>: 부서지면 절반 크기의 조각 둘로 갈라집니다.',
        ],
      },
      {
        version: '0.15.0',
        date: '2026-12-03',
        title: '피해 추적: 실드 기록과 패배의 원인',
        notes: [
          '<b>실드 기록</b>: 게임 중 피격 기록이 생겼습니다——실드가 깎일 때마다 누구의 어떤 기술이었는지 남고, 피격 후 잠깐 펼쳐졌다가 평소에는 한 줄로 접혀 화면을 가리지 않습니다.',
          '<b>피격 피드백</b>: 실드가 깎이면 패들 위에 깎인 수가 출처별 색으로 떠오릅니다——탄막·빛 레인·빛 영역 타격·침범 각각 고유 색이며, 실드 칸도 같은 색으로 깜빡입니다.',
          '<b>피해 색</b>: 빌드가 스스로 내는 피해(폭발·번개·레이저·파편)는 청록 숫자로, 영역 피해(블랙홀·불 웅덩이)는 청보라로. 흰 직격·금 치명타·초록 부식·주황 발화와 구별됩니다.',
          '<b>패배의 원인</b>: 결과 화면에 패배의 원인이 생겼습니다——마지막 일격, 그 전 10초, 이 판의 받은 피해와 준 피해 구성, 그리고 한 줄의 대처 힌트.',
          '<b>진단 정보</b>: 결과 화면에「진단 정보 복사」가 생겼습니다——시드·스테이지·빌드·피격 기록 전체를 한 번에 복사해 보고에 그냥 붙일 수 있습니다.',
          '<b>색 설명</b>: 일시정지 화면에 색 설명을 추가했습니다. 숫자 색의 뜻은 언제든 여기서 확인할 수 있습니다.',
          '<b>정정</b>: Paradise Song의 빛은 패들로 받아내면 매 박자를 막을 수 있습니다(0.14.0 설명에 오류가 있었습니다). 빛에 들어간 공은 여전히 삼켜집니다.',
        ],
      },
      {
        version: '0.14.0',
        date: '2026-12-02',
        title: '이어하기, 시즌, 훈련장',
        notes: [
          '<b>이어하기</b>: 대국 진행은 레벨과 선택 화면 경계에서 자동 저장됩니다. 실수로 닫아도 시작 화면에서 마지막 대국을 이어갈 수 있습니다.',
          '<b>훈련장</b>: 훈련장이 열립니다 — 보스를 정하고 시작 빌드를 꾸려 같은 전투를 반복할 수 있습니다. 훈련 전투는 전적에 기록되지 않고 순위에도 오르지 않습니다.',
          '<b>시즌</b>: 각 순위표는 매달 새 시즌으로 열리며, 교체 때 각 순위표의 등수에 따라 보상이 자동으로 지급됩니다.',
          '<b>업적</b>: 단계형 업적 16종이 추가됩니다. 달성하면 자동으로 지급되며, 상점의 「진행도」 탭에서 볼 수 있습니다.',
          '<b>잔향</b>: 이야기 조각이 도감에 추가됩니다 — 6개의 이야기, 23개의 조각. 대국에서 발견하면 도감에 수록됩니다.',
          '<b>새 기술</b>: 35레벨 상대에게 「아폴론」 — 보라색 화살은 패들에게 막히면 폭발해 주변 탄막을 지웁니다. 이카로스의 동료 스킬도 「아폴론」으로 바뀌었습니다.',
          '<b>기술 재작업</b>: 40레벨 상대에게 간섭 영역이 생기고, 「Paradise Song」은 정해진 바닥 한 구역에 내려앉아 계속 내리칩니다 — 막을 수 없고, 빛 속으로 들어간 공은 삼켜집니다.',
          '<b>새 기술</b>: 45레벨 상대에게 「초진동 포톤소드」 — 청백색 예고가 켜진 뒤 넓은 빛이 통로를 따라 떨어져 그 자리에서 박자마다 내리칩니다.',
          '<b>예고</b>: 상대는 이 새 기술을 쓰기 전에 기술의 이름을 외칩니다.',
          '<b>조정</b>: 심연 난이도가 올라갔습니다 — 더 어렵지만, 넘을 수 있습니다.',
        ],
      },
      {
        version: '0.13.0',
        date: '2026-12-01',
        title: '동료 개별 충전과 출연 연출',
        notes: [
          '<b>동료</b>: 각 동료가 자기 충전 게이지를 따로 가지며, 차면 바로 씁니다. 공용 게이지를 기다릴 필요가 없습니다.',
          '<b>연출</b>: 동료가 쓸 때 그 동료의 초상화가 잠시 나타납니다.',
          '<b>조정</b>: 한 번 충전에 걸리는 시간이 길어졌지만, 파티 전체의 템포는 이전과 거의 같습니다.',
        ],
      },
      {
        version: '0.12.0',
        date: '2026-12-01',
        title: '제9장 「하늘 문」과 새로운 적',
        notes: [
          '<b>새 챕터</b>: 캠페인이 45섹터로 확장. 제9장 「하늘 문」이 등장합니다.',
          '<b>새 적</b>: 45레벨에 새로운 적이 등장. 일러스트가 전투에 따라 바뀝니다.',
          '<b>새 장치</b>: 그녀의 빛방패는 부술 수 있는 부위이며, 세 번째 단계 개막과 함께 반드시 깨집니다.',
          '<b>엔드리스</b>: 엔드리스 보스 로테이션에 새 얼굴이 합류합니다. 다섯 레벨마다 한 명.',
          '<b>도감</b>: 도감에 그녀의 탄막 대처가 추가됩니다.',
        ],
      },
      {
        version: '0.11.0',
        date: '2026-12-01',
        title: '동료 시스템',
        notes: [
          '<b>새 기능</b>: 동료. 보스 레벨을 클리어하면 데려갈 수 있고, 상점에서 스타더스트로 교환할 수도 있습니다.',
          '<b>동행</b>: 한 판에 최대 3명. 자리는 만난 동료 수와 캠페인 클리어로 해금됩니다.',
          '<b>사용</b>: 파티가 약 30초의 쿨다운 하나를 공유합니다. 자동으로 쓰거나, 키나 배지 탭으로 직접 쓸 수 있습니다.',
          '<b>기세</b>: 퍼펙트 캐치나 받아치기 후 2초 안에 쓰면 효과 +25%.',
        ],
      },
      {
        version: '0.10.0',
        date: '2026-12-01',
        title: '제8장 「구름 항로」과 새로운 적',
        notes: [
          '<b>새 챕터</b>: 캠페인이 40섹터로 확장. 제8장 「구름 항로」이 등장합니다.',
          '<b>새 적</b>: 40레벨에 새로운 적이 등장. 일러스트가 전투에 따라 바뀝니다.',
          '<b>새 모양</b>: 네모난 빛 탄환 추가. 그녀의 탄막은 모두 네모난 빛 모습으로 나타납니다.',
          '<b>엔드리스</b>: 엔드리스 보스 로테이션에 새 얼굴이 합류합니다. 다섯 레벨마다 한 명.',
          '<b>도감</b>: 도감에 그녀의 탄막 대처가 추가됩니다.',
        ],
      },
      {
        version: '0.9.0',
        date: '2026-11-30',
        title: '제7장 「낙성의 들판」과 새로운 적',
        notes: [
          '<b>새 챕터</b>: 캠페인이 35섹터로 확장. 제7장 「낙성의 들판」이 등장합니다.',
          '<b>새 적</b>: 35레벨에 새로운 적이 등장. 일러스트가 전투에 따라 바뀝니다.',
          '<b>새 모양</b>: 깃털 모양 탄환 추가. 그녀의 탄막은 모두 깃털 모습으로 나타납니다.',
          '<b>엔드리스</b>: 엔드리스 보스 로테이션에 새 얼굴이 합류합니다. 다섯 레벨마다 한 명.',
          '<b>도감</b>: 도감에 그녀의 탄막 대처가 추가됩니다.',
        ],
      },
      {
        version: '0.8.0',
        date: '2026-11-30',
        title: '제6장 「꽃그림 정원」과 새로운 적',
        notes: [
          '<b>새 챕터</b>: 캠페인이 30섹터로 확장. 제6장 「꽃그림 정원」이 등장합니다.',
          '<b>새 적</b>: 30레벨에 새로운 적이 등장. 일러스트가 전투에 따라 바뀝니다.',
          '<b>새 모양</b>: 꽃잎 모양 탄환 추가. 그녀의 탄막은 모두 꽃잎 모습으로 나타납니다.',
          '<b>엔드리스</b>: 엔드리스 보스 로테이션에 새 얼굴이 합류합니다. 다섯 레벨마다 한 명.',
          '<b>도감</b>: 도감에 그녀의 탄막 대처가 추가됩니다.',
          '<b>유도 수정</b>: 유도 공이 오래 아무것도 닿지 않으면 벽에 튕길 때마다 유도를 1회 소모합니다. 캐릭터 Boss전에서 천장에 붙은 채 내려오지 않던 문제를 고쳤습니다.',
          '<b>난이도 조정</b>: 15·25·30레벨의 적이 더 버티게 조정. 전투 길이가 조정 전 설계 리듬으로 돌아왔습니다.',
        ],
      },
      {
        version: '0.7.0',
        date: '2026-11-29',
        title: '제5장 「회령 석성」과 25섹터',
        notes: [
          '<b>새 챕터</b>：캠페인이 25개 섹터로. 제5장 「회령 석성」이 등장합니다.',
          '<b>새 레벨</b>：25레벨은 20레벨보다 한 단계 더 단단합니다. 이후 5레벨마다 한 단계씩.',
          '<b>새 탄막</b>：빛줄기 탄막이 추가되었습니다. 낙하 지점은 모두 표시됩니다. 틈에 서면 전부 막을 수 있습니다.',
          '<b>도감</b>：도감에 「Boss」 페이지가 추가되었습니다. 각 레벨의 탄막 대처법을 볼 수 있습니다.',
        ],
      },
      {
        version: '0.6.0',
        date: '2026-11-29',
        title: '제4장 「달빛 옛길」과 도감의 Boss 페이지',
        notes: [
          '<b>새 챕터</b>：캠페인이 20개 섹터로. 제4장 「달빛 옛길」이 등장합니다.',
          '<b>새 레벨</b>：10레벨과 15레벨에 새로운 상대가 등장합니다.',
          '<b>레벨 변경</b>：후반 상대는 더 깊은 레벨로 이동합니다.',
          '<b>새 탄막</b>：공중에 떴다가 하나씩 떨어지는 등롱식 탄막. 낙하 지점은 표시됩니다.',
          '<b>도감</b>：도감에 「Boss」 페이지가 추가되었습니다.',
          '<b>유도</b>：유도가 장전된 공은 레벨의 상대를 우선합니다.',
          '<b>반사</b>：상대의 탄은 벽에서 한 번 튕기고, 두 번째에 깨집니다.',
        ],
      },
      // Earlier releases describe other platforms' online services.
      ...(__XHS__ || __WECHAT__ ? [] : [{
        version: '0.5.0',
        date: '2026-11-26',
        title: '일일 루프, 스킨, 와일드카드, 기기를 넘는 스타더스트',
        notes: [
          '<b>일일 루프</b>：그날의 첫 판은 스타더스트가 2배. 세 개의 일일 미션은 달성 시 즉시 정산되고 다음 날 갱신됩니다. 상점의 「진행도」 탭에서 확인하세요.',
          '<b>스킨</b>：상점에 「스킨」 탭 추가 — 공 스킨 4종(스타트레일 / 몰튼 / 오로라 / 딥 스페이스)과 배경 테마 「네온 아케이드」, 모두 절차적 생성. 언제든 기본 모습과 전환할 수 있습니다.',
          '<b>와일드카드</b>：간판 프로토콜 「와일드카드」 등장 — 개막에 커먼/레어 업그레이드를 직접 두 개 골라 자신만의 시작을 쓰세요.',
          '<b>보급 체험</b>：아직 보유하지 않은 보급을 한 판 무료로 체험한 뒤 교환할지 결정할 수 있습니다.',
          '<b>기기를 넘는 스타더스트</b>：빌리빌리 Toy 안에서는 지갑이 플랫폼 클라우드 스토리지에 자동 동기화되어, 기기를 바꿔도 이어서 플레이할 수 있습니다 (Toy 환경 전용, 그 외 환경은 기존과 동일).',
        ],
      },
      {
        version: '0.4.0',
        date: '2026-11-26',
        title: '스타더스트 상점: 플레이로 스타더스트를 얻어 프로토콜과 보급으로 교환',
        notes: [
          '<b>스타더스트 상점</b>：메인 메뉴에 추가되었습니다. 판이 끝날 때 플레이 시간과 성적에 따라 스타더스트를 정산하고, 캠페인 클리어에는 별도 보너스가 있습니다. 스타더스트는 판으로만 얻을 수 있고 이 기기에만 저장됩니다.',
          '<b>개막 프로토콜 ×14</b>：방벽, 글래시어, 크로노, 크리티컬, 오버드라이브, 스테이시스, 멜트, 공허, 오비탈, 뇌운, 볼티지, 미러, 초전도, 부식 폭발 — 각각 새로운 빌드의 시작점이며, 그중 3가지는 첫 스테이지부터 원소 반응이 발동 가능합니다.',
          '<b>보유 보급 ×6</b>：크리스탈 상자, 사전 충전, 예비 보호막, 무료 리롤, 헤드 스타트, 재전개 코어. 보급은 영구 보유하며 장착 슬롯으로 판에 가져갈 수 있습니다. 슬롯은 전적으로 플레이로 해금됩니다(누적 10판, 캠페인 클리어).',
          '<b>마일스톤 ×31</b>：첫 퍼펙트 캐치, 첫 원소 반응, 모든 난이도 클리어, 엔드리스 깊이, 콤보 정점… 전부 자동 정산되어 따로 받을 필요가 없습니다. 업그레이드를 처음 선택할 때마다 별도의 스타더스트가 지급됩니다.',
          '<b>위시리스트</b>：상품 하나를 고정하면 메뉴에 「얼마나 남았는지」가 항상 표시됩니다.',
          '<b>첫 판 보너스</b>：첫 판을 마치면 250 스타더스트를 받습니다. 판 수입과 합치면 첫 보급과 바로 교환할 수 있습니다.',
        ],
      },
      {
        version: '0.3.1',
        date: '2026-11-26',
        title: '랭킹과 조작 수정',
        notes: [
          '<b>랭킹 통신 절약</b>: 클라우드 랭킹을 열 때 같은 데이터를 다시 요청하지 않아, 빌리빌리 Toy 의 공유 읽기 횟수가 대략 절반으로 줄어듭니다.',
          '<b>깊은 기록의 실제 점수 표시</b>: 1600만을 넘는 점수는 압축된 근삿값이 아니라 실제로 플레이한 점수 그대로 Toy 랭킹에 표시됩니다.',
          '<b>자동 재업로드</b>: 통신 문제로 중단된 점수는 백그라운드에서 자동으로 다시 시도합니다. 랭킹을 열거나 네트워크가 돌아오면 곧바로 시도합니다.',
          '<b>키보드 조작 수정</b>: 튜토리얼과 업데이트 노트가 열려 있는 동안에는 Tab 키가 뒤쪽 메뉴 버튼에 닿지 않습니다.',
          '<b>재추첨 오조작 방지</b>: 재추첨 버튼을 빠르게 두 번 눌러도 한 번만 계산됩니다.',
          '<b>시작과 닉네임 수정</b>: 빌리빌리 Toy 환경에서 시작 시 닉네임 미리 가져오기가 오류나던 문제를 고쳤습니다. 접미사가 붙은 긴 닉네임도 재시작 후에 유지됩니다.',
        ],
      },
      {
        version: '0.3.0',
        date: '2026-11-26',
        title: '유도 재조정 · 점수 조정 · 휴대폰 수정',
        notes: [
          '<b>유도 재조정</b>: 업그레이드 「유도 코어」와 캡슐 「시커」가 횟수제 잠금 방식으로 바뀌었습니다. 공이 패들로 돌아올 때마다 횟수가 채워지고, 블록을 향해 꺾어 명중할 때마다 한 번씩 소모하며, 다 쓰면 다음 터치에서 다시 채워집니다. 충전 횟수는 유도 코어의 레벨에 따라 늘어납니다(3 / 4 / 5회). 공은 더 빨리 닿을 수 있는 블록을 우선으로 잠그고(벽 반사도 경로로 칩니다), 홀로 남은 블록은 뒤로 밀립니다.',
          '<b>수직 발사</b>: 새 공은 패들이 있는 자리에서 곧장 위로 발사되고, 대기 중에도 패들 중앙에 정렬됩니다—보이는 위치가 곧 발사 위치이므로, 맞히고 싶은 블록 아래에 패들을 두면 정확히 맞습니다. 유도가 있는 공은 예외로, 발사 시 부채꼴로 퍼져 목표를 찾습니다.',
          '<b>캡슐이 수직으로 낙하</b>: 블록이 부서진 자리에서 곧장 떨어지며, 패들로 받아야 효과가 있습니다. 바닥에 닿으면 사라집니다. 자력이 있을 때만 끌려옵니다.',
          '<b>점수 조정 (엔드리스)</b>: 블록 하나가 주는 점수에 상한이 생겼습니다. 깊은 스테이지 블록의 강도에 따라 점수가 급증하는 대신, 부순 블록 수에 따라 늘어납니다. 표준 난이도에서는 약 18스테이지부터 적용됩니다. 캠페인 점수는 모든 난이도에서 이전과 똑같습니다.',
          '<b>Bilibili 랭킹 수정</b>: 엔드리스의 깊은 기록이 랭킹의 상한 점수를 넘어도 모두 같은 상한 값으로 나란히 놓이지 않습니다. 1600만까지는 점수 그대로 올라가고, 그 위는 로그로 압축되어 순위를 나눕니다.',
          '<b>휴대폰 세로 화면</b>: 콤보 표시를 패널에서 글자만으로 바꿔 경기장을 가리지 않고, 콤보가 0이 되면 옅어집니다. 터치 화면에서는 오버드라이브 버튼을 경기장 왼쪽 위로 옮겼습니다. 패들을 조작하는 엄지손가락 영역을 피하고, 눌러도 패들이 따라 끌려가지 않습니다.',
          '<b>파워업 표시줄 수정</b>: 판이 끝나는 순간 모든 임시 파워업을 거두어, 이전 판의 아이콘이 남지 않습니다.',
          '<b>업데이트 내역</b>: 이 페이지가 새로 생겼습니다. 앞으로 업데이트 때마다 메인 메뉴에서 내용이 한 번 열리고, 확인한 뒤에는 다시 열리지 않습니다. 메인 메뉴 왼쪽 아래의 버전 번호를 누르면 언제든 다시 볼 수 있습니다.',
        ],
      },
      {
        version: '0.2.0',
        date: '2026-11-25',
        title: '카드 풀 확장: 파워업과 공명 계열',
        notes: [
          '<b>업그레이드 39종 → 56종</b>: 새 계열 「공명」 5장——공명 코일, 증폭 안테나, 아드레날린, 쌍공명, 영구 기관——과 트램펄린, 회피 프로토콜, 감속 장, 교정, 커패시터, 재활용 프로토콜, 여광, 임계 질량, 뇌운, 부식 확산, 들불, 프리즘이 추가되었습니다.',
          '<b>17종의 파워업</b>: 스테이지 중 블록이 가끔 캡슐을 떨어뜨립니다. 패들로 받으면 몇 초간 효과가 있고 해당 스테이지에서만 유효합니다——공 분열, 공 거대화, 패들 연장, 시간 정지, 방어막 등. 상황에 맞춰 나오며, 블록 벽이 경고선에 가까워지면 공격 쪽, 실드가 부족하면 회복 쪽이 많아집니다. 도감에 「파워업」 탭이 추가되었습니다.',
          '<b>난이도</b>: 시작 전에 표준 / 고급 / 어려움 / 악몽 / 심연 다섯 단계 중에서 고릅니다. 난이도가 높을수록 점수 배율도 높아집니다. 높은 난이도에서는 공을 삼키는 소멸 블록이 나오고, 심연에서는 16초마다 남는 공 하나가 지워집니다.',
          '<b>온라인 랭킹</b>: 판이 끝나면 성적이 자동으로 올라가고 닉네임을 정할 수 있습니다. 긴 점수가 닉네임을 밀어내던 문제와 숫자가 중간에서 접히던 문제를 고쳤습니다.',
          '<b>게임 방법</b>: 처음 시작하면 자동으로 열리는 6페이지 그림 설명입니다. 규칙, 실드, 업그레이드를 안내하며 메인 메뉴에서 언제든 다시 볼 수 있습니다.',
          '<b>인터페이스 언어</b>: 중국어 · 영어 · 일본어 · 한국어를 지원합니다. 기본값은 중국어이고 설정에서 바꿀 수 있습니다.',
          '<b>휴대폰 최적화</b>: 노치와 안전 영역을 지키는 세로 레이아웃과 작은 카드. 프레임이 부족하면 자동으로 화질을 낮추고, 멈춰 있는 화면은 새로 고침 빈도를 줄여 발열을 억제합니다. 일부 기기에서 효과음이 거의 사라지던 문제를 고쳤습니다. 설정에 성능 진단을 추가했습니다.',
        ],
      },
      {
        version: '0.1.0',
        date: '2026-11-25',
        title: '첫 공개',
        notes: [
          '오래할수록 터무니없어지는 로그라이트 벽돌깨기: 55개 섹터의 캠페인과 엔드리스 모드, 62종의 업그레이드, 원소 반응, 여러 부분으로 이루어진 보스 11체, 로컬 전적 랭킹.',
        ],
      }]),
    ],
  },
  scorecard: {
    report: 'RUN REPORT · 전적 카드',
    finalScore: 'FINAL SCORE · 최종 점수',
    newRecord: '신기록 NEW RECORD',
    rank: '역대 {rank}위 · RANK #{rank}',
    localCount: '로컬 {n}판',
    clearedAll: '전 섹터 정복',
    stoppedAt: '{code} {name}에서 종료',
    modeCampaign: 'CAMPAIGN · 캠페인',
    modeEndless: 'ENDLESS · 엔드리스',
    modeCampaignShort: '캠페인',
    modeEndlessShort: '엔드리스',
    tileLevel: '도달 섹터',
    tileDamage: '총 피해',
    tileCombo: '최고 콤보',
    tileBricks: '파괴한 블록',
    tileTime: '생존 시간',
    tileRank: '로컬 순위',
    endlessLevel: '제{n}단',
    rankOf: '제{rank} / {total}판',
    firstRun: '첫 도전',
    build: 'FINAL BUILD · 최종 빌드',
    noBuild: '백지 출발 · 지닌 업그레이드 없음',
    tagline: '로그라이트 벽돌깨기 · ROGUELITE BREAKOUT',
  },
  net: {
    boardAllTime: '종합',
    boardWeekly: '주간',
    boardDaily: '오늘',
    boardSeason: '시즌',
    boardEndless: '엔드리스',
    boardSwarm: '연파',
    boardFrenzy: '질주',
    boardCampaign: '캠페인',
    boardAbyss: '심연',
    boardDiffStandard: '표준',
    boardDiffAdvanced: '고급',
    boardDiffHard: '어려움',
    boardDiffNightmare: '악몽',
    boardGlobal: '글로벌',
    renamePending: '「{name}」을 저장했습니다. 첫 점수 업로드 후 클라우드에 표시됩니다.',
    renameApplied: '닉네임이 「{name}」(으)로 갱신되었습니다.',
    renameRejected: '닉네임이 거부되었습니다: {error}',
    renameRateLimited: '요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.',
    renameOffline: '클라우드에 연결할 수 없어 닉네임은 이 기기에만 저장되었습니다.',
    renameFailed: '닉네임을 저장하지 못했습니다: {error}',
    scoreZero: '이 판은 점수가 없어 업로드하지 않습니다.',
    uploadedRank: '업로드됨 · 세계 {rank}위 / {total}',
    uploaded: '클라우드에 업로드되었습니다',
    scoreRejected: '점수가 검증을 통과하지 못해 로컬에 저장했습니다.',
    scoreRateLimited: '제출이 너무 잦아 이 판의 점수가 업로드되지 않았습니다.',
    scoreOffline: '클라우드에 연결할 수 없어 점수는 로컬에 저장했습니다.',
    scoreFailed: '점수가 업로드되지 않고 로컬에 저장되었습니다.',
    toyNotLoggedIn: __XHS__ || __WECHAT__ ? '' : '빌리빌리에 로그인하지 않아 점수는 로컬에 저장했습니다.',
    toyFailed: __XHS__ || __WECHAT__ ? '' : '점수가 빌리빌리에 업로드되지 않고 로컬에 저장되었습니다.',
    toyUnavailable: __XHS__ || __WECHAT__ ? '' : '빌리빌리 구성 요소를 사용할 수 없어 점수는 로컬에 저장했습니다.',
    nickEmpty: '닉네임을 입력해 주세요',
    nickLength: '닉네임은 {min}~{max}자여야 합니다',
    nickCharset:
      '닉네임은 영문, 숫자, 밑줄만 사용할 수 있습니다(클라우드는 한글, 공백, 이모지를 지원하지 않습니다)',
    nickBlocked: '사용할 수 없는 닉네임입니다. 다른 이름을 지어 주세요',
    nickReserved: '시스템이 예약한 닉네임입니다. 다른 이름을 지어 주세요',
    toyApiFailed: __XHS__ || __WECHAT__ ? '' : '빌리빌리 API 호출에 실패했습니다',
  },
  content: {
    upgrades: {
      multiball: {
        name: '멀티볼',
        flavor: '하나로 부족하면, 하나 더.',
        describe: (lv) => `공 개수 ${b('+' + lv)}.`,
      },
      power: {
        name: '하이파워 코어',
        flavor: '발전소 하나를 공 한 알에 우겨넣었습니다.',
        describe: (lv) => `기본 피해 ${b('+' + pct(0.3 * lv))}.`,
      },
      wide: {
        name: '와이드 필드',
        flavor: '면적이 곧 정의.',
        describe: (lv) => `패들 폭 ${b('+' + pct(0.22 * lv))}.`,
      },
      bigball: {
        name: '거대 공',
        flavor: '물리학의 사과문.',
        describe: (lv) => `공 반지름 ${b('+' + pct(0.28 * lv))}, 기본 피해 ${b('+' + pct(0.15 * lv))}.`,
      },
      speed: {
        name: '초음속',
        flavor: '소닉 붐이 유일한 브레이크 소리.',
        describe: (lv) => `공 속도 ${b('+' + pct(0.14 * lv))}, 기본 피해 ${b('+' + pct(0.12 * lv))}.`,
      },
      lucky: {
        name: '행운의 별',
        flavor: '우주도 가끔은 당신 편입니다.',
        describe: (lv) => `행운 ${b('+' + lv)}(높은 등급 등장률), 크리스털 획득 ${b('+' + pct(0.25 * lv))}.`,
      },
      growth: {
        name: '성장 프로토콜',
        flavor: '복리는 세계 제8 불가사의.',
        describe: (lv) => `스테이지를 클리어할 때마다 기본 피해 ${b('+' + pct(0.15 * lv))}(영구 누적).`,
      },
      shield: {
        name: '위상 실드',
        flavor: '목숨 하나 더, 터무니없을 기회 하나 더.',
        describe: (lv) => `실드 상한 ${b('+' + lv)}, 즉시 ${b(lv)} 회복.`,
      },
      crit: {
        name: '치명타 매트릭스',
        flavor: '약점? 전부가 약점입니다.',
        describe: (lv) => `치명타율 ${b('+' + pct(0.12 * lv))}, 치명타 피해 ${b('+' + pct(0.3 * lv))}.`,
      },
      pierce: {
        name: '위상 관통',
        flavor: '벽? 무슨 벽?',
        describe: (lv) => `공이 ${b(pct(0.22 * lv))} 확률로 블록을 ${b('관통')}하고 튕기지 않습니다.`,
      },
      homing: {
        name: '유도 코어',
        flavor: '공은 자기가 가야 할 곳을 압니다.',
        describe: (lv) =>
          `패들에 닿을 때마다 유도를 ${b(String(2 + lv))}회 장전: 공이 블록이나 캐릭터 Boss를 잠그어 휘어져 명중합니다(Boss는 블록보다 우선). 오래 아무것도 닿지 않으면 벽에 튕겨도 1회 소모됩니다. 선회력 ${b('+' + lv)}급.`,
      },
      split: {
        name: '분열 프로토콜',
        flavor: '세포 분열, 지수 성장.',
        describe: (lv) =>
          `블록이나 BOSS 부위 파괴 시 ${b(pct(0.16 * lv))} 확률로 자식 공이 분열(피해 45%, 4초 생존).`,
      },
      fire: {
        name: '작열 부여',
        flavor: '모든 것에 불을 지르세요.',
        describe: (lv) =>
          `명중에 ${b('작열')} 부여: 매초 ${b(pct(0.45 * lv))} 공격력 피해, 3초 지속. BOSS 부위도 작열합니다.`,
      },
      frost: {
        name: '극냉 부여',
        flavor: '절대적인 침착.',
        describe: (lv) =>
          `명중 시 ${b(pct(Math.min(1, 0.22 * lv)))} 확률로 ${b('빙결')} 1.6초. 빙결된 블록은 피해 ${b('+30%')}. BOSS는 빙결되지 않지만 피해 증가는 그대로 적용됩니다.`,
      },
      shock: {
        name: '뇌격 부여',
        flavor: '고전압, 만지지 마세요.',
        describe: (lv) => `명중 시 ${b('뇌쇄')}를 방출, ${b(2 * lv)}개 대상으로 튀어 각각 ${b('45%')} 피해.`,
      },
      laser: {
        name: '레이저 어레이',
        flavor: '패들은 그저 패들로만 있기 싫대요.',
        describe: (lv) =>
          `패들이 0.9초마다 레이저 ${b(lv)}발을 발사, 한 발당 ${b(pct(0.6 * lv))} 공격력 피해.`,
      },
      magnet: {
        name: '자력 앵커',
        flavor: '당신은 놓쳐도, 공은 아닙니다.',
        describe: (lv) =>
          `패들 위에 ${b('자기장')}이 형성(범위 ${b(110 * lv)})되어 떨어지는 공과 파워업 캡슐을 끌어당깁니다.`,
      },
      empower: {
        name: '충전 리바운드',
        flavor: '돌아가는 길에 살짝 충전하고 왔습니다.',
        describe: (lv) =>
          `패들에 튕겨 나간 공은 ${b('충전')}을 얻습니다: 피해 ${b('+' + pct(0.6 * lv))}, 3초 지속.`,
      },
      echo: {
        name: '에코 프로토콜',
        flavor: '첫 타는 인사, 두 번째 타가 대답입니다.',
        describe: (lv) =>
          `명중 시 ${b(pct(0.18 * lv))} 확률로 ${b('잔향')} 발동: 0.25초 뒤 60% 피해를 다시 줍니다.`,
      },
      shatter: {
        name: '파편 폭풍',
        flavor: '파편이 블록 본체보다 위험합니다.',
        describe: (lv) =>
          `블록이나 BOSS 부위가 깨질 때 파편 ${b(3 * lv)}개가 흩날리며 각각 공격력의 30% 피해를 줍니다.`,
      },
      explosive: {
        name: '폭렬 코어',
        flavor: '모든 블록은 폭죽입니다.',
        describe: (lv) =>
          `블록이나 BOSS 부위 파괴 시 ${b('폭발')}: 범위 ${b(72 + 12 * (lv - 1))}, ${b(pct(0.5 * lv))} 공격력 피해.`,
      },
      combo: {
        name: '콤보 오버로드',
        flavor: '멈추지 마세요.',
        describe: (lv) => `콤보 10마다 피해 ${b('+' + pct(0.05 * lv))}. ${b('상한 없음')}.`,
      },
      relay: {
        name: '콤보 릴레이',
        flavor: '다음 공을 받아 콤보를 이어 가세요.',
        describe: (lv) =>
          `시간이 다 되거나 실드가 손상될 때마다 콤보의 ${b(relayPercent(lv) + '%')}가 유지되고 타이머가 다시 시작됩니다. 소수점 이하는 버립니다.`,
      },
      widebeam: {
        name: '광선 확장',
        flavor: '두 열 사이를 노려 보세요.',
        describe: (lv) =>
          `레이저 어레이와 오비탈 랜스의 광선 폭이 양쪽으로 각각 ${b(BEAM_PADDING * lv)}만큼 늘어납니다. 레이저로 빛점을 지우는 범위도 커집니다.`,
      },
      pulseclock: {
        name: '펄스 가속',
        flavor: '다음 발동까지 기다리는 시간이 줄어듭니다.',
        describe: (lv) =>
          `레이저 어레이, 오비탈 랜스, 뇌운의 발동 빈도 ${b('+' + pct(PULSE_RATE * lv))}.`,
      },
      parallel: {
        name: '병렬 광선',
        flavor: '한 열을 더 덮습니다.',
        describe: () =>
          `레이저 어레이와 오비탈 랜스에 매번 광선이 각각 ${b('1개')} 추가됩니다. 광선 하나당 피해는 그대로입니다.`,
      },
      chainreaction: {
        name: '연쇄 반응',
        flavor: '블록 하나가 쓰러지면 벽 전체가 함께 갑니다.',
        describe: __TOY__
          ? () =>
              `폭발로 깨진 블록이 ${b('다시 폭발')}하며 피해는 감쇠하지 않습니다. 연쇄 한 번이면 충분합니다.`
          : () =>
              `폭발로 깨진 블록이 ${b('다시 폭발')}하며 피해는 연쇄 단계마다 이전의 ${b('60%')}로 감쇠합니다. 연쇄 한 번이면 충분합니다.`,
      },
      meltdown: {
        name: '멜트다운 코어',
        flavor: '냉각 시스템? 철거했습니다.',
        describe: () =>
          `폭발 범위 ${b('+60%')}, 그 자리에 2초간 ${b('불바다')}를 남깁니다(초당 공격력의 70% 피해).`,
      },
      void: {
        name: '공허 침식',
        flavor: '이곳의 공간은 좀 불안정합니다.',
        describe: (lv) =>
          `블록이나 BOSS 부위 파괴 시 ${b(pct(0.07 * lv))} 확률로 ${b('블랙홀')}이 찢어집니다: 공의 궤적을 휘게 하고 주변 블록과 BOSS 본체를 갈아버리며 끝에 파열합니다.`,
      },
      reaper: {
        name: '종언 선고',
        flavor: '수치는 어디까지나 제안입니다.',
        describe: (lv) =>
          `생명이 ${b(pct(0.06 * lv))} 미만인 블록을 ${b('즉시 정리')}합니다(보스 코어는 해당 없음).`,
      },
      poison: {
        name: '부식',
        flavor: '퍼센트 피해. 모든 방어를 무시합니다.',
        describe: (lv) =>
          `명중 시 ${b(pct(0.3 + 0.15 * lv))} 확률로 ${b('부식')} 부여: 매초 대상 최대 생명의 ${b(pct(0.04 * lv))}만큼 피해(보스에게는 10%로 감소), 3초 지속.`,
      },
      solar: {
        name: '프로미넌스',
        flavor: '공 하나하나가 작은 태양입니다.',
        describe: (lv) =>
          `공 주위에 ${b('코로나')}가 형성(범위 80)되어 매초 ${b(pct(0.45 * lv))} 공격력 피해를 줍니다.`,
      },
      orbital: {
        name: '오비탈 랜스',
        flavor: '궤도 지원이 자리에 도착했습니다.',
        describe: (lv) =>
          `4초마다 ${b(lv)}줄의 ${b('궤도 빔')}이 세로열을 관통. 열 안의 모든 적(블록과 BOSS 본체)이 공격력의 300% 피해를 입습니다.`,
      },
      timestop: {
        name: '시정 필드',
        flavor: '세계여, 멈춰라.',
        describe: (lv) =>
          `자동으로 ${b((2.5 + 0.5 * lv).toFixed(1))}초의 ${b('시간 정지')}: 적은 모두 멈추고 공의 피해는 ${b('×2')}. 끝난 뒤 20초 후 다시 발동.`,
      },
      mirror: {
        name: '미러 버스',
        flavor: '거울 속에서도 누군가 벽돌깨기를 하고 있습니다.',
        describe: (lv) => `각 공에 ${b('거울 유령 공')}이 붙어 ${b(pct(0.4 * lv))} 피해를 줍니다.`,
      },
      singularity: {
        name: '특이점',
        flavor: '이것은 가리는 입맛이 없습니다.',
        describe: () =>
          `${b('특이점')} 하나가 필드를 배회하며 지나가는 블록과 BOSS 본체를 갈아버립니다. 중심의 작은 원 안에서는 날아오는 탄도 삼킵니다.`,
      },
      phantom: {
        name: '팬텀 랜스',
        flavor: '길을 막는 것은 전부 장식입니다.',
        describe: () =>
          `관통 확률이 ${b('100%')}로 상승. 관통할 때마다 그 공의 피해 ${b('+25%')}(패들 접촉 시 리셋, 최대 +300%).`,
      },
      recursion: {
        name: '무한 분열',
        flavor: '분열의 분열의, 그 분열의……',
        describe: () =>
          `분열 확률 ${b('+30%')}, 그리고 ${b('자식 공도 분열할 수 있습니다')}. 이론상 끝이 없습니다.`,
      },
      overclock: {
        name: '오버클럭',
        flavor: '보증? 무슨 보증?',
        describe: () => `${b('오버드라이브')} 지속시간 ${b('×2')}, 그 동안 피해도 추가로 ${b('×2')}.`,
      },
      momentum: {
        name: '모멘텀',
        flavor: '튕길수록 무거워집니다.',
        describe: () => `공이 블록을 칠 때마다 피해 ${b('+12%')}(패들 접촉 시 리셋, 최대 ${b('+300%')}).`,
      },
      supernova: {
        name: '초신성',
        flavor: '별의 마지막 앙코르.',
        describe: () =>
          `폭발 범위 ${b('×2.6')}(멜트다운 범위 보너스 포함). 폭발마다 ${b('25%')} 확률로 ${b('초신성')}으로 승화—범위 ×3.5, 피해 ×3, 화면 전체를 밝힙니다.`,
      },
      eventhorizon: {
        name: '사상의 지평',
        flavor: '빛조차도 빠져나갈 수 없습니다.',
        describe: () => `블랙홀 범위와 지속 ${b('×2')}, 파열 피해 ${b('×3')}. 특이점 피해 ${b('×2')}.`,
      },
      absolutezero: {
        name: '절대영도',
        flavor: '분자마저도 생각을 멈췄습니다.',
        describe: () =>
          `빙결이 ${b('반드시 발동')}. 빙결된 블록이 깨질 때 ${b('빙폭')}을 일으킵니다(범위 130, 공격력의 120% 피해).`,
      },
      resonator: {
        name: '공명 코일',
        flavor: '어떤 힘이든 조금 더 오래.',
        describe: (lv) => `파워업 지속시간 ${b('+' + pct(0.35 * lv))}.`,
      },
      capacitor: {
        name: '커패시터',
        flavor: '조금만, 아주 조금만 더.',
        describe: (lv) => `오버드라이브 게이지 획득량 ${b('+' + pct(0.3 * lv))}.`,
      },
      recycler: {
        name: '재활용 프로토콜',
        flavor: '버릴 것은 아무것도 없다.',
        describe: (lv) => `크리스털 획득 ${b('+' + pct(0.4 * lv))}.`,
      },
      calibration: {
        name: '교정',
        flavor: '머리카락 만큼의 차이가 세상을 가른다.',
        describe: (lv) =>
          `퍼펙트 캐치 판정 범위 ${b('+' + pct(0.6 * lv))}, 퍼펙트 캐치 충전량 ${b('+' + pct(0.25 * lv))}.`,
      },
      antenna: {
        name: '증폭 안테나',
        flavor: '좋은 것은 먼저 당신을 찾아온다.',
        describe: (lv) => `캡슐이 더 자주 나옵니다: 출현 간격 ${b(pct(1 - 1 / (1 + 0.5 * lv)))} 단축.`,
      },
      adrenaline: {
        name: '아드레날린',
        flavor: '심박수 180.',
        describe: (lv) => `파워업 효과 중 피해 ${b('+' + pct(0.4 * lv))}, 공 속도 ${b('+' + pct(0.2 * lv))}.`,
      },
      trampoline: {
        name: '트램펄린',
        flavor: '바닥이 말합니다: 한 번 더.',
        describe: (lv) => `바닥에 떨어진 공은 로스트되기 전에 ${b('바닥에서 ' + lv + '회')} 튕겨 올라옵니다.`,
      },
      evade: {
        name: '회피 프로토콜',
        flavor: '스치고 지나갑니다.',
        describe: (lv) =>
          `피격 시 ${b(pct(0.2 * lv))} 확률로 ${b('회피')}: 실드를 잃지 않고 콤보도 유지됩니다.`,
      },
      slowfield: {
        name: '감속 장',
        flavor: '세상을 반 박자 늦게.',
        describe: (lv) => `벽의 침하 속도와 탄막 속도 ${b('−' + pct(0.15 * lv))}.`,
      },
      riposte: {
        name: '받아치기',
        flavor: '받은 것은 돌려주는 예의.',
        describe: (lv) =>
          `패들로 탄막을 막을 때 ${b('받아치기 충전')}을 1 소모해 막은 탄을 ${b('되받아친 공')}으로 되돌려 보냅니다(${b(pct(PARRY_DAMAGE))} 공격력 피해). 충전 상한 ${b(lv)}, ${PARRY_REFILL}초마다 1 회복.`,
      },
      weakline: {
        name: '약점 표선',
        flavor: '먼저 선을 읽는다.',
        describe: (lv) =>
          `${MARK_INTERVAL}초마다 가장 빽빽한 줄을 3초간 표시: 그 줄의 블록이 받는 피해 ${b('+' + pct(MARK_BONUS * lv))}. 블록이 없는 층에서는 가장 낮은 BOSS 부위를 대신 표시합니다.`,
      },
      laststand: {
        name: '배수의 진',
        flavor: '실드가 적을수록 무거워진다.',
        describe: (lv) =>
          `잃은 실드 1점당 피해 ${b('+' + pct(LAST_STAND_BONUS * lv))} (최대 ${b(LAST_STAND_CAP)}점까지 계산).`,
      },
      afterglow: {
        name: '여광',
        flavor: '잔불도 뜨겁습니다.',
        describe: () =>
          `오버드라이브가 끝날 때 ${b('화면 전체 충격파')}를 방출해 모든 적(블록과 BOSS 본체)에게 ${b('200%')} 공격력 피해를 줍니다.`,
      },
      thunderhead: {
        name: '뇌운',
        flavor: '머리 위에는 언제나 먹구름.',
        describe: (lv) =>
          `2.5초마다 경고선에 가장 가까운 블록이나 BOSS 본체에 낙뢰: ${b(pct(3 * lv))} 공격력 피해와 ${b('뇌쇄')}(${b(2 * lv)}회 도약).`,
      },
      plague: {
        name: '부식 확산',
        flavor: '하나가 부식되면 한 줄이 물든다.',
        describe: () =>
          `${b('부식')} 중인 블록이 깨지면 반경 ${b(110)} 안의 모든 블록과 BOSS 부위에 부식을 퍼뜨립니다.`,
      },
      wildfire: {
        name: '들불',
        flavor: '한번 붙으면 멈추지 않는다.',
        describe: () =>
          `${b('작열')} 중인 블록이 깨지면 반경 ${b(100)} 안의 모든 블록과 BOSS 부위에 불을 붙입니다.`,
      },
      prism: {
        name: '프리즘',
        flavor: '한 줄기가 들어가 세 줄기가 나온다.',
        describe: () =>
          `레이저 명중 시 좌우로 ${b('굴절')}해 양옆의 블록이나 BOSS 본체도 맞힙니다(${b('50%')} 공격력 피해).`,
      },
      rebound: {
        name: '운동 회수',
        flavor: '빌린 힘으로 충전까지.',
        describe: () =>
          `받아친 탄의 피해가 ${b(pct(PARRY_REBOUND_DAMAGE))} 공격력으로 오르고, 받아치기마다 ${b(pct(PARRY_REBOUND_ENERGY))}의 오버드라이브 에너지를 회수합니다.`,
      },
      pinpoint: {
        name: '핀포인트',
        flavor: '무너진 곳에서, 또 무너뜨린다.',
        describe: () =>
          `표선이 갱신될 때 가장 최근에 깨진 블록의 ${b('열')}도 함께 표시(행의 절반 보너스): 교차하는 블록은 추가로 ${b('×' + MARK_CROSS_MULT)}.`,
      },
      twinresonance: {
        name: '쌍공명',
        flavor: '캡슐 하나에 즐거움 두 배.',
        describe: () => `파워업을 얻으면 ${b('다른 무작위 파워업')}도 지속시간 50%로 함께 발동합니다.`,
      },
      criticalmass: {
        name: '임계 질량',
        flavor: '멈추지 않는 연쇄 반응.',
        describe: () =>
          `오버드라이브 중 블록 ${b(5)}개를 깨울 때마다 지속시간 ${b('0.5초')} 연장(최대 ${b('6초')}).`,
      },
      breakpoint: {
        name: '브레이크포인트',
        flavor: '하나만 남으면, 충분하다.',
        describe: () =>
          `실드가 정확히 1일 때: 피해 ${b('×' + BREAKPOINT_MULT)}, 오버드라이브 에너지 획득 ${b('×' + BREAKPOINT_OD_GAIN)}.`,
      },
      perpetuum: {
        name: '영구 기관',
        flavor: '에너지 보존 법칙? 들어본 적 없는데요.',
        describe: () =>
          `오버드라이브 중에는 ${b('파워업 남은 시간이 멈추고')} (각 파워업은 최대 ${b('두 배')}까지만 연장), 파워업 효과 중에는 오버드라이브 게이지 획득량이 ${b('×3')}.`,
      },
      sync: {
        name: '호흡 맞추기',
        flavor: '동료의 손을 조금 더 빠르게.',
        describe: (lv) => `동료 스킬 재사용 대기시간 ${b('−' + pct(0.12 * lv))}.`,
      },
      syncsurge: {
        name: '힘 합치기',
        flavor: '「가!」의 한마디를 기다린다.',
        describe: (lv) => `동료 스킬 피해량 ${b('+' + pct(0.25 * lv))}.`,
      },
      syncfield: {
        name: '무대 넓히기',
        flavor: '더 큰 무대, 더 밝은 빛.',
        describe: (lv) =>
          `동료 스킬 범위 ${b('+' + pct(0.18 * lv))}. 폭발·꽃밭·화살 파장, 노래와 검의 폭이 모두 넓어진다.`,
      },
    },
    buffs: {
      split: {
        name: '공 분열',
        desc: '날아가는 본체 공마다 2개의 분신(피해 70%)으로 분열합니다. 효과가 끝나면 분신도 사라집니다.',
      },
      giant: {
        name: '공 거대화',
        desc: '공 반지름 ×2.2, 피해 +60%.',
      },
      wide: {
        name: '패들 연장',
        desc: '패들 폭 ×1.8.',
      },
      laser: {
        name: '레이저 버스트',
        desc: '패들이 레이저를 3발 추가로 발사합니다.',
      },
      magnet: {
        name: '슈퍼 자석',
        desc: '강력한 자기장이 떨어지는 공과 파워업 캡슐을 패들로 끌어당깁니다.',
      },
      ghost: {
        name: '위상 통과',
        desc: '공이 블록을 통과하고 튕기지 않습니다. 통과할 때마다 피해 +20%(패들 접촉 시 리셋).',
      },
      homing: {
        name: '시커',
        desc: '패들에 닿을 때마다 강력한 유도 6회를 장전합니다.',
      },
      rage: {
        name: '레이지',
        desc: '피해 ×2.',
      },
      aegis: {
        name: '방어막',
        desc: '패들 아래에 방어막이 펼쳐져 모든 탄막을 막습니다.',
      },
      gold: {
        name: '크리스털 소나기',
        desc: '모든 블록이 크리스털을 떨어뜨리며 양도 2배가 됩니다.',
      },
      deadeye: {
        name: '약점 간파',
        desc: '치명타율 100%.',
      },
      blast: {
        name: '연쇄 폭발',
        desc: '블록을 깰 때마다 폭발이 일어납니다.',
      },
      storm: {
        name: '원소 폭풍',
        desc: '명중 시 작열·부식·뇌전을 부여하고 35% 확률로 빙결을 부여해 모든 원소 반응이 발동합니다.',
      },
      timestop: {
        name: '시간 정지',
        desc: '적은 모두 멈추고 공의 피해 ×2.',
      },
      turbo: {
        name: '터보',
        desc: '공 속도 +40%, 피해 +40%.',
      },
      overcharge: {
        name: '오버차지',
        desc: '오버드라이브 게이지를 즉시 가득 채웁니다.',
        short: '게이지 가득',
      },
      repair: {
        name: '긴급 수리',
        desc: '실드를 1 즉시 회복합니다.',
        short: '실드 +1',
      },
    },
    difficulty: {
      standard: {
        name: '표준',
        detail: ['스테이지는 원본 그대로'],
      },
      advanced: {
        name: '고급',
        detail: ['블록 내구도 +15%', '침하 속도 +20%', '추가 1줄'],
      },
      hard: {
        name: '어려움',
        detail: ['블록 내구도 +22%', '침하 속도 +25%', '추가 2줄', '패들 −5%', '탄막 +10%', '소멸 블록 4%'],
      },
      nightmare: {
        name: '악몽',
        detail: [
          '블록 내구도 +30%',
          '침하 속도 +45%',
          '추가 3줄',
          '패들 −10%',
          '공 속도 −4%',
          '탄막 +10%',
          '소멸 블록 7%',
        ],
      },
      abyss: {
        name: '심연',
        detail: [
          '블록 내구도 +50%',
          '침하 속도 +60%',
          '추가 4줄',
          '패들 −15%',
          '공 속도 −8%',
          '탄막 +40%',
          '소멸 블록 10%',
          '16초마다 남는 공 하나를 지움',
        ],
      },
    },
    starters: {
      starcore: {
        name: '에너지 별',
        desc: '블록을 깨면 충전이 빨라집니다. 충전한 별이 위로 블록을 관통합니다.',
      },
      crescent: {
        name: '빛의 곡선',
        desc: '양끝이 빛날 때 주 공을 받으면 빛이 퍼집니다. 옆으로 이동하며 받으면 두 줄기가 교차합니다.',
      },
      flarejet: {
        name: '화염 분출',
        desc: '부채꼴 불길을 움직여 블록을 맞히세요. 주 공을 받으면 다음 분출이 빨라집니다.',
      },
      tidejet: { name: '물기둥', desc: '주기적으로 솟는 물기둥으로 블록을 맞히고 주 공을 위로 가속하세요.' },
      coalesce: {
        name: '별의 합체',
        desc: '근처의 주 공이 합쳐집니다. 3회 맞히거나 시간이 지나면 분리되며 작은 공을 내보냅니다.',
      },
      blank: {
        name: '백지 슬레이트',
        desc: '업그레이드 없이 크리스털 60을 들고 출발. 어느 길을 갈지는 이후의 모든 선택이 결정합니다.',
      },
      barrage: {
        name: '배리지',
        desc: '멀티볼 Lv1 + 분열 프로토콜 Lv1. 화면의 공은 계속 불어납니다.',
      },
      battery: {
        name: '배터리',
        desc: '레이저 어레이 Lv1 + 하이파워 코어 Lv1. 패들이 스스로 발사합니다.',
      },
      element: {
        name: '엘리멘탈',
        desc: '작열 부여 Lv1 + 뇌격 부여 Lv1. 첫 스테이지부터 원소 반응 「과부하」가 발동 가능.',
      },
      bulwark: {
        name: '방벽',
        desc: '위상 실드 Lv1 + 와이드 필드 Lv1. 더 넓은 패들, 한 번 더의 기회.',
      },
      glacier: {
        name: '글래시어',
        desc: '극냉 부여 Lv1 + 위상 관통 Lv1. 얼리고, 그대로 관통합니다.',
      },
      chrono: {
        name: '크로노',
        desc: '감속 장 Lv1 + 교정 Lv1. 세계를 반 박자 느리게.',
      },
      critical: {
        name: '크리티컬',
        desc: '치명타 매트릭스 Lv1 + 교정 Lv1. 모든 튕김이 약점을 찾습니다.',
      },
      overdrive: {
        name: '오버드라이브',
        desc: '커패시터 Lv1 + 충전 리바운드 Lv1. 오버드라이브를 주력으로 키웁니다.',
      },
      stasis: {
        name: '스테이시스',
        desc: __TOY__
          ? '시정 필드 Lv1. 스페이스를 누르는 순간, 세계가 멈춥니다.'
          : '시정 필드 Lv1. 일정 시간마다 세계가 저절로 멈추고, 멈춘 동안 모든 피해가 두 배가 됩니다.',
      },
      melt: {
        name: '멜트',
        desc: '작열 부여 Lv1 + 극냉 부여 Lv1. 첫 스테이지부터 원소 반응 「융해」가 발동 가능.',
      },
      void: {
        name: '공허',
        desc: '공허 침식 Lv1, 크리스털 30 추가. 불안정한 공간이 당신의 유리함입니다.',
      },
      orbital: {
        name: '오비탈',
        desc: '오비탈 랜스 Lv1. 궤도 지원이 4초마다 한 열을 관통합니다.',
      },
      thunderhead: {
        name: '뇌운',
        desc: '뇌운 Lv1. 머리 위의 구름이 대신 쏩니다.',
      },
      volt: {
        name: '볼티지',
        desc: '뇌격 부여 Lv1 + 커패시터 Lv1. 번개와 오버드라이브가 함께 도착합니다.',
      },
      mirror: {
        name: '미러',
        desc: '미러 버스 Lv1. 모든 공이 그림자를 데리고 옵니다.',
      },
      superconduct: {
        name: '초전도',
        desc: '극냉 부여 Lv1 + 뇌격 부여 Lv1. 첫 스테이지부터 원소 반응 「초전도」가 발동 가능.',
      },
      venom: {
        name: '부식 폭발',
        desc: '부식 Lv1 + 작열 부여 Lv1. 첫 스테이지부터 원소 반응 「부식 폭발」가 발동 가능.',
      },
      wildcard: {
        name: '와일드카드',
        desc: '첫 스테이지 전에 커먼·레어 강화 중 2개를 직접 고른다. 자신만의 출발점을 스스로 만든다.',
      },
    },
    chapters: [
      {
        places: [
          '네온 블록',
          '데이터 고속로',
          '홀로그램 광장',
          '펄스 타워',
          '양자 역',
          '미러 타워',
          '전력 허브',
          '자정의 아케이드',
        ],
      },
      {
        places: ['용암 배관', '코로나 우물', '과부하로', '적철광 지대', '작열 회랑', '분화구', '재 저장조'],
      },
      {
        places: [
          '공허 회랑',
          '특이점 가장자리',
          '침묵의 바다',
          '틈 깊은 곳',
          '소멸의 땅',
          '영도 공간',
          '꿈의 잔해',
        ],
      },
      {
        places: [
          '등불 오르막',
          '달빛 돌계단',
          '단풍 산길',
          '풍령 나루',
          '이끼 낀 샛길',
          '옛길 깊은 곳',
          '밤단풍 고개',
        ],
      },
      {
        places: [
          '긴 돌계단',
          '백악의 탑',
          '바람 깎인 고지',
          '돌다리 옛길',
          '정적의 회랑',
          '석성 깊은 곳',
          '전망대',
        ],
      },
      {
        places: [
          '만발한 화길',
          '덩굴 회랑',
          '꿀 이슬 샘터',
          '풍령 화가',
          '꽃잎 계단',
          '유리 온실',
          '꽃심 깊은 곳',
        ],
      },
      {
        places: [
          '별자국 웅덩이',
          '보리밭 가장자리',
          '풍차 언덕',
          '떨어진 별 오솔길',
          '밤벌판 역',
          '유성 비탈',
          '떨어진 별의 땅',
        ],
      },
      {
        places: [
          '안개다리 산책로',
          '신호 등대',
          '뇌운 띠',
          '떠 있는 부두',
          '바람길 활공로',
          '정전기 평원',
          '항로의 끝',
        ],
      },
      {
        places: [
          '구름 위 하늘계단',
          '황금 앞뜰',
          '문기둥 회랑',
          '잔잔한 공중터',
          '빛의 장계단',
          '문 저편의 빛',
          '하늘 문 정문',
        ],
      },
      {
        places: [
          '가라앉은 빛 해구',
          '고요한 물 회랑',
          '심연 바닥 돌계단',
          '심해 샘터',
          '조류 지대',
          '등불 여울',
          '바다의 심장',
        ],
      },
      {
        places: [
          '시계탑 외곽',
          '톱니 회랑',
          '바람 정거장',
          '추의 수직굴',
          '피뢰 노대',
          '멈춘 기계실',
          '시계의 심장',
        ],
      },
    ],
    mutators: {
      gravity: {
        name: '중력 난류',
        desc: '공이 아래로 끌리는 힘을 받아 궤적이 호를 그립니다.',
      },
      rush: {
        name: '고압 프로토콜',
        desc: '벽의 침하 +50%. 공 속도 +25%, 피해 +25%.',
      },
      regen: {
        name: '재생 장갑',
        desc: '블록이 매초 체력의 2.5%를 회복. 상태이상으로 재생을 억제할 수 있습니다.',
      },
      stealth: {
        name: '광학 미채',
        desc: '블록의 40%가 투명 상태입니다. 맞혀야 모습을 드러냅니다.',
      },
      flak: {
        name: '포화 지대',
        desc: '터렛이 패들을 향해 탄막을 쏩니다. 패들로 요격하면 되고 바닥으로 넘어가면 실드를 잃습니다.',
      },
      gold: {
        name: '골드 러시',
        desc: '크리스털 낙하 ×2, 황금 블록이 대량 등장.',
      },
    },
    bosses: {
      warden: {
        name: '워든·영식',
        title: '네온 시티의 주시자',
      },
      solar: {
        name: '용양의 심장',
        title: '멈추지 않는 과부하로',
      },
      sovereign: {
        name: '보이드 소버린',
        title: '심연 끝의 왕좌',
      },
      moon: {
        name: '망월 등롱',
        title: '달빛 옛길의 야간 등불',
      },
      bastion: {
        name: '회령 파수꾼',
        title: '회령 석성을 지키는 파수꾼',
      },
      isles: {
        name: '별가루 열도',
        title: '깊은 하늘에 흩어진 외기둥',
      },
    },
    reactions: {
      melt: {
        name: '융해',
        recipe: '빙결 + 화염',
        desc: '빙결과 화염이 만난 순간 공격력의 120% 피해를 주고 빙결을 녹입니다.',
      },
      overload: {
        name: '과부하',
        recipe: '화염 + 뇌전',
        desc: '뇌전이 작열 중인 블록에 맞으면 폭발을 일으킵니다.',
      },
      superconduct: {
        name: '초전도',
        recipe: '빙결 + 뇌전',
        desc: '뇌전이 빙결 블록에 맞으면 뇌쇄가 2번 추가로 튀어 피해가 90%로 오르고 빙결을 퍼뜨립니다.',
      },
      venom: {
        name: '부식 폭발',
        recipe: '부식 + 화염',
        desc: '화염이 부식 중인 블록을 유폭시켜 넓은 범위의 폭발을 일으킵니다.',
      },
    },
    comboTiers: [
      '열이 오르는 중',
      '백열',
      '눈부심',
      '사나움',
      '신의 경지',
      '초월',
      '우주급',
      '특이',
      '이름붙일 수 없는 것',
    ],
    rarity: {
      common: '커먼',
      rare: '레어',
      epic: '에픽',
      legendary: '전설',
      mythic: '신화',
    },
    tags: {
      ball: '공',
      paddle: '패들',
      damage: '피해',
      fire: '화염',
      frost: '빙결',
      shock: '뇌전',
      poison: '부식',
      void: '공허',
      explosion: '폭발',
      laser: '레이저',
      time: '시공',
      greed: '탐욕',
      defense: '생존',
      overdrive: '오버드라이브',
      resonance: '공명',
      companion: '동료',
    },
  },
  shop: {
    title: '스타더스트 상점',
    sub: '스타더스트는 플레이로만 얻습니다. 프로토콜, 보급, 스킨으로 교환해 다음 시작을 바꿔보세요.',
    menuEntry: '스타더스트 상점',
    menuBadge: '교환 가능',
    giftBadge: '첫 판 보너스 +250',
    stardustLine: '✦ {n}',
    wishLine: '위시리스트 · {name}: {n} 남음',
    tabProtocols: '프로토콜',
    tabSupplies: '보급',

    tabCompanions: '동료',
    tabSkins: '스킨',
    tabProgress: '진행도',
    buy: '교환',
    owned: '보유',
    carried: '장착 중',
    carry: '장착',
    equip: '적용',
    equipped: '적용됨',
    unequip: '해제',
    preview: '미리보기',
    previewTitle: '효과 미리보기',
    previewClose: '닫기',
    wish: '위시리스트에 추가',
    wished: '위시리스트에서 제외',
    slots: '장착 {used}/{limit}',
    slotCost: '장착 슬롯 {n}개 사용',
    gateRuns: '누적 {n}판 달성 시 해금',
    gateClear: '캠페인 클리어 시 해금',
    loadoutTitle: '보유 보급',

    companion: {
      seats: '동료 자리 {used}/{limit}',
      gateCompanions: '동료 3명을 만나면 두 번째 자리 해금',
      unlockNote: '레벨 {n}을 클리어하면 데려갈 수 있습니다. 여기서 교환할 수도 있습니다.',
      cleared: '클리어로 합류',
      auto: '자동',
      manual: '수동',
      autoTip: '차면 스스로 쏩니다. 퍼펙트 캐치나 받아치기 순간을 잠시 기다립니다.',
      manualTip: '차면 당신 차례: E 키 또는 플레이 중 배지를 탭하세요. 패들 위치가 조준입니다.',
      moveLeft: '한 칸 앞으로',
      moveRight: '한 칸 뒤로',
      rule: '각 동료가 따로 충전하여 약 90초에 한 번씩 준비됩니다. 한 명의 차례가 다른 사람을 막지 않습니다.',
      self: '본인 상대로는 효과 절반',
    },
    headstartEyebrow: 'HEAD START · 개막 보급',
    wildcardEyebrow: 'WILDCARD · 나의 시작',
    secondWindSub: '세컨드 윈드 · 보호막 2 회복',
    earnedLine: '스타더스트 +{n}',
    earnedRun: '판 +{n}',
    earnedGift: '첫 판 보너스 +{n}',
    earnedFirstUse: '첫 선택 +{n}',
    earnedMilestone: '마일스톤 +{n}',
    earnedDaily: '데일리 임무 +{n}',
    earnedAchievements: '업적 +{n}',
    relicFound: '잔향 "{name}" 도감에 수록',
    earnedHalved: '오늘의 판 스타더스트가 상한에 도달했습니다. 초과분은 절반으로 지급됩니다',
    progressLine: '{n} / {total} 달성',
    progressNote:
      '마일스톤은 자동으로 정산됩니다. 첫 선택 보너스는 업그레이드를 처음 선택할 때 지급됩니다. 스타더스트는 판에서만 얻으며 이 기기에만 저장됩니다.',
    supply: {
      cache: { name: '크리스탈 상자', desc: '크리스털 +40을 들고 시작.' },
      precharge: { name: '사전 충전', desc: '매 스테이지 시작 시 오버드라이브가 절반.' },
      spare: { name: '예비 보호막', desc: '보호막 상한 +1.' },
      reroll: { name: '무료 리롤', desc: '매번의 삼択에서 첫 리롤이 무료.' },
      headstart: { name: '헤드 스타트', desc: '첫 스테이지 전에 업그레이드를 하나 더 선택.' },
      secondwind: { name: '재전개 코어', desc: '그 판에서 처음 보호막이 깨질 때 2 회복 (판당 1회).' },
      trial: '체험',
      trialOn: '체험 중',
    },
    skinGroup: { themes: '테마 세트', ball: '공 스킨', paddle: '패들 스킨', bg: '배경 테마' },
    skin: {
      classic: { name: '기본색', desc: '처음의 흰 공, 꾸밈 없음.' },
      startrail: { name: '성궤', desc: '차가운 백청색 꼬리, 밤하늘을 가르는 별처럼.' },
      molten: { name: '용금', desc: '금빛 주황 빛이 공을 감쌉니다.' },
      aurora: { name: '오로라', desc: '청보라 그러데이션 빛과 꼬리.' },
      deepspace: { name: '딥스페이스', desc: '짙은 푸른 빛 바탕에 밝은 은빛 핵.' },
      classicPaddle: { name: '기본 패들', desc: '초기의 차가운 흰 패들, 꾸밈 없음.' },
      emberfall: { name: '잔불', desc: '패들 스킨: 탄황빛 판면에 아직 식지 않은 온기.' },
      frostline: { name: '서리선', desc: '패들 스킨: 얼음빛 강철 판면, 서리처럼 차갑게.' },
      duskveil: { name: '황혼막', desc: '패들 스킨: 해질녘 보랏빛이 한 판에 내려앉습니다.' },
      neon: { name: '네온 회랑', desc: '배경 테마: 챕터마다 색을 네온으로 이동.' },
      sakura_paddle: {
        name: '벚꽃 부채',
        desc: '패들 테마: 분홍빛 부채면, 양끝에 벚꽃 부채살. 움직이면 꽃잎이 흩날려요.',
      },
      sakura_ball: {
        name: '벚꽃 코어',
        desc: '공 테마: 옅은 광륜을 두른 분홍빛 코어. 꼬리가 꽃잎되어 흩날려요.',
      },
      sakura_bg: {
        name: '밤벚꽃 정원',
        desc: '배경 테마: 달 아래 정원. 먼 산, 돌등롱, 작은 다리, 느긋하게 흩날리는 벚꽃.',
      },
      ocean_paddle: {
        name: '조수의 물살',
        desc: '패들 테마: 응집된 물의 기운. 양끝 물살이 말려 올라가고, 움직이면 거품이 피어올라요.',
      },
      ocean_ball: {
        name: '심해 수정',
        desc: '공 테마: 투명한 물막에 싸인 파란 수정. 거품 꼬리를 끌고 나아가요.',
      },
      ocean_bg: { name: '심해 유적', desc: '배경 테마: 내리쬐는 빛줄기 속 잠든 해저 고성, 산호, 해초.' },
      forest_paddle: {
        name: '푸른 잎 가지',
        desc: '패들 테마: 휘어진 자연 나뭇가지. 양옆에 잎, 한가운데 생명 보석.',
      },
      forest_ball: {
        name: '생명 보석',
        desc: '공 테마: 안에서 기운이 흐르는 초록 보석. 반딧불이 뒤따라와요.',
      },
      forest_bg: {
        name: '푸른 숲',
        desc: '배경 테마: 오래된 나무, 덩굴, 폭포. 나뭇잎 사이 햇살, 떠다니는 반딧불.',
      },
      wasteland_paddle: {
        name: '녹슨 강철 빔',
        desc: '패들 테마: 녹이 슨 강철 보드. 양 끝은 육각 너트, 가운데 톱니바퀴가 움직임에 따라 굴러가며 모래먼지를 일으켜요.',
      },
      wasteland_ball: {
        name: '기어 코어',
        desc: '공 테마: 새하얗게 달궈진 코어를 감싼 톱니 강철 링. 불똥을 흩뿌려요.',
      },
      wasteland_bg: {
        name: '황혼의 황무지',
        desc: '배경 테마: 석양과 바위 대지, 갈라진 땅. 전봇대가 이어지고 풍차가 천천히 돌아요.',
      },
      cloudsea_paddle: {
        name: '프리즘 날개',
        desc: '패들 테마: 투명한 얇은 날개가 패들 양옆으로 펼쳐져요. 공을 받으면 가볍게 퍼덕이며 무지개빛 작은 거품을 흩뿌려요.',
      },
      cloudsea_ball: {
        name: '금빛 고리 구슬',
        desc: '공 테마: 금빛 구슬 둘레에 가는 파란 링. 세 개의 작은 구슬이 주위를 돌고, 무지개빛 거품이 뒤따라와요.',
      },
      cloudsea_bg: {
        name: '운해의 유적',
        desc: '배경 테마: 구름 바다 위의 맑은 하늘. 흰 돌기둥이 구름 사이에 서 있고, 큰 나무가 빛을 향해 뻗으며 금빛 잎이 천천히 떨어져요.',
      },
      plume_paddle: {
        name: '하얀 날개',
        desc: '패들 테마: 가운데서 좌우로 펼쳐지는 하얀 날개. 깃털 끝은 연분홍이고, 공을 받으면 날개를 펼치며 깃털 몇 장을 흩날린다.',
      },
      plume_ball: {
        name: '둥근 수박',
        desc: '공 테마: 진한 초록 줄무늬의 둥근 수박이 부드럽게 빛나고, 뒤에 작은 깃털이 따라온다.',
      },
      plume_bg: {
        name: '여름 하늘',
        desc: '배경 테마: 작은 마을 위의 여름 하늘. 하얀 구름이 흐르고, 언덕의 큰 나무와 수박밭이 양옆에 서 있으며, 하얀 깃털이 계속 내려온다.',
      },

      valor_paddle: {
        name: '모서리 깎인 판',
        desc: '패들 테마: 네 모서리를 비스듬히 자른 아이보리색 판에 빨간 테두리. 가운데 민트색 마름모가 공을 받으면 밝게 커진다.',
      },
      valor_ball: {
        name: '마름모 링 코어',
        desc: '공 테마: 새하얀 코어를 빨간 마름모 링이 천천히 돌고, 뒤에 빨간 빛 알갱이를 흩뿌린다.',
      },
      valor_bg: {
        name: '남색 스테이지',
        desc: '배경 테마: 남색 스테이지와 비스듬한 빨간 판. 관중석 불빛이 깜박이고, 바닥 격자가 멀리 빨간 선까지 이어지며, 빛 줄기가 양옆을 스쳐 지나간다.',
      },
      gilded_paddle: {
        name: '금테 흑요석',
        desc: '패들 테마: 흑요석색 판에 금색 테두리, 대각 두 모서리를 비스듬히 자르고 가운데 진홍색 마름모 보석. 공을 받으면 금빛이 퍼진다.',
      },
      gilded_ball: {
        name: '금빛 마름모 코어',
        desc: '공 테마: 새하얀 코어를 금색 마름모 보석이 천천히 돌고, 바깥의 가는 진홍색 링은 반대로 돈다.',
      },
      gilded_bg: {
        name: '금빛 축제의 밤',
        desc: '배경 테마: 검정과 금색의 밤, 높은 곳에서 금빛 광선이 천천히 돈다. 왼쪽에 월계수 가지가 뻗고, 오른쪽에 금색 링 문양, 진홍색 융단에 금색 격자가 멀리 이어진다.',
      },
      neon_paddle: {
        name: '어긋난 이중 테두리',
        desc: '패들 테마: 검은 판의 왼쪽 끝은 청록, 오른쪽 끝은 마젠타. 화면이 어긋난 것처럼 양옆을 조금씩 밀어 놓고, 가운데 레몬색 꺾임선.',
      },
      neon_ball: {
        name: '픽셀 코어',
        desc: '공 테마: 마젠타와 청록 사각형 조각이 새하얀 코어를 엇박자로 돌고, 뒤에 마젠타 빛 알갱이를 흩뿌린다.',
      },
      neon_bg: {
        name: '네온 야간 도시',
        desc: '배경 테마: 네온 불빛의 밤 도시와 창문 불빛. 줄무늬 태양이 지평선으로 지고, 청록 격자가 멀리 마젠타 선까지 이어지며, 빛 띠가 가끔 어긋난다.',
      },
      twinfall_paddle: {
        name: '금빛 큰 가지',
        desc: '패들 테마: 푸른 테두리의 짙은 녹색 큰 가지. 가지 안을 금빛 맥이 흐르고, 흐르는 자리마다 싹이 켜지며, 공을 받으면 맥 전체가 빛난다.',
      },
      twinfall_ball: {
        name: '푸른 행성',
        desc: '공 테마: 짙푸른 바다에 흰 구름이 떠 있고, 대륙과 푸른 대기의 테두리가 보이며 천천히 돈다.',
      },
      twinfall_bg: {
        name: '두 별의 황혼',
        desc: '배경 테마: 지평선 양옆에서 다가오는 두 행성. 닿는 순간 별빛이 터지고 이음새는 금빛 붉은 강이 되며, 이어진 행성은 보랏빛 균열을 두른다. 거목과 흰 탑이 양옆에 선다.',
      },
      snowlight_paddle: {
        name: '민트 캔디',
        desc: '패들 테마: 빨강과 하양 빗줄무늬의 민트 캔디. 윗면에 눈이 한 줄 얹혀 있고, 공을 받으면 무늬가 살짝 밀리며 양 끝에 별빛이 켜진다.',
      },
      snowlight_ball: {
        name: '페퍼민트 사탕',
        desc: '공 테마: 하얀 민트 사탕 원판. 빨간 무늬가 가운데서 소용돌이치며 뻗어 나가고, 날아가며 천천히 돈다.',
      },
      snowlight_bg: {
        name: '오로라 설야',
        desc: '배경 테마: 오로라와 별빛이 밤하늘을 천천히 흐른다. 눈 덮인 능선 아래 숲 가장자리에 드문드문 불이 켜지고, 왼쪽에는 색색의 등을 단 전나무가, 오른쪽에는 리스가 살랑이며 걸려 있다.',
      },
    },
    theme: {
      buySet: '세트 교환',
      complete: '세트 완성',
      wear: '세트 적용',
      worn: '세트 적용됨',
      part: { paddle: '패들', ball: '공', bg: '배경' },
      sakura: {
        name: '벚꽃 판타지',
        desc: '분홍과 보라빛 밤벚꽃 정원. 벚꽃 부채, 벚꽃 코어, 그리고 보름달.',
      },
      ocean: { name: '심해 판타지', desc: '파랑과 청록빛 심해의 꿈. 조수의 물살, 심해 수정, 잠든 유적.' },
      forest: { name: '숲의 판타지', desc: '초록빛 치유의 숲. 푸른 잎 가지, 생명 보석, 빛 가득한 숲터.' },
      wasteland: {
        name: '녹슨 황무지',
        desc: '주황빛 황혼의 황무지. 녹슨 강철 빔, 기어 코어, 석양의 바위 대지.',
      },
      cloudsea: {
        name: '구름 위 고성',
        desc: '파랑과 금빛으로 빛나는 구름 위의 맑은 하늘. 프리즘 날개, 금빛 고리 구슬, 운해 위의 흰 돌 유적.',
      },
      plume: {
        name: '하늘이 내린 깃털',
        desc: '파랑과 하얀 여름 하늘. 하얀 날개, 둥근 수박, 언덕의 큰 나무. 하얀 깃털이 천천히 내려온다.',
      },

      valor: {
        name: '크림슨 아레나',
        desc: '남색 관중석과 비스듬한 빨간 판, 가는 아이보리색 선. 모서리 깎인 판, 마름모 링 코어, 천천히 깜박이는 관중석 불빛.',
      },
      gilded: {
        name: '도금의 밤',
        desc: '검정과 금, 진홍빛 축제의 밤. 금테 흑요석, 금빛 마름모 코어, 빛 속을 천천히 떠다니는 금빛 티끼.',
      },
      neon: {
        name: '어긋난 네온',
        desc: '프레임이 밀린 네온 야경. 어긋난 마젠타와 청록 두 빛깔의 테두리, 픽셀 코어, 도시의 창문 불빛과 줄무늬 태양.',
      },
      twinfall: {
        name: '두 세계의 황혼',
        desc: '황혼의 두 별: 거목과 흰 탑이 양옆에 서 있고, 두 푸른 행성이 닿는 순간 별빛이 터지며, 이어진 땅에 금빛 붉은 빛이 번진다.',
      },
      snowlight: {
        name: '눈 내리는 밤의 등불',
        desc: '오로라 아래 눈 오는 밤. 색색의 등을 단 전나무가 따뜻하게 빛나고, 소나무 리스에 방울이 달려 있으며, 눈 덮인 능선 아래 숲 가장자리에 드문드문 불이 켜진다. 눈송이가 천천히 내린다.',
      },
    },
    ms: {
      perfect: '첫 퍼펙트 캐치｜패들 정중앙으로 공을 받아내기',
      capsule: '첫 캡슐 획득｜캡슐은 패들로 받아야 합니다',
      overdrive: '첫 오버드라이브｜게이지가 차면 스페이스 또는 클릭',
      reaction: '첫 원소 반응｜두 원소를 갖추면 자동 해금',
      boss: '첫 BOSS 격파｜챕터 끝의 보스',
      flawless: '무피해 클리어｜한 스테이지를 한 번도 맞지 않고 클리어',
      swift: '속공 클리어｜20초 안에 한 스테이지 클리어',
      styles: '다른 빌드로｜네 가지 초기 프로토콜로 각각 캠페인 클리어',
      win1: '첫 승리｜아무 판이나 승리',
      win5: '점입가경｜누적 5판 승리',
      win15: '전노강자｜누적 15판 승리',
      'diff-standard': '표준 클리어｜표준 난이도로 캠페인 클리어',
      'diff-advanced': '진급 클리어｜진급 난이도로 캠페인 클리어',
      'diff-hard': '어려움 클리어｜어려움 난이도로 캠페인 클리어',
      'diff-nightmare': '악몽 클리어｜악몽 난이도로 캠페인 클리어',
      'diff-abyss': '심연 클리어｜심연 난이도로 캠페인 클리어',
      end10: '엔드리스 · 제 10 스테이지｜엔드리스에서 제 10 스테이지 도달',
      end15: '엔드리스 · 제 15 스테이지｜엔드리스에서 제 15 스테이지 도달',
      end20: '엔드리스 · 제 20 스테이지｜엔드리스에서 제 20 스테이지 도달',
      end30: '엔드리스 · 제 30 스테이지｜엔드리스에서 제 30 스테이지 도달',
      end50: '엔드리스 · 제 50 스테이지｜엔드리스에서 제 50 스테이지 도달',
      sw10: '연파 · 10번째 물결｜연파 모드에서 10번째 물결 도달',
      sw20: '연파 · 20번째 물결｜연파 모드에서 20번째 물결 도달',
      sw30: '연파 · 30번째 물결｜연파 모드에서 30번째 물결 도달',
      combo100: '콤보 100｜한 판에서 콤보 100 달성',
      combo300: '콤보 300｜한 판에서 콤보 300 달성',
      combo1000: '콤보 1000｜한 판에서 콤보 1000 달성',
      runs10: '10판 출격｜누적 10판 완료',
      runs30: '30판 출격｜누적 30판 완료',
      runs100: '100판 출격｜누적 100판 완료',
      runs300: '300판 출격｜누적 300판 완료',
      bricks1k: '파괴 1000｜누적 1000개의 블록 파괴',
      bricks10k: '파괴 10000｜누적 10000개의 블록 파괴',
      bricks100k: '파괴 100000｜누적 100000개의 블록 파괴',
    },
    daily: {
      kills: '블록 {n}개 파괴',
      perfects: '퍼펙트 캐치 {n}',
      overdrives: '오버드라이브 {n}회',
      reactions: '원소 반응 {n}회 발동',
      bosses: 'BOSS {n}마리 격파',
      flawless: '무피해 클리어 {n}회',
      swift: '속공 클리어 {n}회',
      runs: '{n}판 출격',
      win: '아무 난이도로 {n}판 승리',
      combo: '한 판에서 콤보 {n} 달성',
      casts: '동행자 기술 {n}회 사용',
    },
    achTitle: '업적',
    achMaxed: '전 단계 달성',
    achNext: '현재 {v} · 다음 단계 {at}',
    ach: {
      parryRun: '되받아치는 바람｜한 판에서 되받아친 횟수',
      blockRun: '흔들림 없는 방어｜한 판의 퍼펙트 블록 횟수',
      overdriveRun: '오버드라이브 맥박｜한 판에서 오버드라이브한 횟수',
      perfectRun: '빛을 잡는 손｜한 판의 퍼펙트 캐치 횟수',
      flawlessRun: '무결점｜한 판에서 무피해로 통과한 구역 수',
      bossRun: '연전연승｜한 판에서 쓰러뜨린 BOSS 수',
      bricks: '경계를 깨는 자｜누계로 깨부순 블록 수',
      reactions: '원소 학자｜누계 원소 반응 횟수',
      perfects: '빛의 수행｜누계 퍼펙트 캐치 횟수',
      bosses: '토벌 대장｜누계로 쓰러뜨린 BOSS 수',
      runs: '나룻배 단골｜누계 완료한 판 수',
      depth: '끝없는 강하｜엔드리스 최고 기록',
      swarmRun: '연파를 지켜라｜한 판의 연파 도달 물결 수',
      codex: '물상｜도감에서 발견한 강화 종류',
      collection: '소장 선반｜보유한 테마·보급·프로토콜 총수',
      companions: '동행자｜보유한 동료 수',
      alltier: '오단 정복｜모든 난이도로 캠페인 클리어',
    },
    dailyTitle: '오늘의 임무',
    dailyNote: '매일 3개의 임무가 갱신됩니다. 달성 시 자동 정산되며 다음 날 초기화됩니다.',
  },
};
