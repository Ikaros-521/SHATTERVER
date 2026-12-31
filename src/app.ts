import { FrameTimes } from './core/frametimes';
import { applyDom, setLang, t } from './core/i18n';
import { clamp, formatNumber } from './core/math';
import { hashString, randomSeed, RNG } from './core/rng';
import { SPEED_SCALE_BY_SETTING, loadSave, runRank, storeSave, type RunRecord, type SaveData, type Settings } from './core/storage';
import { AudioDirector } from './audio/director';
import { clearCheckpoint, loadCheckpoint, saveCheckpoint } from './game/checkpoint';
import { ARENA_W } from './game/config';
import { difficultyOf, type DifficultyId } from './game/difficulty';
import { settleFinishedRun } from './game/finish';
import { challengeDue, dailySeed } from './game/daily';
import { dayKey } from './game/economy/coins';
import { advanceSeason } from './game/season';
import { BUFF_MAP, isBuffId } from './game/buffs/defs';
import { buffColor } from './game/buffs/present';
import { UPGRADE_MAP } from './game/upgrades/defs';
import { CHAPTERS, COMBO_TIERS, REACTIONS } from './game/levels/definitions';
import type { RunMode } from './game/run';
import { Session, type SessionPhase } from './game/session';
import {
  normalizeTrainingConfig,
  summarizeTraining,
  trainingSessionOptions,
  type TrainingConfig,
} from './game/training';
import { TrainingPanel } from './ui/training';
import { pathById, rotationAt, trialOpen, type PathId } from './game/research';
import { TRIALS, Trial, trialConfig } from './game/trials';
import { ArcadeRun, arcadeConfig, arcadeOpen, type ArcadeId } from './game/arcade';
import { FUSIONS, TRICK_COLORS } from './game/fusion';
import { demoLevel, demoStarter } from './game/attract';
import { STARTERS, type Starter } from './game/starters';
import { DRIVES } from './game/drives';
import { PROTOCOL_MAP, SUPPLY_MAP, isSupplyId, slotLimit, supplyCost } from './game/economy/catalog';
import {
  chosenSkill,
  COMPANION_MAP,
  companionsAvailable,
  isCompanionSkill,
  mayBuyCompanion,
  nextSkill,
  partyPicks,
  partySeats,
  type CompanionDef,
  type CompanionPick,
  type CompanionSkillKind,
} from './game/companions';
import { settleMilestones } from './game/economy/milestones';
import {
  buffName,
  buffShort,
  comboTierLabel,
  companionSkillName,
  reactionDesc,
  reactionName,
  reactionRecipe,
} from './i18n/content';
import type { UpgradeDef } from './game/upgrades/types';
import { RARITY_INFO, upgradeColor } from './game/upgrades/present';
import type { World } from './game/world';
import { Fx, particleCapacity, type FxSettings } from './render/fx';
import { fxPrefs } from './render/fxPrefs';
import { isLighter, QualityGovernor, tierLabel, tierOf, type Tier } from './render/governor';
import { computeLayout, type Layout } from './render/layout';
import { Renderer, type Palette, type ThemeFrame } from './render/renderer';
import { drawScene, type BallSkinOverride, type PaddleSkinOverride, type SceneInfo } from './render/scene';
import { BossLayer, frameOf } from './render/boss/layer';
import type { PartState } from './render/boss/types';
import { HIYOU_SHEET, HIYOU_SCALE } from './render/boss/hiyou/draw/pieces';
import { loadFOX } from './render/boss/fox/art';
import { FOX_STAGES } from './render/boss/fox/layout';
import { foxMotion } from './render/boss/fox/motion';
import { loadVESPER } from './render/boss/vesper/art';
import { VESPER_STAGES } from './render/boss/vesper/layout';
import { vesperMotion } from './render/boss/vesper/motion';
import { loadKNIGHT } from './render/boss/knight/art';
import { KNIGHT_STAGES } from './render/boss/knight/layout';
import { knightMotion } from './render/boss/knight/motion';
import { loadFaults } from './render/boss/stage/sheet';
import { loadFLORE } from './render/boss/flore/art';
import { FLORE_STAGES } from './render/boss/flore/layout';
import { floreMotion } from './render/boss/flore/motion';
import { loadIKAROS } from './render/boss/ikaros/art';
import { IKAROS_STAGES } from './render/boss/ikaros/layout';
import { ikarosMotion } from './render/boss/ikaros/motion';
import { loadNYMPH } from './render/boss/nymph/art';
import { NYMPH_STAGES } from './render/boss/nymph/layout';
import { nymphMotion } from './render/boss/nymph/motion';
import { loadASTRAEA } from './render/boss/astraea/art';
import { ASTRAEA_STAGES } from './render/boss/astraea/layout';
import { astraeaMotion } from './render/boss/astraea/motion';
import { loadCHAOS } from './render/boss/chaos/art';
import { CHAOS_STAGES } from './render/boss/chaos/layout';
import { chaosMotion } from './render/boss/chaos/motion';
import { loadHIYORI } from './render/boss/hiyori/art';
import { HIYORI_STAGES } from './render/boss/hiyori/layout';
import { hiyoriMotion } from './render/boss/hiyori/motion';
import { stageSource } from './render/boss/stage/source';
import { HIYOU } from './game/hiyou';
import { VESPER } from './game/vesper';
import { FOX } from './game/fox';
import { KNIGHT } from './game/knight';
import { FLORE } from './game/flore';
import { IKAROS } from './game/ikaros';
import { NYMPH } from './game/nymph';
import { ASTRAEA } from './game/astraea';
import { CHAOS } from './game/chaos';
import { HIYORI } from './game/hiyori';
import { THEMES } from './render/themes';
import {
  canBuyTheme,
  canEquipTheme,
  isThemeId,
  themeMissing,
  themePart,
  themePartId,
  themeRemainder,
} from './render/themes/catalog';
import { ThemeLayer, themeDt, type ThemeSlots } from './render/themes/layer';
import type { ThemeConfig } from './render/themes/types';
import {
  applyBgSkin,
  canBuySkin,
  canEquipSkin,
  isBallSkinId,
  isBgSkinId,
  isPaddleSkinId,
  SKIN_MAP,
  type BgSkinDef,
  type SkinKind,
} from './render/skins';
import { CheddaBoards } from './net/cheddaboards';
import { Cloud } from './net/cloud';
import { CLOUD_CONFIG, cloudEnabled } from './net/config';
import { loadIdentity, storeIdentity } from './net/identity';
import type { Leaderboard } from './net/leaderboard';
import { createXhsChannel } from './xhs/platform';
import { isToyEnvironment, loadToySdk } from './net/toy';
import { WeChatChannel } from './net/wechatchannel';
import { ToyChannel } from './net/toychannel';
import { mergeWallet } from './net/toywallet';
import { composeScorecard, saveScorecardPng, type BuildIcon, type ScorecardData } from './ui/scorecard';
import type { SkinOutfit } from './ui/themePreview';
import { UI, type CardRevealItem, type PerfInfo, type UiActions } from './ui/ui';
import { catchupRevealItem } from './ui/revealCatchup';
import { bossPortraitSrc } from './ui/bossPortrait';

/** Minimum spacing between redraws of a screen where nothing moves (paused, drafting, over). */
const IDLE_FRAME_MS = 66;

/** Delay before the first background retry of a failed score submit; doubles each round, capped. */
const SUBMIT_RETRY_FIRST_MS = 45_000;
const SUBMIT_RETRY_MAX_MS = 15 * 60_000;
/** Failed submits kept for the background retry. Older ones drop; the local history keeps them. */
const SUBMIT_RETRY_QUEUE_MAX = 3;
/** A double-click on the reroll button must not spend crystals twice; the R key shares the cadence. */
const REROLL_DEBOUNCE_MS = 300;

/**
 * Builds the cloud service from the stored identity. The save callback is the only place the
 * identity is written, so a rename and the persisted copy can never disagree.
 *
 * A Toy build (`__TOY__`) never constructs this: the platform package must not talk to any
 * third-party service, and dead-code elimination removes the Chedda client from the bundle.
 */
function createCloud(): Cloud {
  const identity = loadIdentity();
  return new Cloud({
    client: new CheddaBoards({ gameId: CLOUD_CONFIG.gameId, apiKey: CLOUD_CONFIG.apiKey }),
    playerId: identity.playerId,
    nickname: identity.nickname,
    pending: identity.pending,
    scored: identity.scored,
    save: (nickname, pending, scored) => {
      identity.nickname = nickname;
      identity.pending = pending;
      identity.scored = scored;
      storeIdentity(identity);
    },
  });
}

/**
 * Builds the B站 Toy channel when the game runs as a Bilibili Toy (see `isToyEnvironment`). The
 * platform is the identity provider there (the player's B站 nickname, Chinese included), so the
 * Chedda identity flow does not apply.
 *
 * The channel deliberately gets no Chedda client: the「全球榜」mirror tab is a read of an external
 * leaderboard, which the platform package must not advertise or call. The tab disappears with it.
 */
function createToyChannel(): ToyChannel {
  // The SDK has to load and shake hands with the Toy shell before its first call. Start that now,
  // as a static SDK tag in `index.html` would, rather than at the click that opens the board or
  // the submit that ends a run.
  void loadToySdk();
  return new ToyChannel();
}

/**
 * Builds the WeChat channel when the game runs as a 微信小游戏 (`isWeChatRuntime`). The backend is
 * the project's own 微信云开发 function (see `docs/wechat-cloud-leaderboard.md`), reached through
 * `wx.cloud` with no request domain. Identity is a silent server-side openid and the nickname is
 * the player's own input, so this channel owns the rename flow on that platform.
 */
function createWeChatChannel(): WeChatChannel {
  return new WeChatChannel();
}

/**
 * The application: everything that connects the simulation to the real world.
 *
 * It owns one session at a time — the bot-driven attract mode behind the title screen, or the
 * player's run — and routes input, time, rendering, audio and UI between them. All game rules
 * live in `game/`; all drawing in `render/`; this class is only the wiring.
 */
export class App implements UiActions {
  readonly save: SaveData;
  readonly audio = new AudioDirector();
  readonly fx: Fx;
  /** The cosmetic theme layer: what is worn in each slot, its particles and its parallax. */
  private readonly theme: ThemeLayer;
  readonly ui: UI;
  /**
   * The cloud leaderboard mirror, or null when the feature is off. The backing service is picked
   * once, by environment. MiniTool uses only the host's authorized leaderboard APIs.
   */
  readonly cloud: Leaderboard | null;
  private readonly renderer: Renderer;
  /** The character boss's drawing layer: her atlas, baked while she is on screen. */
  private readonly boss: BossLayer;
  /** The WebGL canvas, kept for the context-loss listeners bound in `bindInput`. */
  private readonly canvas: HTMLCanvasElement;

  private session: Session;
  private inRun = false;
  private paused = false;
  private worldWires: (() => void)[] = [];
  private sessionWires: (() => void)[] = [];
  /** Assigned by `refreshLayout`, which the constructor calls before anything reads it. */
  private layout!: Layout;
  private readonly info: SceneInfo = { danger: 0, energy: 0 };

  private lastTime = 0;
  private frameId: number | null = null;
  private fps = 60;
  private dps = 0;
  private lastDamage = 0;
  /** Demo only: seconds until the bot picks a card, or restarts the attract loop. Negative when idle. */
  private demoTimer = -1;
  /** Seconds until the results screen appears, letting the death slow-motion play out. */
  private resultsTimer = -1;
  /**
   * The acquisition reveals still owed, oldest first: a boss's first card mid-run, a relic
   * manuscript at settlement. `collectBossReveals` fills the first kind every played frame,
   * `finishRun` appends the second — `presentNextReveal` spends them one ceremony at a time.
   */
  private readonly revealQueue: CardRevealItem[] = [];
  /** Boss ids this run has already weighed for a reveal, so the queue never doubles her. */
  private readonly revealedBosses = new Set<string>();
  /** True while a reveal is on stage (from queue head to dismissal). */
  private revealActive = false;
  /** True while a mid-run reveal holds the world under its veil; stepping pauses around it. */
  private revealHold = false;
  /** The live ceremony's close handle, so a run folding underneath can put the veil away. */
  private revealCloser: (() => void) | null = null;
  private revealTimer: ReturnType<typeof setTimeout> | null = null;
  /** True from the moment the menu catch-up reveal is queued until the run flow folds it away. */
  private catchupArmed = false;
  private lastRun: { mode: RunMode; starter: Starter; difficulty: DifficultyId } | null = null;
  /**
   * The training ground's panel, built only where the platform constants are false. The panel
   * brings its own screen and its menu row; dead-code elimination drops it — copy included —
   * from the Toy and WeChat packages entirely (same shape as `createCloud`).
   */
  private readonly trainingPanel: TrainingPanel | null;
  /** The training run in flight, when one is: it scores nothing and its save is never touched. */
  private trainingConfig: TrainingConfig | null = null;
  private trial?: Trial;
  private arcade?: ArcadeRun;
  /** True once the training run's level has actually opened, so a later draft means the boss fell. */
  private trainingArmed = false;
  /** Seconds until the training run folds back into the panel, letting the ending play out. */
  private trainingTimer = -1;
  /** Pending wallet-mirror push; rapid purchases coalesce into one storage write. */
  private walletPushTimer: ReturnType<typeof setTimeout> | null = null;
  private autopilot = false;
  private autoPauseOnBlur = true;
  private frozen = false;
  /** False for runs opened at a deeper level through the debug hook: they must not touch records. */
  private scoring = true;
  /** True while the live run is the daily challenge (「每日挑战」): its finish burns the day's gate. */
  private dailyRun = false;
  /** Which records the just-finished run set, shown on the results screen and the share card. */
  private lastFresh: string[] = [];
  /**
   * The run whose cloud upload is still in flight. Outcomes are matched to their own run by
   * reference (every run builds a fresh `RunRecord`), so browsing other screens cannot lose a
   * settled upload and a late answer cannot land on the next run's results.
   */
  private lastCloudRecord: RunRecord | null = null;
  /**
   * Finished runs whose cloud submit failed (offline, rate limit, dead service). They are retried
   * in the background — the local history already keeps the score, this only closes the gap to
   * the board — and bounded so a long offline stretch cannot pile work up.
   */
  private readonly pendingSubmits: RunRecord[] = [];
  /** Timer for the next background retry round; null while none is scheduled. */
  private submitRetryTimer: ReturnType<typeof setTimeout> | null = null;
  /** Delay before the next retry round. Grows per failed round; rate limits answer to patience. */
  private submitRetryDelayMs = 0;
  /** True while a retry round is on the wire, so a fresh submit's flush cannot re-enter it. */
  private flushingSubmits = false;
  /** When the last reroll was accepted; a second click inside the window is ignored. */
  private lastRerollAt = -REROLL_DEBOUNCE_MS;
  /** The render step in effect: the player's choice, or lower while this device cannot keep up. */
  private readonly governor: QualityGovernor;
  /** Recent frame durations. Feeds the governor and the performance readout. */
  private readonly frameTimes = new FrameTimes();
  /** When the last frame was drawn. Idle screens are redrawn at a low rate (see `frame`). */
  private lastRender = 0;
  /** How many of the renderer's shader faults have already reached `debug.errors`. */
  private faultsSeen = 0;
  /** How many of the boss layer's failed bakes have already reached `debug.errors`. */
  private bossFaultsSeen = 0;
  /** How many of the boss pictures' failed decodes have already reached `debug.errors`. */
  private loadFaultsSeen = 0;

