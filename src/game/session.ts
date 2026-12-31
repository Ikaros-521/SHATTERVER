import { Emitter } from '../core/emitter';
import { hashCombine, RNG } from '../core/rng';
import {
  BAN_COST_BASE,
  BAN_COST_ESCALATION,
  MAX_HP_BASE,
  PIN_COST,
  PIN_MAX,
  SECTOR_CLEAR_CRYSTALS_BASE,
  SECTOR_CLEAR_CRYSTALS_PER_LEVEL,
  SECTOR_CLEAR_SHIELD,
  swarmFeed,
  type SwarmFeed,
} from './config';
import { isSupplyId, PRECHARGE_ENERGY, SUPPLY_CRYSTALS, type ShopProtocol } from './economy/catalog';
import { difficultyOf, type Difficulty } from './difficulty';
import { isCompanionId, type CompanionPick } from './companions';
import type { CheckpointData } from './checkpoint';
import type { CharacterDef } from './character';
import { BOSS_EVERY, buildLevel, CAMPAIGN_LENGTH, isBossLevel, sectorStart, type LevelPlan } from './levels/generator';
import {
  clampSpeedScale,
  clampSwarmVariant,
  createRun,
  type Run,
  type RunMode,
  type SwarmVariant,
} from './run';
import type { Starter } from './starters';
import { dependentsBrokenBy, meetsRequires, rollDraft } from './upgrades/draft';
import { AMPLIFIERS, UPGRADE_MAP } from './upgrades/defs';
import { computeStats } from './upgrades/stats';
import type { UpgradeDef } from './upgrades/types';
import { World } from './world';
import { TrickPlay } from './tricks';
import { driveById } from './drives';
import { DrivePlay } from './drivePlay';

export type SessionPhase = 'playing' | 'draft' | 'over' | 'won';

/**
 * What clearing a wave sector paid, and how far into spending it the player is. Rides along on
 * every draft the sector's clear granted.
 */
export interface SectorReward {
  crystals: number;
  /** Shield actually restored; 0 when the shield was already full. */
  shield: number;
  /** Drafts the clear granted: one per wave. */
  picks: number;
  /** 1-based index of the draft it was handed out with, among those picks. */
  pick: number;
}

export interface SessionEvents {
  phase: { phase: SessionPhase; previous: SessionPhase };
  /** A wave opened: the run's first, or the next wave of a sector — with no draft in between. */
  level: { plan: LevelPlan; first: boolean };
  /** The last wave of a wave sector fell. Its drafts follow, one per wave, through `draft`. */
  sectorClear: { plan: LevelPlan; crystals: number; shield: number; picks: number };
  /**
   * `intro` marks the opening draft (head start or a protocol's self-picks) before sector one;
   * `reward` marks the drafts a wave sector's clear granted.
   */
  draft: {
    options: UpgradeDef[];
    rerollCost: number;
    skipReward: number;
    intro: boolean;
    reward: SectorReward | null;
  };
  draftSupply: { level: number };
  pick: { def: UpgradeDef; level: number };
  /** A level was discarded off an owned upgrade; `level` is what it was before the drop. */
  discard: { def: UpgradeDef; level: number };
  /** An offered card was banned off this run's draft pool; `cost` is the crystals it took. */
  ban: { def: UpgradeDef; cost: number };
  /**
   * A pin toggled on or off a run's draft pool. Carries the id rather than the def: an unpin may
   * name a card no longer on the table (a pin outlives the table it was asked on), and the app
   * only needs the fact that persisted state moved.
   */
  pin: { id: string; pinned: boolean };
  skip: Record<string, never>;
}

export interface SessionOptions {
  /** Enable shared player moves and card combinations in this ruleset. */
  tricks?: boolean;
  /** The paddle plays itself. Used by the title-screen demo and the headless balance tests. */
  bot?: boolean;
  /**
   * The bot plays badly on purpose: it thinks in slow slices and sometimes stops watching the
   * bullets, so its shield actually drops — the lens the risk-school upgrades are balanced
   * through, since a perfect player never pays their price and never collects their pay.
   */
  botSloppy?: boolean;
  starter?: Starter;
  /** First level to open. Defaults to 1; the attract-mode demo starts deeper in. */
  level?: number;
  /** Difficulty tier for the whole run. Defaults to standard. */
  difficulty?: Difficulty;
  /** Owned supplies carried into this run (ids from `economy/catalog`). Unknown ids are dropped. */
  supplies?: readonly string[];
  /**
   * A character boss stands on this run's boss levels. The level plan will name her in time; the
   * app turns it on for the levels it can show her on.
   */
  characterBoss?: boolean;
  /**
   * Forces *this* character onto the run's boss levels, in place of whoever the loop would cast
   * there. Training-ground only: normal play always casts from `BOSS_LOOP`.
   */
  bossDef?: CharacterDef;
  /**
   * The companions carried into the run (`companions.ts`), in the order they take their turns.
   * Unknown ids are dropped, and a companion named twice is carried once, where she was first.
   */
  companions?: readonly CompanionPick[];
  /**
   * Puts a checkpointed run back (`checkpoint.ts`): the run rides in whole, the cards on the
   * table come back as they stood, and `start()` re-announces the snapshot's phase. The level
   * restarts — its walls are rebuilt exactly from the seed — so a resumed run resumes at the
   * last boundary the snapshot covered, never mid-wall.
   */
  restore?: CheckpointData;
  /** The swarm feed: bricks keep pouring in, bosses stand on every Nth wave, drafts ride damage. */
  swarm?: boolean;
  /**
   * Which swarm feed the run pours (`config.ts`, `swarmFeed`): the standard ladder or the
   * frenzy variant. Read once, as the run opens; a restored run keeps the feed it began with.
   * Every other mode ignores it.
   */
  swarmVariant?: SwarmVariant;
  /**
   * The run's clock rate, fixed here for the whole run: 2 or 3 multiplies every simulated
   * speed. Only the endless and swarm starters pass it; the campaign, the daily challenge
   * and every test and bot run keep the default 1, so no balance gate ever sees a scaled
   * clock.
   */
  speedScale?: number;
  /**
   * A full overdrive meter fires itself, the frame it fills — the starter screen's switch. The
   * bot never needed it (it always presses the button), and the default keeps the burst the
   * player's own call. Every level of the run carries it.
   */
  autoOverdrive?: boolean;
}

