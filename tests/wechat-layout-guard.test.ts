/**
 * Layout guard: every screen, at phone and small-phone sizes, must fit inside its viewport —
 * no widget may extend past the right or bottom edge. This is the test the pause card
 * overhang was missing.
 */
import { describe, expect, it } from 'vitest';
import { defaultSave, type SaveData } from '../src/core/storage';
import { menuTree, type MenuActions } from '../src/ui/canvas/menu';
import { uniformMeasurer } from '../src/ui/canvas/text';
import { layoutWidget, type Widget } from '../src/ui/canvas/widgets';
import { historyTree } from '../src/wechat/screens/history';
import { starterTree } from '../src/wechat/screens/starter';
import { draftTree, type DraftModel } from '../src/wechat/screens/draft';
import { resultsTree } from '../src/wechat/screens/results';
import { settingsTree } from '../src/wechat/screens/settings';
import { shopTree } from '../src/wechat/screens/shop';
import { supplyMenu } from '../src/ui/supplyMenu';
import { pauseTree, supplyTree } from '../src/wechat/screens/pause';
import { cloudBoardTree } from '../src/wechat/screens/cloudboard';
import { arcadeTree } from '../src/wechat/screens/arcade';
import { researchTree } from '../src/wechat/screens/research';
import { UPGRADES } from '../src/game/upgrades/defs';
import { DRIVES, type Drive } from '../src/game/drives';
import { Session } from '../src/game/session';
import type { TrickPlay } from '../src/game/tricks';

const m = uniformMeasurer(0.5);

const PAUSE_ACTIONS = { resume(): void {}, settings(): void {}, abandon(): void {}, toggleLegend(): void {} };

let labPause: Parameters<typeof pauseTree>[1] | null = null;
/** The pause state of a run opened on a primary protocol: both of the lab's guides to show. */
function labPauseState(): Parameters<typeof pauseTree>[1] {
  if (labPause) return labPause;
  const session = new Session('campaign', 3, { starter: DRIVES[1]!, tricks: true });
  session.start();
  session.update(1.5);
  const world = session.world as unknown as {
    drive?: { def: Drive };
    tricks?: TrickPlay;
  };
  labPause = {
    openSupply() {},
    balance: '1234567',
    legendOpen: true,
    seed: 3,
    drive: { def: world.drive!.def, levels: { ...session.run.upgrades } },
    tricks: world.tricks ?? undefined,
  };
  return labPause;
}

const SIZES: [string, number, number][] = [
  ['phone', 420, 760],
  ['small', 360, 640],
];

const menuActions: MenuActions = {
  campaign(): void {},
  endless(): void {},
  daily(): void {},
  shop(): void {},
  tutorial(): void {},
  codex(): void {},
  history(): void {},
  cloud(): void {},
  club(): void {},
  settings(): void {},
  changelog(): void {},
  research(): void {},
  arcade(): void {},
  missions(): void {},
};

const save: SaveData = defaultSave();
save.economy.stardust = 420;
save.economy.lifetime = 420;
save.economy.wishlist = 'orbital';
save.economy.skins = ['sakura_paddle', 'sakura_ball', 'sakura_bg', 'startrail'];
save.economy.skinPaddle = 'sakura_paddle';
save.economy.skinBall = 'sakura_ball';
save.economy.skinBg = 'sakura_bg';
save.records.bestCampaign = 12;
save.records.runs = 30;
const longName = UPGRADES[0] ?? UPGRADES[1]!;

// A save that has played the build lab: a star earned and worn, a clear, a tracked path.
const labSave: SaveData = defaultSave();
labSave.records.research.stars = ['recursion', 'supernova'];
labSave.records.research.equipped = ['supernova'];
labSave.records.research.bestMs = { recursion: 18400 };
labSave.records.research.tracked = 'rebound';
labSave.records.research.peaks = { split: 1, explosive: 1, blastcore: 2 };
labSave.records.research.fusionBest = { network: 40200 };

const draft: DraftModel = {
  openSupply() {},
  intro: false,
  code: '2-3',
  options: [longName, UPGRADES[5] ?? longName, UPGRADES[9] ?? longName].filter(Boolean),
  levels: [0, 2, 5],
  crystals: 85,
  rerollCost: 63,
  pins: [],
  pinCost: 20,
  skipReward: 20,
  banCosts: [30, 30, 30],
  armedBan: null,
  build: [{ id: (UPGRADES[0] ?? longName).id, level: 2 }],
  armedDiscard: null,
  buildOpen: false,
};

