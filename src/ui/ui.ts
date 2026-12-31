import type { AudioDirector } from '../audio/director';
import { supplyMenu } from './supplyMenu';
import { applyDom, isLang, t } from '../core/i18n';
import { formatNumber, formatScore, formatTime, mixHex } from '../core/math';
import { SPEED_SCALE_BY_SETTING, type EconomyPayout, type SaveData, type Settings } from '../core/storage';
import { APP_VERSION } from '../core/version';
import {
  bossName,
  bossTitle,
  buffDesc,
  buffName,
  companionSkillDesc,
  companionSkillName,
  difficultyDetail,
  difficultyName,
  levelName,
  mutatorDesc,
  mutatorName,
  rarityName,
  reactionDesc,
  reactionName,
  reactionRecipe,
  starterDesc,
  starterName,
  upgradeDescribe,
  upgradeFlavor,
  upgradeName,
  upgradeNameById,
  upgradeRequirementText,
} from '../i18n/content';
import {
  bossCodexCode,
  bossCodexDesc,
  bossCodexEntries,
  bossCodexName,
  bossCodexTitle,
  type BossCodexEntry,
} from '../game/bossCodex';
import { bossPortraitSrc } from './bossPortrait';
import { DEALT_COLORS, hitColor } from '../game/damageColors';
import { buildCause, diagnosticText, type CauseData } from './causeText';
import { BUFFS } from '../game/buffs/defs';
import { buffColor } from '../game/buffs/present';
import { difficultyOf, DIFFICULTIES, type DifficultyId } from '../game/difficulty';
import { PIN_MAX } from '../game/config';
import type { TrainingSummary } from '../game/training';
import { pathById, type BuildPath, type PathId } from '../game/research';
import type { Trial, TrialResult } from '../game/trials';
import { ResearchPanel, trialLabel } from './research';
import { ArcadePanel, arcadeLabel, driveGuide, trickGuide } from './arcade';
import { DRIVES, driveById } from '../game/drives';
import type { ArcadeId, ArcadeResult, ArcadeRun } from '../game/arcade';
import { completesFusion } from '../game/fusion';
import { CAMPAIGN_LENGTH } from '../game/levels/generator';
import { CHAPTERS, REACTIONS } from '../game/levels/definitions';
import { isFrenzy, isFrenzyRecord, type RunMode, type SwarmVariant } from '../game/run';
import { seasonDaysLeft, seasonIndexAt, seasonTagOf } from '../game/season';
import type { TrainingPanel } from './training';
import type { SectorReward, Session, SessionEvents } from '../game/session';
import { STARTERS, STARTER_SORT_IDS, sortStarters, type Starter, type StarterSortId } from '../game/starters';
import {
  PROTOCOLS,
  PROTOCOL_MAP,
  SLOT_GATES,
  SUPPLIES,
  SUPPLY_MAP,
  isSupplyId,
  slotLimit,
  supplyCost,
} from '../game/economy/catalog';
import {
  COMPANIONS,
  chosenSkill,
  companionsAvailable,
  nextSkill,
  partySeats,
  type CompanionDef,
  type CompanionSkillKind,
} from '../game/companions';
import { MILESTONES } from '../game/economy/milestones';
import { DAILY_MISSION_REWARD, dailyMissionsFor } from '../game/economy/dailies';
import { ACHIEVEMENTS } from '../game/economy/achievements';
import { RELIC_LINES, RELICS, relicBody, relicTitle, type RelicDef } from '../game/economy/relics';
import { dayKey } from '../game/economy/coins';
import { UPGRADES, UPGRADE_MAP } from '../game/upgrades/defs';
import { dependentsBrokenBy, losesRequirement } from '../game/upgrades/draft';
import { RARITY_INFO, RARITY_ORDER, TAG_INFO, upgradeColor } from '../game/upgrades/present';
import type { UpgradeDef } from '../game/upgrades/types';
import type { Leaderboard } from '../net/leaderboard';
import { tierLabel, type Tier } from '../render/governor';
import type { Layout } from '../render/layout';
import {
  canBuyTheme,
  THEME_FACTS,
  themeMissing,
  themePartId,
  themeRemainder,
  type ThemeId,
} from '../render/themes/catalog';
import type { ThemeFacts, ThemePartKind } from '../render/themes/types';
import {
  applyBgSkin,
  SKINS,
  THEME_PARTS,
  defaultBallSkin,
  defaultPaddleSkin,
  type SkinKind,
  type ThemePartSkinDef,
} from '../render/skins';
import { Changelog, changelogUnseen } from './changelog';
import { CloudPanel } from './cloud';
import { byId, el, hexCss, keep, rgbaCss, scoreEl, setText } from './dom';
import { HUD, tagChips, type HudHost } from './hud';
import { NicknamePrompt, shouldAskNickname } from './nickname';
import { sigil } from './sigil';
import { themeArt, themeArtId, themePartArtId } from './themeArt';
import { ThemePreview, outfitForPart, outfitForTheme, type SkinOutfit } from './themePreview';
import { ResumePrompt } from './resumePrompt';
import { shouldAutoShow, Tutorial } from './tutorial';

/** Everything the UI can ask the app to do. The UI never touches a session or the renderer directly. */
export interface UiActions {
  startArcade(id: ArcadeId): void;
  startTrial(id: PathId): void;
  startRun(mode: RunMode, starter: Starter, difficulty: DifficultyId): void;
  /** 「每日挑战」: today's seeded endless run — scored once a day, practice afterwards. */
  startDaily(): void;
  /** Today's challenge state for the menu badge: due (unscored yet) and the best it paid. */
  dailyChallenge(): { due: boolean; best: number };
  resume(): void;
  quitToMenu(): void;
  retry(): void;
  /** The menu's resume ask over a checkpointed run (`game/checkpoint.ts`). */
  readonly checkpoint: {
    /** Depth the checkpointed run reached, or null when there is nothing to resume. */
    pending(): number | null;
    /** Puts the run back where it stood. */
    accept(): void;
    /** Throws the run away for good. */
    discard(): void;
  };
  choose(id: string): void;
  reroll(): void;
  skip(): void;
  /** Removes an owned upgrade from the build at a draft. False when it cannot go. */
  discard(id: string): boolean;
  /** Bans one offered card off this run's pool for crystals. False when it cannot go. */
  ban(id: string): boolean;
  /** Pins or unpins one offered card, for crystals (at most two). It then stays on the table through its rerolls. Null when the ask cannot go. */
  pin(id: string): boolean | null;
  /** Fires overdrive if the meter is full. */
  overdrive(): void;
  updateSettings(patch: Partial<Settings>): void;
  /** Spends 星尘 on an opening protocol. False when unknown, owned, or unaffordable. */
  buyProtocol(id: string): boolean;
  /** Spends 星尘 on a supply. False when unknown, owned, or unaffordable. */
  buySupply(id: string): boolean;
  /** Spends 星尘 on a cosmetic skin. False when unknown, owned, or unaffordable. */
  buySkin(id: string): boolean;
  /** Equips an owned skin of the kind; null clears back to the stock look. False when not owned. */
  equipSkin(id: string | null, kind: SkinKind): boolean;
  /** Spends 星尘 on a whole theme: every part of it the wallet lacks. False when complete or unaffordable. */
  buyTheme(id: string): boolean;
  /**
   * Wears a theme whole — its paddle, ball and background in the three slots at once — or, with
   * null, returns every slot to the stock look. False when a part is not owned.
   */
  equipTheme(id: string | null): boolean;
  /**
   * The shop's try-on: an outfit the live scene wears on top of the save's equips, looks the
   * wallet does not hold yet included. Nothing is written; null returns to the save's own.
   */
  previewOutfit(outfit: SkinOutfit | null): void;
  /** Points the menu/results nudge at a catalog item, or clears the nudge when it is the same one. */
  toggleWishlist(id: string): void;
  /** Toggles a supply in the carried loadout. False when unowned or the earned slots are full. */
  toggleLoadout(id: string): boolean;
  /** Points the one-run free trial at an unowned supply; the same id again clears it. */
  setTrialSupply?(id: string): void;
  /** Spends 星尘 on a companion. False when unknown, already available, or unaffordable. */
  buyCompanion?(id: string): boolean;
  /** Carries a companion into the next run, or takes her out. False when unavailable or the seats are full. */
  toggleParty?(id: string): boolean;
  /** Sets whether a carried companion throws on her own or waits for the player. */
  setCompanionAuto?(id: string, auto: boolean): void;
  /** Moves a carried companion to `to` in the turn order. */
  moveParty?(id: string, to: number): void;
  /** Carries a companion with one of her skills; left out, the next of hers round. */
  setCompanionSkill?(id: string, kind?: CompanionSkillKind): void;
  /** Every companion this save may carry, in loop order. */
  companionsOwned?(): CompanionDef[];
  /** Composes and downloads the run's score-card PNG. Resolves false when it could not be made. */
  downloadScorecard(): Promise<boolean>;
  /** Frame-rate figures for the performance readout in settings. */
  perf(): PerfInfo;
  /** GPU time of each render pass in ms. Stalls rendering for a moment while it measures. */
  profileGpu(frames?: number): Record<string, number> | null;
  /**
   * The cloud leaderboard, or null when the feature is off. Either channel — CheddaBoards, or the
   * B站 Toy boards when the page runs as a Bilibili Toy.
   */
  readonly cloud: Leaderboard | null;
  /** Retries queued score submits in the background; the leaderboard screen opening is a good moment. */
  flushCloudSubmits?(): void;
}

/** One card the acquisition ceremony presents: a boss's foil card, or a relic manuscript. */
export interface CardRevealItem {
  kind: 'boss' | 'relic';
  id: string;
}

/** Frame-rate figures behind the performance readout. */
export interface PerfInfo {
  /** Frames per second over the last few seconds of play. */
  fps: number;
  /** Mean rate of the slowest five percent of frames: how bad the stutters get. */
  lowFps: number;
  /** Share of frames that were late, 0..1. */
  jank: number;
  /** Frames the figures rest on. 0 right after load. */
  samples: number;
  tier: Tier;
  /** True while the render step is below the player's choice. */
  adjusted: boolean;
  /** True once lowering the quality failed to raise the frame rate. */
  gaveUp: boolean;
}

export type ScreenId =
  | 'menu'
  | 'starter'
  | 'draft'
  | 'pause'
  | 'over'
  | 'codex'
  | 'collection'
  | 'settings'
  | 'history'
  | 'cloud'
  | 'shop'
  | 'research'
  | 'arcade'
  | 'training';

const SCREENS: ScreenId[] = [
  'menu',
  'starter',
  'draft',
  'pause',
  'over',
  'codex',
  'collection',
  'settings',
  'history',
  'cloud',
  'shop',
  'research',
  'arcade',
  // The training ground mounts its own section at runtime; the WeChat package never builds it,
  // so `show` treats a missing element as already hidden instead of throwing.
  'training',
];

/** The shop's shelf: which card list `#shop-body` holds. */
type ShopTab = 'protocols' | 'supplies' | 'companions' | 'skins' | 'progress';

/** One run's 星尘 payout, quoted on the results screen. Lives in `core/storage` next to the save
 * shape it settles into; the game rule (`game/finish.ts`) and the WeChat shell share it. */
export type { EconomyPayout } from '../core/storage';

export interface BannerOptions {
  title: string;
  sub?: string;
  note?: string;
  color?: number;
  /** Seconds the banner stays on screen. */
  duration?: number;
  /** Short, punchy call-outs (combo tiers, "PERFECT"). May queue; large banners replace each other. */
  small?: boolean;
  /** Call-outs with the same key replace each other, so a repeated "PERFECT" restarts instead of stacking. */
  key?: string;
}

const DEFAULT_ACCENT = 0x27e0ff;

/**
 * The manuscript cards' ink colours, one per 拾遗 story line: the accent a line's sigils, frames
 * and sheens wear in the 典藏's relic collection. UI-dress only — the drop tables never read it.
 */
const RELIC_LINE_COLORS: Record<string, number> = {
  shatter: 0xe05a4b,
  keepers: 0xf4d087,
  regions: 0x4fc3b5,
  ferry: 0x7aa6e0,
  wings: 0xd9d6ef,
  notes: 0xb98ce0,
};

/**
 * Owns every DOM surface: the in-game HUD and the seven full screens.
 *
 * Screens are rebuilt from data when they are shown; nothing in the DOM is otherwise kept in
 * sync by hand. Sound cues for UI interaction are issued here too, so every click sounds the same.
 */
export class UI implements HudHost {
  readonly hud: HUD;
  private current: ScreenId | null = null;
  private returnTo: ScreenId = 'menu';
  /** Start with the chapter milestones, then keep the last played mode. */
  private starterMode: RunMode;
  private readonly research: ResearchPanel;
  private readonly arcade: ArcadePanel;
  private arcadeBack: 'menu' | 'research' = 'menu';
  private resultPath?: BuildPath;
  private rotationTimer = 0;
  /** Difficulty preselected on the starter screen; remembered across sessions via settings. */
  private difficulty: DifficultyId;
  /** Clock rate preselected for the endless and swarm starters; remembered via settings. */
  private speed: 'normal' | 'double' | 'triple';
  /** The starter screen's auto-overdrive switch; remembered via settings, read as a run opens. */
  private autoOverdrive: boolean;
  /** The swarm feed preselected on the starter screen; remembered via settings, read as a run opens. */
  private swarmVariant: SwarmVariant;
  /** Roster sort on the starter screen; remembered across sessions via settings. */
  private starterSort: StarterSortId;
  private codexTab: 'upgrades' | 'reactions' | 'buffs' | 'bosses' | 'relics' | 'rules' = 'upgrades';
  /** The 画廊 screen's page: the card gallery, the relic fragments, or the achievement ladders. */
  // Round 66: the cards tab shows in Toy (the cards are review-clean images); only the copy
  // around them stays hidden, so the labels render empty under __TOY__.
  private collectionTab: 'cards' | 'relics' | 'achievements' = 'cards';
  private historyTab: 'campaign' | 'endless' | 'swarm' | 'frenzy' = 'campaign';
  private shopTab: ShopTab = 'protocols';
  /** The shelf `renderShop` last drew; a same-tab redraw (a purchase, a wishlist toggle) keeps
   * the card list's scroll position, and only a tab switch rewinds it to the top. */
  private lastShopTab: ShopTab | null = null;
  private accent = DEFAULT_ACCENT;
  /** Levels of the run currently on screen, for tooltips. */
  private levels: Record<string, number> = {};
  /** Last shown draft, so a language switch can re-render it in place. */
  private lastDraft: { info: SessionEvents['draft']; session: Session } | null = null;
  /**
   * The build-strip tile a discard is waiting on, with the owned upgrades that hold it in the
   * build (none when it can go), and whether the keyboard asked.
   */
  private discardAsk: { def: UpgradeDef; holders: UpgradeDef[]; keyboard: boolean } | null = null;
  /** Whether the build strip's tiles are unfolded. A phone keeps them folded behind a button; the desktop ignores this. */
  private discardOpen = false;
  /** The offered card a ban is waiting on; that card's corner shows the confirm instead of the price. */
  private banAsk: { def: UpgradeDef; keyboard: boolean } | null = null;
  /** Last shown results, same purpose; `showResults` is sound-free so it can simply re-run. */
  private lastResults: Parameters<UI['showResults']> | null = null;
  /** The diagnostics readout of the run on screen, for the copy button. */
  private lastDiag = '';

  private readonly tooltip = byId('tooltip');
  private readonly bannerHost = byId('banner');
  private readonly toastHost = byId('toasts');
  /** Arena rectangle already handed to CSS, so unchanged values are not rewritten every frame. */
  private readonly arenaVars: Record<string, string> = {};
  /** Refreshes the performance readout while the settings screen is up. */
  private perfTicker = 0;
  /** The cloud leaderboard screen, built only when this build can reach the service. */
  private readonly cloudPanel: CloudPanel | null;
  /** The first-run tutorial overlay. A plain menu tool, so it never joins `ScreenId`. */
  private readonly tutorial: Tutorial;
  /** The release notes, overlaid the same way: on their own after an update, or from the menu's version link. */
  private readonly changelog: Changelog;
  /** The resume ask over an accidentally closed run; a plain menu tool like the tutorial. */
  private readonly resumePrompt: ResumePrompt;
  /** The looks shelf's try-on: the demo scene behind the shop wears the previewed outfit. */
  private readonly themePreview: ThemePreview;
  /** The entry nickname prompt, built with the cloud screen: same channel, same identity. */
  private readonly nicknamePrompt: NicknamePrompt | null;

  constructor(
    private readonly actions: UiActions,
    private readonly audio: AudioDirector,
    private readonly save: SaveData,
    /** The training ground's panel, where this build has one; null on the WeChat package. */
    private readonly trainingPanel: TrainingPanel | null,
  ) {
    this.difficulty = save.settings.difficulty;
    this.starterMode = save.records.history[0]?.mode ?? 'campaign';
    this.research = new ResearchPanel(
      save,
      (id) => actions.startTrial(id),
      () => {
        if (this.returnTo === 'over') this.actions.quitToMenu();
        this.showStarter(this.starterMode);
      },
      (id) => this.showArcade(id),
    );
    this.arcade = new ArcadePanel(
      save,
      (id) => actions.startArcade(id),
      (id) => {
        this.research.open(pathById(id));
        this.show('research');
      },
    );
    this.speed = save.settings.speed;
    this.autoOverdrive = save.settings.autoOverdrive;
    this.swarmVariant = save.settings.swarmVariant;
    this.starterSort = save.settings.starterSort;
    this.hud = new HUD(this);
    this.cloudPanel = actions.cloud ? new CloudPanel(actions.cloud, audio) : null;
    this.nicknamePrompt = !__XHS__ && actions.cloud ? new NicknamePrompt(audio, actions.cloud) : null;
    if (__XHS__) {
      const hide = () => {
        for (const button of document.querySelectorAll<HTMLElement>('[data-action="cloud"]')) {
          button.hidden = true;
        }
        if (this.current === 'cloud') {
          this.back();
          this.cloudStatusNotice();
        }
      };
      if (actions.cloud) actions.cloud.onUnavailable = hide;
      else hide();
    }
    // Any exit from the deck — finish, skip, Esc — marks it seen once, via the usual settings
    // route. Whatever nickname ask is waiting steps in right behind it, while the menu is still
    // the screen in view.
    this.tutorial = new Tutorial(audio, () => {
      this.actions.updateSettings({ tutorialSeen: true });
      this.maybeAskNickname();
    });
    // Same route for the notes: dismissed by the button or by Esc is "seen" either way.
    this.changelog = new Changelog(audio, () => this.actions.updateSettings({ changelogSeen: APP_VERSION }));
    // The resume ask hands the choice straight to the app: continue puts the run back, discard
    // clears it for good. Either way the menu's overlay queue carries on behind the prompt.
    this.resumePrompt = new ResumePrompt(audio, {
      accept: () => this.actions.checkpoint.accept(),
      discard: () => this.actions.checkpoint.discard(),
    });
    // The try-on hands the App a temporary outfit and takes it back on close; the save never moves.
    this.themePreview = new ThemePreview(audio, (outfit) => this.actions.previewOutfit(outfit));
    // The version link is the one place the version shows on screen, and static markup cannot know it.
    setText(byId('menu-version-tag'), `v${APP_VERSION}`);
    // Phones and tablets do without the effects their compositor cannot afford (see the
    // `[data-pointer]` rules in the stylesheet). Re-marked if the primary input ever changes.
    const pointer = window.matchMedia('(pointer: coarse)');
    const markPointer = (): void => {
      document.documentElement.dataset.pointer = pointer.matches ? 'coarse' : 'fine';
    };
    markPointer();
    if (pointer.addEventListener) pointer.addEventListener('change', markPointer);
    else pointer.addListener(markPointer);
    this.bind();
  }

  // ───────────────────────────── wiring ─────────────────────────────