/**
 * One run: the loop of level → draft → level … that sits between the worlds and the UI.
 *
 * Like the world, a session touches no DOM. `update` drives the current level and reports
 * transitions through events; the UI reacts by showing the draft, the game-over screen, and so on.
 *
 * Carried supplies (see `economy/catalog`) apply here: crystal cache and spare shield touch the
 * run at construction, free reroll and pre-charge and second wind ride along into each level,
 * and the head start (or a protocol's own self-picks, see `ShopProtocol.introPicks`) holds the
 * run in an opening draft until every pick is spent.
 *
 * Past the campaign the endless mode's ordinary levels come two to a sector (`wavesInLevel`):
 * the next wave opens as soon as one falls, with nothing in between, and the sector settles once,
 * at its end. Each wave is still the level it always was — same toughness, same place on the
 * boss roster — and still earns the draft it always did; it is just dealt at the sector's end,
 * both waves' drafts back to back, behind a sector-clear bonus.
 */
export class Session {
  // A cleared sector can offer several picks. All of them target the same upcoming level.
  get supplyLevel(): number {
    if (this.swarm) return this.world.streamWave;
    return this.run.level + (this.phase === 'draft' && !this.introPicks ? 1 : 0);
  }

  get supplyWait(): number {
    return Math.max(0, this.run.nextSupply - this.supplyLevel);
  }

  get supplyBoss(): boolean {
    if (this.phase === 'draft' && !this.swarm) return isBossLevel(this.supplyLevel);
    const w = this.world;
    return !!((w.character && !w.character.state.defeated) || (w.boss && !w.boss.dead));
  }

  get supplyFull(): boolean {
    const target = this.phase === 'draft' && !this.swarm ? this.run : this.world;
    return target.hp >= target.maxHp;
  }

  get supplyPrices() {
    const depth = this.swarm ? this.draftLevel() : this.supplyLevel;
    // Ease in to 40 by the first boss, then follow level growth. Past the
    // campaign, two-wave sector rewards add a second source of income.
    // Swarm earns across five waves per use and scales by drafts, not waves.
    const unit = this.swarm
      ? 20 + 12 * depth
      : 4 * Math.max(BOSS_EVERY, depth) + 4 * depth + 8 * Math.max(0, depth - CAMPAIGN_LENGTH);
    const price = (factor: number) => Math.ceil(unit * factor);
    return { repair: price(1.25), boost: price(1), stop: price(1.5), pulse: price(2) };
  }

  canExchange(item: keyof Session['supplyPrices']): boolean {
    const w = this.world;
    const draft = this.phase === 'draft';
    if ((!draft && (this.phase !== 'playing' || w.state !== 'playing')) ||
        this.supplyWait || this.run.queuedSupply || !(this.run.crystals >= this.supplyPrices[item])) return false;
    if (item === 'repair') return !this.supplyFull;
    if (draft && !this.swarm) return true;
    if (w.supplyBoost > 0 || w.supplyStop > 0) return false;
    if (item === 'stop') return !w.timeStop && !w.hasBuff('timestop');
    if (item === 'pulse') return this.supplyBoss || w.brickCount() > 0;
    return item === 'boost';
  }

  exchangeSupply(item: keyof Session['supplyPrices']): boolean {
    if (!this.canExchange(item)) return false;
    const draft = this.phase === 'draft';
    if (item === 'repair') {
      if (draft && !this.swarm) this.run.hp++;
      else this.world.restoreShield(1);
    } else if (draft) {
      this.run.queuedSupply = item;
    } else if (!this.world.activateSupply(item)) return false;
    this.run.crystals -= this.supplyPrices[item];
    this.run.nextSupply = this.supplyLevel + (this.swarm ? 5 : 2);
    if (draft) this.events.emit('draftSupply', { level: this.supplyLevel });
    return true;
  }

  readonly events = new Emitter<SessionEvents>();
  readonly run: Run;
  readonly bot: boolean;
  readonly botSloppy: boolean;
  /** A full overdrive meter fires itself while this is on (`SessionOptions.autoOverdrive`). */
  readonly autoOverdrive: boolean;
  /** Whether a character boss stands on this run's boss levels. */
  readonly characterBoss: boolean;
  private readonly tricks: boolean;
  /** The run's opening protocol, by id, for the checkpoint; grants already live in the build. */
  starterId: string | null;
  /** Who stands there when the training ground forces a cast; null in normal play. */
  private readonly bossDef?: CharacterDef;
  readonly difficulty: Difficulty;
  world: World;
  phase: SessionPhase = 'playing';
  draft: UpgradeDef[] = [];
  rerolls = 0;
  /** Cards banned off this run's pool, never to be offered again; lives and dies with the run. */
  readonly bans: string[] = [];
  /**
   * Cards pinned on the table in front of the player: each stays where it is through the
   * table's rerolls (`reroll`), for `PIN_COST` crystals a pin. A pin lives and dies with its
   * table — the pick spent, every pin is released — so a pin is never held by a card the player
   * cannot see, and the next table starts clean. At most `PIN_MAX` stand at once.
   */
  readonly pins: string[] = [];
  /**
   * The pinned cards that a reroll has already kept. A pin is paid for when it is asked for and
   * refunded when it is dropped without having kept anything, so it is only ever paid for once
   * it has done its work.
   */
  readonly pinKept: string[] = [];
  private readonly rng: RNG;
  private readonly supplies: ReadonlySet<string>;
  /** The party, as carried: valid ids once each, in the order they were named. */
  private readonly party: readonly CompanionPick[];
  /** Opening picks left before sector one opens; the head-start supply and protocols add to it. */
  introPicks = 0;
  /** Rarity band of the opening picks, when the protocol that granted them narrows the pool. */
  introRarities?: UpgradeDef['rarity'][];
  /** Opening picks already spent; past the first one, follow-up drafts skip what is owned. */
  private introTaken = 0;
  /** Drafts still owed from the wave sector just cleared, the one on screen included. */
  private rewardPicks = 0;
  private reward: SectorReward | null = null;
  /** The snapshot phase `start()` must re-announce; null for a run begun from scratch. */
  private restorePhase: 'playing' | 'draft' | null = null;
  // ── 连波 (Swarm) ──
  /** The swarm feed drives this run: drafts ride the damage clock, never a level clear. */
  private readonly swarm: boolean;
  /**
   * The feed's knobs, for the run's variant (`Run.swarmVariant`): what the world pours by, and
   * the draft pacing and rarity ramp the session reads. Fixed with the run; read on the swarm's
   * paths only.
   */
  private readonly feed: SwarmFeed;
  /**
   * The xp the next draft costs: the feed's `xpFirst` for the first, grown from there by its
   * `xpGrowth`. Cut in the constructor, once the run and any restore have settled the feed.
   */
  private xpNextValue = 0;
  /** The card price a restored snapshot kept; null for a run begun from scratch or cut from its build. */
  private xpNextKept: number | null = null;
  /** How many swarm drafts this run has been dealt; the xp curve reads it. */
  private swarmDrafts = 0;
  /** Waves already folded into `run.levelsCleared`; the delta counts each new wave survived. */
  private swarmWavesCounted = 0;
  /** World damage already banked into `run.xp`, so a partial step is not counted twice. */
  private xpDamageSeen = 0;
  /** Game time of the last swarm draft: the pacing floor reads this. */
  private lastDraftAt = -1e9;
  /** The wave a restored swarm reopens on; 1 for a run begun from scratch. */
  private swarmResumeWave = 1;

