/**
 * The game world binding for the WeChat shell.
 *
 * The slice of `app.ts` that makes a run actually play: one `Session`, one `Renderer` on the
 * shared screen canvas, effects, the pointer→paddle mapping and the run lifecycle (drafts and
 * the finish timer). Everything the DOM App routes through its UI — banners, HUD frames, the
 * pause screen — is deferred here: drafts are auto-picked after a short beat (logged), and a
 * finished run reports once through {@link WorldCallbacks.onEnding} so the shell can return to
 * the menu. The real canvas screens replace these shims as they are ported.
 *
 * The shell owns the rAF; each {@link frame} call advances the simulation and renders the world
 * full-screen beneath where the UI texture would composite.
 */

import { clamp } from '../core/math';
import { randomSeed } from '../core/rng';
import { SPEED_SCALE_BY_SETTING, type SaveData } from '../core/storage';
import type { AudioDirector } from '../audio/director';
import { ARENA_W } from '../game/config';
import { CHAPTERS } from '../game/levels/definitions';
import { difficultyOf, type DifficultyId } from '../game/difficulty';
import { Session } from '../game/session';
import { HIYOU } from '../game/hiyou';
import { FOX } from '../game/fox';
import { VESPER } from '../game/vesper';
import { KNIGHT } from '../game/knight';
import { FLORE } from '../game/flore';
import { IKAROS } from '../game/ikaros';
import { NYMPH } from '../game/nymph';
import { ASTRAEA } from '../game/astraea';
import { CHAOS } from '../game/chaos';
import { HIYORI } from '../game/hiyori';
import type { Starter } from '../game/starters';
import type { RunMode } from '../game/run';
import type { World } from '../game/world';
import type { FusionId, TrickKind } from '../game/fusion';
import { BossLayer, frameOf } from '../render/boss/layer';
import type { Tier } from '../render/governor';
import { HIYOU_SHEET, HIYOU_SCALE } from '../render/boss/hiyou/draw/pieces';
import { stageSource } from '../render/boss/stage/source';
import { loadFOX } from '../render/boss/fox/art';
import { FOX_STAGES } from '../render/boss/fox/layout';
import { foxMotion } from '../render/boss/fox/motion';
import { loadVESPER } from '../render/boss/vesper/art';
import { VESPER_STAGES } from '../render/boss/vesper/layout';
import { vesperMotion } from '../render/boss/vesper/motion';
import { loadKNIGHT } from '../render/boss/knight/art';
import { KNIGHT_STAGES } from '../render/boss/knight/layout';
import { knightMotion } from '../render/boss/knight/motion';
import { loadFLORE } from '../render/boss/flore/art';
import { FLORE_STAGES } from '../render/boss/flore/layout';
import { floreMotion } from '../render/boss/flore/motion';
import { loadIKAROS } from '../render/boss/ikaros/art';
import { IKAROS_STAGES } from '../render/boss/ikaros/layout';
import { ikarosMotion } from '../render/boss/ikaros/motion';
import { loadNYMPH } from '../render/boss/nymph/art';
import { NYMPH_STAGES } from '../render/boss/nymph/layout';
import { nymphMotion } from '../render/boss/nymph/motion';
import { loadASTRAEA } from '../render/boss/astraea/art';
import { ASTRAEA_STAGES } from '../render/boss/astraea/layout';
import { astraeaMotion } from '../render/boss/astraea/motion';
import { loadCHAOS } from '../render/boss/chaos/art';
import { CHAOS_STAGES } from '../render/boss/chaos/layout';
import { chaosMotion } from '../render/boss/chaos/motion';
import { loadHIYORI } from '../render/boss/hiyori/art';
import { HIYORI_STAGES } from '../render/boss/hiyori/layout';
import { hiyoriMotion } from '../render/boss/hiyori/motion';
import { Fx, particleCapacity } from '../render/fx';
import { fxPrefs } from '../render/fxPrefs';
import { computeLayout, type Layout, type QualityLevel } from '../render/layout';
import { Renderer, type ThemeFrame } from '../render/renderer';
import { applyBgSkin, isBallSkinId, isBgSkinId, isPaddleSkinId, SKIN_MAP } from '../render/skins';
import { drawScene, type BallSkinOverride, type PaddleSkinOverride, type SceneInfo } from '../render/scene';
import { THEMES } from '../render/themes';
import { themePart } from '../render/themes/catalog';
import { ThemeLayer, themeDt } from '../render/themes/layer';
import type { ThemeConfig, ThemeSlots } from '../render/themes/types';
import { partyPicks, type CompanionSkillKind } from '../game/companions';
import { saveCheckpoint, type CheckpointData } from '../game/checkpoint';
import { trainingSessionOptions, type TrainingConfig } from '../game/training';
import type { Trial } from '../game/trials';
import { ArcadeRun } from '../game/arcade';

