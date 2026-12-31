/**
 * The WeChat mini-game entry (`game.js` after the build).
 *
 * The shell this port grows from: screen canvas (WebGL) + offscreen 2D canvas for the UI, the
 * touch bridge, and a small in-shell screen router over the canvas-rendered screens. The save is
 * loaded once through `core/storage` (which routes to `wx` storage under `__WECHAT__`), and every
 * navigation rebuilds the active screen's tree from it — the data-rebuild discipline the DOM UI
 * also follows. The game world (Renderer/Session) joins this same rAF once the gameplay screens
 * are ported; the starter screen's `start` action is the seam where it plugs in.
 *
 * Coordinates: the UI surface works in logical px (`windowWidth × windowHeight`), the canvases
 * are sized in physical px (`× pixelRatio`, capped at 2 like the preview), and the 2D context's
 * transform bridges the two.
 */

import { CanvasUi } from '../ui/canvas/root';
import { GLITCH_PERIOD, glitchAt, glitchKey, menuTree, type MenuActions } from '../ui/canvas/menu';
import type { GlitchFrame } from '../ui/canvas/widgets';
import { CanvasSurface, type Surface } from '../ui/canvas/surface';
import { DEFAULT_THEME } from '../ui/canvas/theme';
import { GL } from '../render/gl';
import { loadSave, storeSave, type SaveData, type Settings } from '../core/storage';
import { setLang, t, type Lang } from '../core/i18n';
import { companionSkillName } from '../i18n/content';
import type { CompanionSkillKind } from '../game/companions';
import { AudioDirector } from '../audio/director';
import { isLighter, QualityGovernor, tierOf, type Tier } from '../render/governor';
import { challengeDue, dailySeed } from '../game/daily';
import { dayKey } from '../game/economy/coins';

import { PROTOCOLS, SUPPLY_MAP, isSupplyId, slotLimit, supplyCost } from '../game/economy/catalog';
import { STARTERS, type Starter, type StarterSortId } from '../game/starters';
import { RNG, randomSeed } from '../core/rng';
import { UPGRADES } from '../game/upgrades/defs';
import { demoLevel, demoStarter } from '../game/attract';
import { settleFinishedRun } from '../game/finish';
import { buildCause, diagnosticText } from '../ui/causeText';
import { advanceSeason } from '../game/season';
import { clearCheckpoint, loadCheckpoint } from '../game/checkpoint';
import { APP_VERSION } from '../core/version';
import type { DifficultyId } from '../game/difficulty';
import type { RunMode } from '../game/run';
import { WeChatChannel } from '../net/wechatchannel';
import type { BoardInfo } from '../net/cheddaboards';
import { formatNumber } from '../core/math';
import { FANOUT_BOARDS } from '../net/cloud';
import { buildMenuModel } from './menumodel';
import { openGameClub } from './gameclub';
import { cloudBoardTree, type CloudBoardState, type CloudTone } from './screens/cloudboard';
import { codexTree, type CodexTab } from './screens/codex';
import { changelogTree, changelogUnseen } from './screens/changelog';
import { shopTree, type ShopTab } from './screens/shop';
import {
  buyCompanion,
  buyProtocol,
  buySkin,
  buySupply,
  buyTheme,
  equipSkin,
  equipTheme,
  moveParty,
  setCompanionAuto,
  setCompanionSkill,
  setTrialSupply,
  toggleLoadout,
  toggleParty,
  toggleWishlist,
} from './shopactions';
import { tutorialTree } from './screens/tutorial';
import { draftTree, type FocusMark } from './screens/draft';
import { arcadeTree, type ArcadeActions } from './screens/arcade';
import { researchTree, type ResearchActions } from './screens/research';
import { equipSkill, toggleTrack } from './labactions';
import { arcadeLabel, groupDefault, labLinkOf, researchPreview, trialLabel } from './researchmodel';
import { historyTree, type HistoryState } from './screens/history';
import { supplyMenu } from '../ui/supplyMenu';
import { pauseTree, supplyTree, type PauseActions } from './screens/pause';
import { resultsTree, type ResultsModel } from './screens/results';
import { settingsTree, type SettingsPerf, type SettingsPicker } from './screens/settings';
import { starterTree } from './screens/starter';
import { resumeTree } from './screens/resume';
import { WorldBinding } from './world';
import { ensureImageShim } from './image';
import {
  companionDockRects,
  drawHud,
  FLASH_MS,
  hudSignature,
  pauseButtonRect,
  statsPillRect,
  type HudExtras,
} from './hud';
import { loadBossPortrait, type Portrait } from './portrait';
import { bossCodexEntries } from '../game/bossCodex';
import { UITextureLayer } from './uitexture';
import { FrameTimes } from '../core/frametimes';
import { NICKNAME_MAX, NICKNAME_MIN } from '../net/nickname';
import { pathById, rotationAt, suggestPath, trialOpen, type PathId } from '../game/research';
import { ArcadeRun, arcadeConfig, arcadeOpen, type ArcadeId, type ArcadeResult } from '../game/arcade';
import { TRIALS, Trial, trialConfig, type TrialResult } from '../game/trials';
import type { TrainingConfig } from '../game/training';
import { DRIVES } from '../game/drives';
import { completesFusion, FUSIONS, TRICK_COLORS, type FusionId, type TrickKind } from '../game/fusion';
import { starterName, upgradeNameById } from '../i18n/content';
import type { Session } from '../game/session';

const DPR_CAP = 2;
/** A banner deadline that never comes: the plate waits for play to resume (see `releaseHeldBanner`). */
const HELD = Number.POSITIVE_INFINITY;
/** The research screen's first path, before any selection (the DOM `ResearchPanel.selected`). */
const PATHS_FIRST = 'recursion';

/** The screens the shell can show so far. Remaining screens join as they are ported. */
type ShellScreen =
  | { kind: 'menu' }
  | {
      kind: 'starter';
      mode: RunMode;
      difficulty: DifficultyId;
      speed: 'normal' | 'double' | 'triple';
      autoOverdrive: boolean;
      sort: StarterSortId;
    }
  | ({ kind: 'history' } & HistoryState)
  | { kind: 'run' }
  | { kind: 'pause' }
  | { kind: 'draft' }
  | { kind: 'results' }
  | { kind: 'settings'; picker: SettingsPicker | null }
  | { kind: 'codex'; tab: CodexTab }
  | { kind: 'shop'; tab: ShopTab }
  | { kind: 'tutorial'; page: number }
  | { kind: 'resume'; level: number }
  | { kind: 'changelog' }
  | ({ kind: 'cloud' } & CloudBoardState)
  | { kind: 'research'; selected: PathId; result: TrialResult | null }
  | { kind: 'arcade'; selected: ArcadeId; result: ArcadeResult | null };