  constructor(mode: RunMode, seed: number, options: SessionOptions = {}) {
    this.tricks = options.tricks ?? false;
    this.bot = options.bot ?? false;
    this.botSloppy = options.botSloppy ?? false;
    this.autoOverdrive = options.autoOverdrive ?? false;
    this.characterBoss = options.characterBoss ?? false;
    // The swarm mode is its own feed; the option exists for tests that ask for the feed on
    // another mode's session, and the mode itself always carries it.
    this.swarm = options.swarm ?? mode === 'swarm';
    this.bossDef = options.bossDef;
    this.starterId = options.starter?.id ?? null;
    this.difficulty = options.difficulty ?? difficultyOf('standard');
    this.rng = new RNG(hashCombine(seed, 0xd1a7));
    this.run = createRun(mode, seed);
    this.run.difficulty = this.difficulty.id;
    // Clamped, not trusted: a restored checkpoint carries its own value in through the run,
    // and the constructor's option only sets the pace of a run opened from scratch.
    this.run.speedScale = clampSpeedScale(options.speedScale);
    // Clamped the same way: the variant of a run opened from scratch, before any restore rides
    // its own in over it. Only a swarm run carries one — the other modes read standard, whatever
    // was passed.
    this.run.swarmVariant = this.swarm ? clampSwarmVariant(options.swarmVariant) : 'standard';
    if (options.level) this.run.level = Math.max(1, Math.floor(options.level));
    this.supplies = new Set((options.supplies ?? []).filter(isSupplyId));
    const seen = new Set<string>();
    this.party = (options.companions ?? []).filter((pick) => {
      if (!isCompanionId(pick.id) || seen.has(pick.id)) return false;
      seen.add(pick.id);
      return true;
    });
    const starter = options.starter;
    if (starter) {
      Object.assign(this.run.upgrades, starter.grants);
      this.run.crystals = starter.crystals;
    }
    if (this.supplies.has('cache')) this.run.crystals += SUPPLY_CRYSTALS;
    if (this.supplies.has('spare')) this.run.bonusHp = 1;
    if (this.supplies.has('headstart')) this.introPicks++;
    // A protocol may grant its own opening self-picks (wildcard); their rarity band rides along.
    const protocol = starter as Partial<ShopProtocol> | undefined;
    if (protocol?.introPicks) {
      this.introPicks += protocol.introPicks;
      this.introRarities = protocol.introRarities ? [...protocol.introRarities] : undefined;
    }
    this.refreshStats();
    // A restored run rides in before its level opens: the world then sees the restored clocks,
    // build and shield, and opens the snapshot's level exactly as the interrupted one stood.
    if (options.restore) this.applyRestore(options.restore);
    // The wave counter resumes from the restored run: what it already counted must not count again.
    this.swarmWavesCounted = this.run.levelsCleared;
    // After the restore, so a resumed run feeds on the variant it opened with.
    this.feed = swarmFeed(this.run.swarmVariant);
    // The next card's price: the snapshot's own where it kept one, else the feed's curve cut at
    // the cards the build already holds.
    this.xpNextValue =
      this.xpNextKept ?? Math.round(this.feed.xpFirst * Math.pow(this.feed.xpGrowth, this.swarmDrafts));
    this.world = this.openLevel();
  }