  private bind(): void {
    const on = (action: string, fn: () => void): void => {
      document.querySelectorAll<HTMLElement>(`[data-action="${action}"]`).forEach((node) => {
        node.addEventListener('click', (event) => {
          event.stopPropagation();
          this.audio.ui('uiClick');
          fn();
        });
      });
    };
    // 「开始游戏」一个入口：进 starter 屏后由模式页签做二次选择；上局玩过的模式默认选中。
    on('campaign', () => this.showStarter(this.starterMode));
    on('daily', () => this.actions.startDaily());
    on('arcade', () => this.showArcade());
    on('research', () => {
      this.returnTo = this.current === 'over' ? 'over' : 'menu';
      this.research.open(this.current === 'over' ? this.resultPath : undefined);
      this.show('research');
    });
    on('missions', () => {
      this.shopTab = 'progress';
      this.lastShopTab = null;
      this.showShop();
    });
    document.querySelectorAll<HTMLButtonElement>('#starter-mode-tabs .tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const mode = tab.dataset.mode as RunMode | undefined;
        if (mode) this.showStarter(mode);
      });
    });
    on('endless', () => this.showStarter('endless'));
    on('swarm', () => this.showStarter('swarm'));
    on('shop', () => this.showShop());
    on('training', () => this.showTraining());
    on('codex', () => this.showCodex());
    on('collection', () => this.showCollection());
    on('history', () => this.showHistory());
    on('cloud', () => this.showCloud());
    on('tutorial', () => this.tutorial.openTutorial());
    on('changelog', () => this.changelog.open());
    on('settings', () => this.showSettings());
    on('back', () => this.back());
    on('resume', () => this.actions.resume());
    on('quit', () => this.actions.quitToMenu());
    on('retry', () => this.actions.retry());
    on('reroll', () => this.actions.reroll());
    on('skip', () => this.actions.skip());
    // The phone's way into the build strip: unfold the tiles above the footer. The strip's own
    // button folds them back; the desktop never sees either half of this pair.
    byId('draft-build-quick').addEventListener('click', () => {
      if (this.discardOpen || !this.lastDraft) return;
      this.discardOpen = true;
      this.audio.ui('uiClick');
      this.renderDraftBuild(this.lastDraft.session);
      byId('draft-build').scrollIntoView({ block: 'nearest' });
    });
    if (!__XHS__) on('shot', () => void this.takeScorecard());
    on('diag', () => this.copyDiagnostics());
    // The on-screen prompt is a button too, so touch players have a way to fire overdrive.
    byId('od-hint').addEventListener('click', () => this.actions.overdrive());
    // Touch players have no Esc/P, so the pause button piggybacks on the keyboard path: it
    // re-fires the synthetic Escape keydown the app's window listener already routes, which
    // gives toggle semantics (pause while playing, resume while paused) with zero new wiring.
    on('pause', () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    });

    byId('codex-tabs').addEventListener('click', (event) => {
      const tab = (event.target as HTMLElement).closest<HTMLButtonElement>('.tab');
      if (!tab?.dataset.tab) return;
      this.audio.ui('uiClick');
      const picked = tab.dataset.tab;
      if (
        picked !== 'upgrades' &&
        picked !== 'reactions' &&
        picked !== 'buffs' &&
        picked !== 'bosses' &&
        picked !== 'relics' &&
        picked !== 'rules'
      )
        return;
      this.audio.ui('uiClick');
      this.codexTab = picked;
      this.renderCodex();
    });

    byId('collection-tabs').addEventListener('click', (event) => {
      const tab = (event.target as HTMLElement).closest<HTMLButtonElement>('.tab');
      if (!tab?.dataset.tab) return;
      const picked = tab.dataset.tab;
      if (picked !== 'cards' && picked !== 'relics' && picked !== 'achievements') return;
      this.audio.ui('uiClick');
      this.collectionTab = picked;
      this.renderCollection();
    });

    // The foil lives on the pointer: one delegated pair of listeners drives every card's shine
    // position and tilt through CSS custom properties, and a tap replays the sweep for touch.
    const cards = byId('collection-body');
    let hoveredCard: HTMLElement | null = null;
    const settleCard = (card: HTMLElement | null): void => {
      if (!card) return;
      card.style.setProperty('--tx', '0deg');
      card.style.setProperty('--ty', '0deg');
    };
    cards.addEventListener('pointermove', (event) => {
      const card = (event.target as HTMLElement).closest<HTMLElement>('.holo-card.unlocked');
      if (hoveredCard && hoveredCard !== card) {
        settleCard(hoveredCard);
        hoveredCard = null;
      }
      if (!card) return;
      hoveredCard = card;
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      card.style.setProperty('--shx', `${Math.round(x * 100)}%`);
      card.style.setProperty('--shy', `${Math.round(y * 100)}%`);
      card.style.setProperty('--tx', `${Math.round((y - 0.5) * -10)}deg`);
      card.style.setProperty('--ty', `${Math.round((x - 0.5) * 13)}deg`);
    });
    cards.addEventListener('pointerleave', () => {
      settleCard(hoveredCard);
      hoveredCard = null;
    });
    cards.addEventListener('click', (event) => {
      const card = (event.target as HTMLElement).closest<HTMLElement>('.holo-card');
      const boss = card?.dataset.boss;
      const relic = card?.dataset.relic;
      if (!card || (!boss && !relic)) return;
      this.openCardPreview(boss ?? relic!, relic !== undefined);
    });

    byId('history-tabs').addEventListener('click', (event) => {
      const tab = (event.target as HTMLElement).closest<HTMLButtonElement>('.tab');
      if (!tab?.dataset.tab) return;
      this.audio.ui('uiClick');
      this.historyTab =
        tab.dataset.tab === 'endless'
          ? 'endless'
          : tab.dataset.tab === 'swarm'
            ? 'swarm'
            : tab.dataset.tab === 'frenzy'
              ? 'frenzy'
              : 'campaign';
      this.renderHistory();
    });

    byId('shop-tabs').addEventListener('click', (event) => {
      const tab = (event.target as HTMLElement).closest<HTMLButtonElement>('.tab');
      if (!tab?.dataset.tab) return;
      this.audio.ui('uiClick');
      this.shopTab =
        tab.dataset.tab === 'supplies'
          ? 'supplies'
          : tab.dataset.tab === 'companions'
            ? 'companions'
            : tab.dataset.tab === 'skins'
              ? 'skins'
              : tab.dataset.tab === 'progress'
                ? 'progress'
                : 'protocols';
      this.renderShop();
    });

    const patch = (change: Partial<Settings>): void => this.actions.updateSettings(change);
    // Capture the elements: `event.currentTarget` is only reliably typed inside the dispatch.
    const language = byId<HTMLSelectElement>('set-language');
    const music = byId<HTMLInputElement>('set-music');
    const sfx = byId<HTMLInputElement>('set-sfx');
    const shake = byId<HTMLInputElement>('set-shake');
    const flash = byId<HTMLInputElement>('set-flash');
    const paddleFx = byId<HTMLInputElement>('set-paddlefx');
    const glow = byId<HTMLInputElement>('set-glow');
    const quality = byId<HTMLSelectElement>('set-quality');
    const seed = byId<HTMLInputElement>('set-seed');
    language.addEventListener('change', () => {
      const value = language.value;
      if (isLang(value)) patch({ language: value });
    });
    music.addEventListener('input', () => patch({ music: Number(music.value) }));
    sfx.addEventListener('input', () => patch({ sfx: Number(sfx.value) }));
    shake.addEventListener('change', () => patch({ shake: shake.checked }));
    flash.addEventListener('change', () => patch({ flashes: flash.checked }));
    paddleFx.addEventListener('change', () => patch({ paddleFx: paddleFx.checked }));
    glow.addEventListener('change', () => patch({ glow: glow.checked }));
    quality.addEventListener('change', () => {
      const value = quality.value;
      if (value === 'low' || value === 'medium' || value === 'high') patch({ quality: value });
      // The note about automatic adjustments follows the choice at once, not on the next tick.
      this.renderPerf();
    });
    seed.addEventListener('change', () => patch({ seed: seed.value.trim() }));
    byId('btn-perf').addEventListener('click', () => this.runProfile());

    // One delegated listener gives every button the same hover tick.
    document.addEventListener('pointerover', (event) => {
      if (event.pointerType !== 'mouse') return;
      const button = (event.target as HTMLElement).closest?.('button');
      if (button && !button.contains(event.relatedTarget as Node | null) && !button.disabled)
        this.audio.ui('uiHover');
    });
  }

  private show(id: ScreenId | null): void {
    if (__XHS__ && this.current === 'cloud' && id !== 'cloud') this.cloudPanel?.close();
    this.current = id;
    window.clearTimeout(this.rotationTimer);
    if (id === 'menu' || id === 'over' || id === 'research') this.refreshGoals();
    // A screen this build never mounted (the training ground on the WeChat package) counts as
    // already hidden rather than a missing element.
    for (const name of SCREENS) {
      const screen = document.getElementById(`screen-${name}`);
      if (screen) screen.hidden = name !== id;
    }
    document.body.dataset.screen = id ?? 'play';
    // The HUD stays up behind the pause menu so the build is still readable.
    this.hud.setVisible(id === null || id === 'pause');
    // The version link is the menu's alone. It sits outside the screens so that it can pin to the
    // corner of the window instead of scrolling away with a menu taller than that.
    byId('menu-version').hidden = id !== 'menu';
    if (id !== null) this.hideTooltip();
    // A question left open on the draft's build strip does not follow the player off that screen.
    if (id !== 'draft') this.discardAsk = null;
    // The performance figures follow the game live while the settings screen is up.
    window.clearInterval(this.perfTicker);
    this.perfTicker = 0;
    if (id === 'settings') {
      this.renderPerf();
      this.perfTicker = window.setInterval(() => this.renderPerf(), 500);
    }
  }

  get screen(): ScreenId | null {
    return this.current;
  }

  /** True while a run is on screen and no modal is blocking it. */
  get inPlay(): boolean {
    return this.current === null;
  }

  private back(): void {
    if (this.current === 'starter') this.showMenu();
    else if (this.current === 'arcade') {
      if (this.arcadeBack === 'research') this.show('research');
      else this.showMenu();
    } else if (this.current === 'research') {
      if (this.returnTo === 'over' && this.lastResults) {
        this.show('over');
      } else this.showMenu();
    } else if (
      this.current === 'codex' ||
      this.current === 'collection' ||
      this.current === 'settings' ||
      this.current === 'history' ||
      this.current === 'cloud' ||
      this.current === 'shop' ||
      this.current === 'training'
    ) {
      if (this.returnTo === 'pause' || this.returnTo === 'over') this.show(this.returnTo);
      else this.showMenu();
    }
  }

  // ───────────────────────────── layout & theme ─────────────────────────────

  /** Passes the arena rectangle to CSS and collapses side panels when there is no room. */
  applyLayout(layout: Layout): void {
    // This runs every frame, so a variable is only written when its value actually changes.
    const vars: Record<string, string> = {
      '--ax': `${layout.ax.toFixed(1)}px`,
      '--ay': `${layout.ay.toFixed(1)}px`,
      '--aw': `${layout.aw.toFixed(1)}px`,
      '--ah': `${layout.ah.toFixed(1)}px`,
      '--band-top': `${layout.hudTop.toFixed(0)}px`,
      '--band-bottom': `${layout.hudBottom.toFixed(0)}px`,
    };
    const style = document.documentElement.style;
    for (const [name, value] of Object.entries(vars)) {
      if (this.arenaVars[name] === value) continue;
      this.arenaVars[name] = value;
      style.setProperty(name, value);
    }
    // Portrait HUD bands live in CSS via these vars; the panels stay mounted there instead of
    // being hidden, so their portrait styling must be ready whenever the bands exist.
    const portrait = layout.hudTop > 0;
    // The buff strip needs the stats column's margin to show its full chips; otherwise it folds.
    this.hud.setRoom(
      portrait || layout.ax >= 300,
      portrait || layout.ax >= 220,
      !portrait && layout.ax >= 220,
      // The shield log rides the left column on desktop; on a phone it has the band under the arena.
      portrait || layout.ax >= 220,
    );
  }

  setAccent(color: number): void {
    this.accent = color;
    const style = document.documentElement.style;
    style.setProperty('--accent', hexCss(color));
    const rgb = `${(color >> 16) & 255} ${(color >> 8) & 255} ${color & 255}`;
    style.setProperty('--accent-rgb', __XHS__ ? rgb.split(' ').join(',') : rgb);
  }

  // ───────────────────────────── per-frame ─────────────────────────────

  /** Refreshes the HUD. Call once per frame while a run's world is visible. */
  frame(session: Session, dps: number, now: number, trial?: Trial, arcade?: ArcadeRun): void {
    this.levels = session.run.upgrades;
    this.hud.update(
      session,
      dps,
      now,
      trial ? trialLabel(trial.id, trial.value) : arcade ? arcadeLabel(arcade.id, session.world) : undefined,
    );
  }

  resetHud(): void {
    this.hud.reset();
  }

  // ───────────────────────────── screens ─────────────────────────────

  /** Keep the featured trial and the mission shortcut current across local midnight. */
  private refreshGoals(): void {
    const now = new Date();
    if (this.current === 'menu') {
      this.research.preview(byId('menu-research'));
      setText(byId('arc-count'), '★ ' + this.save.records.research.stars.length + '/6  ›');
      const daily = this.save.economy.daily;
      const today = dayKey(now);
      const done = daily.date === today ? daily.missions.filter((mission) => mission.done).length : 0;
      setText(
        byId('menu-missions'),
        t('shop.dailyTitle') + '  ' + done + '/' + dailyMissionsFor(today).length + '  ›',
      );
    } else if (this.current === 'over' && this.lastResults) {
      const [session, , , rank, , previousPeaks] = this.lastResults;
      const preview = byId('over-research');
      preview.hidden = !rank;
      this.resultPath = rank
        ? this.research.preview(preview, session.run.upgrades, previousPeaks)
        : undefined;
    } else if (this.current === 'research') {
      this.research.render();
    } else return;
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    this.rotationTimer = window.setTimeout(() => this.refreshGoals(), midnight.getTime() - now.getTime());
  }

  showMenu(): void {
    const records = this.save.records;
    const parts: string[] = [];
    if (records.bestCampaign > 0) {
      const bestEntry = records.history.find(
        (entry) => entry.mode === 'campaign' && entry.level === records.bestCampaign,
      );
      const boss = Math.floor(
        bestEntry && !bestEntry.won ? (records.bestCampaign - 1) / 5 : records.bestCampaign / 5,
      );
      parts.push(
        t('menu.recordCampaignDepth', { n: records.bestCampaign }) +
          (records.bestCampaign >= CAMPAIGN_LENGTH ? '' : t('menu.recordBossNote', { n: boss })),
      );
    }
    if (records.bestEndless > 0) parts.push(t('menu.recordEndlessDepth', { n: records.bestEndless }));
    if (records.bestSwarm > 0) parts.push(t('research.swarm', { n: records.bestSwarm }));
    if (records.bestFrenzy > 0) parts.push(t('menu.recordFrenzy', { n: records.bestFrenzy }));
    if (records.bestScore > 0) parts.push(t('menu.recordBestScore', { n: formatScore(records.bestScore) }));
    if (records.wins > 0) parts.push(t('menu.recordWins', { n: records.wins }));
    if (records.runs > 0) parts.push(t('menu.recordRuns', { n: records.runs }));
    byId('menu-records').textContent = parts.length > 0 ? parts.join(' · ') : t('menu.recordsEmpty');
    this.renderSeasonLine();
    // A build without credentials simply has no cloud section: no dead menu entry.
    byId('menu-cloud').hidden = this.cloudPanel === null || !!this.actions.cloud?.unavailable;
    this.syncMenuMeta();
    // First launch of a fresh save opens the deck on top of the menu; veterans keep their menu.
    // After an update the release notes come first, and a deck that is due waits behind them: the
    // notes dismiss into it, as long as the menu is still what is on screen. The nickname ask
    // comes last of the three, so an unnamed player meets it on a menu with nothing else queued.
    // An interrupted run jumps the whole queue: what happened to it is the one thing a returning
    // player wants asked first, and whatever was queued waits behind the answer.
    const notesDue = changelogUnseen(this.save.settings);
    const tutorialDue = shouldAutoShow(this.save.settings, this.save.records);
    const resumeLevel = this.actions.checkpoint.pending();
    const queueOverlays = (): void => {
      if (notesDue) {
        this.changelog.open(() => {
          if (tutorialDue && this.current === 'menu') this.tutorial.openTutorial();
          else this.maybeAskNickname();
        });
      } else if (tutorialDue) {
        this.tutorial.openTutorial();
      }
    };
    if (resumeLevel !== null) {
      this.resumePrompt.open(() => {
        // Continuing hands the screen to the resumed run: nothing queued may stack on play.
        if (this.current === 'menu') queueOverlays();
      }, resumeLevel);
    } else {
      queueOverlays();
    }
    this.setAccent(DEFAULT_ACCENT);
    this.show('menu');
    if (resumeLevel === null && !notesDue && !tutorialDue) this.maybeAskNickname();
  }

  /**
   * The menu's season line: the current ladder's countdown, plus the finished season's payout
   * once one has settled. Always shown — the countdown is the invitation to the season tab;
   * only the payout half is optional.
   */
  private renderSeasonLine(): void {
    const line = byId('menu-season');
    const now = new Date();
    const index = seasonIndexAt(now);
    let text = t('menu.season', { tag: seasonTagOf(index), d: seasonDaysLeft(index, now) });
    const settled = this.save.economy.season.settled;
    if (settled) {
      text +=
        ' · ' +
        (settled.rank !== null
          ? t('menu.seasonSettled', { rank: settled.rank, n: settled.reward })
          : t('menu.seasonSettledPlain', { n: settled.reward }));
    }
    line.hidden = false;
    line.textContent = text;
  }

  /**
   * Opens the nickname ask when it is due: a Chedda channel to record scores on, no name chosen,
   * the menu on screen and nothing else stacked on top of it. Called on every path that lands on
   * the menu — direct, or behind the release notes and the tutorial — and from the tutorial's own
   * exit, so a first-run player meets the ask on a menu with nothing else queued.
   */
  private maybeAskNickname(): void {
    if (this.current !== 'menu') return;
    if (this.nicknamePrompt?.showing) return;
    if (!shouldAskNickname(this.actions.cloud)) return;
    this.nicknamePrompt?.open();
  }

  showPlay(): void {
    this.show(null);
  }

  /** Opens the training ground: the panel refills, the screen shows. Nowhere without a panel. */
  showTraining(summary: TrainingSummary | null = null): void {
    if (!this.trainingPanel) {
      this.showMenu();
      return;
    }
    this.returnTo = 'menu';
    this.trainingPanel.open(summary);
    this.setAccent(DEFAULT_ACCENT);
    this.show('training');
  }

  showTrialResult(result: TrialResult): void {
    this.returnTo = 'menu';
    this.research.open(pathById(result.id), result);
    this.setAccent(DEFAULT_ACCENT);
    this.show('research');
  }

  private showArcade(skill?: PathId): void {
    this.arcadeBack = this.current === 'research' ? 'research' : 'menu';
    if (this.arcadeBack === 'menu') this.returnTo = 'menu';
    this.arcade.open(skill);
    this.show('arcade');
  }

  showArcadeResult(result: ArcadeResult): void {
    this.returnTo = 'menu';
    this.setAccent(DEFAULT_ACCENT);
    this.arcade.open(undefined, result);
    this.show('arcade');
  }

  showStarter(mode: RunMode): void {
    this.starterMode = mode;
    // The mode tabs are the second step of「开始游戏」: one menu entry, the ladder picked here.
    document.querySelectorAll<HTMLButtonElement>('#starter-mode-tabs .tab').forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.dataset.mode === mode));
    });
    byId('starter-eyebrow').textContent = this.starterEyebrow();
    this.renderDifficulty();
    this.renderSwitches();
    this.renderStarterSort();
    const grid = byId('starter-grid');
    const primaries = sortStarters(DRIVES, this.starterSort, this.save.economy.picksByStarter, starterName);
    byId('drive-grid').replaceChildren(...primaries.map((s) => this.starterCardCompact(s)));
    const unlocked = [...STARTERS, ...PROTOCOLS.filter((p) => this.save.economy.protocols.includes(p.id))];
    const roster = sortStarters(unlocked, this.starterSort, this.save.economy.picksByStarter, starterName);
    // A second shop protocol pushes the roster past what tall cards fit on any screen — six of
    // them would squeeze the desktop's single row to slivers: compact tiles keep every protocol
    // findable without a long pull-down scroll.
    const compact = roster.length > STARTERS.length + 1;
    grid.classList.toggle('compact', compact);
    grid.replaceChildren(
      ...roster.map((starter, i) => {
        const card = compact ? this.starterCardCompact(starter) : this.starterCard(starter, i);
        card.style.animationDelay = `${i * 80}ms`;
        return card;
      }),
    );
    this.renderLoadout();
    this.renderParty();
    this.show('starter');
  }

  /** The starter screen's one-line heading: the tab's own, and on the swarm tab the feed's. */
  private starterEyebrow(): string {
    const mode = this.starterMode;
    return mode === 'campaign'
      ? t('starter.campaignEyebrow')
      : mode === 'swarm'
        ? t(this.swarmVariant === 'frenzy' ? 'starter.frenzyEyebrow' : 'starter.swarmEyebrow')
        : t('starter.endlessEyebrow');
  }

  /**
   * The companions' row on the starter screen. A chip is one companion: her name carries her
   * into the party or takes her out; once carried, arrows move her in the turn order, the
   * small pill says whether she throws on her own or waits for the player's word, and a
   * companion with more than the one skill wears a second pill naming the one she is carried
   * with — one press takes the next of hers round.
   */
  private renderParty(): void {
    const row = byId('party-row');
    const econ = this.save.economy;
    const clears = this.campaignClears();
    const available =
      this.actions.companionsOwned?.() ??
      companionsAvailable(econ.companions, this.save.records.bestCampaign, clears);
    row.hidden = available.length === 0;
    if (row.hidden) return;
    const limit = partySeats(econ.companions, this.save.records.bestCampaign, clears);
    const chips = available.map((companion) => {
      const at = econ.party.indexOf(companion.id);
      const carried = at >= 0;
      const manual = econ.partyManual.includes(companion.id);
      const chosen = chosenSkill(companion.id, econ.partySkills);
      const chip = el('div', {
        class: `party-chip${carried ? ' on' : ''}`,
        style: `--c:${hexCss(companion.def.color)}`,
        title: `${companionSkillName(companion.id, chosen.kind)} · ${companionSkillDesc(companion.id, chosen.kind)}`,
      });
      if (carried) {
        chip.append(
          this.partyArrow('‹', t('shop.companion.moveLeft'), () =>
            this.actions.moveParty?.(companion.id, at - 1),
          ),
          el('b', { class: 'party-order', text: String(at + 1) }),
        );
      }
      const name = el(
        'button',
        { class: 'party-name', type: 'button', 'aria-pressed': String(carried) },
        el('span', { text: t(`characterBoss.${companion.id}.name`) }),
      );
      name.addEventListener('click', () => {
        if (!this.actions.toggleParty?.(companion.id)) this.audio.ui('deny');
        else this.audio.ui('uiClick');
        this.renderParty();
      });
      chip.append(name);
      if (carried) {
        chip.append(
          this.partyArrow('›', t('shop.companion.moveRight'), () =>
            this.actions.moveParty?.(companion.id, at + 1),
          ),
        );
        const mode = el(
          'button',
          {
            class: `party-mode${manual ? ' manual' : ''}`,
            type: 'button',
            title: t(manual ? 'shop.companion.manualTip' : 'shop.companion.autoTip'),
          },
          el('span', { text: t(manual ? 'shop.companion.manual' : 'shop.companion.auto') }),
        );
        mode.addEventListener('click', () => {
          this.actions.setCompanionAuto?.(companion.id, manual);
          this.audio.ui('uiClick');
          this.renderParty();
        });
        chip.append(mode);
        // The skill she is carried with, where she has another to be carried with instead.
        const next = nextSkill(companion.id, chosen.kind);
        if (next) {
          const skill = el(
            'button',
            { class: 'party-skill', type: 'button', title: t('companion.skillTip') },
            el('span', { text: companionSkillName(companion.id, chosen.kind) }),
          );
          skill.addEventListener('click', () => {
            this.actions.setCompanionSkill?.(companion.id, next.kind);
            this.audio.ui('uiClick');
            this.renderParty();
          });
          chip.append(skill);
        }
      }
      return chip;
    });
    row.replaceChildren(
      el('span', { class: 'loadout-title', text: t('starter.partyTitle') }),
      ...chips,
      el('span', {
        class: 'loadout-slots',
        text: t('shop.companion.seats', { used: econ.party.length, limit }),
      }),
    );
  }

  /** One of a carried chip's arrows: a step in the turn order. */
  private partyArrow(glyph: string, label: string, step: () => void): HTMLElement {
    const arrow = el(
      'button',
      { class: 'party-arrow', type: 'button', 'aria-label': label, title: label },
      el('span', { text: glyph }),
    );
    arrow.addEventListener('click', () => {
      step();
      this.audio.ui('uiClick');
      this.renderParty();
    });
    return arrow;
  }

  /** The roster's sort chips: shown once any shop protocol joins the four free starters. */
  private renderStarterSort(): void {
    const row = byId('starter-sort');
    row.hidden = this.save.economy.protocols.length === 0;
    if (row.hidden) return;
    row.replaceChildren(
      el('span', { class: 'sort-label', text: t('starter.sort.label') }),
      ...STARTER_SORT_IDS.map((id) => {
        const chip = el('button', {
          class: `sort-chip${this.starterSort === id ? ' on' : ''}`,
          type: 'button',
          'aria-pressed': String(this.starterSort === id),
          text: t(`starter.sort.${id}`),
        });
        chip.addEventListener('click', () => {
          if (this.starterSort === id) return;
          this.starterSort = id;
          this.actions.updateSettings({ starterSort: id });
          this.audio.ui('uiClick');
          this.showStarter(this.starterMode);
        });
        return chip;
      }),
    );
  }

  /** The tier selector row plus the chosen tier's modifier list underneath it. */
  private renderDifficulty(): void {
    const row = byId('diff-row');
    row.replaceChildren(
      ...DIFFICULTIES.map((tier) => {
        const selected = tier.id === this.difficulty;
        const button = el(
          'button',
          {
            class: `diff-btn${selected ? ' on' : ''}`,
            type: 'button',
            style: `--c:#${tier.color.toString(16).padStart(6, '0')}`,
            'aria-pressed': String(selected),
          },
          el('b', { text: difficultyName(tier) }),
          el('span', { text: `${tier.en} · ×${tier.scoreMult}` }),
        );
        button.addEventListener('click', () => {
          if (this.difficulty === tier.id) return;
          this.difficulty = tier.id;
          this.actions.updateSettings({ difficulty: tier.id });
          this.audio.ui('uiClick');
          this.renderDifficulty();
        });
        return button;
      }),
    );
    setText(byId('diff-detail'), difficultyDetail(this.difficulty).join(' · '));
  }

  /**
   * The switches under the modifier line. The swarm tab leads with its feed — the standard
   * ladder or the frenzy variant. The clock toggle — endless and swarm only; the campaign tab
   * leaves it out and its runs always open at the standard pace — cycles standard → double →
   * triple. The auto-overdrive toggle stands on every tab: lit, and a full meter fires itself
   * the frame it fills, the way the bot always has. All say what the save says, are read once
   * when a run opens, and a run already in play keeps what it opened with.
   */
  private renderSwitches(): void {
    const chips: HTMLElement[] = [];
    if (this.starterMode === 'swarm') {
      const on = this.swarmVariant === 'frenzy';
      const frenzy = el(
        'button',
        {
          class: `diff-btn frenzy-btn${on ? ' on' : ''}`,
          type: 'button',
          style: '--c:#ff5c7a',
          'aria-pressed': String(on),
          title: t('starter.frenzyHint'),
        },
        el('b', { text: t('starter.frenzy') }),
        el('span', { text: t(on ? 'starter.frenzyOn' : 'starter.frenzyOff') }),
      );
      frenzy.addEventListener('click', () => {
        this.swarmVariant = on ? 'standard' : 'frenzy';
        this.actions.updateSettings({ swarmVariant: this.swarmVariant });
        this.audio.ui('uiClick');
        // The heading names the feed, so it moves with the switch.
        byId('starter-eyebrow').textContent = this.starterEyebrow();
        this.renderSwitches();
      });
      chips.push(frenzy);
    }
    if (this.starterMode !== 'campaign') {
      const label =
        this.speed === 'triple'
          ? t('starter.speedTriple')
          : this.speed === 'double'
            ? t('starter.speedDouble')
            : t('starter.speedNormal');
      const on = this.speed !== 'normal';
      const speed = el(
        'button',
        {
          class: `diff-btn speed-btn${on ? ' on' : ''}`,
          type: 'button',
          style: '--c:#ffb84d',
          'aria-pressed': String(on),
          title: t('starter.speedHint'),
        },
        el('b', { text: label }),
        el('span', { text: `${SPEED_SCALE_BY_SETTING[this.speed]}×` }),
      );
      speed.addEventListener('click', () => {
        this.speed = this.speed === 'normal' ? 'double' : this.speed === 'double' ? 'triple' : 'normal';
        this.actions.updateSettings({ speed: this.speed });
        this.audio.ui('uiClick');
        this.renderSwitches();
      });
      chips.push(speed);
    }
    // Lit in the overdrive's own cyan when on.
    const auto = el(
      'button',
      {
        class: `diff-btn auto-od-btn${this.autoOverdrive ? ' on' : ''}`,
        type: 'button',
        style: '--c:#27e0ff',
        'aria-pressed': String(this.autoOverdrive),
        title: t('starter.autoOdHint'),
      },
      el('b', { text: t('starter.autoOd') }),
      el('span', { text: t(this.autoOverdrive ? 'starter.autoOdOn' : 'starter.autoOdOff') }),
    );
    auto.addEventListener('click', () => {
      this.autoOverdrive = !this.autoOverdrive;
      this.actions.updateSettings({ autoOverdrive: this.autoOverdrive });
      this.audio.ui('uiClick');
      this.renderSwitches();
    });
    chips.push(auto);
    byId('speed-row').replaceChildren(...chips);
  }

  private renderAmplifiers(session: Session, entrance: boolean): void {
    const section = byId<HTMLDetailsElement>('draft-amplifiers');
    const options = session.amplifiers;
    section.hidden = !options.length;
    if (entrance || section.hidden) section.open = false;
    section.replaceChildren();
    if (section.hidden) return;
    section.append(
      el(
        'summary',
        {},
        el('strong', { text: t('draft.amplifiers') + ' · ' + options.length }),
        el('span', { text: options.map(upgradeName).join(' / ') }),
      ),
      el('p', { text: t('draft.amplifierHint') }),
      el(
        'div',
        { class: 'amp-grid' },
        ...options.map((def) => {
          const next = (session.run.upgrades[def.id] ?? 0) + 1;
          const color = RARITY_INFO[def.rarity].color;
          return el(
            'button',
            {
              type: 'button',
              style: '--c:' + hexCss(color),
              onClick: () => this.actions.choose(def.id),
            },
            el('img', { src: sigil(def.id, color), alt: '', draggable: 'false' }),
            el('strong', { text: upgradeName(def) }),
            el('span', { text: `Lv${next}/${def.maxLevel}` }),
            el('span', { class: 'amp-desc', html: upgradeDescribe(def, next) }),
          );
        }),
      ),
    );
  }

  showDraft(info: SessionEvents['draft'], session: Session): void {
    // A new set of cards starts the build strip's question — and its folding — over.
    this.discardAsk = null;
    this.discardOpen = false;
    this.banAsk = null;
    this.lastDraft = { info, session };
    this.renderDraft(info, session);
    this.show('draft');
    this.audio.ui('draft');
  }

  /**
   * Rebuilds the draft screen's body; `showDraft` adds the screen switch and the sound cue.
   * `entrance` is false when the cards were already on the table — a discard moved the build
   * under them — so they are redrawn, levels and costs reading the new build, without being
   * dealt in again.
   */
  private renderDraft(info: SessionEvents['draft'], session: Session, entrance = true): void {
    // Tooltips over the build strip read their levels here: no HUD frame runs during a draft.
    this.levels = session.run.upgrades;
    const cards = byId('draft-cards');
    cards.classList.toggle('still', !entrance);
    cards.replaceChildren();
    info.options.forEach((def, i) => {
      const level = session.run.upgrades[def.id] ?? 0;
      const card = this.upgradeCard(def, level, () => this.actions.choose(def.id));
      this.research.markDraft(card, this.levels, def.id);
      const fusion = session.world.tricks && completesFusion(this.levels, def.id);
      const drive = session.world.drive?.def;
      if (drive && !level && drive.upgrades.some((id) => id === def.id)) {
        const text = starterName(drive) + ' · ' + t('drive.' + drive.id + '.' + def.id);
        card
          .querySelector('.card-level')
          ?.prepend(el('span', { class: 'lab-focus', style: '--path:' + hexCss(drive.color), text }));
        card.setAttribute('aria-label', card.getAttribute('aria-label') + ' · ' + text);
      }
      if (fusion) {
        const label = t('arcade.fused', { name: t('arcade.' + fusion.id) });
        card
          .querySelector('.card-level')
          ?.prepend(
            el('span', { class: 'lab-focus', style: '--path:' + hexCss(fusion.color), text: '✦ ' + label }),
          );
        card.setAttribute('aria-label', card.getAttribute('aria-label') + ' · ' + label);
      }
      card.style.animationDelay = `${i * 90}ms`;
      // The card is a button, and a button cannot nest one — the ban and pin corners sit beside
      // it in a wrapper, which also keeps the flex row's equal heights working across the slots.
      cards.append(
        el(
          'div',
          { class: 'card-slot' },
          card,
          ...(__TOY__ ? [] : [this.pinCorner(def, session)]),
          this.banCorner(def, session),
        ),
      );
    });
    this.renderAmplifiers(session, entrance);
    const reward = info.reward;
    setText(
      byId('draft-eyebrow'),
      // The opening draft names its source: the free head start, or the protocol's own self-picks.
      info.intro
        ? session.introRarities
          ? t('shop.wildcardEyebrow')
          : t('shop.headstartEyebrow')
        : reward
          ? // A wave sector's drafts count off the bonus its clear granted.
            t('draft.rewardEyebrow', { code: session.world.level.code, n: reward.pick, total: reward.picks })
          : session.run.mode === 'swarm'
            ? // A swarm draft names the wave it arrived on, not a sector that never ended.
              t(isFrenzy(session.run) ? 'draft.frenzyEyebrow' : 'draft.swarmEyebrow', {
                n: session.world.streamWave,
              })
            : t('draft.eyebrow', { code: session.world.level.code }),
    );
    this.renderSectorReward(reward);
    byId('draft-supply').onclick = () => this.openSupplies(session);
    setText(byId('draft-crystals'), formatNumber(session.run.crystals));
    setText(byId('reroll-cost'), `◆ ${info.rerollCost}`);
    // An opening pick is forfeited when skipped, not traded — promising crystals here would lie.
    setText(byId('skip-reward'), info.intro ? '' : `+◆ ${info.skipReward}`);
    byId<HTMLButtonElement>('btn-reroll').disabled = session.run.crystals < info.rerollCost;
    this.renderDraftBuild(session);
  }

  /**
   * The build strip under the cards: every owned upgrade, each one a discard away — the cross on
   * a tile says so. Picking a tile moves the question up into the bar above the tiles (on a
   * phone, over them), and nothing leaves the build before its confirm button — on a screen where
   * a slip of the pointer is otherwise harmless.
   */
  private renderDraftBuild(session: Session): void {
    const owned = this.hud.ownedUpgrades(session.run.upgrades);
    const strip = byId('draft-build');
    strip.hidden = owned.length === 0;
    // The footer's third button is the phone's way in: it costs no height while the strip is
    // folded, which is every quiet moment on a phone, and stays narrow enough that the footer's
    // own pair keeps one line (the count rides in the tooltip). The desktop ignores it (CSS) and
    // always shows the tiles.
    const quick = byId<HTMLButtonElement>('draft-build-quick');
    quick.hidden = owned.length === 0;
    if (owned.length === 0) {
      this.discardAsk = null;
      this.discardOpen = false;
      strip.classList.remove('asking', 'open', 'quick-closed');
      return;
    }
    const count = `${t('draft.buildToggle')} · ${owned.length}`;
    setText(quick, t('draft.buildToggle'));
    if (quick.title !== count) quick.title = count;
    if (quick.getAttribute('aria-label') !== count) quick.setAttribute('aria-label', count);
    strip.classList.toggle('quick-closed', !this.discardOpen);
    this.renderDraftBar(session);
    byId('draft-build-icons').replaceChildren(
      ...owned.map(({ def, level }) => {
        // A level another owned upgrade stands on cannot go: the tile says why, and that is all it does.
        const holders = dependentsBrokenBy(def.id, session.run.upgrades, level - 1);
        const reason =
          holders.length > 0
            ? t('draft.discardLocked', { name: upgradeName(def), deps: this.nameList(holders) })
            : undefined;
        const tile = this.hud.tile(def, level, true, reason);
        tile.classList.add('draft-tile');
        tile.classList.toggle('locked', reason !== undefined);
        if (reason) {
          tile.setAttribute('aria-disabled', 'true');
          tile.setAttribute('aria-label', `${upgradeName(def)} Lv${level} · ${reason}`);
          tile.append(el('i', { class: 'lock' }));
        } else {
          tile.append(el('i', { class: 'x' }));
        }
        tile.addEventListener('click', () => this.askDiscard(def, tile, session));
        return tile;
      }),
    );
  }

  /**
   * Draws the strip's bar: the caption at rest, or the open question with its buttons. Returns
   * the button the question hinges on, for the keyboard to land on.
   */
  private renderDraftBar(session: Session): HTMLButtonElement | null {
    const ask = this.discardAsk;
    const bar = byId('draft-build-bar');
    const asking = ask !== null;
    bar.classList.toggle('asking', asking);
    byId('draft-build').classList.toggle('asking', asking);
    byId('draft-build').classList.toggle('open', this.discardOpen);
    if (!ask) {
      const toggle = el(
        'button',
        {
          class: 'btn btn-small btn-ghost draft-build-toggle',
          type: 'button',
          'aria-expanded': String(this.discardOpen),
          'aria-controls': 'draft-build-icons',
          onClick: () => {
            this.discardOpen = !this.discardOpen;
            this.audio.ui('uiClick');
            this.renderDraftBuild(session);
          },
        },
        el('span', { text: `${t('draft.buildToggle')} · ${Object.keys(session.run.upgrades).length}` }),
      );
      bar.replaceChildren(
        el('span', { class: 'draft-build-label', text: t('draft.build') }),
        el('span', { class: 'draft-build-hint', text: t('draft.buildHint') }),
        toggle,
      );
      return null;
    }
    const name = upgradeName(ask.def);
    const level = session.run.upgrades[ask.def.id] ?? 0;
    const next = Math.max(0, level - 1);
    if (ask.holders.length > 0) {
      const back = this.stripButton(t('draft.discardBack'), 'btn-ghost', () => this.cancelDiscard());
      bar.replaceChildren(
        el('span', {
          class: 'draft-build-ask locked',
          text: t('draft.discardLocked', { name, deps: this.nameList(ask.holders) }),
        }),
        back,
      );
      return back;
    }
    // Cards on the table that need this level leave with it: said here, before the click that does it.
    const leaves = session.draft.filter((option) =>
      losesRequirement(option, ask.def.id, session.run.upgrades, next),
    );
    // The last level comes off outright; any other drops the upgrade one step.
    const askText =
      level === 1 ? t('draft.discardAsk', { name }) : t('draft.discardAskLower', { name, lv: level, next });
    const depsText = leaves.length > 0 ? t('draft.discardAskDeps', { deps: this.nameList(leaves) }) : '';
    const confirm = this.stripButton(t('draft.discardConfirm'), 'btn-discard', () => this.confirmDiscard());
    bar.replaceChildren(
      el('span', { class: 'draft-build-ask', text: askText + depsText }),
      confirm,
      this.stripButton(t('draft.discardCancel'), 'btn-ghost', () => this.cancelDiscard()),
    );
    return confirm;
  }

  /** A compact text button for the build strip's bar; the draft footer's are twice its height. */
  private stripButton(text: string, style: string, onClick: () => void): HTMLButtonElement {
    return el('button', { class: `btn btn-small ${style}`, type: 'button', text, onClick });
  }

  /** Owned (or offered) upgrades by name, in the list form the locale writes inside a sentence. */
  private nameList(defs: readonly UpgradeDef[]): string {
    return defs.map((def) => upgradeName(def)).join(t('common.listSep'));
  }

  /** Opens the question for one tile. Asked from the keyboard, its confirm button takes focus at once. */
  private askDiscard(def: UpgradeDef, tile: HTMLElement, session: Session): void {
    if (this.discardAsk?.def === def) return;
    this.audio.ui(tile.classList.contains('locked') ? 'deny' : 'uiClick');
    // A question unfolds the tiles, so the strip keeps the height it had and the footer stays put.
    this.discardOpen = true;
    this.discardAsk = {
      def,
      holders: dependentsBrokenBy(def.id, session.run.upgrades, (session.run.upgrades[def.id] ?? 0) - 1),
      keyboard: tile.matches(':focus-visible'),
    };
    const answer = this.renderDraftBar(session);
    if (answer && this.discardAsk.keyboard) answer.focus();
  }

  private confirmDiscard(): void {
    const ask = this.discardAsk;
    const current = this.lastDraft;
    if (!ask || !current) return;
    const session = current.session;
    // A keyboard user's place in the strip outlives the re-draw; for a pointer, a focused tile would only raise a tooltip.
    const strip = byId('draft-build');
    const active = document.activeElement;
    const place =
      active !== null && strip.contains(active) && active.matches(':focus-visible')
        ? [...strip.querySelectorAll<HTMLElement>('[data-id]')].findIndex(
            (tile) => tile.dataset.id === ask.def.id,
          )
        : -1;

    if (!this.actions.discard(ask.def.id)) {
      // Nothing left the build — another upgrade stands on it now, say. The strip says what.
      this.discardAsk = {
        ...ask,
        holders: dependentsBrokenBy(
          ask.def.id,
          session.run.upgrades,
          (session.run.upgrades[ask.def.id] ?? 0) - 1,
        ),
      };
      this.audio.ui('deny');
      const back = this.renderDraftBar(session);
      if (ask.keyboard) back?.focus();
      return;
    }
    this.discardAsk = null;
    this.hideTooltip();
    // The table may have lost cards that needed what went, and the costs read the new build.
    this.lastDraft = { session, info: this.draftView(session, current.info.intro) };
    this.renderDraft(this.lastDraft.info, session, false);
    if (place >= 0) {
      const tiles = [...byId('draft-build-icons').querySelectorAll<HTMLElement>('[data-id]')];
      (
        tiles[Math.min(place, tiles.length - 1)] ?? byId('draft-cards').querySelector<HTMLElement>('button')
      )?.focus();
    }
  }

  /** Closes the build strip's open question. Esc on the draft screen lands here. */
  cancelDiscard(): void {
    const ask = this.discardAsk;
    if (!ask || !this.lastDraft) return;
    this.discardAsk = null;
    this.audio.ui('uiClick');
    this.renderDraftBar(this.lastDraft.session);
    // Hand focus back to the tile the question came from.
    if (ask.keyboard) {
      byId('draft-build-icons').querySelector<HTMLElement>(`[data-id="${ask.def.id}"]`)?.focus();
    }
  }

  /**
   * The pin corner over one offered card — the ban's quiet twin on the other shoulder: a pinned
   * card stays on the table through its rerolls, for `PIN_COST` crystals, at most two at a time.
   * The price hangs under the pill instead of riding inside it: a priced pill is as wide as the
   * ban's, and the two of them leave the centred rarity row no room on a 254px card. (Narrow
   * row cards keep their rarity row in a column of its own, so there the price sits beside the
   * pill — `styles.css`.) Once pinned, the corner only turns the pin off (refunded, unless a
   * reroll has already kept the card), so it shows the word alone and its state rides
   * `aria-pressed` — never a second word. Dimmed while no pin can go: the crystals cannot cover
   * it, or both slots stand.
   */
  private pinCorner(def: UpgradeDef, session: Session): HTMLElement {
    const pinned = session.pins.includes(def.id);
    const price = `◆${formatNumber(session.pinCost)}`;
    const btn = el('button', {
      class: 'card-pin-btn',
      type: 'button',
      'data-id': def.id,
      text: t('draft.pin'),
      title: t('draft.pin'),
      'aria-label': `${t('draft.pin')} · ${upgradeName(def)}${pinned ? '' : ` · ${price}`}`,
      'aria-pressed': String(pinned),
      onClick: () => this.togglePin(def),
    });
    btn.classList.toggle('pinned', pinned);
    const dimmed = !pinned && (session.run.crystals < session.pinCost || session.pins.length >= PIN_MAX);
    btn.disabled = dimmed;
    return el(
      'div',
      { class: 'card-pin' },
      btn,
      // The pill's label already says the price, so the caption is not read out a second time.
      ...(pinned
        ? []
        : [
            el('span', {
              class: `card-pin-price${dimmed ? ' is-dim' : ''}`,
              'aria-hidden': 'true',
              text: price,
            }),
          ]),
    );
  }

  /**
   * Applies a pin ask. The card stays on the table, but the crystals moved — and with them the
   * price of every other corner and of the reroll — so the table is redrawn where it stands,
   * and focus returns to the corner that was pressed.
   */
  private togglePin(def: UpgradeDef): void {
    const result = this.actions.pin(def.id);
    if (result === null) {
      this.audio.ui('deny');
      return;
    }
    this.audio.ui('uiClick');
    const current = this.lastDraft;
    if (!current) return;
    this.renderDraft(current.info, current.session, false);
    byId('draft-cards').querySelector<HTMLButtonElement>(`.card-pin-btn[data-id="${def.id}"]`)?.focus();
  }

  /**
   * The ban corner over one offered card: its current price at rest, the confirm pair once asked.
   * The corner dims when the crystals cannot cover the price or when this is the table's last
   * card — a table banned empty would leave the pick nowhere to land.
   */
  private banCorner(def: UpgradeDef, session: Session): HTMLElement {
    const cost = session.banCost(def);
    const price = `◆${formatNumber(cost)}`;
    const host = el('div', { class: 'card-ban' });
    if (this.banAsk?.def.id === def.id) {
      const confirm = el('button', {
        class: 'btn btn-small card-ban-confirm',
        type: 'button',
        text: `${t('draft.banConfirm')} ${price}`,
        onClick: () => this.confirmBan(),
      });
      host.append(
        confirm,
        el('button', {
          class: 'btn btn-small btn-ghost card-ban-back',
          type: 'button',
          text: t('draft.banCancel'),
          onClick: () => this.cancelBan(),
        }),
      );
      if (this.banAsk.keyboard) confirm.focus();
      return host;
    }
    const locked = session.run.crystals < cost || session.draft.length <= 1;
    const ask = el('button', {
      class: 'card-ban-btn',
      type: 'button',
      text: `${t('draft.ban')} ${price}`,
      title: t('draft.banHint'),
      'aria-label': `${t('draft.banHint')} · ${price}`,
      onClick: () => this.askBan(def, session),
    });
    if (locked) ask.disabled = true;
    host.append(ask);
    return host;
  }

  /** Opens the ban confirm over one offered card; closes any other open ask first. */
  private askBan(def: UpgradeDef, session: Session): void {
    if (this.banAsk?.def.id === def.id) return;
    const current = this.lastDraft;
    if (!current) return;
    this.audio.ui('uiClick');
    this.discardAsk = null;
    this.banAsk = { def, keyboard: document.activeElement?.matches(':focus-visible') ?? false };
    this.renderDraft(current.info, session, false);
  }

  private confirmBan(): void {
    const ask = this.banAsk;
    const current = this.lastDraft;
    if (!ask || !current) return;
    if (!this.actions.ban(ask.def.id)) {
      // The crystals ran out, or the table shrank to its last card: close and let the corner say why.
      this.banAsk = null;
      this.audio.ui('deny');
      this.renderDraft(current.info, current.session, false);
      return;
    }
    this.banAsk = null;
    // The table lost a card and the costs and the wallet read differently now.
    this.lastDraft = { session: current.session, info: this.draftView(current.session, current.info.intro) };
    this.renderDraft(this.lastDraft.info, current.session, false);
  }

  /** Closes the ban confirm; false when none was open. Esc on the draft screen lands here first. */
  cancelBan(): boolean {
    if (!this.banAsk || !this.lastDraft) return false;
    this.banAsk = null;
    this.audio.ui('uiClick');
    this.renderDraft(this.lastDraft.info, this.lastDraft.session, false);
    return true;
  }

  /** The draft as the session holds it now. After a discard, the table is not the one first dealt. */
  private draftView(session: Session, intro: boolean): SessionEvents['draft'] {
    return {
      options: session.draft,
      rerollCost: session.rerollCost,
      skipReward: session.skipReward,
      intro,
      reward: session.sectorReward,
    };
  }

  /** What a wave sector's clear paid, spelt out above the cards. Hidden on every other draft. */
  private renderSectorReward(reward: SectorReward | null): void {
    const host = byId('draft-rewards');
    host.hidden = reward === null;
    if (!reward) return;
    const chips: [string, number][] = [
      [t('draft.rewardCrystals', { n: formatNumber(reward.crystals) }), 0xffc93c],
    ];
    // A full shield restored nothing, and saying "+0" would read as a reward that failed.
    if (reward.shield > 0) chips.push([t('draft.rewardShield', { n: reward.shield }), 0x7dffe0]);
    chips.push([t('draft.rewardPicks', { n: reward.picks }), this.accent]);
    host.replaceChildren(
      el('span', { class: 'draft-rewards-title', text: t('draft.rewardTitle') }),
      ...chips.map(([text, color]) => el('span', { class: 'chip', style: `--c:${hexCss(color)}` }, text)),
    );
  }

  private openSupplies(session: Session): void {
    const dialog = byId<HTMLDialogElement>('supply-dialog');
    const back = byId<HTMLButtonElement>('supply-back');
    back.onclick = () => dialog.close();
    const screen = this.current;
    const refresh = (): void => {
      const menu = supplyMenu(session);
      setText(byId('supply-balance'), menu.balance);
      setText(byId('supply-status'), [menu.status, menu.hint].filter(Boolean).join(' · '));
      byId('supply-options').replaceChildren(
        ...menu.items.map((item) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.disabled = item.disabled;
          const label = document.createElement('span');
          label.textContent = item.text;
          if (item.detail) {
            const detail = document.createElement('small');
            detail.textContent = item.detail;
            label.append(detail);
          }
          btn.append(label);
          const cost = document.createElement('b');
          cost.textContent = item.cost;
          btn.append(cost);
          btn.onclick = () => {
            if (this.current !== screen || !dialog.open || !item.exchange()) return;
            if (screen === 'draft' && this.lastDraft) this.renderDraft(this.lastDraft.info, session, false);
            else setText(byId('pause-balance'), formatNumber(session.run.crystals));
            refresh();
            setText(byId('supply-status'), t('pause.supplyDone') + ' · ' + item.text + ' · ' + supplyMenu(session).status);
            back.focus();
          };
          return btn;
        }),
      );
    };
    refresh();
    dialog.showModal();
  }

  showPause(session: Session): void {
    byId('pause-supply').onclick = () => this.openSupplies(session);
    setText(byId('pause-balance'), formatNumber(session.run.crystals));
    setText(byId('pause-seed'), String(session.run.seed));
    const play = session.world.tricks;
    const drive = session.world.drive;
    byId('screen-pause').querySelector('.dialog')?.scrollTo(0, 0);
    byId('pause-guide').hidden = !drive && !play;
    for (const guide of document.querySelectorAll<HTMLDetailsElement>('#screen-pause details')) guide.open = false;
    byId('pause-tricks').replaceChildren(
      ...(drive ? [driveGuide(drive.def, session.run.upgrades)] : []),
      ...(play ? [trickGuide(play)] : []),
    );
    this.renderLegend();
    this.show('pause');
  }

  /** Rank the finished run landed at in the local leaderboard, or null for unscored runs. */
  showResults(
    session: Session,
    won: boolean,
    newRecords: string[],
    rank: { rank: number; total: number } | null,
    payout: EconomyPayout | null = null,
    previousPeaks?: Record<string, number>,
  ): void {
    this.lastResults = [session, won, newRecords, rank, payout, previousPeaks];
    const run = session.run;
    const level = session.world.level;
    const tier = difficultyOf(run.difficulty);
    const tierSuffix = tier.id !== 'standard' ? t('over.diffSuffix', { name: difficultyName(tier) }) : '';
    // The frenzy names itself in the suffix, the way a speed does; the mode stays the swarm's.
    const speedSuffix =
      (run.speedScale === 2
        ? t('over.speedSuffix')
        : run.speedScale === 3
          ? t('over.speedTripleSuffix')
          : '') + (isFrenzy(run) ? t('over.frenzySuffix') : '');
    // Where a character boss stands the sector is hers, by her own name.
    const localizedLevel = session.world.character
      ? t(`characterBoss.${session.world.character.def.id}.name`)
      : levelName(level.chapter, level.name);
    // The upload line belongs to this run; the app fills it in when the submit settles.
    byId('over-cloud').hidden = true;
    setText(byId('over-eyebrow'), won ? 'CAMPAIGN COMPLETE' : 'RUN TERMINATED');
    setText(byId('over-title'), won ? t('over.titleWon') : t('over.titleLost'));
    setText(
      byId('over-sub'),
      won
        ? `${t('over.subWon')}${speedSuffix}${tierSuffix ? `（${difficultyName(tier)}）` : ''}`
        : `${tierSuffix}${speedSuffix}${
            run.mode === 'campaign'
              ? t('over.campaignMode')
              : run.mode === 'swarm'
                ? t('over.swarmMode')
                : t('over.endlessMode')
          } · ${t('over.stopAt', { code: run.mode === 'campaign' ? `${level.code} ` : '', name: localizedLevel })}`,
    );

    const scoreNote = newRecords.includes('score')
      ? t('over.newRecord')
      : rank && rank.total > 1
        ? t('over.rankNote', { rank: rank.rank, total: rank.total })
        : undefined;
    const tiles: [string, string, string?][] = [
      [t('over.tileScore'), formatScore(run.score), scoreNote],
      [
        t('over.tileLevel'),
        run.mode === 'campaign'
          ? level.code
          : run.mode === 'swarm'
            ? t('hud.waveShort', { n: run.level })
            : t('over.endlessLevel', { n: run.level }),
        newRecords.includes('level') ? t('over.newRecord') : undefined,
      ],
      [t('over.tileDamage'), formatNumber(run.totalDamage)],
      [t('over.tileCombo'), String(run.maxCombo)],
      [t('over.tileBricks'), formatNumber(run.kills)],
      [t('over.tileTime'), formatTime(run.time)],
    ];
    byId('over-stats').replaceChildren(
      ...tiles.map(([label, value, note], i) =>
        el(
          'div',
          { class: 'tile' },
          el('div', { class: 'tile-label', text: label }),
          el('div', { class: `tile-value${i === 0 ? ' accent' : ''}`, text: value }),
          note ? el('div', { class: 'tile-note', text: note }) : null,
        ),
      ),
    );

    // The 星尘 payout: one gold line, its parts joined after it, the wishlist nudge last.
    const dust = byId('over-stardust');
    if (payout && payout.total > 0) {
      const parts: string[] = [t('shop.earnedRun', { n: payout.runPaid })];
      if (payout.gift > 0) parts.push(t('shop.earnedGift', { n: payout.gift }));
      if (payout.firstUse > 0) parts.push(t('shop.earnedFirstUse', { n: payout.firstUse }));
      if (payout.milestones > 0) parts.push(t('shop.earnedMilestone', { n: payout.milestones }));
      if (payout.missions > 0) parts.push(t('shop.earnedDaily', { n: payout.missions }));
      if (payout.achievements > 0) parts.push(t('shop.earnedAchievements', { n: payout.achievements }));
      if (payout.relic) parts.push(t('shop.relicFound', { name: relicTitle(payout.relic) }));
      const wish = this.wishlistLine();
      dust.hidden = false;
      dust.replaceChildren(
        el('span', { class: 'dust-total', text: t('shop.earnedLine', { n: payout.total }) }),
        el('span', { class: 'dust-parts', text: parts.join(' · ') }),
        ...(payout.halved ? [el('span', { class: 'dust-halved', text: t('shop.earnedHalved') })] : []),
        ...(wish ? [el('span', { class: 'dust-wish', text: wish })] : []),
      );
    } else {
      dust.hidden = true;
    }

    // The loss, in words — the last hit, the ten seconds before it, the run's totals, one
    // coping tip and one narrator line. Rebuilt from the run itself, so a language switch
    // re-renders it whole (`applyLanguage` re-runs this method with cached args).
    this.renderCause(session, won);
    this.lastDiag = diagnosticText(run, run.time, won);

    const owned = this.hud.ownedUpgrades(run.upgrades);
    byId('over-build').replaceChildren(...owned.map(({ def, level: lv }) => this.hud.tile(def, lv, true)));
    document.querySelector('.results-build')?.toggleAttribute('hidden', owned.length === 0);

    // One bar per level cleared: height is time taken, colour shifts to red as damage taken rises.
    // A lost run's own last wall joins the chart — the sector that ended the run is its final
    // word, and a chart without it reads as if the run stopped one wall early. Its numbers ride
    // the world as it stood: its own clock, its own damage taken.
    const fatal = won
      ? null
      : {
          level: run.level,
          name: level.name,
          time: session.world.time,
          damageTaken: session.world.damageTaken,
          fatal: true,
        };
    const bars = won
      ? run.history.map((record) => ({ ...record, fatal: false }))
      : [...run.history.map((record) => ({ ...record, fatal: false })), fatal!];
    const longest = Math.max(1, ...bars.map((record) => record.time));
    byId('over-timeline').replaceChildren(
      ...bars.map((record, i) => {
        const color = mixHex(DEFAULT_ACCENT, 0xff3d5a, Math.min(1, record.damageTaken / 3));
        const bar = el('div', {
          // `tl-fatal`, not `fatal`: `.fatal` is the crash overlay's full-screen class (main.ts),
          // and borrowing it turned the chart's last bar into a fixed slab over the screen.
          class: `tl-bar${record.level % 5 === 0 ? ' boss' : ''}${record.fatal ? ' tl-fatal' : ''}`,
          style: `height:${Math.max(10, (record.time / longest) * 100).toFixed(1)}%;--c:${hexCss(color)}`,
          title: t('over.timelineTip', {
            level: record.level,
            name: record.name,
            time: record.time.toFixed(1),
            n: record.damageTaken,
          }),
        });
        bar.style.animationDelay = `${Math.min(i, 20) * 35}ms`;
        return bar;
      }),
    );
    this.show('over');
  }

  showCodex(): void {
    if (this.current === 'menu') this.returnTo = 'menu';
    this.renderCodex();
    this.show('codex');
  }

  /** The 典藏 screen: the boss card gallery, the relic fragments, the achievement ladders. */
  showCollection(): void {
    if (this.current === 'menu') this.returnTo = 'menu';
    this.renderCollection();
    this.show('collection');
  }

  /** The local leaderboard. Opened from the menu or straight from a finished run. */
  showHistory(): void {
    this.returnTo = this.current === 'over' ? 'over' : 'menu';
    this.renderHistory();
    this.show('history');
  }

  /** The cloud leaderboard. Hidden entirely when this build has no credentials. */
  showCloud(): void {
    if (!this.cloudPanel || this.actions.cloud?.unavailable) return;
    this.returnTo = this.current === 'over' ? 'over' : 'menu';
    // The player is about to look at the board: any submit that failed earlier gets its retry now.
    this.actions.flushCloudSubmits?.();
    this.cloudPanel.open();
    this.show('cloud');
  }

  refreshCloud(): void {
    if (this.current === 'cloud' && !this.actions.cloud?.unavailable) void this.cloudPanel?.refresh();
  }

  private cloudStatusNotice(): void {
    const notice = el('div', { class: 'xhs-notice', role: 'status', text: t('cloud.xhsUnavailable') });
    document.body.append(notice);
    window.setTimeout(() => notice.remove(), 4000);
  }

  /**
   * Writes the upload result onto the results screen. Called when the submit settles, which can be
   * a second or two after the screen appears — hence a separate entry point rather than a field of
   * `showResults`.
   */
  cloudStatus(text: string, tone: 'ok' | 'warn' = 'ok'): void {
    const line = byId('over-cloud');
    line.hidden = false;
    line.dataset.tone = tone;
    setText(line, text);
  }

  // ───────────────────────────── 星尘商店 ─────────────────────────────

  showShop(): void {
    if (this.current === 'menu') this.returnTo = 'menu';
    this.renderShop();
    this.show('shop');
  }

  /** Re-draws the shop in place when it is on screen; the wallet mirror calls this after adopting cloud state. */
  refreshShopIfOpen(): void {
    if (this.current === 'shop') this.renderShop();
  }

  private renderShop(): void {
    document.querySelectorAll<HTMLButtonElement>('#shop-tabs .tab').forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.dataset.tab === this.shopTab));
    });
    const econ = this.save.economy;
    setText(byId('shop-balance'), t('shop.stardustLine', { n: formatNumber(econ.stardust) }));
    const body = byId('shop-body');
    // `replaceChildren` collapses the scrollable content and the browser clamps the scroller to
    // 0, so the old offset has to be captured first and re-applied after the cards are in.
    const keepScroll = this.lastShopTab === this.shopTab ? body.scrollTop : 0;
    body.replaceChildren();
    if (this.shopTab === 'protocols') body.append(...this.protocolCards());
    else if (this.shopTab === 'supplies') body.append(...this.supplyCards());
    else if (this.shopTab === 'companions') body.append(...this.companionCards());
    else if (this.shopTab === 'skins') body.append(...this.skinCards());
    else body.append(...this.progressRows());
    // Setting a too-large offset is safe: the browser clamps it to the new scrollable range.
    body.scrollTop = keepScroll;
    this.lastShopTab = this.shopTab;
  }

  private protocolCards(): HTMLElement[] {
    const econ = this.save.economy;
    return PROTOCOLS.map((protocol) =>
      this.shopItem({
        id: protocol.id,
        color: protocol.color,
        glyph: `starter:${protocol.id}`,
        name: starterName(protocol),
        en: protocol.en,
        desc: starterDesc(protocol),
        price: protocol.price,
        owned: econ.protocols.includes(protocol.id),
        ownedLabel: t('shop.owned'),
        onBuy: () => this.actions.buyProtocol(protocol.id),
      }),
    );
  }

  private supplyCards(): HTMLElement[] {
    const econ = this.save.economy;
    const clears = this.campaignClears();
    const limit = slotLimit(this.save.records.runs, clears);
    const used = supplyCost(econ.loadout);
    const header = el(
      'div',
      { class: 'shop-slots' },
      el('span', { text: t('shop.slots', { used, limit }) }),
      ...SLOT_GATES.map((gate) => {
        const value = gate.kind === 'runs' ? this.save.records.runs : clears;
        return el('span', {
          class: `shop-gate${value >= gate.count ? ' met' : ''}`,
          text: gate.kind === 'runs' ? t('shop.gateRuns', { n: gate.count }) : t('shop.gateClear'),
        });
      }),
    );
    const cards = SUPPLIES.map((supply) => {
      const owned = econ.supplies.includes(supply.id);
      const carried = econ.loadout.includes(supply.id);
      return this.shopItem({
        id: supply.id,
        color: 0xffd24a,
        glyph: `supply:${supply.id}`,
        name: t(`shop.supply.${supply.id}.name`),
        en: supply.en,
        desc: t(`shop.supply.${supply.id}.desc`),
        // Anything heavier than one slot states its weight on the card: the counter alone only
        // jumps after carrying, which reads as a bug rather than a price.
        slotNote: supply.slots > 1 ? t('shop.slotCost', { n: supply.slots }) : undefined,
        price: supply.price,
        owned,
        ownedLabel: carried ? t('shop.carried') : t('shop.owned'),
        onBuy: () => this.actions.buySupply(supply.id),
        onCarry: owned
          ? () => {
              if (!this.actions.toggleLoadout(supply.id)) {
                this.audio.ui('deny');
                return false;
              }
              this.audio.ui('uiClick');
              return true;
            }
          : undefined,
        carried,
        // An unowned supply can be tried free for one run; the mark rides on the trialed card.
        onTrial: owned ? undefined : () => this.actions.setTrialSupply?.(supply.id),
        trialed: econ.trialSupply === supply.id,
      });
    });
    return [header, ...cards];
  }

  /**
   * The companions' shelf. A companion is the player's once her own level has been cleared in any
   * run, or bought here by someone who cannot reach it — the card says which. Those carried
   * toggle in and out of the party, bounded by the earned seats.
   */
  private companionCards(): HTMLElement[] {
    const econ = this.save.economy;
    const clears = this.campaignClears();
    const available =
      this.actions.companionsOwned?.() ??
      companionsAvailable(econ.companions, this.save.records.bestCampaign, clears);
    const owned = new Set(available.map((one) => one.id));
    const limit = partySeats(econ.companions, this.save.records.bestCampaign, clears);
    const header = el(
      'div',
      { class: 'shop-slots' },
      el('span', { text: t('shop.companion.seats', { used: econ.party.length, limit }) }),
      el('span', {
        class: `shop-gate${available.length >= 3 ? ' met' : ''}`,
        text: t('shop.companion.gateCompanions'),
      }),
      el('span', { class: `shop-gate${clears >= 1 ? ' met' : ''}`, text: t('shop.gateClear') }),
      el('p', { class: 'shop-rule', text: t('shop.companion.rule') }),
    );
    const cards = COMPANIONS.map((companion) => {
      const has = owned.has(companion.id);
      const carried = econ.party.includes(companion.id);
      const chosen = chosenSkill(companion.id, econ.partySkills);
      return this.shopItem({
        id: companion.id,
        color: companion.def.color,
        glyph: `companion:${companion.id}`,
        name: t(`characterBoss.${companion.id}.name`),
        en: t(`characterBoss.${companion.id}.code`),
        // The one skill reads as every card always did. Where she has several they are listed
        // line by line, the one she is carried with marked, and an owned one is chosen by a
        // press on its line.
        ...(companion.skills.length > 1
          ? {
              skills: companion.skills.map((skill) => ({
                name: companionSkillName(companion.id, skill.kind),
                desc: companionSkillDesc(companion.id, skill.kind),
                chosen: skill.kind === chosen.kind,
                pick:
                  has && skill.kind !== chosen.kind
                    ? () => this.actions.setCompanionSkill?.(companion.id, skill.kind)
                    : undefined,
              })),
            }
          : {
              desc: `${companionSkillName(companion.id, chosen.kind)} · ${companionSkillDesc(companion.id, chosen.kind)}`,
            }),
        slotNote: has ? undefined : t('shop.companion.unlockNote', { n: companion.home }),
        price: companion.price,
        owned: has,
        ownedLabel: carried
          ? t('shop.carried')
          : econ.companions.includes(companion.id)
            ? t('shop.owned')
            : t('shop.companion.cleared'),
        onBuy: () => this.actions.buyCompanion?.(companion.id) ?? false,
        onCarry: has
          ? () => {
              if (!this.actions.toggleParty?.(companion.id)) {
                this.audio.ui('deny');
                return false;
              }
              this.audio.ui('uiClick');
              return true;
            }
          : undefined,
        carried,
      });
    });
    return [header, ...cards];
  }

  /**
   * The cosmetic shelf. Themes come first, each as one card for the whole set, then the three
   * shelves — ball, paddle, background — where every part is also sold and worn on its own,
   * next to the recolourings. So one tap dresses a whole theme, and any mix of parts works too.
   */
  private skinCards(): HTMLElement[] {
    const econ = this.save.economy;
    const classicCard = (
      id: string,
      equip: () => boolean,
      equipped: boolean,
      nameKey: string,
      descKey: string,
    ): HTMLElement =>
      this.shopItem({
        id,
        color: 0xe6faff,
        glyph: `skin:${id}`,
        name: t(nameKey),
        en: 'CLASSIC',
        desc: t(descKey),
        price: 0,
        owned: true,
        ownedLabel: t('shop.owned'),
        onBuy: () => false,
        wishable: false,
        onEquip: equip,
        equipped,
        equipLabel: equipped ? t('shop.equipped') : t('shop.equip'),
      });
    const classicBall = classicCard(
      defaultBallSkin,
      () => this.actions.equipSkin(null, 'ball'),
      econ.skinBall === null,
      'shop.skin.classic.name',
      'shop.skin.classic.desc',
    );
    const classicPaddle = classicCard(
      defaultPaddleSkin,
      () => this.actions.equipSkin(null, 'paddle'),
      econ.skinPaddle === null,
      'shop.skin.classicPaddle.name',
      'shop.skin.classicPaddle.desc',
    );
    const cards = SKINS.map((skin) => {
      const owned = econ.skins.includes(skin.id);
      // Ball and paddle skins wear their glow; the backdrop theme previews itself on chapter one.
      const color =
        skin.kind === 'bg'
          ? applyBgSkin(CHAPTERS[0]!.bg, CHAPTERS[0]!.accent, skin).accent
          : skin.colors.glow;
      const equipped =
        (skin.kind === 'ball' && econ.skinBall === skin.id) ||
        (skin.kind === 'paddle' && econ.skinPaddle === skin.id) ||
        (skin.kind === 'bg' && econ.skinBg === skin.id);
      return this.shopItem({
        id: skin.id,
        color,
        glyph: `skin:${skin.id}`,
        name: t(`shop.skin.${skin.id}.name`),
        en: skin.en,
        desc: t(`shop.skin.${skin.id}.desc`),
        price: skin.price,
        owned,
        ownedLabel: t('shop.owned'),
        onBuy: () => this.actions.buySkin(skin.id),
        wishable: false,
        onPreview: () =>
          this.themePreview.openPreview(t(`shop.skin.${skin.id}.name`), outfitForPart(skin.id, skin.kind)),
        // The theme has no stock card of its own, so equipping it again clears it; ball and
        // paddle looks clear through their free 「原色」 card instead.
        onEquip: owned
          ? () =>
              skin.kind === 'bg'
                ? this.actions.equipSkin(equipped ? null : skin.id, 'bg')
                : this.actions.equipSkin(skin.id, skin.kind)
          : undefined,
        equipped,
        equipLabel: !owned
          ? t('shop.equip')
          : skin.kind === 'bg'
            ? t(equipped ? 'shop.unequip' : 'shop.equip')
            : t(equipped ? 'shop.equipped' : 'shop.equip'),
      });
    });
    const byKind = (kind: SkinKind): HTMLElement[] => [
      ...cards.filter((_, i) => SKINS[i]!.kind === kind),
      ...THEME_PARTS.filter((part) => part.kind === kind).map((part) => this.themePartCard(part)),
    ];
    const head = (label: string): HTMLElement =>
      el('div', { class: 'shop-skin-head' }, el('span', { text: label }));
    return [
      head(t('shop.skinGroup.themes')),
      ...THEME_FACTS.map((theme) => this.themeCard(theme)),
      head(t('shop.skinGroup.ball')),
      classicBall,
      ...byKind('ball'),
      head(t('shop.skinGroup.paddle')),
      classicPaddle,
      ...byKind('paddle'),
      head(t('shop.skinGroup.bg')),
      ...byKind('bg'),
    ];
  }

  /** A whole theme on one card: its preview, which of its three parts are owned, and the set's one button. */
  private themeCard(theme: ThemeFacts<ThemeId>): HTMLElement {
    const econ = this.save.economy;
    const c = theme.colors;
    const owned = (kind: ThemePartKind): boolean => econ.skins.includes(themePartId(theme.id, kind));
    const complete = themeMissing(econ.skins, theme.id).length === 0;
    const worn =
      owned('paddle') &&
      owned('ball') &&
      owned('bg') &&
      econ.skinPaddle === themePartId(theme.id, 'paddle') &&
      econ.skinBall === themePartId(theme.id, 'ball') &&
      econ.skinBg === themePartId(theme.id, 'bg');
    const left = themeRemainder(econ.skins, theme.id);
    const part = (kind: ThemePartKind, label: string): HTMLElement =>
      el(
        'span',
        { class: `shop-theme-part${owned(kind) ? ' owned' : ''}` },
        el('i', {}),
        el('span', { text: label }),
      );
    // The set card's two doors into the try-on: the strip itself, and a ghost button beside the
    // exchange/wear one. Both dress the whole theme on the demo scene behind the shop.
    const tryOn = (): void => {
      this.themePreview.openPreview(t(`shop.theme.${theme.id}.name`), outfitForTheme(theme.id));
    };
    const art = el(
      'button',
      { class: 'shop-theme-art', type: 'button', 'aria-label': t('shop.preview'), title: t('shop.preview') },
      el('img', { src: themeArt(themeArtId(theme.id)) ?? '', alt: '', draggable: 'false' }),
    );
    art.addEventListener('click', () => {
      this.audio.ui('uiClick');
      tryOn();
    });
    const peek = el(
      'button',
      { class: 'shop-preview', type: 'button' },
      el('span', { text: t('shop.preview') }),
    );
    peek.addEventListener('click', () => {
      this.audio.ui('uiClick');
      tryOn();
    });
    const side: HTMLElement[] = [peek];
    if (complete) {
      // Owned: one tap wears the whole set; a second tap takes all three off again.
      const wear = el(
        'button',
        { class: `shop-equip${worn ? ' on' : ''}`, type: 'button' },
        el('span', { text: t(worn ? 'shop.theme.worn' : 'shop.theme.wear') }),
      );
      wear.addEventListener('click', () => {
        if (!this.actions.equipTheme(worn ? null : theme.id)) this.audio.ui('deny');
        else this.audio.ui('uiClick');
        this.renderShop();
      });
      side.push(el('span', { class: 'shop-owned', text: t('shop.owned') }), wear);
    } else {
      // Nothing owned buys the set; something owned finishes it, for what is left of its price.
      const begun = owned('paddle') || owned('ball') || owned('bg');
      const buy = el(
        'button',
        {
          class: `btn shop-buy${econ.stardust >= left ? '' : ' locked'}`,
          type: 'button',
          disabled: econ.stardust < left,
        },
        el('span', { text: t(begun ? 'shop.theme.complete' : 'shop.theme.buySet') }),
        el('span', { class: 'cost', text: t('shop.stardustLine', { n: formatNumber(left) }) }),
      );
      buy.addEventListener('click', () => {
        if (this.actions.buyTheme(theme.id)) this.audio.ui('pick');
        else this.audio.ui('deny');
        this.renderShop();
      });
      side.push(buy);
    }
    return el(
      'article',
      {
        class: `shop-theme${complete ? ' owned' : ''}${worn ? ' worn' : ''}`,
        style: `--c:${hexCss(c.accent)};--c3:${hexCss(c.primary)};--glow:${rgbaCss(c.primary, 0.14)}`,
      },
      art,
      el(
        'div',
        { class: 'shop-body' },
        el('h3', { class: 'shop-name', text: t(`shop.theme.${theme.id}.name`) }),
        el('div', { class: 'shop-code', text: theme.en }),
        el('p', { class: 'shop-desc', text: t(`shop.theme.${theme.id}.desc`) }),
        el(
          'div',
          { class: 'shop-theme-parts' },
          part('paddle', t('shop.theme.part.paddle')),
          part('ball', t('shop.theme.part.ball')),
          part('bg', t('shop.theme.part.bg')),
        ),
      ),
      el('div', { class: 'shop-side' }, ...side),
    );
  }

  /** One part of a theme on its shelf: bought and worn exactly like a recolouring, drawn by its theme. */
  private themePartCard(part: ThemePartSkinDef): HTMLElement {
    const econ = this.save.economy;
    const theme = THEME_FACTS.find((entry) => entry.id === part.theme);
    const owned = econ.skins.includes(part.id);
    const equipped =
      (part.kind === 'ball' && econ.skinBall === part.id) ||
      (part.kind === 'paddle' && econ.skinPaddle === part.id) ||
      (part.kind === 'bg' && econ.skinBg === part.id);
    return this.shopItem({
      id: part.id,
      color: theme?.colors.accent ?? 0xe6faff,
      glyph: themePartArtId(part.theme, part.kind),
      name: t(`shop.skin.${part.id}.name`),
      en: part.en,
      desc: t(`shop.skin.${part.id}.desc`),
      price: part.price,
      owned,
      ownedLabel: t('shop.owned'),
      onBuy: () => this.actions.buySkin(part.id),
      wishable: false,
      onPreview: () =>
        this.themePreview.openPreview(t(`shop.skin.${part.id}.name`), outfitForPart(part.id, part.kind)),
      // A background clears by being equipped again, as the backdrop theme does; paddle and ball
      // parts clear through their free 「原色」 card.
      onEquip: owned
        ? () =>
            part.kind === 'bg'
              ? this.actions.equipSkin(equipped ? null : part.id, 'bg')
              : this.actions.equipSkin(part.id, part.kind)
        : undefined,
      equipped,
      equipLabel: !owned
        ? t('shop.equip')
        : part.kind === 'bg'
          ? t(equipped ? 'shop.unequip' : 'shop.equip')
          : t(equipped ? 'shop.equipped' : 'shop.equip'),
    });
  }

  private progressRows(): HTMLElement[] {
    const econ = this.save.economy;
    const head = el(
      'div',
      { class: 'shop-progress-head' },
      el('span', {
        text: t('shop.progressLine', { n: econ.milestones.length, total: MILESTONES.length }),
      }),
      el('span', { class: 'shop-progress-note', text: t('shop.progressNote') }),
    );
    const rows = MILESTONES.map((milestone) => {
      const done = econ.milestones.includes(milestone.id);
      const [name, desc] = t(`shop.ms.${milestone.id}`).split('｜');
      return el(
        'div',
        { class: `shop-ms${done ? ' done' : ''}` },
        el('span', { class: 'shop-ms-mark', text: done ? '✓' : '' }),
        el(
          'div',
          { class: 'shop-ms-body' },
          el('h4', { text: name ?? milestone.id }),
          el('p', { text: desc ?? '' }),
        ),
        el('span', { class: 'shop-ms-reward', text: t('shop.stardustLine', { n: milestone.reward }) }),
      );
    });
    return [...this.dailyRows(), head, ...rows, ...this.achievementRows()];
  }

  /**
   * The achievement ladders, below the milestones in the progress tab. A row shows where the
   * ladder stands and the next tier's line; tier numbers render from the def tables, so the
   * panel can never promise a payout the settlement would not make.
   */
  private achievementRows(): HTMLElement[] {
    const econ = this.save.economy;
    const records = this.save.records;
    const completeCount = ACHIEVEMENTS.filter(
      (def) => (econ.achievements[def.id] ?? 0) >= def.tiers.length,
    ).length;
    const head = el(
      'div',
      { class: 'shop-progress-head' },
      el('span', { text: t('shop.achTitle') }),
      el('span', {
        class: 'shop-progress-note',
        text: t('shop.progressLine', { n: completeCount, total: ACHIEVEMENTS.length }),
      }),
    );
    const rows = ACHIEVEMENTS.map((def) => {
      const reached = econ.achievements[def.id] ?? 0;
      const complete = reached >= def.tiers.length;
      const [name, desc] = t(`shop.ach.${def.id}`).split('｜');
      const next = complete ? null : def.tiers[reached]!;
      return el(
        'div',
        { class: `shop-ms${complete ? ' done' : ''}` },
        el('span', { class: 'shop-ms-mark', text: complete ? '✓' : '' }),
        el(
          'div',
          { class: 'shop-ms-body' },
          el('h4', { text: name ?? def.id }),
          el('p', { text: desc ?? '' }),
          el('p', {
            class: 'shop-progress-note',
            text: complete
              ? t('shop.achMaxed')
              : t('shop.achNext', { v: formatNumber(def.value(records, econ)), at: formatNumber(next!.at) }),
          }),
        ),
        el('span', {
          class: 'shop-ms-reward',
          text: complete ? '' : t('shop.stardustLine', { n: next!.reward }),
        }),
      );
    });
    return [head, ...rows];
  }

  /**
   * Today's missions, at the top of the progress tab. The state is only written when a run
   * settles, so a shop opened before the first run of the day shows the fresh draw with zeroed
   * progress instead of yesterday's leftovers — the draw is deterministic, so this always agrees
   * with what `settleEconomy` will roll.
   */
  private dailyRows(): HTMLElement[] {
    const econ = this.save.economy;
    const today = dayKey();
    const live = econ.daily.date === today;
    const title = el(
      'div',
      { class: 'shop-daily-head' },
      el('span', { text: t('shop.dailyTitle') }),
      el('span', { class: 'shop-progress-note', text: t('shop.dailyNote') }),
    );
    const rows = dailyMissionsFor(today).map((mission) => {
      const state = live ? econ.daily.missions.find((m) => m.id === mission.id) : undefined;
      const progress = Math.min(state?.progress ?? 0, mission.target);
      const done = state?.done ?? false;
      return el(
        'div',
        { class: `shop-daily${done ? ' done' : ''}` },
        el('span', { class: 'shop-daily-mark', text: done ? '✓' : '' }),
        el(
          'div',
          { class: 'shop-daily-body' },
          el('h4', { text: t(`shop.daily.${mission.id}`, { n: `${progress}/${mission.target}` }) }),
          el(
            'div',
            { class: 'shop-daily-bar' },
            el('span', { style: `width:${Math.min(100, (progress / mission.target) * 100).toFixed(1)}%` }),
          ),
        ),
        el('span', { class: 'shop-daily-reward', text: t('shop.stardustLine', { n: DAILY_MISSION_REWARD }) }),
      );
    });
    return [title, ...rows];
  }

  /** One catalog row: glyph, copy, and a buy button — or the owned mark, a carry or an equip toggle. */
  private shopItem(opts: {
    id: string;
    color: number;
    glyph: string;
    name: string;
    en: string;
    /** What the item does. Left out where `skills` says it line by line. */
    desc?: string;
    /**
     * A companion's skills, each its own line — the name over what it does. `chosen` marks the
     * one she is carried with; `pick` chooses another, and is left off a line that only reads.
     */
    skills?: { name: string; desc: string; chosen: boolean; pick?: () => void }[];
    price: number;
    owned: boolean;
    ownedLabel: string;
    onBuy: () => boolean;
    onCarry?: () => boolean;
    carried?: boolean;
    onTrial?: () => void;
    trialed?: boolean;
    /** False hides the wishlist button (skins have their own shelf, no nudge). */
    wishable?: boolean;
    /** Opens the try-on with this look worn over whatever the save already wears. */
    onPreview?: () => void;
    /** Renders the equip toggle; the closure returns false for "not owned". */
    onEquip?: () => boolean;
    equipped?: boolean;
    equipLabel?: string;
    /** Slot-cost pill under the code line; supplies heavier than one slot must say so up front. */
    slotNote?: string;
  }): HTMLElement {
    const econ = this.save.economy;
    const affordable = econ.stardust >= opts.price;
    const wished = econ.wishlist === opts.id;
    const card = el(
      'article',
      { class: `shop-item${opts.owned ? ' owned' : ''}`, style: `--c:${hexCss(opts.color)}` },
      el(
        'div',
        { class: 'shop-glyph' },
        // A theme part's tile shows the part itself; everything else gets its generated sigil.
        el('img', {
          src: themeArt(opts.glyph) ?? sigil(opts.glyph, opts.color),
          alt: '',
          draggable: 'false',
        }),
      ),
      el(
        'div',
        { class: 'shop-body' },
        el('h3', { class: 'shop-name', text: opts.name }),
        el('div', { class: 'shop-code', text: opts.en }),
        opts.slotNote ? el('div', { class: 'shop-slot-note', text: opts.slotNote }) : null,
        opts.skills
          ? el(
              'div',
              { class: 'shop-skills' },
              ...opts.skills.map((skill) => {
                const line = el(
                  skill.pick ? 'button' : 'div',
                  {
                    class: `shop-skill${skill.chosen ? ' on' : ''}`,
                    ...(skill.pick ? { type: 'button', title: t('companion.skillTip') } : {}),
                  },
                  el('b', { text: skill.name }),
                  el('span', { text: skill.desc }),
                );
                line.addEventListener('click', () => {
                  if (!skill.pick) return;
                  skill.pick();
                  this.audio.ui('uiClick');
                  this.renderShop();
                });
                return line;
              }),
            )
          : opts.desc
            ? el('p', { class: 'shop-desc', text: opts.desc })
            : null,
      ),
      el(
        'div',
        { class: 'shop-side' },
        opts.onPreview
          ? el('button', { class: 'shop-preview', type: 'button' }, el('span', { text: t('shop.preview') }))
          : null,
        opts.owned
          ? el('span', { class: 'shop-owned', text: opts.ownedLabel })
          : el(
              'button',
              {
                class: `btn shop-buy${affordable ? '' : ' locked'}`,
                type: 'button',
                disabled: !affordable,
              },
              el('span', { text: t('shop.buy') }),
              el('span', { class: 'cost', text: t('shop.stardustLine', { n: formatNumber(opts.price) }) }),
            ),
        opts.owned || opts.wishable === false
          ? null
          : el(
              'button',
              { class: `shop-wish${wished ? ' on' : ''}`, type: 'button' },
              el('span', { text: t(wished ? 'shop.wished' : 'shop.wish') }),
            ),
        opts.onTrial
          ? el(
              'button',
              { class: `shop-trial${opts.trialed ? ' on' : ''}`, type: 'button' },
              el('span', { text: t(opts.trialed ? 'shop.supply.trialOn' : 'shop.supply.trial') }),
            )
          : null,
        opts.onCarry
          ? el(
              'button',
              {
                class: `shop-carry${opts.carried ? ' on' : ''}`,
                type: 'button',
              },
              el('span', { text: t(opts.carried ? 'shop.carried' : 'shop.carry') }),
            )
          : null,
        opts.onEquip
          ? el(
              'button',
              { class: `shop-equip${opts.equipped ? ' on' : ''}`, type: 'button' },
              el('span', { text: opts.equipLabel ?? t('shop.equip') }),
            )
          : null,
      ),
    );
    const buy = card.querySelector<HTMLButtonElement>('.shop-buy');
    buy?.addEventListener('click', () => {
      if (opts.onBuy()) this.audio.ui('pick');
      else this.audio.ui('deny');
      this.renderShop();
    });
    const peek = card.querySelector<HTMLButtonElement>('.shop-preview');
    peek?.addEventListener('click', () => {
      this.audio.ui('uiClick');
      opts.onPreview?.();
    });
    const wish = card.querySelector<HTMLButtonElement>('.shop-wish');
    wish?.addEventListener('click', () => {
      this.actions.toggleWishlist(opts.id);
      this.audio.ui('uiClick');
      this.renderShop();
    });
    const trial = card.querySelector<HTMLButtonElement>('.shop-trial');
    trial?.addEventListener('click', () => {
      opts.onTrial?.();
      this.audio.ui('uiClick');
      this.renderShop();
    });
    const carry = card.querySelector<HTMLButtonElement>('.shop-carry');
    carry?.addEventListener('click', () => {
      opts.onCarry?.();
      this.renderShop();
    });
    const equip = card.querySelector<HTMLButtonElement>('.shop-equip');
    equip?.addEventListener('click', () => {
      if (opts.onEquip && !opts.onEquip()) this.audio.ui('deny');
      else this.audio.ui('uiClick');
      this.renderShop();
    });
    return card;
  }

  /** The carried-supplies row on the starter screen: owned supplies toggle into the loadout. */
  private renderLoadout(): void {
    const row = byId('loadout-row');
    const econ = this.save.economy;
    const owned = SUPPLIES.filter((supply) => econ.supplies.includes(supply.id));
    // The trial chip needs the row even when nothing is owned: it is a gift, not a toggle.
    const trial = econ.trialSupply && isSupplyId(econ.trialSupply) ? SUPPLY_MAP[econ.trialSupply] : null;
    row.hidden = owned.length === 0 && !trial;
    if (row.hidden) return;
    const used = supplyCost(econ.loadout);
    const limit = slotLimit(this.save.records.runs, this.campaignClears());
    const chips = owned.map((supply) => {
      const carried = econ.loadout.includes(supply.id);
      const chip = el(
        'button',
        {
          class: `loadout-chip${carried ? ' on' : ''}`,
          type: 'button',
          title: t(`shop.supply.${supply.id}.desc`),
        },
        el('span', { text: t(`shop.supply.${supply.id}.name`) }),
      );
      chip.addEventListener('click', () => {
        if (!this.actions.toggleLoadout(supply.id)) this.audio.ui('deny');
        else this.audio.ui('uiClick');
        this.renderLoadout();
      });
      return chip;
    });
    row.replaceChildren(
      el('span', { class: 'loadout-title', text: t('shop.loadoutTitle') }),
      ...chips,
      // The one-run trial rides along without taking a slot, so it is marked but not clickable.
      ...(trial
        ? [
            el(
              'span',
              {
                class: 'loadout-chip trial on',
                title: `${t('shop.supply.trialOn')} · ${t(`shop.supply.${trial.id}.desc`)}`,
              },
              el('span', { text: t(`shop.supply.${trial.id}.name`) }),
              el('span', { class: 'chip-trial', text: t('shop.supply.trial') }),
            ),
          ]
        : []),
      el('span', {
        class: 'loadout-slots',
        text: t('shop.slots', { used, limit }),
      }),
    );
  }

  /** Menu extras that follow the wallet: the 星尘 line, the wishlist nudge and the shop badge. */
  private syncMenuMeta(): void {
    const econ = this.save.economy;
    const started = econ.lifetime > 0 || econ.stardust > 0 || this.save.records.runs > 0;
    setText(byId('menu-stardust'), started ? t('shop.stardustLine', { n: formatNumber(econ.stardust) }) : '');
    const wishLine = byId('menu-wish');
    const wish = this.wishlistLine();
    wishLine.hidden = wish === null;
    if (wish) setText(wishLine, wish);
    // The badge marks something new to spend on: the unpaid first gift, or any affordable item —
    // a single part of a theme, or what is left of a set (which can cost less than its last part).
    const affordable =
      PROTOCOLS.some((p) => !econ.protocols.includes(p.id) && econ.stardust >= p.price) ||
      SUPPLIES.some((s) => !econ.supplies.includes(s.id) && econ.stardust >= s.price) ||
      [...SKINS, ...THEME_PARTS].some((s) => !econ.skins.includes(s.id) && econ.stardust >= s.price) ||
      THEME_FACTS.some((theme) => canBuyTheme(econ.stardust, econ.skins, theme.id));
    const badge = byId('shop-badge');
    badge.hidden = !(affordable || !econ.firstGift);
    if (!badge.hidden) setText(badge, econ.firstGift ? t('shop.menuBadge') : t('shop.giftBadge'));
    // The daily challenge's badge: today's best once the scored run is settled, hidden while
    // the day is still open (an empty badge reads as an invitation, a filled one as a record).
    const dailyBadge = byId('menu-daily-badge');
    const challenge = this.actions.dailyChallenge();
    dailyBadge.hidden = challenge.due;
    if (!challenge.due) setText(dailyBadge, t('menu.dailyBest', { score: formatScore(challenge.best) }));
  }

  /** The wishlist nudge for the menu and the results screen, or null when there is nothing to nudge. */
  private wishlistLine(): string | null {
    const econ = this.save.economy;
    const wish = econ.wishlist;
    if (!wish) return null;
    const protocol = PROTOCOL_MAP[wish];
    const price = protocol?.price ?? (isSupplyId(wish) ? SUPPLY_MAP[wish].price : 0);
    if (!price || econ.protocols.includes(wish) || econ.supplies.includes(wish)) return null;
    // Affordable already: the shop badge carries the nudge; a 还差 0 counter is only noise.
    if (econ.stardust >= price) return null;
    const name = protocol ? starterName(protocol) : t(`shop.supply.${wish}.name`);
    return t('shop.wishLine', { name, n: Math.max(0, price - econ.stardust) });
  }

  /** Campaign clears ever recorded, as far as the economy's counters know. */
  private campaignClears(): number {
    return Object.values(this.save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
  }

  private renderHistory(): void {
    const records = this.save.records;
    document.querySelectorAll<HTMLButtonElement>('#history-tabs .tab').forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.dataset.tab === this.historyTab));
    });
    setText(
      byId('history-summary'),
      t('history.summary', {
        runs: records.runs,
        wins: records.wins,
        bricks: formatNumber(records.bricks),
      }),
    );
    const body = byId('history-body');
    body.replaceChildren();
    body.scrollTop = 0;

    const newest = records.history.reduce((max, entry) => Math.max(max, entry.date), 0);
    // The swarm's two feeds are two tables: a frenzy run never sits on the standard ladder's list.
    const entries = records.history
      .filter((entry) =>
        this.historyTab === 'frenzy'
          ? isFrenzyRecord(entry)
          : this.historyTab === 'swarm'
            ? entry.mode === 'swarm' && !isFrenzyRecord(entry)
            : entry.mode === this.historyTab,
      )
      .sort((a, b) => b.score - a.score || b.date - a.date);
    if (entries.length === 0) {
      body.append(
        el('div', {
          class: 'history-empty',
          text:
            this.historyTab === 'campaign'
              ? t('history.emptyCampaign')
              : this.historyTab === 'swarm'
                ? t('history.emptySwarm')
                : this.historyTab === 'frenzy'
                  ? t('history.emptyFrenzy')
                  : t('history.emptyEndless'),
        }),
      );
      return;
    }
    entries.forEach((entry, i) => {
      const rank = i + 1;
      const where =
        entry.mode === 'campaign'
          ? t(entry.won ? 'history.whereWon' : 'history.whereLost', {
              code: entry.code,
              name: entry.name,
            }).trim()
          : entry.mode === 'swarm'
            ? t(entry.frenzy ? 'history.whereFrenzy' : 'history.whereSwarm', { level: entry.level })
            : t('history.whereEndless', { level: entry.level });
      const icons = this.miniBuild(entry.build);
      const row = el(
        'div',
        { class: `rank-row${rank <= 3 ? ` top${rank}` : ''}${entry.date === newest ? ' fresh' : ''}` },
        el('div', { class: 'rank-badge', text: String(rank).padStart(2, '0') }),
        el(
          'div',
          { class: 'rank-main' },
          el(
            'div',
            { class: 'rank-scoreline' },
            scoreEl(formatScore(entry.score)),
            entry.difficulty !== 'standard'
              ? el('span', {
                  class: 'rank-chip diff',
                  style: `--c:#${difficultyOf(entry.difficulty).color.toString(16).padStart(6, '0')}`,
                  text: difficultyName(difficultyOf(entry.difficulty)),
                })
              : null,
            entry.won ? el('span', { class: 'rank-chip win', text: 'WIN' }) : null,
            entry.date === newest
              ? el('span', { class: 'rank-chip new', text: t('history.chipLatest') })
              : null,
            icons.length > 0 ? el('span', { class: 'rank-build' }, ...icons) : null,
          ),
          el('div', {
            class: 'rank-meta',
            text: t('history.metaRow', {
              where,
              combo: formatNumber(entry.combo),
              damage: formatNumber(entry.damage),
              time: formatTime(entry.time),
              date: this.dateLabel(entry.date),
            }),
          }),
        ),
      );
      row.style.animationDelay = `${Math.min(i, 12) * 40}ms`;
      body.append(row);
    });
  }

  /** Small inline icons of a stored run's build, strongest first. */
  private miniBuild(build: Record<string, number>): HTMLElement[] {
    const entries = Object.entries(build)
      .map(([id, level]) => ({ def: UPGRADE_MAP[id], level }))
      .filter(
        (entry): entry is { def: UpgradeDef; level: number } => entry.def !== undefined && entry.level > 0,
      )
      .sort((a, b) => RARITY_INFO[b.def.rarity].rank - RARITY_INFO[a.def.rarity].rank);
    const icons: HTMLElement[] = entries.slice(0, 8).map(({ def, level }) =>
      el('img', {
        src: sigil(def.id, upgradeColor(def.tags, def.rarity)),
        alt: upgradeName(def),
        title: `${upgradeName(def)} Lv${level}`,
      }),
    );
    if (entries.length > 8)
      icons.push(el('span', { class: 'rank-build-more', text: `+${entries.length - 8}` }));
    return icons;
  }

  private dateLabel(date: number): string {
    const d = new Date(date);
    const pad = (value: number): string => String(value).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /** Composes the share card, then flashes the button so the click is acknowledged. */
  private async takeScorecard(): Promise<void> {
    if (__XHS__) return;
    const button = byId<HTMLButtonElement>('btn-shot');
    const label = button.querySelector<HTMLElement>('.shot-text') ?? button;
    const original = t('over.saveShot');
    button.disabled = true;
    const ok = await this.actions.downloadScorecard().catch(() => false);
    button.disabled = false;
    label.textContent = ok ? t('over.shotSaved') : t('over.shotFailed');
    if (ok) this.audio.ui('pick', 2);
    window.setTimeout(() => {
      label.textContent = original;
    }, 1800);
  }

  // ───────────────────────────── the loss, in words ─────────────────────────────

  /** The dealt legend, hue and dictionary key, in display order. */
  private static readonly LEGEND_DEALT: [number, string][] = [
    [0xffffff, 'ball'],
    [DEALT_COLORS.secondary, 'proc'],
    [DEALT_COLORS.area, 'zone'],
    [DEALT_COLORS.dot, 'dot'],
    [0xffd24a, 'crit'],
    [0xd9a6ff, 'execute'],
  ];

  /** Fills the cause block of the results screen from the run's hit log. */
  private renderCause(session: Session, won: boolean): CauseData {
    const run = session.run;
    // The log's clock is run time — the same one the hits recorded — never the level's own.
    const cause = buildCause(run, run.time, !won);
    const host = byId('over-cause');
    const parts: HTMLElement[] = [];

    // A won run keeps the composition rows only; a spotless one says so in one line.
    if (cause.last) {
      parts.push(
        el(
          'div',
          { class: 'cause-last' },
          el('span', { class: 'cause-cap', text: t('over.causeLast') }),
          el('b', { class: 'cause-who', style: `--c:${hexCss(cause.last.color)}`, text: cause.last.text }),
          el('span', {
            class: 'cause-hp',
            text: `${formatNumber(cause.last.prev)}→${formatNumber(cause.last.hp)}`,
          }),
        ),
      );
    }
    if (!won && cause.timeline.length > 0) {
      parts.push(el('div', { class: 'cause-eyebrow', text: t('over.causeTimeline') }));
      parts.push(
        el(
          'ul',
          { class: 'cause-timeline' },
          ...cause.timeline.map((row) =>
            el(
              'li',
              { style: `--c:${hexCss(row.color)}` },
              el('i', { class: 'dot' }),
              el('span', { class: 'when', text: row.when }),
              el('span', { class: 'who', text: row.label }),
              el('span', { class: 'cost', text: `-${formatNumber(row.amount)}` }),
              el('span', {
                class: 'hp',
                text: `${formatNumber(row.prev)}→${formatNumber(row.hp)}`,
              }),
            ),
          ),
        ),
      );
    }
    const takenTotal = cause.taken.reduce((sum, share) => sum + share.amount, 0);
    if (takenTotal > 0) {
      parts.push(
        el(
          'div',
          { class: 'cause-share' },
          el('span', { class: 'cause-cap', text: t('over.causeTaken') }),
          el(
            'span',
            { class: 'cause-bar' },
            ...cause.taken.map((share) =>
              el('i', {
                style: `--c:${hexCss(share.color)};flex:${(share.amount / takenTotal).toFixed(3)}`,
              }),
            ),
          ),
          el('span', {
            class: 'cause-counts',
            text: cause.taken.map((share) => `${share.label} ${formatNumber(share.amount)}`).join(' · '),
          }),
        ),
      );
    } else {
      parts.push(
        el(
          'div',
          { class: 'cause-share' },
          el('span', { class: 'cause-cap', text: t('over.causeTaken') }),
          el('span', { class: 'cause-counts clean', text: t('over.causeClean') }),
        ),
      );
    }
    const dealtTotal = cause.dealt.reduce((sum, share) => sum + share.pct, 0);
    if (dealtTotal > 0) {
      parts.push(
        el(
          'div',
          { class: 'cause-share' },
          el('span', { class: 'cause-cap', text: t('over.causeDealt') }),
          el(
            'span',
            { class: 'cause-bar' },
            ...cause.dealt.map((share) =>
              el('i', { style: `--c:${hexCss(share.color)};flex:${share.pct.toFixed(3)}` }),
            ),
          ),
          el('span', {
            class: 'cause-counts',
            text: cause.dealt.map((share) => `${share.label} ${Math.round(share.pct * 100)}%`).join(' · '),
          }),
        ),
      );
    }
    if (cause.tip) parts.push(el('p', { class: 'cause-tip', text: cause.tip }));
    if (cause.quote) parts.push(el('p', { class: 'over-quote', text: `「${cause.quote}」` }));

    host.replaceChildren(...parts);
    host.hidden = parts.length === 0;
    return cause;
  }

  /** Copies the run's diagnostics; clipboard API, then a hidden textarea, then a manual box. */
  private async copyDiagnostics(): Promise<void> {
    const text = this.lastDiag;
    if (__XHS__) return this.showDiagManual(text);
    const button = byId<HTMLButtonElement>('btn-diag');
    const label = button.querySelector<HTMLElement>('span') ?? button;
    const flash = (message: string): void => {
      label.textContent = message;
      window.setTimeout(() => {
        label.textContent = t('over.copyDiag');
      }, 1800);
    };
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        flash(t('over.diagCopied'));
        return;
      }
    } catch {
      // Sandboxed iframes refuse the API; the execCommand path or the manual box takes over.
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok: boolean;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    if (ok) {
      flash(t('over.diagCopied'));
      return;
    }
    this.showDiagManual(text);
  }

  /** The manual box: a read-only field with the text in it, for a sandboxed clipboard. */
  private showDiagManual(text: string): void {
    const section = el(
      'section',
      { class: 'screen diag-manual' },
      el(
        'div',
        { class: 'dialog dialog-narrow' },
        el(
          'header',
          { class: 'dialog-head' },
          el('div', { class: 'eyebrow', text: 'DIAGNOSTICS' }),
          el('h2', { text: t('over.copyDiag') }),
        ),
        el('p', { class: 'dialog-sub', text: t('over.diagManual') }),
        el('textarea', { class: 'diag-text', readonly: true }, text),
        el('footer', { class: 'dialog-foot' }),
      ),
    );
    section.querySelector('textarea')?.addEventListener('focus', (event) => {
      (event.target as HTMLTextAreaElement).select();
    });
    // A tap anywhere on the box dismisses it: it is a fallback, not a screen to navigate to.
    section.addEventListener('click', (event) => {
      if (!__XHS__ || !(event.target instanceof HTMLTextAreaElement)) section.remove();
    });
    byId('ui').append(section);
  }

  /** The pause screen's colour guide: rebuilt on every open, in the reading language. */
  private renderLegend(): void {
    const dealt = byId('legend-dealt');
    const taken = byId('legend-taken');
    dealt.replaceChildren(
      ...UI.LEGEND_DEALT.map(([color, key]) =>
        el(
          'li',
          { style: `--c:${hexCss(color)}` },
          el('i', { class: 'dot' }),
          el('span', { text: t(`log.legend.${key}`) }),
        ),
      ),
    );
    taken.replaceChildren(
      ...(['bullet', 'beam', 'strike', 'breach'] as const).map((kind) =>
        el(
          'li',
          { style: `--c:${hexCss(hitColor(kind))}` },
          el('i', { class: 'dot' }),
          el('span', {
            text: t(`log.legend.${kind === 'beam' ? 'beamTaken' : kind === 'strike' ? 'strikeTaken' : kind}`),
          }),
        ),
      ),
    );
  }

  showSettings(): void {
    this.returnTo = this.current === 'pause' ? 'pause' : 'menu';
    this.syncSettingsControls();
    this.show('settings');
  }

  /** Fills the nine controls from the save. Language-neutral values: a switch only re-fills these. */
  private syncSettingsControls(): void {
    const s = this.save.settings;
    byId<HTMLSelectElement>('set-language').value = s.language;
    byId<HTMLInputElement>('set-music').value = String(s.music);
    byId<HTMLInputElement>('set-sfx').value = String(s.sfx);
    byId<HTMLInputElement>('set-shake').checked = s.shake;
    byId<HTMLInputElement>('set-flash').checked = s.flashes;
    byId<HTMLInputElement>('set-paddlefx').checked = s.paddleFx;
    byId<HTMLInputElement>('set-glow').checked = s.glow;
    byId<HTMLSelectElement>('set-quality').value = s.quality;
    byId<HTMLInputElement>('set-seed').value = s.seed;
  }

  /** Performance readout in settings: frame-rate figures plus the render step actually in effect. */
  private renderPerf(): void {
    const info = this.actions.perf();
    setText(
      byId('perf-line'),
      info.samples < 30
        ? t('settings.perfCollecting')
        : t('settings.perfLine', {
            fps: Math.round(info.fps),
            low: Math.round(info.lowFps),
            jank: Math.round(info.jank * 100),
          }),
    );
    const note = byId('quality-note');
    note.hidden = !info.adjusted && !info.gaveUp;
    if (info.adjusted) {
      setText(note, t('settings.perfAdjusted', { tier: tierLabel(info.tier) }));
    } else if (info.gaveUp) {
      setText(note, t('settings.perfGaveUp'));
    }
  }

  /** Measures where the GPU time of one frame goes, for tuning on real hardware. */
  private runProfile(): void {
    const button = byId<HTMLButtonElement>('btn-perf');
    button.disabled = true;
    const passes = this.actions.profileGpu(24);
    button.disabled = false;
    const out = byId('perf-gpu');
    out.hidden = false;
    if (!passes || !(passes.total > 0)) {
      setText(out, t('settings.perfFail'));
      return;
    }
    const names: [string, string][] = [
      ['composite', t('settings.gpuComposite')],
      ['backdrop', t('settings.gpuBackdrop')],
      ['lights', t('settings.gpuLights')],
      ['surfaces', t('settings.gpuSurfaces')],
      ['bloom', t('settings.gpuBloom')],
      ['nebula', t('settings.gpuNebula')],
      ['text', t('settings.gpuText')],
    ];
    const parts = names
      .filter(([key]) => (passes[key] ?? 0) > 0)
      .map(([key, label]) => `${label} ${Math.round(((passes[key] ?? 0) / passes.total) * 100)}%`);
    setText(out, t('settings.gpuLine', { ms: passes.total.toFixed(1), parts: parts.join(' · ') }));
  }

  // ───────────────────────────── call-outs ─────────────────────────────

  banner(options: BannerOptions): void {
    const duration = options.duration ?? 1.9;
    // Big announcements replace each other; call-outs queue, up to two, and never repeat side by side.
    if (!options.small) this.bannerHost.replaceChildren();
    else if (options.key) {
      this.bannerHost.querySelectorAll(`[data-key="${options.key}"]`).forEach((node) => node.remove());
    }
    while (this.bannerHost.children.length >= 2) this.bannerHost.firstElementChild?.remove();
    const node = el(
      'div',
      {
        class: `banner-item${options.small ? ' small' : ''}`,
        'data-key': options.key,
        style: `--c:${hexCss(options.color ?? this.accent)};animation-duration:${duration}s`,
      },
      el('div', { class: 'banner-title', text: options.title }),
      options.sub ? el('div', { class: 'banner-sub', text: options.sub }) : null,
      options.note ? el('div', { class: 'banner-note', text: options.note }) : null,
    );
    this.bannerHost.append(node);
    window.setTimeout(() => node.remove(), duration * 1000 + 120);
  }

  /** `key`: a new toast with the same key replaces the old one, so an update never stacks on top. */
  toast(title: string, sub = '', color = this.accent, key?: string): void {
    if (key) this.toastHost.querySelectorAll(`[data-key="${key}"]`).forEach((node) => node.remove());
    while (this.toastHost.children.length >= 4) this.toastHost.firstElementChild?.remove();
    const node = el(
      'div',
      { class: 'toast', style: `--c:${hexCss(color)}`, 'data-key': key },
      el('div', { class: 'toast-title', text: title }),
      sub ? el('div', { class: 'toast-sub', text: sub }) : null,
    );
    this.toastHost.append(node);
    window.setTimeout(() => node.remove(), 3900);
  }

  clearCallouts(): void {
    this.bannerHost.replaceChildren();
    this.toastHost.replaceChildren();
  }

  // ───────────────────────────── tooltip ─────────────────────────────

  showTooltip(def: UpgradeDef, anchor: HTMLElement, note?: string): void {
    const rarity = RARITY_INFO[def.rarity];
    const color = upgradeColor(def.tags, def.rarity);
    const level = this.levels[def.id] ?? 0;
    this.tooltip.replaceChildren(
      ...keep(
        el(
          'div',
          { class: 'tt-head' },
          el('span', { class: 'tt-rarity', text: rarityName(def.rarity) }),
          el('span', {
            class: 'tt-level',
            text: level > 0 ? `Lv ${level} / ${def.maxLevel}` : t('codex.notOwned'),
          }),
        ),
        el('div', { class: 'tt-name' }, upgradeName(def), el('span', { text: def.code })),
        el('div', { class: 'tt-flavor', text: upgradeFlavor(def) }),
        el('p', { class: 'desc', html: upgradeDescribe(def, level > 0 ? level : 1) }),
        level > 0 && level < def.maxLevel
          ? el('p', {
              class: 'desc next',
              html: t('codex.nextLevel', { desc: upgradeDescribe(def, level + 1) }),
            })
          : null,
        el('div', { class: 'chips' }, ...tagChips(def)),
        note ? el('p', { class: 'tt-note', text: note }) : null,
      ),
    );
    this.tooltip.style.setProperty('--rarity', hexCss(rarity.color));
    this.tooltip.style.setProperty('--c', hexCss(color));
    this.tooltip.hidden = false;

    // Open towards the arena, and never off-screen.
    const rect = anchor.getBoundingClientRect();
    const box = this.tooltip.getBoundingClientRect();
    const host = __XHS__ ? document.body.getBoundingClientRect() : null;
    const width = host?.width ?? window.innerWidth;
    const height = host?.height ?? window.innerHeight;
    const towardRight = rect.left - (host?.left ?? 0) < width / 2;
    let left = towardRight ? rect.right + 14 : rect.left - box.width - 14;
    left = Math.max(8, Math.min(left - (host?.left ?? 0), width - box.width - 8));
    const top = Math.max(8, Math.min(rect.top - (host?.top ?? 0) - 8, height - box.height - 8));
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${top}px`;
  }

  hideTooltip(): void {
    this.tooltip.hidden = true;
  }

  // ───────────────────────────── card builders ─────────────────────────────

  /** Tilt a card towards the pointer and drag its highlight along. */
  private tilt(card: HTMLElement): void {
    card.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      const rect = card.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
      card.style.setProperty('--ry', `${((px - 0.5) * 16).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${((0.5 - py) * 14).toFixed(2)}deg`);
      card.style.setProperty('--ty', '-8px');
      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    });
    card.addEventListener('pointerleave', () => {
      for (const name of ['--rx', '--ry', '--ty']) card.style.removeProperty(name);
    });
  }

  private upgradeCard(def: UpgradeDef, level: number, onPick: () => void): HTMLElement {
    const rarity = RARITY_INFO[def.rarity];
    const color = upgradeColor(def.tags, def.rarity);
    const next = level + 1;
    const levelText =
      level === 0
        ? t('draft.newUpgrade')
        : next >= def.maxLevel
          ? `Lv ${level} → ${next} · ${t('draft.maxed')}`
          : `Lv ${level} → ${next}`;
    const card = el(
      'button',
      {
        class: `card rarity-${def.rarity}`,
        type: 'button',
        style: `--rarity:${hexCss(rarity.color)};--c:${hexCss(color)}`,
        'aria-label': `${upgradeName(def)}，${rarityName(def.rarity)}`,
        onClick: onPick,
      },
      el(
        'span',
        { class: 'card-rarity' },
        el('span', { text: rarityName(def.rarity) }),
        el('span', { class: 'card-rarity-en', text: rarity.en }),
      ),
      el('div', { class: 'card-art' }, el('img', { src: sigil(def.id, color), alt: '', draggable: 'false' })),
      el('h3', { class: 'card-name', text: upgradeName(def) }),
      el('div', { class: 'card-code', text: def.code }),
      el('p', { class: 'card-flavor', text: upgradeFlavor(def) }),
      el('div', { class: 'card-rule' }),
      el('p', { class: 'card-desc', html: upgradeDescribe(def, next) }),
      el('div', { class: `card-level${level === 0 ? ' new' : ''}`, text: levelText }),
      el('div', { class: 'card-tags' }, ...tagChips(def)),
    );
    this.tilt(card);
    return card;
  }

  /** The gold footnote under a protocol's name: its opening grants, or the crystals it carries. */
  private starterGrantsLine(starter: Starter): string {
    const grants = Object.entries(starter.grants)
      .map(([id, level]) => (UPGRADE_MAP[id] ? `${upgradeNameById(id)} Lv${level}` : null))
      .filter((text): text is string => text !== null);
    return grants.length > 0 ? grants.join(' · ') : t('starter.crystals', { n: starter.crystals });
  }

  private starterCard(starter: Starter, index: number): HTMLElement {
    const card = el(
      'button',
      {
        class: 'card card-starter',
        type: 'button',
        style: `--rarity:${hexCss(starter.color)};--c:${hexCss(starter.color)}`,
        'aria-label': starterName(starter),
        onClick: () => this.actions.startRun(this.starterMode, starter, this.difficulty),
      },
      el('span', { class: 'card-rarity' }, el('span', { text: `PROTOCOL 0${index + 1}` })),
      el(
        'div',
        { class: 'card-art' },
        el('img', { src: sigil(`starter:${starter.id}`, starter.color), alt: '', draggable: 'false' }),
      ),
      el('h3', { class: 'card-name', text: starterName(starter) }),
      el('div', { class: 'card-code', text: starter.en }),
      el('p', { class: 'card-flavor', text: starterDesc(starter) }),
      el('div', { class: 'card-level', text: this.starterGrantsLine(starter) }),
    );
    this.tilt(card);
    return card;
  }

  /**
   * The compact tile a long roster renders instead of the tall card: art, name and the grant
   * line. The full description rides on the desktop tooltip; the shop screen carries it too.
   */
  private starterCardCompact(starter: Starter): HTMLElement {
    const primary = driveById(starter.id);
    const card = el(
      'button',
      {
        class: 'card card-starter compact',
        type: 'button',
        style: `--rarity:${hexCss(starter.color)};--c:${hexCss(starter.color)}`,
        'aria-label': primary ? starterName(starter) + ' · ' + starterDesc(starter) : starterName(starter),
        title: starterDesc(starter),
        onClick: () => this.actions.startRun(this.starterMode, starter, this.difficulty),
      },
      el(
        'div',
        { class: 'card-art' },
        el('img', { src: sigil(`starter:${starter.id}`, starter.color), alt: '', draggable: 'false' }),
      ),
      el('h3', { class: 'card-name', text: starterName(starter) }),
      el('div', { class: 'card-code', text: starter.en }),
      el('div', {
        class: 'card-level',
        text: primary ? starterDesc(primary) : this.starterGrantsLine(starter),
      }),
    );
    this.tilt(card);
    return card;
  }

  // ───────────────────────────── codex ─────────────────────────────

  private renderCodex(): void {
    document.querySelectorAll<HTMLButtonElement>('#codex-tabs .tab').forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.dataset.tab === this.codexTab));
    });
    const body = byId('codex-body');
    body.replaceChildren();
    body.scrollTop = 0;
    const discovered = new Set(this.save.records.discovered);

    if (this.codexTab === 'upgrades') {
      setText(
        byId('codex-progress'),
        t('codex.progressUpgrades', { n: discovered.size, total: UPGRADES.length }),
      );
      for (const rarity of [...RARITY_ORDER].reverse()) {
        const defs = UPGRADES.filter((def) => def.rarity === rarity);
        const info = RARITY_INFO[rarity];
        body.append(
          el(
            'section',
            { class: 'codex-group', style: `--rarity:${hexCss(info.color)}` },
            el('h3', { text: `${info.en} · ${rarityName(rarity)} × ${defs.length}` }),
            ...defs.map((def) => {
              const color = upgradeColor(def.tags, def.rarity);
              const requires = upgradeRequirementText(def);
              return el(
                'article',
                { class: 'codex-row', style: `--rarity:${hexCss(info.color)};--c:${hexCss(color)}` },
                el('img', { src: sigil(def.id, color), alt: '', draggable: 'false' }),
                el(
                  'div',
                  {},
                  el(
                    'header',
                    {},
                    el('h4', { text: upgradeName(def) }),
                    el('span', { class: 'code', text: def.code }),
                    el('span', {
                      class: 'lv',
                      text: def.maxLevel > 1 ? t('codex.maxLevel', { n: def.maxLevel }) : t('codex.unique'),
                    }),
                    discovered.has(def.id)
                      ? null
                      : el('span', { class: 'lv', text: t('codex.undiscovered') }),
                  ),
                  el('p', { class: 'desc', html: upgradeDescribe(def, 1) }),
                  def.maxLevel > 1
                    ? el('p', {
                        class: 'desc next',
                        html: t('codex.maxedDesc', { desc: upgradeDescribe(def, def.maxLevel) }),
                      })
                    : null,
                  requires ? el('p', { class: 'req', text: requires }) : null,
                  el('div', { class: 'chips' }, ...tagChips(def)),
                ),
              );
            }),
          ),
        );
      }
      return;
    }

    if (this.codexTab === 'reactions') {
      setText(byId('codex-progress'), t('codex.progressReactions'));
      body.append(
        el(
          'section',
          { class: 'codex-group' },
          ...REACTIONS.map((reaction) =>
            el(
              'article',
              {
                class: 'codex-row reaction',
                style: `--rarity:${hexCss(reaction.color)};--c:${hexCss(reaction.color)}`,
              },
              el('img', {
                src: sigil(`reaction:${reaction.id}`, reaction.color),
                alt: '',
                draggable: 'false',
              }),
              el(
                'div',
                {},
                el(
                  'header',
                  {},
                  el('h4', { text: reactionName(reaction) }),
                  el('span', { class: 'code', text: reaction.en }),
                ),
                el('p', { class: 'recipe', text: reactionRecipe(reaction) }),
                el('p', { class: 'desc', text: reactionDesc(reaction) }),
              ),
            ),
          ),
        ),
      );
      return;
    }

    if (this.codexTab === 'buffs') {
      setText(byId('codex-progress'), t('codex.progressBuffs'));
      // Buffs belong to the resonance school, so the group takes its colour.
      const group = TAG_INFO.resonance.color;
      body.append(
        el(
          'section',
          { class: 'codex-group', style: `--rarity:${hexCss(group)}` },
          el('h3', { text: `POWER-UPS · ${t('codex.tabBuffs')} × ${BUFFS.length}` }),
          ...BUFFS.map((def) => {
            const color = buffColor(def.id);
            return el(
              'article',
              { class: 'codex-row', style: `--rarity:${hexCss(color)};--c:${hexCss(color)}` },
              el('img', { src: sigil(`buff:${def.id}`, def.color), alt: '', draggable: 'false' }),
              el(
                'div',
                {},
                el(
                  'header',
                  {},
                  el('h4', { text: buffName(def) }),
                  el('span', { class: 'code', text: def.code }),
                  el('span', {
                    class: 'lv',
                    text:
                      def.duration > 0 ? t('codex.buffTimed', { n: def.duration }) : t('codex.buffInstant'),
                  }),
                ),
                el('p', { class: 'desc', text: buffDesc(def) }),
              ),
            );
          }),
        ),
      );
      return;
    }

    if (this.codexTab === 'bosses') {
      setText(byId('codex-progress'), t('codex.progressBosses'));
      let group: 'character' | 'lattice' | null = null;
      for (const entry of bossCodexEntries()) {
        if (entry.kind !== group) {
          group = entry.kind;
          body.append(
            el(
              'section',
              { class: 'codex-group', style: `--rarity:${hexCss(entry.color)}` },
              el('h3', {
                text: t(entry.kind === 'character' ? 'codex.bossGroupCharacter' : 'codex.bossGroupLattice'),
              }),
            ),
          );
        }
        const where = [
          entry.level !== null ? t('codex.bossLevel', { n: entry.level }) : null,
          entry.endlessFrom !== null ? t('codex.bossEndless', { n: entry.endlessFrom }) : null,
        ]
          .filter(Boolean)
          .join(t('common.listSep'));
        body.append(
          el(
            'article',
            {
              class: 'codex-row codex-boss',
              style: `--rarity:${hexCss(entry.color)};--c:${hexCss(entry.color)}`,
            },
            el('img', {
              class: 'codex-portrait',
              src: bossPortraitSrc(entry.id),
              alt: '',
              draggable: 'false',
            }),
            el(
              'div',
              {},
              el(
                'header',
                {},
                el('h4', { text: bossCodexName(entry) }),
                el('span', { class: 'code', text: bossCodexCode(entry) }),
                el('span', { class: 'lv', text: where }),
              ),
              el('p', { class: 'req', text: bossCodexTitle(entry) }),
              el('p', { class: 'desc', text: bossCodexDesc(entry) }),
            ),
          ),
        );
      }
      return;
    }

    if (this.codexTab === 'relics') {
      // The 拾遗 tab: fragments grouped by their story line. An unowned fragment shows only the
      // lock — what a piece says is the reward for catching it, so it never leaks early.
      const owned = new Set(this.save.economy.relics);
      setText(byId('codex-progress'), t('codex.progressRelics', { n: owned.size, total: RELICS.length }));
      this.renderRelicRows(body);
      return;
    }

    setText(byId('codex-progress'), t('codex.progressRules'));
    body.append(
      el(
        'div',
        { class: 'rules' },
        el('h3', { text: t('codex.ruleTarget') }),
        el('p', { html: t('codex.ruleTargetBody') }),
        el('h3', { text: t('codex.ruleCatch') }),
        el('p', { html: t('codex.ruleCatchBody') }),
        el('h3', { text: t('codex.ruleBullets') }),
        el('p', { html: t('codex.ruleBulletsBody') }),
        el('h3', { text: t('rally.title') }),
        el('p', { text: t('rally.rules') }),
        el('h3', { text: t('codex.ruleOverdrive') }),
        el('p', { html: t('codex.ruleOverdriveBody') }),
        el('h3', { text: t('codex.ruleBuild') }),
        el('p', { html: t('codex.ruleBuildBody', { n: UPGRADES.length }) }),
        el('h3', { text: t('codex.ruleBuffs') }),
        el('p', { html: t('codex.ruleBuffsBody') }),
        ...(__TOY__
          ? []
          : [
              el('h3', { text: t('codex.ruleRiposte') }),
              el('p', { html: t('codex.ruleRiposteBody') }),
              el('h3', { text: t('codex.rulePins') }),
              el('p', { html: t('codex.rulePinsBody') }),
              el('h3', { text: t('codex.ruleMechanisms') }),
              el('p', { html: t('codex.ruleMechanismsBody') }),
              el('h3', { text: t('codex.ruleCompanions') }),
              el('p', { html: t('codex.ruleCompanionsBody') }),
              el('h3', { text: t('codex.ruleSwarm') }),
              el('p', { html: t('codex.ruleSwarmBody') }),
            ]),
        el('h3', { text: t('codex.ruleCrystals') }),
        el('p', { html: t('codex.ruleCrystalsBody') }),
      ),
    );
  }

  /** The 典藏's body: whatever page the tab bar points at, rebuilt from data every time. */
  private renderCollection(): void {
    document.querySelectorAll<HTMLButtonElement>('#collection-tabs .tab').forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.dataset.tab === this.collectionTab));
    });
    const body = byId('collection-body');
    body.replaceChildren();
    body.scrollTop = 0;
    if (this.collectionTab === 'cards') this.renderCardGallery(body);
    else if (this.collectionTab === 'relics') {
      const owned = new Set(this.save.economy.relics);
      setText(
        byId('collection-progress'),
        t('codex.progressRelics', { n: owned.size, total: RELICS.length }),
      );
      this.renderRelicRows(body);
    } else this.renderAchievementRows(body);
  }

  /**
   * The card gallery, in two collections under one roof: the bosses' foil cards, then the 拾遗's
   * manuscript cards — same 2:3 frame, deliberately different dress (the relics are pure text,
   * so theirs is a gold-ink manuscript look with a generated sigil instead of a portrait and a
   * rainbow foil). A boss card lights on her defeat; a relic card, on picking the fragment up.
   * The foil is CSS throughout — pointer-positioned sheen, tap replay — so nothing here ships a
   * new asset and it all stays out of the WeChat package with the rest of the DOM screens.
   */
  private renderCardGallery(body: HTMLElement): void {
    const cards = bossCodexEntries().filter((entry) => entry.kind === 'character');
    const downed = new Set(this.save.records.bossDefeated);
    const got = cards.filter((entry) => downed.has(entry.id)).length;
    const owned = new Set(this.save.economy.relics);
    const relicsGot = RELICS.filter((relic) => owned.has(relic.id)).length;
    setText(byId('collection-progress'), t('collection.progressCards', { n: got, total: cards.length }));
    body.append(
      el(
        'div',
        { class: `card-gallery${this.save.settings.flashes ? '' : ' still'}` },
        el('h3', { class: 'card-gallery-head', text: t('collection.groupBoss') }),
        ...cards.map((entry, i) => this.buildCardEl(entry, i, cards.length, downed.has(entry.id))),
        el('h3', {
          class: 'card-gallery-head',
          text: `${t('collection.groupRelics')} · ${t('collection.progressRelics', { n: relicsGot, total: RELICS.length })}`,
        }),
        ...RELICS.map((relic, i) => this.buildRelicCardEl(relic, i, RELICS.length, owned.has(relic.id))),
      ),
    );
  }

  /** One foil card, gallery-sized. Shared with the full-screen preview. */
  private buildCardEl(entry: BossCodexEntry, index: number, total: number, unlocked: boolean): HTMLElement {
    return el(
      'article',
      {
        class: `holo-card${unlocked ? ' unlocked' : ''}`,
        style: `--rarity:${hexCss(entry.color)};--c:${hexCss(entry.color)}`,
        'data-boss': entry.id,
      },
      el(
        'div',
        { class: 'holo-card-inner' },
        // The aura: the portrait's own light, blown up and blurred behind her — the soft
        // silhouette glow the printed cards carry, painted here with the very same picture.
        unlocked
          ? el('img', {
              class: 'holo-card-aura',
              src: bossPortraitSrc(entry.id),
              alt: '',
              draggable: 'false',
            })
          : null,
        el('img', {
          class: 'holo-card-portrait',
          src: bossPortraitSrc(entry.id),
          alt: '',
          draggable: 'false',
        }),
        el('div', { class: 'holo-card-shine' }),
        el('div', { class: 'holo-card-sparkle' }),
        el(
          'div',
          { class: 'holo-card-head' },
          el('h4', { text: bossCodexName(entry) }),
          el('span', { class: 'code', text: bossCodexCode(entry) }),
        ),
        el('p', { class: 'holo-card-title', text: bossCodexTitle(entry) }),
        el('p', { class: 'holo-card-skill', text: t(`collection.cardSkill.${entry.id}`) }),
        el('span', {
          class: 'holo-card-edition',
          text: `${String(index + 1).padStart(3, '0')} / ${String(total).padStart(3, '0')}`,
        }),
        unlocked ? null : el('span', { class: 'holo-card-lock', text: t('collection.cardLocked') }),
      ),
    );
  }

  /**
   * A relic's manuscript card: the text collection's answer to the bosses' foil cards. Same
   * 2:3 frame, opposite dress — ink-black ground with a paper grain, a double gold frame, and
   * the title in gold ink where the boss cards wear a portrait; no imagery at all, the words
   * are the collectible. Gold foil sweep, not rainbow. Locked, it keeps the codex's discretion:
   * ？？？ and a lock mark. `full` (the full-screen preview) sets the passage itself into the
   * card, so opening a fragment is reading it.
   */
  private buildRelicCardEl(
    relic: RelicDef,
    index: number,
    total: number,
    unlocked: boolean,
    full = false,
  ): HTMLElement {
    const color = RELIC_LINE_COLORS[relic.line] ?? 0xf4d087;
    return el(
      'article',
      {
        class: `holo-card relic${unlocked ? ' unlocked' : ''}${full ? ' full' : ''}`,
        style: `--rarity:${hexCss(color)};--c:${hexCss(color)};--rarity-soft:${rgbaCss(color, 0.14)};--rarity-line:${rgbaCss(color, 0.55)}`,
        'data-relic': relic.id,
      },
      el(
        'div',
        { class: 'holo-card-inner' },
        el('div', { class: 'relic-grain' }),
        el('div', { class: 'relic-frame' }),
        el('div', { class: 'holo-card-shine' }),
        el('p', { class: 'relic-line', text: t(`codex.relicLine.${relic.line}`) }),
        el('h4', { class: 'relic-title', text: unlocked ? relicTitle(relic.id) : '？？？' }),
        unlocked && full ? el('p', { class: 'relic-body', text: relicBody(relic.id) }) : null,
        el('span', {
          class: 'holo-card-edition',
          text: `${String(index + 1).padStart(3, '0')} / ${String(total).padStart(3, '0')}`,
        }),
        unlocked ? null : el('span', { class: 'holo-card-lock', text: t('collection.relicLocked') }),
      ),
    );
  }

  /**
   * The full-screen preview: the same card at gallery scale, foil live under the pointer, sweep
   * on tap, Esc or backdrop click to leave. A locked card previews as its silhouette — what she
   * looks like stays the reward. A relic previews `full`: the passage itself, typeset.
   */
  private openCardPreview(id: string, relic = false): void {
    let cardEl: HTMLElement;
    if (relic) {
      const index = RELICS.findIndex((one) => one.id === id);
      const def = RELICS[index];
      if (!def) return;
      cardEl = this.buildRelicCardEl(def, index, RELICS.length, this.save.economy.relics.includes(id), true);
    } else {
      const cards = bossCodexEntries().filter((entry) => entry.kind === 'character');
      const index = cards.findIndex((entry) => entry.id === id);
      const entry = cards[index];
      if (!entry) return;
      cardEl = this.buildCardEl(entry, index, cards.length, this.save.records.bossDefeated.includes(id));
    }
    let overlay = document.getElementById('card-preview');
    if (!overlay) {
      overlay = el('div', { id: 'card-preview', hidden: true });
      document.body.append(overlay);
    }
    overlay.replaceChildren(
      el(
        'div',
        { class: 'card-preview-backdrop' },
        cardEl,
        el('button', {
          class: 'card-preview-close',
          type: 'button',
          text: '✕',
          'aria-label': t('common.back'),
        }),
      ),
    );
    overlay.hidden = false;
    overlay.classList.toggle('still', !this.save.settings.flashes);
    this.audio.ui('uiClick');
    // Reveal the art only once it is actually decoded: a fresh <img> flashes an empty card for
    // as long as its fetch takes, and a fetch that fails (a dead dev server, a flaky cache)
    // would sit there reading as broken. Before `.ready`, the card keeps its typography only.
    const art = [...overlay.querySelectorAll('img')];
    void Promise.all(art.map((im) => im.decode().catch(() => {}))).then(() => {
      if (!overlay.hidden) card?.classList.add('ready');
    });
    const close = (): void => {
      overlay.hidden = true;
      overlay.replaceChildren();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey);
    const backdrop = overlay.querySelector<HTMLElement>('.card-preview-backdrop');
    const card = overlay.querySelector<HTMLElement>('.holo-card');
    const shineTilt = (event: PointerEvent): void => {
      if (!card) return;
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      card.style.setProperty('--shx', `${Math.round(x * 100)}%`);
      card.style.setProperty('--shy', `${Math.round(y * 100)}%`);
      card.style.setProperty('--tx', `${Math.round((y - 0.5) * -11)}deg`);
      card.style.setProperty('--ty', `${Math.round((x - 0.5) * 13)}deg`);
    };
    backdrop?.addEventListener('pointermove', shineTilt);
    backdrop?.addEventListener('pointerleave', () => {
      card?.style.setProperty('--tx', '0deg');
      card?.style.setProperty('--ty', '0deg');
    });
    card?.addEventListener('click', (event) => {
      event.stopPropagation();
      this.audio.ui('uiClick');
      card.classList.remove('sheen');
      void (card as HTMLElement & { offsetWidth: number }).offsetWidth;
      card.classList.add('sheen');
      // Hand the foil back to the idle drift once the sweep has crossed the card.
      window.setTimeout(() => card.classList.remove('sheen'), 1200);
    });
    overlay.querySelector('.card-preview-close')?.addEventListener('click', close);
    backdrop?.addEventListener('click', (event) => {
      if (event.target === backdrop) close();
    });
  }

  /**
   * The acquisition ceremony: a first-time card, alone on a dark stage. A boss's foil card
   * reveals the moment she falls (the run holds its breath under the veil); a relic manuscript
   * reveals over the results screen with the passage itself set into the card — the gallery's
   * own dress, so the card revealed is exactly the card the gallery then shows. One light, one
   * chime, one tap to move on. `flashes` off strips the stage to a calm fade. Returns the close
   * handle so a run folding underneath can put the veil away.
   */
  showCardReveal(item: CardRevealItem, onDone: () => void): () => void {
    let overlay = document.getElementById('card-reveal');
    if (!overlay) {
      overlay = el('div', { id: 'card-reveal', hidden: true });
      document.body.append(overlay);
    }
    const cards = bossCodexEntries().filter((entry) => entry.kind === 'character');
    let cardEl: HTMLElement;
    let eyebrow: string;
    let title: string;
    if (item.kind === 'relic') {
      const index = RELICS.findIndex((relic) => relic.id === item.id);
      const def = RELICS[index];
      if (!def) {
        onDone();
        return () => {};
      }
      // `full`: the fragment reveals as the manuscript page itself — reading it is the reward.
      cardEl = this.buildRelicCardEl(def, index, RELICS.length, true, true);
      eyebrow = t('collection.groupRelics');
      title = t('collection.relicObtained');
    } else {
      const index = cards.findIndex((entry) => entry.id === item.id);
      const entry = cards[index];
      if (!entry) {
        onDone();
        return () => {};
      }
      cardEl = this.buildCardEl(entry, index, cards.length, true);
      eyebrow = t('collection.tabCards');
      title = t('collection.cardObtained');
    }
    cardEl.classList.add('reveal-card');
    cardEl
      .querySelector('.holo-card-inner')
      ?.append(el('span', { class: 'reveal-badge', text: t('collection.badgeNew') }));
    // A loose drift of lights behind the card — seeded here, so every ceremony breathes a little
    // differently without shipping an asset.
    const sparks: HTMLElement[] = [];
    for (let i = 0; i < 14; i++) {
      const spark = el('span', { class: 'reveal-spark' });
      spark.style.setProperty('--sx', `${Math.round((Math.random() * 2 - 1) * 340)}px`);
      spark.style.setProperty('--sy', `${Math.round((Math.random() * 2 - 1) * 260)}px`);
      spark.style.setProperty('--sd', `${(Math.random() * 1.6 + 0.2).toFixed(2)}s`);
      spark.style.setProperty('--sl', `${(Math.random() * 2.2 + 1.6).toFixed(2)}s`);
      sparks.push(spark);
    }
    const stage = el(
      'div',
      { class: 'reveal-stage' },
      el('div', { class: 'reveal-glow' }),
      el('div', { class: 'reveal-rays' }),
      el('div', { class: 'reveal-burst' }),
      ...sparks,
      cardEl,
      el(
        'div',
        { class: 'reveal-caption' },
        el('span', { class: 'reveal-eyebrow', text: eyebrow }),
        el('h3', { class: 'reveal-title', text: title }),
      ),
      el('span', { class: 'reveal-hint', text: t('collection.revealHint') }),
    );
    overlay.replaceChildren(el('div', { class: 'reveal-veil' }, stage));
    overlay.classList.toggle('still', !this.save.settings.flashes);
    overlay.hidden = false;
    // The stage only starts once the art is actually decoded: the entrance is the moment, and a
    // half-loaded portrait would step on it. A relic has no art, so it opens on the next frame.
    let closed = false;
    const close = (): void => {
      if (closed) return;
      closed = true;
      this.audio.ui('uiClick');
      overlay!.classList.add('out');
      window.setTimeout(() => {
        overlay!.hidden = true;
        overlay!.classList.remove('play', 'out');
        overlay!.replaceChildren();
        document.removeEventListener('keydown', onKey);
        onDone();
      }, 340);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey);
    // The tap target is the veil, not the persistent overlay: the veil is rebuilt for every
    // ceremony, so its listener dies with it instead of stacking across reveals.
    overlay.querySelector('.reveal-veil')?.addEventListener('click', close);
    const begin = (): void => {
      if (closed || overlay!.hidden) return;
      cardEl.classList.add('ready');
      overlay!.classList.add('play');
      this.audio.play('reveal', undefined, 1.4);
      // One deliberate sweep across the foil as the card settles — the same sheen a gallery tap
      // replays, now playing itself once.
      window.setTimeout(() => cardEl.classList.add('sheen'), 1050);
    };
    const art = [...cardEl.querySelectorAll('img')];
    void Promise.all(art.map((im) => im.decode().catch(() => {}))).then(() => requestAnimationFrame(begin));
    return close;
  }

  /**
   * The 拾遗 fragments, grouped by their story line, exactly as the codex's own page shows them:
   * one renderer, two entrances, so the two views can never drift apart.
   */
  private renderRelicRows(body: HTMLElement): void {
    const owned = new Set(this.save.economy.relics);
    for (const line of RELIC_LINES) {
      const relics = RELICS.filter((relic) => relic.line === line);
      const got = relics.filter((relic) => owned.has(relic.id)).length;
      body.append(
        el(
          'section',
          { class: 'codex-group' },
          el('h3', { text: `${t(`codex.relicLine.${line}`)} · ${got}/${relics.length}` }),
          ...relics.map((relic) => {
            const has = owned.has(relic.id);
            return el(
              'article',
              { class: `codex-row codex-relic${has ? '' : ' locked'}` },
              el(
                'div',
                {},
                el('h4', { text: has ? relicTitle(relic.id) : '？？？' }),
                el('p', { class: 'desc', text: has ? relicBody(relic.id) : t('codex.relicLocked') }),
              ),
            );
          }),
        ),
      );
    }
  }

  /** The achievement ladders, the shop's progress tab's rows over here under the 典藏 roof. */
  private renderAchievementRows(body: HTMLElement): void {
    const completeCount = ACHIEVEMENTS.filter(
      (def) => (this.save.economy.achievements[def.id] ?? 0) >= def.tiers.length,
    ).length;
    setText(
      byId('collection-progress'),
      t('shop.progressLine', { n: completeCount, total: ACHIEVEMENTS.length }),
    );
    body.append(...this.achievementRows());
  }

  /**
   * First banner of a level: sector, name, and its mutator if it has one. A later wave of a wave
   * sector was announced with its sector, so it names only itself and whatever rules it changes.
   */
  announceLevel(session: Session): void {
    const plan = session.world.level;
    this.setAccent((CHAPTERS[plan.chapter] ?? CHAPTERS[0]).accent);
    if (session.run.level === 1 && session.run.levelsCleared === 0 && plan.wave === 1) {
      const tier = difficultyOf(session.run.difficulty);
      if (tier.id !== 'standard') {
        this.toast(
          t('callouts.difficultyToast', { name: difficultyName(tier), en: tier.en }),
          difficultyDetail(session.run.difficulty).join(' · '),
          tier.color,
        );
      }
      // A scaled run announces itself, so the pace on screen is never a surprise — and the
      // player always knows which clock the score on the boards was played against.
      if (session.run.speedScale === 2) {
        this.toast(t('callouts.speedToast'), t('callouts.speedToastBody'), 0xffb84d);
      } else if (session.run.speedScale === 3) {
        this.toast(t('callouts.speedTripleToast'), t('callouts.speedTripleToastBody'), 0xffb84d);
      }
      // The frenzy feed announces itself the same way: the pace on screen is never a surprise.
      if (isFrenzy(session.run)) {
        this.toast(t('callouts.frenzyToast'), t('callouts.frenzyToastBody'), 0xff5c7a);
      }
      this.toast(t('callouts.firstToastTitle'), t('callouts.firstToastBody'), 0x7dffe0);
      if (session.world.tricks) this.toast(t('arcade.aim'), t('arcade.charge'), 0xffd267, 'trick');
    }
    const mutator = plan.modifier
      ? t('callouts.bannerMutator', { name: mutatorName(plan.modifier), desc: mutatorDesc(plan.modifier) })
      : undefined;
    // Her sector opens with her name, not the lattice def the plan still carries.
    const character = session.world.character;
    if (character) {
      const who = `characterBoss.${character.def.id}`;
      this.banner({
        title: t(`${who}.code`),
        sub: t(`${who}.name`),
        note: t(`${who}.title`),
        color: character.def.color,
        duration: 2.6,
      });
    } else if (plan.boss) {
      this.banner({
        title: plan.boss.en,
        sub: bossName(plan.boss),
        note: bossTitle(plan.boss),
        color: 0xff2fb0,
        duration: 2.6,
      });
    } else if (plan.wave > 1) {
      this.banner({
        title: `WAVE ${plan.wave}/${plan.waves}`,
        sub: levelName(plan.chapter, plan.name),
        note: mutator,
        duration: plan.modifier ? 2.4 : 1.3,
      });
    } else {
      this.banner({
        title: `SECTOR ${plan.code}`,
        sub: levelName(plan.chapter, plan.name),
        // An unmutated wave sector says up front how long it runs.
        note: mutator ?? (plan.waves > 1 ? t('callouts.waveCount', { n: plan.waves }) : undefined),
        duration: plan.modifier ? 2.8 : 1.7,
      });
    }
  }

  // ───────────────────────────── language ─────────────────────────────

  /**
   * Applies a language switch to everything currently on screen: the static markup sweep, then a
   * re-render of whichever screen is up. Data-driven screens re-render from cached args; the
   * in-game HUD picks the new language up on its next frame by itself.
   */
  applyLanguage(): void {
    applyDom();
    this.tutorial.applyLanguage();
    this.changelog.applyLanguage();
    this.resumePrompt.applyLanguage();
    this.themePreview.applyLanguage();
    this.nicknamePrompt?.applyLanguage();
    switch (this.current) {
      case 'menu':
        this.showMenu();
        break;
      case 'starter':
        this.showStarter(this.starterMode);
        break;
      case 'draft':
        if (this.lastDraft) this.renderDraft(this.lastDraft.info, this.lastDraft.session);
        break;
      case 'over':
        if (this.lastResults) this.showResults(...this.lastResults);
        break;
      case 'codex':
        this.renderCodex();
        break;
      case 'collection':
        this.renderCollection();
        break;
      case 'history':
        this.renderHistory();
        break;
      case 'cloud':
        this.cloudPanel?.applyLanguage();
        break;
      case 'shop':
        this.renderShop();
        break;
      case 'training':
        this.trainingPanel?.applyLanguage();
        break;
      case 'research':
        this.research.render();
        break;
      case 'arcade':
        this.arcade.render();
        break;
      case 'settings':
        this.syncSettingsControls();
        break;
      default:
        break; // In play or on the static pause screen: swept markup + the next HUD frame suffice.
    }
  }
}
