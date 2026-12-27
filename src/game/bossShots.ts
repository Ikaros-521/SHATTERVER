import type { RNG } from '../core/rng';
import { clamp } from '../core/math';
import { hasFlight, startFlight } from './bulletFlight';
import { RALLY_LEVELS, rallyBeats, type RallyBeat, type RallyKind } from './bossRally';
import { ARENA_W, PADDLE_W, PADDLE_Y, WALL } from './config';
import type { Bullet, FlightSpec } from './entities';
import type { BossDisc } from './character';
import type { BossPartId } from '../render/boss/types';

/**
 * A boss's attacks as data, and the patterns that throw them.
 *
 * An attack is a table entry: which of her parts it comes from, a *pattern* — how the shots leave
 * her, one key of the registry at the foot of this file — and a *shot*, what the projectile is (how
 * fast, how big, how it is drawn, how it flies). The three are independent, and that is the whole
 * design: a pattern says where and when, a shot says what, and any shot may fly with any pattern.
 *
 * What a shot does beyond flying straight is a *flight* (`entities.ts` names it,
 * `bulletFlight.ts` steps it): a curl, a seek, a change of pace, a weave. A pattern never has to
 * know — it copies the shot's flight onto the projectile and the world moves it.
 *
 * The patterns are built around one rule of this game, which is not the rule of a shooting game:
 * a bullet only hurts when it reaches the floor where the paddle is not, and the paddle is quick
 * enough to be anywhere in a tenth of a second. So a pattern is a *rhythm of landings* — shots
 * that arrive together within the paddle's reach, or one after another with time to get under
 * each — and never a maze to find a way through. A curtain dropped all at once across the field
 * would cost a shield whatever the player did; the same curtain dropped a column at a time is the
 * `sweep`, and a sharp paddle blocks every one of them.
 *
 * Nothing here knows who is throwing: the same registry serves every character and the lattice
 * bosses alike. The world only supplies the field to fire into, and steps what comes out.
 */

/** One projectile as an attack throws it. Every field left out falls back to the pattern's own. */
export interface ShotSpec extends FlightSpec {
  /** World units a second. Left out: the pattern's pace (which grows with the level). */
  speed?: number;
  /** Hit radius. Left out: the pattern's own. */
  radius?: number;
  /**
   * How it is drawn: a key of the renderer's shot painters (`render/scene.ts`). Left out: the
   * pattern's own. Non-circular shots are painters like any other — a shard, a star — not a
   * special case.
   */
  visual?: string;
  /**
   * Seconds before it bursts into `attack.scatter` scatter shots. Left out: the pattern's own
   * (and no burst where the attack names none).
   */
  fuse?: number;
  /** Shields lost when it reaches the floor. Left out: 1. */
  damage?: number;
  /** 0xRRGGBB. The colour it is drawn in, where its painter takes one — a boss throws in its own colour. */
  tint?: number;
  /**
   * World units the blast reaches when the paddle stops this shot (`arrow`). Left out: stopping
   * it is stopping it, and nothing more.
   */
  detonate?: number;
  /**
   * World units the burst reaches either side of where this shot comes down (`inferno`): a shot
   * that goes off on the paddle's line, held or not. Left out: it only hurts past the floor, as
   * any shot does, and only where the paddle is not.
   */
  burst?: number;
}

/**
 * Where a volley is headed, before its shots are fanned about it: at the paddle (left out, as
 * every shot always was), straight down, or an angle in radians — down is π/2.
 */
export type Aim = 'paddle' | 'down' | number;

/** One of her attacks: where from, how the shots leave her, and what they are. */
export interface CharacterAttack {
  /**
   * The phase this attack is held back for: before it, the clock winds but nothing is thrown. It
   * is the first thing she throws once that phase has come.
   */
  phase?: number;
  /**
   * The level this attack is kept for: before it, it passes her by just as one held back for a
   * phase — so a boss met again deeper in the endless mode has one more thing to throw.
   */
  level?: number;
  /**
   * Hers to throw once: after that it passes her by like one held back, the clock winding
   * just the same — for the one thing she keeps for the end.
   */
  once?: boolean;
  /**
   * Seconds until her next attack once this one is thrown, where it is longer than her phase's
   * own pace. Never shorter: an attack that is drawn out in waves is never overlapped by the one
   * after it, whether or not its entry says so.
   */
  cd?: number;
  /**
   * Where it comes from: a volley fires from every part named; the others from the first
   * standing. Left out — as a lattice boss leaves it — the parts she is handed are the ones
   * that fire. A list ending with `ANY_PART` falls back, once every part it names is torn off,
   * to whatever she has left.
   */
  from?: readonly BossPartId[];
  /** How the shots leave her: a key of the pattern registry (`PATTERNS`). */
  kind: string;
  /** Shots per named part (a volley), shots in a fan, columns in a sweep, arms in a spiral. Left out: the pattern's own, which grows with the level. */
  shots?: number;
  /** The projectile thrown. Left out: the pattern's own. */
  shot?: ShotSpec;
  /**
   * Into how many scatter shots a bursting shot breaks; wider from the third phase
   * (`scatterLate`). Zero — or left out with no `shot.fuse` — is no burst at all: the shot then
   * flies on until it is blocked, shredded or reaches the floor, and never vanishes mid-air.
   */
  scatter?: number;
  scatterLate?: number;
  /** Where the shots are headed before they are fanned. Left out: at the paddle. */
  aim?: Aim;
  /**
   * How wide they are fanned about it, in radians. A fan's default is a paddle's reach where it
   * lands; two whole turns or more lays them evenly all round — a ring.
   */
  spread?: number;
  /**
   * Waves the attack throws in a row, and seconds between them: a drawn-out attack, each wave
   * leaving from wherever her parts stand then. The first wave is always now.
   */
  waves?: number;
  every?: number;
  /** How far a fan's centre turns between waves, in radians: with waves it is a spiral. */
  rotate?: number;
  /**
   * Seconds the attack is telegraphed before its first shot leaves — a light gathering where it
   * will come from. Nothing is thrown any sooner for saying nothing.
   */
  windup?: number;
  /** Columns a sweep leaves out, spread evenly along it: beats of rest in the rhythm. */
  gaps?: number;
  /**
   * How wide a laser's lane is struck, in world units, where the pattern's own width is not the
   * one the entry wants: a sword's edge is a lane a whole paddle stands inside. A plunge reads
   * it the same way, for the patch its blade comes down on.
   */
  beamWidth?: number;
  /**
   * Seconds an interference field stands after it is cast (`jam`). Left out: the pattern's own.
   */
  dur?: number;
  /** How many balls an interference cast rewrites (`steal`). Left out: the pattern's own. */
  steals?: number;
  /**
   * A skill cry: the key of a line in her plate (`characterBoss.<id>.lines.<cry>`), said the
   * moment the attack is thrown — a cast is announced in her own voice. Left out: silent.
   */
  cry?: string;
}

/**
 * What a pattern needs of the world, and nothing more: where the paddle is, how deep a boss level
 * this is, how fast things may fly, room to fire into, and the field itself. It is the whole of the
 * world a pattern may touch, so a pattern can neither brick the field nor touch her states.
 */