  /**
   * Rides a checkpoint back in: the run whole, the draft state as it stood, the snapshot phase
   * remembered for `start()`. Every container is copied — the restored run must never alias the
   * snapshot's arrays — and the cards on the table come back by id, never re-dealt: what the
   * player was choosing among when the page went away is what they find here.
   */
  private applyRestore(cp: CheckpointData): void {
    Object.assign(this.run, cp.run, {
      upgrades: { ...cp.run.upgrades },
      stats: { ...cp.run.stats },
      history: cp.run.history.map((entry) => ({ ...entry })),
      reactions: [...cp.run.reactions],
      companionT: { ...cp.run.companionT },
    });
    this.rerolls = cp.rerolls;
    this.bans.length = 0;
    this.bans.push(...cp.bans);
    // Pins ride like the bans do; a snapshot from before they existed resumes with none. A pin
    // is only restored with the card it kept — see the table below.
    this.pins.length = 0;
    this.pins.push(...(cp.pins ?? []));
    this.pinKept.length = 0;
    this.pinKept.push(...(cp.pinKept ?? []).filter((id) => this.pins.includes(id)));
    this.introPicks = cp.introPicks;
    this.introTaken = cp.introTaken;
    this.introRarities = cp.introRarities ? [...cp.introRarities] : undefined;
    this.reward = cp.reward ? { ...cp.reward } : null;
    this.rewardPicks = cp.rewardPicks;
    this.draft = cp.draft
      .map((id) => UPGRADE_MAP[id])
      .filter((def) => def !== undefined && !AMPLIFIERS.includes(def));
    // Only a card still on the restored table keeps its pin. One whose card is gone — a snapshot
    // from when a pin outlived its table, or one taken at a level's boundary — would hold a slot
    // the player can neither see nor free. Dropped, not retired: whatever was paid for it is
    // already in the snapshot's crystals.
    const restored = new Set(this.draft.map((def) => def.id));
    for (const id of [...this.pins]) if (!restored.has(id)) this.forgetPin(id);
    // The protocol the run opened with rides in the checkpoint's options: a restore does not pass
    // a starter through the constructor, so without this the second checkpoint of a resumed run
    // would forget it — and with it the retry button and the starter-win tallies.
    this.starterId = cp.options.starterId ?? null;
    this.restorePhase = cp.phase;
    // The swarm's ladder rides along: the wave the feed stood on, the drafts it dealt and the
    // xp clock as it stood. A snapshot from before they were kept resumes on the wave counter
    // the run itself carried, with the clock re-cut from the cards the build holds.
    if (this.swarm) {
      const kept = cp.swarm;
      this.swarmDrafts = kept
        ? kept.drafts
        : Object.values(this.run.upgrades).reduce((sum, levels) => sum + levels, 0);
      // Kept for the constructor, which cuts the curve on the feed this run resumes on.
      this.xpNextKept = kept ? kept.xpNext : null;
      this.swarmResumeWave = kept ? kept.wave : this.run.level;
      // A swarm snapshot is taken as its draft goes up: the pacing floor counts from that moment.
      this.lastDraftAt = this.run.time;
    }
  }

  /**
   * The run as it stands in mid-play, for a snapshot taken away from a level's end. A level run
   * folds its world in when the level settles (`collect`), and its snapshots are taken exactly
   * there; the swarm has one world and never settles, so left alone every one of its
   * checkpoints carried the shield and the tallies of the moment the run began — and a resume
   * handed back every shield the player had already lost.
   */
  private liveRun(): Run {
    const run = this.run;
    const world = this.world;
    const dealtBy = { ...run.dealtBy };
    for (const key of Object.keys(world.dealtBy) as (keyof typeof world.dealtBy)[])
      dealtBy[key] = (dealtBy[key] ?? 0) + (world.dealtBy[key] ?? 0);
    return {
      ...run,
      hp: world.hp,
      kills: run.kills + world.killed,
      totalDamage: run.totalDamage + world.totalDamage,
      maxCombo: Math.max(run.maxCombo, world.maxCombo),
      damageTaken: run.damageTaken + world.damageTaken,
      dealtBy,
      perfects: run.perfects + world.perfects,
      capsules: run.capsules + world.capsules,
      overdrives: run.overdrives + world.overdrives,
      reactionTriggers: run.reactionTriggers + world.reactions,
      bosses: run.bosses + world.bosses,
      blocks: run.blocks + world.blocks,
      perfectBlocks: run.perfectBlocks + world.perfectBlocks,
      parries: run.parries + world.parries,
      companionCasts: run.companionCasts + world.companionCasts,
    };
  }

  /**
   * The snapshot this session would resume from; null once the run has ended, since there is
   * nothing left to come back to. `scoring` rides along so a resumed run keeps the flag it
   * started with — the session itself never learns whether the run records or pays.
   */
  toCheckpoint(scoring: boolean): CheckpointData | null {
    if (this.phase === 'over' || this.phase === 'won') return null;
    const run = this.run;
    return {
      version: 1,
      savedAt: Date.now(),
      phase: this.phase,
      draft: this.draft.map((def) => def.id),
      rerolls: this.rerolls,
      bans: [...this.bans],
      pins: [...this.pins],
      pinKept: [...this.pinKept],
      introPicks: this.introPicks,
      introTaken: this.introTaken,
      ...(this.introRarities ? { introRarities: [...this.introRarities] } : {}),
      reward: this.reward ? { ...this.reward } : null,
      rewardPicks: this.rewardPicks,
      ...(this.swarm
        ? { swarm: { wave: this.world.streamWave, xpNext: this.xpNextValue, drafts: this.swarmDrafts } }
        : {}),
      run: {
        ...(this.swarm ? this.liveRun() : run),
        upgrades: { ...run.upgrades },
        stats: { ...run.stats },
        history: run.history.map((entry) => ({ ...entry })),
        reactions: [...run.reactions],
        companionT: { ...run.companionT },
      },
      options: {
        starterId: this.starterId,
        supplies: [...this.supplies],
        companions: this.party.map((pick) => ({ ...pick })),
        characterBoss: this.characterBoss,
        scoring,
      },
    };
  }

  /** Announces the first level — or, with opening picks left, the pre-sector draft. */
  start(): void {
    // A restored run re-announces the snapshot's phase; its level was already opened whole.
    if (this.restorePhase === 'draft') {
      this.setPhase('draft');
      this.announceDraft();
      return;
    }
    if (this.restorePhase === 'playing') {
      this.events.emit('level', { plan: this.world.level, first: this.run.levelsCleared === 0 });
      return;
    }
    if (this.introPicks > 0) {
      this.setPhase('draft');
      this.rollNewDraft();
      return;
    }
    this.events.emit('level', { plan: this.world.level, first: true });
  }

  /**
   * Adds upgrades to the build outside the draft. Not used by normal play — it is how the
   * attract-mode demo, automated tests and debug tooling set up specific builds.
   */
  grant(id: string, levels = 1): boolean {
    if (!UPGRADE_MAP[id] || levels <= 0) return false;
    this.run.upgrades[id] = Math.min(UPGRADE_MAP[id].maxLevel, (this.run.upgrades[id] ?? 0) + levels);
    this.refreshStats();
    // The swarm's single world needs the same bring-up-to-date a pick gets, or a granted card
    // sits in the build forever unseen.
    if (this.swarm && this.phase === 'playing') this.world.refreshBuild();
    return true;
  }

