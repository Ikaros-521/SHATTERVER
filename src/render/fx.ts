import { formatNumber, TAU, clamp, hexToRgb, lerp, mixHex } from '../core/math';
import { AEGIS_Y, ARENA_H, ARENA_W, DANGER_Y, PADDLE_H, PADDLE_Y, WALL } from '../game/config';
import { CHIMERA_COLOR } from '../game/companionSkills';
import { TRICK_COLORS } from '../game/fusion';
import { RALLY_BLUE, RALLY_GOLD, RALLY_Y } from '../game/bossRally';
import type { WingTips } from '../game/character';
import { DEALT_COLORS, hitColor } from '../game/damageColors';
import type { Brick, PickupKind } from '../game/entities';
import type { BuffId } from '../game/buffs/defs';
import { buffColor } from '../game/buffs/present';
import { REACTIONS, type ReactionId } from '../game/levels/definitions';
import type { World, WorldEvents } from '../game/world';
import { Camera, type View } from './camera';
import type { QualityLevel } from './layout';
import {
  PK_LIGHT,
  PK_RING,
  PK_SHARD,
  PK_STREAK,
  ParticleSystem,
  type Particle,
  type SpawnOptions,
} from './particles';
import { createPost, type PostState } from './post';

export interface FxSettings {
  shake: boolean;
  flashes: boolean;
  /** The paddle's catch reaction: its squash and flash are drawn elsewhere; this is the light show. */
  paddleFx: boolean;
  /** The additive light blooms: flares here, halos and the bloom pass in the scene and post. */
  glow: boolean;
  quality: QualityLevel;
}

interface Beam {
  column?: boolean;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  life: number;
  maxLife: number;
  color: number;
}

interface Bolt {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  life: number;
  color: number;
  seed: number;
}

/** A damage number. Numbers spawned in merge mode pool with their neighbours, so a screen of chain reactions reads as growing totals. */
export interface Popup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  age: number;
  size: number;
  color: [number, number, number];
  text: string;
  value: number;
  crit: boolean;
  /** Corrosion and other fine-grain ticks keep a decimal: rounding them to "0" hides the mechanic. */
  precise: boolean;
  /**
   * Draw in this popup's own `color` instead of the scene's white. Attribute-coloured numbers
   * (corrosion's green, burn's ember, an execute's violet, a proc's teal, a zone's violet-blue)
   * set it; ordinary damage stays white.
   */
  tint: boolean;
}

/** A soft bloom of light that swells and fades. World space, additive. */
export interface Flare {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
  color: [number, number, number];
  intensity: number;
}

interface Shock {
  x: number;
  y: number;
  radius: number;
  speed: number;
  strength: number;
  life: number;
}

interface Trail {
  xs: Float32Array;
  ys: Float32Array;
  /** Index of the newest sample. */
  head: number;
  count: number;
  dist: number;
  seen: boolean;
}

const TRAIL_LENGTH = 14;
/** World units of travel between trail samples: close enough that the tail reads as a continuous streak. */
const TRAIL_SPACING = 5;
const MAX_POPUPS = 150;

/**
 * The DoT numbers wear their statuses' attribute colours, read from the same places the effects
 * wear them: corrosion takes the venom blast's green from the reactions table, burn the brick
 * shader's ember tint — a burning tick and a corroding tick never share a hue.
 */
const CORROSION_COLOR = REACTIONS.find((r) => r.id === 'venom')?.color ?? 0x8dff5a;
const BURN_COLOR = 0xff6b14;
/** Procs and zones wear the dealt table's hues, the same ones the run report and legend name. */
const PROC_COLOR = DEALT_COLORS.secondary;
const AREA_COLOR = DEALT_COLORS.area;

/** Corrosion ticks read with a decimal — "0.4" is the mechanic working, "0" is it vanishing. */
const formatCorrode = (v: number): string => (Math.abs(v) < 10 ? v.toFixed(1) : formatNumber(v));
const MAX_BEAMS = 28;
const MAX_BOLTS = 64;
const SHOCK_LIFE = 0.55;
/** Explosions per frame that get their own light, ring and shockwave before the rest fall back to sparks. */
const EXPLOSIONS_PER_FRAME = 3;
const BASE_ABERRATION = 0.7;

export function particleCapacity(quality: QualityLevel): number {
  return quality === 'low' ? 6000 : quality === 'medium' ? 14000 : 26000;
}

/** The bloom pass's strength: the quality's dial, taken to zero when the glow effects are off. */
function bloomOf(settings: FxSettings): number {
  if (!settings.glow) return 0;
  return settings.quality === 'low' ? 0.8 : 1;
}

const rand = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);
/** A colour the lighter, for what flies off it: mixed most of the way to white. */
const lightOf = (color: number): number => mixHex(color, 0xffffff, 0.55);

function swapRemove<T>(items: T[], index: number): void {
  items[index] = items[items.length - 1] as T;
  items.pop();
}

/**
 * The feel director.
 *
 * It subscribes to a world's events and turns each one into particles, camera work and
 * post-processing. Every "juice" number lives here, in one place, so the feel can be tuned
 * without touching rules.
 *
 * It also protects itself: when hundreds of things happen in one frame it folds damage numbers
 * into their neighbours and scales emission down, so a fully stacked build stays smooth instead
 * of melting the frame budget.
 */
export class Fx {
  particles: ParticleSystem;
  readonly camera = new Camera();
  readonly post: PostState;

  readonly beams: Beam[] = [];
  readonly bolts: Bolt[] = [];
  readonly popups: Popup[] = [];
  readonly flares: Flare[] = [];
  /** 0..1: how overloaded recent frames were. Drives adaptive emission. */
  load = 0;
  /** Palette accent of the current chapter, for feedback that has no colour of its own. */
  accent = 0x27e0ff;

  private settings: FxSettings;
  private readonly shocks: Shock[] = [];
  private readonly trails = new Map<number, Trail>();
  private readonly trailScratch = new Float32Array(TRAIL_LENGTH * 2);
  private readonly lens = { x: 0, y: 0, r: 0, strength: 0 };
  private world: World | null = null;
  private frameEvents = 0;
  /** Explosions still allowed full visuals this frame. */
  private explosionAllowance = EXPLOSIONS_PER_FRAME;
  private lastNova = -10;
  private time = 0;
  /**
   * Catch visuals spend this budget, which halves on every catch and refills over time. A lone
   * catch lands at full size; a steady rain of catches keeps only a small glint, so the paddle
   * stays visible in builds with many balls in flight.
   */
  private paddleBudget = 1;

  constructor(capacity: number, settings: FxSettings) {
    this.particles = new ParticleSystem(capacity);
    this.settings = settings;
    this.camera.shakeScale = settings.shake ? 1 : 0;
    this.post = createPost(settings.quality);
    this.post.bloom = bloomOf(settings);
  }

  /** The additive light blooms (flares, halos, the bloom pass) are on. */
  get glowOn(): boolean {
    return this.settings.glow;
  }

  /** The paddle's catch reaction — its light show here, its squash in the draw layer — is on. */
  get paddleFxOn(): boolean {
    return this.settings.paddleFx;
  }

  /** Current emission multiplier: 1 when calm, down to about 0.15 when the screen is saturated. */
  quality(): number {
    const pool = this.particles.alive / this.particles.capacity;
    const poolPressure = clamp((pool - 0.55) / 0.4, 0, 1);
    // `load` adapts over several frames; the event count thins the tail of a single huge frame immediately.
    const instant = clamp(1.2 - this.frameEvents / 50, 0.15, 1);
    return Math.max(0.12, (1 - 0.75 * this.load) * (1 - 0.6 * poolPressure) * instant);
  }

  applySettings(settings: FxSettings): void {
    this.settings = settings;
    this.camera.shakeScale = settings.shake ? 1 : 0;
    this.post.bloom = bloomOf(settings);
    // The pool's size is fixed at allocation, so a quality change swaps in a new one.
    const capacity = particleCapacity(settings.quality);
    if (capacity !== this.particles.capacity) this.particles = new ParticleSystem(capacity);
  }