export interface ShotContext {
  paddle: { x: number; y: number };
  /**
   * Where her mouth is this moment, in world units — the eye anchor plus her `mouthDrop` — for
   * the attacks that leave her by name (the song). Undefined for a lattice boss: nothing sung.
   */
  mouthY?: number;
  /**
   * The middle of her, this moment, in world units — the eye anchor's line, `heartDrop` under it
   * — riding her sway: where a shot made of her whole self gathers, as the mouth is where a song
   * leaves her. Undefined for a lattice boss, which has no middle of its own to gather at.
   */
  heart?: { x: number; y: number };
  /** The level's index, for the paces that grow with it. */
  level: number;
  /**
   * How many boss levels deep this is: 0 on the fifth level, 1 on the tenth, 2 on the fifteenth,
   * and one more every fifth level after. Patterns grow by it — a shot more, a tighter rhythm.
   */
  rank: number;
  /** 1 − the slow-field share: the paces that yield to a Slow Field build. */
  pace: number;
  rng: Pick<RNG, 'range'>;
  /** False when the field is full: the pattern stops early rather than overrunning it. */
  capacity(): boolean;
  /** Puts one projectile on the field. */
  spawn(bullet: Bullet): void;
  /** The standard aimed shot: paddle-aimed, standard jitter and pace. */
  shootStandard(x: number, y: number): void;
  /** Announces a shot: what the audio director and the effects hang their sounds on. */
  announce(x: number, y: number): void;
  /** A timed series of paddle blocks. No independent shots between its beats. */
  rally?(kind: RallyKind, from: { x: number; y: number }, beats: RallyBeat[]): void;
  /**
   * Throws something this many seconds from now, from wherever the parts stand *then* — the later
   * waves of a drawn-out attack. From a part that has since been torn off, it is not thrown at
   * all. With `windup` it is telegraphed first: a light gathering at that spot for exactly as
   * long, which the world is told of so that it can sound it.
   */
  later(
    seconds: number,
    fire: (ctx: ShotContext, parts: readonly BossDisc[]) => void,
    windup?: ChargeTell,
  ): void;
  /**
   * Tells of a beam of light down this column, to strike `seconds` from now: the world lights the
   * lane the whole while — the tell is the attack — and then strikes it, where the paddle holding
   * the lane blocks it and a strike landing where no paddle holds it costs `damage`. Nothing flies,
   * so it is the world's to judge, not a projectile to spawn. The same telling and the same
   * judging serve the wing thrust (`lance`), which names its form: only what is drawn coming down
   * differs.
   */
  beam(spec: BeamSpec): void;
  /**
   * Casts a field of interference over the open field, standing for `seconds`: while it stands,
   * every ball inside it has its heading rewritten — a slow spin to `spin`'s side, and a pull
   * down towards the floor. It is the one attack here that touches the player's own shots
   * instead of throwing against them, so it is the world's to step, the way a beam is the
   * world's to strike: nothing flies out of it.
   */
  field(spec: FieldSpec): void;
  /**
   * Raises a wind across the whole field, blowing for `seconds`: while it blows, every ball of
   * the player's in the air is turned steadily towards the wind's own course — a curve laid into
   * its flight, the way weather bends anything thrown through it, and never a turn past the
   * wind's own direction. It is the one thing here that is not an attack: nothing flies out of
   * it, nothing blocks it and nothing is lost to it, so it is the world's to step, the way a
   * field of interference is.
   */
  gale(spec: GaleSpec): void;
  /**
   * Marks the player's flying balls for her own: up to `count` of them, a beat apart, are
   * rewritten after `seconds` into shots of hers that fall where they flew. The world picks
   * which balls and keeps a core of them beyond her reach; the paddle that blocks what she made
   * of one takes the ball straight back — what she steals she dangles, and the theft is met by
   * catching, not by hiding.
   */
  steal(spec: StealSpec): void;
  /**
   * Sings a shockwave rolling down the field: a band of light as wide as a paddle stands in,
   * crest foremost, told of before it rolls — and while the paddle stands inside the band, the
   * wave beats, and each beat costs a shield. It is met by holding: the band is one paddle's
   * width plus a little room to step, and the beats come slow enough to count. The world rolls
   * it and strikes its beats, the way it stands a field of interference: nothing flies out
   * of it.
   */
  wave(spec: WaveSpec): void;
  /**
   * Calls down her great sword: the patch of the paddle's ground is lit at once and told of for
   * `tell` seconds — the whole of the warning — then a blade of light falls the lane and plants
   * itself in the patch, striking it on the beat and standing there until it is spent. Like the
   * song it is no shot — nothing flies to be blocked, batted back or shredded — and while it
   * stands every ball that crosses it is lost to it and comes back from the paddle. The world
   * falls it and strikes its beats, the way it pours a song.
   */
  plunge(spec: PlungeSpec): void;
}

/** A beam of light told of where it will fall: the column, its width, how long it hangs, and what standing clear of it costs. */
export interface BeamSpec {
  /** The column's centre, in world units across the field. */
  x: number;
  /** How wide the lane is, in world units. */
  width: number;
  /** Seconds the lane is lit before it strikes. */
  seconds: number;
  /** Shields lost by a strike that lands where no paddle holds the lane. */
  damage: number;
  /**
   * Left out, a beam: the column flashes its whole height as it strikes. A `lance` is the wing
   * thrust — told of and judged exactly as a beam is, but what comes down is an edge out of each
   * end of her wings, running in to the point the lane strikes. The feel and the scene read it
   * by this; the world judges both alike.
   */
  form?: 'lance' | 'bolt';
  /** 0xRRGGBB: the lane's own colour, where the entry names one (`shot.tint`); whoever lit it otherwise. */
  tint?: number;
}

/**
 * How a wind-up is told: where the light gathers, and — for the one shot whose wings fold in to
 * make it — that the light runs in from the ends of her wings to that place. The world only
 * carries it; the scene draws it.
 */
export interface ChargeTell {
  x: number;
  y: number;
  form?: 'converge' | 'gust';
  /** Which way the wind told of runs (`gust`): 1 left to right across the field, −1 right to left. */
  dir?: 1 | -1;
}

/** A field of interference told of where it will stand: the dome, how long it lasts, and which way it spins what flies through. */
export interface FieldSpec {
  /** The dome's centre, in world units. */
  x: number;
  y: number;
  /** How wide the dome is, in world units across. */
  r: number;
  /** Seconds the interference stands after it is cast. */
  seconds: number;
  /** −1 or 1: which way the zone spins what flies through it. */
  spin: number;
}

/** A wind told of, then blowing: which way it runs across the field, and for how long. */
export interface GaleSpec {
  /** 1: the wind runs left to right across the field; −1: right to left. */
  dir: 1 | -1;
  /** Seconds the wind keeps blowing once it has risen. */
  seconds: number;
}

/** A cast of interference against the player's own shots: how many balls, and how long each is told of before it is rewritten. */
export interface StealSpec {
  /** The most balls the cast may rewrite. The world keeps a core of them beyond her reach. */
  count: number;
  /** Seconds each marked ball flies glitching before she makes her shot of it. */
  seconds: number;
}

/**
 * The Paradise Song: green light poured from her mouth to a patch of ground, standing there and
 * striking it. Not a shot — nothing flies to be blocked or shredded; the ground is lit and the
 * paddle on it pays on the beat.
 */
export interface WaveSpec {
  /** The patch's centre column, in world units. */
  x: number;
  /** How wide the patch is across, in world units. */
  width: number;
  /** Where the song left her: the mouth's height, in world units. */
  fromY: number;
  /** The patch's top edge, in world units down the field. */
  y: number;
  /** How tall the patch is, in world units down the field. */
  depth: number;
  /** Seconds the song takes to reach the ground from her mouth. */
  travel: number;
  /** Seconds the patch strikes for once the song has landed. */
  span: number;
  /** Seconds between its beats. */
  every: number;
  /** Shields lost by the paddle standing on the patch when it strikes. */
  damage: number;
}

/**
 * The plunge: her great sword, told of and then fallen. Not a shot either — the ground is lit
 * first, for the whole of the warning, and then a blade of light falls the lane and stands in
 * the patch it struck.
 */
export interface PlungeSpec {
  /** The lane's centre column, in world units: the patch's middle, and the blade's. */
  x: number;
  /** How wide the patch is across, in world units. */
  width: number;
  /** The patch's top edge, in world units down the field. */
  y: number;
  /** How tall the patch is, in world units down the field. */
  depth: number;
  /** How wide the blade itself is: a sword's breadth, narrower than the patch it comes down on. */
  blade: number;
  /** Where the light gathers while the lane is told: her sword hand, in world units. */
  handX: number;
  handY: number;
  /** Seconds the lane is told of before anything moves. */
  tell: number;
  /** Seconds the blade takes to fall the length of the lane. */
  travel: number;
  /** Seconds the blade stands, striking, once it has landed. */
  span: number;
  /** Seconds between its beats. */
  every: number;
  /** Shields lost by the paddle standing on the patch when it strikes. */
  damage: number;
  /** 0xRRGGBB: the colour of the blade, where the entry names one (`shot.tint`); hers otherwise. */
  color?: number;
}

/** The standard pace of an aimed shot, as the lattice's turret shots fly. The field's own pace is applied where the shot is thrown. */
export const standardPace = (level: number): number => Math.min(430, 230 + level * 6);