function boot(): void {
  // The bosses' art loaders speak DOM `Image`; the runtime needs the wx shim before any run.
  ensureImageShim();
  const sys = wx.getSystemInfoSync();
  const dpr = Math.min(DPR_CAP, sys.pixelRatio);
  const width = sys.windowWidth;
  const height = sys.windowHeight;
  // 刘海/状态栏安全区：所有顶部 UI 下移，避免 iPhone 刘海遮挡（无刘海设备为 0）。
  const safe = (sys as { safeArea?: { top?: number } }).safeArea;
  const safeTop = Math.max(0, Math.min(120, Math.round(safe?.top ?? 0)));
  const uiH = height - safeTop;
  const save: SaveData = loadSave();
  // A season that ended while the game was closed settles before anything reads the wallet —
  // the menu banner quotes the payout the first time the menu shows (the DOM boot's same rule).
  if (advanceSeason(save.economy, new Date())) storeSave(save);

  // First createCanvas = the on-screen canvas; second = offscreen, for the 2D UI.
  const screen = wx.createCanvas();
  screen.width = Math.round(width * dpr);
  screen.height = Math.round(height * dpr);
  const wrap = new GL(screen);

  const uiCanvas = wx.createCanvas();
  uiCanvas.width = screen.width;
  uiCanvas.height = screen.height;
  const ctx = uiCanvas.getContext('2d');
  if (!ctx) throw new Error('2D context is not available');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // A non-null alias in this scope: TS does not carry the narrowing into `frame`'s closure.
  const hudCtx: CanvasRenderingContext2D = ctx;

  const surface = new CanvasSurface(ctx, width, height, DEFAULT_THEME.font);
  const ui = new CanvasUi({ surface, theme: DEFAULT_THEME, topInset: safeTop });
  const layer = new UITextureLayer(wrap, uiCanvas);
  // The audio stack: synthesized BGM and SFX through WeChat's WebAudio shim or the browser's
  // AudioContext (see `audio/page.ts`). Silent until the first touch unlocks it.
  const audio = new AudioDirector();
  audio.setVolumes(save.settings.music, save.settings.sfx);

  let current: ShellScreen = { kind: 'menu' };
  /** The live run, when one is on the screen. The shell owns the rAF it advances in. */
  let world: WorldBinding | null = null;
  let lastTime = 0;
  /** Seconds of frame time rendered so far — the shaders' clock (never the platform's epoch). */
  let clock = 0;
  /** The last scored run's choices, for the results screen's retry. */
  let lastRun: { mode: RunMode; starter: Starter; difficulty: DifficultyId } | null = null;
  /** True while the live run is the daily challenge (「每日挑战」); its finish burns the day's gate. */
  let dailyRun = false;
  let resultsModel: ResultsModel | null = null;
  /** True while a board is open on top of the results screen; its back button returns there. */
  let resultsReturn = false;
  /** Where the settings screen hands back to: the pause it was opened from, or the menu (the DOM `returnTo`). */
  let settingsReturn: 'menu' | 'pause' = 'menu';
  /** The pause screen's colour guide, folded on every pause (the DOM `details.legend`). */
  let pauseGuideOpen = false;
  let pauseLegendOpen = false;
  /**
   * Seconds of play left before a preset run (a 流派试炼 or a 融合场 stage in flight) folds home
   * to its own record — the DOM `trainingTimer`; -1 while no preset is folding.
   */
  let presetTimer = -1;
  /** The 流派研究 screen's standing selection and last result (the DOM `ResearchPanel`'s own). */
  let researchSelected: PathId = PATHS_FIRST;
  let researchResult: TrialResult | null = null;
  /** Where the 流派研究 screen's back hands to: the results it opened over, else the menu. */
  let researchReturn: 'menu' | 'results' = 'menu';
  /** True while the 融合场 opened off the 流派研究 screen: its back returns there. */
  let arcadeFromResearch = false;
  let arcadeSelected: ArcadeId = 'network';
  /** The path the results screen's lab link routes to, for the research screen it opens. */
  let resultsPath: PathId | null = null;
  /** Frame times of the whole session, behind the settings readout (the DOM `App.frameTimes`). */
  const frameTimes = new FrameTimes();
  // The quality governor (the DOM `App`'s port): start where the player asked, unless this
  // device has already proven that is too much — the learned step rides the save.
  const wantedTier = tierOf(save.settings.quality);
  const learnedTier = save.device;
  const governor = new QualityGovernor(
    wantedTier,
    learnedTier && isLighter(learnedTier, wantedTier) ? learnedTier : wantedTier,
  );
  /** The binding options' quality half, read fresh at every world construction. */
  const qualityOpts = (): { quality: Tier['quality']; scale: number } => ({
    quality: governor.current.quality,
    scale: governor.current.scale,
  });
  let perfTickAt = 0;
  /** The HUD's fold state and cast banner — the shell's half of {@link HudExtras}. */
  let statsOpen = false;
  let banner: { title: string; sub: string; color: number } | null = null;
  let bannerUntil = 0;
  /** The last rename's outcome on the cloud board, shown until the board is next opened. */
  let cloudMessage: { text: string; tone: CloudTone } | null = null;
  /**
   * The board's helper line, the DOM `CloudPanel.refreshNotes`: the last rename's outcome, else
   * the channel's standing — no name yet, a name waiting for its first score, or the current one.
   */
  const cloudNote = (): { text: string; tone: CloudTone } => {
    if (cloudMessage) return cloudMessage;
    if (cloud.nickname === '') return { text: t('cloud.noNickname', { min: NICKNAME_MIN, max: NICKNAME_MAX }), tone: 'info' };
    if (cloud.nicknamePending) return { text: t('cloud.pendingNickname', { name: cloud.nickname }), tone: 'info' };
    return { text: t('cloud.currentNickname', { name: cloud.nickname }), tone: 'ok' };
  };
  /** Boss portraits, rendered once per session: absent = loading, null = failed. */
  const art: Record<string, Portrait | null> = {};
  /** The cast ceremony's cut-in; the shell times it on real time like the banner. */
  let flash: { id: string; color: number } | null = null;
  let flashUntil = 0;
  // The casts waiting for the stage (back-to-back casts queue instead of overwriting): several
  // can land inside the same beat — a momentum window throws the whole party — and each cut-in
  // used to overwrite the last one on the spot, so the hand-thrown cast's face never showed.
  const castQueue: { id: string; color: number; line: { title: string; sub: string; color: number } }[] = [];
  const startCastCeremony = (
    id: string,
    color: number,
    line: { title: string; sub: string; color: number },
  ): void => {
    banner = line;
    bannerUntil = Date.now() + 1100;
    flash = { id, color };
    flashUntil = Date.now() + FLASH_MS;
    ensureArt(id); // a party portrait missed at preload still lands mid-flash
  };
  /** Hands the ceremony's stage to the next queued cast, or clears it when none waits. */
  const stepCastCeremony = (): void => {
    const next = castQueue.shift();
    if (!next) {
      flash = null;
      return;
    }
    startCastCeremony(next.id, next.color, next.line);
  };
  /** The line a character boss last spoke; a NEW key lights the banner plate again. */
  let lastCharLine: string | null = null;
  // The WeChat cloud channel, this package's own leaderboard backend. In the browser harness
  // `wx.cloud` is absent and every submit resolves to the offline wording — which is exactly
  // the degradation a dead network gets on device.
  const cloud = new WeChatChannel();

  // ── the scene behind the menus ──
  // The DOM title keeps a bot-driven show playing behind every menu screen (`App.createDemo`),
  // dimmed by the `.screen` veil; the menu without it is a flat page, which read as broken next
  // to the web build. The same demo runs here, and the veil is painted into the UI texture so
  // the composite is scene → veil → widgets, exactly the DOM's stacking.
  /** The attract-mode run under the menu family; null only before its first frame. */
  let demo: WorldBinding | null = null;
  /** Seconds until the demo picks a card or is replaced (negative when idle), on the DOM's clocks. */
  let demoTimer = -1;
  /** The glitch frame the menu hero was last drawn with; null before the first draw. */
  let glitchSeen: string | null = null;
  /** Whether the UI currently composites over a scene (veil on) or fills the page (veil off). */
  let veiled = false;
  const createDemo = (): WorldBinding =>
    new WorldBinding(
      screen,
      save,
      'endless',
      demoStarter(new RNG(randomSeed())),
      save.settings.difficulty,
      width,
      height,
      dpr,
      {
        onDraft: (): void => {
          demoTimer = 0.6;
        },
        onEnding: (): void => {
          demoTimer = 2.2;
        },
      },
      { bot: true, level: demoLevel(new RNG(randomSeed())), demo: true, ...qualityOpts() },
      audio,
    );
  /** The DOM `App.tick`'s demo half: a draft or an ending restarts the show after a short beat. */
  const demoTick = (dt: number): void => {
    if (!demo) return;
    if (demo.session.phase !== 'playing') {
      if (demoTimer < 0) demoTimer = 2.2;
      else if ((demoTimer -= dt) <= 0) {
        demoTimer = -1;
        demo?.dispose();
        demo = createDemo();
      }
    } else if (demoTimer >= 0 && (demoTimer -= dt) <= 0) {
      demoTimer = -1;
      demo.session.autoPick();
    }
  };
  /**
   * The touch `.screen`'s veil: `radial-gradient(120% 95% at 50% 42%, rgb(5 6 15 / 0.74),
   * rgb(5 6 15 / 0.95))`. Canvas radial gradients are circles, so the ellipse is drawn under a
   * y-scale. Repainted only when the UI redraws — it lives in the UI texture.
   */
  const veil = (_s: Surface): void => {
    const cx = width * 0.5;
    const cy = height * 0.42;
    const rx = width * 1.2;
    const ry = height * 0.95;
    const ctx = hudCtx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0, 'rgba(5, 6, 15, 0.74)');
    grad.addColorStop(1, 'rgba(5, 6, 15, 0.95)');
    ctx.fillStyle = grad;
    ctx.fillRect(-cx, (-cy * rx) / ry, width, (height * rx) / ry);
    ctx.restore();
  };

  let supplyReceipt: string | null = null;
  const openSupply = (): void => {
    supplyReceipt = '';
    rebuild();
  };
  const rebuild = (): void => {
    if (supplyReceipt !== null && world && (current.kind === 'pause' || current.kind === 'draft')) {
      ui.setTree(supplyTree(supplyMenu(world.session), () => {
        supplyReceipt = null;
        rebuild();
      }, (text) => {
        supplyReceipt = text;
        rebuild();
      }, supplyReceipt, width, uiH, surface));
      return;
    }
    supplyReceipt = null;
    if (current.kind === 'menu') {
      const frame: GlitchFrame | null = glitchAt(clock / GLITCH_PERIOD);
      glitchSeen = glitchKey(frame);
      ui.setTree(menuTree(menuActions, buildMenuModel(save), width, uiH, surface, frame));
    } else if (current.kind === 'starter') {
      ui.setTree(
        starterTree(
          save,
          {
            mode: current.mode,
            difficulty: current.difficulty,
            speed: current.speed,
            autoOverdrive: current.autoOverdrive,
            sort: current.sort,
          },
          starterActions,
          width,
          uiH,
          surface,
        ),
      );
    } else if (current.kind === 'history') {
      ui.setTree(historyTree(save, { tab: current.tab }, historyActions, width, uiH, surface));
    } else if (current.kind === 'draft') {
      const session = world?.session;
      if (!session) return;
      ui.setTree(
        draftTree(
          {
            // The session knows: opening picks remain only while the intro draft is live.
            // (level/reroll heuristics misfire — the level-1-cleared draft matches them too.)
            openSupply,
            intro: session.introPicks > 0,
            code: session.world.level.code,
            options: session.draft,
            amplifiers: session.amplifiers,
            levels: session.draft.map((def) => session.run.upgrades[def.id] ?? 0),
            crystals: session.run.crystals,
            rerollCost: session.rerollCost,
            skipReward: session.skipReward,
            reward: session.sectorReward,
            banCosts: session.draft.map((def) => session.banCost(def)),
            armedBan,
            pins: [...session.pins],
            pinCost: session.pinCost,
            build: Object.entries(session.run.upgrades).map(([id, level]) => ({ id, level })),
            armedDiscard,
            buildOpen: draftBuildOpen,
            // The build lab's marks (the tracked path, the protocol's note, a 融合 completed).
            focus: labMarks(session),
          },
          draftActions,
          width,
          uiH,
          surface,
        ),
      );
    } else if (current.kind === 'results' && resultsModel) {
      ui.setTree(resultsTree(resultsModel, resultsActions, width, uiH, surface));
    } else if (current.kind === 'pause') {
      ui.setTree(
        pauseTree(
          pauseActions,
          {
            ...(world ? { openSupply, balance: String(world.session.run.crystals) } : {}),
            guideOpen: pauseGuideOpen,
            toggleGuide: () => {
              pauseGuideOpen = !pauseGuideOpen;
              rebuild();
            },
            legendOpen: pauseLegendOpen,
            seed: world ? String(world.session.run.seed) : '',
            // The run's own guides (the DOM `#pause-tricks`): its protocol, its 花式 meter.
            ...(world?.session.world.drive ? { drive: { def: world.session.world.drive.def, levels: world.session.run.upgrades } } : {}),
            ...(world?.session.world.tricks ? { tricks: world.session.world.tricks } : {}),
          },
          width,
          uiH,
          surface,
        ),
      );
    } else if (current.kind === 'research') {
      ui.setTree(
        researchTree(save, { selected: current.selected, result: current.result }, researchActions, width, uiH, surface),
      );
    } else if (current.kind === 'arcade') {
      ui.setTree(arcadeTree(save, { selected: current.selected, result: current.result }, arcadeActions, width, uiH, surface));
    } else if (current.kind === 'settings') {
      ui.setTree(settingsTree(save, { picker: current.picker }, settingsActions, perfFigures(), width, uiH, surface));
    } else if (current.kind === 'codex') {
      if (current.tab === 'bosses') for (const entry of bossCodexEntries()) ensureArt(entry.id);
      ui.setTree(
        codexTree(
          {
            tab: current.tab,
            discovered: new Set(save.records.discovered),
            relics: new Set(save.economy.relics),
            portraits: art,
          },
          {
            back: (): void => {
              current = { kind: 'menu' };
              rebuild();
            },
            setTab: (tab: CodexTab): void => {
              if (current.kind !== 'codex') return;
              current = { kind: 'codex', tab };
              rebuild();
            },
          },
          width,
          uiH,
          surface,
        ),
      );
    } else if (current.kind === 'shop') {
      // A same-tab redraw keeps the shelf under the finger — the DOM shop records scrollTop
      // before it re-hangs its cards; a tab switch still starts from the top.
      const reshop = (): void => {
        const mark = ui.scrollMark();
        rebuild();
        ui.restoreScrollMark(mark);
      };
      ui.setTree(
        shopTree(
          save,
          { tab: current.tab },
          {
            back: (): void => {
              current = { kind: 'menu' };
              rebuild();
            },
            setTab: (tab: ShopTab): void => {
              if (current.kind !== 'shop') return;
              current = { kind: 'shop', tab };
              rebuild();
            },
            buyProtocol: (id: string): void => {
              buyProtocol(save, id);
              reshop();
            },
            buySupply: (id: string): void => {
              buySupply(save, id);
              reshop();
            },
            buyCompanion: (id: string): void => {
              buyCompanion(save, id);
              reshop();
            },
            toggleParty: (id: string): void => {
              if (toggleParty(save, id)) reshop();
            },
            setCompanionSkill: (id: string, kind?: string): void => {
              if (setCompanionSkill(save, id, kind as CompanionSkillKind)) reshop();
            },
            buySkin: (id: string): void => {
              buySkin(save, id);
              reshop();
            },
            buyTheme: (id: string): void => {
              buyTheme(save, id);
              reshop();
            },
            equipSkin: (id: string | null, kind): void => {
              equipSkin(save, id, kind);
              reshop();
            },
            equipTheme: (id: string | null): void => {
              equipTheme(save, id);
              reshop();
            },
            toggleWishlist: (id: string): void => {
              toggleWishlist(save, id);
              reshop();
            },
            toggleLoadout: (id: string): void => {
              toggleLoadout(save, id);
              reshop();
            },
            setTrial: (id: string): void => {
              setTrialSupply(save, id);
              reshop();
            },
          },
          width,
          uiH,
          surface,
        ),
      );
    } else if (current.kind === 'tutorial') {
      ui.setTree(
        tutorialTree(
          current.page,
          {
            close: (): void => {
              // Any exit marks the deck seen — the same rule the DOM overlay applies.
              save.settings.tutorialSeen = true;
              storeSave(save);
              current = { kind: 'menu' };
              rebuild();
            },
            goto: (page: number): void => {
              if (current.kind !== 'tutorial') return;
              current = { kind: 'tutorial', page };
              rebuild();
            },
          },
          width,
          uiH,
          surface,
        ),
      );
    } else if (current.kind === 'resume') {
      ui.setTree(resumeTree(current.level, resumeActions, width, uiH, surface));
    } else if (current.kind === 'changelog') {
      ui.setTree(changelogTree(changelogActions, width, uiH, surface));
    } else if (current.kind === 'cloud') {
      ui.setTree(
        cloudBoardTree(
          { nickname: cloud.nickname, tabs: cloudTabs, note: cloudNote(), footLine: current.foot?.[current.tab] },
          { tab: current.tab, views: current.views, loaded: current.loaded },
          cloudActions,
          width,
          uiH,
          surface,
        ),
      );
    }
  };

  const menuActions: MenuActions = {
    daily: (): void => startDaily(),
    campaign: (): void => {
      current = {
        kind: 'starter',
        mode: 'campaign',
        difficulty: save.settings.difficulty,
        speed: save.settings.speed,
        autoOverdrive: save.settings.autoOverdrive,
        sort: save.settings.starterSort,
      };
      rebuild();
    },
    endless: (): void => {
      current = {
        kind: 'starter',
        mode: 'endless',
        difficulty: save.settings.difficulty,
        speed: save.settings.speed,
        autoOverdrive: save.settings.autoOverdrive,
        sort: save.settings.starterSort,
      };
      rebuild();
    },
    shop: (): void => {
      current = { kind: 'shop', tab: 'protocols' };
      rebuild();
    },
    tutorial: (): void => {
      current = { kind: 'tutorial', page: 0 };
      rebuild();
    },
    codex: (): void => {
      current = { kind: 'codex', tab: 'upgrades' };
      rebuild();
    },
    settings: (): void => {
      settingsReturn = 'menu';
      current = { kind: 'settings', picker: null };
      rebuild();
    },
    cloud: (): void => {
      resultsReturn = false;
      openCloud();
    },
    club: openGameClub,
    history: (): void => {
      resultsReturn = false;
      current = { kind: 'history', tab: 'campaign' };
      rebuild();
    },
    changelog: (): void => {
      current = { kind: 'changelog' };
      rebuild();
    },
    research: (): void => openResearch(),
    arcade: (): void => openArcade(),
    missions: (): void => {
      current = { kind: 'shop', tab: 'progress' };
      rebuild();
    },
  };
  /** Any exit from the notes marks this version read — the DOM overlay's one `onClose` rule. */
  const changelogActions = {
    back: (): void => {
      save.settings.changelogSeen = APP_VERSION;
      storeSave(save);
      current = { kind: 'menu' };
      rebuild();
    },
  };
  const resumeActions = {
    accept: (): void => {
      if (!resumeRunFor()) {
        current = { kind: 'menu' };
        rebuild();
      }
    },
    discard: (): void => {
      // A deliberate walk away: the run was given up, nothing may come back from it.
      clearCheckpoint();
      current = { kind: 'menu' };
      openQueuedAfterResume();
    },
  };
  /** Whatever the resume ask had queued behind it (the release notes of a new version). */
  const openQueuedAfterResume = (): void => {
    if (changelogUnseen(save.settings)) {
      current = { kind: 'changelog' };
    } else {
      current = { kind: 'menu' };
    }
    rebuild();
  };
  /**
   * Puts a checkpointed run back where it stood (`game/checkpoint.ts`). Everything about the
   * run rides in through the snapshot; the run-start bookkeeping does **not** run again — the
   * trial was spent and the counters were bumped when the run first began. False when there
   * was nothing to resume.
   */
  const resumeRunFor = (): boolean => {
    const cp = loadCheckpoint();
    if (!cp) return false;
    if (world) {
      world.dispose();
      world = null;
    }
    resultsModel = null;
    statsOpen = false;
    banner = null;
    flash = null;
    castQueue.length = 0; // a world that is gone never announces
    presetTimer = -1; // nor does a preset that is gone ever fold
    lastCharLine = null;
    // The roster lookup mirrors the DOM's starterById: free starters, owned protocols, primaries.
    const starter = cp.options.starterId
      ? ([...STARTERS, ...PROTOCOLS, ...DRIVES] as Starter[]).find((one) => one.id === cp.options.starterId) ?? null
      : null;
    lastRun = starter ? { mode: cp.run.mode, starter, difficulty: cp.run.difficulty } : null;
    current = { kind: 'run' };
    dailyRun = false;

    world = new WorldBinding(
      screen,
      save,
      cp.run.mode,
      // Session options: the restore carries starter-equivalent state; a null starter is fine.
      starter ?? { id: 'debug', name: '', en: '', desc: '', color: 0, grants: {}, crystals: 0 },
      cp.run.difficulty,
      width,
      height,
      dpr,
      worldCallbacks(cp.options.scoring),
      { scoring: cp.options.scoring, restore: cp, supplies: cp.options.supplies, ...qualityOpts() },
      audio,
    );
    if ((current as ShellScreen).kind === 'draft') rebuild();
    hudSig = '';
    ui.markDirty();
    return true;
  };
  const historyActions = {
    back: (): void => {
      leaveBoard();
    },
    setTab: (tab: 'campaign' | 'endless'): void => {
      current = { kind: 'history', tab };
      rebuild();
    },
  };
  const starterActions = {
    back: (): void => {
      current = { kind: 'menu' };
      rebuild();
    },
    setDifficulty: (id: DifficultyId): void => {
      if (current.kind !== 'starter') return;
      current = { ...current, difficulty: id };
      // Same persistence path as the DOM's `updateSettings({ difficulty })`.
      save.settings.difficulty = id;
      storeSave(save);
      rebuild();
    },
    setSort: (id: StarterSortId): void => {
      if (current.kind !== 'starter') return;
      current = { ...current, sort: id };
      // Same persistence path as the DOM's `updateSettings({ starterSort })`.
      save.settings.starterSort = id;
      storeSave(save);
      rebuild();
    },
    toggleSpeed: (): void => {
      if (current.kind !== 'starter') return;
      const next = current.speed === 'normal' ? 'double' : current.speed === 'double' ? 'triple' : 'normal';
      current = { ...current, speed: next };
      // Same persistence path as the DOM's `updateSettings({ speed })`; read once when a run opens.
      save.settings.speed = current.speed;
      storeSave(save);
      rebuild();
    },
    toggleAutoOverdrive: (): void => {
      if (current.kind !== 'starter') return;
      current = { ...current, autoOverdrive: !current.autoOverdrive };
      // Same persistence path as the DOM's `updateSettings({ autoOverdrive })`.
      save.settings.autoOverdrive = current.autoOverdrive;
      storeSave(save);
      rebuild();
    },
    toggleLoadout: (id: string): void => {
      // Mirrors `App.toggleLoadout`: owning is a precondition, slots are earned by playing.
      if (!isSupplyId(id)) return;
      const econ = save.economy;
      if (!econ.supplies.includes(id)) return;
      const index = econ.loadout.indexOf(id);
      if (index >= 0) econ.loadout.splice(index, 1);
      else {
        const clears = Object.values(econ.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
        if (supplyCost(econ.loadout) + SUPPLY_MAP[id].slots > slotLimit(save.records.runs, clears)) return;
        econ.loadout.push(id);
      }
      storeSave(save);
      rebuild();
    },
    toggleParty: (id: string): void => {
      // Refusals (not available, seats full) leave the save alone; the rebuild just re-reads it.
      if (toggleParty(save, id)) rebuild();
    },
    setCompanionAuto: (id: string, auto: boolean): void => {
      setCompanionAuto(save, id, auto);
      rebuild();
    },
    // The skill pill: one press takes the next of hers round.
    setCompanionSkill: (id: string): void => {
      if (setCompanionSkill(save, id)) rebuild();
    },
    moveParty: (id: string, to: number): void => {
      moveParty(save, id, to);
      rebuild();
    },
    start: (starter: Starter): void => {
      if (current.kind !== 'starter') return;
      startRunFor(current.mode, starter, current.difficulty);
    },
  };
  /** The card whose ban confirm is open; cleared by any state change (pick/skip/reroll). */
  let armedBan: string | null = null;
  let armedDiscard: string | null = null;
  /** The draft build strip's fold state (the DOM phone's `quick-closed`); a new draft refolds. */
  let draftBuildOpen = false;
  const draftActions = {
    pick: (id: string): void => {
      if (!world || current.kind !== 'draft') return;
      world.session.choose(id);
      leaveDraftIfDone();
    },
    reroll: (): void => {
      if (!world || current.kind !== 'draft') return;
      world.session.reroll();
      rebuild(); // the roll changed; crystals may have moved
    },
    skip: (): void => {
      if (!world || current.kind !== 'draft') return;
      world.session.skip();
      leaveDraftIfDone();
    },
    banArm: (id: string | null): void => {
      armedBan = id;
      armedDiscard = null;
      rebuild();
    },
    pinToggle: (id: string): void => {
      if (!world || current.kind !== 'draft') return;
      // Refused (off the table, past the two-pin cap, or the crystals cannot cover it): a
      // refusal note, never a silent nothing.
      if (world.session.pin(id) === null) audio.ui('deny');
      else audio.ui('uiClick');
      rebuild();
    },
    ban: (id: string): void => {
      if (!world || current.kind !== 'draft') return;
      armedBan = null;
      armedDiscard = null;
      if (!world.session.ban(id)) rebuild(); // refused: the wallet or the table said no
    },
    discardArm: (id: string | null): void => {
      armedDiscard = id;
      armedBan = null;
      rebuild();
    },
    discard: (id: string): void => {
      if (!world || current.kind !== 'draft') return;
      armedBan = null;
      // Refused — a dependent stands on this level: the question stays up and says so (the DOM's
      // locked ask), instead of closing as if nothing had been asked.
      armedDiscard = world.session.discard(id) ? null : id;
      rebuild();
    },
    toggleBuild: (): void => {
      if (current.kind !== 'draft') return;
      draftBuildOpen = !draftBuildOpen;
      rebuild();
    },
  };
  /** A settled draft hands control back to the live world; a re-rolled one stays on the screen. */
  const leaveDraftIfDone = (): void => {
    if (world && world.session.phase !== 'draft') {
      releaseHeldBanner();
      current = { kind: 'run' };
      hudSig = ''; // the draft screen replaced the HUD texture; force the overlay repaint
      ui.markDirty();
    } else rebuild();
  };
  const resultsActions = {
    /** The results screen's retry replays the very choices of the run just settled. */
    retry: (): void => {
      if (!lastRun) return;
      startRunFor(lastRun.mode, lastRun.starter, lastRun.difficulty);
    },
    menu: (): void => {
      current = { kind: 'menu' };
      rebuild();
    },
    // The DOM results' secondary entries: the boards open over the results, and their back
    // button returns here rather than to the menu (the DOM's `returnTo`).
    history: (): void => {
      resultsReturn = true;
      current = { kind: 'history', tab: 'campaign' };
      rebuild();
    },
    cloud: (): void => {
      resultsReturn = true;
      openCloud();
    },
    // The lab's route for the build this run settled with (the DOM `#over-research`): the
    // research screen opens on that path; its back returns here (the DOM `returnTo`).
    research: (): void => {
      if (!resultsModel?.research) return;
      openResearch(resultsPath ?? undefined, null);
    },
    // The DOM results' copy button: the system clipboard, where the base library provides it.
    copyDiag: (): void => {
      const diag = resultsModel?.cause?.diag;
      if (!diag) return;
      if (typeof wx.setClipboardData === 'function') {
        wx.setClipboardData({ data: diag });
      }
    },
  };
  const settingsActions = {
    back: (): void => {
      closeKeyboard();
      // Opened over a paused run, 完成 hands back to the pause (the DOM `returnTo`).
      current = settingsReturn === 'pause' && paused && world ? { kind: 'pause' } : { kind: 'menu' };
      rebuild();
    },
    setPicker: (picker: SettingsPicker | null): void => {
      if (current.kind !== 'settings') return;
      current = { kind: 'settings', picker };
      rebuild();
    },
    editSeed: (): void => {
      openKeyboard({
        defaultValue: save.settings.seed,
        maxLength: 24,
        submit: (value) => {
          // The DOM trims what was typed; empty means "random every run".
          const seed = value.trim().slice(0, 24);
          if (seed === save.settings.seed) return;
          save.settings.seed = seed;
          storeSave(save);
          if (current.kind === 'settings') rebuild();
        },
      });
    },
    update: (patch: Partial<Settings>): void => {
      Object.assign(save.settings, patch);
      // A hand choice outranks everything the governor has learned (the DOM updateSettings):
      // the learned step is forgotten and the live binding moves at once — the FX capacity
      // still waits for the next world, as it does in the DOM.
      if (patch.quality !== undefined) {
        governor.choose(tierOf(patch.quality));
        save.device = null;
        world?.applyQuality(governor.current);
      }
      storeSave(save);
      if (patch.music !== undefined || patch.sfx !== undefined) {
        audio.setVolumes(save.settings.music, save.settings.sfx);
      }
      rebuild();
    },
    setLanguage: (lang: Lang): void => {
      save.settings.language = lang;
      setLang(lang); // the module state the rebuild's t() reads
      storeSave(save);
      hudSig = ''; // over a paused run, the HUD's own words change too
      rebuild();
    },
  };
  /** The settings readout's figures (the DOM `App.perf()` without its quality governor). */
  const perfFigures = (): SettingsPerf => ({
    fps: +frameTimes.fps.toFixed(1),
    lowFps: +frameTimes.lowFps.toFixed(1),
    jank: +frameTimes.jank.toFixed(3),
    samples: frameTimes.count,
  });
  let cloudTabs: readonly BoardInfo[] = FANOUT_BOARDS;
  /** The system keyboard's rename listeners, live only while a rename can still land. */
  let keyboardDetach: (() => void) | null = null;
  const cloudActions = {
    back: (): void => {
      leaveBoard();
    },
    setTab: (id: string): void => {
      if (current.kind !== 'cloud') return;
      current = { ...current, tab: id };
      rebuild();
      loadCurrentTab();
    },
    rename: (): void => {
      openKeyboard({
        defaultValue: cloud.nickname,
        maxLength: NICKNAME_MAX,
        submit: (value) => {
          // The server is the authority on the final spelling; its own words are the note's.
          const outcome = cloud.rename(value);
          void Promise.resolve(outcome).then((renamed) => {
            cloudMessage = { text: renamed.message, tone: renamed.ok ? 'ok' : 'warn' };
            if (current.kind === 'cloud') rebuild();
          });
        },
      });
    },
  };
  /**
   * Shows the system keyboard and hands what is confirmed to `submit` (a board nickname, the
   * fixed seed). One keyboard at a time: opening another retires the last one's listeners.
   */
  const openKeyboard = (opts: { defaultValue: string; maxLength: number; submit(value: string): void }): void => {
    if (typeof wx.showKeyboard !== 'function') return; // a host shim without the API stays read-only
    closeKeyboard();
    let submitted = false;
    const onConfirm = (res: { value?: string }): void => {
      if (submitted) return;
      submitted = true;
      wx.hideKeyboard();
      opts.submit(typeof res.value === 'string' ? res.value : '');
    };
    const onComplete = (): void => closeKeyboard();
    keyboardDetach = (): void => {
      wx.offKeyboardConfirm?.(onConfirm);
      wx.offKeyboardComplete?.(onComplete);
    };
    wx.onKeyboardConfirm(onConfirm);
    wx.onKeyboardComplete(onComplete);
    wx.showKeyboard({ defaultValue: opts.defaultValue, maxLength: opts.maxLength });
  };
  /** Closes a keyboard left hanging when the screen it was opened from goes away. */
  const closeKeyboard = (): void => {
    keyboardDetach?.();
    keyboardDetach = null;
    if (typeof wx.hideKeyboard === 'function') wx.hideKeyboard();
  };
  /** Opens the cloud board on its first tab and starts its reads (from the menu or the results). */
  const openCloud = (): void => {
    cloudMessage = null; // a fresh open shows the channel's standing, not the last attempt
    current = { kind: 'cloud', tab: 'all-time', views: {}, loaded: {}, foot: {} };
    rebuild();
    loadCurrentTab();
    // The tab list itself is async on the channel; refresh the tabs row when it lands.
    void cloud.knownBoards().then((tabs) => {
      cloudTabs = tabs;
      if (current.kind === 'cloud') rebuild();
    });
  };
  /**
   * A board's back button: back to the results screen it was opened over, or else to the menu.
   * The results model is kept until a new run starts, so returning needs no re-settling.
   */
  const leaveBoard = (): void => {
    closeKeyboard(); // a rename keyboard left open would hang over whatever screen follows
    if (resultsReturn && resultsModel) {
      resultsReturn = false;
      current = { kind: 'results' };
      rebuild();
      return;
    }
    current = { kind: 'menu' };
    rebuild();
  };
  /** Reads the current tab through the channel, then repaints the screen with the rows. */
  const loadCurrentTab = (): void => {
    if (current.kind !== 'cloud') return;
    const tab = current.tab;
    if (current.loaded[tab]) return;
    current.loaded[tab] = true;
    // The DOM reads 100 rows, and asks for the player's own rank on the overall board (this
    // channel has no season rank of its own to report).
    const ranked = tab === 'all-time' ? cloud.myRank() : Promise.resolve(null);
    void Promise.all([cloud.board(tab, 100), ranked]).then(([view, rank]) => {
      if (current.kind !== 'cloud' || current.tab !== tab) return;
      // Name equality is the only key the boards return: the best-ranked match is the player's
      // own row, lit and tagged — a same-named stranger further down never gets a second tag.
      let matched = false;
      current.views[tab] = view
        ? view.entries.map((entry) => {
            const mine = cloud.nickname !== '' && !matched && entry.nickname === cloud.nickname;
            if (mine) matched = true;
            return { rank: entry.rank, nickname: entry.nickname, score: entry.score, streak: entry.streak, ...(mine ? { mine } : {}) };
          })
        : null;
      // The count is only shown when the platform reports it: a "共 N 条" that counted the
      // visible slice would be a lie.
      const parts: string[] = [];
      if (view && typeof view.totalEntries === 'number') parts.push(t('cloud.totalEntries', { n: formatNumber(view.totalEntries) }));
      if (view && rank) {
        parts.push(rank.totalPlayers > 0 ? t('cloud.myRankOf', { rank: rank.rank, total: rank.totalPlayers }) : t('cloud.myRank', { rank: rank.rank }));
      }
      current.foot = { ...(current.foot ?? {}), [tab]: view ? parts.join(' · ') : null };
      rebuild();
    });
  };

  /**
   * The shell's half of the WorldBinding conversation: drafts yield, the finish settles. A
   * preset run (`preset`) never settles — its end only starts the fold back to its own record.
   */
  const worldCallbacks = (scoring: boolean, preset = false) => ({
    onDraft: (): void => {
      current = { kind: 'draft' };
      draftBuildOpen = false; // the new table refolds the strip, like the DOM's fresh draft
      rebuild();
    },
    // The newer systems' callouts, in the DOM app's own banner voice (one plate: the last word
    // wins, as the DOM's one `perfect` key has it).
    onRallyBlock: (blue: boolean): void => {
      if (!blue) return; // a gold catch is its own reward; the blue one pays three back
      banner = { title: t('rally.triple'), sub: '', color: 0x4adfff };
      bannerUntil = Date.now() + 900;
    },
    onTrickCharge: (): void => {
      banner = { title: 'PERFECT 1/2', sub: t('arcade.move'), color: 0x7dffe0 };
      bannerUntil = Date.now() + 1200;
    },
    onTrickReady: (): void => {
      banner = { title: t('arcade.ready'), sub: t('arcade.aim'), color: 0xffdc75 };
      bannerUntil = Date.now() + 1650;
    },
    onTrick: (kind: TrickKind): void => {
      banner = { title: t('arcade.' + kind), sub: '', color: TRICK_COLORS[kind] };
      bannerUntil = Date.now() + 960;
    },
    onFusion: (id: FusionId): void => {
      const info = FUSIONS.find((f) => f.id === id);
      if (!info) return;
      banner = { title: t('arcade.fused', { name: t('arcade.' + id) }), sub: t('arcade.' + id + 'Desc'), color: info.color };
      // A fusion comes together as a card is picked, with the draft up: the plate waits for play.
      bannerUntil = current.kind === 'run' ? Date.now() + 2400 : HELD;
    },
    onCompanionCast: (event: {
      id: string;
      skill: CompanionSkillKind;
      color: number;
      boosted: boolean;
      bonus: number;
      manual: boolean;
    }): void => {
      // The canvas answer to the DOM's cast ceremony: her portrait cut-in at the arena's right
      // edge, plus one tinted banner line — both timed on real time, which the frame loop only
      // reads, so a draft screen up at that moment loses nothing. Back-to-back casts queue (see
      // `castQueue`): a hand-thrown cast preempts, the autopilot's step in after it.
      const line = {
        // The skill she threw, whichever of hers she is carried with.
        title: companionSkillName(event.id, event.skill),
        sub: `${t(`characterBoss.${event.id}.name`)}${event.boosted ? ` · ${t('companion.boost')} +${Math.round(event.bonus * 100)}%` : ''}`,
        color: event.color,
      };
      if (event.manual) {
        // The player's own cast is never eaten: whatever is playing or queued steps aside.
        castQueue.length = 0;
        startCastCeremony(event.id, event.color, line);
        return;
      }
      // The autopilot's casts queue behind the one on stage, capped so a cascade never piles up.
      if (castQueue.length >= 3) return;
      castQueue.push({ id: event.id, color: event.color, line });
      if (!flash) startCastCeremony(event.id, event.color, line);
    },
    // The boss's marquee moments, in the DOM app's banner voice — the same two words, her colour
    // on her fall. A beat shorter than the DOM's for the enrage, which is a warning, not a win.
    onBossBanner: (phase: 'phase' | 'enrage' | 'die'): void => {
      if (phase === 'die')
        banner = { title: 'BOSS DOWN', sub: t('callouts.bossDownSub'), color: 0xffd24a };
      else if (phase === 'enrage')
        banner = { title: 'ENRAGED', sub: t('callouts.enragedSub'), color: 0xff3d5a };
      else return;
      bannerUntil = Date.now() + (phase === 'die' ? 2000 : 1300);
    },
    onCharacterDefeated: (color: number): void => {
      banner = { title: 'BOSS DOWN', sub: t('callouts.bossDownSub'), color };
      bannerUntil = Date.now() + 2000;
    },
    onEnding: (won: boolean): void => {
      if (preset) {
        // A preset never settles as a scored run: it folds home after a breath of play.
        presetTimer = 1.1;
        return;
      }
      // The beat before settlement runs on real time: the shell may be showing any screen
      // (a draft the run ended from included), and the frame loop does not advance there.
      setTimeout(() => {
        const finished = world;
        if (!finished) return;
        // The build record as it stood before settling: the lab link's 「本局研究 +n」 reads it.
        const previousPeaks = { ...save.records.research.peaks };
        // Records, 星尘, the stored entry and its rank — the shared game rule (`game/finish.ts`).
        const result = settleFinishedRun(save, finished.session, won, scoring, lastRun?.starter.id ?? null);
        // The daily gate burns on a completed run, never on an opened one (the DOM finishRun):
        // quitting a bad start leaves today open, a settled day retries as practice.
        if (dailyRun) {
          const challenge = save.economy.challenge;
          const today = dayKey();
          if (challenge.date !== today) {
            challenge.date = today;
            challenge.done = false;
            challenge.best = 0;
          }
          if (scoring) {
            challenge.done = true;
            challenge.best = Math.max(challenge.best, Math.round(finished.session.run.score));
            storeSave(save);
          }
        }
        // The final build is read before the session is let go of.
        const build = Object.entries(finished.session.run.upgrades).map(([id, level]) => ({ id, level }));
        const levels = { ...finished.session.run.upgrades };
        // The loss, in words, read off the session while it still stands (`ui/causeText.ts`,
        // the one builder the DOM results and this screen share). A won run carries none.
        // The log's clock is run time — the same one the hits recorded.
        const run = finished.session.run;
        const cause = won
          ? null
          : (() => {
              const data = buildCause(run, run.time, true);
              const lines: string[] = [];
              if (data.last) {
                lines.push(`${t('over.causeLast')}  ${data.last.text}  ${data.last.prev}→${data.last.hp}`);
              }
              for (const row of data.timeline) lines.push(`${row.when}  ${row.text}`);
              if (data.taken.length > 0) {
                lines.push(
                  `${t('over.causeTaken')}  ${data.taken.map((share) => `${share.label} ${share.amount}`).join(' · ')}`,
                );
              }
              if (data.dealt.length > 0) {
                lines.push(
                  `${t('over.causeDealt')}  ${data.dealt.map((share) => `${share.label} ${Math.round(share.pct * 100)}%`).join(' · ')}`,
                );
              }
              if (data.tip) lines.push(data.tip);
              return {
                heading: t('over.causeTitle'),
                lines,
                quote: data.quote,
                diag: diagnosticText(run, run.time, true),
                data,
              };
            })();
        finished.dispose();
        world = null;
        resultsReturn = false;
        const route = result.rank ? researchPreview(save, levels, previousPeaks) : null;
        resultsModel = {
          won,
          record: result.record,
          fresh: result.fresh,
          rank: result.rank,
          payout: result.payout,
          uploadLine: null,
          uploadOk: false,
          build,
          cause,
          // The lab's route for this build (the DOM `#over-research`): a scored run's only.
          research: route ? labLinkOf(route) : null,
        };
        resultsPath = route?.path.id ?? null;
        current = { kind: 'results' };
        ui.markDirty();
        rebuild();
        if (result.record && result.cloudEligible) {
          // The mirror goes out while the results screen is up; its one line updates on settle.
          void cloud.finishRun(result.record).then((outcome) => {
            if (resultsModel && current.kind === 'results') {
              resultsModel.uploadLine = outcome.message;
              resultsModel.uploadOk = outcome.ok;
              rebuild();
            }
          });
        }
      }, 1100);
    },
  });

  /**
   * 「每日挑战」(the DOM `App.startDaily`'s shell twin): today's seeded endless run on the pure
   * frame — blank protocol, standard tier, no carried supplies or party. The seed derives from
   * the local day key (`game/daily`), so everyone starting it that day plays the same walls.
   * The first settled run of the day is the scored one (it reaches the cloud boards through the
   * ordinary path, whose overall slot already keeps a day window); anything after is practice.
   */
  const startDaily = (): void => {
    if (world) {
      world.dispose();
      world = null;
    }
    const today = dayKey();
    const due = challengeDue(save.economy.challenge, today);
    const starter = STARTERS.find((entry) => entry.id === 'blank') ?? STARTERS[0]!;
    dailyRun = true;
    lastRun = { mode: 'endless', starter, difficulty: 'standard' };
    resultsModel = null;
    statsOpen = false;
    banner = null;
    flash = null;
    castQueue.length = 0; // a world that is gone never announces
    presetTimer = -1; // nor does a preset that is gone ever fold
    lastCharLine = null;
    current = { kind: 'run' };
    world = new WorldBinding(
      screen,
      save,
      'endless',
      starter,
      'standard',
      width,
      height,
      dpr,
      worldCallbacks(due),
      { scoring: due, seed: dailySeed(today), ...qualityOpts() },
      audio,
    );
    if (due) {
      save.records.runs++;
      save.economy.picksByStarter[starter.id] = (save.economy.picksByStarter[starter.id] ?? 0) + 1;
      storeSave(save);
    }
    preloadPartyArt();
    if ((current as ShellScreen).kind === 'draft') rebuild();
    ui.markDirty();
  };

  /** Starts a scoring run: the world takes the screen canvas over, menus yield. */
  const startRunFor = (mode: RunMode, starter: Starter, difficulty: DifficultyId): void => {
    if (world) {
      world.dispose();
      world = null;
    }
    lastRun = { mode, starter, difficulty };
    dailyRun = false;
    resultsModel = null;
    statsOpen = false;
    banner = null;
    flash = null;
    castQueue.length = 0; // a world that is gone never announces
    presetTimer = -1; // nor does a preset that is gone ever fold
    lastCharLine = null;
    // The DOM startRun's opening bookkeeping (app.ts): the trial supply rides along as a
    // one-run gift — de-duplicated by the session — and is spent the moment a scoring run
    // opens; the run count feeds the loadout's slot gates, so it must move too.
    const econ = save.economy;
    const supplies = econ.trialSupply ? [...econ.loadout, econ.trialSupply] : econ.loadout;
    // The default screen is set before the binding is built: an opening draft (head-start
    // trial, protocol intro picks) fires its event inside the constructor, and that must win
    // over the run screen. Its own rebuild lands while `world` is still null, so one more
    // runs below once the assignment is real.
    current = { kind: 'run' };
    world = new WorldBinding(
      screen,
      save,
      mode,
      starter,
      difficulty,
      width,
      height,
      dpr,
      worldCallbacks(true),
      { supplies, scoring: true, ...qualityOpts() },
      audio,
    );
    econ.trialSupply = null;
    save.records.runs++;
    // Same habit counter the DOM records at run start: the 「常用」 sort reads it.
    econ.picksByStarter[starter.id] = (econ.picksByStarter[starter.id] ?? 0) + 1;
    storeSave(save);
    preloadPartyArt(); // her cut-in must not wait on a download at cast time
    if ((current as ShellScreen).kind === 'draft') rebuild();
    // The previous screen's tree stays installed but is not composited during a run.
    ui.markDirty();
  };

  // ───────────────────────────── the build lab (流派研究 · 融合场) ─────────────────────────────

  /** The research screen, on a path (the suggested one by default) with its last result. */
  const openResearch = (selected?: PathId, result: TrialResult | null = null): void => {
    // Opened over the results, its back returns there; opened off the 融合场, it keeps wherever
    // it was already going (the DOM `returnTo`).
    if (current.kind === 'results') researchReturn = 'results';
    else if (current.kind !== 'arcade') researchReturn = 'menu';
    researchSelected = selected ?? suggestPath(save.records.research, save.records.history[0]?.build).id;
    researchResult = result;
    current = { kind: 'research', selected: researchSelected, result: researchResult };
    rebuild();
  };
  /** The 融合场: from the research screen (a star's ability worn on the way in) or elsewhere. */
  const openArcade = (skill?: PathId): void => {
    arcadeFromResearch = current.kind === 'research';
    if (!arcadeFromResearch) researchReturn = 'menu';
    const state = save.records.research;
    // An earned ability not yet worn goes on (the DOM `ArcadePanel.open`); a locked one is a look.
    if (skill && state.stars.includes(skill) && !state.equipped.includes(skill)) equipSkill(save, skill);
    current = { kind: 'arcade', selected: arcadeSelected, result: null };
    rebuild();
  };
  const refreshResearch = (): void => {
    if (current.kind !== 'research') return;
    current = { kind: 'research', selected: researchSelected, result: researchResult };
    rebuild();
  };
  const researchActions: ResearchActions = {
    back: (): void => {
      if (researchReturn === 'results' && resultsModel) {
        current = { kind: 'results' };
        rebuild();
        return;
      }
      current = { kind: 'menu' };
      rebuild();
    },
    select: (id: PathId): void => {
      researchSelected = id;
      refreshResearch();
    },
    toggleTrack: (): void => {
      toggleTrack(save, researchSelected);
      refreshResearch();
    },
    start: (id: PathId): void => startTrial(id),
    // 「选择协议」: out to the starter screen, the results left behind (the DOM `choose`).
    choose: (): void => {
      researchReturn = 'menu';
      current = {
        kind: 'starter',
        mode: save.records.history[0]?.mode === 'endless' ? 'endless' : 'campaign',
        difficulty: save.settings.difficulty,
        speed: save.settings.speed,
        autoOverdrive: save.settings.autoOverdrive,
        sort: save.settings.starterSort,
      };
      rebuild();
    },
    visitArcade: (skill?: PathId): void => openArcade(skill),
  };
  const arcadeActions: ArcadeActions = {
    back: (): void => {
      if (arcadeFromResearch) {
        arcadeFromResearch = false;
        current = { kind: 'research', selected: researchSelected, result: researchResult };
      } else {
        current = { kind: 'menu' };
      }
      rebuild();
    },
    select: (id: ArcadeId): void => {
      arcadeSelected = id;
      current = { kind: 'arcade', selected: id, result: null };
      rebuild();
    },
    // A tab opens on its own first stage (the DOM `ArcadePanel`'s tabs).
    setGroup: (group): void => {
      arcadeSelected = groupDefault(group);
      current = { kind: 'arcade', selected: arcadeSelected, result: null };
      rebuild();
    },
    // A star not yet earned: off to the lab, on the path that earns it.
    study: (id: PathId): void => openResearch(id, null),
    equip: (id: PathId): void => {
      equipSkill(save, id);
      if (current.kind === 'arcade') rebuild();
    },
    start: (id: ArcadeId): void => startArcade(id),
  };
  /** A 流派试炼 (the DOM `startTrial`): open paths only, or the day's featured one. */
  const startTrial = (id: PathId): void => {
    const path = pathById(id);
    const now = new Date();
    if (!path || (!trialOpen(save.records.research, path) && rotationAt(now).today !== path)) return;
    startPreset(trialConfig(path), new Trial(id, now));
  };
  /** A 融合场 stage (the DOM `startArcade`), with the stars' abilities the save wears. */
  const startArcade = (id: ArcadeId): void => {
    const state = save.records.research;
    if (!arcadeOpen(state, id)) return;
    startPreset(arcadeConfig(id), new ArcadeRun(id, state));
  };
  /**
   * Opens a preset run (the DOM `openTraining`): the config's level, boss and build, with no
   * economy of any kind and nothing scored — no run count, no picks, no retry, no checkpoint.
   * A trial plays plain; a stage brings its own 花式 meter, attached by the binding.
   */
  const startPreset = (config: TrainingConfig, attempt?: Trial | ArcadeRun): void => {
    if (world) {
      world.dispose();
      world = null;
    }
    presetTimer = -1;
    lastRun = null;
    dailyRun = false;
    resultsModel = null;
    statsOpen = false;
    banner = null;
    flash = null;
    castQueue.length = 0; // a world that is gone never announces
    presetTimer = -1; // nor does a preset that is gone ever fold
    lastCharLine = null;
    const seed =
      attempt instanceof Trial ? TRIALS[attempt.id].seed : attempt instanceof ArcadeRun ? attempt.seed : randomSeed();
    current = { kind: 'run' };
    world = new WorldBinding(
      screen,
      save,
      'campaign',
      // The session is built from the preset's own options; the starter here is a stand-in.
      { id: 'debug', name: '', en: '', desc: '', color: 0, grants: {}, crystals: 0 },
      config.difficulty,
      width,
      height,
      dpr,
      worldCallbacks(false, true),
      { seed, scoring: false, preset: { config, attempt }, ...qualityOpts() },
      audio,
    );
    preloadPartyArt();
    if ((current as ShellScreen).kind === 'draft') rebuild();
    hudSig = '';
    // The previous screen's tree stays installed but is not composited during a run.
    ui.markDirty();
  };
  /**
   * A preset run folds home: its own scorekeeper reads the session (a trial's star and time, a
   * stage's clear and time — personal progress, never a scored run's settlement), and its screen
   * reopens on the result.
   */
  const finishPreset = (): void => {
    presetTimer = -1;
    const finished = world;
    const attempt = finished?.preset?.attempt ?? null;
    if (!finished || !attempt) return;
    const state = save.records.research;
    const trialResult = attempt instanceof Trial ? attempt.finish(state, finished.session) : null;
    const arcadeResult = attempt instanceof ArcadeRun ? attempt.finish(state, finished.session) : null;
    if (trialResult?.won || arcadeResult?.record) storeSave(save);
    finished.dispose();
    world = null;
    lastCharLine = null;
    hudSig = '';
    ui.markDirty();
    if (trialResult) openResearch(trialResult.id, trialResult);
    else if (arcadeResult) {
      arcadeSelected = arcadeResult.id;
      arcadeFromResearch = false;
      current = { kind: 'arcade', selected: arcadeResult.id, result: arcadeResult };
      rebuild();
    }
  };
  /**
   * The draft's lab marks per offered card (the DOM `markDraft` + `renderDraft`'s two): the
   * tracked path's want — which also washes the card — the run's protocol noting its own upgrade,
   * and the 融合 a card would complete. Empty lists where none apply.
   */
  const labMarks = (session: Session): FocusMark[][] => {
    const path = pathById(save.records.research.tracked);
    const levels = session.run.upgrades;
    const drive = session.world.drive?.def;
    const tricks = !!session.world.tricks;
    return session.draft.map((def) => {
      const marks: FocusMark[] = [];
      const level = levels[def.id] ?? 0;
      if (path && level < (path.needs[def.id] ?? 0))
        marks.push({ text: `◇ ${t('research.tracking')} · ${upgradeNameById(path.id)}`, color: path.color, needed: true });
      if (drive && !level && drive.upgrades.some((id) => id === def.id))
        marks.push({ text: `${starterName(drive)} · ${t('drive.' + drive.id + '.' + def.id)}`, color: drive.color });
      if (tricks) {
        const fusion = completesFusion(levels, def.id);
        if (fusion) marks.push({ text: `✦ ${t('arcade.fused', { name: t(`arcade.${fusion.id}`) })}`, color: fusion.color });
      }
      return marks;
    });
  };

  rebuild();
  // The boot queue: an interrupted run jumps everything (what happened to it is the one thing
  // a returning player wants asked first — the DOM boot's same precedence), then the release
  // notes of a new version. The resume ask's answer carries on into the notes.
  const resumeLevel = loadCheckpoint()?.run.level ?? null;
  if (resumeLevel !== null) {
    current = { kind: 'resume', level: resumeLevel };
    rebuild();
  } else if (changelogUnseen(save.settings)) {
    current = { kind: 'changelog' };
    rebuild();
  }
  // Debug/automation handle, same spirit as the DOM build's `__shatterverse`.
  const makeWorld = (bot: boolean, level: number, mode: RunMode = 'endless'): void => {
    if (world) {
      world.dispose();
      world = null;
    }
    statsOpen = false;
    banner = null;
    flash = null;
    castQueue.length = 0; // a world that is gone never announces
    presetTimer = -1; // nor does a preset that is gone ever fold
    lastCharLine = null;
    // A demo-style random build, so the debug run can actually clear sectors and reach drafts.
    const rng = new RNG(randomSeed());
    const grants: Record<string, number> = {};
    for (const def of rng.shuffle([...UPGRADES]).slice(0, rng.int(9, 13))) grants[def.id] = rng.int(1, 2);
    const starter: Starter = { id: 'debug', name: '', en: '', desc: '', color: 0, grants, crystals: 0 };
    // The debug run's results screen gets a working retry too: replay the same shape of run.
    lastRun = { mode, starter, difficulty: save.settings.difficulty };
    dailyRun = false;
    world = new WorldBinding(
      screen,
      save,
      mode,
      starter,
      save.settings.difficulty,
      width,
      height,
      dpr,
      worldCallbacks((level ?? 1) <= 1),
      { bot, level, scoring: (level ?? 1) <= 1, ...qualityOpts() },
      audio,
    );
    preloadPartyArt();
    current = { kind: 'run' };
    ui.markDirty();
  };
  (globalThis as { __shell?: unknown }).__shell = {
    ui,
    save,
    screen: () => current,
    rebuild,
    world: () => world,
    debugStart: makeWorld,
    audioStatus: () => audio.status,
    audio,
    /** The attract-mode run behind the menus (the DOM build's `mode: 'demo'`). */
    demo: () => demo,
    /** The build lab, for the harness: its screens and its two preset runs. */
    research: () => openResearch(),
    arcade: () => openArcade(),
    startTrial: (id: PathId) => startTrial(id),
    startArcade: (id: ArcadeId) => startArcade(id),
  };
  // The automation bridge's evaluate runs in a different global scope than the game sandbox;
  // GameGlobal is the minigame-wide shared object, so the handle rides there too.
  const gameGlobal = (globalThis as { GameGlobal?: Record<string, unknown> }).GameGlobal;
  if (gameGlobal) gameGlobal.__shell = (globalThis as { __shell?: unknown }).__shell;

  // Run-screen gesture state: a short still tap fires overdrive, a second tap pauses, a drag
  // steers the paddle. Everything else goes to the widget tree of the current screen.
  let tapDownX = 0;
  let tapDownY = 0;
  let tapDownAt = 0;
  let tapDragged = false;
  let lastTapAt = 0;
  let paused = false;
  /** The HUD overlay's content hash; '' forces the next repaint+upload. */
  let hudSig = '';
  let lastDamage = 0;
  let dps = 0;
  /** Renders a Boss portrait once and remembers it; codex and cut-ins read the same cache. */
  const ensureArt = (id: string): void => {
    if (art[id] !== undefined) return;
    art[id] = null; // reserve: a failed load stands down, an in-flight one is never re-kicked
    void loadBossPortrait(id).then((p) => {
      art[id] = p;
      // A portrait landing under an open Boss tab repaints the shelf; a cut-in reads it live.
      if (current.kind === 'codex' && current.tab === 'bosses') rebuild();
    });
  };
  /** Preloads the carried companions' art, so a cast finds her picture already in hand. */
  const preloadPartyArt = (): void => {
    for (const pick of world?.session.world.party ?? []) ensureArt(pick.id);
  };

  /** The extras the HUD draws from the shell's own state (the fold, banner, cut-in). */
  const hudExtras = (): HudExtras => {
    const now = Date.now();
    const live = flash !== null && now <= flashUntil;
    return {
      statsOpen,
      banner,
      flash: live
        ? {
            portrait: art[flash!.id] ?? null,
            color: flash!.color,
            phase: Math.min(1, (now - (flashUntil - FLASH_MS)) / FLASH_MS),
          }
        : null,
      arena: world?.arenaRect() ?? null,
    };
  };

  const resumeRun = (): void => {
    paused = false;
    releaseHeldBanner();
    current = { kind: 'run' };
    hudSig = '';
    ui.markDirty();
  };
  const pauseRun = (): void => {
    if (current.kind !== 'run' || !world) return;
    paused = true;
    supplyReceipt = null;
    pauseGuideOpen = false;
    pauseLegendOpen = false;
    world.releasePointer();
    current = { kind: 'pause' };
    rebuild();
  };
  const pauseActions: PauseActions = {
    resume: resumeRun,
    settings: (): void => {
      settingsReturn = 'pause';
      current = { kind: 'settings', picker: null };
      rebuild();
    },
    toggleLegend: (): void => {
      pauseLegendOpen = !pauseLegendOpen;
      rebuild();
    },
    abandon: (): void => {
      paused = false;
      settingsReturn = 'menu';
      // Walking away forfeits the run: no settlement, no submit — the DOM's 放弃本局 rule. A
      // preset left mid-flight folds away unrecorded, to the menu like any other.
      presetTimer = -1;
      world?.dispose();
      world = null;
      current = { kind: 'menu' };
      rebuild();
    },
  };

  /**
   * A plate held for play (a fusion that came together under the draft) starts its clock the
   * moment the run is back on the screen.
   */
  const releaseHeldBanner = (): void => {
    if (banner && bannerUntil === HELD) bannerUntil = Date.now() + 2400;
  };

  /** True when a touch lands inside `rect` (the HUD hit zones work in CSS px). */
  const inRect = (x: number, y: number, rect: { x: number; y: number; w: number; h: number }): boolean =>
    x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;

  wx.onTouchStart((event) => {
    const touch = event.touches[0];
    if (!touch) return;
    // The user gesture that unlocks audio: any first touch, on any screen.
    audio.unlock();
    if (current.kind === 'run' && world && !paused) {
      // The pause button is the only tap target; everything else steers the paddle — except
      // the stats pill and the companions' dock, which are the HUD's own buttons.
      const rect = pauseButtonRect(width, safeTop);
      if (
        touch.clientX >= rect.x &&
        touch.clientX <= rect.x + rect.w &&
        touch.clientY >= rect.y &&
        touch.clientY <= rect.y + rect.h + 6
      ) {
        tapDragged = true; // a press on the button is never an overdrive tap
        pauseRun();
        return;
      }
      if (inRect(touch.clientX, touch.clientY, statsPillRect(safeTop))) {
        tapDragged = true;
        statsOpen = !statsOpen;
        hudSig = ''; // force the overlay repaint; the fold state is in the signature
        ui.markDirty();
        return;
      }
      const dock = companionDockRects(world.session.world, width, height);
      for (let at = 0; at < dock.length; at++) {
        if (!inRect(touch.clientX, touch.clientY, dock[at]!)) continue;
        // A press on a badge is her cast and nothing else: not steering, never overdrive. The
        // player's own finger threw it, so it is a manual cast — the one momentum pays the most.
        tapDragged = true;
        if (world.session.world.castCompanion(at, true)) audio.ui('uiClick');
        else audio.ui('deny');
        hudSig = ''; // her charge ring and ready state just moved
        return;
      }
      tapDownX = touch.clientX;
      tapDownY = touch.clientY;
      tapDownAt = Date.now();
      tapDragged = false;
      world?.pointer(touch.clientX);
      return;
    }
    if (current.kind === 'pause') {
      // The pause card is widget-driven.
      ui.pointerDown(touch.clientX, touch.clientY);
      return;
    }
    ui.pointerDown(touch.clientX, touch.clientY);
    console.debug('[hit]', JSON.stringify(ui.lastProbe));
  });
  wx.onTouchMove((event) => {
    const touch = event.touches[0];
    if (!touch) return;
    if (current.kind === 'run' && !paused) {
      if (Math.hypot(touch.clientX - tapDownX, touch.clientY - tapDownY) > 6) tapDragged = true;
      world?.pointer(touch.clientX);
      return;
    }
    if (current.kind === 'pause') {
      ui.pointerMove(touch.clientX, touch.clientY);
      return;
    }
    ui.pointerMove(touch.clientX, touch.clientY);
  });
  wx.onTouchEnd((event) => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    if (current.kind === 'run' && !paused) {
      world?.releasePointer();
      // A still, quick tap is the overdrive trigger (the touch replacement for the DOM's click
      // on the od prompt); a second tap inside the double-tap window pauses the run.
      if (!tapDragged && Date.now() - tapDownAt < 300) {
        if (Date.now() - lastTapAt < 320) {
          lastTapAt = 0;
          pauseRun();
        } else {
          lastTapAt = Date.now();
          world?.session.world.tryOverdrive();
        }
      }
      return;
    }
    if (current.kind === 'pause') {
      ui.pointerUp(touch.clientX, touch.clientY);
      return;
    }
    ui.pointerUp(touch.clientX, touch.clientY);
  });

  const bg = DEFAULT_THEME.colors.bg;
  wrap.gl.clearColor(((bg >> 16) & 255) / 255, ((bg >> 8) & 255) / 255, (bg & 255) / 255, 1);

  /** Set once the first frame throws: a broken render must not turn into a log flood. */
  let frameErrorLogged = false;
  function frame(now: number): void {
    try {
      frameBody(now);
    } catch (error) {
      // A throw inside the render would otherwise kill the chain silently (a black screen with
      // no console trace); log it once and keep the loop alive so the next frame can recover.
      if (!frameErrorLogged) {
        frameErrorLogged = true;
        console.debug('[frameErr]', String((error as { stack?: string })?.stack ?? error));
      }
      schedule();
    }
  }

  function frameBody(now: number): void {
    // The rAF timestamp is NOT trustworthy on the mini-game runtime: some base libraries pass
    // `undefined`, others a constant — either way `now - lastTime` yields 0/NaN and the world
    // freezes (physics stop, shader time stops, the background stands still) while the menus
    // keep working, because UI repaints do not read dt. Drive the frame off wall time instead,
    // and give the shaders our own accumulator so no platform epoch ever costs float precision.
    const stamp = Number.isFinite(now) && now > 0 ? now : Date.now();
    const dt = Math.min(0.05, Math.max(0, (stamp - lastTime) / 1000));
    lastTime = stamp;
    clock += dt;
    if (dt > 0) {
      frameTimes.push(dt * 1000);
      // The governor eats only fully worked frames; a step moves the live binding and is
      // remembered on the save when it proved itself (the DOM `tickQuality`, minus the toasts
      // — the canvas has no toast surface, and a stepping phone needs no announcement).
      const event = governor.frame(dt * 1000);
      if (event) {
        if (event.stepped || event.gaveUp) world?.applyQuality(governor.current);
        if (event.relieved || event.gaveUp) {
          save.device = isLighter(governor.current, tierOf(save.settings.quality))
            ? { ...governor.current }
            : null;
          storeSave(save);
        }
      }
    }
    // The watchdog compares against Date.now(), so the clock recorded here must be wall time
    // too — the rAF timestamp is page-relative and a difference across the two is meaningless.
    lastFrameAt = Date.now();
    if (current.kind === 'run' && world) {
      // A preset run folds home a breath of play after its level settles (the DOM's 1.1s timer).
      if (presetTimer >= 0) {
        presetTimer -= dt;
        if (presetTimer < 0) {
          finishPreset();
          schedule();
          return;
        }
      }
      // The run renders itself, then the HUD overlay composites on top — its texture uploads
      // only when a displayed value changed (score ticks on hits, ~10 Hz, not per frame).
      world.frame(dt, clock);
      const session = world.session;
      const dealt = Math.max(0, session.world.totalDamage - lastDamage);
      lastDamage = session.world.totalDamage;
      dps += (dealt / Math.max(dt, 1e-4) - dps) * (1 - Math.exp(-dt / 0.5));
      // The banner and the cut-in time out on real time; an expiry flips the signature, which repaints.
      if (banner && Date.now() > bannerUntil) banner = null;
      if (flash && Date.now() > flashUntil) stepCastCeremony();
      // A character boss's spoken line (`state.line` holds her last line's key): a NEW key
      // lights the banner plate under her name — the DOM HUD's 3.8s plate, same wording.
      const char = world.session.world.character;
      const spoken = char?.state.line ?? null;
      if (spoken && spoken !== lastCharLine) {
        lastCharLine = spoken;
        banner = {
          title: t(`characterBoss.${char!.def.id}.name`),
          sub: t(`characterBoss.${char!.def.id}.lines.${spoken}`),
          color: char!.def.color,
        };
        bannerUntil = Date.now() + 3800;
      } else if (!spoken && lastCharLine !== null) {
        lastCharLine = null; // her fight ended or the line cleared: the next one must re-light
      }
      // A preset's goal in the level slot: the trial's star line, read live, or the stage's meter.
      const attempt = world.preset?.attempt ?? null;
      if (attempt instanceof Trial) attempt.sample(session);
      const goal =
        attempt instanceof Trial
          ? trialLabel(attempt.id, attempt.value)
          : attempt instanceof ArcadeRun
            ? arcadeLabel(attempt.id, session.world)
            : null;
      const sig = hudSignature(session, dps, hudExtras(), goal);
      if (sig !== hudSig) {
        hudSig = sig;
        drawHud(hudCtx, width, height, session, dps, DEFAULT_THEME.font, safeTop, hudExtras(), goal);
        layer.upload();
      }
      wrap.bind(null);
      wrap.gl.viewport(0, 0, wrap.gl.drawingBufferWidth, wrap.gl.drawingBufferHeight);
      layer.draw();
      schedule();
      return;
    }
    // The menu family sits over the attract-mode demo, which plays on. A run's own pause and
    // draft screens keep the run's last frame frozen behind them (the DOM dialogs do the same);
    // the results screen has let its run go, so the demo is back under it.
    // The settings opened from a pause keep the run's frame under them the same way.
    const frozen =
      (current.kind === 'pause' || current.kind === 'draft' || (current.kind === 'settings' && settingsReturn === 'pause' && paused)) &&
      world !== null;
    const scene = frozen ? world : demo;
    if (scene === demo) demoTick(dt);
    // The settings readout refills at the DOM's 500ms while it is still collecting — never
    // under a finger, which a rebuild would pull the widget out from.
    if (current.kind === 'settings' && frameTimes.count < 30 && clock - perfTickAt > 0.5 && !ui.isTracking) {
      perfTickAt = clock;
      rebuild();
    }
    // The hero's glitch advances in steps, and a new step repaints the menu — unless a finger is
    // down on it: a rebuild under a press would swap the pressed entry and swallow the tap.
    if (
      current.kind === 'menu' &&
      glitchSeen !== glitchKey(glitchAt(clock / GLITCH_PERIOD)) &&
      !ui.isTracking
    ) {
      rebuild();
    }
    if (scene) {
      if (frozen) (scene as WorldBinding).render(clock);
      else scene.frame(dt, clock);
    }
    // Over a scene the UI texture is erased to transparent and the veil goes under the widgets;
    // with no scene yet (or ever, on a host whose GL refused) it fills the page as before.
    if ((scene !== null) !== veiled) {
      veiled = scene !== null;
      ui.setBackdrop(veiled ? veil : null);
    }
    if (ui.frame()) layer.upload();
    wrap.bind(null);
    // The Renderer may have left a different viewport/program behind on a run→menu transition.
    wrap.gl.viewport(0, 0, wrap.gl.drawingBufferWidth, wrap.gl.drawingBufferHeight);
    if (!scene) wrap.gl.clear(wrap.gl.COLOR_BUFFER_BIT);
    layer.draw();
    schedule();
  }
  // The runtime cancels pending rAF callbacks when the window is occluded (the simulator hides
  // the game on any focus loss), which would kill a self-rescheduling loop forever — the canvas
  // freezes mid-run while every touch handler keeps working. Bumping the epoch retires any
  // zombie chain; one fresh frame re-enters the loop. dt clamps make the catch-up safe.
  //
  // The revive is driven by a watchdog timer rather than wx.onShow: inside the developer tools
  // a mere window focus switch does not fire show/hide events, so the only observable sign of a
  // dead chain is the frame clock itself going silent.
  let rafEpoch = 0;
  let lastFrameAt = 0;
  const schedule = (): void => {
    const epoch = rafEpoch;
    requestAnimationFrame((now) => {
      if (epoch === rafEpoch) frame(now);
    });
  };
  setInterval(() => {
    if (lastFrameAt > 0 && Date.now() - lastFrameAt > 1500) {
      rafEpoch++;
      schedule();
    }
  }, 1000);
  // The show starts with the first frame: built here, in the loading screen's shadow, so the
  // renderer's one-time shader compiles never land as a hitch on the menu itself.
  demo = createDemo();
  schedule();
}

boot();