/**
 * A preset run: a 流派试炼 or a 融合场 stage, opened the way the DOM `App.openTraining` opens
 * one — from a {@link TrainingConfig}, with no economy of any kind, scoring nothing, and ending
 * the moment its boss level settles (her fall hands the next draft; a drained shield ends it
 * mid-fight). `attempt` is the scorekeeper that reads the session when it ends.
 */
export interface PresetRun {
  config: TrainingConfig;
  attempt?: Trial | ArcadeRun;
}

export interface WorldCallbacks {
  /**
   * The final phase just landed (`won` says which way). The shell waits a short beat on real
   * time — not on the frame loop, which may be paused on an overlay screen — and then settles.
   */
  onEnding(won: boolean): void;
  /** A draft came up; the shell shows its draft screen and drives `pick`/`reroll`/`skip`. */
  onDraft(): void;
  /**
   * A carried companion threw her cast while playing (`boosted` rode a momentum window, by the
   * share `bonus`). The shell banners it — naming `skill`, whichever of hers she threw; skipped
   * otherwise so a cast landing on a dying world stays quiet.
   */
  onCompanionCast?(event: {
    id: string;
    skill: CompanionSkillKind;
    color: number;
    boosted: boolean;
    bonus: number;
    /** Thrown by the player's own hand: her ceremony preempts the queued autopilot ones. */
    manual: boolean;
  }): void;
  /**
   * A lattice boss turned a page ('die' is her fall). The shell banners the marquee moments —
   * the DOM app's own banner set, minus the per-phase chatter.
   */
  onBossBanner?(phase: 'phase' | 'enrage' | 'die'): void;
  /**
   * A character boss fell while playing. Her fall is announced in the lattice boss's own voice
   * (the DOM app's banner; `color` is hers). Skipped off play, like the cast above.
   */
  onCharacterDefeated?(color: number): void;
  /**
   * A ring of a boss's 光环 pattern came down on the paddle (`blue` says which end). The shell
   * banners the blue catch in the DOM app's own voice.
   */
  onRallyBlock?(blue: boolean): void;
  /** The 花式 meter gained a charge on a perfect catch; the next perfect return arms the move. */
  onTrickCharge?(): void;
  /** The 花式 meter is full: the next catch of the main ball throws the move. */
  onTrickReady?(): void;
  /** A 花式击球 went out — pierce, fan or spin. */
  onTrick?(kind: TrickKind): void;
  /** A card combination came together in the build (a fusion only real runs can show). */
  onFusion?(id: FusionId): void;
}

