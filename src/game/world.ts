import { clamp, damp, lerp, mixHex } from '../core/math';
import { Emitter } from '../core/emitter';
import { hashCombine, RNG } from '../core/rng';
import {
  AEGIS_Y,
  AFTERGLOW_DAMAGE,
  AFTERGLOW_RADIUS,
  ARENA_H,
  ARENA_WALLS,
  ARENA_W,
  BALL_DRY_NUDGE,
  BALL_RADIUS,
  BALL_SPEED,
  AURA_BLOW_CD,
  BUFF_FIRST_MAX,
  BUFF_FIRST_MIN,
  BUFF_INTERVAL_MAX,
  BUFF_INTERVAL_MIN,
  CAPSULE_FALL_SPEED,
  CATCH_ENERGY,
  COMBO_TIME,
  CRITICAL_MASS_BONUS,
  CRITICAL_MASS_CAP,
  CRITICAL_MASS_KILLS,
  clockworkSway,
  generatorShieldCharges,
  DANGER_BAND,
  DANGER_Y,
  HURT_REPAIR,
  MAX_BALLS,
  MAX_BALL_RADIUS,
  MAX_BULLETS,
  MAX_CLONES,
  MAX_DEATHS_PER_FLUSH,
  BREAKPOINT_OD_GAIN,
  MAX_PADDLE_HALF,
  MARK_BONUS,
  MARK_DURATION,
  MARK_INTERVAL,
  OVERDRIVE_DURATION,
  OVERDRIVE_FILL_SECONDS,
  PADDLE_BOUNCE_SPREAD,
  PADDLE_H,
  PADDLE_W,
  PADDLE_Y,
  PARRY_REFILL,
  PARRY_TTL,
  PERFECT_ENERGY,
  PERFECT_WINDOW,
  PERPETUUM_GAIN,
  PLAGUE_RADIUS,
  PRESSURE_COVER,
  PRESSURE_OFFENCE,
  PRESSURE_TIMESTOP,
  SPLIT_ANGLE,
  SPLIT_CLONE_MULT,
  SPLIT_CLONE_RADIUS,
  SINGULARITY_CLEAR_RADIUS,
  THUNDER_DAMAGE,
  THUNDER_INTERVAL,
  WALL,
  WILDFIRE_RADIUS,
} from './config';
import {
  hpUnit,
  SWARM_ENTRY_MARGIN,
  SWARM_LEVEL_PER_WAVE,
  SWARM_SQUEEZE_PER_WAVE,
  SWARM_SQUEEZE_WAVE,
  SWARM_SOFT_CAP_WAVE,
  SWARM_DESCENT_LIMIT,
  SWARM_DESCENT_HALF_SPAN,
  SWARM_CLEAR_WINDOW,
  SWARM_COMBO_KEEP,
  SWARM_COMBO_FADE,
  SWARM_BOSS_WALLS,
  SWARM_HERS_BLOWS_MAX,
  SWARM_HERS_BLOWS_MIN,
  SWARM_HERS_BLOWS_PER_DRAFT,
  SWARM_HERS_SPLASH,
  SWARM_WALL_HP,
  SWARM_WALL_HP_FROM,
  SWARM_WALL_HP_FULL,
  GRID,
  type SwarmFeed,
} from './config';
import { botTarget } from './bot';
import type { TrickPlay } from './tricks';
import type { DrivePlay } from './drivePlay';
import type { FusionId, TrickKind } from './fusion';
import {
  addTaken,
  emptyDealt,
  recordHit,
  sourceKey,
  type DealtBy,
  type HitKind,
  type ShotOrigin,
} from './damageLog';
import { SECOND_WIND_HP } from './economy/catalog';
import { difficultyOf, type Difficulty } from './difficulty';
import { inField, isGuided, NO_AIMS, type BossAim } from './guidance';
import { stepBall, type BrickBounds } from './physics';
import {
  applyDamage,
  ballPower,
  basePower,
  BOSS_DOT_SCALE,
  BURN_TIME,
  DOT_PERIOD,
  explode,
  fireLasers,
  fireOrbital,
  FROST_TIME,
  HOLE_TICK,
  hitShard,
  LASER_INTERVAL,
  ORBITAL_INTERVAL,
  POISON_TIME,
  POOL_TICK,
  processDeath,
  SOLAR_PERIOD,
  spawnChild,
  spawnHole,
  spawnShards,
  strikeLightning,
  tickStatuses,
  type DamageCtx,
  type DamageSource,
  type ExplosionKind,
} from './combat';
import {
  BOSS_LOOP,
  applyCharacterBurn,
  applyCharacterChill,
  applyCharacterCorrosion,
  blowsLeft,
  characterAttack,
  characterDefeated,
  characterFor,
  characterPartStands,
  corrodeCharacterPart,
  homeLevelOf,
  startCharacterBoss,
  characterDiscsOf,
  rewindCharacter,
  characterMuzzlesOf,
  characterPhase,
  hitCharacterPart,
  stepCharacterBoss,
  wearCharacterPart,
  type CharacterBoss,
  type LineMoment,
  type PartBurn,
  type PartCorrosion,
} from './characterBoss';
import type { BossPartId } from '../render/boss/types';
import {
  fireAttack,
  type CharacterAttack,
  type BeamSpec,
  type PlungeSpec,
  type FieldSpec,
  type GaleSpec,
  type ShotContext,
  type StealSpec,
  type WaveSpec,
} from './bossShots';
import {
  castCompanionSkill,
  companionWorth,
  REWIND_SPAN,
  stepCompanionBeam,
  stepCompanionBolts,
  stepCompanionHack,
  stepCompanionPlunges,
  stepCompanionShots,
  stepCompanionSongs,
  stepCompanionWard,
  stepCompanionChimera,
  type CompanionBeam,
  type CompanionBolt,
  type CompanionChimera,
  type CompanionPlunge,
  type CompanionShot,
  type CompanionSong,
  type HackField,
} from './companionSkills';
import {
  AUTO_HOLD,
  COMPANION_COST,
  MOMENTUM_BONUS,
  MOMENTUM_BONUS_MANUAL,
  MOMENTUM_WINDOW,
  START_CHARGE,
  isCompanionId,
  skillOf,
  type CompanionPick,
  type CompanionSkill,
  type CompanionSkillKind,
} from './companions';
import { isLive, isSpent, offWalls, stepFlight, WALL_HIT, type FlightDrift } from './bulletFlight';
import { latticeAttack } from './latticeBoss';
import { caughtRing, rallyKind, RALLY_LEVELS, RALLY_Y, type BossRally } from './bossRally';
import {
  bossDurabilityAt,
  bossWardAbsorb,
  WARD_FORMING,
  wingTipsOf,
  type BossDisc,
  type CharacterDef,
  type WardState,
  type WingTips,
} from './character';
import { BUFFS, BUFF_MAP, COVER, OFFENCE, type ActiveBuff, type BuffDef, type BuffId } from './buffs/defs';
import { withBuffs } from './buffs/live';
import {
  allocId,
  resetIds,
  BOSS_HP,
  BRICK_HP,
  makeBall,
  makeBrick,
  paddleAlone,
  MIN_FREE_BALLS,
  type Ball,
  type Brick,
  type BrickType,
  type Bullet,
  type FirePool,
  type Hole,
  type Pickup,
  type PickupKind,
  type Shard,
  type BossRole,
} from './entities';
import {
  CHAPTERS,
  COMBO_TIERS,
  BOSSES,
  type BossDef,
  type ReactionId,
  type SummonKind,
} from './levels/definitions';
import { type LevelPlan, bossRank, buildWaveCells } from './levels/generator';
import type { Run } from './run';
import type { BuildStats } from './upgrades/stats';

export type LevelState = 'intro' | 'playing' | 'clearing' | 'dying' | 'cleared' | 'dead';

export interface Paddle {
  x: number;
  y: number;
  halfW: number;
  /** Screen-space velocity, in world units per second. Imparted on bounced balls. */
  vx: number;
  targetX: number;
  flash: number;
  squash: number;
}

export interface PaddleInput {
  /** Desired paddle centre in world units (mouse / touch), or null to use the keyboard flags. */
  x: number | null;
  left: boolean;
  right: boolean;
}

export interface BossState {
  def: BossDef;
  /** Sway offset from the home position. */
  x: number;
  y: number;
  t: number;
  phase: number;
  hp: number;
  maxHp: number;
  /** Boss bricks still alive. */
  parts: number;
  speed: number;
  summonCd: number;
  shootCd: number;
  /** Its turns on the clock, for the one-in-two rhythm of its plain shot and its patterns (`latticeBoss.ts`). */
  attackAt: number;
  enraged: boolean;
  dead: boolean;
}

/**
 * An attack telegraphed and not yet thrown: where the light is gathering, how much of its wind-up
 * is left and how long the wind-up was. Plain state, for the renderer to draw and nothing else.
 */
export interface Charge {
  x: number;
  y: number;
  left: number;
  whole: number;
  /** 0xRRGGBB: the colour of whoever is gathering it. */
  color: number;
  /** Set where her wings fold in on the shot: the light runs in from their ends to this place (`bossShots.ts`). */
  form?: 'converge' | 'gust';
  /** Which way the wind told of runs, where it is a wind (`gust`). */
  dir?: 1 | -1;
}

/**
 * A beam of light told of where it will fall, and not yet struck: its lane, how much of its
 * hanging is left and how long it was told of for. Plain state, for the renderer to draw the lane
 * and for the driver to go and hold it — the paddle standing in the lane is what blocks the
 * strike (`bossShots.ts`). A wing thrust is told the same way, and says so.
 */
export interface BeamTell {
  x: number;
  width: number;
  left: number;
  whole: number;
  /** 0xRRGGBB: the colour of whoever lit it. */
  color: number;
  /** Who lit it (`damageLog.ts`), so a strike that lands names its attack. */
  origin?: ShotOrigin;
  /** A wing thrust's lane (`lance`) or a clock-bolt's (`bolt`): judged as any beam's, drawn as an edge coming down or as one stroke of lightning. */
  form?: 'lance' | 'bolt';
}

/**
 * A field of interference told of, then standing: a dome over the open field that rewrites the
 * heading of every ball inside it — a slow spin to one side, and a pull down towards the floor —
 * for as long as it lasts. Plain state, for the renderer to draw the dome and for the driver to
 * route around it; the balls it bends are the world's to step.
 */
export interface JamZone {
  x: number;
  y: number;
  r: number;
  /** Seconds of interference left, and how long the zone was cast for. */
  left: number;
  whole: number;
  /** −1 or 1: which way the zone spins what flies through it. */
  spin: number;
  /** 0xRRGGBB: the colour of whoever cast it. */
  color: number;
}

/**
 * A wind raised, then blowing: while it stands, every ball of the player's in the air is turned
 * steadily towards the wind's own course — a curve laid into the flight, and weather rather than
 * an attack, for nothing flies out of it and nothing is lost to it. Plain state, for the renderer
 * to draw the streaks of it; the balls it bends are the world's to step.
 */
export interface GaleZone {
  /** 1: the wind runs left to right across the field; −1: right to left. */
  dir: 1 | -1;
  /** Seconds of wind left, and how long it was raised for. */
  left: number;
  whole: number;
}

/** The two that stand and strike: the song's pour, and the plunge's blade. */
export type StrikeForm = 'song' | 'plunge';

/**
 * A patch of the paddle's ground told of, then struck on a beat, and standing until it is spent:
 * what the Paradise Song and the plunge share (`bossShots.ts`). Neither throws a shot — nothing
 * comes down the field to be shredded by a ball. Both are met like any attack: the paddle
 * holding the light's column blocks the beat, and a beat that lands where no paddle stands costs
 * what anything past the paddle costs. Plain state, for the renderer to draw, and for the driver
 * to leave it. What else the two differ in is drawn and named below.
 */
export interface Strike {
  /** Which of the two it is: the song's pour, or the plunge's blade. */
  form: StrikeForm;
  /** The patch's centre column, in world units. */
  x: number;
  /** How wide the patch is, in world units across. */
  width: number;
  /** Where the patch lies, in world units: the band of ground it strikes, top edge. */
  y: number;
  /** How tall the patch is, in world units down the field. */
  depth: number;
  /** Seconds it is told of before anything moves: lit and harmless. The song is told of where it gathers, and pours at once. */
  tell: number;
  /** Seconds it takes to arrive once it has been told: the song's pour, the plunge's fall. */
  travel: number;
  /** Seconds it has been going, the telling included. */
  age: number;
  /** Seconds the patch strikes for once it has arrived. */
  span: number;
  /** Seconds between its beats. */
  every: number;
  /** Seconds until its next beat (counted once it has arrived). */
  next: number;
  /** Shields lost by the paddle standing on the patch when it strikes. */
  damage: number;
  /** 0xRRGGBB: the colour of whoever struck it. */
  color: number;
  /** Who struck it (`damageLog.ts`), for the hit log's naming. */
  origin?: ShotOrigin;
}

/**
 * The Paradise Song, sung and standing: a lane of green light poured from her mouth to a patch
 * of ground, told of as it travels, then standing where it landed and striking that ground
 * over and over until it is spent. Its beats are met like any attack: the paddle under the
 * column blocks them, the paddle away from it pays them.
 */
export interface SongField extends Strike {
  form: 'song';
  /** Where the song left her: the mouth, in world units. */
  fromY: number;
}

/**
 * The plunge, fallen and standing: a blade of light a sword's breadth wide, come down the
 * middle of its lane from the top of the field and planted in the patch, where it stands
 * striking until it is spent. The lane is told of first — the patch lit, the light gathering at
 * her sword hand — for the whole of its telling. While the blade stands it takes every ball
 * that crosses it, the length of the lane and the patch both.
 */
export interface PlungeField extends Strike {
  form: 'plunge';
  /** How wide the blade is, in world units: narrower than the patch it came down on. */
  blade: number;
  /** Where the light gathered while the lane was told: her sword hand, in world units. */
  handX: number;
  handY: number;
  /** Set the step the blade came down: the fall is sounded once, where it lands. */
  landed: boolean;
}

/** Either of the two, as it stands on the field: told apart by `form`. */
export type StrikeField = SongField | PlungeField;

/** A shot an attack has thrown that has not left her yet: counted down in world time. */
interface Queued {
  in: number;
  /** The wind-up it is telegraphed by, where it is the first shot of one: where, how long, in whose colour. */
  tell: Omit<Charge, 'left'> | null;
  fire: (ctx: ShotContext, parts: readonly BossDisc[]) => void;
  /** The attack that queued this shot (`damageLog.ts`): its later waves name it too. */
  origin: ShotOrigin | null;
}

/** Seconds of quiet after an attack's last shot leaves before her next is due: a drawn-out attack is never run into. */
const SHOT_TAIL = 0.5;

// ── interference (the electronic-warfare bosses) ──

/** Radians a second a jamming field spins what flies inside it: felt, but never a wall. */
const JAM_SPIN = 1.5;
/** Radians a second the same field drags a heading towards straight down. */
const JAM_PULL = 1.1;
/** Radians a second a wind turns a ball's heading towards its own course: a curve, never a wall. */
const GALE_TURN = 0.6;
/** Balls an interference boss keeps out of her reach: what she rewrites, she never rewrites whole. */
const STEAL_CORE = 2;
/**
 * Balls a standing strike leaves in flight however many fly into it: a lane that swallowed them
 * all would leave the paddle with nothing to answer her with while the patch is still striking.
 */
const STRIKE_SPARE = 2;
/**
 * Seconds of the shield's changes kept in memory: twice the furthest 日和's clock turns for the
 * player (`REWIND_SPAN`), and so past the longest turn a boosted cast ever asks of it.
 */
const SHIELD_TRAIL = REWIND_SPAN * 2;
/** Seconds a ball a standing strike took is gone before it is re-launched from the paddle. */
const STRIKE_RESPAWN = 0.8;
/** Seconds one marked ball's rewrite starts after the one before it. */
const STEAL_STEP = 0.18;

// ── the bosses' poured brick rain ──

/** Lanes of room a poured row keeps above the danger line at birth, however deep the field has sunk. */
const POUR_ROOM = GRID.pitchY * 4;
/** Rows of band above that ceiling the pour draws its footing from, so the rain is not one line. */
const POUR_SPREAD = 2;
/** Rows a sinking-field pour may grow to, all of them upward: more rain stands higher, not nearer the line. */
const POUR_ROWS = 3;

/** Turns a ball's velocity by `by` radians: positive is clockwise on the screen. */
function veerBall(ball: Ball, by: number): void {
  const c = Math.cos(by);
  const s = Math.sin(by);
  const vx = ball.vx;
  ball.vx = vx * c - ball.vy * s;
  ball.vy = vx * s + ball.vy * c;
}

/**
 * Intent emitted by the simulation. Rendering, audio and the HUD all subscribe to this;
 * the world itself has no idea how it looks or sounds.
 */
export interface WorldEvents {
  driveCast: { x: number; y: number; color: number };
  trickCharge: Record<string, never>;
  rallyBlock: { x: number; blue: boolean; complete: boolean };
  trickReady: { x: number; y: number };
  trick: { x: number; y: number; kind: TrickKind };
  fusion: { id: FusionId };
  hit: {
    x: number;
    y: number;
    dmg: number;
    crit: boolean;
    execute: boolean;
    source: DamageSource;
    brick: Brick;
    /** The colour to draw the impact in, when it is not the brick's own (a character boss's part). */
    color?: number;
    /** The corrosion share of a DoT tick, when the tick carried one: the HUD names it in green. */
    poison?: number;
  };
  kill: { brick: Brick; big: boolean };
  /** A brick sank past the danger line. */
  breach: { brick: Brick };
  bounce: { x: number; y: number; nx: number; ny: number };
  pierce: { x: number; y: number; nx: number; ny: number; brick: Brick };
  paddle: { x: number; off: number; perfect: boolean };
  miss: { x: number; child: boolean };
  /** An eraser brick or a difficulty purge consumed this ball for the rest of the level. */
  ballVoided: { x: number; y: number };
  hurt: {
    amount: number;
    /** How the shield was lost (`damageLog.ts`) — the feedback draws this in its own colour. */
    kind: HitKind;
    origin?: ShotOrigin;
    x?: number;
    /** The 「续战核心」 caught this hit: the shield did not end. */
    secondWind?: boolean;
  };
  pickup: { x: number; y: number; kind: PickupKind; value: number };
  /**
   * Something went off: where, how far its light reaches, in whose colour, and of what sort.
   * `blocked` on a shot that bursts where it is stopped (`World.burstBall`): the paddle held it,
   * the burst broke on the paddle and cost nothing.
   */
  explode: { x: number; y: number; radius: number; color: number; kind: ExplosionKind; blocked?: boolean };
  bolt: { x0: number; y0: number; x1: number; y1: number; color: number };
  /** A beam drawn from one point to another: a laser's lance, or a strike of a companion's column. */
  laser: { width?: number; x0: number; y0: number; x1: number; y1: number; color?: number };
  /**
   * A told-of lane struck: where, in whose colour, how wide, and whether the paddle held it. A
   * wing thrust's strike says where its edges ran in from — the ends of her wings as they stood
   * (`wingTipsOf`) — for the feel to draw them by.
   */
  beam: {
    x: number;
    color: number;
    width: number;
    padding?: number;
    blocked?: boolean;
    form?: 'lance' | 'bolt';
    tips?: WingTips;
  };
  hole: { hole: Hole; phase: 'spawn' | 'end' };
  freeze: { x: number; y: number };
  echo: { x: number; y: number };
  split: { x: number; y: number };
  /** 「传送砖」: a ball rode a portal — struck here, continuing from its twin. */
  portal: { x: number; y: number; brick: Brick; twin: Brick };
  /** 「护盾发生器」: a blow clanged off a shield, or the generator's fall popped one. */
  shieldHit: { x: number; y: number; brick: Brick };
  reaction: { id: ReactionId; x: number; y: number; first: boolean };
  comboTier: { tier: number; combo: number };
  comboLost: { combo: number };
  overdrive: 'ready' | 'start' | 'end';
  timeStop: 'start' | 'end';
  boss: { phase: 'phase' | 'enrage' | 'die' };
  /** A part of a character boss changed how it looks, or fell off. */
  characterPart: {
    id: string;
    state: 'intact' | 'damaged_1' | 'damaged_2' | 'destroyed';
    x: number;
    y: number;
    /** 0xRRGGBB: the colour of her, for what the feedback draws. */
    color: number;
  };
  /** A character boss crossed into a new phase, or has spoken. */
  character: {
    kind: 'phase' | 'line';
    phase: number;
    moment: string | null;
    x: number;
    y: number;
    color: number;
  };
  summon: { count: number };
  shoot: { x: number; y: number };
  /** An attack is gathering to be thrown: a wind-up this many seconds long, from here. */
  charge: { x: number; y: number; seconds: number };
  bulletPop: { x: number; y: number; blocked: boolean; perfect?: boolean };
  /** A bullet got past the paddle and hit the floor. */
  bulletPass: { x: number; y: number };
  launch: { count: number };
  clear: { time: number; killed: number };
  dead: Record<string, never>;
  // --- temporary buffs ---
  /** A capsule broke on the paddle and its buff is now in force. `duration` is 0 for an instant one. */
  buff: { id: BuffId; x: number; y: number; duration: number; twin: boolean };
  buffEnd: { id: BuffId };
  /** A brick dropped a capsule; it is falling towards the paddle. */
  capsule: { x: number; y: number; id: BuffId };
  /** A capsule nobody caught fell past the floor. */
  capsuleLost: { x: number };
  /** The Aegis line under the paddle swallowed a bullet. */
  aegis: { x: number };
  /** A hit that would have cost shield was dodged outright. */
  dodge: { x: number };
  /** 「续战核心」caught the run's first lethal hit: shield restored, the run goes on. */
  secondWind: Record<string, never>;
  /** The automatic thunder strike came down on a brick. */
  strike: { x: number; y: number };
  /** A ball bounced off the floor instead of being lost. */
  floorBounce: { x: number };
  /** 「弹反协议」: a blocked shot was batted back from here. */
  parry: { x: number; y: number };
  /**
   * A companion threw her cast from over the paddle: `skill` is which of hers it was, and
   * `boosted` when it rode a momentum window.
   */
  companion: {
    id: string;
    /** Which of her skills was thrown, by kind. */
    skill: CompanionSkillKind;
    x: number;
    y: number;
    color: number;
    boosted: boolean;
    /** The share the momentum window added: a quarter by autopilot, half by hand. */
    bonus: number;
    /** Thrown by the player's own hand: her cast ceremony preempts the queued autopilot ones. */
    manual: boolean;
  };
  /** The party's clock filled: a cast is waiting, and `id` is whose turn it is. */
  companionReady: { id: string };
  /** An interference field opened where it was told of: `spin` is which way it bends the balls. */
  jam: { x: number; y: number; r: number; spin: number };
  /** A marked ball was rewritten into one of her own shots from where it flew. */
  steal: { x: number; y: number };
  /** A stolen shot the paddle blocked: the ball it was made from is back. */
  reclaim: { x: number; y: number };
  /** A shockwave of song struck its beat: where the band stood, and whether the paddle blocked it. */
  song: { x: number; y: number; width: number; depth: number; blocked: boolean };
  /** Her great sword came down, or struck its beat where it stands: the patch it fell on, in her light. `blocked` is whether the paddle held the blade, on beats. */
  plunge: {
    x: number;
    y: number;
    width: number;
    depth: number;
    moment: 'fall' | 'beat';
    color: number;
    blocked?: boolean;
  };
  /**
   * Her hexagon ward was raised, took a blow for her, or fell — `break` spent by blows, `fade`
   * by its own clock. `faces` is how many it has left as of the moment. `side` is `'player'`
   * when the ward is 日和's thrown for the player about the paddle, not one of her own.
   */
  ward: {
    kind: 'raise' | 'absorb' | 'break' | 'fade';
    x: number;
    y: number;
    faces: number;
    side?: 'player';
    /** Who the player's wall belongs to, where the renderer reads it (`companionSkills.ts`). */
    look?: 'clock' | 'hexa';
  };
  /** 卡奥斯's chimera for the player (`companionSkills.ts`): hung, bloomed, and gone out. */
  chimera: { kind: 'bloom' | 'fade'; x: number; y: number; r: number; color: number };
  /**
   * 妮姆芙's domain for the player (`companionSkills.ts`'s `hack`): opened across the field at
   * `y`, a shot taken where it flew, and closed — spent by what it took, or out with its time.
   */
  hack: { kind: 'open' | 'take' | 'close'; x: number; y: number; color: number };
  /** A wind rose where it was told of: `dir` is which way it runs across the field. */
  gale: { dir: number; seconds: number; x: number; y: number };
  /**
   * Her clock turned back: the picture she was showing, the one she went back to, and how much
   * of her came back with it. `soft` is the turn she makes for the player (`companionSkills.ts`'s
   * `rewind`): the same wheel, a breath of it.
   */
  rewind: {
    x: number;
    y: number;
    from: number | null;
    to: number | null;
    gained: number;
    color: number;
    soft?: boolean;
  };
}

export function comboTierOf(combo: number): number {
  let tier = -1;
  for (let i = 0; i < COMBO_TIERS.length; i++) {
    if (combo < (COMBO_TIERS[i]?.at ?? Infinity)) break;
    tier = i;
  }
  return tier;
}

/**
 * What one blow on a part of hers rides in with: the death procs a shattered brick would run, so
 * a part torn off whole is mourned by the same protocols that mourn a brick (`processDeath` is the
 * wall's copy of this). Built by the caller — a ball hit knows its ball; a DoT tick knows neither.
 */
interface CharacterBlowRide {
  /** Attack power behind the blow, before her defence — what her destruction procs scale from. */
  power: number;
  /** The ball behind the blow, when there was one: only a ball's kill splits children. */
  ball: Ball | null;
  /** True when the blow arrived inside an explosion: its proc pays base power, not the blast. */
  fromExplosion: boolean;
  /** Whether the part carried corrosion / burn before this blow landed — a Contagion trigger. */
  corroded: boolean;
  burning: boolean;
  /** The corrosion share of a DoT tick's damage, for the HUD's green number. */
  poison?: number;
}

const BLOW_RIDE_NONE: CharacterBlowRide = {
  power: 0,
  ball: null,
  fromExplosion: false,
  corroded: false,
  burning: false,
};

/**
 * One level of play: bricks, balls, hazards, the paddle and every rule that binds them.
 *
 * The world is plain data + logic with no rendering or DOM access, so it runs identically
 * in the browser and in a headless test.
 */
