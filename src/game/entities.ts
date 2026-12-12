import { GRID } from './config';
import type { BuffId } from './buffs/defs';
import type { ShotOrigin } from './damageLog';

let nextId = 1;
export const allocId = (): number => nextId++;
/**
 * Restarts entity ids at 1 for a newly opened world: an id becomes a function of that world's
 * own allocation order (its seed and code), never of whatever the process allocated before it.
 * Every id use is an intra-world equality (portal links, guidance locks, a ball's ignore map),
 * so this cannot change any trajectory — what it buys is that the same seed builds the same
 * ids in any context, the precondition a replay or share feature would stand on.
 */
export const resetIds = (): void => {
  nextId = 1;
};

export type BrickType =
  | 'normal'
  | 'tough'
  | 'armored'
  | 'gold'
  | 'explosive'
  | 'elite'
  | 'turret'
  | 'eraser'
  | 'clockwork'
  | 'portal'
  | 'generator'
  | 'splitter';
export type BossRole = 'armor' | 'core' | 'turret';

/**
 * Relative hit points of each brick type, before the per-level unit is applied.
 * Kept low on purpose: multi-hit bricks are speed bumps, not sponges — a brick that takes more
 * than a handful of hits drains the fun out of a level.
 */
export const BRICK_HP: Record<BrickType, number> = {
  normal: 1,
  tough: 2.2,
  armored: 4.5,
  gold: 1.6,
  explosive: 1,
  elite: 14,
  turret: 3,
  /** Chunky on purpose: while it lives it keeps eating balls. */
  eraser: 2,
  /** Mechanism bricks (「机关砖」): each reshapes how the ball travels or where to strike first. */
  clockwork: 2.2,
  portal: 3.2,
  generator: 4,
  splitter: 2.6,
};

/** Colour of the ball-eating eraser brick (shared by the generator, renderer and effects). */
export const ERASER_COLOR = 0xa64dff;

/** Balls fewer than this are never eaten — there is always a playable core on screen. */
export const MIN_FREE_BALLS = 4;

/**
 * Boss part HP relative to a plain brick of the same level. Each armour piece should feel chunky
 * (a few hits with an unupgraded ball) without turning the boss into a slog; see `bossScale`.
 */
export const BOSS_HP: Record<BossRole, number> = {
  armor: 3,
  core: 8,
  turret: 2,
};

export interface Brick {
  id: number;
  type: BrickType;
  /** Lattice coordinates, used for layout and adjacency. */
  col: number;
  row: number;
  x: number;
  y: number;
  /** Position before field descent / boss sway is applied. */
  baseX: number;
  baseY: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  /** 0xRRGGBB. */
  color: number;
  /** 1 for a plain brick, higher = beefier. Drives how loudly the brick explodes. */
  tier: number;
  // --- presentation state (harmless to simulate headlessly) ---
  flash: number;
  scale: number;
  kx: number;
  ky: number;
  seed: number;
  // --- statuses ---
  burnT: number;
  burnDps: number;
  /** Attack power that applied the burn, so a burn kill credits the right proc strength. */
  burnPower: number;
  poisonT: number;
  poisonRatio: number;
  poisonPower: number;
  frostT: number;
  tickT: number;
  shockCd: number;
  reactCd: number;
  // --- behaviour ---
  dead: boolean;
  /** Cloaked bricks cannot be targeted by homing and are nearly invisible until hit. */
  cloaked: boolean;
  /** Self-descent speed for bricks that were summoned mid-level. */
  vy: number;
  /**
   * Where a streamed brick stops sinking (`swarm` mode): once baseY reaches it the brick parks
   * and descends only with the field like the rest. Undefined for everything else.
   */
  restY: number | null;
  /** A character boss's poured brick: it goes with her when she falls, never the player's to chase. */
  poured: boolean;
  /** Until when the swarm's landing hold lasts (`SWARM_LAND_HOLD`); undefined for every other brick. */
  freshT?: number;
  shootCd: number;
  /** Turns it has fired since it stood up: every third is one of the small boss's patterns (`world.ts`). */
  shots: number;
  /**
   * 「护盾发生器」: absorbed hits left on this brick while its generator lives. A hit that lands
   * spends one charge and deals nothing; burns and corrosion tick straight through (`ctx.source`).
   */
  shield: number;
  /** 「传送砖」: the id of this portal's twin, or null when the pair never linked (or is alone). */
  link: number | null;
  boss: boolean;
  bossRole: BossRole | null;
}

export interface BrickInit {
  col: number;
  row: number;
  type: BrickType;
  hp: number;
  color: number;
  seed: number;
  bossRole?: BossRole | null;
}