  /** The run's clock rate (1, 2 or 3), fixed at open. The render layers read it to keep pace. */
  get speedScale(): number {
    return this.run.speedScale;
  }

  update(dt: number): void {
    if (this.phase !== 'playing') return;
    // A scaled clock is a fast-forward of the same simulation: one multiplication before
    // anything moves, so balls, bullets, swaying bricks, cooldowns and timers all keep their
    // relative speeds — no system is retuned, and the bot gates never see the scaled clock.
    const scaled = dt * this.run.speedScale;
    this.world.update(scaled);
    this.run.time += scaled;
    if (this.world.state === 'cleared') this.finishLevel();
    else if (this.world.state === 'dead') this.endRun(false);
    else if (this.swarm) this.tickSwarmXp();
  }

  /**
   * The swarm mode's protocol clock: damage dealt since the last draft banks into `run.xp`, and a
   * full clock opens a draft in place — the world keeps standing, the cards go up over it. The
   * waves done so far ride the run's level count, so the drafts, the growth upgrades and the
   * results screen deepen exactly as a level run's would.
   */
  private tickSwarmXp(): void {
    const run = this.run;
    const world = this.world;
    run.level = Math.max(run.level, world.streamWave);
    // Every wave survived counts as a level passed — the growth school reads this count — and
    // the build is refolded at once, so 「成长协议」 deepens mid-run like everywhere else. Wave N
    // standing means N−1 waves are done with; the count moves when the feed pours past them.
    const passed = world.streamWave - 1;
    if (passed > this.swarmWavesCounted) {
      run.levelsCleared += passed - this.swarmWavesCounted;
      this.swarmWavesCounted = passed;
      this.refreshStats();
    }
    const dealt = world.totalDamage - this.xpDamageSeen;
    if (dealt > 0) {
      this.xpDamageSeen = world.totalDamage;
      run.xp += dealt;
    }
    if (run.xp < this.xpNextValue) return;
    // The pacing floor: damage keeps banking while the clock waits, so a hot build's overage
    // pays out at most one draft every feed `draftGap` seconds — room for capsules to live.
    if (this.run.time - this.lastDraftAt < this.feed.draftGap) return;
    // The clock is spent on the draft: the overage stays banked, so a burst that crossed two
    // thresholds at once still only buys one card.
    run.xp = Math.max(0, run.xp - this.xpNextValue);
    this.swarmDrafts++;
    // The feed prices what it holds against the player by this (a character boss): current at once.
    world.buildDepth = this.swarmDrafts;
    this.lastDraftAt = this.run.time;
    // The next card costs what the cards already spent earned: the curve reads the count that
    // includes this one.
    this.xpNextValue = Math.round(this.feed.xpFirst * Math.pow(this.feed.xpGrowth, this.swarmDrafts));
    this.rerolls = 0;
    this.setPhase('draft');
    this.rollNewDraft();
  }

  /** The damage the current swarm clock still owes before the next draft goes up. Public: the HUD's xp bar reads it. */
  get xpNext(): number {
    return this.xpNextValue;
  }

  /**
   * How far the swarm is from its next draft, 0..1 — the read the HUD's bar should use. A draft
   * waits for both its clocks, the damage banked and the pacing floor (the feed's `draftGap`), so
   * the bar shows whichever is behind: read off the damage alone, it sat full the whole run
   * once a hot build had banked past its threshold and only the floor held the card.
   */
  get xpProgress(): number {
    if (!this.swarm) return 0;
    const clock = Math.min(1, Math.max(0, this.run.xp / this.xpNextValue));
    const floor = Math.min(1, Math.max(0, (this.run.time - this.lastDraftAt) / this.feed.draftGap));
    return Math.min(clock, floor);
  }

  get rerollCost(): number {
    const base = 15 + this.draftLevel() * 6 + this.rerolls * 12;
    // 「保底刷新」: the first reroll of every draft is on the house; the second pays full price.
    return this.supplies.has('reroll') && this.rerolls === 0 ? 0 : base;
  }

  get skipReward(): number {
    return Math.round(20 * this.run.stats.crystalMult);
  }

  /** What banning this card would cost right now: its rarity's base plus the run's escalation. */
  banCost(def: UpgradeDef): number {
    return BAN_COST_BASE[def.rarity] + this.bans.length * BAN_COST_ESCALATION;
  }

  /** The wave sector bonus whose drafts are on the table — which of them, included; null on every other draft. */
  get sectorReward(): SectorReward | null {
    const earned = this.introPicks > 0 ? null : this.reward;
    return earned ? { ...earned, pick: earned.picks - this.rewardPicks + 1 } : null;
  }

  /** Derived from the build, so rerolls, discards and restored drafts need no extra state. */
  get amplifiers(): UpgradeDef[] {
    if (this.phase !== 'draft' || this.introPicks > 0) return [];
    const levels = this.run.upgrades;
    return AMPLIFIERS.filter(
      (def) =>
        !this.bans.includes(def.id) && (levels[def.id] ?? 0) < def.maxLevel && meetsRequires(def, levels),
    );
  }

  choose(id: string): boolean {
    if (this.phase !== 'draft') return false;
    const def =
      this.draft.find((option) => option.id === id) ?? this.amplifiers.find((option) => option.id === id);
    if (!def) return false;
    const level = (this.run.upgrades[id] ?? 0) + 1;
    this.run.upgrades[id] = level;
    // The pick is spent: the table closes, and its pins go with it.
    this.releasePins();
    this.refreshStats();
    this.events.emit('pick', { def, level });
    if (this.introPicks > 0) return this.spendIntroPick();
    return this.spendRewardPick();
  }

  /**
   * Re-deals the table for crystals. Its pinned cards are not re-dealt: each stays in the slot
   * it was pinned in, still pinned, and only the open slots change — a pin is asked from a card
   * the player means to keep, and a reroll that took it would undo the pin with it. False, and
   * nothing charged, when the crystals cannot cover the cost or when every card on the table
   * is pinned.
   */
  reroll(): boolean {
    if (this.phase !== 'draft') return false;
    const cost = this.rerollCost;
    if (this.run.crystals < cost) return false;
    const held = this.draft.filter((option) => this.pins.includes(option.id));
    if (held.length === this.draft.length) return false;
    this.run.crystals -= cost;
    this.rerolls++;
    // Kept once, paid for: these pins have done the work they were asked for.
    for (const option of held) if (!this.pinKept.includes(option.id)) this.pinKept.push(option.id);
    this.rollNewDraft(held);
    return true;
  }