  /** Handle for automated inspection and for setting up specific builds while tuning. Exposed on `window`. */
  readonly debug = {
    /**
     * Everything that went wrong. Uncaught errors and rejections arrive here through `main.ts`
     * and the frame loop; the shader faults the renderer swallowed (a theme scene that fell back
     * to the stock sky) are folded in as each frame renders. Should stay empty.
     */
    errors: [] as unknown[],
    advance: (seconds: number): void => this.advance(seconds),
    grant: (id: string, levels = 1): boolean => this.session.grant(id, levels),
    /** Grants a temporary buff in the level being played, as if its capsule had been collected. */
    buff: (id: string): boolean => isBuffId(id) && this.session.world.activateBuff(id),
    state: (): Record<string, unknown> => this.snapshot(),
    /** Starts a run, optionally at a deeper level so a build can be watched against a full wall. */
    start: (
      mode: RunMode = 'campaign',
      starter = 'blank',
      level = 1,
      build?: Record<string, number>,
    ): void => {
      const pick = this.starterById(starter);
      if (!pick) return;
      // A build passed here is in place before the first level opens, so ball count and the like are right from the start.
      const withBuild = build ? { ...pick, grants: { ...pick.grants, ...build } } : pick;
      this.startRun(mode, withBuild, undefined, Math.max(1, Math.floor(level)));
    },
    toMenu: (): void => this.quitToMenu(),
    /**
     * Opens the training ground as its panel would: the boss, the level, the build, unrecorded.
     * The level a boss is lent to does not clip her kit (`training.ts` reads her at home).
     */
    train: (boss: string, level = 10, upgrades: Record<string, number> = {}): void =>
      this.startTraining(normalizeTrainingConfig({ boss, level, upgrades })),
    /** Level of the final audio mix right now, or null before audio has been unlocked by a gesture. */
    audio: (): { status: string; peak: number; rms: number } | null => {
      const level = this.audio.probe();
      return level
        ? { status: this.audio.status, peak: +level.peak.toFixed(3), rms: +level.rms.toFixed(4) }
        : null;
    },
    /**
     * The character boss of the level being played, if there is one: who she is and how each of
     * her parts is. Given a part-to-state map, she is put into it first — for looking at her worn
     * and torn without playing her there.
     */
    character: (states?: Record<string, PartState>, stage?: number): Record<string, unknown> | null => {
      const boss = this.session.world.character;
      if (!boss) return null;
      for (const [id, state] of Object.entries(states ?? {})) {
        const look = boss.state.look[id];
        // Put at rest as well: no white of a blow left on her, nothing knocked out of place.
        if (look) Object.assign(look, { state, flash: 0, dx: 0, dy: 0 });
      }
      // A picture asked for by number is shown settled: for looking at each of them without
      // wearing her down to it. How much of her stands is left as it is.
      if (stage !== undefined && boss.def.stages) {
        boss.state.stage = Math.max(0, Math.min(boss.def.stages.until.length, Math.floor(stage)));
        boss.stageMix = 1;
      }
      return {
        id: boss.def.id,
        phase: boss.state.phase,
        shielded: boss.state.shielded,
        integrity: +boss.state.integrity.toFixed(3),
        face: boss.state.face,
        // Which picture of her shows, and how far in it is (1: settled).
        stage: boss.state.stage,
        stageMix: +boss.stageMix.toFixed(3),
        parts: Object.fromEntries(Object.entries(boss.state.look).map(([id, look]) => [id, look.state])),
        hitboxes: this.session.world.characterDiscs().length,
        art: this.boss.status(),
      };
    },
    /** Halts simulation and effects while still drawing, so an exact frame can be inspected. */
    freeze: (on: boolean): void => {
      this.frozen = on;
    },
    /** The acquisition-reveal flow's internals, for watching the ceremony's wiring in tests. */
    reveal: (): Record<string, unknown> => ({
      queue: [...this.revealQueue],
      active: this.revealActive,
      hold: this.revealHold,
      armed: this.catchupArmed,
      introduced: this.save.records.revealIntroduced,
      bosses: [...this.save.records.bossDefeated],
      pick: catchupRevealItem(this.save),
    }),
    /** Pausing when the window loses focus is on by default; off for unattended test runs. */
    autoPause: (enabled: boolean): void => {
      this.autoPauseOnBlur = enabled;
    },
    /** Lets the built-in bot steer the paddle in the current run. For hands-free demos and tests. */
    autopilot: (on: boolean): void => {
      this.autopilot = on;
      this.session.world.bot = on;
    },
    /** Drains the shield of a scoring run so the results flow can be exercised without playing it out. */
    lose: (): { hits: number; hp: number; state: string } => {
      const world = this.session.world;
      let hits = 0;
      for (let guard = 0; world.state === 'playing' && guard < 100; guard++) {
        const before = world.hp;
        world.damagePlayer(1);
        if (world.hp !== before) hits++;
        if (world.state === 'playing') this.advance(1.05); // wait out the invulnerability window
      }
      return { hits, hp: world.hp, state: world.state };
    },
    /** The run's hit log, raw — what the in-run panel and the results cause block read. */
    hits: (): unknown[] => this.session.run.hits,
    /**
     * Lands one hit of a given channel on the paddle, so every log line and its colour can be
     * exercised without waiting for the real attack: `hurt('beam')`, `hurt('bullet', 'fox/volley')`.
     */
    hurt: (kind: string, origin?: string): unknown => {
      const world = this.session.world;
      const slash = origin?.indexOf('/');
      world.damagePlayer(1, {
        kind: kind as 'bullet',
        ...(origin && slash !== undefined && slash > 0
          ? { origin: { boss: origin.slice(0, slash), move: origin.slice(slash + 1) } }
          : {}),
        x: world.paddle.x,
      });
      return { hp: world.hp, state: world.state };
    },
    /**
     * Composes the share card from the current run without downloading it. Returns its metrics
     * and data URL so automation can inspect the picture; heavy use is only meant for tests.
     */
    scorecard: async (): Promise<{ width: number; height: number; bytes: number; url: string } | null> => {
      this.render(performance.now() / 1000);
      const url = await composeScorecard(this.scorecardData(), this.renderer.snapshot());
      return url ? { width: 1080, height: 1440, bytes: url.length, url } : null;
    },
    /**
     * GPU time of each render pass in ms (median over `frames` redraws of the current view),
     * plus `total`. Every pass is read back and waited on, so the pipeline stalls: for diagnosis
     * on real hardware, never during normal play.
     */
    profile: (frames = 12): Record<string, number> | null => this.profileGpu(frames),
    /** Frame-rate figures over the last few seconds, and the render step currently in effect. */
    perf: (): PerfInfo => this.perf(),
    /** Cloud identity and nickname state, or null when this build has no cloud credentials. */
    cloud: (): Record<string, unknown> | null =>
      this.cloud
        ? {
            kind: this.cloud.kind,
            playerId: this.cloud.playerId,
            nickname: this.cloud.nickname,
            pending: this.cloud.nicknamePending,
          }
        : null,
    /** The 星尘 wallet, purchases, loadout and milestone progress. For tests and tuning. */
    economy: (): Record<string, unknown> => ({ ...this.save.economy }),
    /** What is worn on the paddle, the ball and the background, and every skin owned. */
    skins: (): Record<string, unknown> => ({
      paddle: this.save.economy.skinPaddle,
      ball: this.save.economy.skinBall,
      bg: this.save.economy.skinBg,
      owned: [...this.save.economy.skins],
      /** The themes actually drawn this frame, by slot: null is the stock look. */
      worn: {
        paddle: this.theme.slots().paddle?.id ?? null,
        ball: this.theme.slots().ball?.id ?? null,
        bg: this.theme.slots().bg?.id ?? null,
      },
      /** Theme particles in flight, and how many drift in the background layer. */
      particles: this.theme.particles,
      ambient: this.theme.ambientCount,
    }),
    /** For tests: equips as the shop's buttons do, with the same ownership rules. */
    equipSkin: (id: string | null, kind: 'ball' | 'paddle' | 'bg'): boolean => this.equipSkin(id, kind),
    equipTheme: (id: string | null): boolean => this.equipTheme(id),
    /** For tests: the companions' shelf and party as the screens' buttons work them, with the same rules. */
    companions: {
      owned: (): string[] => this.companionsOwned().map((one) => one.id),
      buy: (id: string): boolean => this.buyCompanion(id),
      toggle: (id: string): boolean => this.toggleParty(id),
      auto: (id: string, auto: boolean): void => this.setCompanionAuto(id, auto),
      move: (id: string, to: number): void => this.moveParty(id, to),
      /** Chooses a skill for a companion; left out, the next of hers round. */
      skill: (id: string, kind?: string): boolean => this.setCompanionSkill(id, kind as CompanionSkillKind),
      /** Throws a companion's cast in the run being played, by her place in the party. */
      cast: (index?: number): boolean => this.isPlaying() && this.session.world.castCompanion(index, true),
    },
  };

  constructor(canvas: HTMLCanvasElement) {
    this.save = loadSave();
    // A season that ended while the game was closed settles before anything reads the wallet:
    // the menu banner quotes the payout the first time the menu shows.
    if (advanceSeason(this.save.economy, new Date())) storeSave(this.save);
    // A save from before the shop existed settles its milestones on first launch: progress
    // already sitting on the records pays out once, and never again (earned ids are remembered).
    const retro = settleMilestones(this.save.records, this.save.economy);
    if (retro.reward > 0) {
      this.save.economy.stardust += retro.reward;
      this.save.economy.lifetime += retro.reward;
      storeSave(this.save);
    }
    this.canvas = canvas;
    // `__WECHAT__` and `__TOY__` are build-time constants: each platform package keeps exactly one
    // channel, and the bundler drops the other clients from that package entirely. The branches
    // run on real flags at runtime only in the web build — the WeChat runtime has no `location`,
    // so `isToyEnvironment()` must never be called there (and is dead code in that package).
    let cloud: Leaderboard | null;
    if (__XHS__) {
      cloud = createXhsChannel();
    } else if (__WECHAT__) {
      cloud = createWeChatChannel();
    } else {
      const toy = isToyEnvironment();
      // `__TOY__` forces the Toy channel and lets the bundler drop the Chedda client (no
      // third-party service in that package).
      cloud = __TOY__
        ? createToyChannel()
        : toy || cloudEnabled()
          ? toy
            ? createToyChannel()
            : createCloud()
          : null;
    }
    this.cloud = cloud;
    // Start where the player asked — unless this device has already proven that is too much.
    const wanted = tierOf(this.save.settings.quality);
    const learned = this.save.device;
    const start = learned && isLighter(learned, wanted) ? learned : wanted;
    this.governor = new QualityGovernor(wanted, start);
    this.renderer = new Renderer(canvas, { surfaces: 16384, lights: 46000, glyphs: 4096 });
    this.boss = new BossLayer();
    // Who can be drawn, and how: 绯樱 is drawn with Canvas 2D the moment she is wanted; the
    // photographed casts are preloaded except on MiniTool, where stageSource loads each on demand
    // to keep decoded pictures out of the startup budget. The platform package carries them too — the copy
    // review settled in 2026-11-30's rounds 20–26, and the fights stand behind the same
    // compliant wording everywhere (AGENTS.md §2.9).
    this.boss.register(HIYOU.id, () => ({ sheet: HIYOU_SHEET, scale: HIYOU_SCALE }));
    const fox = stageSource(loadFOX, FOX_STAGES, foxMotion, FOX.figure);
    this.boss.register(FOX.id, fox);
    if (!__XHS__) void fox.preload();
    const vesper = stageSource(loadVESPER, VESPER_STAGES, vesperMotion, VESPER.figure);
    this.boss.register(VESPER.id, vesper);
    if (!__XHS__) void vesper.preload();
    const knight = stageSource(loadKNIGHT, KNIGHT_STAGES, knightMotion, KNIGHT.figure);
    this.boss.register(KNIGHT.id, knight);
    if (!__XHS__) void knight.preload();
    const flore = stageSource(loadFLORE, FLORE_STAGES, floreMotion, FLORE.figure);
    this.boss.register(FLORE.id, flore);
    if (!__XHS__) void flore.preload();
    const ikaros = stageSource(loadIKAROS, IKAROS_STAGES, ikarosMotion, IKAROS.figure);
    this.boss.register(IKAROS.id, ikaros);
    if (!__XHS__) void ikaros.preload();
    const nymph = stageSource(loadNYMPH, NYMPH_STAGES, nymphMotion, NYMPH.figure);
    this.boss.register(NYMPH.id, nymph);
    if (!__XHS__) void nymph.preload();
    const astraea = stageSource(loadASTRAEA, ASTRAEA_STAGES, astraeaMotion, ASTRAEA.figure);
    this.boss.register(ASTRAEA.id, astraea);
    if (!__XHS__) void astraea.preload();
    const chaos = stageSource(loadCHAOS, CHAOS_STAGES, chaosMotion, CHAOS.figure);
    this.boss.register(CHAOS.id, chaos);
    if (!__XHS__) void chaos.preload();
    const hiyori = stageSource(loadHIYORI, HIYORI_STAGES, hiyoriMotion, HIYORI.figure);
    this.boss.register(HIYORI.id, hiyori);
    if (!__XHS__) void hiyori.preload();
    this.fx = new Fx(particleCapacity(this.governor.current.quality), this.fxSettings());
    this.theme = new ThemeLayer(this.governor.current.quality);
    this.audio.setVolumes(this.save.settings.music, this.save.settings.sfx);
    // The training ground mounts before the UI binds its actions, so the menu row it appends is
    // in the document when `bind()` looks for `data-action="training"`. The Toy build carries it
    // (its copy is written to the release-copy red lines and gates on `check:package`); only the
    // WeChat package leaves it out.
    this.trainingPanel = __WECHAT__ ? null : new TrainingPanel(this);
    this.ui = new UI(this, this.audio, this.save, this.trainingPanel);
    // A companion's badge is a button: tapping it casts her, and is nothing else.
    this.ui.hud.castCompanion = (index) => this.castCompanion(index);
    this.refreshLayout();
    this.session = this.createDemo();
    this.adopt(this.session, true);
    this.bindInput();
  }