function screens(width: number, height: number): [string, Widget][] {
  const session = new Session('endless', 42, { level: 199 });
  session.world.state = 'cleared';
  session.update(0);
  return [
    [
      'menu',
      menuTree(
        menuActions,
        {
          recordsText: '闯关最深 12 · 最高分 700,000',
          stardustText: '✦ 420',
          wishText: '心愿 轨道打击 · 还差 60',
          badgeText: '可兑换',
          dailyBadge: null,
          seasonText: '赛季2026-12 · 余30天',
          showClub: false,
          // The build lab's launch row and the missions shortcut, as the shell ships them.
          research: {
            title: '流派研究 · 递归分裂',
            line: '追踪中 · 下一步 · 分裂 Lv2 · 1/3',
            sigil: 'recursion',
            color: 0x58edff,
            mark: '◇',
            ring: true,
          },
          arcadeCount: '★ 2/6  ›',
          missionsText: '今日任务  1/3  ›',
        },
        width,
        height,
      ),
    ],
    [
      'research',
      researchTree(
        labSave,
        { selected: 'recursion', result: { id: 'recursion', won: true, star: true, value: 17, timeMs: 15000, record: true } },
        {
          back(): void {},
          select(): void {},
          toggleTrack(): void {},
          start(): void {},
          choose(): void {},
          visitArcade(): void {},
        },
        width,
        height,
        m,
      ),
    ],
    [
      'arcade',
      arcadeTree(
        labSave,
        { selected: 'network', result: null },
        { back(): void {}, select(): void {}, setGroup(): void {}, study(): void {}, equip(): void {}, start(): void {} },
        width,
        height,
        m,
      ),
    ],
    [
      'starter',
      starterTree(
        save,
        { mode: 'campaign', difficulty: 'standard', speed: 'normal', autoOverdrive: false, sort: 'default' },
        {
          back(): void {},
          setDifficulty(): void {},
          toggleSpeed(): void {},
          toggleAutoOverdrive(): void {},
          setSort(): void {},
          toggleLoadout(): void {},
          toggleParty(): void {},
          setCompanionAuto(): void {},
          moveParty(): void {},
          start(): void {},
        },
        width,
        height,
        m,
      ),
    ],
    [
      'history',
      historyTree(save, { tab: 'campaign' }, { back(): void {}, setTab(): void {} }, width, height, m),
    ],
    [
      'draft',
      draftTree(
        draft,
        {
          pick(): void {},
          reroll(): void {},
          skip(): void {},
          banArm(): void {},
          ban(): void {},
          pinToggle(): void {},
          discardArm(): void {},
          discard(): void {},
          toggleBuild(): void {},
        },
        width,
        height,
        m,
      ),
    ],
    [
      'results',
      resultsTree(
        {
          won: false,
          record: {
            mode: 'endless',
            difficulty: 'standard',
            score: 144129,
            level: 46,
            code: '1-4',
            name: '赤铁矿带',
            combo: 130,
            damage: 12600,
            kills: 1670,
            time: 213,
            won: false,
            date: 1,
            seed: 1,
            build: {},
          },
          fresh: ['score'],
          rank: { rank: 1, total: 43 },
          payout: {
            achievements: 0,
            earned: 38,
            runPaid: 38,
            halved: false,
            gift: 0,
            firstUse: 195,
            milestones: 0,
            milestoneCount: 0,
            missions: 0,
            total: 233,
          },
          uploadLine: null,
          uploadOk: false,
          build: [
            { id: 'laser', level: 2 },
            { id: 'multiball', level: 1 },
            { id: 'recycler', level: 3 },
          ],
        },
        { retry(): void {}, menu(): void {}, history(): void {}, cloud(): void {} },
        width,
        height,
        m,
      ),
    ],
    [
      'settings',
      settingsTree(
        save,
        { picker: null },
        {
          back(): void {},
          update(): void {},
          setLanguage(): void {},
          setPicker(): void {},
          editSeed(): void {},
        },
        null,
        width,
        height,
        m,
      ),
    ],
    [
      'shop',
      shopTree(
        save,
        { tab: 'skins' },
        {
          back(): void {},
          setTab(): void {},
          buyProtocol(): void {},
          buySupply(): void {},
          buyCompanion(): void {},
          toggleParty(): void {},
          buySkin(): void {},
          buyTheme(): void {},
          equipSkin(): void {},
          equipTheme(): void {},
          toggleWishlist(): void {},
          toggleLoadout(): void {},
          setTrial(): void {},
        },
        width,
        height,
        m,
      ),
    ],
    [
      'draft supplies',
      supplyTree(supplyMenu(session), () => {}, () => {}, '', width, height, m),
    ],
    [
      'pause',
      pauseTree(
        { resume(): void {}, settings(): void {}, abandon(): void {}, toggleLegend(): void {} },
        { legendOpen: false, seed: 1 },
        width,
        height,
        m,
      ),
    ],
    // The pause of a run opened on a primary protocol: its guide and the 花式 guide lead the
    // body, over the colour legend unfolded — the tallest the screen ever stands.
    ['pause with the lab guides', pauseTree(PAUSE_ACTIONS, labPauseState(), width, height, m)],
    [
      'cloud',
      cloudBoardTree(
        {
          nickname: '碎界玩家',
          note: { text: '云端通道正常', tone: 'ok' as const },
          footLine: null,
          tabs: [
            { scoreboardId: 'all-time', name: '总榜' },
            { scoreboardId: 'weekly', name: '本周' },
            { scoreboardId: 'daily', name: '今日' },
            { scoreboardId: 'mode-endless', name: '无尽榜' },
            { scoreboardId: 'mode-campaign', name: '战役榜' },
            { scoreboardId: 'diff-abyss', name: '深渊榜' },
          ],
        },
        {
          tab: 'all-time',
          loaded: { 'all-time': true },
          views: {
            'all-time': [
              { rank: 1, nickname: '阿碎', score: 5_000_000, streak: 99 },
              { rank: 2, nickname: 'guest_7', score: 1200, streak: 0 },
            ],
          },
        },
        { back(): void {}, setTab(): void {}, rename(): void {} },
        width,
        height,
        m,
      ),
    ],
  ];
}