/** Where a shot at `x, y` aims at the paddle, with the standard jitter either side of true. */
export function standardAngle(ctx: ShotContext, x: number, y: number, jitter = 0.22): number {
  return Math.atan2(ctx.paddle.y - y, ctx.paddle.x - x) + ctx.rng.range(-jitter, jitter);
}

/** The pace of a shot thrown on a course of its own: in no hurry — it is not chasing anybody — and a little quicker every boss level. The field's own pace is applied where the shot is thrown. */
const shotPace = (ctx: ShotContext): number => Math.min(300, 190 + ctx.rank * 14);

/** Seconds between two waves of an attack where its entry says nothing. Never closer than a paddle can keep up. */
const waveGap = (rank: number): number => Math.max(0.2, 0.37 - 0.03 * rank);

/** `shots` as the entry names it; left out, the pattern's own: `base`, one more every `step` boss levels, never more than `most`. */
const shotsOf = (attack: CharacterAttack, rank: number, base: number, most: number, step = 1): number =>
  attack.shots ?? Math.min(most, base + Math.floor(Math.max(0, rank - 1) / step));

/** Where a shot leaves a part: just under its middle. */
const lips = (part: BossDisc): { x: number; y: number } => ({ x: part.x, y: part.y + part.radius * 0.4 });

/** The course a volley is laid about, from the place its shots leave: at the paddle, straight down, or the angle the entry names. */
function heading(ctx: ShotContext, muzzle: { x: number; y: number }, attack: CharacterAttack): number {
  if (attack.aim === 'down') return Math.PI / 2;
  if (typeof attack.aim === 'number') return attack.aim;
  return Math.atan2(ctx.paddle.y - muzzle.y, ctx.paddle.x - muzzle.x);
}

/**
 * The projectile an attack throws: the spec's looks, its damage, and — where it names one — its
 * flight, started and slowed to the field's pace. The speed given is the shot's own, whatever the
 * entry named or the pattern reckoned; the field's pace (a Slow Field's share among it) is taken
 * here and only here, so a hard-named speed yields to the field like any other. No fuse: only the
 * orb bursts, and it sets its own.
 */
function projectile(
  x: number,
  y: number,
  angle: number,
  speed: number,
  spec: ShotSpec,
  pace: number,
): Bullet {
  const bullet: Bullet = {
    id: 0,
    x,
    y,
    vx: Math.cos(angle) * speed * pace,
    vy: Math.sin(angle) * speed * pace,
    r: spec.radius ?? 7,
    dead: false,
    visual: spec.visual,
    damage: spec.damage,
    tint: spec.tint,
    detonate: spec.detonate,
    burst: spec.burst,
  };
  if (hasFlight(spec)) startFlight(bullet, spec, pace);
  return bullet;
}

/** How a pattern throws: given the field, the parts it fires from and the table entry. Returns how long it runs — seconds until its last shot leaves. */
export type Pattern = (ctx: ShotContext, parts: readonly BossDisc[], attack: CharacterAttack) => number;

/** One wave of an attack: `at` counts the waves from nought. */
type Wave = (ctx: ShotContext, parts: readonly BossDisc[], attack: CharacterAttack, at: number) => void;

/**
 * Throws an attack in waves: the first now, the rest `every` seconds apart and each from wherever
 * the parts stand when it leaves; and where it is to be telegraphed, a light gathering at the
 * first part for `windup` seconds first. Says how long the attack runs, for the world to wait out.
 */
function inWaves(ctx: ShotContext, parts: readonly BossDisc[], attack: CharacterAttack, wave: Wave): number {
  const waves = Math.max(1, Math.floor(attack.waves ?? 1));
  const every = attack.every ?? waveGap(ctx.rank);
  const windup = attack.windup ?? 0;
  const tell = windup > 0 && parts[0] ? lips(parts[0]) : undefined;
  for (let at = 0; at < waves; at++) {
    const delay = windup + at * every;
    if (delay <= 0) wave(ctx, parts, attack, at);
    // Only the first wave is what the wind-up announces: the ones behind it follow it in — and
    // from the parts the entry names, as the first did, of those still standing then.
    else
      ctx.later(
        delay,
        (later, standing) => wave(later, named(attack, standing), attack, at),
        at === 0 ? tell : undefined,
      );
  }
  return windup + (waves - 1) * every;
}

/**
 * A volley: every part named fires `shots` standard aimed shots, or — where the entry names a
 * shot of its own — that projectile, aimed.
 */
const volleyWave: Wave = (ctx, parts, attack) => {
  const perPart = attack.shots ?? 1;
  for (const part of parts) {
    const x = part.x;
    const y = part.y + part.radius * 0.4;
    if (!attack.shot) {
      for (let i = 0; i < perPart && ctx.capacity(); i++) ctx.shootStandard(x, y);
      continue;
    }
    for (let i = 0; i < perPart && ctx.capacity(); i++) {
      const angle = standardAngle(ctx, x, y);
      const speed = attack.shot.speed ?? standardPace(ctx.level);
      ctx.spawn(projectile(x, y, angle, speed, attack.shot, ctx.pace));
    }
  }
};

/**
 * An orb: one heavy projectile from the first part standing, aimed at the paddle, slower than the
 * standard pace and growing with the level. Where the attack names a burst it carries a fuse, and
 * bursts into that many scatter shots while still over the open field; where it names none, the
 * orb is only a heavy ball, and flies on until it is blocked, shredded or reaches the floor — an
 * orb that quietly vanished mid-air would read as a bug.
 */
const orbWave: Wave = (ctx, parts, attack) => {
  const part = parts[0];
  if (!part) return;
  const spec = attack.shot ?? {};
  const angle = standardAngle(ctx, part.x, part.y, 0);
  const speed = spec.speed ?? 190 + ctx.level * 3;
  const bursts = (attack.scatter ?? 0) > 0;
  ctx.spawn({
    ...projectile(part.x, part.y, angle, speed, spec, ctx.pace),
    r: spec.radius ?? 16,
    big: true,
    visual: spec.visual ?? 'orb',
    ...(bursts ? { splitT: spec.fuse ?? 1.15, splitN: attack.scatter } : {}),
  });
  ctx.announce(part.x, part.y);
};

/**
 * A rain: `shots` stars shaken loose across the part's width, falling in a loose line towards the
 * paddle — a wall with gaps in it to find a way through.
 */
const rainWave: Wave = (ctx, parts, attack) => {
  const part = parts[0];
  if (!part) return;
  const count = attack.shots ?? 1;
  const spec = attack.shot ?? {};
  const speed = spec.speed ?? Math.min(320, 230 + ctx.level * 2);
  for (let i = 0; i < count; i++) {
    if (!ctx.capacity()) break;
    const x = part.x + ((i + 0.5) / count - 0.5) * part.radius * 4 + ctx.rng.range(-8, 8);
    const y = part.y + ctx.rng.range(0, 26);
    const angle = standardAngle(ctx, x, y, 0.16);
    ctx.spawn({
      ...projectile(x, y, angle, speed, spec, ctx.pace),
      r: spec.radius ?? 8,
      visual: spec.visual ?? 'star',
    });
  }
  ctx.announce(part.x, part.y);
};

/**
 * A shot laid all round lives this long where its entry says no longer: past what the one thrown
 * straight up takes to come back off the ceiling and down to the floor from the lowest place a
 * ring is thrown, at the first pace that throws it. The rest are down or broken on a wall well
 * inside it — so a ring is never left hanging over the arena.
 */
const RING_TTL = 7;

/**
 * How many shots a ring is laid with, at every rung: eight, a eighth of a turn apart. A ring is
 * the one pattern that does not grow with the rank, because of what its shots do off a wall. Its
 * mirrored pairs come down together, and a paddle can only meet a pair it can straddle: laid at
 * 45°, the pair out and down comes off the two side walls and lands a paddle's stride apart,
 * whoever throws it and from however high a place a ring is thrown; a ninth shot lays that pair at
 * 40°, and it lands 300 apart — one of them through whatever the paddle does. (The deeper rungs
 * grow by pace and rhythm instead.) `tests/boss-patterns.test.ts` holds every ring to this.
 */
const RING_SHOTS = 8;