export class World {
  readonly events = new Emitter<WorldEvents>();
  tricks?: TrickPlay;
  drive?: DrivePlay;
  rally: BossRally | null = null;
  private rallyTurn = 0;
  private rallyCd = 0;
  /**
   * The build this world was opened with. Mutable on purpose: the swarm's single world re-reads
   * the run's deal in `refreshBuild` after every draft, since it never gets the fresh world a
   * level run's picks ride on.
   */
  stats: BuildStats;
  /** Temporary buffs in force, in the order their capsules were collected. Empty for most of a level. */
  buffs: ActiveBuff[] = [];
  /** When true the paddle drives itself (attract-mode demo, headless tests, autopilot debugging). */
  bot: boolean;
  /**
   * When true the driving paddle is also a mediocre player: it thinks in slow slices and
   * sometimes stops watching the bullets, so its shield actually drops. The lens the risk-school
   * upgrades are balanced through — a perfect player never pays their price nor collects their
   * pay. Opt-in only; every sharp-bot anchor assumes the default.
   */
  readonly botSloppy: boolean;
  /**
   * When true a full meter fires itself the frame it fills — the starter screen's switch
   * (`SessionOptions.autoOverdrive`). The bot behaves this way whatever it says.
   */
  readonly autoOverdrive: boolean;
  /** The sloppy bot's own stream: its slips are seeded, and never disturb the simulation's rolls. */
  readonly botRng: RNG;
  /** Attention state of the sloppy bot: when it thinks next, and whether it is watching the bullets. */
  readonly botMind: { due: number; blind: boolean; wobble: number } = { due: 0, blind: false, wobble: 0 };

  state: LevelState = 'intro';
  /** Seconds of active play (excludes the launch countdown). */
  time = 0;
  fieldOffset = 0;
  /** Recent hits per second, smoothed. Drives overdrive charging so the meter fills in roughly constant time. */
  hps = 6;

  bricks: Brick[] = [];
  balls: Ball[] = [];
  pickups: Pickup[] = [];
  bullets: Bullet[] = [];
  /** The later waves of an attack already thrown, each counted down and fired from wherever she stands then (`bossShots.ts`). */
  private shotQueue: Queued[] = [];
  /** The beams an attack has told of, each counted down to its strike (`bossShots.ts`). */
  private beamList: (BeamTell & { damage: number })[] = [];
  /** The interference fields standing, each counted down to its expiry (`bossShots.ts`). */
  private jamList: JamZone[] = [];
  /** The patches standing and striking — songs poured, cleaves fallen, or still on their way (`bossShots.ts`). */
  private strikeList: StrikeField[] = [];
  /** The wind blowing over the field, where one is (`bossShots.ts`'s gale); null when the air is still. */
  private galeZone: GaleZone | null = null;
  /** Scratch for the flight modules: how far a step moved a shot beyond its own velocity. */
  private readonly drift: FlightDrift = { dx: 0, dy: 0 };
  holes: Hole[] = [];
  pools: FirePool[] = [];
  shards: Shard[] = [];
  singularity: { t: number; tick: number } | null = null;
  boss: BossState | null = null;
  /** The character boss of this level, when it has one. Null on every lattice level. */
  character: CharacterBoss | null = null;
  /**
   * The character bosses this run has put down, in the order she fell. `finish.ts` folds these
   * into the save's defeat record when the run settles; a run that does not score (training, a
   * fixed-seed probe) never reaches that fold, so gallery practice does not light cards.
   */
  readonly bossesDowned: string[] = [];
  /** The run's difficulty tier: paddle width, ball speed, fire rate, ball purges all scale from it. */
  readonly diff: Difficulty;
  /** Countdown to the next surplus-ball purge. Idle when the tier disables purges. */
  private purgeT = 0;

  paddle: Paddle = {
    x: ARENA_W / 2,
    y: PADDLE_Y,
    halfW: PADDLE_W / 2,
    vx: 0,
    targetX: ARENA_W / 2,
    flash: 0,
    squash: 0,
  };
  input: PaddleInput = { x: null, left: false, right: false };

  combo = 0;
  comboTimer = 0;
  private comboCarry = 0;
  private comboCarryUntil = 0;
  comboTier = -1;
  maxCombo = 0;
  hp: number;
  readonly maxHp: number;
  damageTaken = 0;
  /**
   * The shield's changes this level, oldest first: what it stood from each moment it moved until
   * the next. Kept for 日和's clock (`companionSkills.ts`'s `rewind`), which turns the shield back
   * to what it was — the opening value standing for every moment before the first change.
   */
  private shieldTrail: { t: number; hp: number }[] = [];

  /** Overdrive meter, 0..100. */
  energy = 0;
  odActive = false;
  odT = 0;
  /** Seconds of time stop remaining. */
  timeStop = 0;
  supplyBoost = 0;
  supplyStop = 0;

  get supplyPower(): number {
    return this.supplyBoost > 0 ? 1.25 : 1;
  }

  activateSupply(item: NonNullable<Run['queuedSupply']>): boolean {
    if (item === 'boost') this.supplyBoost = 6;
    else if (item === 'stop') this.supplyStop = 2;
    else return this.supplyPulse();
    return true;
  }

  // Bypass break rewards and chains. The normal sweep and level transition run next step.
  private supplyPulse(): boolean {
    const boss = this.character;
    if (boss && !boss.state.defeated) {
      const parts = boss.def.parts.filter((p) => characterPartStands(boss, p.id));
      if (!parts.length) return false;
      for (const { id } of parts) wearCharacterPart(boss, id, blowsLeft(boss, id) * 0.12, 1);
      return true;
    }
    const lattice = this.boss && !this.boss.dead;
    const targets = this.bricks.filter((b) => !b.dead && (lattice ? b.boss : !b.boss));
    if (!targets.length) return false;
    if (lattice && this.boss) {
      for (const brick of targets) brick.hp *= 0.88;
      this.boss.hp = targets.reduce((sum, b) => sum + b.hp, 0);
    } else {
      for (const brick of targets) brick.dead = true;
    }
    return true;
  }

  totalDamage = 0;
  /** Damage dealt this level, by the `DamageSource` categories — folded into the run when the level ends. */
  dealtBy: DealtBy = emptyDealt();
  killed = 0;
  /** Bricks this level started with, plus everything summoned since. Denominator of the level progress bar. */
  brickTotal = 0;
  /** Run-wide play counters, folded into the run when the level ends. Milestone food. */
  perfects = 0;
  capsules = 0;
  overdrives = 0;
  reactions = 0;
  bosses = 0;
  /** Shots the paddle stopped, and how many of those stopped dead on its centre. */
  blocks = 0;
  perfectBlocks = 0;
  /** Blocked shots batted back by 「弹反协议」 while a charge held. */
  parries = 0;
  /**
   * Whether this level has anything that fires at the paddle — the level's own cast, or, in the
   * swarm, whatever its waves have standing right now (a turret that just poured in counts, one
   * long gone does not). A shield against nothing is not offered.
   */
  get hasGunners(): boolean {
    if (this.level.boss !== null) return true;
    if (this.level.cells.some((cell) => cell.type === 'turret')) return true;
    return this.bricks.some((brick) => !brick.dead && !brick.boss && brick.type === 'turret');
  }

  private introT = 1.0;
  private clearT = 0;
  private deathT = 0;
  private invuln = 0;
  private timeStopCd = 0;
  private laserCd = 1;
  private orbitalCd = 2.5;
  private hitAcc = 0;
  private hpsT = 0;
  /** 「续战核心」 carried: the run's first lethal hit restores shield instead of ending it. */
  private readonly secondWind: boolean;
  private deathQueue: { brick: Brick; ctx: DamageCtx }[] = [];
  private flushing = false;
  private scheduler: { t: number; fn: () => void }[] = [];

  /** `stats` with the active buffs folded in; what the simulation reads. Points at `stats` itself while none run. */
  private liveStats: BuildStats;
  /** Own stream, so capsules never disturb the rolls the brick field already makes. */
  private readonly buffRng: RNG;
  /** Level time at which the next capsule is due. */
  private buffAt: number;
  private lastBuff: BuffId | null = null;
  /** A split capsule was collected while no real ball was in flight; fork the first one that launches. */
  private pendingSplit = false;
  private thunderCd = THUNDER_INTERVAL;
  /** Bricks shattered when Overdrive began, and how far Critical Mass has stretched it. */
  private odKills = 0;
  private odBonus = 0;
  // ── 弹反协议 (Riposte) ──
  /** Charges left to bat a blocked shot back. Public: the HUD may show it, tests read it. */
  parryCharges = 0;
  /** Countdown to the next charge. Held full while at cap, so a spent charge waits the whole clock. */
  private parryCd = 0;
  // ── 弱点标线 (Weak Line) ──
  /** The lattice row currently marked vulnerable, −1 when none. Public: the scene draws its band. */
  markedRow = -1;
  /** 「精准标记」: the column marked alongside the row, −1 when none or without the upgrade. */
  markedCol = -1;
  /**
   * The part of hers the line falls on where there is no wall to read — a character boss's level
   * has no rows, so the densest row of nothing is her lowest standing part. Null on a wall level.
   * Public: the scene draws the ring, tests read it.
   */
  markedPart: BossPartId | null = null;
  /** Seconds the mark has left. */
  markT = 0;
  /** Countdown to the next mark. */
  private markCd = 0;
  /** The column of the brick shattered most recently: where the next Pinpoint pin goes. */
  private lastBreakCol = -1;
  // ── 伙伴 (Companions) ──
  /** The party carried into this level, in the order they take their turns. */
  readonly party: readonly CompanionPick[];
  /** The lights of a cast on their way (`companionSkills.ts`). Drawn by the scene; hit nothing a ball does. */
  companionShots: CompanionShot[] = [];
  /** 诺瓦's column, while it runs. */
  companionBeam: CompanionBeam | null = null;
  /** 妮姆芙's Paradise Songs, while they pour and pulse. */
  companionSongs: CompanionSong[] = [];
  /** 阿斯特蕾亚's Super-Vibrating Photon Swords, while they thrust and strike. */
  companionPlunges: CompanionPlunge[] = [];
  /** 日和's lanes of lightning for the player, from the telling to the last bolt (`companionSkills.ts`). */
  companionBolts: CompanionBolt[] = [];
  /**
   * The wall thrown for the player — 日和's cube laid flat across the line, or 伊卡洛斯's Aegis —
   * taking a blow for the player with every face (`damagePlayer`), and taking the enemy's shots
   * at the paddle's line outright (`updateBullets`). `gone` keeps where on the field each blow
   * fell — the wall does not follow the paddle, so the spots stay put. Null where none stands.
   */
  playerWard: WardState | null = null;
  /** 卡奥斯's burning embers for the player, from the bloom to the last beat (`companionSkills.ts`). */
  companionChimeras: CompanionChimera[] = [];
  /**
   * 妮姆芙's hacking domain thrown for the player (`companionSkills.ts`): a band across the lower
   * field taking the enemy's shots under it, each rewritten into a light sent back up the field.
   * Null where none stands.
   */
  companionHack: HackField | null = null;
  /** Casts made and hits landed this level. Public: the HUD may say so, tests read them. */
  companionCasts = 0;
  companionHits = 0;
  /** Seconds left of the momentum window a perfect catch or a parry opened. */
  private momentumT = 0;
  /** The player's own last perfect touch — catch, parry or centre block. Only a
   * hand-thrown cast reads it. */
  private handT = 0;
  /** How long each automatic companion has waited for a window, by her place in the party. */
  private autoHold: number[] = [];
  // ── 连波 (Swarm) ──
  /** The swarm feed, when this level is one: bricks pour in from above, there is no level to clear. Its knobs are the run's variant's (`swarmFeed`). */
  readonly stream: SwarmFeed | null;
  /** Waves poured so far, including the one standing. Drives the HUD, the scaling and the boss ladder. */
  streamWave = 0;
  /** Waves the session still owes the run's level count — one per wave, folded when the boss falls or the wall empties. */
  streamWavesDone = 0;
  /** Level time of the last pour: the feed's clock reads this. */
  private streamPourAt = 0;
  /** Whether the build may show a character boss at all (`opts.character`), for the swarm ladder. */
  private readonly allowCharacter: boolean;
  /**
   * How many cards the swarm has dealt this build so far: the session keeps it current, and it
   * is the feed's own depth for whatever is priced against the player rather than against the
   * wave — a character boss, who wears by the blow. Zero everywhere else.
   */
  buildDepth = 0;
  /**
   * The swarm's clock on the character boss standing (the feed's `hersSeconds`): how long she has
   * stood, and — once her half time is past — how many blows a second the clock itself wears her
   * (negative until then). Splash on her is paced off `hersSplash`, refilled as time passes.
   */
  private hersStood = 0;
  private hersTireRate = -1;
  private hersTireT = 0;
  private hersSplash = 0;
  /** Own stream, so the wave walls are fixed by the seed and never by how the player played. */
  private readonly streamRng: RNG | null = null;
  /**
   * The field's descent right now: the level's own on every other mode, the current wave's curve
   * in the swarm — where it climbs as the run deepens.
   */
  private descentNow = 0;

  constructor(
    readonly run: Run,
    readonly level: LevelPlan,
    readonly rng: RNG,
    opts: {
      bot?: boolean;
      botSloppy?: boolean;
      /** A full overdrive meter fires itself the frame it fills (`SessionOptions.autoOverdrive`). */
      autoOverdrive?: boolean;
      difficulty?: Difficulty;
      startEnergy?: number;
      secondWind?: boolean;
      /** A character boss stands on this level. The level plan will name her in time. */
      character?: boolean;
      /** Forces this cast instead of the loop's own. Training ground only. */
      characterDef?: CharacterDef;
      /** The companions carried into the level (`companions.ts`). Unknown ids are dropped. */
      party?: readonly CompanionPick[];
      /** Swarm mode's feed: bricks keep pouring in from above, never a level to clear. */
      stream?: SwarmFeed;
      /** Swarm cards dealt before this world opened: a resumed run's build depth. */
      buildDepth?: number;
      /** The swarm wave a resumed run reopens on: poured in whole, on an empty field. */
      resumeWave?: number;
    } = {},
  ) {
    // Ids restart with the world: brick, ball and bullet ids read the same in a fresh process
    // as in one that has already played a hundred levels (see `resetIds` in entities.ts).
    resetIds();
    this.party = (opts.party ?? []).filter((pick) => isCompanionId(pick.id));
    // A companion the run has not charged yet opens at her place's share of a clock
    // (`START_CHARGE`): part-charged is part-charged on the very first frame of play.
    this.party.forEach((pick, at) => {
      if (!(pick.id in run.companionT))
        run.companionT[pick.id] =
          COMPANION_COST *
          run.stats.companionCdMult *
          (START_CHARGE[Math.min(at, START_CHARGE.length - 1)] ?? 0.5);
    });
    this.stats = run.stats;
    this.liveStats = run.stats;
    this.buffRng = rng.fork();
    this.buffAt = this.buffRng.range(BUFF_FIRST_MIN, BUFF_FIRST_MAX);
    this.diff = opts.difficulty ?? difficultyOf('standard');
    this.bot = opts.bot ?? false;
    this.botSloppy = opts.botSloppy ?? false;
    this.autoOverdrive = opts.autoOverdrive ?? false;
    // Its own stream, hashed off the run — `fork()` would consume the level's, and every slip
    // of a mediocre paddle must never reshuffle the simulation that watches it.
    this.botRng = new RNG(hashCombine(run.seed, level.index, 0xb07));
    this.energy = opts.startEnergy ?? 0;
    this.secondWind = opts.secondWind ?? false;
    this.maxHp = run.maxHp;
    this.hp = Math.min(run.hp, run.maxHp);
    this.shieldTrail.push({ t: 0, hp: this.hp });
    if (this.stats.timeStopInterval > 0) this.timeStopCd = Math.max(5, this.stats.timeStopInterval - 8);
    if (this.stats.singularity) this.singularity = { t: 0, tick: 0 };
    // A protocol that waits on a clock starts wound up: charges full at the gate, the first
    // mark a breath after the field settles.
    if (this.stats.riposte > 0) this.parryCharges = this.stats.riposte;
    if (this.stats.weakLine > 0) this.markCd = 1.5;
    this.paddle.halfW = (PADDLE_W / 2) * this.stats.paddleWidth * this.diff.paddleMult;
    if (this.diff.purgePeriod > 0) this.purgeT = this.diff.purgePeriod * 0.6;
    // A character boss rules some of the boss sectors: there she takes the lattice boss's place —
    // same slot, same slot number, a very different fight. The campaign casts her own level; past
    // it the endless boss levels alternate, hers and the lattice's (`characterFor`). The plan
    // still carries the lattice def (its name and code stay), and the world below spawns her
    // instead of its bricks. `opts.character` is the build's hand raised: only a build that can
    // show her offers her. `opts.characterDef` is the training ground's say on *who* stands there.
    const cast = opts.characterDef ?? characterFor(this.level.index);
    // A character the training ground named fights at her own home level, wherever she was put:
    // her attacks are kept for rungs (`hasAtLevel`), and a boss lent to the tenth level would
    // lose everything her later rungs bring — the ground exists to see her whole kit, not the
    // slice a lower level allows. Her durability was always cut at home (`startCharacterBoss`).
    const fightLevel = opts.characterDef ? homeLevelOf(opts.characterDef) : this.level.index;
    this.character =
      opts.character && this.level.boss !== null && cast
        ? startCharacterBoss(cast, fightLevel, this.diff.bulletMult)
        : null;
    // The swarm feed takes the level's opening wall as its first wave — but where a boss wave is
    // due first, the wall waits: the boss alone walks in, and the bricks pour after she falls.
    this.stream = opts.stream ?? null;
    this.allowCharacter = opts.character ?? false;
    this.descentNow = this.level.descent;
    if (this.stream) {
      // Its own stream, hashed off the run and the level: the same seed draws the same wave
      // walls, whatever the player did — the resume contract, kept for a level without end.
      this.streamRng = new RNG(hashCombine(this.run.seed, this.level.index, 0x5477));
      this.buildDepth = Math.max(0, Math.floor(opts.buildDepth ?? 0));
      const resume = Math.max(1, Math.floor(opts.resumeWave ?? 1));
      if (resume > 1) {
        // A resumed feed stands back where the snapshot left it: the waves before it are drawn
        // and dropped, so the stream lands on the same walls it would have poured untouched,
        // and the wave the snapshot stood on pours in whole over an empty field.
        for (let wave = 2; wave < resume; wave++) {
          if (wave % this.stream.bossEvery !== 0)
            buildWaveCells(this.waveLevel(wave), this.streamRng, this.diff);
        }
        this.streamWave = resume - 1;
        this.spawnWave();
      } else {
        this.buildBricks();
        this.streamWave = 1;
        this.descentNow = this.swarmDescentAt(this.waveLevel(1));
        if (this.streamWave % this.stream.bossEvery === 0 && !this.character) this.openBossWave();
      }
    } else {
      this.buildBricks();
    }
    this.spawnBalls();
    this.dockBalls();
  }

  /** The build as it plays right now: `stats` plus whatever temporary buffs modify. Read this, never `stats`, for anything a capsule can change. */
  get live(): BuildStats {
    return this.liveStats;
  }

  get score(): number {
    return this.run.score;
  }

  // ───────────────────────────── setup ─────────────────────────────

  private buildBricks(): void {
    const { hpUnit, modifier, bossScale } = this.level;
    // Where she stands, the lattice boss's body is not built: its cells all carry boss roles, and
    // those are her fight now. Nothing else is skipped.
    const cells = this.character ? this.level.cells.filter((cell) => !cell.role) : this.level.cells;
    for (const cell of cells) {
      const part = cell.role ? BOSS_HP[cell.role] * bossScale : BRICK_HP[cell.type];
      const hp = Math.max(1, Math.round(hpUnit * part));
      const brick = makeBrick({
        col: cell.col,
        row: cell.row,
        type: cell.type,
        hp,
        color: cell.color,
        seed: this.rng.next(),
        bossRole: cell.role,
      });
      if (modifier?.id === 'stealth' && this.rng.chance(0.4)) brick.cloaked = true;
      this.bricks.push(brick);
    }
    this.wireMechanisms();
    this.brickTotal = this.bricks.length;
    // Where she stands there is no lattice boss state: its sway loop, summons and shots all hang
    // off it, and her fight runs instead.
    const boss = this.character ? null : this.level.boss;
    if (boss) {
      const maxHp = this.bricks.reduce((sum, brick) => sum + brick.hp, 0);
      this.boss = {
        def: boss,
        x: 0,
        y: 0,
        t: 0,
        phase: 1,
        hp: maxHp,
        maxHp,
        parts: this.bricks.length,
        speed: 1,
        summonCd: boss.summonInterval * 0.6,
        shootCd: 2,
        attackAt: 0,
        enraged: false,
        dead: false,
      };
    }
  }

  /**
   * 「机关砖」 post-pass over the freshly built wall: generators hand their neighbours shields,
   * and portal twins link up. Portals pair in build order — decorate placed them two at a time,
   * so consecutive portals in the wall are twins; an odd tail (no distant cell was left) stays
   * unlinked and behaves as a plain brick. Boss bodies never carry mechanisms.
   */
  private wireMechanisms(): void {
    wireWaveBricks(this.bricks, this.bricks, this.level.index);
  }

  private spawnBalls(): void {
    const s = this.live;
    const radius = BALL_RADIUS * s.ballRadius;
    const add = (ghost: boolean, dock: number): void => {
      const ball = makeBall({
        x: this.paddle.x,
        y: this.paddle.y - PADDLE_H / 2 - radius,
        angle: -Math.PI / 2,
        speed: BALL_SPEED,
        radius,
        mult: ghost ? s.ghostRatio : 1,
        ghost,
        dock,
      });
      ball.guided = s.guidedCharges;
      ball.docked = true;
      this.balls.push(ball);
    };
    let dock = 0;
    for (let i = 0; i < s.ballCount; i++) {
      add(false, dock++);
      if (s.ghostRatio > 0) add(true, dock++);
    }
  }

  /**
   * Brings the ball pool, the paddle and the one-shot abilities up to the build as it stands
   * right now. Called after a swarm draft: a level run rebuilds its world at every pick, but the
   * swarm's single world would otherwise never see 「镜像宇宙」's ghosts, a wider paddle or the
   * singularity at all. Nothing in flight is touched — the pool is topped up, not reset.
   */
  refreshBuild(): void {
    this.tricks?.refresh();
    // The session's refreshStats deals a fresh stats object every time; the swarm's single world
    // must re-read the run's build here, or everything below (and every per-frame reader of
    // `stats`) would keep seeing the snapshot the world was born with.
    this.stats = this.run.stats;
    this.refreshLive();
    const s = this.live;
    // The paddle: width cards take hold at once, mid-fight.
    this.paddle.halfW = (PADDLE_W / 2) * s.paddleWidth * this.diff.paddleMult;
    // The one-shot ability states the constructor seeds: a card picked mid-run seeds them here.
    if (s.singularity && !this.singularity) this.singularity = { t: 0, tick: 0 };
    if (this.stats.riposte > 0 && this.parryCharges === 0 && this.parryCd === 0) {
      this.parryCharges = this.stats.riposte;
    }
    if (this.stats.weakLine > 0 && this.markT <= 0 && this.markedRow < 0 && this.markCd <= 0) {
      this.markCd = 1.5;
    }
    // The ball pool: how many real balls and mirror ghosts the build asks for, and how many the
    // field holds (a dead ball awaiting respawn still counts — it is already part of the pool).
    const radius = BALL_RADIUS * s.ballRadius;
    let real = 0;
    let ghosts = 0;
    for (const ball of this.balls) {
      if (ball.child || ball.voided) continue;
      if (!ball.alive && ball.respawnT <= 0) continue;
      ball.radius = radius;
      if (ball.ghost) {
        ghosts++;
        ball.mult = s.ghostRatio;
      } else {
        real++;
        ball.guided = s.guidedCharges;
      }
    }
    // Renumber the parked balls compactly, so the new ones join without leaving dock gaps.
    let dock = 0;
    for (const ball of this.balls) {
      if (ball.alive && ball.docked && !ball.child && !ball.voided) ball.dock = dock++;
    }
    const add = (ghost: boolean): void => {
      // The pool cap rules here as it rules the capsules: a storm of split twins is no reason
      // to pour a build's full roster in on top of it.
      if (this.balls.length >= MAX_BALLS) return;
      const ball = makeBall({
        x: this.paddle.x,
        y: this.paddle.y - PADDLE_H / 2 - radius,
        angle: -Math.PI / 2,
        speed: BALL_SPEED,
        radius,
        mult: ghost ? s.ghostRatio : 1,
        ghost,
        dock: dock++,
      });
      ball.guided = s.guidedCharges;
      ball.docked = true;
      this.balls.push(ball);
    };
    while (real < s.ballCount) {
      add(false);
      real++;
    }
    const ghostsWanted = s.ghostRatio > 0 ? s.ballCount : 0;
    while (ghosts < ghostsWanted) {
      add(true);
      ghosts++;
    }
    this.dockBalls();
    // Mid-run reinforcements launch at once: `launchAll` fires only at a level's opening, so a
    // swarm world would otherwise leave them parked until a ball happened to be lost — and a
    // clean field never loses one.
    const incoming = this.balls.filter((ball) => ball.alive && ball.docked && !ball.launchedOnce);
    if (incoming.length > 0 && this.state === 'playing') {
      const steered = incoming.filter((ball) => isGuided(ball, this.live.homing));
      incoming.forEach((ball) => {
        const rank = steered.indexOf(ball);
        const spread =
          rank < 0
            ? 0
            : steered.length === 1
              ? this.rng.range(-0.25, 0.25)
              : ((rank / (steered.length - 1)) * 2 - 1) * 0.95;
        const angle = -Math.PI / 2 + spread;
        ball.speed = this.ballSpeed();
        ball.vx = Math.cos(angle) * ball.speed;
        ball.vy = Math.sin(angle) * ball.speed;
        ball.docked = false;
        ball.launchedOnce = true;
      });
      this.events.emit('launch', { count: incoming.length });
    }
  }