  /**
   * Trade the pick for crystals — or, on an opening draft, forfeit that one pick: a skipped
   * pick is spent without a card, and whatever picks remain still stand. The table closes all
   * the same, and its pins go with it.
   */
  skip(): boolean {
    if (this.phase !== 'draft') return false;
    this.events.emit('skip', {});
    this.releasePins();
    if (this.introPicks > 0) return this.spendIntroPick();
    this.run.crystals += this.skipReward;
    return this.spendRewardPick();
  }

  /**
   * Discards one level off an owned upgrade, for the rest of the run; the last level removes it
   * outright. Draft time only: the next sector is built from whatever the build is by then, so
   * nothing has to change under a world in play.
   *
   * A level that another owned one stands on stays put — dropping the prerequisite would leave a
   * payoff (a mythic usually) sitting in the build doing nothing. Cards on the table that needed
   * the level leave with it, since they could no longer be taken.
   */
  discard(id: string): boolean {
    if (this.phase !== 'draft') return false;
    const def = UPGRADE_MAP[id];
    const level = this.run.upgrades[id] ?? 0;
    if (!def || level <= 0) return false;
    const next = level - 1;
    if (dependentsBrokenBy(id, this.run.upgrades, next).length > 0) return false;
    if (next <= 0) delete this.run.upgrades[id];
    else this.run.upgrades[id] = next;
    this.draft = this.draft.filter((option) => meetsRequires(option, this.run.upgrades));
    // A pinned card that left the table with the level takes its pin with it.
    for (const id of [...this.pins]) if (!this.draft.some((option) => option.id === id)) this.retirePin(id);
    this.refreshStats();
    this.events.emit('discard', { def, level });
    return true;
  }

  /**
   * Bans one offered card off this run's pool: it pays crystals, leaves the table at once and is
   * never dealt again — rerolls and later drafts included. The pick itself is not spent; the
   * player still chooses among what remains, so the table may never be banned empty. Banning a
   * prerequisite starves its payoffs out of every future offer on its own: they can never meet
   * their `requires` again.
   */
  ban(id: string): boolean {
    if (this.phase !== 'draft') return false;
    const def = this.draft.find((option) => option.id === id);
    if (!def || this.draft.length <= 1) return false;
    const cost = this.banCost(def);
    if (this.run.crystals < cost) return false;
    this.run.crystals -= cost;
    this.bans.push(id);
    // The card is gone from the table for good — its pin, if it had one, goes with it.
    this.retirePin(id);
    this.draft = this.draft.filter((option) => option.id !== id);
    this.events.emit('ban', { def, cost });
    return true;
  }

  /** What pinning a card costs right now (`PIN_COST`). */
  get pinCost(): number {
    return PIN_COST;
  }

  /**
   * Pins or unpins one offered card, for `PIN_COST` crystals: a pinned card stays on the table
   * through its rerolls. Unpinning is always allowed, and refunds the pin unless a reroll has
   * already kept the card; pinning needs a free slot (`PIN_MAX`), the crystals, and a card that
   * is actually on the table — a pin is asked from a card the player can see, not from the
   * whole pool. Returns the new pinned state, or null when the ask cannot be granted.
   */
  pin(id: string): boolean | null {
    if (this.phase !== 'draft') return null;
    if (this.pins.includes(id)) {
      this.retirePin(id);
      this.events.emit('pin', { id, pinned: false });
      return false;
    }
    const onTable = this.draft.some((option) => option.id === id);
    if (!onTable || this.pins.length >= PIN_MAX || this.run.crystals < this.pinCost) return null;
    this.run.crystals -= this.pinCost;
    this.pins.push(id);
    this.events.emit('pin', { id, pinned: true });
    return true;
  }

  /**
   * Drops one pin and refunds it — unless a reroll has already kept its card. A card that was
   * never pinned passes through untouched: nothing is dropped, and nothing is refunded.
   */
  private retirePin(id: string): void {
    if (!this.pins.includes(id)) return;
    const kept = this.pinKept.includes(id);
    this.forgetPin(id);
    if (!kept) this.run.crystals += this.pinCost;
  }

  /** Forgets one pin outright: no refund, whatever was or was not paid for it. */
  private forgetPin(id: string): void {
    const at = this.pins.indexOf(id);
    if (at >= 0) this.pins.splice(at, 1);
    const kept = this.pinKept.indexOf(id);
    if (kept >= 0) this.pinKept.splice(kept, 1);
  }

  /**
   * The table is closing: every pin on it goes, each refunded that no reroll had kept its
   * card. A pin belongs to the table it was asked on and never outlives it, so no pin is ever
   * held past the cards the player can see.
   */
  private releasePins(): void {
    for (const id of [...this.pins]) this.retirePin(id);
  }