  start(): void {
    // The saved language drives both the module state and the static markup before the first screen.
    setLang(this.save.settings.language);
    applyDom();
    this.ui.showMenu();
    this.primeToyIdentity();
    this.syncWalletAtBoot();
    this.scheduleFrame(true);
  }

  /**
   * Resolves the player's identity as early as possible on the B站 Toy channel, so the
   * leaderboard screen already knows who is playing when it opens. The platform's
   * `getUserProfile` needs a user gesture for its first-use consent dialog, and boot has none —
   * so the first attempt fires while the SDK handshake may still answer on its own, and the next
   * two gestures (any click) retry it. Missing every window costs nothing: the leaderboard
   * screen fetches on open, inside its own click, exactly as before.
   */
  private primeToyIdentity(): void {
    const cloud = this.cloud;
    if (!cloud || cloud.kind !== 'toy' || !cloud.loadNickname) return;
    // Bound: the method is stored and called later, and a bare `cloud.loadNickname` would run
    // with `this` undefined and throw on its first line.
    const loadNickname = cloud.loadNickname.bind(cloud);
    let gestures = 0;
    const retry = (): void => {
      if (cloud.nickname || gestures >= 2) {
        document.removeEventListener('pointerdown', retry);
        return;
      }
      gestures += 1;
      void loadNickname();
    };
    void loadNickname(); // Boot attempt: the SDK handshake may already have an answer.
    document.addEventListener('pointerdown', retry);
  }

  // ───────────────────────────── session lifecycle ─────────────────────────────

  private fxSettings(): FxSettings {
    const s = this.save.settings;
    // The draw layer's one `Fx`-less read (the theme painters' paddle squash) follows along here,
    // at the one place every settings change and quality step funnels through.
    fxPrefs.paddleFx = s.paddleFx;
    return {
      shake: s.shake,
      flashes: s.flashes,
      paddleFx: s.paddleFx,
      glow: s.glow,
      quality: this.governor.current.quality,
    };
  }

  private starterById(id: string): Starter | null {
    return [...STARTERS, ...DRIVES].find((starter) => starter.id === id) ?? PROTOCOL_MAP[id] ?? null;
  }

  /** A bot-driven run with a flashy random build, started a few sectors in so the screen is full from the first second. */
  private createDemo(): Session {
    const rng = new RNG(randomSeed());
    return new Session('endless', randomSeed(), {
      bot: true,
      starter: demoStarter(rng),
      level: demoLevel(rng),
    });
  }

  private adopt(session: Session, demo: boolean): void {
    this.dropSessionWires();
    this.endRevealFlow();
    this.session = session;
    this.inRun = !demo;
    this.dailyRun = false;
    const wasPaused = this.paused;
    this.paused = false;
    if (__XHS__ && wasPaused) this.scheduleFrame(true);
    this.resultsTimer = -1;
    this.demoTimer = -1;
    this.ui.resetHud();
    this.listen(session, demo);
  }

  /**
   * Folds the reveal flow away with the run. The queue empties first, so the veil's own close
   * callback lands on nothing; a ceremony still on stage is put away without its follow-ups.
   */
  private endRevealFlow(): void {
    if (this.revealTimer !== null) {
      clearTimeout(this.revealTimer);
      this.revealTimer = null;
    }
    this.revealQueue.length = 0;
    this.revealedBosses.clear();
    this.revealActive = false;
    this.revealHold = false;
    this.catchupArmed = false;
    this.revealCloser?.();
    this.revealCloser = null;
  }

  private listen(session: Session, demo: boolean): void {
    this.wireWorld(session.world, demo);
    // The cast ceremony needs her picture ready the first time she casts: warm the cache.
    for (const pick of session.world.party) new Image().src = bossPortraitSrc(pick.id);
    this.sessionWires.push(
      session.events.on('level', () => {
        // A training run ends at the next draft: arm it the moment its boss level has opened.
        if (this.trainingConfig !== null) this.trainingArmed = true;
        this.onLevel(session, demo);
        // The wall just opened: this boundary is what an accidental close comes back to.
        if (!demo && this.trainingConfig === null && this.scoring) saveCheckpoint(session, this.scoring);
      }),
      session.events.on('draftSupply', () => {
        if (!demo && this.trainingConfig === null && this.scoring) saveCheckpoint(session, this.scoring);
      }),
      session.events.on('draft', (info) => {
        // The training ground's codex is the codex: what it offers must not write the save.
        if (!demo && this.trainingConfig === null) this.noteOffered(info.options);
        if (demo) {
          this.demoTimer = 0.6;
          return;
        }
        // The cards just went up: the table stands again, rerolls included, if the page goes away.
        if (this.trainingConfig === null && this.scoring) saveCheckpoint(session, this.scoring);
        // A training run whose boss level has played is already folding home when its draft
        // arrives; no draft screen may flash in between. An opening protocol's own intro
        // drafts (armed false) still show as usual.
        if (this.trainingConfig !== null && this.trainingArmed) return;
        this.ui.showDraft(info, session);
        this.audio.setMusicDuck(0.55, 0.4);
      }),
      session.events.on('pick', ({ def }) => {
        if (demo) return;
        if (this.trainingConfig === null) this.noteOffered([def]);
        this.audio.ui('pick', RARITY_INFO[def.rarity].rank);
      }),
      // A wave sector paid out. Its drafts repeat the same lines above their cards.
      session.events.on('sectorClear', ({ crystals, shield, picks }) => {
        if (demo) return;
        const lines = [t('draft.rewardCrystals', { n: formatNumber(crystals) })];
        if (shield > 0) lines.push(t('draft.rewardShield', { n: shield }));
        lines.push(t('draft.rewardPicks', { n: picks }));
        this.ui.toast(t('draft.rewardTitle'), lines.join(' · '), 0xffc93c);
      }),
      // The cue follows the session's own word that something left, never the click that asked.
      // Both rewrite run state without a fresh deal or a new wall, so the snapshot follows.
      session.events.on('discard', () => {
        if (!demo) this.audio.ui('discard');
        if (!demo && this.trainingConfig === null && this.scoring) saveCheckpoint(session, this.scoring);
      }),
      // A banned card leaves the pool the same way a discarded level leaves the build — same cue.
      session.events.on('ban', () => {
        if (!demo) this.audio.ui('discard');
        if (!demo && this.trainingConfig === null && this.scoring) saveCheckpoint(session, this.scoring);
      }),
      // A pin leans on every later deal: the snapshot follows the toggle, so a page that goes
      // away at the table comes back to the pins as they stood, not as they were when the table
      // opened. (Both directions ride this — a stale pin returning is the same bug in reverse.)
      session.events.on('pin', () => {
        if (!demo && this.trainingConfig === null && this.scoring) saveCheckpoint(session, this.scoring);
      }),
      session.events.on('phase', ({ phase, previous }) => {
        if (!this.inRun) return;
        // A training run never reaches the results flow: it folds back into its panel instead.
        if (this.trainingConfig !== null) {
          this.onTrainingPhase(phase);
          return;
        }
        if (phase === 'over' || phase === 'won') {
          this.resultsTimer = 1.1;
          // The run just ended for real: there is nothing left to come back to.
          if (this.scoring) clearCheckpoint();
        }
        // A swarm draft folds straight back into the same world — no 'level' event follows the
        // pick, so the return to play rides the phase flip itself. (Every other mode opens a
        // fresh level right after, whose own event does this work; doing it twice is harmless.)
        if (phase === 'playing' && previous === 'draft') {
          this.audio.setMusicDuck(1, 0.4);
          this.ui.showPlay();
        }
      }),
    );
  }

  private onLevel(session: Session, demo: boolean): void {
    this.wireWorld(session.world, demo);
    if (demo) return;
    this.audio.setMusicDuck(1, 0.4);
    this.ui.showPlay();
    this.ui.announceLevel(session);
  }

  /** Connects one world to effects, the theme layer and sound, and (for real runs) to the HUD call-outs. */
  private wireWorld(world: World, demo: boolean): void {
    this.dropWorldWires();
    this.fx.clear();
    this.theme.clear();
    this.worldWires.push(this.fx.attach(world), this.audio.attach(world), this.theme.attach(world));
    if (this.autopilot) world.bot = true;
    if (!demo) this.worldWires.push(this.wireCallouts(world));
    this.lastDamage = world.totalDamage;
    this.dps = 0;
  }