  /** Wires a world's events to the effects. Returns a function that unwires them. */
  attach(world: World): () => void {
    this.world = world;
    this.trails.clear();
    const on = <K extends keyof WorldEvents>(type: K, fn: (event: WorldEvents[K]) => void): (() => void) =>
      world.events.on(type, fn);
    const off = [
      on('hit', (e) => this.onHit(e)),
      on('kill', (e) => this.onKill(e.brick, e.big)),
      on('explode', (e) => this.onExplode(e.x, e.y, e.radius, e.color, e.kind, e.blocked)),
      on('bounce', (e) => this.onBounce(e.x, e.y)),
      on('paddle', (e) => this.onPaddle(e.x, e.perfect)),
      on('driveCast', ({ x, y, color }) => {
        if (!this.settings.paddleFx) return;
        this.ring(x, y, 12, 62, color, 0.8, 0.28);
        this.sparks(x, y, 8, color, 210, 0.3);
      }),
      on('rallyBlock', ({ x, blue, complete }) => {
        if (!this.settings.paddleFx) return;
        const tint = blue ? RALLY_BLUE : RALLY_GOLD;
        this.ring(x, RALLY_Y, 18, complete ? 92 : 53, tint, 0.93, 0.34);
        this.sparks(x, RALLY_Y, complete ? 14 : 7, tint, 310, 0.38);
      }),
      on('trickReady', (e) => {
        if (this.settings.paddleFx) this.ring(e.x, e.y, 62, 12, 0xffd267, 0.86, 0.38);
      }),
      on('trick', (e) => {
        if (!this.settings.paddleFx) return;
        this.camera.shake(0.18);
        this.camera.slowmo(0.52, 0.2);
        this.ring(e.x, e.y, 14, 128, TRICK_COLORS[e.kind], 0.94, 0.4);
        this.ring(e.x, e.y, 6, 72, 0xffffff, 0.7, 0.26);
      }),
      on('miss', (e) => this.onMiss(e.x, e.child)),
      // A ball being unmade: a collapsing violet ring with a short inward snap.
      on('ballVoided', (e) => {
        this.ring(e.x, e.y, 26, 4, 0xa64dff, 1, 0.4);
        this.sparks(e.x, e.y, 10, 0xa64dff, 200, 0.4);
      }),
      // Her fight: a falling part throws pink debris and a ring; a phase turn lands a double
      // shockwave on her; a part cracking flashes sparks at the plate.
      // In the colour of whoever she is.
      on('characterPart', (e) => {
        if (e.state === 'destroyed') {
          this.ring(e.x, e.y, 30, 4, e.color, 1, 0.4);
          this.sparks(e.x, e.y, 14, e.color, 260, 0.55);
          this.sparks(e.x, e.y, 8, lightOf(e.color), 180, 0.7);
        } else {
          this.sparks(e.x, e.y, 6, lightOf(e.color), 200, 0.4);
        }
      }),
      on('character', (e) => {
        // Her fall is a marquee moment: the lattice boss's own send-off, tuned to her colour and
        // a beat gentler — the wall's cascade goes with it, she leaves the field standing.
        if (e.kind === 'line' && e.moment === 'defeated') {
          this.frameEvents += 3;
          this.camera.slowmo(0.12, 1.4);
          this.camera.shake(0.9);
          this.camera.punch(0.07);
          this.flashScreen(0xffffff, 0.5);
          this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.8);
          this.shock(e.x, e.y, 700, 1.2);
          this.ring(e.x, e.y, 30, 200, e.color, 1, 0.6);
          this.sparks(e.x, e.y, 22, e.color, 360, 0.7);
          this.sparks(e.x, e.y, 10, lightOf(e.color), 240, 0.9);
          return;
        }
        if (e.kind !== 'phase') return;
        this.ring(e.x, e.y, 46, 5, e.color, 1, 0.5);
        this.ring(e.x, e.y, 30, 3.4, lightOf(e.color), 0.9, 0.4);
        this.sparks(e.x, e.y, 12, e.color, 300, 0.5);
      }),
      on('hurt', (e) => this.onHurt(e)),
      on('pickup', (e) => this.onPickup(e.x, e.y, e.kind)),
      on('bolt', (e) => this.onBolt(e.x0, e.y0, e.x1, e.y1, e.color)),
      on('laser', (e) => this.onLaser(e.x0, e.y0, e.x1, e.y1, e.color, e.width)),
      on('companion', (e) => this.flare(e.x, e.y, e.boosted ? 16 : 10, 60, e.color, 0.16, 2.4)),
      on('beam', (e) =>
        e.form === 'lance'
          ? this.onLance(e.x, e.color, e.blocked ?? false, e.tips)
          : this.onBeam(e.x, e.color, e.blocked, e.padding),
      ),
      on('plunge', (e) => this.onPlunge(e.x, e.y, e.width, e.depth, e.moment, e.color)),
      // Pallas: pale-cyan hexagon panels assembling in, a face spent where the blow landed, and
      // the whole either shattering spent or loosening away on its own clock.
      on('ward', (e) => {
        // The feel follows whoever owns the ward: the dome is cyan, the cube its own
        // clockwork blue — the palette read off the fighter standing. The player's wall is
        // whichever of the two was thrown for him (`companionSkills.ts`): 日和's clockwork
        // blue, or 伊卡洛斯's pale-cyan panels.
        const player = e.side === 'player';
        const cube = player ? e.look !== 'hexa' : this.world?.character?.def.ward?.shape === 'cube';
        const main = cube ? 0x384bdf : 0x4dd8ff;
        const lite = cube ? 0x93a5ff : 0x9be8ff;
        const hot = cube ? 0xdde4ff : 0xd6f4ff;
        const k = player ? 0.6 : 1;
        if (e.kind === 'raise') {
          this.camera.shake(0.08 * k);
          this.ring(e.x, e.y, 60 * k, 150 * k, main, 0.7, 0.5);
          this.ring(e.x, e.y, 20 * k, 220 * k, lite, 0.5, 0.65);
          this.sparks(e.x, e.y, 10, lite, 140 * k, 0.6);
        } else if (e.kind === 'absorb') {
          this.sparks(e.x, e.y, 7, lite, 220, 0.35, 1.6);
          this.ring(e.x, e.y, 4, 34, lite, 0.8, 0.28);
        } else if (e.kind === 'break') {
          this.ring(e.x, e.y, 16 * k, 120 * k, main, 1, 0.55);
          this.ring(e.x, e.y, 8 * k, 220 * k, lite, 0.7, 0.7);
          this.sparks(e.x, e.y, 16, main, 300, 0.6);
          this.sparks(e.x, e.y, 8, hot, 200, 0.85);
        } else {
          this.ring(e.x, e.y, 40 * k, 100 * k, main, 0.45, 0.7);
          this.sparks(e.x, e.y, 6, main, 90, 0.8);
        }
      }),
      // 卡奥斯's chimera for the player (`companionSkills.ts`): the bloom is a ring of embers
      // breaking over where the fireball hung, and while it burns every beat's strike is a small
      // ring where the blow landed. Going out, it sinks back into the ground it found.
      on('chimera', (e) => {
        if (e.kind === 'bloom') {
          this.frameEvents += 2;
          this.camera.shake(0.12);
          this.ring(e.x, e.y, 10, e.r, e.color, 0.8, 0.5);
          this.ring(e.x, e.y, 6, e.r * 0.6, CHIMERA_COLOR, 0.9, 0.4);
          this.sparks(e.x, e.y, 14, CHIMERA_COLOR, 260, 0.5);
          this.sparks(e.x, e.y, 8, 0xffd9a8, 180, 0.7);
          return;
        }
        this.ring(e.x, e.y, e.r * 0.5, e.r * 0.7, e.color, 0.4, 0.6);
        this.sparks(e.x, e.y, 6, CHIMERA_COLOR, 90, 0.6);
      }),
      // 妮姆芙's domain for the player (`companionSkills.ts`): a row of beads coming up along the
      // line as it opens and sinking back into it as it closes, and — the thing to watch — a shot
      // turning where it stands: a small ring and a few sparks in the colour it has become.
      on('hack', (e) => {
        if (e.kind === 'take') {
          this.frameEvents++;
          this.ring(e.x, e.y, 3, 28, e.color, 0.9, 0.24);
          this.sparks(e.x, e.y, 5, e.color, 210, 0.3);
          return;
        }
        const opening = e.kind === 'open';
        for (let i = 0; i < 11; i++) {
          const x = WALL + ((ARENA_W - 2 * WALL) * (i + 0.5)) / 11;
          this.flare(x, e.y, opening ? 8 : 26, opening ? 34 : 5, e.color, 0.2, opening ? 1.6 : 1);
        }
      }),
      // A wind rose where it was told of: a breath across the whole field, felt more than seen.
      on('gale', () => this.camera.shake(0.05)),
      // Her clock turned back: the picture she was showing undone, and some of her with it.
      on('rewind', (e) => {
        if (e.soft) {
          // Turned back for the player (`companionSkills.ts`'s rewind): the same turn of the wheel
          // for a breath of it — the shield coming back is the thing to watch, not the screen.
          this.frameEvents++;
          this.camera.slowmo(0.55, 0.4);
          this.camera.shake(0.08);
          this.flashScreen(0xdff4ff, 0.12);
          this.ring(e.x, e.y, 18, 110, e.color, 0.8, 0.45);
          this.ring(e.x, e.y, 10, 170, 0xeaffff, 0.6, 0.6);
          this.sparks(e.x, e.y, 10, e.color, 170, 0.5);
          return;
        }
        this.frameEvents += 2;
        this.camera.slowmo(0.3, 1.1);
        this.camera.shake(0.4);
        this.flashScreen(0xdff4ff, 0.35);
        this.ring(e.x, e.y, 40, 190, e.color, 0.9, 0.7);
        this.ring(e.x, e.y, 22, 320, 0xeaffff, 0.7, 0.9);
        this.sparks(e.x, e.y, 18, e.color, 260, 0.6);
        this.shock(e.x, e.y, 420, 0.8);
      }),
      on('hole', (e) => this.onHole(e.hole.x, e.hole.y, e.hole.r, e.phase)),
      on('freeze', (e) => this.sparks(e.x, e.y, 5, 0x9be8ff, 180, 0.35)),
      on('reaction', (e) => this.onReaction(e.id, e.x, e.y, e.first)),
      on('comboTier', () => this.onComboTier()),
      on('overdrive', (phase) => this.onOverdrive(phase)),
      on('timeStop', (phase) => this.onTimeStop(phase)),
      on('boss', (e) => this.onBoss(e.phase)),
      on('summon', () => this.camera.shake(0.12)),
      on('shoot', (e) => this.flare(e.x, e.y, 6, 26, 0xff4df0, 0.1, 2)),
      on('bulletPop', (e) => this.onBulletPop(e.x, e.y, e.blocked, e.perfect)),
      // 机关砖: a ride leaves sparks at the mouth and a ring where the ball arrives; a spent
      // shield clangs a small steel ring; a pierce trails white where the ball passed through.
      on('portal', (e) => {
        this.sparks(e.x, e.y, 6, 0x8f7dff, 240, 0.3);
        this.ring(e.twin.x, e.twin.y, 6, 40, 0x8f7dff, 0.7, 0.25);
      }),
      on('shieldHit', (e) => this.ring(e.x, e.y, 4, 30, 0xcfd8e6, 0.7, 0.2)),
      on('pierce', (e) => this.sparks(e.x, e.y, 4, 0xffffff, 200, 0.25)),
      on('breach', (e) => this.onBreach(e.brick.x)),
      on('launch', () => this.onLaunch()),
      on('clear', () => this.onClear()),
      on('dead', () => this.onDead()),
      on('split', (e) => this.ring(e.x, e.y, 8, 46, 0x4dd8ff, 0.8)),
      // 「弹反协议」: the shot leaves as a seeker — the ring reads "sent back", not "eaten".
      on('parry', (e) => {
        this.ring(e.x, e.y, 6, 40, 0x7dffe0, 0.9, 0.25);
        this.sparks(e.x, e.y, 6, 0x7dffe0, 240, 0.4);
      }),
      on('echo', (e) => this.sparks(e.x, e.y, 3, 0xb06bff, 200, 0.3)),
      // Temporary buffs: a capsule's birth, its arrival, and the quiet moment it runs out.
      on('capsule', (e) => this.onCapsule(e.x, e.y, e.id)),
      on('capsuleLost', (e) => this.onCapsuleLost(e.x)),
      on('buff', (e) => this.onBuff(e.x, e.id, e.twin)),
      on('buffEnd', (e) => this.onBuffEnd(e.id)),
      on('aegis', (e) => {
        this.frameEvents++;
        this.sparks(e.x, AEGIS_Y, 8, 0x6dffa8, 260, 0.3, 2.2);
        this.ring(e.x, AEGIS_Y, 6, 46, 0x6dffa8, 0.8, 0.22);
      }),
      on('dodge', () => this.onDodge()),
      on('strike', (e) => this.onStrike(e.x, e.y)),
      on('floorBounce', (e) => this.onFloorBounce(e.x)),
    ];
    return () => {
      for (const fn of off) fn();
      if (this.world === world) this.world = null;
    };
  }

  // ───────────────────────────── particle recipes ─────────────────────────────

  private spawn(
    kind: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    color: number,
    o: SpawnOptions,
  ): Particle | null {
    const [r, g, b] = hexToRgb(color);
    return this.particles.spawn(kind, x, y, vx, vy, life, r, g, b, o);
  }

  /** Points of light thrown outwards. The bread and butter of impact feedback. */
  sparks(
    x: number,
    y: number,
    count: number,
    color: number,
    speed: number,
    life = 0.45,
    intensity = 2,
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = rand(0, TAU);
      const v = speed * rand(0.35, 1);
      this.spawn(PK_STREAK, x, y, Math.cos(angle) * v, Math.sin(angle) * v, life * rand(0.6, 1.1), color, {
        size: rand(2.2, 4.2),
        sizeEnd: 0.4,
        drag: 3.6,
        intensity: intensity * 0.72,
      });
    }
  }

  /** Solid fragments of a destroyed brick: tumbling and falling. */
  private shards(brick: Brick): void {
    const count = Math.round(clamp(5 + (brick.w * brick.h) / 420, 5, 14) * this.quality());
    const [r, g, b] = hexToRgb(brick.color);
    for (let i = 0; i < count; i++) {
      const shade = rand(0.75, 1.15);
      this.particles.spawn(
        PK_SHARD,
        brick.x + rand(-brick.w / 2, brick.w / 2),
        brick.y + rand(-brick.h / 2, brick.h / 2),
        rand(-300, 300),
        rand(-380, -40),
        rand(0.6, 1.15),
        r * shade,
        g * shade,
        b * shade,
        { size: rand(6, 13), rot: rand(0, TAU), rotV: rand(-11, 11), grav: 980, drag: 0.6 },
      );
    }
  }

  /** A circle that expands from `r0` to `r1` and fades. */
  ring(x: number, y: number, r0: number, r1: number, color: number, alpha = 1, life = 0.32): void {
    this.spawn(PK_RING, x, y, 0, 0, life, color, { size: r0, sizeEnd: r1, alpha });
  }

  flare(x: number, y: number, r0: number, r1: number, color: number, life = 0.16, intensity = 1.6): void {
    if (!this.settings.glow) return;
    const [r, g, b] = hexToRgb(color);
    if (this.flares.length >= 64) this.flares.shift();
    this.flares.push({ x, y, r0, r1, life, maxLife: life, color: [r, g, b], intensity });
  }

  // ───────────────────────────── screen-space effects ─────────────────────────────

  /** A refraction ring that travels outwards through the finished image. Coordinates are in world space. */
  shock(x: number, y: number, radius: number, strength: number): void {
    if (this.shocks.length >= 4) this.shocks.shift();
    this.shocks.push({ x, y, radius: 10, speed: radius * 2.6, strength, life: SHOCK_LIFE });
  }

  flashScreen(color: number, amount: number): void {
    if (!this.settings.flashes) amount *= 0.25;
    const flash = this.post.flash;
    const [r, g, b] = hexToRgb(color);
    flash[0] = r;
    flash[1] = g;
    flash[2] = b;
    flash[3] = Math.max(flash[3], amount);
  }

  /** Colour-washes the screen border: danger states and big hits. */
  flashEdge(color: number, amount: number): void {
    if (!this.settings.flashes) amount *= 0.25;
    const edge = this.post.edge;
    const [r, g, b] = hexToRgb(color);
    edge[0] = r;
    edge[1] = g;
    edge[2] = b;
    edge[3] = Math.max(edge[3], amount);
  }

  // ───────────────────────────── event → effect ─────────────────────────────

  private onHit(e: WorldEvents['hit']): void {
    this.frameEvents++;
    // A hit on a character boss's part carries no brick: the event names the colour instead.
    const color = e.color ?? e.brick?.color ?? 0xffffff;

    if (e.source === 'dot') {
      // Corrosion is percentage damage — the quietest currency in the build, and the one a player
      // can least afford to doubt. Its share of a tick always reads on her parts and boss bricks
      // (few targets, and the fight's whole question), and on the wall often enough to follow
      // without flooding. Burn-only ticks keep their sparse sampling, in the ember hue.
      if (e.poison !== undefined && e.poison > 0) {
        const onBoss = !e.brick || e.brick.boss;
        if (onBoss || (this.popups.length < 60 && Math.random() < 0.35)) {
          this.popup(e.x, e.y, e.poison, CORROSION_COLOR, 17, false, true, true, true);
        }
        // A tick that carried both ailments reads both: the burn's share keeps its ember hue,
        // beside the corrosion's green — one mixed number would hide half the mechanic.
        const burned = e.dmg - e.poison;
        if (burned > 0 && Math.random() < 0.08) {
          this.popup(e.x, e.y, burned, BURN_COLOR, 15, false, true, false, true);
        }
        return;
      }
      if (Math.random() < 0.08) this.popup(e.x, e.y, e.dmg, BURN_COLOR, 15, false, true, false, true);
      return;
    }
    if (e.source === 'ball') {
      const crit = e.crit;
      const pop = crit ? 0xffd24a : e.execute ? 0xd9a6ff : 0xffffff;
      if (crit || this.popups.length < 90 || Math.random() < 0.3) {
        this.popup(e.x, e.y, e.dmg, pop, crit ? 40 : e.execute ? 32 : 26, crit, false, false, !crit);
      }
      this.sparks(e.x, e.y, crit ? 10 : 4, crit ? 0xffd24a : color, crit ? 420 : 260, 0.4, crit ? 3 : 2);
      this.camera.shake(crit ? 0.03 : 0.012);
      return;
    }
    // Procs and zones wear their own hues now, the way the attribute ticks do: a build's
    // explosions, lightning, lasers and shards read teal, its lingering ground reads violet-blue
    // — what the player did and what the build did on its own tell apart at a glance.
    const proc = e.source === 'secondary';
    if (Math.random() < (proc ? 0.34 : 0.1) * this.quality()) {
      this.popup(e.x, e.y, e.dmg, proc ? PROC_COLOR : AREA_COLOR, 17, false, true, false, true);
    }
    if (proc) this.sparks(e.x, e.y, 2, color, 180, 0.3, 1.6);
  }

  private onKill(brick: Brick, big: boolean): void {
    this.frameEvents++;
    const q = this.quality();
    this.shards(brick);
    this.sparks(brick.x, brick.y, Math.round((big ? 22 : 9) * q), brick.color, big ? 520 : 320, 0.5, 2.4);
    this.flare(
      brick.x,
      brick.y,
      34 + brick.tier * 2,
      14 + brick.tier,
      brick.color,
      big ? 0.24 : 0.13,
      big ? 2.2 : 1.5,
    );
    if (big) {
      this.ring(brick.x, brick.y, 14, 150, brick.color, 1, 0.36);
      this.shock(brick.x, brick.y, 190, 0.55);
      this.camera.punch(0.014);
    }
    this.camera.shake(big ? 0.24 : 0.04 + Math.min(brick.tier, 4) * 0.012);
    this.camera.stop(big ? 0.075 : brick.tier >= 2.2 ? 0.034 : 0.017);
  }

  private onExplode(
    x: number,
    y: number,
    radius: number,
    color: number,
    kind: WorldEvents['explode']['kind'],
    blocked = false,
  ): void {
    this.frameEvents += 3;
    const nova = kind === 'nova';
    const lingering = kind === 'ice' || kind === 'hole';
    const q = this.quality();
    // A supernova's reach covers the arena, which is the point; its light is capped so the screen is
    // lit by the blast rather than replaced by it.
    const reach = Math.min(radius, 560);

    this.sparks(x, y, Math.round((nova ? 44 : 18) * q), color, reach * 2.2, 0.55, 2.2);

    // The first few blasts in a frame get the full light show. A chain reaction that follows in the
    // same frame reads through its sparks alone: stacked flares would only white the screen out.
    if (this.explosionAllowance <= 0) {
      this.camera.shake(0.05);
      return;
    }
    this.explosionAllowance--;

    // Apollo's blast is the one explosion the player is meant to read as a reward: it empties
    // the sky about the paddle, so its ring is drawn wider and slower than any other — a violet
    // wave the eye catches after the arrow is already gone. The white core is kept thin on
    // purpose: a wide white ring over the violet one reads as a plain flash, and the colour is
    // half of what tells this blast from every other.
    if (kind === 'arrow') {
      // A violet bloom about the point of contact, with only a breath of white at its heart:
      // white reads as a plain flash, and the colour is half of what tells this blast apart.
      this.flare(x, y, reach * 0.1, reach * 0.34, 0xffffff, 0.05, 1.1);
      this.flare(x, y, reach * 0.45, reach * 1.35, color, 0.5, 1.6);
      // The main wave lands exactly on the blast's own reach: the circle drawn is the circle burnt.
      this.ring(x, y, reach * 0.12, reach * 1.0, color, 1, 0.68);
      // A hot inner wave, for the burn itself — never smaller than its own breadth, or it reads
      // as a white disc instead of a ring.
      this.ring(x, y, reach * 0.16, reach * 0.62, 0xe9d8ff, 0.45, 0.3);
      // Two waves beyond it, for the bloom — the clearing is bounded by the first.
      this.ring(x, y, reach * 0.18, reach * 1.22, color, 0.6, 0.95);
      this.ring(x, y, reach * 0.28, reach * 1.55, color, 0.26, 1.4);
      // Streaks thrown out along the spokes, every other one leaning off its own radius, so the
      // wave reads as a sweep rather than a starburst.
      const spokes = 26;
      for (let i = 0; i < spokes; i++) {
        const base = (i / spokes) * TAU + rand(-0.04, 0.04);
        const spin = i % 2 === 0 ? 0.22 : -0.22;
        const speed = reach * rand(2.2, 3.4);
        this.spawn(
          PK_STREAK,
          x,
          y,
          Math.cos(base + spin) * speed,
          Math.sin(base + spin) * speed,
          rand(0.45, 0.7),
          i % 3 === 0 ? lightOf(color) : color,
          { size: rand(3.6, 6.5), sizeEnd: 0.4, drag: 2.2, intensity: 3 },
        );
      }
      // A slow fall of embers for the afterglow, so the blast is still being read after the rings go.
      for (let i = 0; i < Math.round(20 * q); i++) {
        const angle = rand(0, TAU);
        const speed = reach * rand(0.5, 1.1);
        this.spawn(
          PK_LIGHT,
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - 40,
          rand(0.5, 0.9),
          0xf1e6ff,
          {
            size: rand(4, 8),
            sizeEnd: 0.5,
            drag: 1.6,
            intensity: 1.8,
          },
        );
      }
      this.sparks(x, y, Math.round(26 * q), color, reach * 2.1, 0.6, 2.2);
      this.shock(x, y, reach * 1.6, 0.6);
      this.flashScreen(color, 0.08);
      this.camera.shake(0.3);
      this.camera.punch(0.024);
      this.camera.stop(0.055);
      this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.18);
      this.post.aberration = Math.max(this.post.aberration, 2.6);
      return;
    }

    // Her great fireball, gone off (`World.burstBall`) — always where it was stopped, and the
    // paddle decides which of two things it is. Held, it is the catch that was worth making: a
    // violet bloom about the paddle and the pale shell of the ball thrown off it as plates, and
    // no flash of the screen — the paddle stopped this. Come down on the paddle's line, it is
    // the heaviest thing she throws: the bloom, a violet wave out to the whole reach of the burst
    // — the circle drawn is the circle that burns — and the screen held for a beat.
    if (kind === 'inferno') {
      const pale = 0xe9dcff;
      // The shell: pale plates off the ball — further, and to every side, when the ground broke it.
      const plates = Math.round((blocked ? 12 : 22) * q);
      for (let i = 0; i < plates; i++) {
        const angle = blocked ? rand(-Math.PI, 0.15) : rand(0, TAU);
        const speed = reach * rand(0.7, blocked ? 1.5 : 2.1);
        this.spawn(
          PK_SHARD,
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          rand(0.6, 1.1),
          i % 3 === 0 ? 0xffffff : pale,
          {
            size: rand(5, blocked ? 9 : 12),
            rot: rand(0, TAU),
            rotV: rand(-11, 11),
            grav: blocked ? 520 : 420,
            drag: 1.4,
          },
        );
      }
      if (blocked) {
        this.flare(x, y, reach * 0.12, reach * 0.72, 0xffffff, 0.1, 1);
        this.flare(x, y, reach * 0.22, reach * 1.1, color, 0.5, 1.3);
        this.ring(x, y, reach * 0.1, reach * 0.92, color, 0.9, 0.5);
        this.ring(x, y, reach * 0.14, reach * 0.5, pale, 0.6, 0.28);
        this.sparks(x, y, Math.round(16 * q), lightOf(color), reach * 1.5, 0.5, 2.2);
        this.shock(x, y, reach * 1.2, 0.5);
        this.camera.shake(0.16);
        this.camera.punch(0.012);
        return;
      }
      this.flare(x, y, reach * 0.16, reach * 0.95, 0xffffff, 0.16, 1.2);
      this.flare(x, y, reach * 0.3, reach * 1.5, color, 0.5, 1.7);
      // The main wave lands exactly on the burst's own reach.
      this.ring(x, y, reach * 0.14, reach * 1.0, color, 1, 0.62);
      this.ring(x, y, reach * 0.2, reach * 1.35, color, 0.55, 0.95);
      this.ring(x, y, reach * 0.1, reach * 0.7, pale, 0.5, 0.3);
      // Lightning off the burst: streaks along the spokes, every other one leaning off its own
      // radius, so the wave reads as a sweep and not a starburst.
      const spokes = 26;
      for (let i = 0; i < spokes; i++) {
        const base = (i / spokes) * TAU + rand(-0.04, 0.04);
        const spin = i % 2 === 0 ? 0.22 : -0.22;
        const speed = reach * rand(2.0, 3.2);
        this.spawn(
          PK_STREAK,
          x,
          y,
          Math.cos(base + spin) * speed,
          Math.sin(base + spin) * speed,
          rand(0.45, 0.7),
          i % 3 === 0 ? 0xffffff : 0xff7bff,
          { size: rand(3.2, 6), sizeEnd: 0.4, drag: 2.2, intensity: 3 },
        );
      }
      this.sparks(x, y, Math.round(26 * q), color, reach * 2.0, 0.6, 2.2);
      this.shock(x, y, reach * 1.7, 0.8);
      this.flashScreen(color, 0.14);
      this.camera.shake(0.34);
      this.camera.punch(0.026);
      this.camera.stop(0.055);
      this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.2);
      this.post.aberration = Math.max(this.post.aberration, 2.8);
      return;
    }

    this.flare(x, y, reach * 0.3, reach * 0.95, color, nova ? 0.3 : 0.18, nova ? 1.35 : 1.1);
    this.ring(x, y, reach * 0.25, reach * 1.15, color, nova ? 0.8 : 1, lingering ? 0.5 : 0.34);
    this.ring(x, y, reach * 0.1, reach * 0.8, 0xffffff, 0.6, 0.22);
    this.sparks(x, y, Math.round((nova ? 14 : 6) * q), 0xffffff, reach * 1.8, 0.35, 2.4);
    this.shock(x, y, reach * 1.5, nova ? 0.7 : 0.4);

    this.camera.shake(clamp(reach / 520, 0.1, 0.42) * (nova ? 1.3 : 1));
    this.camera.punch(nova ? 0.03 : 0.01);
    this.camera.stop(nova ? 0.07 : 0.03);

    // Screen-wide flourishes are rate-limited: ten supernovas in one frame should feel like one huge one.
    if (nova && this.time - this.lastNova > 0.35) {
      this.lastNova = this.time;
      this.flashScreen(color, 0.2);
      this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.32);
      this.post.aberration = Math.max(this.post.aberration, 3.5);
    }
  }

  private onBounce(x: number, y: number): void {
    this.frameEvents++;
    const q = this.quality();
    if (Math.random() < q) this.ring(x, y, 3, 15, this.accent, 0.55, 0.18);
    if (Math.random() < 0.5 * q) this.sparks(x, y, 2, this.accent, 150, 0.25, 1.5);
  }

  private onPaddle(x: number, perfect: boolean): void {
    this.frameEvents++;
    const y = PADDLE_Y - PADDLE_H / 2;
    // With the catch effects off the catch says nothing — except a perfect, which is the
    // mechanic's own callout and keeps one quiet ring, with no camera work at all.
    if (!this.settings.paddleFx) {
      if (perfect) this.ring(x, y, 12, 64, 0x7dffe0, 0.8, 0.3);
      return;
    }
    const color = perfect ? 0x7dffe0 : this.accent;
    // Perfect catches keep a higher floor — they are the mechanic's own callout and must stay
    // readable even when the screen is raining balls.
    const s = perfect ? Math.max(0.55, this.paddleBudget) : this.paddleBudget;
    this.paddleBudget = Math.max(0.16, this.paddleBudget * 0.5);
    this.ring(x, y, 12, perfect ? 128 : 54, color, (perfect ? 1 : 0.7) * s, perfect ? 0.4 : 0.24);
    if (s > 0.3) this.flare(x, y, 16, perfect ? 58 : 42, color, 0.12, 1.4 * s);
    this.sparks(x, y, Math.round((perfect ? 12 : 5) * this.quality() * s), color, 340, 0.36, 2);
    this.camera.shake((perfect ? 0.07 : 0.03) * s);
    if (perfect) {
      this.camera.punch(0.012);
      this.camera.stop(0.04);
    }
  }

  private onMiss(x: number, child: boolean): void {
    this.frameEvents++;
    if (child) return;
    this.sparks(x, ARENA_H - 8, 5, 0xff3d5a, 220, 0.3, 1.4);
    this.flashEdge(0xff2a4a, 0.2);
  }

  private onHurt(e: WorldEvents['hurt']): void {
    this.frameEvents += 4;
    this.flashScreen(0xff1f3d, 0.3);
    this.flashEdge(0xff1f3d, 1);
    this.camera.shake(0.8);
    this.camera.stop(0.11);
    this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.55);
    this.post.aberration = Math.max(this.post.aberration, 8);
    this.post.glitch = Math.max(this.post.glitch, 0.5);
    // What the loss was, said where it was felt: the count rises over the paddle in the source's
    // colour, and rapid losses from the same source pool into one growing figure.
    const x = this.world?.paddle.x ?? ARENA_W / 2;
    this.popup(x, PADDLE_Y - PADDLE_H - 26, -e.amount, hitColor(e.kind), 22, false, true, false, true);
  }

  private onPickup(x: number, y: number, kind: PickupKind): void {
    this.frameEvents++;
    // A capsule's own arrival gets its full welcome in `onBuff`; this is only the collecting tick.
    const color = kind === 'heart' ? 0xff5c8a : kind === 'buff' ? 0xffffff : 0xffd23c;
    for (let i = 0; i < 5; i++) {
      this.spawn(
        PK_LIGHT,
        x + rand(-8, 8),
        y + rand(-6, 6),
        rand(-60, 60),
        rand(-160, -60),
        rand(0.3, 0.5),
        color,
        {
          size: rand(3, 6),
          sizeEnd: 0.5,
          drag: 3,
          intensity: 2.2,
        },
      );
    }
  }

  private onCapsule(x: number, y: number, id: BuffId): void {
    this.frameEvents++;
    const color = buffColor(id);
    this.ring(x, y, 6, 58, color, 0.9, 0.45);
    this.flare(x, y, 12, 50, color, 0.22, 1.8);
    this.sparks(x, y, 8, color, 240, 0.4, 2);
  }

  /** A capsule nobody caught: a dim burst on the floor line, so the miss is legible. */
  private onCapsuleLost(x: number): void {
    this.frameEvents++;
    this.ring(x, ARENA_H - 8, 8, 54, 0x9fb0cf, 0.6, 0.3);
    this.sparks(x, ARENA_H - 8, 6, 0x9fb0cf, 170, 0.3, 1.4);
  }

  /** A capsule broke on the paddle. The screen-wide part is what makes it an event. */
  private onBuff(x: number, id: BuffId, twin: boolean): void {
    this.frameEvents += 3;
    const color = buffColor(id);
    this.shock(x, PADDLE_Y, twin ? 320 : 520, twin ? 0.6 : 1);
    this.flashScreen(color, twin ? 0.14 : 0.26);
    this.flashEdge(color, twin ? 0.3 : 0.5);
    this.camera.punch(twin ? 0.03 : 0.06);
    this.camera.shake(twin ? 0.2 : 0.4);
    this.camera.stop(twin ? 0.03 : 0.05);
    this.sparks(x, PADDLE_Y, twin ? 24 : 46, color, 760, 0.65, 3);
    this.ring(x, PADDLE_Y, 20, twin ? 170 : 280, color, 1, 0.5);
  }

  /** Quiet on purpose: the chip in the HUD has been blinking, the world simply eases back. */
  private onBuffEnd(id: BuffId): void {
    this.frameEvents++;
    this.ring(this.world?.paddle.x ?? ARENA_W / 2, PADDLE_Y, 120, 16, buffColor(id), 0.5, 0.35);
  }

  private onDodge(): void {
    this.frameEvents += 2;
    this.flashEdge(0xffffff, 0.55);
    this.ring(this.world?.paddle.x ?? ARENA_W / 2, PADDLE_Y, 30, 190, 0xffffff, 0.9, 0.4);
    this.camera.punch(0.03);
  }

  /** The thunder strike's own bolt, from the top of the arena down onto the brick. */
  private onStrike(x: number, y: number): void {
    this.frameEvents += 2;
    if (this.bolts.length < MAX_BOLTS) {
      this.bolts.push({
        x0: x + rand(-34, 34),
        y0: 0,
        x1: x,
        y1: y,
        life: 0.22,
        color: 0xffe14d,
        seed: Math.random() * 1000,
      });
    }
    this.sparks(x, y, 10, 0xffe14d, 340, 0.4, 2.4);
    this.ring(x, y, 8, 70, 0xffe14d, 0.9, 0.28);
    this.camera.shake(0.08);
  }

  /** A short, dashed run of light along the floor where the ball came back off it. */
  private onFloorBounce(x: number): void {
    this.frameEvents++;
    for (let i = -5; i <= 5; i++) {
      this.spawn(PK_LIGHT, x + i * 24, ARENA_H - 3, 0, -50, rand(0.22, 0.4), this.accent, {
        size: rand(9, 13),
        sizeEnd: 0.5,
        intensity: 2.2,
      });
    }
    this.sparks(x, ARENA_H - 6, 8, this.accent, 300, 0.35, 2);
  }

  private onBolt(x0: number, y0: number, x1: number, y1: number, color: number): void {
    this.frameEvents++;
    // A screen-wide overload storm fires dozens of chains per frame; draw a sample of them.
    const dense = this.frameEvents > 40;
    if (this.bolts.length < MAX_BOLTS && (!dense || Math.random() < 0.3)) {
      this.bolts.push({ x0, y0, x1, y1, life: 0.17, color, seed: Math.random() * 1000 });
    }
    if (!dense) this.sparks(x1, y1, 3, color, 240, 0.3, 2.4);
    this.camera.shake(dense ? 0.006 : 0.018);
  }

  private onLaser(x0: number, y0: number, x1: number, y1: number, color = 0xffe14d, width = 5): void {
    this.frameEvents++;
    if (this.beams.length < MAX_BEAMS) {
      this.beams.push({ x0, y0, x1, y1, width, life: 0.13, maxLife: 0.13, color });
    }
    this.flare(x1, y1, 14, 44, color, 0.1, 1.8);
  }

  private onBeam(x: number, color: number, blocked = false, padding = 0): void {
    this.frameEvents += 2;
    if (this.beams.length < MAX_BEAMS) {
      this.beams.push({ x0: x, y0: 0, x1: x, y1: ARENA_H, column: true, width: 38 + padding, life: 0.46, maxLife: 0.46, color });
    }
    if (blocked) {
      // A held lane meets the light: the lane still flashes its whole height, but the ground was
      // not struck — a small shock where the paddle stands, and the screen is not told of it.
      this.shock(x, ARENA_H * 0.45, 140, 0.3);
      return;
    }
    this.shock(x, ARENA_H * 0.45, 300, 0.5);
    this.flashScreen(color, 0.12);
    this.camera.shake(0.17);
  }

  /**
   * A wing thrust's stroke (`bossShots.ts`'s `lance`): an edge out of each end of her wings runs
   * in to the point the lane strikes — two long cold streaks closing on one spot — with a hair of
   * pale light down the lane itself, all gone in a breath. Held, the stroke breaks on the paddle:
   * steel thrown up off it and a small shock, and the screen is not told of it. Unheld, the
   * ground where it closed is struck — a flare, a shock, and the screen told of it.
   */
  private onLance(x: number, color: number, blocked: boolean, tips?: WingTips): void {
    this.frameEvents += 2;
    const pale = lightOf(color);
    const ground = PADDLE_Y;
    if (tips) {
      for (const end of [tips.left, tips.right]) {
        if (this.beams.length >= MAX_BEAMS) break;
        this.beams.push({
          x0: end.x,
          y0: end.y,
          x1: x,
          y1: ground,
          width: 13,
          life: 0.3,
          maxLife: 0.3,
          color,
        });
      }
    }
    // The stroke itself: one cold line down the lane, the two edges running in to meet it at the
    // ground.
    if (this.beams.length < MAX_BEAMS)
      this.beams.push({
        x0: x,
        y0: ground - 520,
        x1: x,
        y1: ground,
        width: 17,
        life: 0.27,
        maxLife: 0.27,
        color: 0xf4f0ff,
      });
    this.flare(x, ground, 16, blocked ? 80 : 96, color, blocked ? 0.24 : 0.44, 1.8);
    this.ring(x, ground, 8, blocked ? 66 : 150, pale, blocked ? 0.6 : 0.9, 0.24);
    if (blocked) {
      this.sparks(x, ground, 12, pale, 300, 0.4, 2.4);
      this.shock(x, ARENA_H * 0.62, 130, 0.3);
      return;
    }
    this.sparks(x, ground, 18, color, 420, 0.55, 2.2);
    this.shock(x, ARENA_H * 0.58, 280, 0.5);
    this.flashScreen(color, 0.1);
    this.camera.shake(0.2);
  }

  /**
   * Her great sword: come down in its lane, or beating where it stands. The fall is the heavy
   * one — the lane white-hot the whole of its height for a breath, the ground it landed on
   * thrown up in rings and sparks, the screen told of it and held for a beat — and it is the
   * blade that stands after, not the flash, so the flash is short. A beat is the ground flaring
   * under the blade, and no more — and a beat the paddle holds is lighter still: the ground is
   * not what was struck, so it flares small and the screen is not told of it.
   */
  private onPlunge(
    x: number,
    y: number,
    width: number,
    depth: number,
    moment: 'fall' | 'beat',
    color: number,
    blocked?: boolean,
  ): void {
    this.frameEvents += 2;
    const ground = y + depth / 2;
    if (moment === 'beat') {
      if (blocked) {
        this.flare(x, ground, width * 0.12, width * 0.4, color, 0.1, 0.8);
        this.ring(x, ground, width * 0.15, width * 0.55, color, 0.3, 0.2);
        return;
      }
      this.flare(x, ground, width * 0.2, width * 0.75, color, 0.2, 1.2);
      this.ring(x, ground, width * 0.25, width * 0.95, color, 0.6, 0.26);
      this.camera.shake(0.05);
      return;
    }
    if (this.beams.length < MAX_BEAMS) {
      this.beams.push({ x0: x, y0: 0, x1: x, y1: y + depth, column: true, width: 44, life: 0.34, maxLife: 0.34, color });
    }
    this.flare(x, ground, width * 0.3, width * 1.3, color, 0.3, 1.5);
    this.ring(x, ground, width * 0.3, width * 1.6, color, 1, 0.45);
    this.ring(x, ground, width * 0.15, width * 1.15, 0xffffff, 0.7, 0.3);
    this.sparks(x, ground, 20, color, 460, 0.5, 2.2);
    this.sparks(x, ground, 8, 0xffffff, 560, 0.35, 2.4);
    this.shock(x, ground, 380, 0.8);
    this.flashScreen(color, 0.16);
    this.camera.shake(0.34);
    this.camera.punch(0.03);
    this.camera.stop(0.05);
  }

  private onHole(x: number, y: number, r: number, phase: 'spawn' | 'end'): void {
    this.frameEvents += 2;
    if (phase !== 'spawn') return;
    const vis = Math.min(r, 96);
    this.ring(x, y, vis * 0.25, vis * 1.45, 0xb06bff, 0.85, 0.4);
    this.camera.punch(0.02);
  }

  private onReaction(id: ReactionId, x: number, y: number, first: boolean): void {
    this.frameEvents++;
    const color = REACTIONS.find((r) => r.id === id)?.color ?? 0xffffff;
    this.ring(x, y, 12, 110, color, 1, 0.4);
    if (first) {
      this.flashScreen(color, 0.2);
      this.camera.punch(0.035);
      this.camera.stop(0.06);
    }
  }

  private onComboTier(): void {
    this.frameEvents++;
    this.camera.punch(0.028);
    this.camera.shake(0.12);
    this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.3);
    this.post.aberration = Math.max(this.post.aberration, 3.2);
  }

  private onOverdrive(phase: 'ready' | 'start' | 'end'): void {
    this.frameEvents++;
    const paddleX = this.world?.paddle.x ?? ARENA_W / 2;
    if (phase === 'ready') {
      this.ring(paddleX, PADDLE_Y, 16, 190, 0x9ff3ff, 0.9, 0.4);
      return;
    }
    if (phase === 'start') {
      this.shock(paddleX, PADDLE_Y, 620, 1.2);
      this.flashScreen(0x9ff3ff, 0.42);
      this.camera.punch(0.065);
      this.camera.shake(0.45);
      this.camera.stop(0.08);
      this.post.glitch = Math.max(this.post.glitch, 0.9);
      this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.5);
      this.sparks(paddleX, PADDLE_Y, 60, 0x9ff3ff, 900, 0.7, 3);
    }
  }

  private onTimeStop(phase: 'start' | 'end'): void {
    this.frameEvents++;
    if (phase === 'start') {
      this.shock(ARENA_W / 2, ARENA_H * 0.45, 700, 1.3);
      this.flashScreen(0xcfe6ff, 0.5);
      this.camera.punch(0.05);
      this.camera.stop(0.1);
      this.post.glitch = Math.max(this.post.glitch, 0.7);
      this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.6);
    } else {
      this.flashScreen(0xffffff, 0.16);
      this.camera.punch(0.025);
    }
  }

  private onBoss(phase: 'phase' | 'enrage' | 'die'): void {
    this.frameEvents += 3;
    if (phase === 'die') {
      this.camera.slowmo(0.1, 1.7);
      this.camera.shake(1);
      this.camera.punch(0.08);
      this.flashScreen(0xffffff, 0.6);
      this.post.glitch = 1;
      this.post.zoomBlur = 1;
      this.shock(ARENA_W / 2, 260, 900, 1.4);
      return;
    }
    const enraged = phase === 'enrage';
    this.flashScreen(enraged ? 0xff2a4a : 0xffffff, enraged ? 0.36 : 0.2);
    if (enraged) this.flashEdge(0xff2a4a, 0.9);
    this.camera.shake(enraged ? 0.6 : 0.5);
    this.camera.stop(0.085);
    this.shock(ARENA_W / 2, 260, 520, enraged ? 1.1 : 0.9);
  }

  private onBulletPop(x: number, y: number, blocked: boolean, perfect = false): void {
    this.frameEvents++;
    // Dead-centre on the paddle: the catch's mint send-off one size up, so the block's own
    // perfect reads apart from the plain stop without shouting over it.
    if (blocked && perfect) {
      this.ring(x, y, 8, 64, 0x7dffe0, 1, 0.3);
      this.sparks(x, y, 10, 0xd6fff2, 300, 0.35, 2.2);
      this.flare(x, y, 14, 46, 0x7dffe0, 0.16, 2);
      return;
    }
    const color = blocked ? 0x7dffe0 : 0xff4df0;
    this.sparks(x, y, blocked ? 7 : 3, color, blocked ? 300 : 180, 0.3, 2.2);
    if (blocked) this.ring(x, y, 6, 40, color, 0.8, 0.2);
  }

  private onBreach(x: number): void {
    this.frameEvents += 2;
    this.sparks(x, DANGER_Y, 16, 0xff3d5a, 460, 0.5, 2.4);
    this.ring(x, DANGER_Y, 10, 120, 0xff3d5a, 1, 0.36);
  }

  private onLaunch(): void {
    this.frameEvents++;
    this.ring(this.world?.paddle.x ?? ARENA_W / 2, PADDLE_Y, 20, 130, this.accent, 0.8, 0.35);
  }

  private onClear(): void {
    this.camera.slowmo(0.16, 1);
    this.camera.punch(0.05);
    this.flashScreen(this.accent, 0.16);
    this.post.zoomBlur = Math.max(this.post.zoomBlur, 0.5);
  }

  private onDead(): void {
    this.camera.slowmo(0.07, 2);
    this.camera.shake(1);
    this.flashScreen(0xff1f3d, 0.5);
    this.post.zoomBlur = 1;
  }

  // ───────────────────────────── damage numbers ─────────────────────────────

  /**
   * Spawns a damage number, or adds to a nearby one.
   *
   * Direct ball hits get their own number — seeing each hit matter is the point — until the screen
   * is crowded, when neighbouring crits pool. Splash damage always merges, so an explosion reads
   * as one growing figure instead of forty small ones.
   */
  popup(
    x: number,
    y: number,
    value: number,
    color: number,
    size: number,
    crit: boolean,
    merge: boolean,
    precise = false,
    tint = false,
  ): void {
    const rgb = hexToRgb(color);
    // Splash always pools; once the screen is crowded, crits pool with neighbouring crits too.
    // Pools are per hue: a teal proc and a violet zone standing side by side grow as two
    // numbers, never blend into one.
    const crowded = this.popups.length > 48;
    if (merge || (crit && crowded)) {
      for (const p of this.popups) {
        if (
          p.crit !== crit ||
          p.precise !== precise ||
          p.tint !== tint ||
          p.color[0] !== rgb[0] ||
          p.color[1] !== rgb[1] ||
          p.color[2] !== rgb[2] ||
          Math.abs(p.x - x) >= 46 ||
          Math.abs(p.y - y) >= 34
        )
          continue;
        p.value += value;
        p.text = (p.precise ? formatCorrode(p.value) : formatNumber(p.value)) + (crit ? '!' : '');
        p.life = p.maxLife;
        p.size = Math.min(p.size + 1.5, crit ? 50 : 34);
        return;
      }
    }
    if (this.popups.length >= MAX_POPUPS) {
      return;
    }
    this.popups.push({
      x: x + rand(-8, 8),
      y: y + rand(-6, 2),
      vx: rand(-34, 34),
      vy: rand(-150, -95) - (crit ? 60 : 0),
      life: crit ? 0.85 : 0.6,
      maxLife: crit ? 0.85 : 0.6,
      age: 0,
      size,
      color: rgb,
      text: (precise ? formatCorrode(value) : formatNumber(value)) + (crit ? '!' : ''),
      value,
      crit,
      precise,
      tint,
    });
  }

  // ───────────────────────────── frame update ─────────────────────────────

  /**
   * Advances every effect and returns the time scale the simulation should run at this frame.
   * `dt` is real time. Particles follow the world into slow motion, but only part way, so the
   * screen never looks frozen.
   */
  update(dt: number, world: World | null): number {
    this.time += dt;
    const timeScale = this.camera.update(dt);
    const fxDt = dt * lerp(1, timeScale, 0.8);

    // The catch budget refills on real time, not slow-mo time: two catches half a second apart
    // should feel just as routine regardless of what the world is doing.
    this.paddleBudget = Math.min(1, this.paddleBudget + dt * 2);

    this.particles.update(fxDt);

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      if (!p) continue;
      p.age += fxDt;
      p.life -= fxDt;
      if (p.life <= 0) {
        swapRemove(this.popups, i);
        continue;
      }
      p.x += p.vx * fxDt;
      p.y += p.vy * fxDt;
      p.vx *= Math.exp(-3 * fxDt);
      p.vy *= Math.exp(-3.2 * fxDt);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const beam = this.beams[i];
      if (beam && (beam.life -= fxDt) <= 0) swapRemove(this.beams, i);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      if (bolt && (bolt.life -= dt) <= 0) swapRemove(this.bolts, i);
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const flare = this.flares[i];
      if (flare && (flare.life -= fxDt) <= 0) swapRemove(this.flares, i);
    }
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const shock = this.shocks[i];
      if (!shock) continue;
      shock.life -= dt;
      shock.radius += shock.speed * dt;
      if (shock.life <= 0) swapRemove(this.shocks, i);
    }

    this.updateTrails(world);
    this.updatePost(dt, world);

    // Load jumps up on a burst and drains slowly: thin out for an instant, then get rich again.
    const events = this.frameEvents;
    this.frameEvents = 0;
    this.explosionAllowance = EXPLOSIONS_PER_FRAME;
    const target = clamp((events - 24) / 240, 0, 1);
    this.load += (target - this.load) * (target > this.load ? 0.3 : 0.035);
    return timeScale;
  }

  private updateTrails(world: World | null): void {
    if (!world || world.state === 'cleared' || world.state === 'dead') {
      this.trails.clear();
      return;
    }
    for (const trail of this.trails.values()) trail.seen = false;

    for (const ball of world.balls) {
      if (!ball.alive || ball.docked) continue;
      let trail = this.trails.get(ball.id);
      if (!trail) {
        trail = {
          xs: new Float32Array(TRAIL_LENGTH),
          ys: new Float32Array(TRAIL_LENGTH),
          head: 0,
          count: 0,
          dist: 0,
          seen: true,
        };
        this.trails.set(ball.id, trail);
      }
      trail.seen = true;
      // Sample by distance, so trails have the same shape at any frame rate.
      const dx = ball.x - (trail.xs[trail.head] ?? ball.x);
      const dy = ball.y - (trail.ys[trail.head] ?? ball.y);
      trail.dist += Math.hypot(dx, dy);
      if (trail.dist < TRAIL_SPACING && trail.count > 0) continue;
      trail.dist = 0;
      trail.head = (trail.head + 1) % TRAIL_LENGTH;
      trail.xs[trail.head] = ball.x;
      trail.ys[trail.head] = ball.y;
      trail.count = Math.min(TRAIL_LENGTH, trail.count + 1);
    }

    for (const [id, trail] of this.trails) {
      if (!trail.seen) this.trails.delete(id);
    }
  }

  /** Newest-first trail points of a ball, as [x, y] pairs. Returns how many pairs were written. */
  trailOf(id: number): Float32Array | null {
    const trail = this.trails.get(id);
    if (!trail || trail.count <= 0) return null;
    const out = this.trailScratch;
    for (let i = 0; i < trail.count; i++) {
      const index = (trail.head - i + TRAIL_LENGTH) % TRAIL_LENGTH;
      out[i * 2] = trail.xs[index] ?? 0;
      out[i * 2 + 1] = trail.ys[index] ?? 0;
    }
    return out.subarray(0, trail.count * 2);
  }

  private updatePost(dt: number, world: World | null): void {
    const post = this.post;
    const decay = (rate: number): number => Math.exp(-rate * dt);

    post.aberration = BASE_ABERRATION + (post.aberration - BASE_ABERRATION) * decay(6);
    post.zoomBlur *= decay(5.5);
    post.glitch *= decay(7);
    post.flash[3] *= decay(9);
    post.edge[3] *= decay(5);

    const inTimeStop = world !== null && world.timeStop > 0;
    const dying = world !== null && (world.state === 'dying' || world.state === 'dead');
    const desaturateTo = dying ? 1 : inTimeStop ? 0.82 : 0;
    post.desaturate += (desaturateTo - post.desaturate) * (1 - decay(dying ? 2.5 : 9));

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 9);
    if (world && world.odActive) {
      post.edge[0] = 0.55;
      post.edge[1] = 0.96;
      post.edge[2] = 1;
      post.edge[3] = Math.max(post.edge[3], 0.32 + 0.2 * pulse);
      post.aberration = Math.max(post.aberration, 2.4);
    } else if (world && world.hp <= 1 && world.state === 'playing') {
      post.edge[0] = 1;
      post.edge[1] = 0.12;
      post.edge[2] = 0.22;
      post.edge[3] = Math.max(post.edge[3], 0.3 + 0.22 * pulse);
    }

    // `post.shock` itself is written in `resolveView`, always derived from the world-space
    // shocks, so pause redraws that skip `update` cannot re-transform already-converted values.
    post.shockCount = Math.min(8, this.shocks.length);

    // The lens sits on the newest black hole, or on the singularity when there is none.
    let strength = 0;
    if (world) {
      for (const hole of world.holes) {
        if (hole.dead) continue;
        const grow = 1 - hole.life / hole.maxLife;
        this.lens.x = hole.x;
        this.lens.y = hole.y;
        this.lens.r = Math.min(hole.r * (0.65 + 0.15 * grow), 84);
        strength = Math.max(strength, clamp(grow * 6, 0, 0.24));
      }
      if (strength === 0 && world.singularity && world.state === 'playing') {
        const pos = world.singularityPos();
        this.lens.x = pos.x;
        this.lens.y = pos.y;
        this.lens.r = 68;
        strength = 0.24;
      }
    }
    this.lens.strength = strength;
  }

  /**
   * Converts screen-space effects from world units to CSS pixels through the current (shaken,
   * zoomed) view, so they stay glued to what caused them. `post.shock` is written only here,
   * always projected from the world-space `shocks`, so repeated calls — including the low-rate
   * pause redraws that skip `update` — are idempotent. Call once per frame after `update`.
   */
  resolveView(view: View): void {
    const post = this.post;
    const toCss = (x: number, y: number): [number, number] => [
      x * view.scale + view.tx,
      y * view.scale + view.ty,
    ];
    const [lx, ly] = toCss(this.lens.x, this.lens.y);
    post.lens[0] = lx;
    post.lens[1] = ly;
    post.lens[2] = this.lens.r * view.scale;
    post.lens[3] = this.lens.strength;
    for (let i = 0; i < post.shockCount; i++) {
      const s = this.shocks[i];
      if (!s) continue;
      const k = s.life / SHOCK_LIFE;
      const [sx, sy] = toCss(s.x, s.y);
      post.shock[i * 4] = sx;
      post.shock[i * 4 + 1] = sy;
      post.shock[i * 4 + 2] = s.radius * view.scale;
      post.shock[i * 4 + 3] = s.strength * k * k;
    }
  }

  /** Clears everything transient. Used when switching worlds or leaving a run. */
  clear(): void {
    this.particles.clear();
    this.beams.length = 0;
    this.bolts.length = 0;
    this.popups.length = 0;
    this.flares.length = 0;
    this.shocks.length = 0;
    this.trails.clear();
    this.camera.reset();
    const post = this.post;
    post.aberration = BASE_ABERRATION;
    post.zoomBlur = 0;
    post.glitch = 0;
    post.desaturate = 0;
    post.flash[3] = 0;
    post.edge[3] = 0;
    post.shockCount = 0;
    this.lens.strength = 0;
    this.load = 0;
    this.frameEvents = 0;
  }
}