/**
 * A fan: `shots` laid evenly across `spread` about the course — by default aimed, and no wider
 * than a paddle's reach where it lands, so that they close on the paddle and arrive together
 * inside it: one clean beat, met by standing under it. `aim: 'down'` holds the course straight
 * down instead, and a `spread` of two whole turns lays them all round, a ring — of which the arc
 * under her comes down first, and the rest ricochet: the one thrown straight up returns off the
 * ceiling to the same place, and the rest come off the side walls or break on the next one they
 * meet (`bulletFlight.ts`).
 */
const FAN_SPREAD = 0.18;

const fanWave: Wave = (ctx, parts, attack, at) => {
  const part = parts[0];
  if (!part) return;
  const spec = attack.shot ?? {};
  const spread = attack.spread ?? FAN_SPREAD;
  const ring = spread >= Math.PI * 2;
  const count = shotsOf(attack, ctx.rank, ring ? RING_SHOTS : 3, ring ? RING_SHOTS : 7);
  const { x, y } = lips(part);
  const base = heading(ctx, { x, y }, attack) + at * (attack.rotate ?? 0);
  const speed = spec.speed ?? shotPace(ctx);
  for (let i = 0; i < count; i++) {
    if (!ctx.capacity()) return;
    const angle = ring
      ? base + (i / count) * Math.PI * 2
      : count === 1
        ? base
        : base + (i / (count - 1) - 0.5) * spread;
    ctx.spawn(projectile(x, y, angle, speed, ring ? { ...spec, ttl: spec.ttl ?? RING_TTL } : spec, ctx.pace));
  }
  ctx.announce(x, y);
};

/**
 * An arc: a fan thrown wide to either side of its course whose shots curl back over it, so that
 * what leaves on the left arrives from the right — petals closing on the paddle in a cross, and
 * landing within its reach as a fan does.
 *
 * How fast each one curls is reckoned, not named: twice its throw-off over the time it has to
 * fall. So it closes at any distance and any pace, and a paddle that stands where it was thrown
 * at blocks every one of them. A curl thrown by hand instead — a `turn` on the shot — goes where
 * it goes: with a throw-off of more than about four fifths, it never reaches the floor at all,
 * which is why the reckoning is the default.
 */
const arcWave: Wave = (ctx, parts, attack, at) => {
  const part = parts[0];
  if (!part) return;
  const spec = attack.shot ?? {};
  const spread = attack.spread ?? 1.2;
  const count = shotsOf(attack, ctx.rank, 4, 8, 2);
  const { x, y } = lips(part);
  const base = heading(ctx, { x, y }, attack) + at * (attack.rotate ?? 0);
  // Its pace before the field's own takes its share: the curl is scaled to the shot's by the
  // flight itself, so it is reckoned on the pace the entry names.
  const cruise = spec.speed ?? shotPace(ctx);
  // The fall it is reckoned over: how long a shot on the course takes to reach the paddle's line.
  const fall = Math.max(0.5, (ctx.paddle.y - y) / (cruise * Math.max(0.25, Math.sin(base))));
  for (let i = 0; i < count; i++) {
    if (!ctx.capacity()) return;
    const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
    // Thrown `off` to one side, curling the other way at twice that over its fall.
    const turn = spec.turn ?? (off === 0 ? 0 : (-2 * off) / fall);
    ctx.spawn(projectile(x, y, base + off, cruise, { ...spec, turn }, ctx.pace));
  }
  ctx.announce(x, y);
};

/** How far in from either wall a sweep starts, so that its end columns can be stood under. */
const SWEEP_MARGIN = 54;

/**
 * A sweep: the curtain a shooting game drops all at once, dropped a column at a time instead —
 * `shots` shots straight down, one after another across the width of the field, each landing
 * where it was dropped. It is the one pattern here that is a wall, and it is fair for the same
 * reason the others are: the paddle reaches the next column long before it lands. `gaps` columns
 * are left out along the way, evenly: beats of rest.
 */
const sweepWave: Wave = (ctx, parts, attack, at) => {
  const spec = attack.shot ?? {};
  const columns = shotsOf(attack, ctx.rank, 10, 14);
  const gaps = Math.min(attack.gaps ?? 1, columns - 2);
  // The columns left out: one in each stretch between the rest beats, so they never bunch at an end.
  const rest = new Set<number>();
  for (let gap = 1; gap <= gaps; gap++) rest.add(Math.round((columns * gap) / (gaps + 1)) - 1);
  if (rest.has(at) || !ctx.capacity()) return;
  const span = ARENA_W - SWEEP_MARGIN * 2;
  // It falls from where she stands, but never from lower than the middle of the field.
  const y = Math.min(300, parts[0]?.y ?? 150);
  const x = SWEEP_MARGIN + ((at + 0.5) / columns) * span;
  ctx.spawn(projectile(x, y, Math.PI / 2, spec.speed ?? shotPace(ctx) * 0.85, spec, ctx.pace));
  ctx.announce(x, y);
};

const volley: Pattern = (ctx, parts, attack) => inWaves(ctx, parts, attack, volleyWave);
const orb: Pattern = (ctx, parts, attack) => inWaves(ctx, parts, attack, orbWave);
const rain: Pattern = (ctx, parts, attack) => inWaves(ctx, parts, attack, rainWave);
const fan: Pattern = (ctx, parts, attack) => inWaves(ctx, parts, attack, fanWave);
const arc: Pattern = (ctx, parts, attack) => inWaves(ctx, parts, attack, arcWave);

/**
 * A ring: the same fan laid all round her, on a course of its own — straight down is its centre.
 * What comes down first is the arc under her; the rest ricochets once (`bulletFlight.ts`) — the
 * shot thrown straight up returns off the ceiling to the same place, and the pair laid at 45°
 * comes off the two side walls together, inside one paddle's reach — and what would need a second
 * wall breaks on it. It is eight shots at every rung (`RING_SHOTS`). See `fanWave`.
 */
const ring: Pattern = (ctx, parts, attack) =>
  inWaves(ctx, parts, { ...attack, aim: attack.aim ?? 'down', spread: Math.PI * 2 }, fanWave);

/**
 * A spiral: three narrow arms thrown wave after wave, each wave turned from the one before — the
 * arms wind, from straight down as their start. What comes down of it lands in a slow rotation
 * under her; the rest comes off the ceiling or a side wall once, or breaks on the wall after.
 */
const spiral: Pattern = (ctx, parts, attack) =>
  inWaves(
    ctx,
    parts,
    {
      ...attack,
      aim: attack.aim ?? 'down',
      spread: Math.PI * 2,
      shots: attack.shots ?? 3,
      rotate: attack.rotate ?? 0.55,
      windup: attack.windup ?? 0.45,
      waves: attack.waves ?? 3 + ctx.rank,
    },
    fanWave,
  );

/**
 * How far apart two of a bloom's spots stand, how long one spot's burst waits behind the one
 * before it, how wide its petals fan about straight down, how many of them there are, and how
 * long a shower takes to land.
 */
const BLOOM_SPACING = 150;
const BLOOM_STEP = 0.14;
const BLOOM_SPREAD = 0.32;
const BLOOM_PETALS = 5;
const BLOOM_FALL = 2.3;
/** Where a bloom's spots hang: low over the middle of the field, a little either way. */
const BLOOM_Y = 480;

/**
 * A bloom: spots of light told of low over where the paddle stands, each hanging a breath and
 * then bursting into a small shower of petals that falls where the spot stood. It is the delayed
 * birth — the field itself marked, and then blooming — and it is fair the way a fan is: the
 * shower closes on one clean beat, every petal arriving together within the paddle's reach of
 * where it was lit (each petal's pace into the ground is reckoned off the spot's own height for
 * that), and the spot is lit the whole while it hangs, so the paddle that was under it has gone
 * before it opens. What makes it its own rhythm is the stagger — the spots burst one after
 * another, a beat apart — so the showers arrive in order, never all at once.
 */