  /** Announcements that are about the interface rather than the world: banners and toasts. */
  private wireCallouts(world: World): () => void {
    // Don't let simultaneous catches or light blocks displace the move just announced.
    let perfectAfter = 0;
    const whenPlaying = (fn: () => void): void => {
      if (this.inRun && !this.paused) fn();
    };
    // The casts' ceremony: her portrait flashed once, her banner line under it — the skill she
    // threw, whichever of hers she is carried with. Several casts can land inside the same
    // beat (a momentum window throws the whole party at once), and each portrait overwrote
    // the last one on the spot, so the hand-thrown cast's face never showed and the picture
    // on screen named someone else's skill. They queue now: a hand-thrown cast preempts, the
    // autopilot's step in after it, each announcing itself in turn.
    const ceremonyQueue: {
      id: string;
      skill: CompanionSkillKind;
      color: number;
      boosted: boolean;
      bonus: number;
    }[] = [];
    const announceCast = (cast: {
      id: string;
      skill: CompanionSkillKind;
      color: number;
      boosted: boolean;
      bonus: number;
    }): void => {
      this.ui.hud.flashPortrait(cast.id, cast.color);
      whenPlaying(() =>
        this.ui.banner({
          title: companionSkillName(cast.id, cast.skill),
          sub: `${t(`characterBoss.${cast.id}.name`)}${cast.boosted ? ` · ${t('companion.boost')} +${Math.round(cast.bonus * 100)}%` : ''}`,
          color: cast.color,
          small: true,
          duration: 1.1,
          key: 'companion',
        }),
      );
    };
    let ceremonyTimer: number | null = null;
    const stepCeremony = (): void => {
      const next = ceremonyQueue.shift();
      if (!next) {
        ceremonyTimer = null;
        return;
      }
      announceCast(next);
      ceremonyTimer = window.setTimeout(stepCeremony, 900);
    };
    const off = [
      world.events.on('comboTier', ({ tier }) =>
        whenPlaying(() => {
          const info = COMBO_TIERS[tier];
          if (info)
            this.ui.banner({
              title: info.name,
              sub: comboTierLabel(tier),
              color: info.color,
              small: true,
              duration: 1.1,
              key: 'tier',
            });
        }),
      ),
      world.events.on('rallyBlock', ({ blue }) =>
        whenPlaying(() => {
          if (!blue) return;
          perfectAfter = world.time + 0.9;
          this.ui.banner({
            title: t('rally.triple'),
            color: 0x4adfff,
            small: true,
            duration: 0.9,
            key: 'perfect',
          });
        }),
      ),
      world.events.on('trickCharge', () =>
        whenPlaying(() => {
          perfectAfter = world.time + 1.2;
          this.ui.banner({
            title: 'PERFECT 1/2',
            sub: t('arcade.move'),
            color: 0x7dffe0,
            small: true,
            duration: 1.2,
            key: 'perfect',
          });
        }),
      ),
      world.events.on('trickReady', () =>
        whenPlaying(() => {
          perfectAfter = world.time + 1.65;
          this.ui.banner({
            title: t('arcade.ready'),
            sub: t('arcade.aim'),
            color: 0xffdc75,
            small: true,
            duration: 1.65,
            key: 'perfect',
          });
        }),
      ),
      world.events.on('trick', ({ kind }) =>
        whenPlaying(() => {
          perfectAfter = world.time + 0.96;
          this.ui.banner({
            title: t('arcade.' + kind),
            color: TRICK_COLORS[kind],
            small: true,
            duration: 0.96,
            key: 'perfect',
          });
        }),
      ),
      world.events.on('fusion', ({ id }) =>
        whenPlaying(() => {
          const info = FUSIONS.find((f) => f.id === id)!;
          this.ui.toast(
            t('arcade.fused', { name: t('arcade.' + id) }),
            t('arcade.' + id + 'Desc'),
            info.color,
            'fusion',
          );
        }),
      ),
      world.events.on('paddle', ({ perfect }) =>
        whenPlaying(() => {
          if (perfect && world.time >= perfectAfter)
            this.ui.banner({
              title: 'PERFECT',
              sub: t('callouts.perfectSub'),
              color: 0x7dffe0,
              small: true,
              duration: 0.75,
              key: 'perfect',
            });
        }),
      ),
      world.events.on('bulletPop', ({ perfect }) =>
        whenPlaying(() => {
          // A shot stopped dead on the paddle's centre: the block's own perfect, announced in
          // the catch's voice and under the catch's key, so the two never stack a pair of banners.
          if (perfect && world.time >= perfectAfter)
            this.ui.banner({
              title: 'PERFECT',
              sub: t('callouts.blockSub'),
              color: 0x7dffe0,
              small: true,
              duration: 0.75,
              key: 'perfect',
            });
        }),
      ),
      world.events.on('reaction', ({ id, first }) =>
        whenPlaying(() => {
          const info = REACTIONS.find((r) => r.id === id);
          if (first && info)
            this.ui.toast(
              t('callouts.reactionToast', { name: reactionName(info) }),
              t('callouts.reactionDetail', { recipe: reactionRecipe(info), desc: reactionDesc(info) }),
              info.color,
            );
        }),
      ),
      world.events.on('boss', ({ phase }) =>
        whenPlaying(() => {
          const boss = world.boss;
          if (phase === 'die')
            this.ui.banner({
              title: 'BOSS DOWN',
              sub: t('callouts.bossDownSub'),
              color: 0xffd24a,
              duration: 2,
            });
          else if (phase === 'enrage')
            this.ui.banner({
              title: 'ENRAGED',
              sub: t('callouts.enragedSub'),
              color: 0xff3d5a,
              small: true,
              duration: 1.3,
              key: 'boss',
            });
          else if (boss)
            this.ui.banner({
              title: `PHASE ${boss.phase}`,
              sub: t('callouts.phaseSub', { n: boss.phase }),
              color: 0xff2fb0,
              small: true,
              duration: 1.1,
              key: 'boss',
            });
        }),
      ),
      // Her fall is announced in the lattice boss's own voice: same banner, her colour — the
      // swarm's boss waves have no sector clear to lean on, so this is their moment too.
      world.events.on('character', ({ kind, moment, color }) =>
        whenPlaying(() => {
          if (kind !== 'line' || moment !== 'defeated') return;
          this.ui.banner({
            title: 'BOSS DOWN',
            sub: t('callouts.bossDownSub'),
            color,
            duration: 2,
            key: 'bossdown',
          });
        }),
      ),
      world.events.on('overdrive', (phase) =>
        whenPlaying(() => {
          if (phase === 'start')
            this.ui.banner({
              title: 'OVERDRIVE',
              sub: t('callouts.overdriveSub'),
              color: 0x9ff3ff,
              small: true,
              duration: 1,
              key: 'od',
            });
        }),
      ),
      world.events.on('timeStop', (phase) =>
        whenPlaying(() => {
          if (phase === 'start')
            this.ui.banner({
              title: 'TIME STOP',
              sub: t('callouts.timeStopSub'),
              color: 0xcfe6ff,
              small: true,
              duration: 1.1,
              key: 'ts',
            });
        }),
      ),
      // A capsule collected: the buff's codename over its localised name and how long it is for.
      world.events.on('buff', ({ id, duration, twin }) =>
        whenPlaying(() => {
          // Time stop already calls itself out; a second banner would only shout over the first.
          if (id === 'timestop') return;
          const def = BUFF_MAP[id];
          const name = buffName(def);
          const sub =
            duration > 0
              ? t(twin ? 'callouts.buffTwinSub' : 'callouts.buffSub', { name, n: Math.round(duration) })
              : `${name} · ${buffShort(def)}`;
          this.ui.banner({
            title: def.code,
            sub,
            color: buffColor(id),
            small: true,
            duration: 1.5,
          });
        }),
      ),
      world.events.on('dodge', () =>
        whenPlaying(() =>
          this.ui.banner({
            title: 'DODGE',
            sub: t('callouts.dodgeSub'),
            color: 0xffffff,
            small: true,
            duration: 0.9,
            key: 'dodge',
          }),
        ),
      ),
      world.events.on('secondWind', () =>
        whenPlaying(() =>
          this.ui.banner({
            title: 'SECOND WIND',
            sub: t('shop.secondWindSub'),
            color: 0x7dffe0,
            small: true,
            duration: 1.4,
            key: 'secondwind',
          }),
        ),
      ),
      world.events.on('companion', ({ id, skill, color, boosted, bonus, manual }) => {
        const cast = { id, skill, color, boosted, bonus };
        if (manual) {
          // The player's own cast is never eaten: whatever is playing or queued steps aside.
          if (ceremonyTimer !== null) window.clearTimeout(ceremonyTimer);
          ceremonyQueue.length = 0;
          announceCast(cast);
          ceremonyTimer = window.setTimeout(stepCeremony, 900);
          return;
        }
        // The autopilot's casts queue behind the one on stage, capped so a cascade never
        // piles up: each shows her own portrait and banner when her turn comes.
        if (ceremonyQueue.length >= 3) return;
        ceremonyQueue.push(cast);
        if (ceremonyTimer === null) stepCeremony();
      }),
      world.events.on('clear', () =>
        whenPlaying(() => {
          const { wave, waves } = world.level;
          // A wave sector's earlier waves are a beat, not a finish: only its last one clears it.
          if (wave < waves) {
            this.ui.banner({
              title: `WAVE ${wave}/${waves}`,
              sub: t('callouts.waveClearSub'),
              small: true,
              duration: 1.25,
              key: 'wave',
            });
            return;
          }
          this.ui.banner({ title: 'SECTOR CLEAR', sub: t('callouts.sectorClearSub'), duration: 1.5 });
        }),
      ),
    ];
    return () => {
      // The ceremony's timer rides real time, so it dies with the wires and never announces
      // for a world that is already gone.
      if (ceremonyTimer !== null) window.clearTimeout(ceremonyTimer);
      for (const fn of off) fn();
    };
  }

  private dropWorldWires(): void {
    for (const fn of this.worldWires) fn();
    this.worldWires = [];
  }

  private dropSessionWires(): void {
    for (const fn of this.sessionWires) fn();
    this.sessionWires = [];
    this.dropWorldWires();
  }

  // ───────────────────────────── run control (called by the UI) ─────────────────────────────

  /** Today's challenge state for the menu badge (`UiActions`). */
  dailyChallenge(): { due: boolean; best: number } {
    const challenge = this.save.economy.challenge;
    return { due: challengeDue(challenge, dayKey()), best: challenge.best };
  }

  startRun(mode: RunMode, starter: Starter, difficulty: DifficultyId = 'standard', level = 1): void {
    this.audio.unlock();
    this.lastRun = { mode, starter, difficulty };
    this.scoring = level <= 1;
    const econ = this.save.economy;
    // The trial supply rides along as a one-run gift: it takes no loadout slot, and the session
    // de-duplicates supplies, so a repeat entry is harmless.
    const supplies = econ.trialSupply ? [...econ.loadout, econ.trialSupply] : econ.loadout;
    const session = new Session(mode, this.resolveSeed(), {
      tricks: true,
      starter,
      level,
      difficulty: difficultyOf(difficulty),
      supplies,
      companions: this.partyPicks(),
      // The web build can show a character wherever the world puts one (her boss sectors of
      // the campaign); the WeChat shell has no layer for her, so it never turns this on.
      characterBoss: true,
      swarm: mode === 'swarm',
      // The swarm tab's feed switch, read once here like the clock: the frenzy variant or the
      // standard ladder, kept for the whole run whatever the setting says afterwards.
      swarmVariant: mode === 'swarm' ? this.save.settings.swarmVariant : 'standard',
      // The starter screen's clock toggle: endless and swarm only. The campaign always runs at
      // the standard pace whatever the save says, and a run already in play keeps the pace it
      // opened with — the setting is read here and never again.
      speedScale:
        mode !== 'campaign' ? SPEED_SCALE_BY_SETTING[this.save.settings.speed] : 1,
      autoOverdrive: this.save.settings.autoOverdrive,
    });
    this.ui.clearCallouts();
    this.dailyRun = false;
    this.adopt(session, false);
    if (this.scoring) {
      // A real run spends the trial the moment it opens, whatever happens later in the run;
      // deeper debug runs (level > 1) neither spend nor touch the save's run count.
      econ.trialSupply = null;
      this.save.records.runs++;
      // The habit counter behind the starter screen's 「常用」 sort: every opened run counts,
      // wins or not (winsByStarter stays the milestone's campaign-wins record).
      econ.picksByStarter[starter.id] = (econ.picksByStarter[starter.id] ?? 0) + 1;
      // A fresh run supersedes whatever a previous one left behind.
      clearCheckpoint();
      storeSave(this.save);
      // Opens the server-side window for this run. Fire-and-forget: the first frame must not wait.
      this.cloud?.beginRun();
    }
    session.start();
  }

  /**
   * 「每日挑战」: today's seeded endless run. The seed derives from the local day key (`game/daily`),
   * the frame is the pure one — blank protocol, standard tier, no carried supplies or party — so
   * everyone who starts it that day plays the same walls. The first settled run of the day is the
   * scored one (it lands on the cloud boards through the ordinary path, whose Toy overall slot
   * already keeps a `day` window); anything after that is practice, unrecorded.
   */
  startDaily(): void {
    this.audio.unlock();
    const today = dayKey();
    const starter = STARTERS.find((entry) => entry.id === 'blank') ?? STARTERS[0]!;
    const econ = this.save.economy;
    this.lastRun = { mode: 'endless', starter, difficulty: 'standard' };
    this.scoring = challengeDue(econ.challenge, today);
    this.dailyRun = true;
    const session = new Session('endless', dailySeed(today), {
      tricks: true,
      starter,
      difficulty: difficultyOf('standard'),
      supplies: [],
      companions: [],
      characterBoss: true,
      // A control preference, not a loadout: the daily frame stays pure, the paddle still fires
      // its own full meter when the player asked for that before the run.
      autoOverdrive: this.save.settings.autoOverdrive,
    });
    this.ui.clearCallouts();
    this.adopt(session, false);
    if (this.scoring) {
      this.save.records.runs++;
      econ.picksByStarter[starter.id] = (econ.picksByStarter[starter.id] ?? 0) + 1;
      clearCheckpoint();
      storeSave(this.save);
      this.cloud?.beginRun();
    }
    session.start();
  }

  // ───────────────────────────── training ground (never recorded) ─────────────────────────────

  /** Opens the training run a panel config describes: its level, its boss, its build, unrecorded. */
  startTraining(config: TrainingConfig): void {
    this.openTraining(config);
  }

  startTrial(id: PathId): void {
    const path = pathById(id);
    const now = new Date();
    if (!path || (!trialOpen(this.save.records.research, path) && rotationAt(now).today !== path)) return;
    this.openTraining(trialConfig(path), new Trial(id, now));
  }

  startArcade(id: ArcadeId): void {
    const state = this.save.records.research;
    if (!arcadeOpen(state, id)) return;
    this.openTraining(arcadeConfig(id), new ArcadeRun(id, state));
  }

  private openTraining(config: TrainingConfig, attempt?: Trial | ArcadeRun): void {
    this.audio.unlock();
    this.trial = attempt instanceof Trial ? attempt : undefined;
    this.arcade = attempt instanceof ArcadeRun ? attempt : undefined;
    this.trainingConfig = config;
    this.trainingArmed = false;
    this.trainingTimer = -1;
    // No ordinary retry may rise from a training run, and nothing here may score.
    this.lastRun = null;
    this.scoring = false;
    this.dailyRun = false;
    const seed = this.trial ? TRIALS[this.trial.id].seed : (this.arcade?.seed ?? this.resolveSeed());
    const session = new Session('campaign', seed, {
      ...trainingSessionOptions(config),
      autoOverdrive: this.save.settings.autoOverdrive,
      tricks: !attempt,
    });
    this.arcade?.attach(session);
    this.ui.clearCallouts();
    this.adopt(session, false);
    session.start();
  }

  /**
   * The skill the save chose for a companion, where it chose one of hers: what the training
   * ground carries her with first. Nothing stored, or a skill she no longer has, gives none.
   */
  companionSkill(id: string): CompanionSkillKind | undefined {
    const kind = this.save.economy.partySkills[id];
    return isCompanionSkill(id, kind) ? kind : undefined;
  }

  /** Which way a training run ends: the phase listener has already kept the results flow away. */
  private onTrainingPhase(phase: SessionPhase): void {
    // The opening draft (a protocol's own picks) is not an end — only after the level has played
    // does a draft mean the boss fell. A drained shield ends mid-fight; a win ends the campaign.
    if (phase === 'over' || phase === 'won' || (phase === 'draft' && this.trainingArmed)) {
      this.trainingTimer = 1.1;
    }
  }

  /** Presets only record personal progress. Never settle these as scored runs. */
  private finishTraining(): void {
    const config = this.trainingConfig;
    if (!config) return;
    const summary = summarizeTraining(this.session, this.session.phase !== 'over');
    const trialResult = this.trial?.finish(this.save.records.research, this.session);
    const arcadeResult = this.arcade?.finish(this.save.records.research, this.session);
    if (trialResult?.won || arcadeResult?.record) storeSave(this.save);
    this.arcade = undefined;
    this.trial = undefined;
    this.trainingConfig = null;
    this.trainingArmed = false;
    this.trainingTimer = -1;
    this.ui.clearCallouts();
    this.lastRun = null;
    this.adopt(this.createDemo(), true);
    if (trialResult) this.ui.showTrialResult(trialResult);
    else if (arcadeResult) this.ui.showArcadeResult(arcadeResult);
    else this.ui.showTraining(summary);
    this.audio.setMusicDuck(1, 0.5);
  }

  /** A fixed seed makes every run with the same choices identical: levels and drafts are both derived from it. */
  private resolveSeed(): number {
    const text = this.save.settings.seed.trim();
    if (!text) return randomSeed();
    return /^\d{1,10}$/.test(text) ? Number(text) >>> 0 : hashString(text);
  }