  /**
   * Parked balls ride on the paddle until launch, in rows of nine centred on it. A lone ball sits
   * dead centre: where the player sees it is exactly where the launch comes from.
   */
  private dockBalls(): void {
    const paddle = this.paddle;
    const parked = this.balls.filter((ball) => ball.docked);
    const pitch = Math.min(16, (paddle.halfW * 2) / 10);
    for (const ball of parked) {
      const row = Math.floor(ball.dock / 9);
      const inRow = Math.min(parked.length, (row + 1) * 9) - row * 9;
      ball.x = paddle.x + ((ball.dock % 9) - (inRow - 1) / 2) * pitch;
      ball.y = paddle.y - PADDLE_H / 2 - ball.radius - row * 20;
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  /** Current ball speed: base × upgrades × buffs × overdrive × level modifier. */
  ballSpeed(): number {
    return (
      BALL_SPEED *
      this.live.ballSpeed *
      (this.odActive ? 1.22 : 1) *
      this.level.speedMult *
      this.diff.ballSpeedMult
    );
  }

  /**
   * Fires every parked ball. Without guidance a ball goes straight up, perpendicular to the
   * paddle: aiming is the player's, by parking the paddle under the brick they want hit. Guidance
   * is the one thing that chooses a direction of its own, and a guided launch keeps its scatter —
   * a volley fans out, because balls leaving side by side on one heading would all lock the same
   * brick. `respawn` follows the same rule for a single ball.
   */
  private launchAll(): void {
    const docked = this.balls.filter((ball) => ball.alive && ball.docked);
    const steered = docked.filter((ball) => isGuided(ball, this.live.homing));
    docked.forEach((ball) => {
      // Guided balls take their place in the fan by their rank among themselves, so it stays even.
      const rank = steered.indexOf(ball);
      const spread =
        rank < 0
          ? 0
          : steered.length === 1
            ? this.rng.range(-0.25, 0.25)
            : ((rank / (steered.length - 1)) * 2 - 1) * 0.95;
      const angle = -Math.PI / 2 + spread;
      ball.speed = this.ballSpeed();
      ball.vx = Math.cos(angle) * ball.speed;
      ball.vy = Math.sin(angle) * ball.speed;
      ball.docked = false;
      ball.launchedOnce = true;
    });
    this.state = 'playing';
    this.events.emit('launch', { count: docked.length });
  }

  // ───────────────────────────── main update ─────────────────────────────

  update(dt: number): void {
    if (this.state === 'cleared' || this.state === 'dead') return;
    this.decayVisuals(dt);
    this.updatePaddle(dt);

    if (this.state === 'intro') {
      this.introT -= dt;
      this.dockBalls();
      if (this.introT <= 0) this.launchAll();
      return;
    }

    // An opening draft can rebuild the world. Spend the reservation only once play starts.
    if (this.state === 'playing' && this.run.queuedSupply && this.activateSupply(this.run.queuedSupply)) {
      this.run.queuedSupply = null;
    }
    this.stepCaching = true;
    try {
      this.time += dt;
      this.trackShield();
      if (this.combo > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.breakCombo();
      }
      if (this.invuln > 0) this.invuln -= dt;
      if (this.odActive) {
        this.odT -= dt;
        if (this.odT <= 0) this.endOverdrive();
        else this.tickCriticalMass();
      }
      this.tickBuffs(dt);
      this.updateHps(dt);
      const supplyFrozen = this.supplyStop > 0;
      if (this.supplyStop > 0) this.supplyStop = Math.max(0, this.supplyStop - dt);
      else this.updateTimeStop(dt);
      this.tickPurge(dt);
      this.tickParry(dt);
      this.tickMark(dt);
      this.tickCompanions(dt);

      const dying = this.state === 'dying';
      if (!dying) {
        this.tricks?.update();
        // Time stop freezes everything the enemy does; everything the player owns keeps running.
        if (this.timeStop <= 0 && !supplyFrozen) this.updateEnemies(dt);
        this.updateZones(dt);
        this.updateAbilities(dt);
        this.drive?.update(dt);
        this.updateBalls(dt);
        if (this.pendingSplit) this.splitBalls();
        this.updateShards(dt);
      }
      tickStatuses(this, dt);
      this.updatePickups(dt);
      this.runScheduler();
      this.sweepDead();
      if (this.supplyBoost > 0) this.supplyBoost = Math.max(0, this.supplyBoost - dt);

      if (this.state === 'clearing') {
        this.clearT -= dt;
        if (this.clearT <= 0) this.state = 'cleared';
      } else if (dying) {
        this.deathT -= dt;
        if (this.deathT <= 0) {
          this.state = 'dead';
          this.events.emit('dead', {});
        }
      } else if (this.state === 'playing') {
        this.checkClear();
      }
    } finally {
      this.stepCaching = false;
      this.discCache = null;
    }
  }

  /** `tryOverdrive` is the player's one active decision: spend a full meter on a burst window. */
  tryOverdrive(): boolean {
    if (this.odActive || this.energy < 100 || this.state !== 'playing') return false;
    this.odActive = true;
    this.odT = OVERDRIVE_DURATION * this.stats.odDurationMult;
    this.odKills = this.killed;
    this.odBonus = 0;
    this.energy = 0;
    this.overdrives++;
    this.events.emit('overdrive', 'start');
    return true;
  }

  /** How long the current Overdrive window was stretched to — Critical Mass extensions included. */
  get odMax(): number {
    return OVERDRIVE_DURATION * this.stats.odDurationMult + this.odBonus + (this.tricks?.extension ?? 0);
  }

  private endOverdrive(): void {
    this.odActive = false;
    this.odT = 0;
    this.events.emit('overdrive', 'end');
    // Afterglow: the spent charge leaves as one shockwave through every brick on the field. Only
    // when the window ran its course — a level ending or a run ending has nothing left to sweep.
    if (this.live.afterglow && this.state === 'playing') {
      explode(
        this,
        this.paddle.x,
        this.paddle.y,
        AFTERGLOW_RADIUS,
        basePower(this) * AFTERGLOW_DAMAGE,
        0x9ff3ff,
        'nova',
      );
    }
  }

  /** Critical Mass: every few bricks shattered while Overdrive runs keep it running a little longer. */
  private tickCriticalMass(): void {
    if (!this.live.criticalMass || this.odBonus >= CRITICAL_MASS_CAP) return;
    if (this.killed - this.odKills < CRITICAL_MASS_KILLS) return;
    this.odKills += CRITICAL_MASS_KILLS;
    this.odBonus = Math.min(CRITICAL_MASS_CAP, this.odBonus + CRITICAL_MASS_BONUS);
    this.odT += CRITICAL_MASS_BONUS;
  }

  private decayVisuals(dt: number): void {
    for (const brick of this.bricks) {
      if (brick.dead) continue;
      if (brick.flash > 0) brick.flash = Math.max(0, brick.flash - dt * 7);
      if (brick.scale !== 1) brick.scale = damp(brick.scale, 1, 18, dt);
      if (brick.kx !== 0) brick.kx = damp(brick.kx, 0, 14, dt);
      if (brick.ky !== 0) brick.ky = damp(brick.ky, 0, 14, dt);
    }
    this.paddle.flash = Math.max(0, this.paddle.flash - dt * 4);
    this.paddle.squash = damp(this.paddle.squash, 0, 14, dt);
    for (const ball of this.balls) if (ball.squash > 0) ball.squash = Math.max(0, ball.squash - dt * 9);
  }

  private updatePaddle(dt: number): void {
    const paddle = this.paddle;
    // Eased: a capsule stretching the paddle should read as the paddle growing, not being swapped.
    const want = Math.min(MAX_PADDLE_HALF, (PADDLE_W / 2) * this.live.paddleWidth * this.diff.paddleMult);
    paddle.halfW = Math.abs(paddle.halfW - want) < 0.01 ? want : damp(paddle.halfW, want, 18, dt);
    const min = WALL + paddle.halfW;
    const max = ARENA_W - WALL - paddle.halfW;

    let target = paddle.targetX;
    if (this.bot) target = botTarget(this);
    else if (this.input.x !== null) target = this.input.x;
    else if (this.input.left !== this.input.right)
      target = paddle.x + (this.input.right ? 1 : -1) * 1500 * dt;
    target = clamp(target, min, max);

    paddle.targetX = target;
    const before = paddle.x;
    paddle.x = damp(paddle.x, target, 34, dt);
    paddle.vx = dt > 0 ? (paddle.x - before) / dt : 0;

    // The bot presses the button the moment it lights up, like any eager player would — and so
    // does a player who switched the auto-fire on before the run. One frame at full, then it
    // goes; nothing is held back for a better moment.
    if ((this.bot || this.autoOverdrive) && !this.odActive && this.energy >= 100) this.tryOverdrive();
  }

  // ───────────────────────────── combo & meter ─────────────────────────────

  /** Shared by damage and the HUD. Scoring and records always use the actual combo. */
  get comboDamageBonus(): number {
    const bonus = Math.floor(this.combo / 10) * this.live.comboDamagePer10;
    if (this.time >= this.comboCarryUntil) return bonus;
    return Math.max(bonus, this.comboCarry * ((this.comboCarryUntil - this.time) / SWARM_COMBO_FADE));
  }

  addCombo(): void {
    this.combo++;
    this.hitAcc++;
    this.comboTimer = COMBO_TIME;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const tier = comboTierOf(this.combo);
    if (tier > this.comboTier) {
      this.comboTier = tier;
      this.events.emit('comboTier', { tier, combo: this.combo });
    }
    this.gainEnergy(100 / (OVERDRIVE_FILL_SECONDS * Math.max(6, this.hps)));
  }

  private breakCombo(): void {
    // A second break inside this window cannot extend it or bank the carry again.
    if (this.stream && this.time >= this.comboCarryUntil && this.comboDamageBonus > 0) {
      this.comboCarry = this.comboDamageBonus * SWARM_COMBO_KEEP;
      this.comboCarryUntil = this.time + SWARM_COMBO_FADE;
    }
    if (this.combo >= 10) this.events.emit('comboLost', { combo: this.combo });
    this.combo = Math.floor((this.combo * this.live.comboKeepPercent) / 100);
    this.comboTier = comboTierOf(this.combo);
    this.comboTimer = this.combo > 0 ? COMBO_TIME : 0;
  }

  /** Adds (or, with a negative amount, drains) overdrive energy. Gains scale with the build; drains never do. */
  private gainEnergy(amount: number): void {
    if (this.odActive) return;
    if (amount > 0) {
      const s = this.live;
      amount *= 1 + s.odGain;
      if (s.buffPerpetuum && this.buffs.length > 0) amount *= PERPETUUM_GAIN;
      // 「绝境协议」: hanging by the last shield charges twice as fast.
      if (s.breakpoint && this.hp === 1) amount *= BREAKPOINT_OD_GAIN;
    }
    const before = this.energy;
    // The meter is clamped at both ends: gains cap at full, a missed ball after Overdrive must not
    // push it below empty.
    const next = this.energy + amount;
    this.energy = next < 0 ? 0 : Math.min(100, next);
    if (before < 100 && this.energy >= 100) this.events.emit('overdrive', 'ready');
  }

  private updateHps(dt: number): void {
    this.hpsT += dt;
    if (this.hpsT < 0.5) return;
    this.hps = lerp(this.hps, this.hitAcc / this.hpsT, 0.35);
    this.hitAcc = 0;
    this.hpsT = 0;
  }

  // ───────────────────────────── enemies ─────────────────────────────

  private updateEnemies(dt: number): void {
    const modifier = this.level.modifier?.id;
    // The field accelerates once the level has outstayed its welcome — a soft enrage. The swarm
    // needs no such enrage: its pressure is the wave ladder itself, climbing by depth.
    const pressure = this.stream ? 1 : 1 + clamp((this.time - this.level.parTime) / 25, 0, 2.5);
    // A Slow Field build takes the same fraction off everything that moves towards the paddle.
    // `this.boss` keeps her state object after the fall — the descent reads `dead`, not absence.
    const descent = 1 - this.live.slowField;
    if (!this.boss || this.boss.dead) this.fieldOffset += this.descentNow * pressure * descent * dt;

    // The swarm feed: where the field thinned to the threshold and no boss holds it, pour the
    // next wave in. Kept before the brick step so what it spawns is a step nearer, like any
    // wave thrown this step.
    if (this.swarmDue()) this.spawnWave();

    if (this.rallyCd > 0) this.rallyCd -= dt;
    if (this.rally) this.stepRally(dt);
    this.updateBoss(dt);
    this.updateCharacter(dt);
    // The beams an attack has told of hang with the rest of the enemy's world: frozen by a time
    // stop like everything else that means the paddle harm, struck when their hanging is over.
    this.stepBeams(dt);
    // The interference fields she has cast keep standing with the rest of her world too, and go
    // dark the same way — and her songs and her great sword strike on with it all.
    this.stepJam(dt);
    this.stepGale(dt);
    this.stepStrikes(dt);
    // Last, so that a wave thrown this step is not also a step nearer: what comes due leaves now.
    this.fireQueued(dt);

    for (const brick of this.bricks) {
      if (brick.dead) continue;
      if (!brick.boss) {
        brick.baseY += brick.vy * descent * dt;
        // A streamed brick stops at the lattice slot it was poured for, once — then its rest is
        // spent and it rides the field's descent like any other brick of the wall. Keeping the
        // slot forever would yank rebased bricks back up at every pour, and nothing would ever
        // reach the danger line.
        if (brick.restY !== null && brick.baseY >= brick.restY) {
          brick.baseY = brick.restY;
          brick.vy = 0;
          brick.restY = null;
        }
        brick.y = brick.baseY + this.fieldOffset;
        if (brick.y + brick.h / 2 >= DANGER_Y) {
          this.breach(brick);
          continue;
        }
        if (
          modifier === 'regen' &&
          brick.hp < brick.maxHp &&
          brick.burnT <= 0 &&
          brick.poisonT <= 0 &&
          brick.frostT <= 0
        ) {
          brick.hp = Math.min(brick.maxHp, brick.hp + brick.maxHp * 0.025 * dt);
        }
      } else if (brick.y + brick.h / 2 >= DANGER_Y) {
        this.breach(brick);
        continue;
      }
      // 「发条砖」: a traverse across its own row, phase-staggered per brick, that speeds up and
      // widens as the run deepens. The ball's sweep reads brick.x live every sub-step, so a fast
      // wall needs no extra physics — and neither does the aim: guidance locks it like any other.
      if (brick.type === 'clockwork' && !brick.boss) {
        const level = this.stream ? this.waveLevel(this.streamWave) : this.level.index;
        const { omega, amp } = clockworkSway(level);
        brick.x = clamp(
          brick.baseX + Math.sin(this.time * omega + brick.seed * Math.PI * 2) * amp,
          WALL + brick.w / 2 + 2,
          ARENA_W - WALL - brick.w / 2 - 2,
        );
      }
      if (brick.type === 'turret' && !brick.boss && this.state === 'playing' && !this.rally) {
        brick.shootCd -= dt;
        if (brick.shootCd <= 0) {
          brick.shootCd = 3.8 / this.diff.bulletMult;
          this.turretShoot(brick);
        }
      }
    }
    this.updateBullets(dt);
  }

  private breach(brick: Brick): void {
    brick.dead = true;
    this.events.emit('breach', { brick });
    this.damagePlayer(1, { kind: 'breach', x: brick.x });
  }

  damagePlayer(
    amount: number,
    source: { kind: HitKind; origin?: ShotOrigin; x?: number } = { kind: 'debug' },
  ): void {
    if (this.invuln > 0 || this.state !== 'playing') return;
    // A dodge costs nothing — not the shield, not the combo, not the meter — but does claim the
    // grace window, so a row of bricks sinking together is one roll rather than one each.
    if (this.live.evade > 0 && this.rng.chance(this.live.evade)) {
      this.invuln = 0.9;
      this.events.emit('dodge', { x: this.paddle.x });
      return;
    }
    // The wall takes the blow where a face is left to take it: the face is spent where the blow
    // landed, and the grace window is claimed the way a dodge claims it — one row of shots
    // landing together is one face, not three. Nothing else of a hit is paid.
    const ward = this.playerWard;
    if (ward && ward.faces > 0) {
      ward.faces -= 1;
      const x = source.x ?? this.paddle.x;
      const y = this.paddle.y - PADDLE_H / 2;
      // Where on the field the blow fell: the wall does not follow the paddle, so its spots stay.
      ward.gone.push({ x, y: 0 });
      this.invuln = 0.9;
      this.events.emit('ward', { kind: 'absorb', x, y, faces: ward.faces, side: 'player', look: ward.look });
      if (ward.faces === 0) {
        this.playerWard = null;
        this.events.emit('ward', { kind: 'break', x, y, faces: 0, side: 'player', look: ward.look });
      }
      return;
    }
    this.hp -= amount;
    this.damageTaken += amount;
    addTaken(this.run.takenBy, source.kind, amount);
    if (source.origin) {
      const key = sourceKey(source.origin);
      this.run.takenBySource[key] = (this.run.takenBySource[key] ?? 0) + amount;
    }
    this.invuln = 0.9;
    this.breakCombo();
    this.energy = Math.max(0, this.energy - 25);
    this.events.emit('hurt', { amount, kind: source.kind, origin: source.origin, x: source.x });
    let caught = false;
    if (this.hp <= 0) {
      // 「续战核心」: the run's first breach restores shield instead of ending it. The hit still
      // costs what a hit costs — combo, meter, the grace window — it just does not end the run.
      if (this.secondWind && !this.run.secondWindUsed) {
        this.run.secondWindUsed = true;
        this.hp = SECOND_WIND_HP;
        caught = true;
        this.events.emit('secondWind', {});
      } else {
        this.hp = 0;
        this.state = 'dying';
        this.deathT = 1.5;
        if (this.odActive) this.endOverdrive();
        // Her world stops with the paddle: the song still striking, the fields standing and the
        // lanes lit are all cleared here — the enemy's step no longer runs to expire them, and
        // a patch of song left burning over a fallen paddle is a picture nobody meant to draw.
        this.strikeList.length = 0;
        this.jamList.length = 0;
        this.beamList.length = 0;
        this.galeZone = null;
        this.shotQueue.length = 0;
        this.rally = null;
        for (const ball of this.balls) ball.mark = 0;
      }
    }
    // The loss is written once it has been settled: `hp` reads after the second wind (or the
    // fall), so a line in the log always says what the shield actually did next.
    recordHit(this.run.hits, {
      t: this.run.time,
      level: this.stream ? this.streamWave : this.level.index,
      kind: source.kind,
      amount,
      hp: this.hp,
      ...(source.x !== undefined ? { x: source.x } : {}),
      ...(source.origin ? { origin: source.origin } : {}),
      ...(caught ? { secondWind: true } : {}),
    });
  }

  /** Files dealt damage under its category, for the run's damage composition. */
  countDealt(source: DamageSource, amount: number): void {
    this.dealtBy[source] += amount;
  }

  /**
   * Notes the shield where it has moved since the last step, and lets the oldest of the trail go:
   * twice her longest turn is as far back as it is ever asked of.
   */
  private trackShield(): void {
    const trail = this.shieldTrail;
    if (trail[trail.length - 1]!.hp !== this.hp) trail.push({ t: this.time, hp: this.hp });
    while (trail.length > 1 && trail[1]!.t <= this.time - SHIELD_TRAIL) trail.shift();
  }

  /** The shield as it stood `seconds` ago this level — its opening value where the level is younger than that. */
  shieldAgo(seconds: number): number {
    const at = this.time - seconds;
    let hp = this.shieldTrail[0]!.hp;
    for (const entry of this.shieldTrail) {
      if (entry.t > at) break;
      hp = entry.hp;
    }
    return hp;
  }

  /** Gives the shield back — 日和's clock (`rewind`), never past its own top. */
  restoreShield(points: number): void {
    this.hp = Math.min(this.maxHp, this.hp + points);
  }

  private shoot(x: number, y: number, origin?: ShotOrigin, depth = this.shotDepth()): void {
    if (this.bullets.length >= MAX_BULLETS) return;
    const aim = Math.atan2(this.paddle.y - y, this.paddle.x - x) + this.rng.range(-0.22, 0.22);
    const speed = Math.min(430, 230 + depth * 6) * (1 - this.live.slowField);
    this.bullets.push({
      id: allocId(),
      x,
      y,
      vx: Math.cos(aim) * speed,
      vy: Math.sin(aim) * speed,
      r: 7,
      dead: false,
      ...(origin ? { origin } : {}),
    });
    this.events.emit('shoot', { x, y });
  }

  private updateBullets(dt: number): void {
    const paddle = this.paddle;
    const drift = this.drift;
    // The singularity swallows shots only inside the small circle at its core — the rest of its
    // wandering reach grinds bricks and nothing more. A roaming screen-wide shot-clearer would
    // carry every boss fight on its back.
    const core = this.singularity ? this.singularityPos() : null;
    for (const bullet of this.bullets) {
      if (bullet.dead) continue;
      // Where it stood before this step, for the swept block test below: a fast shot may cross
      // the whole paddle band in one step, and a point test would let it through.
      const fromX = bullet.x;
      const fromY = bullet.y;
      // A shot with a flight — a curl, a seek, a dash, a weave — is moved by its modules as well
      // as by its own velocity (`bulletFlight.ts`); a plain one is stepped exactly as it always was.
      if (isLive(bullet)) {
        drift.dx = 0;
        drift.dy = 0;
        stepFlight(bullet, dt, paddle, drift);
        bullet.x += bullet.vx * dt + drift.dx;
        bullet.y += bullet.vy * dt + drift.dy;
        // Its time up, wherever it has got to: it comes apart where it is, not into thin air.
        if (isSpent(bullet)) {
          bullet.dead = true;
          this.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
          continue;
        }
      } else {
        bullet.x += bullet.vx * dt;
        bullet.y += bullet.vy * dt;
      }
      // Her heavy orb counts down its fuse and bursts into a fan of scatter shots.
      if (bullet.splitT !== undefined) {
        bullet.splitT -= dt;
        if (bullet.splitT <= 0) {
          bullet.dead = true;
          this.scatterFrom(bullet, bullet.splitN ?? 8);
          continue;
        }
      }
      // The walls turn a shot back the way they turn a ball — the ceiling too, so a ring thrown
      // upwards comes back down — until it has had its rebounds and the next wall breaks it where
      // it stands (`bulletFlight.ts`, which the bot's lookahead reads as well).
      if (offWalls(bullet, ARENA_WALLS)) {
        if (WALL_HIT.broken) {
          bullet.dead = true;
          this.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
          continue;
        }
        this.events.emit('bounce', {
          x: bullet.x - WALL_HIT.nx * bullet.r,
          y: bullet.y - WALL_HIT.ny * bullet.r,
          nx: WALL_HIT.nx,
          ny: WALL_HIT.ny,
        });
      }
      // A bullet only hurts when it gets past the paddle: blocking it is the same skill as catching.
      // The block box is a little generous — being clipped by a near-miss never feels fair.
      if (bullet.y > ARENA_H + 12) {
        bullet.dead = true;
        this.events.emit('bulletPass', { x: bullet.x, y: ARENA_H });
        this.damagePlayer(bullet.damage ?? 1, {
          kind: 'bullet',
          ...(bullet.origin ? { origin: bullet.origin } : {}),
          x: bullet.x,
        });
        continue;
      }
      // A shot only hurts when it gets past the paddle: blocking it is the same skill as catching.
      // The block box is a little generous — being clipped by a near-miss never feels fair. The
      // test is swept, not a point sample: her arrow crosses most of the paddle band in one step,
      // so what counts is whether the line it travelled this step met the paddle — the point it
      // ends on would step clean over a paddle it had already passed.
      if (bullet.vy > 0 && this.blockedByPaddle(bullet, fromX, fromY)) {
        bullet.dead = true;
        // Where it was stopped, on its own line of travel: the arrow's tip is its point, and the
        // blast is drawn where the tip met the paddle rather than a step past it.
        const meet = this.paddleMeet(bullet, fromX, fromY);
        // Judged by the same centre the perfect catch is: a shot stopped on the middle of the
        // paddle is a perfect block — blocking was always the same skill as catching, so it
        // opens the same momentum window. The meter still pays a plain block's due either
        // way: her shots outnumber our balls, and a richer block would spend her fight.
        const landed = clamp((meet.x - paddle.x) / paddle.halfW, -1, 1);
        const perfect = Math.abs(landed) < PERFECT_WINDOW + this.live.perfectWindow;
        this.blocks++;
        this.gainEnergy(1.5);
        paddle.flash = Math.max(paddle.flash, perfect ? 1 : 0.6);
        if (perfect) {
          this.perfectBlocks++;
          this.handT = MOMENTUM_WINDOW;
        }
        this.events.emit('bulletPop', { x: meet.x, y: meet.y, blocked: true, perfect });
        // A shot she made of a stolen ball gives the ball back to whoever blocks it.
        if (bullet.stolen) this.reclaimStolen(bullet);
        // Her violet arrow: stopped, it goes off — see `arrowBlast`.
        if (bullet.detonate) this.arrowBlast({ ...bullet, x: meet.x, y: meet.y });
        // Her great fireball: stopped, it goes off on the paddle, and costs nothing — see `burstBall`.
        if (bullet.burst !== undefined) this.burstBall({ ...bullet, x: meet.x, y: meet.y }, true);
        // The block itself is unchanged; with a charge in hand the shot is batted back as well.
        if (this.tricks && this.time < this.tricks.reflectUntil) this.parry(bullet, true);
        else if (this.stats.riposte > 0 && this.parryCharges > 0) this.parry(bullet);
      }
      // Aegis: while it stands, a line just under the paddle takes whatever slips past it — and
      // an arrow it takes counts as stopped: the blast goes off there all the same. Her great
      // fireball is judged at the same line, so that the line is one and not two: taken by the
      // Aegis if it stands, and otherwise gone off there — the paddle anywhere inside its reach
      // pays, for standing beside where it landed is not standing clear of it (`burstBall`).
      const underPaddle = bullet.vy > 0 && bullet.y + bullet.r >= AEGIS_Y;
      if (!bullet.dead && this.live.aegis && underPaddle) {
        bullet.dead = true;
        this.gainEnergy(1.5);
        this.events.emit('bulletPop', { x: bullet.x, y: AEGIS_Y, blocked: true });
        this.events.emit('aegis', { x: bullet.x });
        if (bullet.detonate) this.arrowBlast(bullet);
        if (bullet.burst !== undefined) this.burstBall(bullet, true);
      }
      // The player's wall — 日和's cube laid flat, or 伊卡洛斯's Aegis — takes at the same line
      // what the Aegis above has not: a shot of hers that slips the paddle dies on the wall for
      // a face, a ball she made of one of ours comes back the way a block gives it back, and
      // her arrow and great fireball go off where they were taken, the line still being one.
      if (!bullet.dead && underPaddle && this.playerWard?.faces) {
        const ward = this.playerWard;
        bullet.dead = true;
        ward.faces -= 1;
        ward.gone.push({ x: bullet.x, y: 0 });
        this.events.emit('bulletPop', { x: bullet.x, y: AEGIS_Y, blocked: true });
        this.events.emit('ward', {
          kind: 'absorb',
          x: bullet.x,
          y: AEGIS_Y,
          faces: ward.faces,
          side: 'player',
          look: ward.look,
        });
        if (bullet.stolen) this.reclaimStolen(bullet);
        if (bullet.detonate) this.arrowBlast(bullet);
        if (bullet.burst !== undefined) this.burstBall(bullet, true);
        if (ward.faces === 0) {
          this.playerWard = null;
          this.events.emit('ward', {
            kind: 'break',
            x: bullet.x,
            y: AEGIS_Y,
            faces: 0,
            side: 'player',
            look: ward.look,
          });
        }
      }
      if (!bullet.dead && bullet.burst !== undefined && underPaddle) {
        bullet.dead = true;
        this.burstBall(bullet, false);
        continue;
      }
      // The singularity's core circle, hoisted above: a shot in flight dies the frame it enters —
      // the named arrow and the great fireball excepted, for the paddle alone is what sets them off.
      if (core && !bullet.dead && !paddleAlone(bullet)) {
        const dx = bullet.x - core.x;
        const dy = bullet.y - core.y;
        const rr = SINGULARITY_CLEAR_RADIUS + bullet.r;
        if (dx * dx + dy * dy < rr * rr) {
          bullet.dead = true;
          this.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
        }
      }
    }
  }

  /**
   * Whether a shot's step — the line from where it stood to where it is now — met the paddle's
   * block box. The box is the paddle's own: its half-width plus the shot's radius and the
   * generous eight units, by its height. A shot that would cross the box in one step (her arrow
   * at three times the pace does) is caught here where a point sample would have stepped over
   * it; an ordinary shot steps a few units and the two agree.
   */
  private blockedByPaddle(bullet: Bullet, fromX: number, fromY: number): boolean {
    const paddle = this.paddle;
    const halfW = paddle.halfW + bullet.r + 8;
    const top = paddle.y - PADDLE_H / 2 - bullet.r;
    // A shot already inside the band (thrown from within it, or creeping) is a plain point test.
    if (
      bullet.y + bullet.r > paddle.y - PADDLE_H / 2 &&
      bullet.y - bullet.r < paddle.y + PADDLE_H &&
      Math.abs(bullet.x - paddle.x) < halfW
    ) {
      return true;
    }
    // Otherwise: does the step's line cross the band's top edge inside the paddle's width? Only
    // a shot coming down can be blocked, so only the top edge is met from above.
    const dy = bullet.y - fromY;
    if (dy <= 0) return false;
    const t = (top - fromY) / dy;
    if (t < 0 || t > 1) return false;
    const x = fromX + (bullet.x - fromX) * t;
    return Math.abs(x - paddle.x) < halfW;
  }

  /**
   * Where on its own line of travel a shot met the paddle — the point the blast is drawn at,
   * so a stopped arrow bursts at its tip where the tip met the paddle and not a step beyond.
   */
  private paddleMeet(bullet: Bullet, fromX: number, fromY: number): { x: number; y: number } {
    const paddle = this.paddle;
    const top = paddle.y - PADDLE_H / 2 - bullet.r;
    const dy = bullet.y - fromY;
    if (dy <= 0) return { x: bullet.x, y: bullet.y };
    const t = Math.min(1, Math.max(0, (top - fromY) / dy));
    return { x: fromX + (bullet.x - fromX) * t, y: fromY + dy * t };
  }

  /**
   * Apollo's arrow, stopped: the paddle that catches it sets it off. Every shot of hers within
   * the arrow's own reach goes with it — hers only, for the shots she made of stolen balls are
   * the player's balls waiting to be taken back, and not hers to burn — and the blast itself is
   * bounded by that reach: a valve for the sky about the paddle, and not a roaming screen-wide
   * clearer (the singularity's warning above holds here too).
   */
  private arrowBlast(bullet: Bullet): void {
    const radius = bullet.detonate ?? 0;
    this.events.emit('explode', {
      x: bullet.x,
      y: bullet.y,
      radius,
      color: bullet.tint ?? 0xb06bff,
      kind: 'arrow',
    });
    this.blastShots(bullet, radius);
  }

  /**
   * Takes every shot of hers within `radius` of where something went off, the way Apollo's blast
   * does — bounded by that reach, and never a roaming screen-wide clearer (the singularity's
   * warning above holds here too).
   */
  private blastShots(bullet: Bullet, radius: number): void {
    for (const shot of this.bullets) {
      if (shot === bullet || shot.dead || shot.stolen) continue;
      const dx = shot.x - bullet.x;
      const dy = shot.y - bullet.y;
      const rr = radius + shot.r;
      if (dx * dx + dy * dy < rr * rr) {
        shot.dead = true;
        this.events.emit('bulletPop', { x: shot.x, y: shot.y, blocked: false });
      }
    }
  }

  /**
   * The great fireball, come down: it goes off — always, and where it was stopped
   * (`bossShots.ts`'s `inferno`). Held by the paddle, or by the Aegis line behind it, it goes off
   * on the paddle and costs nothing; come down where no paddle holds it, it goes off where it was
   * stopped — its own width above the paddle's line, where its edge first reaches the line behind
   * the paddle — and the paddle anywhere inside its reach pays what anything past the paddle
   * pays, judged to the paddle's edge. Its reach is the field's own, so holding the ball is the
   * one answer to it.
   *
   * One explosion, one rule, held or not: her shots within the blast go with it, the way the
   * arrow's blast takes them; and the player's balls inside it are taken the way the standing
   * strikes take them — gone where they flew, back on the paddle in a breath, the same core of
   * two always left in the air.
   */
  private burstBall(bullet: Bullet, held: boolean): void {
    const radius = bullet.burst ?? 0;
    this.events.emit('explode', {
      x: bullet.x,
      y: bullet.y,
      radius,
      color: bullet.tint ?? this.character?.def.color ?? 0x7a3fd6,
      kind: 'inferno',
      ...(held ? { blocked: true } : {}),
    });
    this.blastShots(bullet, radius);
    this.blastTakes(bullet, radius);
    if (!held && Math.abs(this.paddle.x - bullet.x) <= radius + this.paddle.halfW)
      this.damagePlayer(bullet.damage ?? 1, {
        kind: 'bullet',
        ...(bullet.origin ? { origin: bullet.origin } : {}),
        x: bullet.x,
      });
  }

  /**
   * Loses to the blast every ball of the player's inside its reach, sparing the same core the
   * standing strikes spare (`STRIKE_SPARE`): docked balls are at the paddle and not in the air to
   * take, and whatever the blast covers, two balls are always still flying.
   */
  private blastTakes(bullet: Bullet, radius: number): void {
    for (const ball of this.balls) {
      if (this.freeBallCount() <= STRIKE_SPARE) return;
      if (!ball.alive || ball.docked || ball.child || ball.ghost || ball.voided) continue;
      const dx = ball.x - bullet.x;
      const dy = ball.y - bullet.y;
      const rr = radius + ball.radius;
      if (dx * dx + dy * dy < rr * rr) {
        this.loseBall(ball);
        ball.respawnT = STRIKE_RESPAWN;
      }
    }
  }

  // ───────────────────────────── boss ─────────────────────────────

  /** Spend a normal turn on a timed block. Keep special casts and their tells clear of it. */
  private rallyAttack(depth: number): CharacterAttack | null {
    if (
      !this.tricks ||
      !Number.isFinite(depth) ||
      depth < RALLY_LEVELS.bank ||
      this.rallyCd > 0 ||
      this.rally ||
      this.shotQueue.length ||
      this.beamList.length ||
      this.strikeList.length ||
      this.bullets.length
    )
      return null;
    return { kind: rallyKind(depth, this.rallyTurn) };
  }

  private stepRally(dt: number): void {
    const rally = this.rally!;
    if (this.state !== 'playing') {
      this.rally = null;
      return;
    }
    rally.age += dt;
    const beat = rally.beats[rally.index];
    if (rally.age < beat.at) return;
    const caught = caughtRing(beat, this.paddle);
    if (!caught) {
      // Only the first ring threatens a shield. After it, the player can go back to the main ball.
      this.rally = null;
      if (rally.index > 0) return;
      this.events.emit('bulletPass', { x: beat.x, y: RALLY_Y });
      if (this.live.aegis) this.events.emit('aegis', { x: beat.x });
      else this.damagePlayer(1, { kind: 'strike', origin: rally.origin, x: beat.x });
      return;
    }
    const blue = caught === 'blue';
    const x = blue ? beat.alternate! : beat.x;
    const complete = ++rally.index === rally.beats.length;
    this.blocks++;
    this.paddle.flash = 1;
    this.events.emit('rallyBlock', { x, blue, complete });
    // The reward belongs to the paddle, including a paddle with no Riposte upgrade.
    const point = { x, y: RALLY_Y };
    if (blue) {
      for (const offset of [-0.55, 0, 0.55]) this.parry(point, true, offset);
    } else this.parry(point, true, 0);
    if (complete) {
      this.rally = null;
      if (!blue) this.tricks?.ready(x, RALLY_Y);
    }
  }

  private updateBoss(dt: number): void {
    const boss = this.boss;
    if (!boss || boss.dead) return;
    const def = boss.def;
    boss.t += dt * boss.speed;
    boss.x = Math.sin(boss.t * def.sway) * def.ampX;
    boss.y = (1 - Math.cos(boss.t * def.bob)) * 0.5 * def.ampY;
    // The enrage's sinking field is the campaign boss's own fight timer; the swarm boss answers
    // to the wave ladder instead — an enrage that walked her own body into the danger line was
    // ending every long fight by breach.
    if (boss.enraged && !this.stream) this.fieldOffset += 16 * (1 - this.live.slowField) * dt;

    let hp = 0;
    let parts = 0;
    for (const brick of this.bricks) {
      if (brick.dead || !brick.boss) continue;
      brick.x = brick.baseX + boss.x;
      brick.y = brick.baseY + boss.y + this.fieldOffset;
      hp += Math.max(0, brick.hp);
      parts++;
    }
    boss.hp = hp;
    boss.parts = parts;

    const ratio = hp / boss.maxHp;
    const phase = ratio < 0.33 ? 3 : ratio < 0.66 ? 2 : 1;
    if (phase > boss.phase) {
      boss.phase = phase;
      boss.speed *= 1.2;
      this.events.emit('boss', { phase: 'phase' });
      this.summon(def.summon);
    }
    if (!boss.enraged && this.time > def.enrage) {
      boss.enraged = true;
      this.events.emit('boss', { phase: 'enrage' });
    }
    if (this.state === 'playing') {
      boss.summonCd -= dt * boss.speed;
      if (boss.summonCd <= 0) {
        boss.summonCd = def.summonInterval;
        this.summon(def.summon);
      }
      // The boss fires on one shared clock, from a random turret: a readable rhythm the player
      // can block between catches. Independent turrets would make catching and blocking mutually
      // exclusive. Where it has patterns of its own (`latticeBoss.ts` — the endless mode's bosses
      // do) they take every other turn, and the plain shot takes the ones between.
      boss.shootCd -= dt * boss.speed;
      if (boss.shootCd <= 0 && !this.rally) {
        const depth = this.shotDepth();
        const attack = latticeAttack(boss, def.attacks, depth) ?? this.rallyAttack(depth);
        boss.attackAt++;
        const span = attack
          ? fireAttack(
              this.shotContext({ boss: def.id, move: attack.kind }),
              this.turrets(boss.attackAt),
              attack,
            )
          : 0;
        // Its clock runs at its speed and its patterns run in world time, so how long a pattern
        // ran is reckoned in the clock's own seconds — the next turn never lands inside the sweep
        // the last one was still dropping, however quick the phase it is in has made it. The
        // tier's fire-rate makes the plain shot come round sooner; it does not cut a pattern short.
        boss.shootCd = Math.max(def.shootInterval / this.diff.bulletMult, (span + SHOT_TAIL) * boss.speed);
        if (!attack) this.bossShoot();
      }
    }
  }

  /** Where a lattice boss throws from, as the shot module takes a part. Reused: read it before asking again. */
  private turretBuffer: BossDisc[] = [];

  /**
   * Its turrets, led by a different one each turn, so no one gun throws every pattern; and where
   * it has none left, the middle of itself — where its plain shot goes on from — so a pattern is
   * never lost to its turrets having been shot away first.
   */
  private turrets(turn: number): BossDisc[] {
    const all = this.bricks.filter((brick) => !brick.dead && brick.bossRole === 'turret');
    const lead = all.length > 0 ? turn % all.length : 0;
    this.turretBuffer = [...all.slice(lead), ...all.slice(0, lead)].map((brick) => ({
      id: 'turret',
      key: -1,
      x: brick.x,
      y: brick.y + 14,
      radius: 14,
      state: 'intact',
      defense: 0,
    }));
    if (this.turretBuffer.length === 0)
      this.turretBuffer.push({
        id: 'turret',
        key: -1,
        x: ARENA_W / 2 + (this.boss?.x ?? 0),
        y: 134,
        radius: 14,
        state: 'intact',
        defense: 0,
      });
    return this.turretBuffer;
  }

  /**
   * Her discs this moment: what the ball sweep reads and the renderer draws. Empty without her.
   * The buffer is reused, so read it before placing anything else over it.
   */
  private discCache: BossDisc[] | null = null;
  private stepCaching = false;
  characterDiscs(): BossDisc[] {
    if (!this.character) return [];
    if (this.stepCaching) return (this.discCache ??= characterDiscsOf(this.character));
    return characterDiscsOf(this.character);
  }

  /**
   * Her discs a strike may land on — a ball's or a protocol's: every disc drawn and standing, less
   * the core while her shield holds it — a blow there is turned away, and spends itself on nothing.
   * `guidance.ts` aims by the same rule; read before placing anything else over the buffer.
   */
  strikableDiscs(): BossDisc[] {
    const her = this.character;
    if (!her || her.state.defeated) return [];
    const core = her.state.shielded ? her.def.core : null;
    return this.characterDiscs().filter((disc) => disc.id !== core);
  }

  /**
   * Where a guided ball may aim on her: the same discs a strike may land on, less any the walls
   * shut out. A disc shoved past a wall is beyond every ball, and the head-on route knows
   * nothing of walls — a guided ball that aimed at one rode the ceiling for the rest of the
   * level. Read once a step, before the balls fly: she has already moved by then.
   */
  private guideAims(): readonly BossAim[] {
    const discs = this.strikableDiscs().filter((disc) => inField(disc.x, disc.y, disc.radius));
    if (discs.length === 0) return NO_AIMS;
    return discs.map(({ x, y, key }) => ({ x, y, key }));
  }

  /** One blow from a ball lands on a part of hers: the ball pays a charge, and the fight knows. */
  onCharacterPartHit(ball: Ball, key: number, nx: number, ny: number, cx: number, cy: number): void {
    const boss = this.character;
    if (!boss) return;
    const s = this.live;
    const power = ballPower(this, ball);
    const crit = this.rng.chance(s.critChance);
    // The sweep keys her parts by negative number; the part they name is looked up here.
    const disc = this.characterDiscs().find((each) => each.key === key);
    if (!disc) return;
    const ride: CharacterBlowRide = {
      power,
      ball,
      fromExplosion: false,
      corroded: (boss.poison[disc.id]?.t ?? 0) > 0,
      burning: (boss.burn[disc.id]?.t ?? 0) > 0,
    };
    if (!(this.characterBlow(disc, power, crit, 'ball', nx, ny, cx, cy, ride) > 0)) return;
    // Her statuses ride the ball's contact exactly as a brick's ride `applyOnHit`, each at the
    // boss-side dose the brick version's unit mismatch asks for — corrosion by the same chance.
    if (s.poison > 0 && s.poisonRatio > 0 && this.rng.chance(s.poisonChance)) {
      applyCharacterCorrosion(boss, disc.id, s.poisonRatio, power, POISON_TIME);
    }
    // Burn on her is counted in blows, not points: `fire × burnRatio` ball-hits' worth per second
    // on a brick is `× BOSS_DOT_SCALE` blows' worth per second on a part.
    if (s.fire > 0) {
      applyCharacterBurn(boss, disc.id, s.burnRatio * s.fire * BOSS_DOT_SCALE, power, BURN_TIME);
    }
    // Frost reaches her as chill, not freeze — a boss who stopped throwing while chilled would
    // chain-freeze herself out of every fight — so only the hurt-per-blow half crosses over.
    if (s.frost > 0 && this.rng.chance(s.freezeChance)) {
      applyCharacterChill(boss, disc.id, FROST_TIME);
    }
    if (s.echoChance > 0 && this.rng.chance(s.echoChance)) {
      const echoId = disc.id;
      const echoNx = nx;
      const echoNy = ny;
      this.after(s.echoDelay, () => this.characterEcho(boss, echoId, power * s.echoDamage, echoNx, echoNy));
    }

    ball.dryT = 0;
    if (ball.guided > 0) ball.guided--;
    ball.lock = 0;
    if (s.momentumPerHit > 0) ball.momentum = Math.min(s.momentumMax, ball.momentum + s.momentumPerHit);
  }

  /** An echo re-hits one part a quarter second on — a secondary strike, as on a brick. */
  private characterEcho(boss: CharacterBoss, id: BossPartId, power: number, nx: number, ny: number): void {
    if (boss.state.defeated || !this.characterPartTargetable(boss, id)) return;
    // The disc buffer is reused: a fresh read, used at once.
    const disc = this.characterDiscs().find((each) => each.id === id);
    if (!disc) return;
    // On a brick the echo is 60% of a hit's points; on her a hit is a whole blow of wear, so the
    // echo wears `echoDamage` of one — otherwise the re-hit alone would speed her up by half a
    // blow a contact, far past what the card buys on the wall.
    this.characterBlow(disc, power, false, 'secondary', nx, ny, disc.x, disc.y, BLOW_RIDE_NONE, 0.6);
    this.events.emit('echo', { x: disc.x, y: disc.y });
  }

  /**
   * One protocol strike — a laser, a lance, a blast — lands on a disc of hers: no ball, no crit,
   * and the blow counts all the same. Her parts take hurt by the blow, not by the point, so every
   * source that reaches her is worth exactly what a ball's contact is worth.
   */
  strikeCharacterDisc(
    disc: BossDisc,
    power: number,
    nx: number,
    ny: number,
    cx: number,
    cy: number,
    crit = false,
    fromExplosion = false,
    wearShare = 1,
  ): number {
    return this.characterBlow(
      disc,
      power,
      crit,
      'secondary',
      nx,
      ny,
      cx,
      cy,
      {
        power,
        ball: null,
        fromExplosion,
        corroded: false,
        burning: false,
      },
      wearShare,
    );
  }

  sprayCharacterDisc(disc: BossDisc, power: number, flame: boolean): void {
    const dealt = this.strikeCharacterDisc(disc, power, 0, 1, disc.x, disc.y);
    const s = this.live;
    if (dealt > 0 && this.character && flame && s.fire > 0) {
      applyCharacterBurn(this.character, disc.id, s.burnRatio * s.fire * BOSS_DOT_SCALE, power, BURN_TIME);
    }
  }

  /** One blow lands on a part of her: it scores, it flinches, and the fight knows. */
  private characterBlow(
    disc: BossDisc,
    power: number,
    crit: boolean,
    source: DamageSource,
    nx: number,
    ny: number,
    cx: number,
    cy: number,
    ride: CharacterBlowRide = BLOW_RIDE_NONE,
    wearShare = 1,
  ): number {
    const boss = this.character;
    if (!boss) return 0;
    // Her ward takes what it still has faces for: the blow breaks one of them where it landed,
    // and she does not feel it — no score, no flinch, no wear, no status riding the contact.
    if (bossWardAbsorb(boss)) {
      this.wardTook(boss, cx, cy);
      return 0;
    }
    const s = this.live;
    // Where every part sits is taken first: one this blow tears off is gone from the list after.
    const before = this.characterDiscs();
    const id = disc.id;
    const look = boss.state.look[id as keyof typeof boss.state.look];
    const was = look.state;
    // 「弱点标线」reaches her where the wall cannot: her marked part takes more of everything.
    const amp = this.markedPart === id ? this.markMult : 1;
    // The swarm paces splash on her (`SWARM_HERS_SPLASH`): a blast's wear on a part comes out of
    // what the second still owes, and a blast that finds nothing owed lands without wearing.
    const paced = this.stream && ride.fromExplosion && SWARM_HERS_SPLASH > 0;
    const share = paced ? Math.min(wearShare, Math.max(0, this.hersSplash)) : wearShare;
    const dealt = hitCharacterPart(
      boss,
      id,
      power * amp * (crit ? s.critMult : 1),
      nx,
      ny,
      share * this.supplyPower,
    );
    if (!(dealt > 0)) return 0;
    if (paced) this.hersSplash -= share;
    this.resolveCharacterImpact(boss, id, was, dealt, crit, source, cx, cy, before, ride);
    return dealt;
  }

  /**
   * The ward took the blow: a face is broken where it landed, and the ward is gone the moment
   * none are left — spent, not timed out, so its clock's `every` runs from here. While the weave
   * is still forming the ward takes the blow whole: no face spent, no hole torn in the weave.
   */
  private wardTook(boss: CharacterBoss, x: number, y: number): void {
    const ward = boss.state.ward!;
    const formed = ward.dur - ward.t >= WARD_FORMING;
    if (formed) ward.gone.push({ x, y });
    this.events.emit('ward', { kind: 'absorb', x, y, faces: ward.faces });
    if (!formed || ward.faces > 0) return;
    boss.state.ward = null;
    boss.wardCd = boss.def.ward?.every ?? 0;
    this.events.emit('ward', { kind: 'break', x: boss.state.x, y: boss.state.y, faces: 0 });
  }

  /**
   * The swarm's clock on her (the feed's `hersSeconds`). Her splash is paced all through the
   * fight: what the second owes her parts is refilled as time passes. From half time on the
   * clock wears her itself, at the pace that lays flat what stood at half time by the end — so
   * a fight that was going nowhere is over within the beat a good one is.
   */
  private tickHersClock(boss: CharacterBoss, dt: number): void {
    if (SWARM_HERS_SPLASH > 0) {
      this.hersSplash = Math.min(SWARM_HERS_SPLASH, this.hersSplash + SWARM_HERS_SPLASH * dt);
    }
    // Called on the swarm's own path only, where the feed stands.
    const seconds = this.stream?.hersSeconds ?? 0;
    if (seconds <= 0) return;
    this.hersStood += dt;
    if (this.hersStood < seconds / 2) return;
    if (this.hersTireRate < 0) {
      const left = boss.def.parts.reduce((sum, part) => sum + blowsLeft(boss, part.id), 0);
      this.hersTireRate = left / (seconds / 2);
    }
    this.hersTireT += dt;
    while (this.hersTireT >= DOT_PERIOD && !boss.state.defeated) {
      this.hersTireT -= DOT_PERIOD;
      this.tireHers(boss, DOT_PERIOD);
    }
  }

  /**
   * One tick of the clock's wear: its blows go round the parts that can take them, each in
   * proportion to what it still holds, so a part behind her shield is paid for by the rest until
   * the shield comes down. Time is no blow: her ward does not take it, and no death proc of a
   * part reads it as a blast.
   */
  private tireHers(boss: CharacterBoss, span: number): void {
    const open = boss.def.parts.filter((part) => characterPartStands(boss, part.id));
    const holds = open.map((part) => blowsLeft(boss, part.id));
    const whole = holds.reduce((sum, one) => sum + one, 0);
    if (whole <= 0) return;
    const before = this.characterDiscs();
    const power = basePower(this);
    for (const [at, part] of open.entries()) {
      if (boss.state.defeated) break;
      const was = boss.state.look[part.id].state;
      const dealt = wearCharacterPart(boss, part.id, (this.hersTireRate * span * holds[at]!) / whole, power);
      if (!(dealt > 0)) continue;
      const disc = before.find((each) => each.id === part.id);
      this.resolveCharacterImpact(
        boss,
        part.id,
        was,
        dealt,
        false,
        'dot',
        disc?.x ?? boss.state.x,
        disc?.y ?? boss.state.y,
        before,
        { ...BLOW_RIDE_NONE, power },
      );
    }
  }

  /** Ticks active statuses — corrosion, burn, chill — on a character boss's standing parts. */
  tickCharacterStatuses(dt: number): void {
    const boss = this.character;
    if (!boss || boss.state.defeated) return;
    if (this.stream) this.tickHersClock(boss, dt);
    const due: { id: BossPartId; poison?: PartCorrosion; burn?: PartBurn }[] = [];
    for (const part of boss.def.parts) {
      const entry = boss.poison[part.id];
      const burn = boss.burn[part.id];
      if (!entry && !burn) continue;
      if (!this.characterPartTargetable(boss, part.id) || ((entry?.t ?? 0) <= 0 && (burn?.t ?? 0) <= 0)) {
        delete boss.poison[part.id];
        delete boss.burn[part.id];
        continue;
      }
      due.push({ id: part.id, poison: entry, burn });
      if (entry) entry.t -= dt;
      if (burn) burn.t -= dt;
    }
    // Chill only counts down: it amplifies blows in `hitCharacterPart` and holds nothing else.
    for (const part of boss.def.parts) {
      const left = boss.chill[part.id];
      if (left === undefined) continue;
      if (left <= 0 || !this.characterPartTargetable(boss, part.id)) delete boss.chill[part.id];
      else boss.chill[part.id] = left - dt;
    }
    if (due.length === 0) {
      boss.poisonTick = 0;
      return;
    }
    boss.poisonTick -= dt;
    if (boss.poisonTick <= 0) {
      boss.poisonTick = DOT_PERIOD;
      const before = this.characterDiscs();
      for (const item of due) {
        const look = boss.state.look[item.id];
        if (!look || look.state === 'destroyed') continue;
        // The ward stands between her and the slow hurts too: a tick it takes for her is a face
        // gone, and the tick itself is not hers to feel.
        if (bossWardAbsorb(boss)) {
          const hit = before.find((each) => each.id === item.id);
          this.wardTook(boss, hit?.x ?? boss.state.x, hit?.y ?? boss.state.y);
          continue;
        }
        const was = look.state;
        const ride: CharacterBlowRide = { ...BLOW_RIDE_NONE };
        let dealt = 0;
        if (item.poison) {
          ride.power = item.poison.power;
          ride.corroded = true;
          const corroded = corrodeCharacterPart(
            boss,
            item.id,
            item.poison.ratio * BOSS_DOT_SCALE,
            item.poison.power,
            DOT_PERIOD,
          );
          ride.poison = corroded;
          dealt += corroded;
        }
        if (item.burn) {
          ride.power = Math.max(ride.power, item.burn.power);
          ride.burning = true;
          dealt += wearCharacterPart(boss, item.id, item.burn.wear * DOT_PERIOD, item.burn.power);
        }
        if (!(dealt > 0)) continue;
        const disc = before.find((each) => each.id === item.id);
        this.resolveCharacterImpact(
          boss,
          item.id,
          was,
          dealt,
          false,
          'dot',
          disc?.x ?? boss.state.x,
          disc?.y ?? boss.state.y,
          before,
          ride,
        );
        if (boss.state.defeated) break;
      }
    }
    for (const part of boss.def.parts) {
      const entry = boss.poison[part.id];
      if (entry && entry.t <= 0) delete boss.poison[part.id];
      const burn = boss.burn[part.id];
      if (burn && burn.t <= 0) delete boss.burn[part.id];
    }
  }

  private resolveCharacterImpact(
    boss: CharacterBoss,
    id: BossPartId,
    was: string,
    dealt: number,
    crit: boolean,
    source: DamageSource,
    cx: number,
    cy: number,
    before: readonly BossDisc[],
    ride: CharacterBlowRide,
  ): void {
    const look = boss.state.look[id as keyof typeof boss.state.look];
    this.discCache = null;

    // Her armour is worth what a brick's is: score counts the damage dealt, as the lattice's does.
    this.totalDamage += dealt;
    this.countDealt(source, dealt);
    this.run.score += dealt * (1 + this.combo * 0.01) * (1 + this.level.index * 0.25) * this.diff.scoreMult;
    if (source !== 'dot') this.addCombo();
    this.events.emit('hit', {
      x: cx,
      y: cy,
      dmg: dealt,
      crit,
      execute: false,
      source,
      // No brick: the part is hers, and the impact draws in her colour.
      brick: null as never,
      color: boss.def.color,
      poison: ride.poison,
    });

    // A part torn off whole is her shattered brick: the death proc family runs on her body too.
    if (look.state === 'destroyed' && was !== 'destroyed') {
      this.onCharacterPartDestroyed(cx, cy, ride);
    }

    const { changed, fell } = characterPhase(boss);
    // Where a part sat as it was torn off, so the feedback lands on it where it sways.
    const sat = (part: string): BossDisc | undefined => before.find((each) => each.id === part);
    if (look.state !== was) {
      const where = sat(id);
      this.events.emit('characterPart', {
        id,
        state: look.state,
        x: where?.x ?? cx,
        y: where?.y ?? cy,
        color: boss.def.color,
      });
      if (look.state === 'destroyed' && id !== boss.def.core) {
        boss.state.face = 'hurt';
        boss.state.line = 'partDown';
        boss.quietFor = 0;
      }
    }
    if (fell) {
      const where = sat(fell);
      this.events.emit('characterPart', {
        id: fell,
        state: 'destroyed',
        x: where?.x ?? cx,
        y: where?.y ?? cy,
        color: boss.def.color,
      });
    }
    if (changed) {
      this.events.emit('character', {
        kind: 'phase',
        phase: boss.state.phase,
        moment: boss.pendingLine ?? null,
        x: boss.state.x,
        y: boss.state.y,
        color: boss.def.color,
      });
      boss.state.face = boss.state.phase >= 4 ? 'awakened' : 'angry';
    }
    if (characterDefeated(boss) && !boss.state.defeated) {
      boss.state.defeated = true;
      if (!this.bossesDowned.includes(boss.def.id)) this.bossesDowned.push(boss.def.id);
      boss.poison = {};
      boss.burn = {};
      boss.chill = {};
      boss.state.face = 'defeated';
      boss.state.line = 'defeated';
      // Nothing more leaves her: the waves she had thrown are dropped with her, and the lanes she
      // had lit go dark — a beam whose thrower has fallen is never struck. The fields she cast,
      // the songs she had sung, the sword she had planted and the balls she had marked go with
      // her too: her interference was hers, and she is done.
      this.shotQueue.length = 0;
      this.rally = null;
      this.beamList.length = 0;
      this.jamList.length = 0;
      this.galeZone = null;
      this.strikeList.length = 0;
      for (const ball of this.balls) ball.mark = 0;
      // What she had poured and not yet settled goes with her: a fight already won never ends on
      // bricks falling for a boss who can no longer defend them.
      for (const brick of this.bricks) if (brick.poured) brick.dead = true;
      // Her fall counts on the same tally a lattice boss's does: the daily charge, the milestones
      // and the codex all read `bosses`, and a campaign of hers is a campaign of bosses.
      this.bosses++;
      // The swarm pays her fall the way it pays a lattice boss's: the wave she took counts done,
      // the shield gains its breather, and the field is hers no longer — the feed pours on while
      // she stays a moment for her last word, then steps out of the HUD.
      if (this.stream) {
        this.streamWavesDone++;
        this.hp = Math.min(this.maxHp, this.hp + 2);
        this.after(2.5, () => {
          if (this.character?.state.defeated) this.character = null;
        });
      }
      this.events.emit('character', {
        kind: 'line',
        phase: boss.state.phase,
        moment: 'defeated',
        x: boss.state.x,
        y: boss.state.y,
        color: boss.def.color,
      });
    }
  }

  /**
   * Death procs for a part of hers torn off whole — the family a shattered brick runs, mapped onto
   * the only body this level has. Her level carries no bricks at all, so without this the blast,
   * shrapnel, mitosis, black-hole and contagion protocols would go quiet every boss level of hers;
   * with it they read her states the way they read the wall. An explosion-borne destruction pays
   * base power for its own proc, as a brick's death does — a blast's fallout never compounds the
   * blast that felled it.
   */
  private onCharacterPartDestroyed(cx: number, cy: number, ride: CharacterBlowRide): void {
    const s = this.live;
    const power = ride.fromExplosion || !(ride.power > 0) ? basePower(this) : ride.power;
    if (
      ride.ball &&
      s.splitChance > 0 &&
      (!ride.ball.child || s.splitChildren) &&
      this.rng.chance(s.splitChance)
    ) {
      spawnChild(this, cx, cy, ride.ball);
    }
    if (s.plague && ride.corroded) this.spreadCharacterCorrosion(cx, cy, power);
    if (s.wildfire && ride.burning) this.spreadCharacterBurn(cx, cy, power);
    if (s.explosionDamage > 0) {
      const dmg = power * (ride.fromExplosion ? Math.max(1, s.explosionDamage) : s.explosionDamage);
      explode(this, cx, cy, s.explosionRadius, dmg, 0xff5c2b, 'normal');
    }
    if (s.voidChance > 0 && this.rng.chance(s.voidChance * 3)) spawnHole(this, cx, cy, power);
    if (s.shatterCount > 0) {
      spawnShards(this, cx, cy, s.shatterCount, power * s.shatterDamage, this.character!.def.color);
    }
  }

  /** 「腐蚀蔓延」: a corroded part torn off hands its corrosion to every standing part around it. */
  private spreadCharacterCorrosion(cx: number, cy: number, power: number): void {
    const s = this.live;
    if (!(s.poisonRatio > 0)) return;
    const r2 = PLAGUE_RADIUS * PLAGUE_RADIUS;
    for (const disc of this.strikableDiscs()) {
      const dx = disc.x - cx;
      const dy = disc.y - cy;
      if (dx * dx + dy * dy <= r2) {
        applyCharacterCorrosion(this.character!, disc.id, s.poisonRatio, power, POISON_TIME);
      }
    }
  }

  /** 「野火」: a burning part torn off ignites every standing part around it. */
  private spreadCharacterBurn(cx: number, cy: number, power: number): void {
    const s = this.live;
    if (!(s.fire > 0)) return;
    const r2 = WILDFIRE_RADIUS * WILDFIRE_RADIUS;
    for (const disc of this.strikableDiscs()) {
      const dx = disc.x - cx;
      const dy = disc.y - cy;
      if (dx * dx + dy * dy <= r2) {
        applyCharacterBurn(this.character!, disc.id, s.burnRatio * s.fire * BOSS_DOT_SCALE, power, BURN_TIME);
      }
    }
  }

  /**
   * Steps her state machine: sway, hits fading, phases, her lines — her attacks, and whatever hold
   * she has on the brick field.
   */
  private updateCharacter(dt: number): void {
    const boss = this.character;
    if (!boss || this.state !== 'playing') return;
    stepCharacterBoss(boss, dt);
    this.discCache = null;
    const here = { x: boss.state.x, y: boss.state.y, color: boss.def.color };
    const line = boss.state.line;
    if (line) this.events.emit('character', { kind: 'line', phase: boss.state.phase, moment: line, ...here });
    // A part the fight has broken changes her face for a while; her phase's face claims it back.
    if (boss.state.face === 'hurt' && boss.quietFor > 1.6) {
      boss.state.face = boss.state.phase >= 3 ? 'angry' : 'idle';
    }
    // A fight she has lost is over. Her fallen pose keeps its sway, but nothing more leaves her:
    // no fresh row of bricks, no attack. What she had already thrown flies on, and what she had
    // already poured stays standing to be cleared — the level is hers no longer to hold.
    if (boss.state.defeated) return;
    // Some of them pour bricks into the field, a row of it below where they stand; she does it
    // faster once her third phase has come. A swarm wave's pours are the wave's own pressure
    // and an area build's harvest, so there she pours sooner and thicker than her campaign
    // rhythm — the safety ceiling (`POUR_ROOM`) keeps the row off the danger line for her.
    const forge = boss.def.reforge;
    if (forge) {
      const rule = this.stream
        ? {
            ...forge,
            every: Math.max(5, Math.round(forge.every * 0.75)),
            late: Math.max(4, Math.round(forge.late * 0.75)),
            count: Math.max(forge.count, 6),
          }
        : forge;
      boss.reforgeCd -= dt;
      if (boss.reforgeCd <= 0) {
        boss.reforgeCd = boss.state.phase >= 3 ? rule.late : rule.every;
        this.reforge(rule);
      }
    }
    // Her ward runs on its own clock beside her attacks, the reforge's way: raised, it holds
    // until its faces are spent or its seconds run out, and its cry is announced as it goes up.
    const ward = boss.def.ward;
    if (ward) {
      if (boss.state.ward) {
        const up = boss.state.ward;
        up.t -= dt;
        if (up.t <= 0) {
          boss.state.ward = null;
          boss.wardCd = ward.every;
          this.events.emit('ward', { kind: 'fade', x: boss.state.x, y: boss.state.y, faces: up.faces });
        }
      } else {
        boss.wardCd -= dt;
        if (boss.wardCd <= 0) {
          boss.state.ward = { t: ward.dur, dur: ward.dur, faces: ward.faces, max: ward.faces, gone: [] };
          if (ward.cry) {
            boss.state.line = ward.cry as LineMoment;
            this.events.emit('character', {
              kind: 'line',
              phase: boss.state.phase,
              moment: boss.state.line,
              ...here,
            });
          }
          this.events.emit('ward', { kind: 'raise', x: boss.state.x, y: boss.state.y, faces: ward.faces });
        }
      }
    }
    // Her clock (`CharacterDef.rewind`): kept for the picture she is least standing in. The
    // first time that picture shows, the wheel hangs for its delay — told of, for a turn of the
    // wheel is a thing to watch for — and then turns back: what was torn and worn a breath ago
    // stands again, the picture that goes with it returning in its place (`rewindCharacter`).
    // Once: a fight that has seen her clock turn has seen the last of it. She has to still be
    // standing when the wheel comes round — finished inside the delay, nothing turns back.
    const back = boss.def.rewind;
    if (back) {
      if (boss.rewindCd !== null) {
        boss.rewindCd -= dt;
        if (boss.rewindCd <= 0) {
          boss.rewindCd = null;
          const from = boss.state.stage;
          const gained = rewindCharacter(boss, back.to);
          this.events.emit('rewind', {
            x: boss.state.x,
            y: boss.state.y,
            from,
            to: boss.state.stage,
            gained,
            color: boss.def.color,
          });
          if (back.cry) {
            boss.state.line = back.cry as LineMoment;
            this.events.emit('character', {
              kind: 'line',
              phase: boss.state.phase,
              moment: boss.state.line,
              ...here,
            });
          }
        }
      } else if (!boss.rewound && boss.state.stage !== null && boss.state.stage >= back.stage) {
        boss.rewound = true;
        boss.rewindCd = back.delay;
        this.events.emit('charge', { x: boss.state.x, y: boss.state.y + 70, seconds: back.delay });
      }
    }
    // Her attacks fire from where her parts actually are this frame — drawn in the picture
    // showing or not, so long as the part stands; only the ball is turned away by what is drawn.
    // What a kind of attack does is the shot module's business (`bossShots.ts`); the world only
    // hands over the field it may fire into, and a part that is torn off fires nothing.
    boss.attackCd -= dt;
    if (boss.attackCd > 0 || this.rally) return;
    const due = characterAttack(boss);
    const basic = !due.once && !due.cry && ['volley', 'fan', 'rain', 'orb'].includes(due.kind);
    const attack = basic ? (this.rallyAttack(boss.level) ?? due) : due;
    // What she throws names her and the attack (`damageLog.ts`), cried skill included — the hit
    // log reads the name the fight announced, not the pattern key.
    const origin: ShotOrigin = {
      boss: boss.def.id,
      move: attack.kind,
      ...(attack.cry ? { skill: attack.cry } : {}),
    };
    const span = fireAttack(this.shotContext(origin), characterMuzzlesOf(boss), attack);
    // A drawn-out attack is never run into: her next is due no sooner than a breath after its
    // last shot leaves, whatever pace the phase would otherwise set.
    if (span > 0) {
      boss.attackCd = Math.max(boss.attackCd, span + SHOT_TAIL);
      // A skill cry: the cast is announced as it leaves her, in her own voice. Set straight onto
      // her line — this step has already cleared it, so the HUD's one-frame read catches it —
      // and sounded like any line of hers.
      if (attack.cry) {
        boss.state.line = attack.cry as LineMoment;
        this.events.emit('character', {
          kind: 'line',
          phase: boss.state.phase,
          moment: boss.state.line,
          ...here,
        });
      }
    }
  }

  /**
   * The middle of her, this moment, in world units — the eye anchor's line, `heartDrop` under it
   * where she has one and her mouth's height where she has not, riding her sway: where a shot
   * made of her whole self gathers (`bossShots.ts`'s great fireball). Nothing, where no character
   * stands.
   */
  private heart(): { x: number; y: number } | undefined {
    const her = this.character;
    return her
      ? { x: her.state.x, y: her.state.y + (her.def.heartDrop ?? her.def.mouthDrop ?? 30) }
      : undefined;
  }

  /**
   * The field a boss's attack fires into (`bossShots.ts`): the whole of the world a pattern may
   * touch, and nothing of her states. Built fresh for every attack and every batch of due waves.
   */
  private shotContext(origin: ShotOrigin | null = null, depth = this.shotDepth()): ShotContext {
    const character = this.character;
    return {
      paddle: this.paddle,
      // Her mouth: the eye anchor rides her sway, and her `mouthDrop` hangs the lips under it.
      mouthY: character ? character.state.y + (character.def.mouthDrop ?? 30) : undefined,
      heart: this.heart(),
      level: depth,
      rank: bossRank(depth),
      pace: 1 - this.live.slowField,
      rng: this.rng,
      capacity: () => this.bullets.length < MAX_BULLETS,
      spawn: (bullet) => {
        // A full field refuses a pattern's shots, but never the one shot a cry has named: the
        // arrow and the great fireball are announced before they leave, and a field one shot over
        // is nothing to a field one shot under.
        if (this.bullets.length >= MAX_BULLETS && !paddleAlone(bullet)) return;
        this.bullets.push({ ...bullet, id: allocId(), ...(origin ? { origin } : {}) });
      },
      shootStandard: (x, y) => this.shoot(x, y, origin ?? undefined),
      announce: (x, y) => this.events.emit('shoot', { x, y }),
      rally: (kind, from, beats) => {
        if (!origin) return;
        this.rally = { kind, from, beats, origin, index: 0, age: 0 };
        this.rallyTurn++;
        this.rallyCd = 12;
        this.events.emit('charge', { ...from, seconds: beats[0].at });
      },
      later: (seconds, fire, windup) => {
        // A first wave told of before it is thrown: the gathering is the world's to sound and to show.
        const tell: Queued['tell'] = windup
          ? {
              ...windup,
              whole: seconds,
              color: this.character?.def.color ?? this.boss?.def.color ?? 0xffe089,
            }
          : null;
        this.shotQueue.push({ in: seconds, fire, tell, origin });
        if (tell) this.events.emit('charge', { x: tell.x, y: tell.y, seconds });
      },
      beam: (spec: BeamSpec) => {
        const color = this.character?.def.color ?? this.boss?.def.color ?? 0xffe089;
        this.beamList.push({
          x: spec.x,
          width: spec.width,
          left: spec.seconds,
          whole: spec.seconds,
          damage: spec.damage,
          color: spec.tint ?? color,
          ...(origin ? { origin } : {}),
          ...(spec.form ? { form: spec.form } : {}),
        });
        // The lane lighting up is sounded like any wind-up: what is about to fall is told of.
        this.events.emit('charge', { x: spec.x, y: this.paddle.y - 240, seconds: spec.seconds });
      },
      field: (spec: FieldSpec) => {
        const color = this.character?.def.color ?? this.boss?.def.color ?? 0xffe089;
        this.jamList.push({
          x: spec.x,
          y: spec.y,
          r: spec.r,
          left: spec.seconds,
          whole: spec.seconds,
          spin: spec.spin,
          color,
        });
        this.events.emit('jam', { x: spec.x, y: spec.y, r: spec.r, spin: spec.spin });
      },
      gale: (spec: GaleSpec) => {
        // One wind at a time: a second raised over the first replaces it, whole.
        this.galeZone = { dir: spec.dir, left: spec.seconds, whole: spec.seconds };
        this.events.emit('gale', {
          dir: spec.dir,
          seconds: spec.seconds,
          x: this.heart()?.x ?? ARENA_W / 2,
          y: this.heart()?.y ?? 150,
        });
      },
      steal: (spec: StealSpec) => {
        const flying = this.balls.filter(
          (ball) => ball.alive && !ball.docked && !ball.child && !ball.ghost && ball.mark <= 0,
        );
        // She rewrites what flies, and leaves a core of her own to fall back on: two balls stay
        // beyond her reach, whatever she asks for.
        const room = Math.max(0, flying.length - STEAL_CORE);
        const count = Math.min(spec.count, room);
        // A beat apart, so what she makes of them does not land as one wall.
        for (let i = 0; i < count; i++) flying[i]!.mark = spec.seconds + i * STEAL_STEP;
      },
      wave: (spec: WaveSpec) => {
        this.strikeList.push({
          form: 'song',
          x: spec.x,
          width: spec.width,
          fromY: spec.fromY,
          y: spec.y,
          depth: spec.depth,
          travel: spec.travel,
          // Told of where it gathered, at her mouth: by the time the patch exists the pour has begun.
          tell: 0,
          age: 0,
          span: spec.span,
          every: spec.every,
          next: spec.every,
          damage: spec.damage,
          color: this.character?.def.color ?? 0x7ec8ff,
          ...(origin ? { origin } : {}),
        });
      },
      plunge: (spec: PlungeSpec) => {
        this.strikeList.push({
          form: 'plunge',
          x: spec.x,
          width: spec.width,
          y: spec.y,
          depth: spec.depth,
          tell: spec.tell,
          travel: spec.travel,
          age: 0,
          span: spec.span,
          every: spec.every,
          next: spec.every,
          damage: spec.damage,
          color: spec.color ?? this.character?.def.color ?? 0x7fb8ff,
          blade: spec.blade,
          handX: spec.handX,
          handY: spec.handY,
          landed: false,
          ...(origin ? { origin } : {}),
        });
        // The lane lighting up is sounded like any wind-up: the telling is the warning.
        this.events.emit('charge', { x: spec.handX, y: spec.handY, seconds: spec.tell });
      },
    };
  }

  /** The patches standing — told of, arriving, or striking — for the renderer and the driver. */
  strikes(): readonly StrikeField[] {
    return this.strikeList;
  }

  /**
   * Brings the standing strikes to their ground and strikes their beats: told of for `tell`
   * seconds (nothing moves and nothing strikes — the patch is lit, and that is all), then
   * `travel` seconds arriving (the song's pour, the plunge's fall), and from then on the patch
   * strikes every `every` seconds for `span` seconds. Both forms are met like any attack: the
   * paddle holding the light's column blocks the beat, and a beat that lands where no paddle
   * holds it costs a shield. Neither throws a shot:
   * no ball shreds either, no parry bats either back, no Aegis line takes either. A strike the
   * level outlived (its caster fell, the fight ended) is dropped with the rest of her world.
   */
  private stepStrikes(dt: number): void {
    if (this.strikeList.length === 0) return;
    if (this.state !== 'playing') {
      this.strikeList.length = 0;
      return;
    }
    let keep = 0;
    for (const strike of this.strikeList) {
      strike.age += dt;
      if (strike.age < strike.tell + strike.travel) {
        this.strikeList[keep++] = strike;
        continue;
      }
      // A strike the level outlived is never struck; a blade that has just come down is
      // sounded once, where it landed.
      if (strike.form === 'plunge' && !strike.landed) {
        strike.landed = true;
        this.events.emit('plunge', {
          x: strike.x,
          y: strike.y,
          width: strike.width,
          depth: strike.depth,
          moment: 'fall',
          color: strike.color,
        });
      }
      // A ball that flies into it is lost to it — the strike is a thing no ball crosses — and
      // comes back from the paddle the way any lost ball does. The song is read whole as the
      // trumpet drawn from her mouth to the patch's floor; the plunge as its blade and its patch.
      this.takesBalls(strike);
      if (this.state !== 'playing') return;
      strike.next -= dt;
      if (strike.next <= 0) {
        strike.next = strike.every;
        const patch = {
          x: strike.x,
          y: strike.y,
          width: strike.width,
          depth: strike.depth,
          color: strike.color,
        };
        const paddle = this.paddle;
        // Both forms are met like any attack: the paddle holding the light's column blocks the
        // beat, and a beat that lands where no paddle holds it costs what anything past the
        // paddle costs. The song and the blade strike the same ground the same way.
        const hits = Math.abs(paddle.x - strike.x) > strike.width / 2 + paddle.halfW;
        if (strike.form === 'plunge')
          this.events.emit('plunge', { ...patch, moment: 'beat', blocked: !hits });
        else this.events.emit('song', { ...patch, blocked: !hits });
        if (hits) {
          // Every beat costs, on its own rhythm: the hit's grace window is spent first, so a
          // shot that landed the moment before is not paid for twice, but the next beat is not
          // swallowed by it either — a beat landing is a count, not a haze.
          if (this.invuln > 0) this.invuln = 0;
          this.damagePlayer(strike.damage, {
            kind: 'strike',
            ...(strike.origin ? { origin: strike.origin } : {}),
            x: strike.x,
          });
          // A beat that was the paddle's last ends the strike with it: the world is cleared where
          // the paddle fell, and this loop must not write the patch back into the list.
          if (this.state !== 'playing') return;
        }
      }
      // Spent once its span is struck: the patch goes dark, and her next attack waits for that.
      if (strike.age < strike.tell + strike.travel + strike.span) this.strikeList[keep++] = strike;
    }
    this.strikeList.length = keep;
  }

  /** Which of the two it is decides where a ball is lost to it. */
  private takesBalls(strike: StrikeField): void {
    if (strike.form === 'plunge') this.plungeTakes(strike);
    else this.songTakes(strike);
  }

  /**
   * Loses to the song every ball of the player's inside its cone, sparing a core of them: the
   * cone runs from her mouth to the patch's floor, a thread at the top and the patch's width at
   * the paddle's line. A lost ball costs what a lost ball costs — tempo, a little meter, a beat
   * before it is back from the paddle — and no more. Sparing the core is counted over the whole
   * flight, step by step: once only the core is left in the air, the cone lets it be, so a
   * player never has nothing to answer her with while the patch is still striking.
   */
  private songTakes(song: SongField): void {
    const floor = song.y + song.depth;
    for (const ball of this.balls) {
      if (this.freeBallCount() <= STRIKE_SPARE) return;
      if (!ball.alive || ball.docked || ball.child || ball.ghost || ball.voided) continue;
      if (ball.y < song.fromY || ball.y > floor) continue;
      // How wide the cone is at the ball's height: nothing at her lips, the patch's width at
      // the patch's top, and the patch's width through the patch.
      const down = clamp((ball.y - song.fromY) / Math.max(1, song.y - song.fromY), 0, 1);
      const reach = 7 + (song.width - 7) * Math.pow(down, 0.42);
      if (Math.abs(ball.x - song.x) > reach / 2 + ball.radius) continue;
      this.loseBall(ball);
      ball.respawnT = STRIKE_RESPAWN;
    }
  }

  /**
   * Loses to the plunge every ball of the player's that touches it, sparing the same core: the
   * blade is read as the whole of its lane above the patch, a sword's breadth wide, and the
   * patch as its full width — so nothing crosses the lane, and nothing crosses the ground it
   * struck, while the blade stands. The same cost as any lost ball, and the same core left in
   * the air.
   */
  private plungeTakes(plunge: PlungeField): void {
    const floor = plunge.y + plunge.depth;
    for (const ball of this.balls) {
      if (this.freeBallCount() <= STRIKE_SPARE) return;
      if (!ball.alive || ball.docked || ball.child || ball.ghost || ball.voided) continue;
      if (ball.y > floor) continue;
      const off = Math.abs(ball.x - plunge.x);
      const inBlade = off <= plunge.blade / 2 + ball.radius;
      const inPatch = ball.y >= plunge.y && off <= plunge.width / 2 + ball.radius;
      if (!inBlade && !inPatch) continue;
      this.loseBall(ball);
      ball.respawnT = STRIKE_RESPAWN;
    }
  }

  /** The beams told of and not yet struck — where, how wide, how far into their hanging — for the renderer and the driver. */
  beams(): readonly BeamTell[] {
    return this.beamList;
  }

  /**
   * Counts the told-of beams down. When one has hung long enough it strikes: the flash is the
   * world's to show, and the lane is met the way any strike is met — the paddle holding the
   * light's column blocks it, and a beam landing where no paddle stands costs what anything
   * past the paddle costs. The lanes of one volley fall a breath apart, so a block buys the
   * same grace window a hit would have opened: hold the first lane to strike and the lanes
   * behind it fall inside that breath — a whole volley met by standing in any one of its
   * lanes. A beam the level outlived (its thrower fell, the fight ended) is dropped, not struck.
   */
  private stepBeams(dt: number): void {
    if (this.beamList.length === 0) return;
    if (this.state !== 'playing') {
      this.beamList.length = 0;
      return;
    }
    let keep = 0;
    for (const beam of this.beamList) {
      beam.left -= dt;
      if (beam.left > 0) {
        this.beamList[keep++] = beam;
        continue;
      }
      // The same hold the song and the blade are met by, down to the slack: touching the lane
      // blocks, standing clear of it pays — and the block spends the breath a hit would have,
      // so the lanes behind a held one are covered by the hold, not by another wound.
      const blocked = Math.abs(this.paddle.x - beam.x) <= this.paddle.halfW + beam.width / 2;
      // A wing thrust's edges ran in from the ends of her wings: said here, as they stood the
      // moment the stroke landed, for the feel to draw them from there.
      const tips = beam.form === 'lance' && this.character ? wingTipsOf(this.characterDiscs()) : null;
      this.events.emit('beam', {
        x: beam.x,
        color: beam.color,
        width: beam.width,
        blocked,
        ...(beam.form ? { form: beam.form } : {}),
        ...(tips ? { tips } : {}),
      });
      if (blocked) this.invuln = Math.max(this.invuln, 0.9);
      else
        this.damagePlayer(beam.damage, {
          kind: 'beam',
          ...(beam.origin ? { origin: beam.origin } : {}),
          x: beam.x,
        });
    }
    this.beamList.length = keep;
  }

  /** The interference fields standing — where, how wide, how far into their span — for the renderer and the driver. */
  jamZones(): readonly JamZone[] {
    return this.jamList;
  }

  /** The wind over the field — which way it runs and how far into its span — for the renderer; null in still air. */
  gale(): GaleZone | null {
    return this.galeZone;
  }

  /** Counts the wind down; what expires drops. A wind the level outlived drops with the rest of her world. */
  private stepGale(dt: number): void {
    const gale = this.galeZone;
    if (!gale) return;
    gale.left -= dt;
    if (gale.left <= 0 || this.state !== 'playing') this.galeZone = null;
  }

  /**
   * Counts the standing interference fields down; what expires goes dark. A field the level
   * outlived (its caster fell, the fight ended) is dropped with the rest of her world — a dome
   * whose caster is gone rewrites nobody.
   */
  private stepJam(dt: number): void {
    if (this.jamList.length === 0) return;
    if (this.state !== 'playing') {
      this.jamList.length = 0;
      return;
    }
    let keep = 0;
    for (const zone of this.jamList) {
      zone.left -= dt;
      if (zone.left > 0) this.jamList[keep++] = zone;
    }
    this.jamList.length = keep;
  }

  /** The waves that have come due leave now, from wherever her parts stand; the rest are a step nearer. */
  private fireQueued(dt: number): void {
    const queue = this.shotQueue;
    if (queue.length === 0) return;
    let due = false;
    for (const shot of queue) {
      shot.in -= dt;
      if (shot.in <= 0) due = true;
    }
    if (!due || this.state !== 'playing') return;
    const parts = this.character
      ? characterMuzzlesOf(this.character)
      : this.boss && !this.boss.dead
        ? this.turrets(this.boss.attackAt)
        : [];
    // The wave fires into a context built for its own attack, so what it throws names the attack
    // it came from — one context per origin in the due set, built lazily and reused.
    let cache: { origin: ShotOrigin | null; ctx: ShotContext } | null = null;
    const ctxFor = (origin: ShotOrigin | null): ShotContext => {
      if (!cache || cache.origin !== origin) cache = { origin, ctx: this.shotContext(origin ?? undefined) };
      return cache.ctx;
    };
    let keep = 0;
    for (const shot of queue) {
      if (shot.in > 0) queue[keep++] = shot;
      else shot.fire(ctxFor(shot.origin), parts);
    }
    queue.length = keep;
  }

  /** The attacks gathering to be thrown — where, and how far into their wind-up — for the renderer to draw. */
  charges(): Charge[] {
    const out: Charge[] = [];
    const heart = this.heart();
    for (const shot of this.shotQueue) {
      const tell = shot.tell;
      if (!tell) continue;
      // A gathering her wings fold in on rides her as she sways: it is at her middle, and she is
      // what moves — told of at one place and left there, it would be a light she had drifted
      // away from, and the ball would leave her from somewhere else again.
      out.push(
        tell.form === 'converge' && heart
          ? { ...tell, x: heart.x, y: heart.y, left: shot.in }
          : { ...tell, left: shot.in },
      );
    }
    return out;
  }

  /**
   * Tells of something gathering at a place for `seconds`, in a colour, and runs `fire` when it
   * comes due — in play, as any attack's wave is. A companion's bloom mark: drawn as a gathering
   * of light by the same hand that draws a boss's wind-up, read as "something will open here".
   */
  tell(x: number, y: number, seconds: number, color: number, fire: () => void = () => {}): void {
    this.shotQueue.push({ in: seconds, fire, tell: { x, y, whole: seconds, color }, origin: null });
    this.events.emit('charge', { x, y, seconds });
  }

  /**
   * Bricks poured into the field: a block of them, where cells are free. They come down like
   * any the lattice summons, and count towards the level's bricks like any other.
   */
  private reforge(rule: NonNullable<CharacterDef['reforge']>): void {
    if (this.bricks.length > 150) return;
    // The pour walks up the field as it sinks (a swarm boss wave holds no rebase of its own),
    // and its deepest row keeps `POUR_ROOM` of clear field above the danger line — a row past
    // that lands flush with the line as an instant breach, nothing the paddle could ever reach.
    // Where the ceiling has moved off her own pour row, the block's footing is drawn at random
    // within the band above it and it grows upward from there — the more rows it takes, the
    // higher it stands, never nearer the line; a field that holds (the campaign's does) pours
    // just where she always did, one row, unchanged.
    const deep = Math.min(
      rule.row,
      Math.floor((DANGER_Y - POUR_ROOM - GRID.brickH - GRID.y0 - this.fieldOffset) / GRID.pitchY),
    );
    if (deep < 0) return;
    if (deep === rule.row) {
      this.pourRow(rule, rule.row, 1);
      return;
    }
    // The footing is drawn from the pour's own stream — seeded off the run, the level and how
    // many bricks stand — never off the world's: a draw here would reshuffle every roll that
    // follows. Half the rains fall as one block, half scatter loose over the same band.
    const pour = new RNG(hashCombine(this.run.seed, this.level.index, this.brickTotal, 0x90e7));
    const bottom = pour.int(Math.max(0, deep - POUR_SPREAD), deep);
    const rows = Math.min(pour.int(1, POUR_ROWS), bottom + 1);
    if (pour.chance(0.5)) this.pourScatter(rule, pour, bottom, rows);
    else this.pourRow(rule, bottom, rows);
  }

  /**
   * Lays `count * rows` scattered poured bricks over the band above `bottom`: every cell drawn
   * at random, a fifth of them gold, none of them two to a cell. All the draws read the pour's
   * own stream, so a scattered rain spends none of the world's.
   */
  private pourScatter(
    rule: NonNullable<CharacterDef['reforge']>,
    pour: RNG,
    bottom: number,
    rows: number,
  ): void {
    const palette = CHAPTERS[this.level.chapter]?.bricks ?? [0x27e0ff];
    const top = Math.max(0, bottom - rows + 1);
    // The field as it stood before this pour: a scattered cell keeps the same distance from
    // what was already standing that a block's cell would have.
    const taken = this.bricks.filter((b) => !b.dead).map((b) => ({ col: b.col, row: b.row }));
    const laid = new Set<string>();
    let count = 0;
    const total = rule.count * rows;
    for (let at = 0; at < total * 4 && count < total; at++) {
      const col = pour.int(0, GRID.cols - 1);
      const row = pour.int(top, bottom);
      const key = `${col}:${row}`;
      if (laid.has(key)) continue;
      if (taken.some((t) => t.col === col && Math.abs(t.row - row) < POUR_SPREAD + 1)) continue;
      laid.add(key);
      const type: BrickType = pour.chance(0.2) ? 'gold' : 'normal';
      const brick = makeBrick({
        col,
        row,
        type,
        hp: Math.max(1, Math.round(this.wallUnit() * BRICK_HP[type])),
        color: type === 'gold' ? 0xffc93c : (palette[row % palette.length] ?? 0x27e0ff),
        seed: pour.next(),
      });
      brick.vy = 9 + this.level.index * 0.6;
      brick.poured = true;
      this.bricks.push(brick);
      this.brickTotal++;
      count++;
    }
    if (count > 0) this.events.emit('summon', { count });
  }

  /**
   * Lays a block of poured bricks `rows` deep with its deepest row at `bottom`: where a cell is
   * free, a fifth of them gold.
   */
  private pourRow(rule: NonNullable<CharacterDef['reforge']>, bottom: number, rows: number): void {
    const palette = CHAPTERS[this.level.chapter]?.bricks ?? [0x27e0ff];
    const start = this.rng.int(0, 12 - rule.count);
    // A cell is laid only where the field before this pour had room: the check spans the whole
    // band per column, and reads the field as it stood — the block's own cells are its to lay,
    // and must not crowd each other off.
    const taken = this.bricks.filter((b) => !b.dead).map((b) => ({ col: b.col, row: b.row }));
    let count = 0;
    for (let row = bottom - rows + 1; row <= bottom; row++) {
      for (let i = 0; i < rule.count; i++) {
        const col = start + i;
        if (taken.some((t) => t.col === col && Math.abs(t.row - row) < POUR_SPREAD + 1)) continue;
        const type: BrickType = this.rng.chance(0.2) ? 'gold' : 'normal';
        const brick = makeBrick({
          col,
          row,
          type,
          hp: Math.max(1, Math.round(this.wallUnit() * BRICK_HP[type])),
          color: type === 'gold' ? 0xffc93c : (palette[row % palette.length] ?? 0x27e0ff),
          seed: this.rng.next(),
        });
        brick.vy = 9 + this.level.index * 0.6;
        brick.poured = true;
        this.bricks.push(brick);
        this.brickTotal++;
        count++;
      }
    }
    if (count > 0) this.events.emit('summon', { count });
  }

  /** The scatter shots a burst produces: a fan across the lower half, from where the orb burst. */
  private scatterFrom(bullet: Bullet, count: number): void {
    const speed = (240 + this.shotDepth() * 3) * (1 - this.live.slowField);
    for (let i = 0; i < count; i++) {
      if (this.bullets.length >= MAX_BULLETS) return;
      // A lone fragment flies straight down the fan's middle; the share below guards the division.
      const angle = count > 1 ? Math.PI * (0.12 + (0.76 * i) / (count - 1)) : Math.PI / 2;
      this.bullets.push({
        id: allocId(),
        x: bullet.x,
        y: bullet.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 7,
        dead: false,
        // The burst wears its parent's look: a bud scatters into petals, a steel orb into
        // steel — the field reads the school from the fragments, not a plain diamond.
        visual: bullet.visual,
        tint: bullet.tint,
        ...(bullet.origin ? { origin: bullet.origin } : {}),
      });
    }
    this.events.emit('shoot', { x: bullet.x, y: bullet.y });
  }

  private bossShoot(): void {
    const turrets = this.bricks.filter((brick) => !brick.dead && brick.bossRole === 'turret');
    const source = turrets.length > 0 ? this.rng.pick(turrets) : null;
    const x = source?.x ?? ARENA_W / 2 + (this.boss?.x ?? 0);
    const y = (source?.y ?? 120) + 14;
    this.shoot(x, y, { boss: this.boss?.def.id ?? 'turret', move: 'aimed' });
  }

  /**
   * A turret brick's turn: its plain aimed shot, and — every third turn, from the rungs the
   * ladder gives it — one of the bosses' own patterns thrown from where it stands (`bossShots.ts`).
   * A turret is a small boss's gun: what it gains with depth is what a boss gains, a rung every
   * fifth level. What it throws leaves in one wave, so nothing of its own waits on the boss's
   * queue — and where the field is full its turn simply passes, as any shot's would.
   */
  private turretShoot(brick: Brick): void {
    brick.shots++;
    // Its pattern turn is its own, offset by its id: several guns on one clock would otherwise
    // all throw at once — a spike, where the field reads a rhythm.
    const kind =
      (brick.shots + brick.id) % 3 === 0
        ? turretPatternAt(this.stream ? this.waveLevel(this.streamWave) : this.level.index)
        : null;
    const origin: ShotOrigin = { boss: 'turret', move: kind ?? 'aimed' };
    if (kind) {
      const span = fireAttack(
        this.shotContext(origin, this.stream ? this.waveLevel(this.streamWave) : this.level.index),
        [
          {
            id: 'turret',
            key: -1,
            x: brick.x,
            y: brick.y + brick.h / 2,
            radius: 14,
            state: 'intact',
            defense: 0,
          },
        ],
        // The sprinkle is three stars; what closes and the curtain count from the depth as the
        // bosses' own do. Whatever it throws carries the turret's own colour.
        {
          kind,
          shots: kind === 'rain' ? 3 : undefined,
          shot: { radius: 7, visual: 'mote', tint: brick.color },
        },
      );
      brick.shootCd = Math.max(brick.shootCd, span + SHOT_TAIL);
      return;
    }
    this.shoot(brick.x, brick.y + brick.h / 2, origin);
  }

  private summon(kind: SummonKind): void {
    const boss = this.boss;
    if (!boss || this.bricks.length > 150) return;
    // The isles' rhythm window: stardust called into the body's own empty cells, corridors
    // included, until it stands whole again — dense, and worth a blast's reach once more.
    // The fillers ride the body (no sink of their own) so they stay its cells while they last.
    const fillCells: [number, number][] = [];
    boss.def.rows.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) if (line[c] === '.') fillCells.push([c, r + 1]);
    });
    const top = boss.def.rows.length + 2;
    const layout: Record<Exclude<SummonKind, 'fill'>, [number, number][]> = {
      wings: [
        [0, top],
        [1, top],
        [10, top],
        [11, top],
        [0, top + 1],
        [1, top + 1],
        [10, top + 1],
        [11, top + 1],
      ],
      row: [
        [3, top],
        [4, top],
        [5, top],
        [6, top],
        [7, top],
        [8, top],
      ],
      cross: [
        [5, top],
        [6, top],
        [1, top + 1],
        [10, top + 1],
        [5, top + 2],
        [6, top + 2],
      ],
    };
    const cells = kind === 'fill' ? fillCells : layout[kind];
    const palette = CHAPTERS[this.level.chapter]?.bricks ?? [0x27e0ff];
    let count = 0;
    for (const [col, row] of cells) {
      if (this.bricks.some((b) => !b.dead && b.col === col && b.row === row)) continue;
      const type: BrickType = kind !== 'fill' && this.rng.chance(0.2) ? 'gold' : 'normal';
      const brick = makeBrick({
        col,
        row,
        type,
        hp: Math.max(1, Math.round(this.wallUnit() * BRICK_HP[type])),
        color: type === 'gold' ? 0xffc93c : (palette[row % palette.length] ?? 0x27e0ff),
        seed: this.rng.next(),
      });
      // A swarm boss's calls sink at a walking pace: a healthy build ends her long before they
      // matter, a stalled one meets them at the line — the fight's own timer, with no enrage
      // push to walk her body into the line first.
      if (kind !== 'fill') brick.vy = this.stream ? 6 : 9 + this.level.index * 0.6;
      this.bricks.push(brick);
      this.brickTotal++;
      count++;
    }
    if (count > 0) this.events.emit('summon', { count });
  }

  /** The last boss brick fell. Everything it summoned goes up in a cascade. */
  private bossDefeated(): void {
    const boss = this.boss;
    if (!boss || boss.dead) return;
    boss.dead = true;
    this.bosses++;
    this.shotQueue.length = 0;
    this.rally = null;
    this.beamList.length = 0;
    this.jamList.length = 0;
    this.galeZone = null;
    this.strikeList.length = 0;
    this.events.emit('boss', { phase: 'die' });
    // A swarm boss wave: with her gone the feed resumes, the wave the boss took counts done, and
    // the shield gains what a campaign boss clear would have paid — the mode has no level ends,
    // so the breather rides the fall itself.
    if (this.stream) {
      this.streamWavesDone++;
      // The campaign pays a boss clear with a shield and its sector with a refill; the swarm has
      // no sector ends, so the boss pays both — the breather a marathon run needs to keep going.
      this.hp = Math.min(this.maxHp, this.hp + 2);
    }
    let i = 0;
    for (const brick of this.bricks) {
      if (brick.dead || brick.boss) continue;
      const target = brick;
      this.after(0.1 + i * 0.05, () => {
        if (!target.dead) explode(this, target.x, target.y, 100, target.maxHp * 50, target.color, 'summon');
      });
      i++;
    }
  }

  // ───────────────────────────── swarm feed ─────────────────────────────

  /**
   * The wave as the feed's ladder counts it (`ladderStride`): every per-wave curve reads this,
   * so a feed that pours faster than the standard one climbs its curves at the same pace per
   * minute. Swarm paths only.
   */
  private ladderWave(wave: number): number {
    return wave / this.stream!.ladderStride;
  }

  /** The scaled level a swarm wave is built at: the climb knob every curve here reads. */
  private waveLevel(wave: number): number {
    return Math.max(1, this.ladderWave(wave) * SWARM_LEVEL_PER_WAVE);
  }

  /**
   * What a character boss is worth in the swarm, as a multiple of her home-level self: her
   * parts keep their shares, the whole is `SWARM_HERS_BLOWS_PER_DRAFT` blows per card the build
   * has been dealt, between `SWARM_HERS_BLOWS_MIN` and `SWARM_HERS_BLOWS_MAX`.
   */
  private hersStretch(home: number): number {
    const blows = Math.min(
      SWARM_HERS_BLOWS_MAX,
      Math.max(SWARM_HERS_BLOWS_MIN, SWARM_HERS_BLOWS_PER_DRAFT * Math.max(1, this.buildDepth)),
    );
    return blows / bossDurabilityAt(home);
  }

  /** The swarm's wall multiplier at a wave: whole from `SWARM_WALL_HP_FULL` on, absent before `SWARM_WALL_HP_FROM` (both ladder waves). */
  private wallHpMult(wave: number): number {
    const span = Math.max(1, SWARM_WALL_HP_FULL - SWARM_WALL_HP_FROM);
    return 1 + (SWARM_WALL_HP - 1) * clamp((this.ladderWave(wave) - SWARM_WALL_HP_FROM) / span, 0, 1);
  }

  /**
   * Hit points of a plain brick where the field's wall stands right now. A level run reads the
   * plan it was opened with (`level.hpUnit`, tier share folded in by `buildLevel`). The swarm is
   * opened on one plan and never leaves it, so it reads its own ladder instead — the campaign
   * curve at the wave's depth under the swarm's wall multiplier — and everything the feed adds
   * to the field is worth it: the wave, a lattice boss priced in walls, her summons, a character
   * boss's poured bricks. (Left on the plan's, every summoned brick of a deep run was a
   * level-one brick.) The swarm has never read the tier's own hit-point share, and still does
   * not: its tiers differ by what the field shoots, not by how long a brick stands.
   */
  private wallUnit(): number {
    if (!this.stream) return this.level.hpUnit;
    return hpUnit(this.waveLevel(this.streamWave)) * this.wallHpMult(this.streamWave);
  }

  /**
   * The depth a shooter of the field fights at: what its patterns have earned, how dense they
   * come and how fast its shots fly. A level run's is its level's. The swarm reads its own
   * ladder — a lattice boss wave is the campaign's boss of that wave number, a character's is
   * her own (`CharacterBoss.level`) — and where neither stands, the depth the wall was built at.
   * (Left on the plan's, every boss of the run threw the first level's share for ever.)
   */
  private shotDepth(): number {
    if (!this.stream) return this.level.index;
    if (this.boss && !this.boss.dead) return this.ladderWave(this.streamWave);
    if (this.character && !this.character.state.defeated) return this.character.level;
    return this.waveLevel(this.streamWave);
  }

  /** Soften the late climb before applying the tier multiplier. Every wave here is a ladder wave. */
  private swarmDescentAt(wave: number): number {
    const ladder = this.ladderWave(wave);
    const depth = ladder * SWARM_LEVEL_PER_WAVE;
    const early = Math.min(ladder, SWARM_SOFT_CAP_WAVE);
    const squeeze = 1 + SWARM_SQUEEZE_PER_WAVE * Math.max(0, early - SWARM_SQUEEZE_WAVE);
    const start = (4 + early * SWARM_LEVEL_PER_WAVE * 0.15) * squeeze;
    const extra = ladder - early;
    const speed = lerp(start, SWARM_DESCENT_LIMIT, extra / (extra + SWARM_DESCENT_HALF_SPAN));
    return speed * (1 + (this.diff.descentMult - 1) * Math.min(1, 0.3 + (depth - 1) / 16));
  }

  /**
   * Opens a swarm boss wave: the roster's next def walks in as a full brick body, priced against
   * the wall economy (`SWARM_BOSS_WALLS`), not the campaign lattice curve — which is tuned for
   * the campaign's shallow rungs and grows into a mountain by the deep waves. Reuses the lattice
   * boss's own wiring — parts, sway, summons, patterns — and she takes her slots in place (her
   * parts ride the boss's own sway, not the bricks' sink).
   */
  private openBossWave(): void {
    this.rallyTurn = 0;
    this.rallyCd = 0;
    const wave = this.streamWave;
    // Her depth is the ladder's — a wave-10 boss on a two-wave stride is the ladder's wave-5
    // boss, priced and armed as that one — while the roster walks the boss waves as poured.
    const depth = this.ladderWave(wave);
    this.descentNow = this.swarmDescentAt(wave);
    // Off the feed's own cadence, not the campaign's constant: a variant that spaces its boss
    // waves wider walks the same roster, one def per boss wave.
    const bossRank = Math.max(0, Math.floor(wave / this.stream!.bossEvery) - 1);
    // Hers and the lattice's, alternating — the endless ladder's own rhythm. Where the build
    // cannot show a character (or the roster is empty, as in the platform package) the lattice
    // takes every boss wave instead; her cut of the ladder costs nothing there.
    const hers =
      this.allowCharacter && bossRank % 2 === 0 && BOSS_LOOP.length > 0
        ? BOSS_LOOP[(bossRank / 2) % BOSS_LOOP.length]!.def
        : null;
    if (hers) {
      // She wears by the blow, so the wave counter is no measure of what the build can put on
      // her: she stands as deep as the cards it has been dealt, at her swarm price in blows
      // over her home-level self (`hersStretch`) — never on the campaign curve by the wave
      // number, which by the deep waves asked more blows than a build drafting on a clock
      // could deliver in minutes.
      const home = homeLevelOf(hers);
      const boss = startCharacterBoss(hers, Math.max(home, this.buildDepth + 1), this.diff.bulletMult);
      boss.stretch = this.hersStretch(home);
      this.character = boss;
      // Her clock starts with her: the swarm's own pacing of the fight (the feed's `hersSeconds`).
      this.hersStood = 0;
      this.hersTireRate = -1;
      this.hersTireT = 0;
      this.hersSplash = SWARM_HERS_SPLASH;
      return;
    }
    const def = BOSSES[bossRank % BOSSES.length]!;
    // Two passes: weigh her parts first, then price the whole body at `SWARM_BOSS_WALLS` walls
    // of the current wave — the same economy the walls around her are paid in.
    let partsWeight = 0;
    def.rows.forEach((line) => {
      for (const ch of line) {
        if (ch !== '#' && ch !== '@' && ch !== 't') continue;
        partsWeight += BOSS_HP[ch === '@' ? 'core' : ch === 't' ? 'turret' : 'armor'];
      }
    });
    const wallHp = 84 * this.wallUnit();
    const scale = partsWeight > 0 ? (SWARM_BOSS_WALLS * wallHp) / (hpUnit(depth) * partsWeight) : 1;
    let maxHp = 0;
    def.rows.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) {
        const ch = line[c];
        if (ch !== '#' && ch !== '@' && ch !== 't') continue;
        const role: BossRole = ch === '@' ? 'core' : ch === 't' ? 'turret' : 'armor';
        const part = BOSS_HP[role] * scale;
        const hp = Math.max(1, Math.round(hpUnit(depth) * part));
        maxHp += hp;
        const brick = makeBrick({
          col: c,
          row: r + 1,
          type: 'normal',
          hp,
          color:
            role === 'core'
              ? def.coreColor
              : role === 'turret'
                ? mixHex(def.color, 0xffffff, 0.55)
                : def.color,
          seed: this.streamRng!.next(),
          bossRole: role,
        });
        this.bricks.push(brick);
        this.brickTotal++;
      }
    });
    this.boss = {
      def,
      x: 0,
      y: 0,
      t: 0,
      phase: 1,
      hp: maxHp,
      maxHp,
      parts: 0,
      speed: 1,
      summonCd: def.summonInterval * 0.6,
      shootCd: 2,
      attackAt: 0,
      enraged: false,
      dead: false,
    };
  }

  /**
   * Pours the next swarm wave in: a full wall built from the level's own recipe, entering as one
   * formation above the field's top and sliding down to its lattice slots (`restY`) in a fixed
   * pour time, whatever the wave's size.
   *
   * Every wave is a fresh board: the field's descent is rebased to zero first — the stragglers
   * of the wave before ride the rebase where they stand — so each wall lands where the first
   * one did, and the run's death is the spiral of clearing a wall before its own descent walks
   * it into the danger line, not an inherited offset no wave could survive.
   */
  private spawnWave(): void {
    if (!this.stream) return;
    this.streamWave++;
    this.streamPourAt = this.time;
    const wave = this.streamWave;
    const depth = this.waveLevel(wave);
    this.descentNow = this.swarmDescentAt(wave);
    // Rebase the field: everything still alive keeps its on-screen place while the coordinate
    // origin returns to the top, so the poured wave always lands in the same band.
    const rebase = this.fieldOffset;
    if (rebase > 0) {
      this.fieldOffset = 0;
      for (const brick of this.bricks) if (!brick.dead) brick.baseY += rebase;
    }
    if (wave % this.stream.bossEvery === 0) {
      this.openBossWave();
      return;
    }
    const cells = buildWaveCells(depth, this.streamRng!, this.diff);
    const fresh: Brick[] = [];
    const hpUnitAt = this.wallUnit();
    // The formation's bottom row enters `SWARM_ENTRY_MARGIN` above the field's top; every brick
    // keeps the slot it was poured for (`restY`), and the rest clamp parks it there.
    const maxRow = cells.reduce((deepest, cell) => Math.max(deepest, cell.row), 0);
    const bottomY = GRID.y0 + maxRow * GRID.pitchY;
    // The feed's own pour shape: how fast a wave slides in, and whether a brick keeps part of
    // its hit points while it lands (the frenzy feed holds nothing back).
    const { pourSeconds, sink: sinkFloor, landHold } = this.stream;
    const shift = GRID.y0 - SWARM_ENTRY_MARGIN - bottomY;
    const sink = Math.max(sinkFloor, -shift / pourSeconds);
    // A few remaining bricks may see the next wave's speed. Budget the fastest possible
    // field over the hold and clear window, even if every pour comes as soon as allowed.
    const horizon = pourSeconds + landHold + SWARM_CLEAR_WINDOW;
    const gap = this.stream.pourGap;
    const fastest =
      gap > 0
        ? this.swarmDescentAt(wave + Math.floor(horizon / gap))
        : SWARM_DESCENT_LIMIT * this.diff.descentMult;
    const pace = 1 - this.live.slowField;
    for (const cell of cells) {
      const part = BRICK_HP[cell.type];
      const brick = makeBrick({
        col: cell.col,
        row: cell.row,
        type: cell.type,
        hp: Math.max(1, Math.round(hpUnitAt * part)),
        color: cell.color,
        seed: this.streamRng!.next(),
      });
      brick.baseY += shift;
      brick.y = brick.baseY;
      brick.vy = sink;
      brick.restY = brick.baseY - shift;
      // The landing hold, counted from the moment the brick's row comes under the top line: the
      // bottom row is in as the wave is born, every row above it a row's spacing later.
      if (landHold > 0) {
        const hold = ((maxRow - cell.row) * GRID.pitchY) / sink + landHold;
        // The pour stops at restY, the field keeps moving. Both paths must reach the line.
        const line = DANGER_Y - brick.h / 2;
        const sliding = (line - brick.y) / (sink + fastest);
        const parked = (line - brick.restY) / fastest;
        const breachAt = Math.max(sliding, parked) / pace;
        // Allow for the initial pour step and rounding the release up to a simulation tick.
        const safeHold = Math.min(hold, breachAt - SWARM_CLEAR_WINDOW - 2 / 60);
        if (safeHold > 0) brick.freshT = this.time + safeHold;
      }
      this.bricks.push(brick);
      this.brickTotal++;
      fresh.push(brick);
    }
    // The wave's generators shield their neighbours and its portals pair up — the same wiring
    // the opening wall gets, scoped to what this wave brought so older links stay untouched.
    wireWaveBricks(this.bricks, fresh, depth);
    this.events.emit('summon', { count: cells.length });
  }

  /**
   * Whether the feed owes a wave now: no boss standing, and either the field thinned to the
   * threshold or the wave clock ran out — the shmup rule. Clearing fast only buys the next wave
   * sooner; clearing slow means the field stacks until it breaches.
   */
  private swarmDue(): boolean {
    const stream = this.stream;
    if (!stream || this.state !== 'playing') return false;
    if (this.boss && !this.boss.dead) return false;
    if (this.character && !this.character.state.defeated) return false;
    if (this.bricks.length > 150) return false;
    // The pour floor: a hot build thins the field faster than a wave takes to sink in, and
    // without it the feed would flood waves out back to back until the count outran the game.
    if (this.time - this.streamPourAt < stream.pourGap) return false;
    if (this.time - this.streamPourAt >= stream.waveSeconds) return true;
    let live = 0;
    for (const brick of this.bricks) if (!brick.dead && !brick.poured) live++;
    return live <= stream.spawnThreshold;
  }

  // ───────────────────────────── companions ─────────────────────────────

  /** Seconds of clock a cast costs this run's companions, after the build's cooldown fold. */
  get companionCost(): number {
    return COMPANION_COST * this.live.companionCdMult;
  }

  /** Whether the companion at `index` holds a cast on her own clock. */
  companionReadyAt(index: number): boolean {
    const pick = this.party[index];
    return pick !== undefined && (this.run.companionT[pick.id] ?? 0) >= this.companionCost;
  }

  /** How far her own clock has come, 0..1. */
  companionChargeAt(index: number): number {
    const pick = this.party[index];
    return pick ? Math.min(1, (this.run.companionT[pick.id] ?? 0) / this.companionCost) : 0;
  }

  /** Seconds left of the momentum window: a cast inside it lands a quarter harder. */
  get companionMomentum(): number {
    return this.momentumT;
  }

  /** Seconds left of the hand window: any perfect touch opens it; a hand-thrown cast rides it. */
  get companionHand(): number {
    return Math.max(this.momentumT, this.handT);
  }

  /** The skill the companion at `index` is carried with: the one her badge names and her cast throws. */
  companionSkillAt(index: number): CompanionSkill | null {
    const pick = this.party[index];
    return pick ? skillOf(pick.id, pick) : null;
  }

  /** What a cast of hers is worth right now: half, when it is herself she would be landing on. */
  companionFactor(id: string): number {
    // A clock that strikes nothing has nothing to be turned away on herself — and neither has a
    // wall.
    const kind = skillOf(
      id,
      this.party.find((pick) => pick.id === id),
    ).kind;
    if (kind === 'rewind' || kind === 'ward' || kind === 'aegis') return 1;
    return this.character?.def.id === id ? 0.5 : 1;
  }

  /**
   * Whether the companion at `index` holds a cast she is waiting to throw: her clock is full and
   * what she would do has nothing to do yet — 日和's clock with no lost shield in its reach, her
   * ward under a clear sky. A striker is never waiting: her badge says what her clock says and
   * no more.
   */
  companionWaitingAt(index: number): boolean {
    const pick = this.party[index];
    if (!pick || !this.companionReadyAt(index)) return false;
    return !companionWorth(this, pick.id, this.momentumT > 0 ? MOMENTUM_BONUS : 0);
  }

  /**
   * Throws a companion's cast: `index` names her, left out it is the first of them holding one.
   * Her own clock must hold a cast, and the cast must have something to do — something on the
   * field to strike or, for the one who turns the clock, a lost shield to give back; a ward
   * thrown by the player's own hand always has (her autopilot waits for a falling shot); a cast
   * inside the momentum window lands harder — half again when the player's own hand threw it, a
   * quarter when her autopilot did — and the cast costs her clock alone. False, and nothing
   * thrown, when any of that fails.
   */
  castCompanion(index?: number, manual = false): boolean {
    const party = this.party;
    if (party.length === 0 || this.state !== 'playing') return false;
    // Momentum pays the player's own timing first and the autopilot's patience second: the
    // bigger share belongs to a hand-thrown cast inside a window. Any perfect touch —
    // catch, parry or centre block — opens the hand window a manual cast rides; the
    // autopilot still waits on the catch-and-parry window alone, whose pace a boss fight's
    // stream of blocks would otherwise erase.
    const riding = this.momentumT > 0;
    const handy = Math.max(this.momentumT, this.handT) > 0;
    const bonus = manual ? (handy ? MOMENTUM_BONUS_MANUAL : 0) : riding ? MOMENTUM_BONUS : 0;
    // Left out, it is the first of them whose clock holds a cast that has something to do.
    const able = (at: number): boolean =>
      this.companionReadyAt(at) && companionWorth(this, party[at]!.id, bonus, manual);
    const at =
      index === undefined
        ? party.findIndex((_, each) => able(each))
        : Math.max(0, Math.min(party.length - 1, Math.floor(index)));
    if (at < 0 || at >= party.length || !able(at)) return false;
    const pick = party[at];
    const run = this.run;
    run.companionT[pick.id] = Math.max(0, (run.companionT[pick.id] ?? 0) - this.companionCost);
    const cast = castCompanionSkill(this, pick.id, bonus);
    this.companionCasts++;
    this.autoHold[at] = 0;
    this.events.emit('companion', {
      id: pick.id,
      skill: cast.kind,
      x: this.paddle.x,
      y: this.paddle.y - PADDLE_H / 2,
      color: cast.color,
      boosted: bonus > 0,
      bonus,
      /** Thrown by the player's own hand — her announcement preempts the autopilot's queue. */
      manual,
    });
    return true;
  }

  /**
   * Each companion's own clock, the momentum window and whatever a cast left in the air. A clock
   * runs only while the level plays, and holds still once it is full: a cast is never banked on
   * top of another. A companion set to throw on her own does so when *her* clock is full — at
   * once inside a momentum window, and after a short wait without one, so she follows a perfect
   * catch when there is one to follow. Two of them filling together both go: their beats are
   * their own.
   */
  private tickCompanions(dt: number): void {
    if (this.party.length === 0) return;
    if (this.momentumT > 0) this.momentumT = Math.max(0, this.momentumT - dt);
    if (this.handT > 0) this.handT = Math.max(0, this.handT - dt);
    if (this.state !== 'playing') {
      this.companionShots.length = 0;
      this.companionBeam = null;
      this.companionSongs.length = 0;
      this.companionPlunges.length = 0;
      this.companionBolts.length = 0;
      this.companionChimeras.length = 0;
      this.playerWard = null;
      this.companionHack = null;
      return;
    }
    const run = this.run;
    const cost = this.companionCost;
    this.party.forEach((pick) => {
      const before = run.companionT[pick.id]!;
      if (before < cost) {
        run.companionT[pick.id] = Math.min(cost, before + dt);
        if (run.companionT[pick.id]! >= cost) this.events.emit('companionReady', { id: pick.id });
      }
    });
    stepCompanionShots(this, dt);
    stepCompanionBeam(this, dt);
    stepCompanionSongs(this, dt);
    stepCompanionPlunges(this, dt);
    stepCompanionBolts(this, dt);
    stepCompanionWard(this, dt);
    stepCompanionHack(this, dt);
    stepCompanionChimera(this, dt);
    this.party.forEach((pick, at) => {
      if (!pick.auto || !this.companionReadyAt(at)) return;
      // A clock that would give nothing back holds her cast until the shield has lost something
      // her turn can still reach: the wait is not spent, and the hold below begins with the hit.
      if (!companionWorth(this, pick.id, this.momentumT > 0 ? MOMENTUM_BONUS : 0)) return;
      // A wall is worth raising only while shots are on their way down: held for a window as the
      // strikers are, it would stand after the blow it was raised for. It goes at once — and so
      // does a domain, which is fed by the same sky.
      const atOnce = this.companionSkillAt(at)?.kind;
      if (
        atOnce === 'ward' ||
        atOnce === 'aegis' ||
        atOnce === 'hack' ||
        this.momentumT > 0 ||
        (this.autoHold[at] ?? 0) >= AUTO_HOLD
      ) {
        this.castCompanion(at);
      } else this.autoHold[at] = (this.autoHold[at] ?? 0) + dt;
    });
  }

  // ───────────────────────────── player-owned systems ─────────────────────────────

  private updateTimeStop(dt: number): void {
    const s = this.live;
    // The time-stop capsule holds the world still for exactly as long as the buff runs, on a clock
    // of its own. The upgrade's cycle — countdown or cooldown — resumes once the buff is gone.
    if (this.hasBuff('timestop')) {
      if (this.timeStop <= 0) this.events.emit('timeStop', 'start');
      this.timeStop = Math.max(this.timeStop, 0.06);
      return;
    }
    if (this.timeStop > 0) {
      this.timeStop -= dt;
      if (this.timeStop <= 0) {
        this.timeStop = 0;
        this.timeStopCd = s.timeStopInterval;
        this.events.emit('timeStop', 'end');
        this.tricks?.release();
      }
    } else if (s.timeStopInterval > 0 && this.state === 'playing') {
      this.timeStopCd -= dt;
      if (this.timeStopCd <= 0) {
        this.timeStop = s.timeStopDuration;
        this.events.emit('timeStop', 'start');
      }
    }
  }

  private updateAbilities(dt: number): void {
    const s = this.live;
    const charge = dt * s.autoRate;
    if (s.laserLevel > 0) {
      this.laserCd -= charge;
      if (this.laserCd <= 0) {
        this.laserCd = LASER_INTERVAL / (this.odActive ? 2 : 1);
        fireLasers(this);
      }
    }
    if (s.orbitalCount > 0) {
      this.orbitalCd -= charge;
      if (this.orbitalCd <= 0) {
        this.orbitalCd = ORBITAL_INTERVAL;
        fireOrbital(this);
      }
    }
    if (s.thunder > 0) {
      this.thunderCd -= charge;
      if (this.thunderCd <= 0) {
        this.thunderCd = THUNDER_INTERVAL;
        this.callThunder(s.thunder);
      }
    }
  }

  /**
   * Thunderhead: lightning finds what stands closest to the danger line — brick or disc of hers —
   * so it always earns its keep, and when her discs are all that is left of the field it is her it
   * strikes.
   */
  private callThunder(ranks: number): void {
    let target: Brick | null = null;
    for (const brick of this.bricks) {
      if (!brick.dead && (!target || brick.y > target.y)) target = brick;
    }
    let discTarget: BossDisc | null = null;
    for (const disc of this.strikableDiscs()) {
      if (!discTarget || disc.y > discTarget.y) discTarget = disc;
    }
    if (!target && !discTarget) return;
    const power = basePower(this);
    // A disc lower than any brick takes the bolt; a bolt on her does not chain — a part of hers
    // holds no ailments to supercharge the discharge with.
    if (discTarget && (!target || discTarget.y > target.y)) {
      this.events.emit('strike', { x: discTarget.x, y: discTarget.y });
      this.strikeCharacterDisc(discTarget, power * THUNDER_DAMAGE * ranks, 0, 1, discTarget.x, discTarget.y);
      return;
    }
    this.events.emit('strike', { x: target!.x, y: target!.y });
    strikeLightning(this, target!, power * THUNDER_DAMAGE * ranks, power);
  }

  /** Damages every brick whose centre lies within `radius` of a point. */
  areaDamage(
    x: number,
    y: number,
    radius: number,
    amount: number,
    power: number,
    source: DamageSource = 'area',
  ): void {
    const r2 = radius * radius;
    for (const brick of this.bricks) {
      if (brick.dead) continue;
      const dx = brick.x - x;
      const dy = brick.y - y;
      if (dx * dx + dy * dy <= r2) {
        applyDamage(this, brick, amount, {
          x: brick.x,
          y: brick.y,
          power,
          source,
          ball: null,
          crit: false,
          explosion: false,
        });
      }
    }
    // Lingering ground — holes, fire pools, the singularity — takes her too, where she stands in it.
    for (const disc of this.strikableDiscs()) {
      const dx = disc.x - x;
      const dy = disc.y - y;
      if (dx * dx + dy * dy <= r2) this.strikeDiscByZone(disc, amount, -dx, -dy);
    }
  }

  /**
   * The zones tick far faster than her parts take blows — a hole chews every 0.12 seconds — so
   * their hurt on her shares one clock: standing in everything at once is worth a blow a second,
   * no more, to whichever disc the ground reaches first.
   */
  private auraBlowCd = 0;

  private strikeDiscByZone(disc: BossDisc, power: number, dx: number, dy: number): void {
    if (this.auraBlowCd > 0) return;
    this.auraBlowCd = AURA_BLOW_CD;
    const d = Math.hypot(dx, dy) || 1;
    this.strikeCharacterDisc(disc, power, -dx / d, -dy / d, disc.x, disc.y);
  }

  singularityPos(): { x: number; y: number } {
    const t = this.singularity?.t ?? 0;
    return { x: ARENA_W / 2 + Math.sin(t * 0.83) * 290, y: 430 + Math.sin(t * 1.31 + 1.3) * 270 };
  }

  private updateZones(dt: number): void {
    const s = this.live;
    if (this.auraBlowCd > 0) this.auraBlowCd -= dt;

    for (const hole of this.holes) {
      if (hole.dead) continue;
      hole.life -= dt;
      hole.tick += dt;
      if (hole.tick >= HOLE_TICK) {
        hole.tick -= HOLE_TICK;
        this.areaDamage(hole.x, hole.y, hole.r, hole.power * 1.1 * HOLE_TICK, hole.power);
      }
      if (hole.life <= 0) {
        hole.dead = true;
        this.events.emit('hole', { hole, phase: 'end' });
        this.tricks?.collapse(hole);
        explode(this, hole.x, hole.y, hole.r * 1.8, hole.power * 2.2 * s.holeDamageMult, 0xb06bff, 'hole');
        continue;
      }
      // Bend ball trajectories around the hole: pure attraction plus constant speed reads as an orbit.
      for (const ball of this.balls) {
        if (!ball.alive || ball.docked) continue;
        const dx = hole.x - ball.x;
        const dy = hole.y - ball.y;
        const d2 = dx * dx + dy * dy;
        const reach = hole.r * 3.4;
        if (d2 >= reach * reach || d2 < 1) continue;
        const pull = (2400 * dt) / Math.sqrt(d2);
        ball.vx += dx * pull;
        ball.vy += dy * pull;
        const len = Math.hypot(ball.vx, ball.vy) || 1;
        ball.vx *= ball.speed / len;
        ball.vy *= ball.speed / len;
      }
    }

    for (const pool of this.pools) {
      if (pool.dead) continue;
      pool.life -= dt;
      pool.tick += dt;
      if (pool.tick >= POOL_TICK) {
        pool.tick -= POOL_TICK;
        this.areaDamage(pool.x, pool.y, pool.r, pool.power * 0.7 * POOL_TICK, pool.power);
      }
      if (pool.life <= 0) pool.dead = true;
    }

    const singularity = this.singularity;
    if (singularity) {
      singularity.t += dt;
      singularity.tick += dt;
      if (singularity.tick >= 0.1) {
        singularity.tick -= 0.1;
        const power = basePower(this);
        const pos = this.singularityPos();
        this.areaDamage(pos.x, pos.y, 84, power * 1.2 * s.singularityDamageMult * 0.1, power);
      }
    }
  }

  // ───────────────────────────── balls ─────────────────────────────

  private liveBricks: Brick[] = [];
  private brickBounds: BrickBounds = {
    live: [],
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
  };

  private updateBalls(dt: number): void {
    const s = this.live;
    const baseSpeed = this.ballSpeed();
    const baseRadius = Math.min(MAX_BALL_RADIUS, BALL_RADIUS * s.ballRadius);
    const solar = s.solarDps > 0;
    const aims = this.guideAims();

    const live = this.liveBricks;
    live.length = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < this.bricks.length; i++) {
      const b = this.bricks[i]!;
      if (b.dead) continue;
      live.push(b);
      const hw = b.w * 0.5;
      const hh = b.h * 0.5;
      if (b.x - hw < minX) minX = b.x - hw;
      if (b.x + hw > maxX) maxX = b.x + hw;
      if (b.y - hh < minY) minY = b.y - hh;
      if (b.y + hh > maxY) maxY = b.y + hh;
    }
    const bounds = this.brickBounds;
    bounds.live = live;
    bounds.minX = minX;
    bounds.maxX = maxX;
    bounds.minY = minY;
    bounds.maxY = maxY;

    for (const ball of this.balls) {
      if (!ball.alive) {
        if (this.drive?.merge?.guests.includes(ball)) continue;
        if (!ball.child && !ball.voided) {
          ball.respawnT -= dt;
          if (ball.respawnT <= 0) this.respawn(ball);
        }
        continue;
      }
      if (ball.docked) continue;
      if (ball.tpT > 0) ball.tpT -= dt;
      if (ball.ttl !== Infinity) {
        ball.ttl -= dt;
        if (ball.ttl <= 0) {
          ball.alive = false;
          continue;
        }
      }
      if (ball.emp > 0) ball.emp -= dt;
      const speed = this.drive?.boosted(ball) ? baseSpeed * 1.34 : baseSpeed;
      const radius = this.drive?.radius(ball, baseRadius) ?? baseRadius;
      ball.speed = speed;
      // Size eases towards its target, so a capsule swelling the ball never teleports it out of a brick.
      ball.radius = Math.abs(ball.radius - radius) < 0.01 ? radius : damp(ball.radius, radius, 16, dt);
      // Speed is authoritative. Upgrades, overdrive and level modifiers all change it, so the
      // velocity vector is rescaled to match — a faster ball really is faster from that frame on.
      const len = Math.hypot(ball.vx, ball.vy);
      if (len > 1e-6 && Math.abs(len - speed) > 1e-4 * speed) {
        ball.vx *= speed / len;
        ball.vy *= speed / len;
      }
      ball.dryT += dt;
      this.tricks?.steer(ball, dt);

      // A ball an interference boss has marked counts down to its rewrite: the ball she makes of
      // it falls where it flew, and the paddle that blocks that shot takes the ball straight
      // back. Only while the fight runs — a level being cleared owes nobody a stolen shot.
      if (this.state === 'playing' && ball.mark > 0) {
        ball.mark -= dt;
        if (ball.mark <= 0) {
          ball.mark = 0;
          this.convertBall(ball);
          continue;
        }
      }

      // Inside a standing interference field a ball's heading is rewritten as it flies: a slow
      // spin to the dome's own side, and a pull down towards the floor. The dome is drawn and it
      // is bounded — the route around it is the player's to find, or through it, at the price of
      // where the ball was going.
      for (const zone of this.jamList) {
        const dx = ball.x - zone.x;
        const dy = ball.y - zone.y;
        if (dx * dx + dy * dy >= zone.r * zone.r) continue;
        veerBall(ball, zone.spin * JAM_SPIN * dt);
        let off = Math.PI / 2 - Math.atan2(ball.vy, ball.vx);
        while (off > Math.PI) off -= Math.PI * 2;
        while (off < -Math.PI) off += Math.PI * 2;
        veerBall(ball, Math.max(-JAM_PULL * dt, Math.min(JAM_PULL * dt, off)));
      }

      // A wind she has raised bends every ball in the air towards its own course — a curve laid
      // into the flight, steadily and never a turn past the wind's own direction — for as long
      // as it blows. Nothing stands in its way and nothing blocks it: it is weather.
      const gale = this.galeZone;
      if (gale) {
        let off = (gale.dir > 0 ? 0 : Math.PI) - Math.atan2(ball.vy, ball.vx);
        while (off > Math.PI) off -= Math.PI * 2;
        while (off < -Math.PI) off += Math.PI * 2;
        veerBall(ball, Math.max(-GALE_TURN * dt, Math.min(GALE_TURN * dt, off)));
      }

      const px = ball.x;
      const py = ball.y;
      stepBall(this, ball, dt, aims, bounds);

      // Watchdog: a ball that cannot move is teleported back to the paddle rather than stalling the level.
      if (Math.abs(ball.x - px) + Math.abs(ball.y - py) < 1.5) {
        ball.stallT += dt;
        if (ball.stallT > 0.6) {
          if (ball.child) ball.alive = false;
          else this.loseBall(ball);
          continue;
        }
      } else {
        ball.stallT = 0;
      }

      // Balls shred bullets they fly through, so good coverage is also defence — but not the
      // shots a cry has named: Apollo and the great fireball fly through balls untouched, because
      // the paddle alone sets them off.
      for (const bullet of this.bullets) {
        if (bullet.dead || paddleAlone(bullet)) continue;
        const dx = bullet.x - ball.x;
        const dy = bullet.y - ball.y;
        const rr = bullet.r + ball.radius;
        if (dx * dx + dy * dy < rr * rr) {
          bullet.dead = true;
          this.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
        }
      }

      if (solar) {
        ball.solarT -= dt;
        if (ball.solarT <= 0) {
          ball.solarT = SOLAR_PERIOD;
          const power = ballPower(this, ball);
          this.areaDamage(ball.x, ball.y, s.solarRadius, power * s.solarDps * SOLAR_PERIOD, power);
        }
      }
    }
  }

  paddleBounce(ball: Ball): void {
    const paddle = this.paddle;
    const s = this.live;
    // The offset decides the return angle: edge hits fly wide, centre hits go straight up.
    const landed = clamp((ball.x - paddle.x) / paddle.halfW, -1, 1);
    let off = landed;
    // Anti-stall: a ball that has been flying dry goes back with a visible angle, towards the nearest brick.
    if (ball.dryT > BALL_DRY_NUDGE) off = Math.max(Math.abs(off), 0.24) * this.sideWithBricks(ball.x);
    const angle = -Math.PI / 2 + off * PADDLE_BOUNCE_SPREAD;
    ball.vx = Math.cos(angle) * ball.speed + paddle.vx * 0.15;
    ball.vy = Math.sin(angle) * ball.speed;
    const len = Math.hypot(ball.vx, ball.vy) || 1;
    ball.vx *= ball.speed / len;
    ball.vy *= ball.speed / len;
    ball.y = paddle.y - PADDLE_H / 2 - ball.radius - 0.5;
    ball.momentum = 0;
    ball.squash = 1;
    // A fresh trip up: banked damage, floor bounces, dry time, guidance and portal rides all start over.
    ball.floor = 0;
    ball.dryT = 0;
    ball.guided = s.guidedCharges;
    ball.lock = 0;
    ball.tpT = 0;
    ball.tpCount = 0;
    if (s.empowerBonus > 0) ball.emp = s.empowerDuration;

    paddle.flash = 1;
    paddle.squash = 1;
    // Judged on where the ball landed, before the anti-stall nudge bent its return angle.
    const perfect = Math.abs(landed) < PERFECT_WINDOW + s.perfectWindow;
    this.gainEnergy(perfect ? PERFECT_ENERGY * (1 + s.perfectEnergy) : CATCH_ENERGY);
    if (perfect) {
      this.perfects++;
      // A perfect catch opens the momentum window a companion's cast lands harder inside.
      this.momentumT = MOMENTUM_WINDOW;
    }
    this.events.emit('paddle', { x: ball.x, off, perfect });
    this.drive?.catch(ball, perfect);
    this.tricks?.catch(ball, landed, perfect);
  }

  /** +1 / −1: which horizontal side of `x` the nearest alive brick lies on. Falls back to a coin flip. */
  private sideWithBricks(x: number): number {
    let best = Infinity;
    let side = 0;
    for (const brick of this.bricks) {
      if (brick.dead) continue;
      const dx = brick.x - x;
      if (Math.abs(dx) < best) {
        best = Math.abs(dx);
        side = Math.sign(dx);
      }
    }
    return side || this.rng.sign();
  }

  loseBall(ball: Ball): void {
    ball.alive = false;
    ball.docked = false;
    if (ball.child) {
      this.events.emit('miss', { x: ball.x, child: true });
      return;
    }
    ball.respawnT = this.rng.range(0.7, 1.1);
    ball.ignore.clear();
    // A miss costs tempo and meter, never progress: nothing in this game punishes the player for going fast.
    this.comboTimer = Math.min(this.comboTimer, 0.9);
    this.gainEnergy(-3);
    this.events.emit('miss', { x: ball.x, child: false });
  }

  /** How many real balls the player has on the field (children and mirror ghosts don't count). */
  freeBallCount(): number {
    return this.balls.filter((ball) => ball.alive && !ball.child && !ball.ghost).length;
  }

  /** Eaten by an eraser brick or a difficulty purge: gone for the rest of this level, no respawn. */
  voidBall(ball: Ball): void {
    if (!ball.alive || ball.voided || ball.child || ball.ghost) return;
    ball.voided = true;
    ball.alive = false;
    ball.docked = false;
    ball.ignore.clear();
    this.events.emit('ballVoided', { x: ball.x, y: ball.y });
  }

  /**
   * An interference boss rewrites a marked ball into one of her own shots: the ball falls from
   * where it flew, straight down, wearing her look — and blocking that shot takes the ball back,
   * so what she steals she dangles within reach. The ball itself is only lost the way any lost
   * ball is: it comes back from the paddle on its own if nobody catches her shot of it.
   */
  private convertBall(ball: Ball): void {
    ball.alive = false;
    ball.docked = false;
    ball.ignore.clear();
    ball.respawnT = 1.0;
    const color = this.character?.def.color ?? this.boss?.def.color ?? 0x7ec8ff;
    this.bullets.push({
      id: allocId(),
      x: ball.x,
      y: ball.y,
      vx: 0,
      vy: Math.min(320, 230 + this.shotDepth() * 2),
      r: 7,
      dead: false,
      visual: 'bit',
      tint: color,
      stolen: true,
      // Hers, and the log says so: a shot made of a stolen ball reads "theft", not "danmaku".
      origin: { boss: this.character?.def.id ?? this.boss?.def.id ?? 'turret', move: 'steal' },
    });
    this.events.emit('steal', { x: ball.x, y: ball.y });
  }

  /** A stolen shot the paddle blocked: the ball it was made from is re-launched at once. */
  private reclaimStolen(bullet: Bullet): void {
    const lost = this.balls.find(
      (ball) =>
        !ball.alive &&
        !ball.voided &&
        !ball.child &&
        ball.respawnT > 0 &&
        !this.drive?.merge?.guests.includes(ball),
    );
    if (lost) lost.respawnT = 0;
    this.events.emit('reclaim', { x: bullet.x, y: bullet.y });
  }

  /** The abyss tier's slow drain on multiball stacks: one surplus ball per period. */
  private tickPurge(dt: number): void {
    if (this.diff.purgePeriod <= 0 || this.state !== 'playing') return;
    this.purgeT -= dt;
    if (this.purgeT > 0) return;
    this.purgeT = this.diff.purgePeriod;
    const flying = this.balls.filter((ball) => ball.alive && !ball.docked && !ball.child && !ball.ghost);
    if (flying.length <= MIN_FREE_BALLS) return;
    this.voidBall(this.rng.pick(flying));
  }

  // ───────────────────────────── 弹反协议 & 弱点标线 ─────────────────────────────

  /** The Weak Line's damage multiplier on bricks of the marked row. */
  get markMult(): number {
    return 1 + MARK_BONUS * this.stats.weakLine;
  }

  /** 「精准标记」's column takes half the row's share: the pin follows the wall's freshest wound, so a full share would mark half the wall. */
  get pinMult(): number {
    return 1 + MARK_BONUS * this.stats.weakLine * 0.5;
  }

  /** A charge refills only off a spent one: the whole clock runs between parries, never less. */
  private tickParry(dt: number): void {
    const cap = this.stats.riposte;
    if (cap <= 0 || this.parryCharges >= cap || this.state !== 'playing') return;
    this.parryCd -= dt;
    if (this.parryCd <= 0) {
      this.parryCharges++;
      this.parryCd = PARRY_REFILL;
    }
  }

  /** 「弹反协议」: spend a charge on a blocked shot and bat it back as a seeking ball. */
  private parry(bullet: Pick<Bullet, 'x' | 'y'>, free = false, angle?: number): void {
    const s = this.stats;
    if (this.balls.length >= MAX_BALLS) return;
    if (!free) {
      this.parryCharges--;
      this.parryCd = PARRY_REFILL;
    }
    const ball = makeBall({
      x: bullet.x,
      y: Math.min(bullet.y, this.paddle.y - PADDLE_H / 2 - 12),
      angle: -Math.PI / 2 + (angle ?? this.rng.range(-0.4, 0.4)),
      speed: this.ballSpeed(),
      radius: BALL_RADIUS,
      mult: free ? Math.max(1, s.riposteDamage) : s.riposteDamage,
      child: true,
      parry: true,
      ttl: PARRY_TTL,
    });
    // One steered strike on its own turn rate (`physics.ts`); afterwards it bounces out its ttl.
    ball.guided = 1;
    this.balls.push(ball);
    if (s.riposteEnergy > 0) this.gainEnergy(100 * s.riposteEnergy);
    this.momentumT = MOMENTUM_WINDOW;
    this.parries++;
    this.events.emit('parry', { x: bullet.x, y: bullet.y });
  }

  private tickMark(dt: number): void {
    if (this.stats.weakLine <= 0 || this.state !== 'playing') return;
    if (this.markT > 0) {
      this.markT -= dt;
      if (this.markT <= 0) {
        this.markT = 0;
        this.markedRow = -1;
        this.markedCol = -1;
        this.markedPart = null;
      } else if (
        this.markedRow >= 0 &&
        !this.bricks.some((brick) => !brick.dead && !brick.boss && brick.row === this.markedRow)
      ) {
        // The marked row is gone: the line moves at once instead of burning out over empty space.
        this.markT = 0;
        this.markedRow = -1;
        this.markedCol = -1;
        this.markedPart = null;
        this.markCd = 0;
      }
    }
    this.markCd -= dt;
    if (this.markCd > 0) return;
    this.markCd = MARK_INTERVAL;
    this.refreshMark();
  }

  /** Marks the densest row of ordinary bricks — boss parts are hers, not the wall's, and stay out. */
  private refreshMark(): void {
    const counts = new Map<number, number>();
    for (const brick of this.bricks) {
      if (brick.dead || brick.boss) continue;
      counts.set(brick.row, (counts.get(brick.row) ?? 0) + 1);
    }
    let best = -1;
    let bestCount = 0;
    for (const [row, count] of counts) {
      if (count > bestCount || (count === bestCount && best >= 0 && row < best)) {
        best = row;
        bestCount = count;
      }
    }
    this.markedRow = best;
    this.markedCol = this.stats.pinpoint && best >= 0 ? this.lastBreakCol : -1;
    // Where no row of the wall stands to be read — her own level — the line reads her instead:
    // her lowest standing part, the same "closest to the danger line" rule the thunderhead uses.
    this.markedPart = null;
    if (best < 0 && this.character && !this.character.state.defeated) {
      let lowest: BossDisc | null = null;
      for (const disc of this.strikableDiscs()) {
        if (!this.characterPartTargetable(this.character, disc.id)) continue;
        if (!lowest || disc.y > lowest.y) lowest = disc;
      }
      this.markedPart = lowest?.id ?? null;
    }
    this.markT = best >= 0 || this.markedPart ? MARK_DURATION : 0;
  }

  /** Whether a part of hers may take a blow right now: standing, and her core only unshielded. */
  private characterPartTargetable(boss: CharacterBoss, id: BossPartId): boolean {
    const look = boss.state.look[id];
    if (!look || look.state === 'destroyed') return false;
    return !(id === boss.def.core && boss.state.shielded);
  }

  private respawn(ball: Ball): void {
    ball.alive = true;
    this.tricks?.clear(ball);
    ball.docked = false;
    ball.x = this.paddle.x;
    ball.y = this.paddle.y - PADDLE_H / 2 - ball.radius;
    ball.momentum = 0;
    ball.emp = 0;
    ball.stallT = 0;
    ball.floor = 0;
    // A relaunch leaves the way a new ball does (`launchAll`), so the anti-stall clock starts over:
    // a ball that was already dry when it fell must not set off drifting towards a brick.
    ball.dryT = 0;
    ball.guided = this.live.guidedCharges;
    ball.lock = 0;
    ball.mark = 0;
    ball.ignore.clear();
    const angle = -Math.PI / 2 + (isGuided(ball, this.live.homing) ? this.rng.range(-0.6, 0.6) : 0);
    ball.speed = this.ballSpeed();
    ball.vx = Math.cos(angle) * ball.speed;
    ball.vy = Math.sin(angle) * ball.speed;
  }

  private updateShards(dt: number): void {
    const discs = this.strikableDiscs();
    for (const shard of this.shards) {
      if (shard.dead) continue;
      shard.life -= dt;
      if (shard.life <= 0) {
        shard.dead = true;
        continue;
      }
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      if (shard.x < WALL || shard.x > ARENA_W - WALL) {
        shard.vx = -shard.vx;
        shard.x = clamp(shard.x, WALL, ARENA_W - WALL);
      }
      for (const brick of this.bricks) {
        if (brick.dead) continue;
        if (
          Math.abs(shard.x - brick.x) <= brick.w / 2 + 3 &&
          Math.abs(shard.y - brick.y) <= brick.h / 2 + 3
        ) {
          shard.dead = true;
          hitShard(this, brick, shard.x, shard.y, shard.power);
          break;
        }
      }
      // A shard that flies on past the field meets her, where a disc of hers stands in its way.
      // A splinter is 30% of a hit's points on a brick, so it wears 30% of a blow on her.
      if (shard.dead) continue;
      for (const disc of discs) {
        const dx = shard.x - disc.x;
        const dy = shard.y - disc.y;
        if (dx * dx + dy * dy <= (disc.radius + 3) ** 2) {
          shard.dead = true;
          const d = Math.hypot(dx, dy) || 1;
          this.strikeCharacterDisc(disc, shard.power, -dx / d, -dy / d, shard.x, shard.y, false, false, 0.3);
          break;
        }
      }
    }
  }

  // ───────────────────────────── loot ─────────────────────────────

  dropLoot(brick: Brick): void {
    const s = this.live;
    const mult = s.crystalMult * (this.level.modifier?.id === 'gold' ? 2 : 1);
    // 「碎晶雨」: every brick pays, including the kinds that normally drop nothing.
    const rain = s.crystalChance >= 1;
    const spawn = (kind: PickupKind, value: number): void => {
      if (this.pickups.length >= 240) return;
      this.pickups.push({
        id: allocId(),
        kind,
        value,
        buff: null,
        x: brick.x,
        y: brick.y,
        vx: this.rng.range(-160, 160),
        vy: this.rng.range(-420, -180),
        spd: 200,
        t: 0,
        dead: false,
      });
    };
    const crystal = (lo: number, hi: number): void =>
      spawn('crystal', Math.max(1, Math.round(this.rng.range(lo, hi) * mult)));
    const heart = (): void => {
      if (this.hp < this.maxHp) spawn('heart', 1);
    };

    if (brick.boss) {
      if (rain || this.rng.chance(0.7)) crystal(2, 4);
      if (brick.bossRole === 'core') heart();
    } else {
      switch (brick.type) {
        case 'gold':
          crystal(3, 5);
          break;
        case 'elite':
          crystal(8, 12);
          if (this.rng.chance(0.35)) heart();
          break;
        case 'explosive':
          if (rain) crystal(1, 2);
          break;
        default:
          if (rain || this.rng.chance(Math.min(0.5, s.crystalChance + 0.08 * s.luck))) crystal(1, 2);
      }
    }
    this.dropCapsule(brick);
  }

  /**
   * Capsules run on a clock rather than a per-brick roll, so they arrive at a steady pace
   * whatever the build does to the kill rate: when one is due, the next brick to shatter carries it.
   */
  private dropCapsule(brick: Brick): void {
    if (this.state !== 'playing' || this.time < this.buffAt) return;
    const def = this.rollBuff();
    // Nothing worth giving, or nowhere to put it: the next brick tries again.
    if (!def || this.pickups.length >= 240) return;
    this.lastBuff = def.id;
    this.pickups.push({
      id: allocId(),
      kind: 'buff',
      value: 0,
      buff: def.id,
      x: brick.x,
      y: brick.y,
      vx: this.buffRng.range(-40, 40),
      vy: this.buffRng.range(-460, -260),
      spd: 170,
      t: 0,
      dead: false,
    });
    this.events.emit('capsule', { x: brick.x, y: brick.y, id: def.id });
    this.buffAt =
      this.time + this.buffRng.range(BUFF_INTERVAL_MIN, BUFF_INTERVAL_MAX) / (1 + this.stats.buffRate);
  }

  private updatePickups(dt: number): void {
    const paddle = this.paddle;
    for (const pickup of this.pickups) {
      if (pickup.dead) continue;
      pickup.t += dt;
      if (pickup.t < 0.55) {
        // A short ballistic pop, so the drop reads as a physical object…
        pickup.vy += 1500 * dt;
        pickup.x += pickup.vx * dt;
        pickup.y += pickup.vy * dt;
      } else if (pickup.kind === 'buff') {
        // …but a capsule is a catch, not a gift: it falls straight down from where it dropped,
        // and only a magnetic field pulls it aside. One that reaches the floor is gone.
        const magnet = this.live.magnetRadius;
        const inField =
          magnet > 0 &&
          pickup.y < paddle.y &&
          paddle.y - pickup.y < magnet + 180 &&
          Math.abs(paddle.x - pickup.x) < magnet * 1.6;
        if (inField) {
          const dx = paddle.x - pickup.x;
          const dy = paddle.y - 10 - pickup.y;
          const dist = Math.hypot(dx, dy) || 1;
          pickup.spd = Math.min(1700, pickup.spd + 3800 * dt);
          pickup.x += (dx / dist) * pickup.spd * dt;
          pickup.y += (dy / dist) * pickup.spd * dt;
        } else {
          pickup.vy = Math.min(pickup.vy + 1500 * dt, CAPSULE_FALL_SPEED);
          pickup.x += pickup.vx * dt;
          pickup.y += pickup.vy * dt;
          const left = WALL + 8;
          const right = ARENA_W - WALL - 8;
          if (pickup.x <= left || pickup.x >= right) {
            pickup.x = clamp(pickup.x, left, right);
            pickup.vx = -pickup.vx * 0.5;
          }
          if (pickup.y > ARENA_H + 16) {
            pickup.dead = true;
            this.events.emit('capsuleLost', { x: pickup.x });
            continue;
          }
        }
      } else {
        // …then crystals and hearts home in on the paddle. Currency is never lost.
        const dx = paddle.x - pickup.x;
        const dy = paddle.y - 10 - pickup.y;
        const dist = Math.hypot(dx, dy) || 1;
        pickup.spd = Math.min(1700, pickup.spd + 3800 * dt);
        pickup.x += (dx / dist) * pickup.spd * dt;
        pickup.y += (dy / dist) * pickup.spd * dt;
      }
      if (Math.abs(pickup.x - paddle.x) < paddle.halfW + 14 && Math.abs(pickup.y - paddle.y) < 26) {
        pickup.dead = true;
        if (pickup.kind === 'crystal') {
          this.run.crystals += pickup.value;
        } else if (pickup.kind === 'buff') {
          this.capsules++;
          if (pickup.buff) this.activateBuff(pickup.buff);
        } else if (this.hp < this.maxHp) {
          this.hp++;
        }
        this.events.emit('pickup', { x: pickup.x, y: pickup.y, kind: pickup.kind, value: pickup.value });
      }
    }
  }

  // ───────────────────────────── temporary buffs ─────────────────────────────

  hasBuff(id: BuffId): boolean {
    return this.buffs.some((buff) => buff.id === id);
  }

  /**
   * Ends every temporary buff on the spot — silently, without the take-back cues, because the run
   * itself is what is ending. A finished run holds no buffs, so no later screen (the results, the
   * HUD frozen behind them, the next run) can still quote the ones it died holding.
   */
  clearBuffs(): void {
    if (this.buffs.length === 0) return;
    // Split twins go when their buff does; give them the same half second to fade as expiry would.
    if (this.buffs.some((buff) => buff.id === 'split'))
      for (const ball of this.balls) if (ball.clone) ball.ttl = Math.min(ball.ttl, 0.5);
    this.buffs = [];
    this.refreshLive();
  }

  /**
   * Grants a buff now. `scale` shortens it — Twin Resonance echoes run at half length.
   * Returns false when there is nothing to grant: an unknown id, or a level that is already over.
   */
  activateBuff(id: BuffId, scale = 1): boolean {
    const def = BUFF_MAP[id];
    if (!def || this.state !== 'playing') return false;
    const s = this.stats;
    let duration = 0;
    if (def.duration > 0) {
      duration = def.duration * s.buffDurationMult * scale;
      const running = this.buffs.find((buff) => buff.id === id);
      if (running) {
        // A second capsule tops the clock up; it never shortens the time already bought.
        running.t = Math.max(running.t, duration);
        running.max = Math.max(running.max, running.t);
      } else {
        this.buffs.push({ id, t: duration, max: duration, held: 0 });
      }
      if (id === 'split') this.pendingSplit = true;
      this.refreshLive();
    } else if (id === 'overcharge') {
      this.gainEnergy(100);
    } else if (id === 'repair' && this.hp < this.maxHp) {
      this.hp++;
    }
    this.events.emit('buff', { id, x: this.paddle.x, y: this.paddle.y, duration, twin: scale < 1 });
    // Twin Resonance: every full-length buff comes back, a beat later, as a different shorter one.
    if (s.buffTwin && scale === 1) {
      const echo = this.rollBuff(id);
      if (echo) this.after(0.18, () => this.activateBuff(echo.id, 0.5));
    }
    return true;
  }

  /** Which buff the next capsule carries: weighted by what the field needs, and never one that would be wasted right here. */
  private rollBuff(exclude?: BuffId): BuffDef | null {
    const pressure = this.pressure();
    const weightOf = (def: BuffDef): number => (def.id === exclude ? 0 : this.buffWeight(def, pressure));
    // Never the same capsule twice running — as long as anything else would do.
    let others = 0;
    for (const def of BUFFS) if (def.id !== this.lastBuff) others += weightOf(def);
    return this.buffRng.weighted(BUFFS, (def) =>
      others > 0 && def.id === this.lastBuff ? 0 : weightOf(def),
    );
  }

  /** 0..1: how far the wall has sunk into the band above the danger line. An enraged boss counts as fully pressed. */
  private pressure(): number {
    if (this.boss) return this.boss.enraged ? 1 : 0.2;
    let lowest = -Infinity;
    for (const brick of this.bricks) {
      if (!brick.dead && brick.y + brick.h / 2 > lowest) lowest = brick.y + brick.h / 2;
    }
    return clamp(1 - (DANGER_Y - lowest) / DANGER_BAND, 0, 1);
  }

  private buffWeight(def: BuffDef, pressure: number): number {
    let weight = def.weight;
    // A buff already running is mostly a top-up.
    if (this.hasBuff(def.id)) weight *= 0.25;
    switch (def.id) {
      case 'overcharge':
        if (this.odActive || this.energy >= 100) weight = 0;
        break;
      case 'repair':
        if (this.hp >= this.maxHp) weight = 0;
        break;
      case 'timestop':
        if (this.timeStop > 0) weight = 0;
        break;
      case 'aegis':
        if (!this.hasGunners) weight = 0;
        break;
      case 'split': {
        // Twins need somewhere to go: fade out as the ball list fills.
        const room = Math.max(0, Math.min(MAX_CLONES, MAX_BALLS - this.balls.length));
        weight *= room / MAX_CLONES;
        break;
      }
      default:
    }
    // The field has its say. A wall closing on the line is offered the means to tear it down — and
    // time itself — rather than a wider paddle; a low shield sees repair come round sooner.
    if (OFFENCE.has(def.id)) weight *= 1 + PRESSURE_OFFENCE * pressure;
    else if (def.id === 'timestop') weight *= 1 + PRESSURE_TIMESTOP * pressure;
    else if (COVER.has(def.id)) weight *= 1 - PRESSURE_COVER * pressure;
    else if (def.id === 'repair') weight *= 1 + (HURT_REPAIR * (this.maxHp - this.hp)) / this.maxHp;
    return weight;
  }

  /**
   * Counts every buff down. Under Perpetuum, Overdrive holds the clocks still — but only until a
   * buff has been held for its own rolled length (`held` reaches `max`). Past that the countdown
   * resumes even in Overdrive, so no buff, time-stop above all, can be kept alive forever.
   */
  private tickBuffs(dt: number): void {
    if (this.buffs.length === 0) return;
    const hold = this.stats.buffPerpetuum && this.odActive;
    let expired = false;
    for (const buff of this.buffs) {
      if (hold && buff.held < buff.max) {
        buff.held = Math.min(buff.max, buff.held + dt);
        continue;
      }
      buff.t -= dt;
      if (buff.t > 0) continue;
      expired = true;
      // Split twins do not pop out of existence: they get half a second to fade.
      if (buff.id === 'split')
        for (const ball of this.balls) if (ball.clone) ball.ttl = Math.min(ball.ttl, 0.5);
      this.events.emit('buffEnd', { id: buff.id });
    }
    if (!expired) return;
    this.buffs = this.buffs.filter((buff) => buff.t > 0);
    this.refreshLive();
  }

  /** Re-derives `live` after the set of running buffs changed. */
  private refreshLive(): void {
    this.liveStats = this.buffs.length > 0 ? withBuffs(this.stats, this.buffs) : this.stats;
  }

  /**
   * 「球体分裂」: every real ball in flight forks into two twins. A capsule collected while every
   * ball is waiting to relaunch stays pending until the first one launches.
   */
  private splitBalls(): void {
    const buff = this.buffs.find((entry) => entry.id === 'split');
    if (!buff) {
      this.pendingSplit = false;
      return;
    }
    const parents = this.balls.filter((ball) => ball.alive && !ball.docked && !ball.child && !ball.ghost);
    if (parents.length === 0) return;
    this.pendingSplit = false;

    // Twins from an earlier capsule ride along: they now leave with this one.
    let twins = 0;
    for (const ball of this.balls) {
      if (!ball.clone) continue;
      ball.ttl = buff.t;
      twins++;
    }
    for (const parent of parents) {
      for (const side of [-1, 1]) {
        if (this.balls.length >= MAX_BALLS || twins >= MAX_CLONES) return;
        const angle = Math.atan2(parent.vy, parent.vx) + side * SPLIT_ANGLE;
        const twin = makeBall({
          x: parent.x,
          y: parent.y,
          angle,
          speed: parent.speed,
          radius: parent.radius * SPLIT_CLONE_RADIUS,
          mult: SPLIT_CLONE_MULT,
          child: true,
          clone: true,
          ttl: buff.t,
        });
        twin.guided = this.live.guidedCharges;
        this.balls.push(twin);
        twins++;
        this.events.emit('split', { x: parent.x, y: parent.y });
      }
    }
  }

  // ───────────────────────────── damage plumbing ─────────────────────────────

  discoverReaction(id: ReactionId): boolean {
    if (this.run.reactions.includes(id)) return false;
    this.run.reactions.push(id);
    return true;
  }

  /** Run `fn` after `delay` seconds of level time. Used for echoes and cascading effects. */
  after(delay: number, fn: () => void): void {
    this.scheduler.push({ t: this.time + delay, fn });
  }

  /**
   * Marks a brick dead and runs its death procs. Deaths are processed through a queue, so a chain
   * of explosions that each kill more bricks is a loop rather than a recursive stack overflow.
   */
  killBrick(brick: Brick, ctx: DamageCtx): void {
    if (brick.dead) return;
    brick.dead = true;
    // 「精准标记」keeps the pin over the wall's freshest wound.
    this.lastBreakCol = brick.col;
    this.deathQueue.push({ brick, ctx });
    if (!this.flushing) this.flushDeaths();
  }

  private flushDeaths(): void {
    this.flushing = true;
    let budget = MAX_DEATHS_PER_FLUSH;
    while (this.deathQueue.length > 0 && budget-- > 0) {
      const item = this.deathQueue.shift();
      if (!item) break;
      processDeath(this, item.brick, item.ctx);
    }
    this.deathQueue.length = 0;
    this.flushing = false;
  }

  private runScheduler(): void {
    const list = this.scheduler;
    const count = list.length;
    if (count === 0) return;
    let write = 0;
    for (let i = 0; i < count; i++) {
      const item = list[i];
      if (!item) continue;
      if (item.t > this.time) {
        list[write++] = item;
      } else {
        item.fn();
      }
    }
    // Anything scheduled while the loop ran sits past the original length; keep it for a later frame.
    for (let i = count; i < list.length; i++) list[write++] = list[i] as (typeof list)[number];
    list.length = write;
  }

  private sweepDead(): void {
    // An expiring child can break a brick too. Resolve it before compacting either list.
    if (this.tricks?.active.has('fireworks')) {
      for (const ball of this.balls) if (!ball.alive && ball.child) this.tricks.expired(ball);
    }
    let write = 0;
    for (const brick of this.bricks) {
      if (!brick.dead) this.bricks[write++] = brick;
    }
    this.bricks.length = write;

    // Lost regular balls stay in the list while they wait to re-launch; only expired children are dropped.
    if (this.balls.some((ball) => !ball.alive && ball.child)) {
      this.balls = this.balls.filter((ball) => ball.alive || !ball.child);
    }
    compact(this.pickups);
    compact(this.bullets);
    compact(this.holes);
    compact(this.pools);
    compact(this.shards);
  }

  private checkClear(): void {
    if (this.boss && !this.boss.dead && !this.bricks.some((b) => b.boss)) this.bossDefeated();
    // A swarm never clears: the feed keeps pouring, and only a death ends the run. The session
    // reads the wave count and the damage clock off the world as it goes.
    if (this.stream) return;
    if (this.boss && !this.boss.dead) return;
    if (this.character && !this.character.state.defeated) return;
    if (this.brickCount() > 0) return;
    this.state = 'clearing';
    this.clearT = 1.25;
    if (this.odActive) this.endOverdrive();
    this.events.emit('clear', { time: this.time, killed: this.killed });
  }

  /** Bricks that still have to be dealt with before the level ends. */
  brickCount(): number {
    let alive = 0;
    for (const brick of this.bricks) if (!brick.dead) alive++;
    return alive;
  }
}