const bloom: Pattern = (ctx, parts, attack) => {
  const part = parts[0];
  if (!part) return 0;
  const spec = attack.shot ?? {};
  const count = shotsOf(attack, ctx.rank, 3, 6);
  const windup = attack.windup ?? 0.6;
  for (let at = 0; at < count; at++) {
    // Laid about where the paddle stands — where it stands now, and no further: the marks are
    // where it *was*, not where it is going.
    const x = clamp(ctx.paddle.x + (at - (count - 1) / 2) * BLOOM_SPACING, WALL + 40, ARENA_W - WALL - 40);
    const y = BLOOM_Y + ctx.rng.range(-36, 36);
    ctx.later(
      windup + at * BLOOM_STEP,
      (later) => {
        // One beat: every petal's vertical share is the spot's own height over the paddle's line
        // over the shower's fall, so they land together; only the angle carries them apart.
        // Slowed, the whole shower flies the same path, only slower.
        const fall = Math.max(120, later.paddle.y - y);
        for (let petal = 0; petal < BLOOM_PETALS; petal++) {
          if (!later.capacity()) return;
          const off = (petal / (BLOOM_PETALS - 1) - 0.5) * BLOOM_SPREAD;
          const speed = fall / (BLOOM_FALL * Math.cos(off));
          later.spawn(projectile(x, y, Math.PI / 2 + off, speed, spec, later.pace));
        }
        later.announce(x, y);
      },
      { x, y },
    );
  }
  return windup + (count - 1) * BLOOM_STEP;
};

/** How wide a beam's lane is, how far apart two beams of one strike stand, and how long one waits behind the one before it. */
const BEAM_WIDTH = 26;
const BEAM_SPACING = 230;
const BEAM_STEP = 0.22;

/**
 * A laser: beams of light told of where they will fall, hanging in their lanes a breath, then
 * striking — met the way any strike is met: the paddle holding a lane blocks it, and the block
 * buys the same breath a wound would have, so one lane held meets the whole volley; a beam
 * landing where no paddle stands costs what anything past the paddle costs. The lanes are lit
 * the whole while, so the pressure falls on wherever the paddle *was*, not wherever it is going
 * — the leaving is still there to be read, but the holding meets it too. Several beams are laid
 * about the aim — the paddle's column, or hers straight down — a gap apart, so where they crowd
 * a wall they are one.
 */
/**
 * The columns a volley of lanes is laid on: `count` of them `spacing` apart about `about`, kept in
 * from the walls — and where that crowds two of them against one wall, they are one lane. 日和's
 * lightning thrown for the player (`companionSkills.ts`) lays its lanes by the same rule.
 */
export function lanesAbout(about: number, count: number, spacing: number): number[] {
  const columns: number[] = [];
  for (let at = 0; at < count; at++) {
    const x = clamp(about + (at - (count - 1) / 2) * spacing, WALL + 30, ARENA_W - WALL - 30);
    if (columns.every((laid) => Math.abs(laid - x) > 40)) columns.push(x);
  }
  return columns;
}

const laser: Pattern = (ctx, parts, attack) => {
  const part = parts[0];
  if (!part) return 0;
  const spec = attack.shot ?? {};
  const count = shotsOf(attack, ctx.rank, 1, 3);
  const windup = attack.windup ?? 0.6;
  const width = attack.beamWidth ?? BEAM_WIDTH;
  const about = attack.aim === 'down' ? part.x : ctx.paddle.x;
  const columns = lanesAbout(about, count, BEAM_SPACING);
  for (const [at, x] of columns.entries())
    ctx.beam({ x, width, seconds: windup + at * BEAM_STEP, damage: spec.damage ?? 1 });
  return windup + (columns.length - 1) * BEAM_STEP;
};

/** Seconds a wing thrust's lane is told of before the edge comes down: a lane is fair by its telling, and this one is one stroke. */
const LANCE_TELL = 0.8;
/** How wide a wing thrust's lane is struck: a little wider than a beam's, for all that the edge is thinner. */
const LANCE_WIDTH = 30;
/** How far apart the lanes of one thrust stand, and how long one waits behind the one before it. */
const LANCE_SPACING = 230;
const LANCE_STEP = 0.18;

/**
 * The wing thrust: the one she makes with her wings rather than throws from them, and the one she
 * makes all through the fight. The lane is told of where the paddle stood — lit for the whole of
 * its telling, as a laser's is — and then struck once: an edge out of each end of her wings runs
 * in to the point the lane strikes and is gone. It is judged exactly as a beam is: the paddle
 * holding the lane blocks the stroke and pays nothing, and a stroke landing where no paddle holds
 * the lane costs what anything past the paddle costs. Where the laser is a column of light
 * flashing its whole height, this is a colder, narrower thing that closes on one point; and with
 * `shots` it is a fan of them, a lane to an edge, laid about where the paddle stood. How many
 * lanes a thrust strikes is her table's to say and never the rank's, as a laser's is: one stroke
 * is one stroke on whatever level she stands.
 */
const lance: Pattern = (ctx, parts, attack) => {
  const part = parts[0];
  if (!part) return 0;
  const spec = attack.shot ?? {};
  const count = attack.shots ?? 1;
  const windup = attack.windup ?? LANCE_TELL;
  const width = attack.beamWidth ?? LANCE_WIDTH;
  const about = attack.aim === 'down' ? part.x : ctx.paddle.x;
  const columns = lanesAbout(about, count, LANCE_SPACING);
  for (const [at, x] of columns.entries())
    ctx.beam({
      x,
      width,
      seconds: windup + at * LANCE_STEP,
      damage: spec.damage ?? 1,
      form: 'lance',
      ...(spec.tint !== undefined ? { tint: spec.tint } : {}),
    });
  return windup + (columns.length - 1) * LANCE_STEP;
};

/**
 * A stream: one shot a wave, every wave aimed afresh at the paddle — a hose that follows whoever
 * stands still under it, and is met by standing still. The tightest rhythm the gap allows.
 */
const stream: Pattern = (ctx, parts, attack) =>
  inWaves(
    ctx,
    parts,
    {
      ...attack,
      aim: 'paddle',
      shots: 1,
      waves: attack.waves ?? 5,
      every: attack.every ?? Math.max(0.22, 0.3 - 0.02 * ctx.rank),
    },
    fanWave,
  );

/**
 * A sweep is one wave a column: how long it runs is how wide it is. Nothing gathers before it —
 * the first column falling is its own tell, and it has the whole height of the field to be read.
 */
const sweep: Pattern = (ctx, parts, attack) =>
  inWaves(ctx, parts, { ...attack, waves: shotsOf(attack, ctx.rank, 10, 14) }, sweepWave);

/** Seconds one lantern's dash starts after the one before it: the beat the pattern is built on. */
const LANTERN_STEP = 0.16;

/**
 * A lanterns: a fan thrown slow, whose shots hang where they were aimed — drifting, burning —
 * and then dash, one after another, down the course they were thrown on. Where they land is
 * where a fan lands: inside the paddle's reach of the place they were thrown at, so standing
 * under the aim meets them all. What makes it its own rhythm is the stagger — each dash begins
 * a beat after the one before, so the paddle meets them in order, never all at once. The hang
 * is its own tell: a lit thing waiting overhead says where it will fall from.
 */
const lanternWave: Wave = (ctx, parts, attack, at) => {
  const part = parts[0];
  if (!part) return;
  const spec = attack.shot ?? {};
  const count = shotsOf(attack, ctx.rank, 3, 7);
  const { x, y } = lips(part);
  const base = heading(ctx, { x, y }, attack) + at * (attack.rotate ?? 0);
  const spread = attack.spread ?? FAN_SPREAD;
  // Thrown slow — the dash comes later, from the shot's own `accel` — and never faster than a
  // drifting ember: this pattern's shots are in no hurry until their hold is spent.
  const cruise = Math.min(spec.speed ?? shotPace(ctx) * 0.45, shotPace(ctx) * 0.55);
  for (let i = 0; i < count; i++) {
    if (!ctx.capacity()) return;
    const angle = count === 1 ? base : base + (i / (count - 1) - 0.5) * spread;
    ctx.spawn(
      projectile(x, y, angle, cruise, { ...spec, hold: (spec.hold ?? 0.55) + i * LANTERN_STEP }, ctx.pace),
    );
  }
  ctx.announce(x, y);
};

const lanterns: Pattern = (ctx, parts, attack) => inWaves(ctx, parts, attack, lanternWave);

/** Seconds between two beats of the song once it has landed: the rhythm the paddle holds against. */
const SONG_STEP = 0.4;
/** How wide the song's patch is: a tenth shy of the paddle's own width, so the hold has to be true. */
const SONG_WIDTH = PADDLE_W * 0.9;
/** How tall the patch is, down the field: a band of the paddle's ground, centred on its line. */
const SONG_DEPTH = 90;
/** How long the song takes to pour from her mouth to the ground. */
const SONG_TRAVEL = 0.55;
/** How long the patch strikes for once the song has landed. */
const SONG_SPAN = 2.4;