  resume(): void {
    if (!this.paused) return;
    this.audio.unlock();
    this.paused = false;
    if (__XHS__) this.scheduleFrame(true);
    this.ui.showPlay();
    this.audio.setMusicDuck(1, 0.3);
  }

  pause(): void {
    if (!this.canPause()) return;
    this.paused = true;
    if (__XHS__) this.stopFrame();
    this.session.world.input.x = null;
    this.ui.showPause(this.session);
    this.audio.setMusicDuck(0.3, 0.2);
  }

  quitToMenu(): void {
    this.cloud?.abandonRun();
    // Walking away is a decision: the run is given up, so nothing may come back from it. An
    // accidental close never passes through here, which is exactly what the checkpoint is for.
    clearCheckpoint();
    // A training run left mid-flight folds away unrecorded, like one that finished.
    this.arcade = undefined;
    this.trial = undefined;
    this.trainingConfig = null;
    this.trainingArmed = false;
    this.trainingTimer = -1;
    this.ui.clearCallouts();
    this.lastRun = null;
    this.adopt(this.createDemo(), true);
    this.ui.showMenu();
    this.audio.setMusicDuck(1, 0.5);
  }

  retry(): void {
    if (this.arcade && this.trainingConfig) {
      this.openTraining(this.trainingConfig, this.arcade);
      return;
    }
    if (this.trial && this.trainingConfig) {
      // A retry from pause keeps the loaded preset even if the rotation changed in the meantime.
      this.openTraining(this.trainingConfig, new Trial(this.trial.id));
      return;
    }
    // The training ground retries its own config; it never produced a lastRun to retry.
    if (this.trainingConfig) {
      this.startTraining(this.trainingConfig);
      return;
    }
    if (this.lastRun) this.startRun(this.lastRun.mode, this.lastRun.starter, this.lastRun.difficulty);
    else this.quitToMenu();
  }

  /**
   * The menu's resume ask (`ui/resumePrompt.ts`): the depth a checkpointed run reached, or null
   * when there is nothing to come back to.
   */
  readonly checkpoint = {
    pending: (): number | null => loadCheckpoint()?.run.level ?? null,
    accept: (): void => {
      this.resumeRun();
    },
    discard: (): void => clearCheckpoint(),
  };

  /**
   * Puts a checkpointed run back where it stood. Everything about the run rides in through the
   * checkpoint — the level restarts whole, at the boundary the snapshot covered. The run-start
   * bookkeeping does *not* run again: the trial was spent, the counters were bumped and the
   * server window was opened when the run first began, and a resume is the same run continuing.
   * False when there was nothing to resume.
   */
  resumeRun(): boolean {
    const cp = loadCheckpoint();
    if (!cp) return false;
    this.audio.unlock();
    const starter = cp.options.starterId ? this.starterById(cp.options.starterId) : null;
    this.lastRun = starter ? { mode: cp.run.mode, starter, difficulty: cp.run.difficulty } : null;
    this.scoring = cp.options.scoring;
    const session = new Session(cp.run.mode, cp.run.seed, {
      tricks: true,
      level: cp.run.level,
      difficulty: difficultyOf(cp.run.difficulty),
      supplies: cp.options.supplies,
      companions: cp.options.companions,
      characterBoss: cp.options.characterBoss,
      restore: cp,
      autoOverdrive: this.save.settings.autoOverdrive,
    });
    this.ui.clearCallouts();
    this.adopt(session, false);
    // The run window died with the page that opened it; a fresh one lets the settled run submit.
    if (this.scoring) this.cloud?.beginRun();
    session.start();
    return true;
  }

  choose(id: string): void {
    // The session emits the next 'level' event, which is what returns the UI to play.
    this.session.choose(id);
  }

  reroll(): void {
    // A double-click lands as two clicks a moment apart; only the first may spend crystals.
    // The R key shares the cadence, which reads as deliberate in play.
    const now = performance.now();
    if (now - this.lastRerollAt < REROLL_DEBOUNCE_MS) return;
    this.lastRerollAt = now;
    this.audio.ui(this.session.reroll() ? 'uiClick' : 'deny');
  }

  skip(): void {
    this.session.skip();
  }

  discard(id: string): boolean {
    return this.session.discard(id);
  }

  ban(id: string): boolean {
    return this.session.ban(id);
  }

  /** Pins or unpins one offered card, for crystals: a pinned card stays on the table through its rerolls. Null when the ask cannot be granted. */
  pin(id: string): boolean | null {
    return this.session.pin(id);
  }

  overdrive(): void {
    this.audio.unlock();
    this.session.world.tryOverdrive();
  }

  /** A companion's cast by hand: whoever's turn it is, or the one at `index` in the party. */
  private castCompanion(index?: number): void {
    this.audio.unlock();
    if (!this.isPlaying()) return;
    // Nothing thrown — the clock is short, the level is between states, or nothing is there to
    // hit — reads as a refusal, never as a silent press. A hand-thrown cast: the player's own
    // timing is what the momentum window pays the bigger share to.
    if (!this.session.world.castCompanion(index, true)) this.audio.ui('deny');
  }

  updateSettings(patch: Partial<Settings>): void {
    Object.assign(this.save.settings, patch);
    if (patch.quality) {
      // A choice made by hand outranks everything the governor has learned about this device.
      this.governor.choose(tierOf(patch.quality));
      this.save.device = null;
    }
    if (patch.language) {
      // The static markup sweep plus a re-render of whatever is on screen; the HUD self-heals.
      setLang(patch.language);
      this.ui.applyLanguage();
    }
    storeSave(this.save);
    this.audio.setVolumes(this.save.settings.music, this.save.settings.sfx);
    this.fx.applySettings(this.fxSettings());
    this.theme.setQuality(this.governor.current.quality);
  }

  // ───────────────────────────── 星尘商店 (called by the UI) ─────────────────────────────