export class WorldBinding {
  readonly session: Session;
  private readonly fx: Fx;
  private readonly audio: AudioDirector | null;
  private readonly renderer: Renderer;
  /** The character bosses' shared layer: her sheet baked once into an atlas per world. */
  private readonly boss: BossLayer;
  /** The worn themes, worn per frame from the save's equips (the DOM App's `this.theme`). */
  private readonly theme: ThemeLayer;
  private layout: Layout;
  /** The quality step this binding was built at; `applyQuality` moves a live binding onto it. */
  private tier: Tier;
  private readonly viewW: number;
  private readonly viewH: number;
  private readonly viewDpr: number;
  /** Filled in by `drawScene` every frame (danger/energy); the shell only owns the object. */
  private readonly info: SceneInfo = { danger: 0, energy: 0 };
  /** Shader faults the renderer swallowed here (theme scenes, boss atlases), for the harness. */
  readonly faults: unknown[] = [];
  private faultsSeen = 0;
  /** True while the run records and pays: only such runs write checkpoints. */
  private readonly scoring: boolean;
  /** True for the menu's attract mode (see the constructor's `demo` option). */
  private readonly demo: boolean;
  /**
   * The preset this run plays (a 流派试炼 or a 融合场 stage), or null for an ordinary run. A
   * preset never reaches the results flow: it folds home the moment its boss level settles.
   */
  readonly preset: PresetRun | null;
  /** True once the preset's own level has opened — from there, the next draft means the boss fell. */
  private presetArmed = false;
  /** Unlisten hooks for the session/world wires, dropped on dispose. */
  private readonly wires: (() => void)[] = [];
  /** Unlisten hooks for the CURRENT world only — replaced on every level change. */
  private readonly worldWires: (() => void)[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    private readonly save: SaveData,
    mode: RunMode,
    starter: Starter,
    difficultyId: DifficultyId,
    width: number,
    height: number,
    dpr: number,
    private readonly cb: WorldCallbacks,
    /**
     * Debug hooks: the self-playing paddle and a deep start, for reaching drafts quickly.
     * `supplies` overrides the carried loadout — the shell's real start merges the trial supply
     * in (the DOM `startRun` does the same) and hands the merged list here.
     */
    options: {
      bot?: boolean;
      level?: number;
      supplies?: readonly string[];
      /** True while the run records and pays: only such runs write checkpoints. */
      scoring?: boolean;
      /** A fixed seed (「每日挑战」); absent, the run rolls its own. */
      seed?: number;
      /** The quality governor's current step and pixel-ratio scale (the DOM boot's same pair). */
      quality?: QualityLevel;
      scale?: number;
      /** A checkpoint to put back (`game/checkpoint.ts`); mode/seed/level ride in through it. */
      restore?: CheckpointData;
      /**
       * The title screen's attract mode (the DOM `App.createDemo`): the bot plays a showy build
       * that carries no supplies and no party, draws no character boss, records nothing, and
       * sits under the menu's music rather than the play mix.
       */
      demo?: boolean;
      /**
       * A preset run (see {@link PresetRun}): the session opens from the training rule side's own
       * options — its level, its boss, its build, and nothing else — and the attempt attaches
       * itself to the session, as the DOM `openTraining` does. Never combined with `restore`.
       */
      preset?: PresetRun;
    } = {},
    /** The shell's audio director, when the platform can make sound; effects and BGM attach here. */
    audio?: AudioDirector | null,
  ) {
    const cp = options.restore;
    const preset = options.preset ?? null;
    // A restored run rides its whole state in through the checkpoint — mode, seed, level, the
    // carried options — and the run-start bookkeeping never re-runs (the shell skips it too).
    this.session = cp
      ? new Session(cp.run.mode, cp.run.seed, {
          tricks: true,
          difficulty: difficultyOf(cp.run.difficulty),
          level: cp.run.level,
          supplies: cp.options.supplies,
          companions: cp.options.companions,
          characterBoss: cp.options.characterBoss,
          restore: cp,
          autoOverdrive: save.settings.autoOverdrive,
        })
      : preset
        ? new Session('campaign', options.seed ?? randomSeed(), {
            ...trainingSessionOptions(preset.config),
            // The arcade brings its own meter along (attached below); a trial plays without one.
            tricks: !preset.attempt,
            autoOverdrive: save.settings.autoOverdrive,
          })
        : new Session(mode, options.seed ?? randomSeed(), {
            // The shared moves — 花式击球, the card fusions, the bosses' 光环 patterns — belong to
            // every recorded run, as the DOM's three run openings have it; the show under the menu
            // plays plain.
            tricks: !options.demo,
            starter,
          difficulty: options.demo ? undefined : difficultyOf(difficultyId),
          supplies: options.supplies ?? (options.demo ? [] : save.economy.loadout),
          // The party rides along as the DOM app carries it, each with the skill chosen for her.
          companions: options.demo
            ? []
            : partyPicks(save.economy.party, save.economy.partyManual, save.economy.partySkills),
          bot: options.bot ?? false,
          level: options.level,
          // The character bosses are part of the game now: their art rides in this package and
          // the boss layer below draws them, so the build can raise its hand for them.
          characterBoss: !options.demo,
          // The starter screen's clock toggle, read once here as the DOM `startRun` does; the
          // campaign and the title-screen demo always play at the standard pace.
          speedScale:
            !options.demo && mode !== 'campaign' ? SPEED_SCALE_BY_SETTING[save.settings.speed] : 1,
          // The starter screen's auto-overdrive switch, read once here as the DOM's run openings
          // do. The demo's bot presses the button on its own whatever the save says.
          autoOverdrive: !options.demo && save.settings.autoOverdrive,
        });
    this.scoring = options.scoring ?? false;
    this.demo = options.demo ?? false;
    this.preset = preset;
    const settings = save.settings;
    this.audio = audio ?? null;
    // The quality governor's step: the package used to run high throughout — the governor's
    // port (game.ts) now hands the learned tier in, and `applyQuality` moves a live binding.
    this.tier = { quality: options.quality ?? 'high', scale: options.scale ?? 1 };
    this.viewW = width;
    this.viewH = height;
    this.viewDpr = dpr;
    // The theme painters' one `Fx`-less read follows the save, as the DOM app does in `fxSettings()`.
    fxPrefs.paddleFx = settings.paddleFx;
    this.fx = new Fx(particleCapacity(this.tier.quality), {
      shake: settings.shake,
      flashes: settings.flashes,
      paddleFx: settings.paddleFx,
      glow: settings.glow,
      quality: this.tier.quality,
    });
    this.layout = computeLayout(width, height, this.tier.quality, dpr, this.tier.scale);
    this.renderer = new Renderer(canvas, { surfaces: 16384, lights: 46000, glyphs: 4096 });
    // Who can be drawn, and how — the same registration the DOM App makes: 绯樱 is drawn with
    // Canvas 2D the moment she is wanted; every one of the cast since 灼华 is cut from her cleaned
    // pictures, fetched now so that they are in hand long before their sectors.
    this.boss = new BossLayer();
    this.boss.register(HIYOU.id, () => ({ sheet: HIYOU_SHEET, scale: HIYOU_SCALE }));
    const fox = stageSource(loadFOX, FOX_STAGES, foxMotion, FOX.figure);
    this.boss.register(FOX.id, fox);
    void fox.preload();
    const vesper = stageSource(loadVESPER, VESPER_STAGES, vesperMotion, VESPER.figure);
    this.boss.register(VESPER.id, vesper);
    void vesper.preload();
    const knight = stageSource(loadKNIGHT, KNIGHT_STAGES, knightMotion, KNIGHT.figure);
    this.boss.register(KNIGHT.id, knight);
    void knight.preload();
    const flore = stageSource(loadFLORE, FLORE_STAGES, floreMotion, FLORE.figure);
    this.boss.register(FLORE.id, flore);
    void flore.preload();
    const ikaros = stageSource(loadIKAROS, IKAROS_STAGES, ikarosMotion, IKAROS.figure);
    this.boss.register(IKAROS.id, ikaros);
    void ikaros.preload();
    const nymph = stageSource(loadNYMPH, NYMPH_STAGES, nymphMotion, NYMPH.figure);
    this.boss.register(NYMPH.id, nymph);
    void nymph.preload();
    const astraea = stageSource(loadASTRAEA, ASTRAEA_STAGES, astraeaMotion, ASTRAEA.figure);
    this.boss.register(ASTRAEA.id, astraea);
    void astraea.preload();
    const chaos = stageSource(loadCHAOS, CHAOS_STAGES, chaosMotion, CHAOS.figure);
    this.boss.register(CHAOS.id, chaos);
    void chaos.preload();
    const hiyori = stageSource(loadHIYORI, HIYORI_STAGES, hiyoriMotion, HIYORI.figure);
    this.boss.register(HIYORI.id, hiyori);
    void hiyori.preload();
    // The package runs at the high quality step throughout; the layer's own capacity follows it.
    this.theme = new ThemeLayer(this.tier.quality);

    this.wires.push(
      this.session.events.on('level', () => {
        this.attachWorld(this.session.world);
        // A preset run ends at the next draft: arm it the moment its own level has opened (the
        // DOM `listen`'s training rule — an opening protocol's intro draft must not count).
        if (this.preset) this.presetArmed = true;
        // The wall just opened: this boundary is what an accidental close comes back to.
        this.maybeSaveCheckpoint();
      }),
      this.session.events.on('draft', () => {
        // A preset whose level has played is already folding home: no draft screen may flash.
        if (this.preset && this.presetArmed) return;
        this.cb.onDraft();
        // The cards just went up: the table stands again if the game goes away.
        this.maybeSaveCheckpoint();
      }),
      // A discard, a ban or a pin toggle rewrites the build or its direction without a fresh
      // deal — the snapshot follows, so a page that goes away at the table keeps the pins.
      this.session.events.on('discard', () => this.maybeSaveCheckpoint()),
      this.session.events.on('ban', () => this.maybeSaveCheckpoint()),
      this.session.events.on('draftSupply', () => this.maybeSaveCheckpoint()),
      this.session.events.on('pin', () => this.maybeSaveCheckpoint()),
      this.session.events.on('phase', ({ phase }) => {
        // A preset's settle is the draft her fall hands over (or a drained shield, or a won
        // campaign); the shell reads the attempt off the session while it still stands.
        if (phase === 'over' || phase === 'won') this.cb.onEnding(phase === 'won');
        else if (phase === 'draft' && this.preset && this.presetArmed) this.cb.onEnding(true);
      }),
    );
    this.attachWorld(this.session.world);
    // The arcade's meter rides the opened world (the DOM `ArcadeRun.attach`), with its first
    // charge in hand; a trial attaches nothing. Before the level is announced, as on the DOM.
    if (preset?.attempt instanceof ArcadeRun) preset.attempt.attach(this.session);
    this.session.start();
  }