/**
 * The Paradise Song: green light poured from her mouth to a patch of the paddle's ground. The
 * pour is the tell — a breath of light from her lips to where it will land — and where it lands
 * it stays: a patch one paddle's width and a little more, striking that ground on a beat for as
 * long as it is sung. Nothing flies down the field to be shredded, so no ball takes it away —
 * but its beats are met like any attack: the paddle holding the light blocks every beat, and a
 * beat that lands where no paddle stands costs a shield. The world pours it and strikes its
 * beats (`WaveSpec`), the way it stands a field of interference. It comes from her mouth: the
 * part the entry names first, her head, is where the light leaves her.
 */
const song: Pattern = (ctx, _parts, attack) => {
  const windup = attack.windup ?? 0.9;
  // Where the paddle stood is where she sings: the song answers a place, as her interference does.
  const x = clamp(ctx.paddle.x, WALL + SONG_WIDTH / 2, ARENA_W - WALL - SONG_WIDTH / 2);
  const spec = attack.shot ?? {};
  // Her mouth, fixed to her anchor rather than to whichever part is standing: a part torn off
  // mid-fight must not carry her lips away with it, and the stages redraw the face higher and
  // lower as she wears. The world hands the anchor plus her `mouthDrop` down (`ShotContext`).
  const mouth = ctx.mouthY ?? 150;
  ctx.later(
    windup,
    (later) => {
      later.wave({
        x,
        width: SONG_WIDTH,
        fromY: mouth,
        // Centred on the paddle's line: the cone lands where the paddle stands, not above it.
        y: PADDLE_Y - SONG_DEPTH / 2,
        depth: SONG_DEPTH,
        travel: SONG_TRAVEL,
        span: SONG_SPAN,
        every: attack.every ?? SONG_STEP,
        damage: spec.damage ?? 1,
      });
      later.announce(x, mouth);
    },
    // Told of at her mouth, where the light gathers before it pours.
    { x, y: mouth },
  );
  // The whole of the attack is the pour and the patch's life: her next is due after it is spent.
  return windup + SONG_TRAVEL + SONG_SPAN;
};

/** Seconds the plunge's lane is told of before the blade moves: a lane is fair by its warning, and this one is whole. */
const PLUNGE_TELL = 1.0;
/** How wide the plunge's patch is: a tenth shy of the paddle's own width, as the song's is. */
const PLUNGE_WIDTH = PADDLE_W * 0.9;
/** How tall the patch is, down the field: the song's band of the paddle's ground, about its line. */
const PLUNGE_DEPTH = 90;
/** How wide the blade itself is: a sword's breadth inside a lane a paddle stands in. */
const PLUNGE_BLADE = 64;
/** How long the blade takes to fall the lane. */
const PLUNGE_TRAVEL = 0.3;
/** How long the blade stands once it has landed. */
const PLUNGE_SPAN = 2.0;
/** Seconds between two of its beats once it has landed. */
const PLUNGE_STEP = 0.4;

/**
 * The plunge: her great sword. Where the paddle stood is lit at once — a patch of its ground,
 * one paddle wide, told of for the whole of the wind-up and never moved after — and the light
 * gathers at her sword hand while it is. Then the blade falls: a sword's breadth of light down
 * the middle of the lane, come down off the top of the field and planted in the patch, where it
 * stands striking on the beat until it is spent. It is not a shot, as the song is not: nothing
 * comes down the field to be blocked, batted back or shredded, and while the blade stands every
 * ball that crosses it is lost to it — a thing no ball gets through, and no build takes away.
 * Met by leaving the patch, which the lane has shown since before the blade moved.
 */
const plunge: Pattern = (ctx, parts, attack) => {
  const windup = attack.windup ?? PLUNGE_TELL;
  const width = attack.beamWidth ?? PLUNGE_WIDTH;
  // Where the paddle stood is where it falls: her great sword answers a place, as her lunges do.
  const x = clamp(ctx.paddle.x, WALL + width / 2, ARENA_W - WALL - width / 2);
  const spec = attack.shot ?? {};
  // Her sword hand: the lowest point of the part she raises it from, and not some fixed height.
  const hand = parts[0] ? { x: parts[0].x, y: parts[0].y + parts[0].radius } : { x: ARENA_W / 2, y: 150 };
  ctx.plunge({
    x,
    width,
    // About the paddle's line, as the song's patch is: the blade comes down where the paddle stands.
    y: PADDLE_Y - PLUNGE_DEPTH / 2,
    depth: PLUNGE_DEPTH,
    blade: PLUNGE_BLADE,
    handX: hand.x,
    handY: hand.y,
    tell: windup,
    travel: PLUNGE_TRAVEL,
    span: PLUNGE_SPAN,
    every: attack.every ?? PLUNGE_STEP,
    damage: spec.damage ?? 1,
    color: spec.tint,
  });
  // The whole of the attack is the telling, the fall and the standing: her next is due after it is spent.
  return windup + PLUNGE_TRAVEL + PLUNGE_SPAN;
};

/**
 * Where a field of hers hangs: the height of her figure's middle — head to hem, measured off the
 * discs her pictures are cut with — and how far it reaches, a circle that holds her whole body.
 */
const JAM_Y = 409;
const JAM_RADIUS = 330;
const JAM_DUR = 3.6;
const JAM_WINDUP = 0.7;

/**
 * A jam: a dome of interference told of over her own body — a circle big enough to hold her whole
 * figure — then standing a while, and while it stands, every ball of the player's that flies
 * through it has its course rewritten: spun to the dome's own side, dragged down towards the
 * floor. It is met by neither standing under nor leaving, but by routing: the dome is drawn the
 * whole while it stands, and where the balls come out of it is what the rewriting was for.
 * Nothing flies out of it, so the world steps it the way it strikes a beam — the dome is the
 * attack.
 */
const jam: Pattern = (ctx, parts, attack) => {
  const windup = attack.windup ?? JAM_WINDUP;
  // Where she stands is where she casts: her interference is a place she stands in, not a chase.
  // Her head's disc is the one part of her that never wanders far from her middle; where the head
  // is gone, the middle of what still stands of her.
  const her = parts.find((disc) => disc.id === 'head');
  const standX = her ? her.x : parts.reduce((sum, disc) => sum + disc.x, 0) / Math.max(1, parts.length);
  const x = clamp(standX, WALL + JAM_RADIUS, ARENA_W - WALL - JAM_RADIUS);
  ctx.later(
    windup,
    (later) => {
      later.field({
        x,
        y: JAM_Y,
        r: JAM_RADIUS,
        seconds: attack.dur ?? JAM_DUR,
        spin: later.rng.range(-1, 1) > 0 ? 1 : -1,
      });
      later.announce(x, JAM_Y);
    },
    { x, y: JAM_Y },
  );
  return windup;
};

/** How long a marked ball flies glitching before she makes her shot of it. */
const STEAL_TELL = 0.8;

/**
 * A steal: the player's own balls, told of on their flight — each marked where it flies,
 * glitching a breath, then rewritten into a shot of hers that falls straight down from where the
 * ball was. The theft is met by catching: the paddle that blocks what she made of a ball takes
 * the ball straight back, so a mark is a promise of a shot to come and of a ball to be taken
 * back. Which balls, and how many, are the world's to pick — it keeps a core of them beyond her
 * reach — so this pattern asks and the field answers.
 */
const steal: Pattern = (ctx, _parts, attack) => {
  const windup = attack.windup ?? STEAL_TELL;
  ctx.steal({ count: attack.steals ?? 2, seconds: windup });
  return windup;
};

/** Seconds the bow is drawn before the arrow leaves: the cry and the gathering are the warning. */
const ARROW_TELL = 0.9;
/**
 * How fast her arrow flies: three times the pace the cast first had, so it crosses the whole
 * field in about half a second — a shot snapped off the bow, not a shot drifted down. The
 * warning is the mark on the ground and the drawn bow, never the flight: the arrow is nearly
 * on its landing before it is read, which is what makes crossing to the mark a commitment.
 */