  buyProtocol(id: string): boolean {
    const def = PROTOCOL_MAP[id];
    const econ = this.save.economy;
    if (!def || econ.protocols.includes(id) || econ.stardust < def.price) return false;
    econ.stardust -= def.price;
    econ.protocols.push(id);
    if (econ.wishlist === id) econ.wishlist = null;
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  buySupply(id: string): boolean {
    if (!isSupplyId(id)) return false;
    const def = SUPPLY_MAP[id];
    const econ = this.save.economy;
    if (econ.supplies.includes(id) || econ.stardust < def.price) return false;
    econ.stardust -= def.price;
    econ.supplies.push(id);
    if (econ.wishlist === id) econ.wishlist = null;
    // Owning it ends the trial: a taste of something you now have would be dead weight.
    if (econ.trialSupply === id) econ.trialSupply = null;
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  /** Spends 星尘 on a cosmetic skin — a recolouring, or one part of a theme. The verdict itself is a pure function (see `render/skins`). */
  buySkin(id: string): boolean {
    const econ = this.save.economy;
    if (!canBuySkin(econ.stardust, econ.skins, id)) return false;
    econ.stardust -= SKIN_MAP[id]!.price;
    econ.skins.push(id);
    if (econ.wishlist === id) econ.wishlist = null;
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  /**
   * Spends 星尘 on a whole theme at once: every part of it the wallet lacks, at the set price
   * less what its owned parts already cost. The verdict is a pure function (see
   * `render/themes/catalog`); the parts land in the same list a single purchase would put them.
   */
  buyTheme(id: string): boolean {
    if (!isThemeId(id)) return false;
    const econ = this.save.economy;
    if (!canBuyTheme(econ.stardust, econ.skins, id)) return false;
    econ.stardust -= themeRemainder(econ.skins, id);
    for (const kind of themeMissing(econ.skins, id)) {
      const part = themePartId(id, kind);
      econ.skins.push(part);
      if (econ.wishlist === part) econ.wishlist = null;
    }
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  /**
   * Wears a theme whole — its paddle, its ball and its background in the three slots at once —
   * or, with null, takes every theme off and returns all three to the stock look. Wearing is
   * only ever a change of what is drawn: nothing in the run is touched.
   */
  equipTheme(id: string | null): boolean {
    const econ = this.save.economy;
    if (id === null) {
      econ.skinPaddle = null;
      econ.skinBall = null;
      econ.skinBg = null;
    } else {
      if (!isThemeId(id) || !canEquipTheme(econ.skins, id)) return false;
      econ.skinPaddle = themePartId(id, 'paddle');
      econ.skinBall = themePartId(id, 'ball');
      econ.skinBg = themePartId(id, 'bg');
    }
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  /** Equips an owned skin of the kind; null clears back to the stock look. */
  equipSkin(id: string | null, kind: SkinKind): boolean {
    const econ = this.save.economy;
    if (!canEquipSkin(econ.skins, id, kind)) return false;
    if (kind === 'ball') econ.skinBall = id;
    else if (kind === 'paddle') econ.skinPaddle = id;
    else econ.skinBg = id;
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  /**
   * The shop's try-on: an outfit the live scene wears on top of the save's equips — including
   * looks the wallet does not hold yet, which is the point of a preview. Nothing is written;
   * null returns every slot to whatever the save says.
   */
  previewOutfit(outfit: SkinOutfit | null): void {
    this.outfit = outfit;
  }

  toggleWishlist(id: string): void {
    const econ = this.save.economy;
    if (!PROTOCOL_MAP[id] && !isSupplyId(id)) return;
    econ.wishlist = econ.wishlist === id ? null : id;
    storeSave(this.save);
    this.pushWallet();
  }

  /** Points the one-run free trial at an unowned supply; the same id again clears it. */
  setTrialSupply(id: string): void {
    const econ = this.save.economy;
    // A trial is a taste of something not owned yet: unknown or owned ids are refused.
    if (!isSupplyId(id) || econ.supplies.includes(id)) return;
    econ.trialSupply = econ.trialSupply === id ? null : id;
    storeSave(this.save);
    this.pushWallet();
  }

  toggleLoadout(id: string): boolean {
    if (!isSupplyId(id)) return false;
    const econ = this.save.economy;
    if (!econ.supplies.includes(id)) return false;
    const index = econ.loadout.indexOf(id);
    if (index >= 0) econ.loadout.splice(index, 1);
    else {
      // Slot gates read the record, so carrying more is always earned by playing, never bought.
      const clears = Object.values(econ.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
      if (supplyCost(econ.loadout) + SUPPLY_MAP[id].slots > slotLimit(this.save.records.runs, clears)) {
        return false;
      }
      econ.loadout.push(id);
    }
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  // ───────────────────────────── companions ─────────────────────────────

  /** 1 once any campaign has been won on any tier; the seat and unlock gates read it. */
  private campaignClears(): number {
    return Object.values(this.save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
  }

  /** Every companion this save may carry: bought with stardust, or cleared on her own level. */
  companionsOwned(): CompanionDef[] {
    const { economy, records } = this.save;
    return companionsAvailable(economy.companions, records.bestCampaign, this.campaignClears());
  }

  /** Spends 星尘 on a companion — for the player who cannot reach her chapter. One already cleared is not for sale. */
  buyCompanion(id: string): boolean {
    const econ = this.save.economy;
    const available = this.companionsOwned().map((one) => one.id);
    if (!mayBuyCompanion(econ.stardust, available, id)) return false;
    econ.stardust -= COMPANION_MAP[id]!.price;
    econ.companions.push(id);
    if (econ.wishlist === id) econ.wishlist = null;
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  /** Carries a companion into the next run, or takes her out. False when she is not available or the seats are full. */
  toggleParty(id: string): boolean {
    const econ = this.save.economy;
    if (!this.companionsOwned().some((one) => one.id === id)) return false;
    const index = econ.party.indexOf(id);
    if (index >= 0) {
      econ.party.splice(index, 1);
      econ.partyManual = econ.partyManual.filter((one) => one !== id);
    } else {
      const seats = partySeats(econ.companions, this.save.records.bestCampaign, this.campaignClears());
      if (econ.party.length >= seats) return false;
      econ.party.push(id);
    }
    storeSave(this.save);
    this.pushWallet();
    return true;
  }

  /** Sets where a carried companion takes her turn: on her own (`auto`), or at the player's word. */
  setCompanionAuto(id: string, auto: boolean): void {
    const econ = this.save.economy;
    if (!econ.party.includes(id)) return;
    const manual = econ.partyManual.filter((one) => one !== id);
    if (!auto) manual.push(id);
    econ.partyManual = manual;
    storeSave(this.save);
    this.pushWallet();
  }

  /** The party in the order the run takes its turns: the saved order. */
  moveParty(id: string, to: number): void {
    const econ = this.save.economy;
    const from = econ.party.indexOf(id);
    if (from < 0) return;
    econ.party.splice(from, 1);
    econ.party.splice(Math.max(0, Math.min(econ.party.length, to)), 0, id);
    storeSave(this.save);
    this.pushWallet();
  }

  /**
   * Carries a companion with another of her skills — the next one round where `kind` is left
   * out. False when she is not available or the skill is not one of hers.
   */
  setCompanionSkill(id: string, kind?: CompanionSkillKind): boolean {
    const econ = this.save.economy;
    if (!this.companionsOwned().some((one) => one.id === id)) return false;
    const chosen = kind ?? nextSkill(id, chosenSkill(id, econ.partySkills).kind)?.kind;
    if (!chosen || !isCompanionSkill(id, chosen)) return false;
    econ.partySkills = { ...econ.partySkills, [id]: chosen };
    storeSave(this.save);
    return true;
  }

  /** The party as a run carries it, dropping anyone no longer available. */
  partyPicks(): CompanionPick[] {
    const econ = this.save.economy;
    const owned = new Set(this.companionsOwned().map((one) => one.id));
    return partyPicks(econ.party, econ.partyManual, econ.partySkills).filter((pick) => owned.has(pick.id));
  }

  // ───────────────────────────── wallet mirror (B站 Toy storage) ─────────────────────────────

  /**
   * Coalesces a wallet push into the platform's per-user cloud storage. Best-effort by design:
   * a refused or failed write costs nothing (the local save is the truth), and bursts of
   * purchases collapse into one write so the shared storage quota is spent like a click, not
   * like a keystroke.
   */
  private pushWallet(): void {
    const mirror = this.cloud?.wallet;
    if (!mirror) return;
    if (this.walletPushTimer !== null) clearTimeout(this.walletPushTimer);
    this.walletPushTimer = setTimeout(() => {
      this.walletPushTimer = null;
      void mirror.save(this.save.economy);
    }, 500);
  }

  /**
   * Adopts a richer wallet from the cloud once per launch, then pushes the local one back so the
   * mirror follows this device from here on. The load can take seconds (the SDK loads lazily),
   * so it never blocks the menu; when it adopts, the menu is refreshed if it is still on screen,
   * which is the only surface that quotes the balance unprompted.
   */
  private syncWalletAtBoot(): void {
    const mirror = this.cloud?.wallet;
    if (!mirror) return;
    void (async () => {
      const cloud = await mirror.load();
      const adopted = mergeWallet(this.save.economy, cloud);
      if (adopted) {
        this.save.economy = adopted;
        storeSave(this.save);
        // Both surfaces that quote the balance unprompted: the menu, and a shop opened within
        // the seconds the cloud read took.
        if (this.ui.screen === 'menu') this.ui.showMenu();
        else this.ui.refreshShopIfOpen();
      } else {
        this.pushWallet();
      }
    })();
  }

  perf(): PerfInfo {
    return {
      fps: +this.frameTimes.fps.toFixed(1),
      lowFps: +this.frameTimes.lowFps.toFixed(1),
      jank: +this.frameTimes.jank.toFixed(3),
      samples: this.frameTimes.count,
      tier: { ...this.governor.current },
      adjusted: this.governor.adjusted,
      gaveUp: this.governor.gaveUp,
    };
  }

  /** See the debug hook of the same name: per-pass GPU timings; stalls the pipeline while it runs. */
  profileGpu(frames = 12): Record<string, number> | null {
    const samples = new Map<string, number[]>();
    let last = 0;
    this.renderer.profileHook = (label) => {
      if (label === 'start') {
        last = performance.now();
        return;
      }
      this.renderer.gl.sync();
      const now = performance.now();
      const list = samples.get(label) ?? [];
      list.push(now - last);
      samples.set(label, list);
      last = now;
    };
    this.refreshLayout();
    try {
      for (let i = 0; i < Math.max(1, Math.min(frames, 120)); i++) this.render(performance.now() / 1000);
    } finally {
      this.renderer.profileHook = null;
    }
    const out: Record<string, number> = { total: 0 };
    for (const [label, list] of samples) {
      list.sort((a, b) => a - b);
      out[label] = +(list[Math.floor(list.length / 2)] ?? 0).toFixed(3);
      out.total = +(out.total + out[label]).toFixed(3);
    }
    return out;
  }

  private canPause(): boolean {
    return this.inRun && !this.paused && !this.revealHold && this.session.phase === 'playing';
  }

  private isPlaying(): boolean {
    return this.inRun && !this.paused && !this.revealHold && this.session.phase === 'playing';
  }

  private noteOffered(defs: UpgradeDef[]): void {
    const known = this.save.records.discovered;
    let changed = false;
    for (const def of defs) {
      if (!known.includes(def.id)) {
        known.push(def.id);
        changed = true;
      }
    }
    if (changed) storeSave(this.save);
  }

  private finishRun(won: boolean): void {
    // Records, 星尘 settlement, the stored entry and its rank live in `game/finish.ts` — game
    // rule shared verbatim with the WeChat shell, so the two platforms cannot drift on payout.
    // The Toy wallet mirror syncs right after the save absorbs this run (pushWallet, main's
    // addition), then the results screen comes up.
    // One last sweep before settlement absorbs the defeat record: a boss that fell into the
    // run's very end has owed her ceremony since the frame she went down.
    this.collectBossReveals();
    const previousPeaks = { ...this.save.records.research.peaks };
    const result = settleFinishedRun(
      this.save,
      this.session,
      won,
      this.scoring,
      this.lastRun?.starter.id ?? null,
    );
    if (result.record) this.pushWallet();
    this.lastFresh = result.fresh;
    this.audio.setMusicDuck(0.5, 0.8);
    this.ui.showResults(this.session, won, result.fresh, result.rank, result.payout, previousPeaks);
    // The results settle first, then the ceremony plays above them: a first boss card this run
    // never got its mid-run moment, plus the 拾遗 manuscript the settlement just rolled.
    if (result.payout?.relic) this.revealQueue.push({ kind: 'relic', id: result.payout.relic });
    if (this.revealQueue.length > 0) this.presentNextReveal(750);
    if (result.record && result.cloudEligible) {
      this.lastCloudRecord = result.record;
      void this.submitRun(result.record);
    }
    // The daily gate burns on a completed run, never on an opened one: quitting a bad start
    // leaves today open for a fresh scored attempt, while a settled day retries as practice.
    if (this.dailyRun) {
      const challenge = this.save.economy.challenge;
      const today = dayKey();
      if (challenge.date !== today) {
        challenge.date = today;
        challenge.done = false;
        challenge.best = 0;
      }
      if (this.scoring) {
        challenge.done = true;
        challenge.best = Math.max(challenge.best, Math.round(this.session.run.score));
        storeSave(this.save);
      }
    }
  }

  /**
   * Weighs the run's fallen bosses for a first-time card reveal: anything the save has never
   * met joins the queue, anything this run already weighed is skipped. Purely additive — the
   * ceremony itself joins the card to the defeat record when it opens.
   */
  private collectBossReveals(): void {
    for (const id of this.session.world.bossesDowned) {
      if (this.revealedBosses.has(id)) continue;
      this.revealedBosses.add(id);
      if (!this.save.records.bossDefeated.includes(id)) {
        this.revealQueue.push({ kind: 'boss', id });
      }
    }
  }

  /**
   * Shows the next owed reveal, if any, after `delayMs`. Mid-run the world holds its breath
   * under the veil; over the results screen the ceremony just plays above the settled outcome.
   * The card joins the defeat record the moment its ceremony opens — the reveal is the earning,
   * so the gallery can never disagree with what the player just watched (and a quit straight
   * after the veil still keeps the card).
   */
  private presentNextReveal(delayMs = 0): void {
    if (this.revealActive || this.revealQueue.length === 0) return;
    const item = this.revealQueue[0]!;
    this.revealTimer = setTimeout(
      () => {
        this.revealTimer = null;
        if (this.revealActive || this.revealQueue[0] !== item) return;
        const shown = this.revealQueue.shift()!;
        this.revealActive = true;
        let dirty = false;
        if (shown.kind === 'boss' && !this.save.records.bossDefeated.includes(shown.id)) {
          this.save.records.bossDefeated.push(shown.id);
          dirty = true;
        }
        // The first ceremony this save ever watches is the milestone the marker records — live
        // earn or menu catch-up alike — so neither flow ever plays twice.
        if (!this.save.records.revealIntroduced) {
          this.save.records.revealIntroduced = true;
          dirty = true;
        }
        if (dirty) storeSave(this.save);
        const live = this.inRun && (this.session.phase === 'playing' || this.session.phase === 'draft');
        if (live) {
          this.revealHold = true;
          this.session.world.input.x = null;
          this.audio.setMusicDuck(0.4, 0.35);
        }
        this.revealCloser = this.ui.showCardReveal(shown, () => this.afterReveal());
      },
      Math.max(0, delayMs),
    );
  }

  /**
   * The ceremony shipped after loyal players had already earned their collection: a save that
   * predates the marker gets one ceremony back, at the menu, for the most recent thing it
   * holds — the newest boss card, else the newest relic. The same stage, the same copy; nothing
   * new to translate or review. Queued once per menu visit: a player who dives straight into a
   * run finds the ceremony waiting when they come back.
   */
  private considerCatchupReveal(): void {
    if (this.catchupArmed || this.save.records.revealIntroduced) return;
    const item = catchupRevealItem(this.save);
    if (!item) {
      // Nothing to celebrate yet; the first real earn ceremonies itself from here on.
      this.save.records.revealIntroduced = true;
      storeSave(this.save);
      return;
    }
    this.revealQueue.push(item);
    this.catchupArmed = true;
    this.presentNextReveal(1400);
  }

  /** The veil came down: next card if one is owed, otherwise hand the run back. */
  private afterReveal(): void {
    this.revealCloser = null;
    this.revealActive = false;
    if (this.revealQueue.length > 0) {
      this.presentNextReveal(380);
      return;
    }
    if (this.revealHold) {
      this.revealHold = false;
      this.session.world.input.x = null;
      this.audio.setMusicDuck(1, 0.45);
    }
  }

  /**
   * Mirrors a finished run onto the cloud board. Runs after the results screen is already up and
   * only ever edits one line of it: a slow or failed upload must not delay the player's feedback.
   * The settled outcome belongs to its own run, not to whatever screen is up when it arrives:
   * writing the (hidden) status line of the results screen while the player browses 战绩/榜单 or
   * the menu is harmless and shows when they return, while a different `lastCloudRecord` means a
   * newer run owns the line and the stale answer is dropped instead of landing on its results.
   */
  private async submitRun(record: RunRecord): Promise<void> {
    if (!this.cloud || this.cloud.unavailable) return;
    const outcome = await this.cloud.finishRun(record);
    if (__XHS__) this.ui.refreshCloud();
    else this.cloud.invalidate();
    if (outcome.ok) {
      // Per-board season ranks ride the submit outcome; keep the best snapshot per board for
      // the settlement's tier tables. A channel without season reads never sets them.
      const seasonRanks = outcome.seasonRanks;
      if (seasonRanks && Object.keys(seasonRanks).length > 0) {
        const best = this.save.economy.season.best;
        for (const [tab, rank] of Object.entries(seasonRanks)) {
          if (!Number.isFinite(rank) || rank < 1) continue;
          const placed = Math.floor(rank);
          best[tab] = best[tab] === undefined ? placed : Math.min(best[tab], placed);
        }
        storeSave(this.save);
      }
      if (this.lastCloudRecord === record) this.ui.cloudStatus(outcome.message, 'ok');
      // The network just proved itself: anything queued by earlier failures can go out now too.
      void this.flushPendingSubmits();
      return;
    }
    // MiniTool handles individual slots itself. Never replay the whole run on an unknown write.
    // A final outcome (the channel has no board this run can enter) is not queued either: a
    // retry could only fail the same way, and would hold the head of the queue for good.
    if (!__XHS__ && !outcome.final) this.queuePendingSubmit(record);
    if (this.lastCloudRecord === record) this.ui.cloudStatus(outcome.message, 'warn');
  }

  /** The retry surface the UI uses: opening the leaderboard screen is a good moment to retry. */
  flushCloudSubmits(): void {
    void this.flushPendingSubmits();
  }

  /** Remembers a failed submit for the background retry, newest last and bounded. */
  private queuePendingSubmit(record: RunRecord): void {
    const index = this.pendingSubmits.indexOf(record);
    if (index >= 0) this.pendingSubmits.splice(index, 1);
    this.pendingSubmits.push(record);
    while (this.pendingSubmits.length > SUBMIT_RETRY_QUEUE_MAX) this.pendingSubmits.shift();
    this.scheduleSubmitRetry();
  }

  /** Arms the background retry timer if it is not already armed, at the current backoff delay. */
  private scheduleSubmitRetry(): void {
    if (this.submitRetryTimer !== null) return;
    if (this.submitRetryDelayMs === 0) this.submitRetryDelayMs = SUBMIT_RETRY_FIRST_MS;
    this.submitRetryTimer = setTimeout(() => {
      this.submitRetryTimer = null;
      void this.flushPendingSubmits();
    }, this.submitRetryDelayMs);
    this.submitRetryDelayMs = Math.min(this.submitRetryDelayMs * 2, SUBMIT_RETRY_MAX_MS);
  }

  /**
   * Tries every queued submit once, in order. A round stops at the first failure and re-arms the
   * timer with the grown delay; the record that failed stays in front. Runs from a fresh submit's
   * success, the leaderboard screen opening and the browser's `online` event — a submit retried
   * without a play-session token is still accepted while time validation is off, same as any
   * late submit today. The results line is only written back for the run that owns it.
   */
  private async flushPendingSubmits(): Promise<void> {
    if (!this.cloud || this.flushingSubmits || this.pendingSubmits.length === 0) return;
    if (this.submitRetryTimer !== null) {
      clearTimeout(this.submitRetryTimer);
      this.submitRetryTimer = null;
    }
    this.flushingSubmits = true;
    try {
      while (this.pendingSubmits.length > 0) {
        const record = this.pendingSubmits[0]!;
        const outcome = await this.cloud.finishRun(record);
        this.cloud.invalidate();
        if (!outcome.ok) {
          this.scheduleSubmitRetry();
          return;
        }
        this.pendingSubmits.shift();
        if (this.lastCloudRecord === record) this.ui.cloudStatus(outcome.message, 'ok');
      }
      // The backlog cleared: the next failure starts the backoff over.
      this.submitRetryDelayMs = 0;
    } finally {
      this.flushingSubmits = false;
    }
  }

  // ───────────────────────────── score card ─────────────────────────────

  /** The finished run as the share card wants it. */
  private scorecardData(): ScorecardData {
    const run = this.session.run;
    const world = this.session.world;
    const won = this.session.phase === 'won';
    const chapter = CHAPTERS[world.level.chapter] ?? CHAPTERS[0];
    const history = this.save.records.history.filter((entry) => entry.mode === run.mode);
    const build: BuildIcon[] = Object.entries(run.upgrades)
      .map(([id, level]) => ({ def: UPGRADE_MAP[id], level }))
      .filter(
        (entry): entry is { def: UpgradeDef; level: number } => entry.def !== undefined && entry.level > 0,
      )
      .sort(
        (a, b) =>
          RARITY_INFO[b.def.rarity].rank - RARITY_INFO[a.def.rarity].rank || a.def.id.localeCompare(b.def.id),
      )
      .map(({ def, level }) => ({
        id: def.id,
        level,
        color: upgradeColor(def.tags, def.rarity),
        rarityColor: RARITY_INFO[def.rarity].color,
      }));
    const score = Math.round(run.score);
    return {
      won,
      mode: run.mode,
      code: run.mode === 'campaign' ? world.level.code : String(run.level),
      name: world.character?.def.name ?? world.level.name,
      score,
      newRecord: this.lastFresh.includes('score'),
      rank: runRank(history, score),
      total: history.length,
      level: won ? run.levelsCleared : run.levelsCleared + 1,
      combo: run.maxCombo,
      damage: Math.round(run.totalDamage),
      kills: run.kills,
      time: run.time,
      date: Date.now(),
      seed: run.seed,
      accent: chapter.accent,
      build,
    };
  }

  /**
   * Renders the score card over the last game frame and downloads it as a PNG.
   * The frame has to be captured in the same task that renders it, hence the explicit render first.
   */
  async downloadScorecard(): Promise<boolean> {
    if (__XHS__) return false;
    const phase = this.session.phase;
    if (!this.inRun || (phase !== 'over' && phase !== 'won')) return false;
    this.render(performance.now() / 1000);
    return saveScorecardPng(this.scorecardData(), this.renderer.snapshot());
  }

  // ───────────────────────────── input ─────────────────────────────

  private bindInput(): void {
    // The browser says the network came back: queued score submits go out without waiting for
    // the backoff timer or the next leaderboard open.
    window.addEventListener('online', () => void this.flushPendingSubmits());
    window.addEventListener('pointermove', (event) => {
      if (!this.isPlaying()) return;
      // A finger that taps the overdrive prompt must not teleport the paddle. Touch pointers keep
      // targeting the element they landed on, so this also covers a tap that slides off the pill
      // — or across the stats panel, which on portrait floats over the field when unfolded.
      // The mouse keeps steering everywhere: its cursor is a hair-thin pointer, not a thumb.
      // The dock is a click target on every platform: a pointer over it — mouse included — is
      // reaching for a cast, and must never drag the paddle along the way.
      if (event.target instanceof Element && event.target.closest('#companion-dock')) {
        return;
      }
      if (
        event.pointerType !== 'mouse' &&
        event.target instanceof Element &&
        event.target.closest('#od-hint, #panel-stats')
      ) {
        return;
      }
      // Map the pointer through the settled arena rect, not the shaken view: the paddle must track the hand exactly.
      const left = __XHS__ ? this.canvas.getBoundingClientRect().left : 0;
      const x = (event.clientX - left - this.layout.ax) / (this.layout.aw / ARENA_W);
      this.session.world.input.x = clamp(x, 0, ARENA_W);
    });
    window.addEventListener('pointerdown', (event) => {
      this.audio.unlock();
      // A press on a companion's badge is her cast and nothing else: not a click for overdrive,
      // and not a place to steer the paddle to.
      if (this.isPlaying() && event.target instanceof Element && event.target.closest('#companion-dock')) {
        return;
      }
      // A click fires overdrive: there is nothing else a click could mean mid-game. Touch is excluded,
      // because on a touch screen a tap is how the paddle is positioned; the prompt button covers that case.
      if (this.isPlaying() && event.pointerType === 'mouse' && (event.button === 0 || event.button === 2)) {
        this.session.world.tryOverdrive();
      }
    });
    window.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.onKeyUp(event));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      if (__XHS__) {
        if (document.hidden) this.stopFrame();
        else this.scheduleFrame(true);
      }
    });
    window.addEventListener('blur', () => {
      // The mouse is the controller: the instant the window loses focus the paddle would stop
      // responding, so the game stops too rather than letting bricks sink unattended.
      if (this.autoPauseOnBlur) this.pause();
    });
    // A lost WebGL context blanks the canvas while the simulation keeps running unseen. Stop the
    // run and say so; `preventDefault` declines the context's own fast-restore path. Rebuilding
    // every GL resource on `webglcontextrestored` is out of scope, so restore only clears the
    // flag — play stays paused and the toast's advice (reload the page) is the way back.
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.renderer.lost = true;
      if (this.canPause()) this.pause();
      if (__XHS__) {
        this.stopFrame();
        return;
      }
      this.ui.toast(t('callouts.contextLostTitle'), t('callouts.contextLostBody'), 0xffd24a, 'gfx');
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      if (!__XHS__) this.renderer.lost = false;
    });
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (document.getElementById('supply-dialog')?.hasAttribute('open')) return;
    this.audio.unlock();
    const world = this.session.world;
    const key = event.code;
    const draft = this.inRun && this.session.phase === 'draft' && this.ui.screen === 'draft';
    if (key === 'Escape' && (this.ui.screen === 'research' || this.ui.screen === 'arcade')) {
      document
        .querySelector<HTMLButtonElement>('#screen-' + this.ui.screen + ' [data-action="back"]')
        ?.click();
      return;
    }

    if (key === 'Space') {
      // Typing in a text field (the 固定种子 box) must keep its spaces: ignore the global
      // hotkeys while the event targets a text-entry element.
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      if (this.isPlaying()) world.tryOverdrive();
      else if (this.paused && this.ui.screen === 'pause') this.resume();
      return;
    }
    if (key === 'Escape' || key === 'KeyP') {
      if (this.canPause()) {
        event.preventDefault();
        this.pause();
      } else if (this.paused && this.ui.screen === 'pause') {
        event.preventDefault();
        this.resume();
      } else if (this.ui.screen === 'draft') {
        // A ban or a discard waiting on its confirm backs out; with nothing open this is a no-op.
        if (!this.ui.cancelBan()) this.ui.cancelDiscard();
      }
      return;
    }
    if (draft) {
      // Number keys pick, R rerolls, S skips: the draft is fully playable from the keyboard.
      // Digit4 covers the four-card opening drafts (wildcard's banded hand).
      if (key === 'Digit1' || key === 'Digit2' || key === 'Digit3' || key === 'Digit4') {
        const option = this.session.draft[Number(key.slice(-1)) - 1];
        if (option) this.choose(option.id);
      } else if (key === 'KeyR') this.reroll();
      else if (key === 'KeyS') this.skip();
      return;
    }
    if (!this.isPlaying()) return;
    // A companion's cast: E (or Q) throws whoever's turn it is; 1, 2 and 3 throw her by number.
    if (key === 'KeyE' || key === 'KeyQ') {
      event.preventDefault();
      this.castCompanion();
      return;
    }
    if (key === 'Digit1' || key === 'Digit2' || key === 'Digit3') {
      event.preventDefault();
      this.castCompanion(Number(key.slice(-1)) - 1);
      return;
    }
    if (key === 'ArrowLeft' || key === 'KeyA') {
      event.preventDefault();
      world.input.left = true;
      world.input.x = null;
    } else if (key === 'ArrowRight' || key === 'KeyD') {
      event.preventDefault();
      world.input.right = true;
      world.input.x = null;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    const input = this.session.world.input;
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') input.left = false;
    if (event.code === 'ArrowRight' || event.code === 'KeyD') input.right = false;
  }

  // ───────────────────────────── main loop ─────────────────────────────

  private stopFrame(): void {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.frameId = null;
  }

  private scheduleFrame(reset = false): void {
    if (__XHS__ && (this.paused || this.renderer.lost || document.hidden)) return;
    if (reset) this.lastTime = performance.now();
    if (this.frameId === null) this.frameId = requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    this.frameId = null;
    const rawMs = now - this.lastTime;
    const dt = Math.min(0.05, Math.max(0, rawMs / 1000));
    this.lastTime = now;
    try {
      this.refreshLayout();

      // Nothing moves while a run is paused, drafting or over (the title-screen demo keeps playing):
      // those screens are redrawn at a low rate, so a phone is not heating up behind a dialog and
      // has thermal headroom left for the play that follows. A card reveal holds the same seat:
      // the stage is mostly still, and the run resumes the moment the veil comes down.
      const idle =
        this.inRun &&
        (this.paused || this.session.phase === 'draft' || this.ui.screen === 'over' || this.revealHold);
      if (!idle && dt > 0) this.fps += (1 / dt - this.fps) * 0.05;

      const resting =
        !this.inRun ||
        this.paused ||
        this.session.phase === 'draft' ||
        this.resultsTimer >= 0 ||
        this.revealHold ||
        this.ui.screen === 'over';
      // Every frame, including skipped ones: this keeps the score in step and the sequencer fed.
      this.audio.update(resting ? (this.inRun ? 'quiet' : 'menu') : 'play', this.session.world, !this.inRun);

      if (idle && now - this.lastRender < IDLE_FRAME_MS) return;
      this.lastRender = now;
      // Only frames that did the full work say anything about what this device can sustain.
      if (!idle) this.tickQuality(rawMs);

      if (!this.paused && !this.frozen) {
        if (!this.revealHold) {
          const world = this.session.world;
          // A doubled run fast-forwards the picture with the play: FX particles and theme
          // backgrounds ride the same scaled clock, so the whole frame reads as one pace. The
          // session multiplies its own dt in (`Session.update`), so the two compose here.
          const speed = this.session.speedScale;
          const timeScale = this.fx.update(dt * speed, world);
          this.session.update(dt * timeScale);
          this.trial?.sample(this.session);
          // The theme follows the same slowed clock as the gameplay FX, after the world has moved.
          this.theme.update(themeDt(dt * speed, timeScale), world);
          // Damage per second as a short exponential average: it should jump on a burst and settle quickly.
          const dealt = Math.max(0, world.totalDamage - this.lastDamage);
          this.lastDamage = world.totalDamage;
          this.dps += (dealt / Math.max(dt, 1e-4) - this.dps) * (1 - Math.exp(-dt / 0.5));
        }
        // Flow timers keep breathing under a reveal hold: the world stands still, the run does not.
        this.tick(dt);
      }

      if (this.inRun && (this.ui.inPlay || this.paused))
        this.ui.frame(this.session, this.dps, now, this.trial, this.arcade);

      this.render(now / 1000);
    } catch (error) {
      // One throwing frame must never kill the loop (a resize during a lost context used to do
      // exactly that): record the error and stop a live run, like a context loss does, and let
      // the `finally` below keep the frames coming.
      this.debug.errors.push(error);
      if (this.canPause()) this.pause();
    } finally {
      this.scheduleFrame();
    }
  };

  /** Works out where the arena sits at the current window size and render step, and tells CSS. */
  private refreshLayout(): void {
    const tier = this.governor.current;
    this.layout = computeLayout(
      __XHS__ ? this.canvas.clientWidth : window.innerWidth,
      __XHS__ ? this.canvas.clientHeight : window.innerHeight,
      tier.quality,
      window.devicePixelRatio || 1,
      tier.scale,
    );
    this.ui.applyLayout(this.layout);
  }

  /** Feeds one fully worked frame to the statistics and the governor, and applies a step if due. */
  private tickQuality(rawMs: number): void {
    this.frameTimes.push(rawMs);
    const event = this.governor.frame(rawMs);
    if (!event) return;
    if (event.stepped || event.gaveUp) {
      this.fx.applySettings(this.fxSettings());
      this.theme.setQuality(this.governor.current.quality);
    }
    if (event.relieved) {
      // The step measurably helped, so it is what this device can sustain: start here next time
      // instead of stumbling through the same seconds of stutter again.
      this.rememberStep(event.tier);
      this.ui.toast(
        t('callouts.qualityAdjustedTitle'),
        t('callouts.qualityAdjustedBody', { tier: tierLabel(event.tier) }),
        0xffd24a,
        'quality',
      );
    }
    if (event.gaveUp) {
      this.rememberStep(event.tier);
      this.ui.toast(t('callouts.qualityGaveUpTitle'), t('callouts.qualityGaveUpBody'), 0x9ff3ff, 'quality');
    }
  }

  /** Remembers a step for this device while it is below the player's choice; forgets it otherwise. */
  private rememberStep(tier: Tier): void {
    this.save.device = isLighter(tier, tierOf(this.save.settings.quality)) ? { ...tier } : null;
    storeSave(this.save);
  }

  /** Timers that are about flow rather than simulation. */
  private tick(dt: number): void {
    if (!this.inRun) {
      if (this.session.phase !== 'playing') {
        if (this.demoTimer < 0) this.demoTimer = 2.2;
        // A menu ceremony on stage holds the attract loop's hand: adopting a fresh demo would
        // fold the reveal flow and pull the veil off mid-ceremony.
        else if ((this.demoTimer -= dt) <= 0 && !this.revealActive) this.adopt(this.createDemo(), true);
      } else if (this.demoTimer >= 0 && (this.demoTimer -= dt) <= 0) {
        this.demoTimer = -1;
        this.session.autoPick();
      }
      if (this.ui.screen === 'menu') this.considerCatchupReveal();
      return;
    }
    // Every played frame weighs the run's fallen bosses for a first-time card reveal: the
    // ceremony opens the moment she falls, before settlement absorbs her into the record.
    // Training and debug runs (scoring off) earn nothing and reveal nothing.
    if (this.scoring && this.trainingConfig === null) {
      this.collectBossReveals();
      // A card owed while the run is still live goes on stage right here — mid-run is the whole
      // point of the ceremony. A run that is already settling keeps its reveal for the results
      // screen, where `finishRun` lines it up behind the payout.
      if (this.revealQueue.length > 0 && !this.revealActive) {
        const phase = this.session.phase;
        if (phase === 'playing' || phase === 'draft') this.presentNextReveal(0);
      }
    }
    if (this.resultsTimer > 0 && (this.resultsTimer -= dt) <= 0) {
      this.resultsTimer = -1;
      this.finishRun(this.session.phase === 'won');
    }
    if (this.trainingTimer > 0 && (this.trainingTimer -= dt) <= 0) {
      this.trainingTimer = -1;
      this.finishTraining();
    }
  }

  /**
   * The shop's try-on outfit, worn by the live scene on top of the save's equips. Null when no
   * preview is up, which is every frame the try-on overlay is not open.
   */
  private outfit: SkinOutfit | null = null;

  /** The id a kind's slot wears right now: the try-on says, else the save's equip. */
  private wornId(kind: SkinKind): string | null {
    if (this.outfit) return this.outfit[kind];
    const econ = this.save.economy;
    return kind === 'ball' ? econ.skinBall : kind === 'paddle' ? econ.skinPaddle : econ.skinBg;
  }

  /** True when the id may dress its slot: the save bought it, or the shop's try-on put it on. */
  private mayWear(id: string): boolean {
    return this.outfit !== null || this.save.economy.skins.includes(id);
  }

  /** The equipped ball skin as a draw-time override, or null for the free stock look 「原色」. */
  private ballSkin(): BallSkinOverride | null {
    // A theme's ball wears the theme's glow colours, and says how much of the stock glow it wants.
    const theme = this.theme.slots().ball;
    if (theme) {
      return {
        glow: theme.ball.glow.glow,
        trail: theme.ball.glow.trail,
        core: theme.ball.glow.core,
        halo: theme.ball.halo,
        coreLight: theme.ball.coreLight,
      };
    }
    const id = this.wornId('ball');
    const def = isBallSkinId(id) && this.mayWear(id) ? SKIN_MAP[id] : null;
    return def && def.kind === 'ball' && 'colors' in def
      ? { glow: def.colors.glow, trail: def.colors.trail, core: def.colors.core }
      : null;
  }

  /** The equipped paddle skin as a draw-time override, or null for the stock paddle. A theme's paddle draws itself. */
  private paddleSkin(): PaddleSkinOverride | null {
    const id = this.wornId('paddle');
    const def = isPaddleSkinId(id) && this.mayWear(id) ? SKIN_MAP[id] : null;
    return def && def.kind === 'paddle' && 'colors' in def
      ? { body: def.colors.body, glow: def.colors.glow }
      : null;
  }

  /** The equipped backdrop recolouring, or null for the chapters' own palettes (and for a theme's scene). */
  private bgSkin(): BgSkinDef | null {
    const id = this.wornId('bg');
    const def = isBgSkinId(id) && this.mayWear(id) ? SKIN_MAP[id] : null;
    return def && def.kind === 'bg' && 'transform' in def ? def : null;
  }

  /**
   * The themes the save's equips add up to, slot by slot. Each slot is read on its own, so the
   * paddle, the ball and the background may come from three different themes — or from none. An
   * equipped id that was never bought reads as nothing worn, the same as for a plain skin — the
   * shop's try-on excepted, which dresses looks the wallet does not hold yet.
   */
  private wornThemes(): ThemeSlots {
    const worn = (id: string | null, kind: 'paddle' | 'ball' | 'bg'): ThemeConfig | null => {
      if (!id || !this.mayWear(id)) return null;
      const part = themePart(id);
      return part && part.kind === kind ? THEMES.get(part.theme) : null;
    };
    // A themed paddle and ball are made of sprites. If their program would not compile on this
    // device, those two slots read as the stock look — the ball then falls back to a recolouring
    // or to plain — while the background's scene, which is another program, keeps drawing. A
    // paddle missing its body would be worse than a plain one.
    const bare = this.renderer.spritesBroken;
    return {
      paddle: bare ? null : worn(this.wornId('paddle'), 'paddle'),
      ball: bare ? null : worn(this.wornId('ball'), 'ball'),
      bg: worn(this.wornId('bg'), 'bg'),
    };
  }

  private render(time: number): void {
    const world = this.session.world;
    const chapter = CHAPTERS[world.level.chapter] ?? CHAPTERS[0];
    const view = this.fx.camera.view(this.layout);
    this.fx.resolveView(view);
    const layout = this.layout;
    // Dress the theme layer first: everything below asks it what is worn.
    this.theme.wear(this.wornThemes());
    this.theme.begin({
      width: layout.cssW,
      height: layout.cssH,
      scale: view.scale,
      ox: view.tx,
      oy: view.ty,
      ax: layout.ax,
      ay: layout.ay,
      aw: layout.aw,
      ah: layout.ah,
    });
    // A backdrop theme owns the frame's accent, and its scene takes the nebula's place. Its deep
    // colours fill the palette anyway: should the scene ever fail to draw, the stock sky that
    // stands in is at least the theme's own.
    const scene = this.theme.slots().bg;
    const theme = scene ? null : this.bgSkin();
    const skinned = theme ? applyBgSkin(chapter.bg, chapter.accent, theme) : null;
    const palette: Palette = scene
      ? {
          a: scene.colors.depths[0],
          b: scene.colors.depths[1],
          c: scene.colors.depths[2],
          accent: scene.colors.accent,
        }
      : skinned
        ? { a: skinned.bg[0], b: skinned.bg[1], c: skinned.bg[2], accent: skinned.accent }
        : { a: chapter.bg[0], b: chapter.bg[1], c: chapter.bg[2], accent: chapter.accent };
    // The scene is the one full-screen pass a theme adds, so it is where the quality steps bite:
    // the low step draws it at a third of the resolution, with less detail, every other frame.
    const low = this.governor.current.quality === 'low';
    const background: ThemeFrame | null =
      scene === null
        ? null
        : {
            id: scene.id,
            frag: scene.bg.frag,
            parallax: this.theme.drift,
            detail: low ? 0 : 1,
            scale: low ? 3 : 2,
            refresh: low ? 2 : 1,
          };
    this.renderer.pen.reset();
    // A character boss stands behind the field: her layer draws her from her atlas, then the
    // scene lays the bricks over her.
    if (world.character) this.boss.draw(this.renderer, world, frameOf(world));
    drawScene(
      this.renderer.pen,
      world,
      this.fx,
      chapter,
      time,
      this.info,
      this.ballSkin(),
      this.paddleSkin(),
      this.theme.active ? this.theme : null,
      // A theme's background owns the frame around it and the colour of a plain bounce.
      scene?.colors.accent ?? null,
    );
    this.renderer.render({
      layout,
      time,
      palette,
      view,
      post: this.fx.post,
      info: this.info,
      theme: background,
    });
    // A theme scene that would not compile is swallowed by the renderer, for the player's sake;
    // an automated run still has to see it. The boss layer's failed picture bakes fold in the
    // same way — a cast standing invisible is exactly what an automated run has to catch.
    for (const fault of this.renderer.faults.slice(this.faultsSeen))
      this.debug.errors.push(fault instanceof Error ? fault.message : fault);
    this.faultsSeen = this.renderer.faults.length;
    for (const fault of this.boss.faults.slice(this.bossFaultsSeen))
      this.debug.errors.push(fault instanceof Error ? fault.message : fault);
    this.bossFaultsSeen = this.boss.faults.length;
    for (const fault of loadFaults.slice(this.loadFaultsSeen))
      this.debug.errors.push(typeof fault === 'object' && fault && 'error' in fault ? fault.error : fault);
    this.loadFaultsSeen = loadFaults.length;
  }

  // ───────────────────────────── debug hooks ─────────────────────────────

  /**
   * Steps the simulation without waiting for real time, then draws one frame.
   *
   * For automated checks and for jumping to an interesting state while tuning: requestAnimationFrame
   * is throttled in background tabs, so tests drive the game through here instead.
   */
  private advance(seconds: number): void {
    // The frame loop normally refreshes the layout; do it here too, so stepping works — and
    // frames come out framed correctly — in a tab whose animation frames are throttled or paused.
    this.refreshLayout();
    const step = 1 / 60;
    for (let left = Math.min(seconds, 120); left > 1e-6; left -= step) {
      if (this.paused || this.frozen || this.revealHold) break;
      const world = this.session.world;
      const speed = this.session.speedScale;
      const timeScale = this.fx.update(step * speed, world);
      this.session.update(step * timeScale);
      this.theme.update(themeDt(step * speed, timeScale), world);
      this.tick(step);
    }
    this.render(performance.now() / 1000);
  }

  private snapshot(): Record<string, unknown> {
    const world = this.session.world;
    return {
      mode: this.inRun ? 'run' : 'demo',
      paused: this.paused,
      screen: this.ui.screen,
      difficulty: this.session.run.difficulty,
      fps: Math.round(this.frameTimes.count >= 30 ? this.frameTimes.fps : this.fps),
      quality: this.governor.current.quality,
      renderScale: this.governor.current.scale,
      qualityAdjusted: this.governor.adjusted,
      level: world.level.code,
      levelIndex: this.session.run.level,
      wave: world.level.wave,
      waves: world.level.waves,
      levelsCleared: this.session.run.levelsCleared,
      state: world.state,
      sessionPhase: this.session.phase,
      time: +world.time.toFixed(2),
      hp: world.hp,
      bricks: world.bricks.length,
      brickTotal: world.brickTotal,
      killed: world.killed,
      balls: world.balls.length,
      combo: world.combo,
      paddleX: Math.round(world.paddle.x),
      /** Each companion's own clock, what a cast left in the air, and how much has landed. */
      companion: {
        party: world.party.map((pick) => pick.id),
        /** Which of her skills each is carried with, by kind. */
        skills: world.party.map((_, at) => world.companionSkillAt(at)?.kind ?? null),
        charges: world.party.map((_, at) => +world.companionChargeAt(at).toFixed(3)),
        ready: world.party.map((_, at) => world.companionReadyAt(at)),
        momentum: +world.companionMomentum.toFixed(2),
        casts: world.companionCasts,
        hits: world.companionHits,
        lights: world.companionShots.length,
        beam: world.companionBeam ? +world.companionBeam.left.toFixed(2) : null,
        /**
         * Lanes of lightning still to strike, the faces left on the wall about the paddle's
         * line, the hacking domain: seconds left and shots taken, of the most it may take, and
         * the chimera's embers: patches burning and strikes spent — null where none stands.
         */
        bolts: world.companionBolts.reduce((sum, bolt) => sum + bolt.count, 0),
        ward: world.playerWard?.faces ?? 0,
        hack: world.companionHack
          ? {
              left: +world.companionHack.t.toFixed(2),
              taken: world.companionHack.taken,
              max: world.companionHack.max,
            }
          : null,
        chimera: world.companionChimeras.length
          ? world.companionChimeras.map((patch) => ({
              left: +patch.t.toFixed(2),
              struck: patch.struck,
              max: patch.cast.cap,
            }))
          : null,
      },
      /** Every ball in flight, as [x, y, ordinary] in world units, for pointing a camera at one. */
      ballList: world.balls
        .filter((ball) => ball.alive && !ball.docked)
        .map((ball) => [
          Math.round(ball.x),
          Math.round(ball.y),
          Number(!(ball.clone || ball.child || ball.ghost || ball.emp > 0)),
        ]),
      /**
       * Every shot on the field, as [x, y, how it is drawn] in world units — `orb` for a heavy
       * one, `inferno` for the great fireball, `standard` for the plain diamond — and the attacks
       * gathering to be thrown, as [x, y, seconds left]: for watching a boss's barrage without
       * playing it.
       */
      shots: world.bullets
        .filter((bullet) => !bullet.dead)
        .map((bullet) => [
          Math.round(bullet.x),
          Math.round(bullet.y),
          bullet.burst !== undefined ? 'inferno' : bullet.big ? 'orb' : (bullet.visual ?? 'standard'),
        ]),
      charges: world
        .charges()
        .map((charge) => [Math.round(charge.x), Math.round(charge.y), +charge.left.toFixed(2)]),
      /** The patches standing and striking — a song's, or her great sword's — as [which, x, seconds in, landed]. */
      strikes: world
        .strikes()
        .map((strike) => [
          strike.form,
          Math.round(strike.x),
          +strike.age.toFixed(2),
          strike.form !== 'plunge' || strike.landed,
        ]),
      /** The lanes told of and not yet struck, as [x, seconds left]: the beams' place in the barrage readout. */
      beams: world.beams().map((beam) => [Math.round(beam.x), +beam.left.toFixed(2)]),
      /** The line she is saying this step, if any: a phase's words, or a skill's cry. */
      line: world.character?.state.line ?? null,
      energy: +world.energy.toFixed(1),
      overdrive: world.odActive,
      timeStop: +world.timeStop.toFixed(2),
      /** Temporary buffs in force, as `[id, seconds left]`. */
      buffs: world.buffs.map((buff) => [buff.id, +buff.t.toFixed(1)]),
      /** Capsules on their way to the paddle. */
      capsules: world.pickups.filter((pickup) => pickup.kind === 'buff').map((pickup) => pickup.buff),
      boss: world.boss
        ? {
            name: world.boss.def.name,
            hp: Math.round(world.boss.hp),
            max: Math.round(world.boss.maxHp),
            phase: world.boss.phase,
          }
        : null,
      crystals: this.session.run.crystals,
      score: Math.round(this.session.run.score),
      dps: Math.round(this.dps),
      build: this.session.run.upgrades,
      draft: this.session.draft.map((def) => def.id),
      particles: this.fx.particles.alive,
      /** Where the arena sits in the window (CSS px), the window itself, and the pixel ratio in use. */
      arena: {
        ax: Math.round(this.layout.ax),
        ay: Math.round(this.layout.ay),
        aw: Math.round(this.layout.aw),
        ah: Math.round(this.layout.ah),
        w: this.layout.cssW,
        h: this.layout.cssH,
        dpr: +this.layout.dpr.toFixed(3),
        portrait: this.layout.portrait,
      },
      /** The themes drawn this frame, by slot: null is the stock look. */
      skins: {
        paddle: this.theme.slots().paddle?.id ?? null,
        ball: this.theme.slots().ball?.id ?? null,
        bg: this.theme.slots().bg?.id ?? null,
      },
      /** Theme particles in flight, and how many drift in the background layer. */
      themeParticles: this.theme.particles,
      ambient: this.theme.ambientCount,
      draw: { ...this.renderer.stats },
      hdr: this.renderer.gl.hdr,
      audio: this.audio.status,
    };
  }
}