  /**
   * Wires one world's events to effects and sound. The session opens a fresh World per level
   * (see `Session.openLevel`), so this reruns on every `level` event — attaching only once left
   * sectors 2+ playing silently with no hit particles (the wires pointed at the discarded world).
   */
  private attachWorld(world: World): void {
    for (const off of this.worldWires) off();
    this.worldWires.length = 0;
    this.fx.clear();
    this.worldWires.push(
      this.fx.attach(world),
      ...(this.audio ? [this.audio.attach(world)] : []),
      // The companion cast's banner rides the same per-level re-wiring as effects and sound.
      ...(this.cb.onCompanionCast
        ? [
            world.events.on('companion', (event) => {
              if (world.state === 'playing') this.cb.onCompanionCast!(event);
            }),
          ]
        : []),
      // The boss's marquee banners ride it too: her fall, her enrage — the moments a player
      // should feel land, which the shell draws as its own banner line.
      ...(this.cb.onBossBanner
        ? [
            world.events.on('boss', (event) => {
              if (world.state === 'playing') this.cb.onBossBanner!(event.phase);
            }),
          ]
        : []),
      ...(this.cb.onCharacterDefeated
        ? [
            world.events.on('character', (event) => {
              if (world.state === 'playing' && event.kind === 'line' && event.moment === 'defeated')
                this.cb.onCharacterDefeated!(event.color);
            }),
          ]
        : []),
      // The 花式 meter and the bosses' 光环 rings announce themselves the same way (the DOM
      // `wireCallouts`): each is a banner line the shell times out on real time.
      ...(this.cb.onRallyBlock ? [world.events.on('rallyBlock', ({ blue }) => this.cb.onRallyBlock!(blue))] : []),
      ...(this.cb.onTrickCharge ? [world.events.on('trickCharge', () => this.cb.onTrickCharge!())] : []),
      ...(this.cb.onTrickReady ? [world.events.on('trickReady', () => this.cb.onTrickReady!())] : []),
      ...(this.cb.onTrick ? [world.events.on('trick', ({ kind }) => this.cb.onTrick!(kind))] : []),
      ...(this.cb.onFusion ? [world.events.on('fusion', ({ id }) => this.cb.onFusion!(id))] : []),
    );
  }