/**
 * Overflow beyond the viewport, as a readable list of offenders (empty = fits). Content below a
 * scroll region's fold is *meant* to exceed the screen — that is what scrolling is — so inside a
 * scroll only horizontal overflow counts, plus the scroll frame itself must fit.
 */
function overflows(root: Widget, width: number, height: number): string[] {
  const bad: string[] = [];
  const walk = (w: Widget, path: string, inScroll: boolean, inSideScroll = false): void => {
    // A sideways strip's children run past its edge by design too.
    if (!inSideScroll && w.x + w.w > width + 0.5) {
      bad.push(`${path}:${w.kind} right=${Math.round(w.x + w.w)}>${width}`);
    }
    if (!inScroll && w.y + w.h > height + 0.5) {
      bad.push(`${path}:${w.kind} bottom=${Math.round(w.y + w.h)}>${height}`);
    }
    if (w.kind === 'panel' || w.kind === 'row') {
      w.children.forEach((c, i) => walk(c, `${path}/${i}`, inScroll, inSideScroll));
    }
    if (w.kind === 'scroll') {
      if (w.y + w.h > height + 0.5) {
        bad.push(`${path}:${w.kind} bottom=${Math.round(w.y + w.h)}>${height}`);
      }
      if (w.x + w.w > width + 0.5) bad.push(`${path}:${w.kind} right=${Math.round(w.x + w.w)}>${width}`);
      walk(w.child, `${path}/s`, true, inSideScroll || w.axis === 'x');
    }
  };
  walk(root, 'root', false);
  return bad;
}

describe('layout guard: every screen fits its viewport', () => {
  for (const [sizeName, width, height] of SIZES) {
    for (const [name, tree] of screens(width, height)) {
      it(`${name} fits ${sizeName} ${width}x${height}`, () => {
        layoutWidget(tree, 0, 0, width, m);
        const bad = overflows(tree, width, height);
        expect(bad, bad.join(' | ')).toEqual([]);
      });
    }
  }
});