export function makeBrick(init: BrickInit): Brick {
  const x = GRID.x0 + init.col * GRID.pitchX + GRID.brickW / 2;
  const y = GRID.y0 + init.row * GRID.pitchY + GRID.brickH / 2;
  const bossRole = init.bossRole ?? null;
  return {
    id: allocId(),
    type: init.type,
    col: init.col,
    row: init.row,
    x,
    y,
    baseX: x,
    baseY: y,
    w: GRID.brickW,
    h: GRID.brickH,
    hp: init.hp,
    maxHp: init.hp,
    color: init.color,
    tier: BRICK_HP[init.type] + (bossRole ? BOSS_HP[bossRole] : 0),
    flash: 0,
    scale: 1,
    kx: 0,
    ky: 0,
    seed: init.seed,
    burnT: 0,
    burnDps: 0,
    burnPower: 0,
    poisonT: 0,
    poisonRatio: 0,
    poisonPower: 0,
    frostT: 0,
    tickT: 0,
    shockCd: 0,
    reactCd: 0,
    dead: false,
    cloaked: false,
    vy: 0,
    restY: null,
    poured: false,
    shootCd: 1.5,
    shots: 0,
    shield: 0,
    link: null,
    boss: bossRole !== null,
    bossRole,
  };
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  radius: number;
  /** Damage relative to a standard ball: children and mirror ghosts hit for less. */
  mult: number;
  /** Damage bonus banked during this flight (momentum / phantom lance). Reset by the paddle. */
  momentum: number;
  /** Seconds of "charged return" bonus remaining. */
  emp: number;
  alive: boolean;
  docked: boolean;
  /** Seconds until a lost ball is re-launched from the paddle. */
  respawnT: number;
  /** Has left the paddle at least once: mid-run reinforcements launch the moment they arrive. */
  launchedOnce: boolean;
  /** True once an eraser brick or a purge has eaten this ball: gone for the rest of the level. */
  voided: boolean;
  /**
   * Seconds until an interference boss rewrites this ball into one of her own shots. Marked
   * balls glitch where they fly; the shot she makes of one falls straight down, and the paddle
   * that blocks it takes the ball back.
   */
  mark: number;
  ttl: number;
  ghost: boolean;
  child: boolean;
  /** A temporary twin born from the 「球体分裂」 buff: it goes when the buff does. */
  clone: boolean;
  /** A shot the paddle batted back (「弹反协议」): it steers once on its own turn rate, then bounces. */
  parry: boolean;
  /** Floor bounces used since the paddle last returned this ball (Trampoline). */
  floor: number;
  /** brick id → world time until which the ball no longer collides with that brick. */
  ignore: Map<number, number>;
  // --- presentation state ---
  squash: number;
  /** Lattice slot used while docked on the paddle. */
  dock: number;
  solarT: number;
  stallT: number;
  /** Seconds since this ball last touched a brick. Drives the anti-stall nudges. */
  dryT: number;
  /**
   * Guidance charges left for this trip: with Guidance in the build the ball steers towards one
   * brick per charge, and the contact that spends a charge also ends it. Loaded by the paddle and
   * at birth (`guidedCharges`).
   */
  guided: number;
  /** id of the brick the ball is steering towards, by guidance or anti-stall drift. 0 when it has none. */
  lock: number;
  /** 「传送砖」: seconds until this ball may ride a portal again. */
  tpT: number;
  /** Portal rides used since the paddle last returned this ball. */
  tpCount: number;
}

export interface BallInit {
  x: number;
  y: number;
  angle: number;
  speed: number;
  radius: number;
  mult: number;
  ghost?: boolean;
  child?: boolean;
  clone?: boolean;
  parry?: boolean;
  ttl?: number;
  dock?: number;
}

export function makeBall(init: BallInit): Ball {
  return {
    id: allocId(),
    x: init.x,
    y: init.y,
    vx: Math.cos(init.angle) * init.speed,
    vy: Math.sin(init.angle) * init.speed,
    speed: init.speed,
    radius: init.radius,
    mult: init.mult,
    momentum: 0,
    emp: 0,
    alive: true,
    docked: false,
    respawnT: 0,
    launchedOnce: false,
    voided: false,
    mark: 0,
    ttl: init.ttl ?? Infinity,
    ghost: init.ghost ?? false,
    child: init.child ?? false,
    clone: init.clone ?? false,
    parry: init.parry ?? false,
    floor: 0,
    ignore: new Map(),
    squash: 0,
    dock: init.dock ?? 0,
    solarT: 0,
    stallT: 0,
    dryT: 0,
    guided: 1,
    lock: 0,
    tpT: 0,
    tpCount: 0,
  };
}

export type PickupKind = 'crystal' | 'heart' | 'buff';

export interface Pickup {
  id: number;
  kind: PickupKind;
  value: number;
  /** Which buff a `buff` capsule carries. */
  buff: BuffId | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Homing speed once the pickup starts tracking the paddle. */
  spd: number;
  t: number;
  dead: boolean;
}