const ARROW_SPEED = 1260;
/**
 * How far the blast reaches when the paddle stops the arrow: two thirds of the field's own width
 * across (a diameter of `2 * ARENA_W / 3`), so the clearing reads as the sky about the paddle
 * opening — and what the ring draws is exactly what it burns.
 */
const ARROW_CLEAR = ARENA_W / 3;

/**
 * Apollo: her black bow, drawn in the open and let fly. One violet-flame arrow at a place of
 * its own — not at the paddle, but at a landing drawn fresh across the field when the bow comes
 * up, told of on the ground the whole of the wind-up — and the paddle that gets to it and stops
 * it sets it off: the blast takes every shot of hers nearby with it (the world's to burn; see
 * `World.arrowBlast`). Catching it is a decision, not a default: the landing is where the paddle
 * is not, so a paddle that wants the clearing has to read the mark and cross to it in the time
 * the drawn bow gives; one that stays put pays a shield for it and nothing more. Nothing else
 * can break it on the way: balls fly through it and the singularity passes it by — the paddle
 * (or the Aegis line behind it) is the one thing that sets it off.
 */
const arrow: Pattern = (ctx, _parts, attack) => {
  const windup = attack.windup ?? ARROW_TELL;
  const spec: ShotSpec = {
    speed: ARROW_SPEED,
    radius: 11,
    visual: 'arrow',
    tint: 0xb06bff,
    damage: 1,
    detonate: ARROW_CLEAR,
    ...attack.shot,
  };
  // Where it will fall, drawn now and never moved after: anywhere the paddle could stand, and
  // so never the paddle's own place by right — a landing on the paddle is a landing it did not
  // have to reach for, and the mark is the whole of the decision the attack asks.
  const landingX = ctx.rng.range(WALL + 70, ARENA_W - WALL - 70);
  ctx.later(
    windup,
    (later, standing) => {
      const here = named(attack, standing)[0];
      if (!here) return;
      const muzzle = lips(here);
      // Down the line to the place it was promised: no seeking, no reading the paddle at the
      // last moment — the landing was drawn when the bow was, and that is where it goes.
      // No capacity ask either: the cry has named the shot, and one arrow cannot overrun a field.
      const angle = Math.atan2(PADDLE_Y - muzzle.y, landingX - muzzle.x);
      later.spawn(projectile(muzzle.x, muzzle.y, angle, spec.speed ?? ARROW_SPEED, spec, later.pace));
      later.announce(muzzle.x, muzzle.y);
    },
    // Told of at the landing, not at the bow: the ground it will strike is the whole of the
    // warning, and the only thing the paddle has to read.
    { x: landingX, y: PADDLE_Y },
  );
  return windup;
};

/** Seconds her wings take to fold in on the shot before it leaves her: the gathering is the warning, and it is the whole of it. */
const INFERNO_TELL = 1.1;
/**
 * The great fireball: a little wider than a paddle across, and the largest thing anyone throws —
 * so the eye reads it at once as the one shot on the field that is meant to be met, and the
 * paddle that stands anywhere under it is holding it. It leaves her slow — a thing to watch
 * coming, not to flee — hangs off her for a beat, and then gathers pace, so the end of its fall
 * is a plunge.
 */
export const INFERNO_RADIUS = 72;
const INFERNO_SPEED = 150;
const INFERNO_HOLD = 0.6;
const INFERNO_ACCEL = 160;
const INFERNO_TOP = 290;
/**
 * How far its burst reaches either side of where it comes down: twice a paddle's own reach,
 * grown until it is the field's own width — there is no standing clear of it, and that is the
 * whole of the shot. Meeting the ball is the only way to be done with it, and the blast takes
 * what it touches: her shots go with it, and the player's balls go back to the paddle, the same
 * core of two always left in the air.
 */
export const INFERNO_BURST = 360;

/**
 * How long the great fireball is on the wing, thrown from `y` to the paddle's line: its hang off
 * her, its gathering pace, its plunge. The pattern's own account of it, from the shot's own
 * numbers, so that the attack can be said to run exactly as long as its ball is coming.
 */
function infernoFall(y: number, spec: ShotSpec, pace: number): number {
  const slow = (spec.speed ?? INFERNO_SPEED) * pace;
  const top = (spec.top ?? INFERNO_TOP) * pace;
  const gather = (spec.accel ?? INFERNO_ACCEL) * pace;
  const hang = spec.hold ?? INFERNO_HOLD;
  const left = PADDLE_Y - y - slow * hang;
  const t = hang;
  if (left <= 0 || gather <= 0 || top <= slow) return t + Math.max(0, left) / slow;
  const gathering = (top - slow) / gather;
  const whileGathering = ((slow + top) / 2) * gathering;
  if (left <= whileGathering) return t + (2 * left) / (slow + Math.sqrt(slow * slow + 2 * gather * left));
  return t + gathering + (left - whileGathering) / top;
}

/**
 * The great fireball: her wings fold in on it, and she lets it go. Told of first, for over a
 * second — the light of her wings running in from both their ends to the one place it gathers
 * (`ChargeTell`) — and then thrown at where the paddle stands as it leaves her, to come down
 * the field as one enormous ball. It is a shot like any other, and is met the way any shot is:
 * the paddle it touches stops it. What it does beyond that is on the world (`World.burstBall`):
 * stopped, it goes off on the paddle and costs nothing, taking her shots near it away; come down
 * where no paddle holds it, it goes off over the paddle's line, and the paddle anywhere inside
 * its reach pays — the burst is the attack, and holding under the ball is the answer to it.
 *
 * The attack runs for as long as its ball is coming, wind-up and fall together (`infernoFall`):
 * the world holds her next until a breath after that, whatever her pace — so nothing else of
 * hers is told of while the ball is on its way, and holding under it is one thing to do and not
 * a choice between it and a lane.
 */
const inferno: Pattern = (ctx, parts, attack) => {
  const part = parts[0];
  if (!part) return 0;
  const windup = attack.windup ?? INFERNO_TELL;
  const spec: ShotSpec = {
    radius: INFERNO_RADIUS,
    visual: 'inferno',
    speed: INFERNO_SPEED,
    hold: INFERNO_HOLD,
    accel: INFERNO_ACCEL,
    top: INFERNO_TOP,
    burst: INFERNO_BURST,
    ...attack.shot,
  };
  // Gathered at the middle of her — where her wings fold in on it — and not off one part's edge:
  // the gathering rides her sway, and the ball leaves from where it was seen to gather.
  const heart = ctx.heart ?? lips(part);
  ctx.later(
    windup,
    (later, standing) => {
      const here = named(attack, standing)[0];
      if (!here) return;
      const from = later.heart ?? lips(here);
      // At where the paddle stands as the ball leaves her, and never re-aimed: it answers a place
      // and takes its time about it.
      const angle = standardAngle(later, from.x, from.y, 0);
      later.spawn({
        ...projectile(from.x, from.y, angle, spec.speed ?? INFERNO_SPEED, spec, later.pace),
        big: true,
      });
      later.announce(from.x, from.y);
    },
    { x: heart.x, y: heart.y, form: 'converge' },
  );
  return windup + infernoFall(heart.y, spec, ctx.pace);
};

/** Seconds the wind takes to rise after her staff swings: the gathering at the staff is the warning. */
const GALE_TELL = 0.7;
/** Seconds the wind keeps blowing once it has risen. */
const GALE_DUR = 2.4;

/**
 * Which way a wind of hers runs: towards the side of the field the paddle stands on, so that
 * what it bends bends towards the paddle's own ground and not away across the field from under
 * it. She is the gentle one of the cast; her weather is too.
 */
function galeDir(paddleX: number): 1 | -1 {
  return paddleX < ARENA_W / 2 ? -1 : 1;
}

/**
 * The gale: the weather one. Her staff swings, and a wind crosses the whole field for a few
 * seconds, bending every ball in the air steadily towards its own course — a curve laid into the
 * flight, and one the paddle can read coming: the light gathers at her staff the while before,
 * with the streaks of the wind already running its way, and the streaks go on the whole while it
 * blows. It is the one thing here that is not an attack — nothing flies out of it, nothing blocks
 * it and nothing is lost to it — so the world steps it the way it stands a field of interference
 * (`ShotContext.gale`).
 */