  /** Writes the run's checkpoint, only where the run records at all (the DOM app's same gate). */
  private maybeSaveCheckpoint(): void {
    if (this.scoring) saveCheckpoint(this.session, this.scoring);
  }

  /**
   * Moves the binding onto a new quality step (the governor's port, `game.ts`): the layout
   * recomputes at the tier's pixel count, the FX settings re-apply (capacity stays from boot —
   * the DOM app's same rule), and the theme layer moves its own scene resolution.
   */
  applyQuality(tier: Tier): void {
    this.tier = tier;
    this.layout = computeLayout(this.viewW, this.viewH, tier.quality, this.viewDpr, tier.scale);
    const settings = this.save.settings;
    this.fx.applySettings({
      shake: settings.shake,
      flashes: settings.flashes,
      paddleFx: settings.paddleFx,
      glow: settings.glow,
      quality: tier.quality,
    });
    this.theme.setQuality(tier.quality);
  }

  /** The arena's CSS-px rect, for overlay drawing that anchors to the field (the cast cut-in). */
  arenaRect(): { ax: number; ay: number; aw: number; ah: number } {
    return { ax: this.layout.ax, ay: this.layout.ay, aw: this.layout.aw, ah: this.layout.ah };
  }

  /** Advances the simulation and renders one frame. `dt` in seconds, clamped by the caller. */
  frame(dt: number, timeSeconds: number): void {
    const world = this.session.world;
    // A doubled run fast-forwards the picture with the play, as the DOM frame loop does; the
    // session multiplies its own dt in (`Session.update`), so the two compose here.
    const speed = this.session.speedScale;
    const timeScale = this.fx.update(dt * speed, world);
    if (this.session.phase !== 'draft') this.session.update(dt * timeScale);
    // The theme follows the same slowed clock as the gameplay FX, after the world has moved.
    this.theme.update(themeDt(dt * speed, timeScale), world);
    // The music sequencer feeds off this; 'quiet' keeps it from ramping up mid-draft, and the
    // attract mode sits under the menu's own mix (the DOM `App.frame`'s rule).
    this.audio?.update(
      this.demo ? 'menu' : this.session.phase === 'draft' ? 'quiet' : 'play',
      world,
      this.demo,
    );
    this.render(timeSeconds);
  }