  /** Takes the rarest option. Used by the attract-mode demo. */
  autoPick(): void {
    const order = ['mythic', 'legendary', 'epic', 'rare', 'common'];
    const best = [...this.draft].sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity))[0];
    if (best) this.choose(best.id);
  }

  /** Re-derives the stat block after the build or the level count changed. */
  private refreshStats(): void {
    const run = this.run;
    run.stats = computeStats(run.upgrades, run.levelsCleared);
    const maxHp = MAX_HP_BASE + run.stats.maxHpBonus + run.bonusHp;
    if (maxHp > run.maxHp) run.hp += maxHp - run.maxHp;
    run.maxHp = maxHp;
    run.hp = Math.min(run.hp, maxHp);
  }

  private openLevel(): World {
    const run = this.run;
    // A swarm world has no level of its own to open: it keeps the mode's first plan for ever and
    // reads its own ladder — never `run.level`, which in the swarm is the wave counter. (A
    // resumed run would otherwise reopen on the plan of its own wave number: a deep endless
    // wall, or a campaign boss, standing where the feed's first wave should.)
    const index = this.swarm ? 1 : run.level;
    // Levels get their own stream so build choices never change the layout of a given seed.
    const rng = new RNG(hashCombine(run.seed, index, 0x1e5e1));
    const plan = buildLevel(index, rng, this.difficulty);
    // A sector is one place: its second wave keeps the name the first opened with.
    if (plan.wave > 1) plan.name = this.sectorOpening(plan).name;
    const world = new World(run, plan, rng.fork(), {
      bot: this.bot,
      botSloppy: this.botSloppy,
      autoOverdrive: this.autoOverdrive,
      difficulty: this.difficulty,
      startEnergy: this.supplies.has('precharge') ? PRECHARGE_ENERGY : 0,
      secondWind: this.supplies.has('secondwind'),
      character: this.characterBoss,
      characterDef: this.bossDef,
      party: this.party,
      ...(this.swarm
        ? {
            stream: this.feed,
            buildDepth: this.swarmDrafts,
            ...(this.swarmResumeWave > 1 ? { resumeWave: this.swarmResumeWave } : {}),
          }
        : {}),
    });
    if (this.tricks) world.tricks = new TrickPlay(world);
    const drive = driveById(this.starterId);
    if (drive) world.drive = new DrivePlay(world, drive);
    return world;
  }

  /** The plan of the sector's first wave — the level a wave sector takes its name from. */
  private sectorOpening(later: LevelPlan): LevelPlan {
    const first = sectorStart(later.index);
    return buildLevel(first, new RNG(hashCombine(this.run.seed, first, 0x1e5e1)), this.difficulty);
  }

  /**
   * Spends one opening pick: while picks remain, another draft goes up (past the first pick it
   * skips everything already owned); at zero, sector one opens for real.
   */
  private spendIntroPick(): boolean {
    this.introTaken++;
    this.introPicks--;
    if (this.introPicks > 0) {
      this.rollNewDraft();
      return true;
    }
    return this.beginLevel();
  }

  /** Closes the opening draft and opens sector one for real. */
  private beginLevel(): boolean {
    this.introPicks = 0;
    this.introTaken = 0;
    // The pick may have changed the build; rebuild so ball count and the like start right.
    this.world = this.openLevel();
    this.setPhase('playing');
    this.events.emit('level', { plan: this.world.level, first: true });
    return true;
  }

  /** Folds the level in progress into the run totals. Called exactly once per level, when it ends. */
  private collect(): void {
    const run = this.run;
    const world = this.world;
    run.kills += world.killed;
    run.totalDamage += world.totalDamage;
    run.maxCombo = Math.max(run.maxCombo, world.maxCombo);
    run.damageTaken += world.damageTaken;
    for (const key of Object.keys(world.dealtBy) as (keyof typeof world.dealtBy)[]) {
      run.dealtBy[key] += world.dealtBy[key]!;
    }
    run.hp = world.hp;
    run.perfects += world.perfects;
    run.capsules += world.capsules;
    run.overdrives += world.overdrives;
    run.reactionTriggers += world.reactions;
    run.bosses += world.bosses;
    run.blocks += world.blocks;
    run.perfectBlocks += world.perfectBlocks;
    run.parries += world.parries;
    run.companionCasts += world.companionCasts;
  }

  /**
   * A wave fell, and with it its level: counted, folded into the run, written to its history.
   *
   * A wave sector's first wave hands straight on to the second — no draft, no pause, which is
   * what makes it a wave — and only the sector's last wave ends the level proper, with the
   * drafts both waves earned and the sector's bonus on top. Everything a level did on its own
   * it still does here, in the same order; the drafts are merely held until the sector is done.
   */
  private finishLevel(): void {
    const run = this.run;
    const world = this.world;
    const plan = world.level;
    run.levelsCleared++;
    this.collect();
    run.history.push({
      level: run.level,
      name: plan.name,
      time: world.time,
      killed: world.killed,
      maxCombo: world.maxCombo,
      damageTaken: world.damageTaken,
    });

    if (plan.wave < plan.waves) {
      // The level count moved, so the build's per-level growth moves with it — as it would
      // behind a draft, minus the draft.
      this.refreshStats();
      run.level++;
      this.world = this.openLevel();
      // No phase change: to the interface it is the same run of play, a new wall.
      this.events.emit('level', { plan: this.world.level, first: false });
      return;
    }

    if (run.mode === 'campaign' && run.level >= CAMPAIGN_LENGTH) {
      this.endRun(true);
      return;
    }
    // Beating a boss restores one life: a breather between chapters.
    if (isBossLevel(run.level)) run.hp = Math.min(run.maxHp, run.hp + 1);

    this.rerolls = 0;
    this.refreshStats();
    this.reward = this.grantSectorReward(plan);
    this.setPhase('draft');
    this.rollNewDraft();
  }

  /**
   * Books a wave sector's clear bonus and arms its drafts — one per wave, exactly the drafts the
   * waves would each have been dealt had they settled on their own, handed out together now.
   * Returns null on single-wave sectors, which pay the way they always did.
   */
  private grantSectorReward(plan: LevelPlan): SectorReward | null {
    if (plan.waves <= 1) return null;
    const run = this.run;
    const crystals = Math.round(
      plan.waves *
        (SECTOR_CLEAR_CRYSTALS_BASE + SECTOR_CLEAR_CRYSTALS_PER_LEVEL * plan.index) *
        run.stats.crystalMult,
    );
    const shield = Math.max(0, Math.min(SECTOR_CLEAR_SHIELD, run.maxHp - run.hp));
    run.crystals += crystals;
    run.hp += shield;
    const reward: SectorReward = { crystals, shield, picks: plan.waves, pick: 1 };
    this.rewardPicks = plan.waves;
    this.events.emit('sectorClear', { plan, crystals, shield, picks: plan.waves });
    return reward;
  }

  /**
   * Spends one of the sector's drafts. While picks remain another goes up — each starts its
   * rerolls afresh, as the draft of a level of its own would; at zero the next sector opens.
   */
  private spendRewardPick(): boolean {
    // A swarm draft stands in the middle of play: spent, the world resumes exactly where the
    // cards left it — no sector to close, no level to open. The world is brought up to the new
    // build first: mirror ghosts, ball counts, paddle width and the one-shot abilities would
    // otherwise wait for a level rebuild that never comes.
    if (this.swarm) {
      this.reward = null;
      this.world.refreshBuild();
      this.setPhase('playing');
      return true;
    }
    this.rewardPicks = Math.max(0, this.rewardPicks - 1);
    if (this.rewardPicks > 0) {
      this.rerolls = 0;
      this.rollNewDraft();
      return true;
    }
    // Spent in full: nothing of this sector's reward carries into the next one's drafts.
    this.reward = null;
    return this.advance();
  }

  /**
   * The depth a draft is dealt at. A wave sector's drafts are dealt together, but each stands
   * for the wave that earned it: the first is dealt at the depth of the sector's first wave,
   * which is what keeps the cards — and what a reroll costs — as if that wave had drafted itself.
   */
  private draftLevel(): number {
    // A swarm draft is dealt as deep as the build is — the cards it has already been dealt —
    // never as deep as the wave counter: the waves race far past the drafts, and a table read
    // off them had spent its whole rarity ramp inside the opening minutes and priced a reroll
    // in hundreds of crystals. (The first draft stands at the first level, as a run's does.)
    if (this.swarm) return Math.max(1, this.swarmDrafts);
    return this.rewardPicks > 1 ? this.run.level - (this.rewardPicks - 1) : this.run.level;
  }

  /**
   * Deals the table: a whole fresh hand, or — on a reroll, given the pinned cards to keep — the
   * open slots around them. The cards kept are never re-dealt into an open slot beside
   * themselves, and the table comes back at its full width even if bans had taken it down.
   */
  private rollNewDraft(held: readonly UpgradeDef[] = []): void {
    // Opening drafts run on the protocol's rarity band, if it set one, and a wider hand: the
    // free head start keeps its three cards, a banded draft shows four to choose from. Past the
    // first spent pick, what is already owned no longer comes back — and nothing this run has
    // banned ever comes back anywhere.
    const intro = this.introPicks > 0;
    const width = intro ? (this.introRarities ? 4 : 3) : 3;
    const exclude = [
      ...AMPLIFIERS.map((def) => def.id),
      ...(intro && this.introTaken > 0 ? Object.keys(this.run.upgrades) : []),
      ...this.bans,
      ...held.map((def) => def.id),
    ];
    const fresh = rollDraft({
      levels: this.run.upgrades,
      level: this.draftLevel(),
      rng: this.rng,
      // A reroll re-deals the open slots only, so the table comes back at its full width.
      count: held.length > 0 ? width - held.length : width,
      // An opening draft runs on its protocol's rarity band, rerolls included.
      ...(intro ? { rarities: this.introRarities } : {}),
      companions: this.party.length > 0,
      // A feed whose rarity ramp runs ahead reads the table that far ahead (`rarityStride`,
      // `rarityHead`), and may hold the deep-table share floor the endless ladder holds.
      ...(this.swarm && (this.feed.rarityStride !== 1 || this.feed.rarityHead !== 0)
        ? {
            rarityLevel: Math.max(
              1,
              1 + this.feed.rarityHead + this.feed.rarityStride * (this.draftLevel() - 1),
            ),
          }
        : {}),
      deep: this.run.mode === 'endless' || (this.swarm && this.feed.rarityFloor),
      ...(this.swarm && this.feed.rarityFloor && this.feed.rarityFloorFrom > 0
        ? { floorFrom: this.feed.rarityFloorFrom }
        : {}),
      ...(exclude.length > 0 ? { exclude } : {}),
    });
    // The first and fourth ordinary hands each preview one compatible upgrade.
    // Keep the other choices, all rerolls and any opening self-picks on their normal roll.
    const drive = this.world.drive?.def;
    if (drive && !intro && this.rerolls === 0 && fresh.length) {
      const depth = this.draftLevel();
      const id = depth === 1 ? drive.upgrades[0] : depth === 4 ? drive.upgrades[1] : null;
      if (id && !this.run.upgrades[id] && !exclude.includes(id) && !fresh.some((d) => d.id === id)) {
        fresh[fresh.length - 1] = UPGRADE_MAP[id];
      }
    }
    if (held.length === 0) {
      this.draft = fresh;
    } else {
      // Each kept card holds the slot it was pinned in; the fresh cards fill the rest in the
      // order they were dealt.
      const keep = new Set(held.map((def) => def.id));
      let next = 0;
      const table = this.draft.map((option) => (keep.has(option.id) ? option : fresh[next++]));
      this.draft = [...table, ...fresh.slice(next)].filter((option) => option !== undefined);
    }
    this.announceDraft();
  }

  /** Puts the draft on the table in front of whoever is listening. */
  private announceDraft(): void {
    const intro = this.introPicks > 0;
    // A copy per draft, its counter filled in: an event is a snapshot, and whoever held on to
    // the last one must not see it change under them.
    const earned = intro ? null : this.reward;
    const reward = earned ? { ...earned, pick: earned.picks - this.rewardPicks + 1 } : null;
    this.events.emit('draft', {
      options: this.draft,
      rerollCost: this.rerollCost,
      skipReward: this.skipReward,
      intro,
      reward,
    });
  }

  private advance(): boolean {
    this.run.level++;
    this.world = this.openLevel();
    this.setPhase('playing');
    this.events.emit('level', { plan: this.world.level, first: false });
    return true;
  }

  private endRun(won: boolean): void {
    // A loss ends mid-level, so that level's numbers are folded in here; a win already did it in `finishLevel`.
    if (!won) {
      this.collect();
      this.run.hp = 0;
    }
    // Whatever the run was still holding ends with it: a finished run has no buffs to carry over.
    this.world.clearBuffs();
    this.setPhase(won ? 'won' : 'over');
  }

  private setPhase(phase: SessionPhase): void {
    const previous = this.phase;
    this.phase = phase;
    this.events.emit('phase', { phase, previous });
  }
}