/**
 * How a shot may fly beyond a straight line, as an attack's table entry names it and as the
 * projectile then carries it. Every field is optional and every field is its own module: a shot
 * that names several flies them all at once (`game/bulletFlight.ts`, which steps them). A shot
 * that names none flies straight, as every shot did before.
 */
export interface FlightSpec {
  /**
   * Radians a second its heading turns by: it curls. Positive is clockwise on the screen — a shot
   * thrown straight down bends to the left, then back up. Its circle has the radius speed ÷ turn.
   * On a shot that also seeks it is only how fast the seeking may turn, and the shot curls not at
   * all: it flies straight once its seek is over.
   */
  turn?: number;
  /**
   * Units a second squared it gains along its heading, towards `top`: positive gathers speed
   * (a shot that drifts, then dashes), negative slackens (a shot thrown fast that settles).
   */
  accel?: number;
  /** The speed, in world units a second, that `accel` brings it to and holds it at. */
  top?: number;
  /** Seconds `accel` waits before it starts: the shot drifts, then dashes. */
  hold?: number;
  /** How far it swings to either side of its course, in world units: it weaves. */
  sway?: number;
  /** How fast it weaves: radians a second of its swing. */
  swayRate?: number;
  /**
   * Seconds it keeps steering towards the paddle, turning no faster than `turn` — then flies
   * straight. It ends well above the paddle, so there is time to step out of its way.
   */
  seek?: number;
  /** Gone at this age in seconds, wherever it has got to: a ceiling on how long a shot is about, not a floor's stand-in. */
  ttl?: number;
}

export interface Bullet extends FlightSpec {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dead: boolean;
  /**
   * A character boss's heavy orb: drawn larger, and after this many seconds it bursts into
   * `splitN` scatter shots radiating from where it burst. Absent on an ordinary bullet.
   */
  big?: boolean;
  splitT?: number;
  splitN?: number;
  /**
   * Seconds it has flown. Set only where the shot has a flight — a curl, a weave, a time to live
   * — since only those count from it: the plain bullet keeps none, and is never touched.
   */
  age?: number;
  /**
   * How it is drawn: a key of the renderer's shot painters (`render/scene.ts`). Absent on the
   * standard pink diamond — and on an orb, which the `big` flag names.
   */
  visual?: string;
  /** Shields lost when it reaches the floor. Absent: 1. */
  damage?: number;
  /** 0xRRGGBB: the colour its painter draws it in, where the painter takes one. Absent: the painter's own. */
  tint?: number;
  /** How many walls it has come off so far (`bulletFlight.ts`). Absent until it meets the first. */
  rebounds?: number;
  /**
   * A ball an interference boss rewrote into this shot: the paddle that blocks it takes the
   * ball back at once, so what she steals she dangles back within reach.
   */
  stolen?: boolean;
  /**
   * Her violet arrow (Apollo): stopped by the paddle, it goes off, and the blast takes every
   * shot of hers within this many world units with it. Absent on an ordinary shot, and absent
   * from what the blast itself takes.
   */
  detonate?: number;
  /**
   * A shot that goes off where it comes down (`bossShots.ts`'s great fireball): reaching the line
   * under the paddle unheld, it bursts there, and the burst reaches this many world units either
   * side — the paddle anywhere inside that reach pays. Held by the paddle, it bursts there
   * instead and costs nothing. Absent on an ordinary shot, which only hurts past the floor.
   */
  burst?: number;
  /**
   * Who threw it and what it was (`damageLog.ts`): set where the shot leaves a named attack, so
   * a shot that slips past the paddle can be named in the hit log. Absent — the plain aimed
   * shot of a wall with gunners — and the log then says only "danmaku".
   */
  origin?: ShotOrigin;
}

/**
 * A shot a cry has named — her arrow, the great fireball: told of before it leaves, and never
 * taken on the way. Balls fly through it, a beam's sweep passes it by, the singularity leaves it
 * whole and a full field makes room for it, for the paddle alone sets it off — and it is never
 * silently deleted without its blast.
 */
export function paddleAlone(shot: Bullet): boolean {
  return shot.detonate !== undefined || shot.burst !== undefined;
}

/** A temporary gravity well that chews bricks and bends ball trajectories. */
export interface Hole {
  x: number;
  y: number;
  r: number;
  life: number;
  maxLife: number;
  power: number;
  tick: number;
  dead: boolean;
}

/** Burning ground left behind by Meltdown. */
export interface FirePool {
  x: number;
  y: number;
  r: number;
  life: number;
  power: number;
  tick: number;
  dead: boolean;
}

/** Shrapnel projectile fired when a brick shatters. */
export interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  power: number;
  color: number;
  dead: boolean;
}

/** Convert a lattice row to a world Y centre. */
export const rowToY = (row: number): number => GRID.y0 + row * GRID.pitchY + GRID.brickH / 2;