  /**
   * Draws the world as it stands, advancing nothing — the frozen scene under a pause, draft or
   * results screen (the DOM keeps the run's last frame behind those dialogs too).
   */
  render(timeSeconds: number): void {
    const world = this.session.world;

    const chapter = CHAPTERS[world.level.chapter] ?? CHAPTERS[0];
    const view = this.fx.camera.view(this.layout);
    this.fx.resolveView(view);
    // Dress the theme layer first: everything below asks it what is worn.
    this.theme.wear(this.wornThemes());
    this.theme.begin({
      width: this.layout.cssW,
      height: this.layout.cssH,
      scale: view.scale,
      ox: view.tx,
      oy: view.ty,
      ax: this.layout.ax,
      ay: this.layout.ay,
      aw: this.layout.aw,
      ah: this.layout.ah,
    });
    // A backdrop theme owns the frame's accent, and its scene takes the nebula's place. Its deep
    // colours fill the palette anyway: should the scene ever fail to draw, the stock sky that
    // stands in is at least the theme's own.
    const scene = this.theme.slots().bg;
    const skinned = scene ? null : this.bgSkin();
    const dressed = skinned ? applyBgSkin(chapter.bg, chapter.accent, skinned) : null;
    const palette = scene
      ? {
          a: scene.colors.depths[0],
          b: scene.colors.depths[1],
          c: scene.colors.depths[2],
          accent: scene.colors.accent,
        }
      : dressed
        ? { a: dressed.bg[0], b: dressed.bg[1], c: dressed.bg[2], accent: dressed.accent }
        : { a: chapter.bg[0], b: chapter.bg[1], c: chapter.bg[2], accent: chapter.accent };
    // The high quality step draws the scene at half resolution with full detail, every frame.
    const background: ThemeFrame | null =
      scene === null
        ? null
        : {
            id: scene.id,
            frag: scene.bg.frag,
            parallax: this.theme.drift,
            detail: 1,
            scale: 2,
            refresh: 1,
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
      timeSeconds,
      this.info,
      this.ballSkin(),
      this.paddleSkin(),
      this.theme.active ? this.theme : null,
      // A theme's background owns the frame around it and the colour of a plain bounce.
      scene?.colors.accent ?? null,
    );
    this.renderer.render({
      layout: this.layout,
      time: timeSeconds,
      palette,
      view,
      post: this.fx.post,
      info: this.info,
      theme: background,
    });
    // A fault the renderer swallowed (a theme scene or a boss atlas that would not compile)
    // stays invisible to the player; an automated run still has to see it.
    for (const fault of this.renderer.faults.slice(this.faultsSeen)) this.faults.push(fault);
    this.faultsSeen = this.renderer.faults.length;
  }