const gale: Pattern = (ctx, parts, attack) => {
  const windup = attack.windup ?? GALE_TELL;
  // Gathered at the middle of her, where the staff is held: the gathering rides her sway and is
  // told of where it is seen.
  const heart = ctx.heart ?? (parts[0] ? lips(parts[0]) : { x: ARENA_W / 2, y: 150 });
  const dir = galeDir(ctx.paddle.x);
  ctx.later(
    windup,
    (later) => {
      later.gale({ dir, seconds: attack.dur ?? GALE_DUR });
      later.announce(heart.x, heart.y);
    },
    { x: heart.x, y: heart.y, form: 'gust', dir },
  );
  return windup;
};

/** Seconds a clock-bolt's lane is told of before the bolt comes down; how wide it strikes; and how the lanes of one strike stand apart and wait behind one another. */
const BOLT_TELL = 0.75;
const BOLT_WIDTH = 30;
const BOLT_SPACING = 230;
const BOLT_STEP = 0.2;

/**
 * The clock's lightning: the wheel on her back lets a bolt down a lane told of where the paddle
 * stood — judged exactly as a laser's lane is, the paddle holding it taking nothing and a bolt
 * landing where no paddle holds the lane costing what anything past the paddle costs. Where a
 * laser is a column of light, this is one stroke of weather: a thin gold lane with the wheel
 * turning at the head of it, and then the bolt itself. With `shots` it is a volley of lanes laid
 * about where the paddle stood, a gap apart — and one lane held meets the volley, as with any.
 */
const bolt: Pattern = (ctx, parts, attack) => {
  const part = parts[0];
  if (!part) return 0;
  const spec = attack.shot ?? {};
  const count = attack.shots ?? 1;
  const windup = attack.windup ?? BOLT_TELL;
  const width = attack.beamWidth ?? BOLT_WIDTH;
  const about = attack.aim === 'down' ? part.x : ctx.paddle.x;
  const columns = lanesAbout(about, count, BOLT_SPACING);
  for (const [at, x] of columns.entries())
    ctx.beam({
      x,
      width,
      seconds: windup + at * BOLT_STEP,
      damage: spec.damage ?? 1,
      form: 'bolt',
      ...(spec.tint !== undefined ? { tint: spec.tint } : {}),
    });
  return windup + (columns.length - 1) * BOLT_STEP;
};

/** The storm's telling before anything moves, and how long a lane of its lightning hangs once lit. */
const TEMPEST_TELL = 1.1;
const TEMPEST_HANG = 0.9;
const TEMPEST_STEP = 0.28;

/**
 * The storm: her two devices at once. Told of first — the light gathering at her staff with the
 * wind's streaks already running — and then the gale rises, and under it three lanes of lightning
 * are lit about where the paddle stood when the storm was cast, a breath apart in their striking.
 * The wind is not an attack and the lanes are: the whole of it is met by holding the middle lane,
 * which takes the volley as any held lane does, while the wind bends the balls the while. The
 * attack runs until the last lane has struck.
 */
const tempest: Pattern = (ctx, parts, attack) => {
  const part = parts[0];
  if (!part) return 0;
  const spec = attack.shot ?? {};
  const windup = attack.windup ?? TEMPEST_TELL;
  const columns = lanesAbout(ctx.paddle.x, attack.shots ?? 3, BOLT_SPACING);
  const heart = ctx.heart ?? lips(part);
  const dir = galeDir(ctx.paddle.x);
  ctx.later(
    windup,
    (later) => {
      later.gale({ dir, seconds: attack.dur ?? GALE_DUR + 1 });
      for (const [at, x] of columns.entries())
        later.beam({
          x,
          width: BOLT_WIDTH,
          seconds: TEMPEST_HANG + at * TEMPEST_STEP,
          damage: spec.damage ?? 1,
          form: 'bolt',
          ...(spec.tint !== undefined ? { tint: spec.tint } : {}),
        });
    },
    { x: heart.x, y: heart.y, form: 'gust', dir },
  );
  return windup + TEMPEST_HANG + (columns.length - 1) * TEMPEST_STEP;
};

/** Rings are timed strikes. Their paths are tells, with the same landing data as the block check. */
function rallyPattern(kind: RallyKind): Pattern {
  return (ctx, parts) => {
    const part = parts[0];
    if (!part || !ctx.rally) return 0;
    const beats = rallyBeats(kind, ctx.paddle.x, ctx.pace);
    ctx.rally(kind, { x: clamp(part.x, 210, ARENA_W - 210), y: clamp(part.y, 90, 420) }, beats);
    return beats[beats.length - 1].at;
  };
}

/**
 * The registry: every kind of barrage a boss can name. A new one is an entry here: it gets the
 * field, the parts standing and the table entry, and the world never hears of it.
 *
 * They are listed in the order the game introduces them, which is the order of `PATTERN_LEVELS`
 * below: the aimed ones every boss has always thrown, then what hangs, curtains and rings about
 * on the tenth level, then what curls and winds on the fifteenth — and what is told of and
 * strikes, blooms and beams, on the twentieth — and from there the lattice bosses take the same
 * ladder into the endless mode, a rung every fifth level. Past the stream sit what the winged
 * cast brought down with them: the song and the plunge — ground told of, struck and standing —
 * the two kinds of interference that touch the player's own shots instead of throwing
 * against them, and the arrow — a shot again, and the one that goes off where it is stopped.
 */
export const PATTERNS: Record<string, Pattern> = {
  bank: rallyPattern('bank'),
  crossing: rallyPattern('crossing'),
  orbit: rallyPattern('orbit'),
  fork: rallyPattern('fork'),
  volley,
  orb,
  rain,
  ring,
  sweep,
  lanterns,
  fan,
  arc,
  spiral,
  bloom,
  laser,
  stream,
  song,
  plunge,
  arrow,
  jam,
  steal,
  lance,
  inferno,
  gale,
  bolt,
  tempest,
};

/**
 * The rung each pattern stands on: the level from which it is anyone's to throw, where a table
 * entry names none. An attack thrown before its rung passes by, like one held back for a phase.
 *
 * The campaign's first boss, on the fifth level, throws only what is aimed. 灼华 brings the ring,
 * the sweep and the lanterns to the tenth, 薇斯珀 what closes, curls and winds to the fifteenth,
 * 绯樱 what is told of and bursts to the twentieth — and the lattice bosses climb the same
 * ladder through the endless mode, where they are the bosses. The stream, the tightest rhythm
 * there is, is kept for the last rung of all.
 */
export const PATTERN_LEVELS: Readonly<Record<string, number>> = {
  ...RALLY_LEVELS,
  volley: 1,
  orb: 1,
  rain: 1,
  ring: 10,
  sweep: 10,
  lanterns: 10,
  fan: 15,
  arc: 15,
  spiral: 15,
  bloom: 15,
  laser: 20,
  stream: 25,
  song: 25,
  plunge: 40,
  arrow: 35,
  jam: 30,
  steal: 35,
  lance: 20,
  inferno: 40,
  gale: 55,
  bolt: 55,
  tempest: 55,
};

/**
 * The one name in a `from` list that is not a part: "or whatever she has left". An attack that
 * ends its list with it is thrown from the first part it names that still stands, and, once none
 * of them does, from wherever she has anything left — so an attack kept for a late phase is never
 * lost to its own part having been torn off early.
 */
export const ANY_PART = '*';

/**
 * The parts an attack fires from, among those handed to it: those its entry names that stand —
 * or, where it names none, or ends with "any" and has none of its own left, all it was handed.
 */
function named(attack: CharacterAttack, handed: readonly BossDisc[]): BossDisc[] {
  const from = attack.from;
  if (!from?.length) return handed as BossDisc[];
  const mine = handed.filter((disc) => from.includes(disc.id));
  return mine.length > 0 || !from.includes(ANY_PART) ? mine : (handed as BossDisc[]);
}

/**
 * Throws the attack due now, from the parts still standing, and says how long it runs. A kind
 * with no pattern throws nothing, runs no time and costs nothing.
 */
export function fireAttack(ctx: ShotContext, muzzles: readonly BossDisc[], attack: CharacterAttack): number {
  const pattern = PATTERNS[attack.kind];
  if (!pattern) return 0;
  return pattern(ctx, named(attack, muzzles), attack);
}