/**
 * The one pattern a turret of this depth has earned: what the bosses throw, rungs behind them —
 * the sprinkle from the twentieth, what closes past the campaign, and the curtain itself one lap
 * deeper. A turret is a small boss's gun, not a boss: it never gains what steers or what strikes,
 * only what lands where a paddle standing under the aim meets it. Two deliberate placements: the
 * sprinkle waits for the twentieth so the nightmare tier's tuning depth (the same number) is
 * untouched by the wall's new tricks, and everything past the sprinkle waits for the endless
 * mode, where the bosses' own ladder already carries the climb.
 */
const turretPatternAt = (level: number): string | null =>
  level >= 31 ? 'sweep' : level >= 26 ? 'fan' : level >= 20 ? 'rain' : null;

function compact<T extends { dead: boolean }>(items: T[]): void {
  let write = 0;
  for (const item of items) if (item && !item.dead) items[write++] = item;
  if (write !== items.length) items.length = write;
}

/**
 * 「机关砖」 wiring for a freshly landed set of bricks — the opening wall passes everything, a
 * poured wave passes just its own bricks. Generators shield their orthogonal neighbours among
 * every brick standing; portals pair with the nearest unlinked brother from their own batch, so
 * re-wiring a wave never disturbs the links older walls already hold.
 */
export function wireWaveBricks(bricks: Brick[], fresh: Brick[], level: number): void {
  for (const brick of fresh) {
    if (brick.type !== 'generator') continue;
    for (const other of bricks) {
      if (other === brick || other.boss || other.dead) continue;
      // Orthogonal neighbours only: a wide aura read as noise and cost the bot real pace.
      if (Math.abs(other.col - brick.col) + Math.abs(other.row - brick.row) <= 1) {
        other.shield = generatorShieldCharges(level);
      }
    }
  }
  let twin: Brick | null = null;
  for (const brick of fresh) {
    if (brick.type !== 'portal') continue;
    if (twin === null) {
      twin = brick;
      continue;
    }
    twin.link = brick.id;
    brick.link = twin.id;
    twin = null;
  }
}