  /**
   * The themes the save's equips add up to, slot by slot — the DOM App's `wornThemes` without its
   * try-on (the mini-game shop has no preview). Each slot is read on its own, so the paddle, the
   * ball and the background may come from three different themes — or from none.
   */
  private wornThemes(): ThemeSlots {
    const econ = this.save.economy;
    const worn = (id: string | null, kind: 'paddle' | 'ball' | 'bg'): ThemeConfig | null => {
      if (!id || !econ.skins.includes(id)) return null;
      const part = themePart(id);
      return part && part.kind === kind ? THEMES.get(part.theme) : null;
    };
    // A themed paddle and ball are made of sprites. If their program would not compile on this
    // device, those two slots read as the stock look, while the background's scene — another
    // program — keeps drawing. A paddle missing its body would be worse than a plain one.
    const bare = this.renderer.spritesBroken;
    return {
      paddle: bare ? null : worn(econ.skinPaddle, 'paddle'),
      ball: bare ? null : worn(econ.skinBall, 'ball'),
      bg: worn(econ.skinBg, 'bg'),
    };
  }

  /** The equipped ball skin as a draw-time override, or null. A theme's ball wears its glow. */
  private ballSkin(): BallSkinOverride | null {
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
    const id = this.save.economy.skinBall;
    const def = isBallSkinId(id) && this.save.economy.skins.includes(id) ? SKIN_MAP[id] : null;
    return def && def.kind === 'ball' && 'colors' in def
      ? { glow: def.colors.glow, trail: def.colors.trail, core: def.colors.core }
      : null;
  }

  /** The equipped paddle skin as a draw-time override, or null. A theme's paddle draws itself. */
  private paddleSkin(): PaddleSkinOverride | null {
    const id = this.save.economy.skinPaddle;
    const def = isPaddleSkinId(id) && this.save.economy.skins.includes(id) ? SKIN_MAP[id] : null;
    return def && def.kind === 'paddle' && 'colors' in def
      ? { body: def.colors.body, glow: def.colors.glow }
      : null;
  }

  /** The equipped backdrop recolouring, or null for the chapters' own palettes (and a theme). */
  private bgSkin(): import('../render/skins').BgSkinDef | null {
    const id = this.save.economy.skinBg;
    const def = isBgSkinId(id) && this.save.economy.skins.includes(id) ? SKIN_MAP[id] : null;
    return def && def.kind === 'bg' && 'transform' in def ? def : null;
  }

  /** Maps a pointer's CSS x through the arena rect onto the paddle (same math as the DOM App). */
  pointer(clientX: number): void {
    const x = ((clientX - this.layout.ax) / (this.layout.aw / ARENA_W)) | 0;
    this.session.world.input.x = clamp(x, 0, ARENA_W);
  }

  /** Drops the pointer so an interrupted gesture cannot keep steering the paddle. */
  releasePointer(): void {
    this.session.world.input.x = null;
  }

  dispose(): void {
    for (const wire of [...this.wires, ...this.worldWires]) wire();
    this.wires.length = 0;
    this.worldWires.length = 0;
  }
}
