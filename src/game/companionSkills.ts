import { ARENA_H, ARENA_W, DANGER_Y, PADDLE_H, PADDLE_Y, WALL } from './config';
import { clamp, easeInCubic } from '../core/math';
import { applyDamage, basePower, explode, makeCtx, type ExplosionKind } from './combat';
import { INFERNO_BURST, INFERNO_RADIUS, lanesAbout } from './bossShots';
import type { BossDisc } from './character';
import { COMPANION_MAP, SELF_FACTOR, castHits, skillOf, type CompanionSkillKind } from './companions';
import { allocId, type Brick, type Bullet } from './entities';
import type { World } from './world';

/**
 * What a companion throws, and how it gets there.
 *
 * A cast is resolved the moment it is made — which bricks, which discs of hers, where each light
 * will land — and then *delivered* over the next second or two: lights fly to marks found at the
 * cast, a column follows the paddle for a while, blooms open where they were told of. Nothing
 * here is a second physics: a companion's light is never a ball (it bounces off nothing, the
 * paddle never meets it) and never a shot (it is not in `world.bullets`, so the paddle, the bot's
 * lookahead and the floor never see it). It is a light going to a place it was already promised.
 *
 * Every hit goes through `landCompanionHit`, which is the whole of the strength rule: a cast
 * lands no more than its cap, and against herself every other one is turned away. Two casts
 * strike nothing at all, both 日和's: her clock (`rewind`) gives instead — the shield back to what
 * it stood seconds ago, no more than her cap, and only where something was lost for it to give
 * back — and her ward (`ward`) stands about the paddle, a face of it spent for every blow it
 * takes for the player. Which of a companion's skills a cast is, is the carried pick's
 * (`skillOf`): everything here reads it off the party, never off her one default.
 *
 * One cast is fed by the enemy rather than thrown: 妮姆芙's domain (`hack`) stands across the
 * lower field and takes their shots as they come under it, each one rewritten on the spot into a
 * light of the cast — the same chip of signal, going the other way — and so a cast of six hits
 * six times only where six shots came.
 */

/** A companion's light on its way: where it is, what it flies to, and the cast it belongs to. */
export interface CompanionShot extends Bullet {
  /** World units a second, towards its mark. */
  speed: number;
  /** Seconds it may fly before it comes apart where it is. */
  ttl: number;
  brick: Brick | null;
  /** A disc of hers by its sweep key: never the same object two steps running, so the key it is. */
  disc: number | null;
  /** A place on the field, for a light thrown along a course rather than at a thing. */
  place: { x: number; y: number } | null;
  /** True when it strikes what it reaches; false, it is only a light going somewhere. */
  armed: boolean;
  /** Optional hover time in seconds before dashing towards its target (`lanterns`). */
  hold?: number;
  /** Optional acceleration towards `top` once `hold` has elapsed. */
  accel?: number;
  /** Called once, when it arrives: a bursting light opens here. */
  onArrive?: () => void;
  cast: CompanionCast;
}

/** One cast's bookkeeping: whose it is, how hard, and how much of it has landed. */
export interface CompanionCast {
  id: string;
  /** Which of her skills it is: what her banner names, and what the cast left in the air draws as. */
  kind: CompanionSkillKind;
  color: number;
  boosted: boolean;
  /** Against herself: every other hit is turned away. */
  self: boolean;
  /** The most hits the cast may land. */
  cap: number;
  /** Per-hit multiplier relative to `basePower(world)`. */
  power: number;
  landed: number;
}

/** 诺瓦's column of cold light: live while it lasts, following the paddle. */
export interface CompanionBeam {
  left: number;
  whole: number;
  /** Seconds until it strikes down its column again. */
  tick: number;
  cast: CompanionCast;
}

/** 妮姆芙's Paradise Song: a green cone of light poured from the paddle to a patch on the field, pulsing on each beat. */
export interface CompanionSong {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  width: number;
  age: number;
  travel: number;
  span: number;
  every: number;
  next: number;
  beats: number;
  cast: CompanionCast;
}

/** 阿斯特蕾亚's Super-Vibrating Photon Sword: a blue-white great sword thrusting up into the field and striking on the beat. */
export interface CompanionPlunge {
  x: number;
  y: number;
  width: number;
  blade: number;
  color: number;
  age: number;
  travel: number;
  span: number;
  every: number;
  next: number;
  beats: number;
  landed: boolean;
  cast: CompanionCast;
}

/**
 * 日和's lightning for the player: a lane told of, then struck — and struck again a beat later,
 * as many times as the cast has bolts for it.
 */
export interface CompanionBolt {
  x: number;
  width: number;
  /** Seconds until the lane's next bolt comes down, of the `whole` it was told for. */
  left: number;
  whole: number;
  /** Bolts still to come down this lane. */
  count: number;
  cast: CompanionCast;
}

/**
 * 妮姆芙's hacking domain for the player: a band across the lower field, standing while it has
 * time and shots left to take. Every enemy shot that comes under it is rewritten into a light of
 * the cast, sent back up at what stands.
 */
export interface HackField {
  /** Seconds left before it goes out on its own. */
  t: number;
  dur: number;
  /** Shots taken so far, and the most one cast may take: spent, the domain is gone. */
  taken: number;
  max: number;
  cast: CompanionCast;
}

/** Her domain for the player: how long it stands where nothing comes under it. */
export const HACK_HOLD = 8;
/**
 * The line it stands on — a fifth of the field above the danger line, under the fight and over
 * the paddle's ground — and how thick the band about it is drawn, either side.
 */
export const HACK_Y = DANGER_Y - 120;
export const HACK_HALF = 26;
/** How long a shot taken hangs rewritten where it flew before it is sent back. */
const HACK_GLITCH = 0.14;
/** The colour of a shot rewritten: her signal, green as the song she sings for the player. */
export const HACK_COLOR = 0x4df07a;

/**
 * 卡奥斯's chimera for the player: a patch of burning embers where her fireball bloomed — a sky
 * swept about it and a strike on the beat while it burns. It hangs a beat where it was thrown
 * (`fuse`), burns for `t` of `dur`, and takes the lowest thing standing in it every `tick`.
 */
export interface CompanionChimera {
  x: number;
  y: number;
  r: number;
  /** Seconds left of the burning. */
  t: number;
  dur: number;
  /** Seconds left of the hang before it blooms, and of the beat to the next strike. */
  fuse: number;
  tick: number;
  /** Strikes landed so far, of the cast's cap. */
  struck: number;
  cast: CompanionCast;
}

/** Her chimera for the player: how long it burns, its beat, and the hang before the bloom. */
export const CHIMERA_HOLD = 2.6;
export const CHIMERA_TICK = 0.45;
const CHIMERA_FUSE = 0.45;
/** How far about its landing the embers reach, before the companion school's reach. */
const CHIMERA_RADIUS = 170;
/** The colour of the embers: her fireball's own, gone to burning. */
export const CHIMERA_COLOR = 0xff8a4d;

/**
 * 日和's ward for the player: how long the box holds about the paddle where no blow spends its
 * faces faster. A face goes for every blow it takes for the player.
 */
export const WARD_HOLD = 8;
/**
 * Her lightning for the player: how long a lane is told of before its bolt comes down, how wide
 * it strikes, how the lanes stand apart, and the beat between two bolts down one lane.
 */
export const BOLT_TELL = 0.45;
export const BOLT_WIDTH = 44;
const BOLT_SPACING = 150;
const BOLT_STEP = 0.22;
const BOLT_LANES = 3;
/** Where her lightning comes down from: under the top wall, the way her own lane is told. */
export const BOLT_SKY = WALL + 26;

/** Seconds between two strikes of the beam: its hit count is how long it runs. */
export const BEAM_TICK = 0.5;
/** How wide the beam's column is: narrower than the paddle, so a shot aimed at its edge is not taken. */
export const BEAM_WIDTH = 36;
/** Paradise Song's width, pour time, beat interval, and fade tail. */
export const SONG_WIDTH = 124;
export const SONG_DEPTH = 90;
export const SONG_TRAVEL = 0.35;
export const SONG_TICK = 0.28;
export const SONG_FADE = 0.22;
/** Super-Vibrating Photon Sword's lane width, blade breadth, thrust time, beat interval, fade tail, and colour. */
export const PLUNGE_WIDTH = 110;
export const PLUNGE_BLADE = 64;
export const PLUNGE_DEPTH = 90;
export const PLUNGE_TRAVEL = 0.25;
export const PLUNGE_TICK = 0.24;
export const PLUNGE_FADE = 0.22;
export const PLUNGE_COLOR = 0x6cbcff;

/** How fast a companion's light flies, and how long it may look for its mark. */
const SHOT_SPEED = 600;
const SHOT_TTL = 2.2;
/** The fan's whole width, in radians about straight up. */
const FAN_SPREAD = 0.6;
/** How far a burst's petals look for a neighbour, and how far a light whose mark is gone looks for another. */
const PETAL_REACH = 240;
const RETARGET_REACH = 220;
/** A bloom: how near a mark's neighbours are counted, how far apart two marks are laid, and what one bloom touches. */
const BLOOM_NEIGHBOURS = 64;
const BLOOM_SPACING = 96;
const BLOOM_RADIUS = 52;
/** How long the first bloom waits to open, and the beat between it and the next. */
const BLOOM_WAIT = 0.45;
const BLOOM_STEP = 0.14;

/** Something a companion may hit: a brick, or a disc of hers standing. */
interface Mark {
  brick: Brick | null;
  disc: BossDisc | null;
  x: number;
  y: number;
}

/** Everything on the field a companion may hit right now. The discs are this step's objects: read them now. */
function marks(world: World): Mark[] {
  const out: Mark[] = [];
  for (const brick of world.bricks) if (!brick.dead) out.push({ brick, disc: null, x: brick.x, y: brick.y });
  for (const disc of world.strikableDiscs()) out.push({ brick: null, disc, x: disc.x, y: disc.y });
  return out;
}

/** Whether there is anything for a companion to hit: nothing to hit, nothing is cast. */
export function companionMayCast(world: World): boolean {
  if (world.bricks.some((brick) => !brick.dead)) return true;
  return world.strikableDiscs().length > 0;
}

/** The skill the party carries `id` with — her default where she is not in it. */
function carriedSkill(world: World, id: string) {
  return skillOf(
    id,
    world.party.find((pick) => pick.id === id),
  );
}

/**
 * Whether a cast of hers has anything to do right now, beyond her clock being full. A striker
 * needs something on the field to strike. Her clock needs something lost: with the shield as it
 * stood, there is nothing to turn back to, and she holds her cast until the hit. Her ward is
 * worth the sky it would stop: thrown by the player's own hand it always is, and left to herself
 * she waits for a shot on its way down — any shot, for what gets past the paddle is not hers to
 * know beforehand. 妮姆芙's domain is worth the shots it would take, and waits for the same sky
 * a ward does. Never is the clock spent on a cast that would give nothing back.
 */
export function companionWorth(world: World, id: string, bonus = 0, byHand = false): boolean {
  const skill = carriedSkill(world, id);
  if (skill.kind === 'rewind') {
    return rewindGain(world, castHits(skill, bonus), REWIND_SPAN * (1 + bonus)) > 0;
  }
  if (skill.kind === 'ward' || skill.kind === 'aegis' || skill.kind === 'hack') {
    return byHand || world.bullets.some((shot) => !shot.dead && shot.vy > 0 && !shot.stolen);
  }
  return companionMayCast(world);
}

// ───────────────────────────── courses ─────────────────────────────

/** Where a course from a point meets an axis-aligned box, as a distance along it; null when it misses. */
function rayBox(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  length: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): number | null {
  let near = 0;
  let far = length;
  const axes: [number, number, number, number][] = [
    [ox, dx, left, right],
    [oy, dy, top, bottom],
  ];
  for (const [at, along, lo, hi] of axes) {
    if (Math.abs(along) < 1e-9) {
      if (at < lo || at > hi) return null;
      continue;
    }
    let a = (lo - at) / along;
    let b = (hi - at) / along;
    if (a > b) [a, b] = [b, a];
    near = Math.max(near, a);
    far = Math.min(far, b);
    if (near > far) return null;
  }
  return near;
}

/** Where a course from a point meets a circle, as a distance along it; null when it misses. */
function rayCircle(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  length: number,
  cx: number,
  cy: number,
  r: number,
): number | null {
  const fx = ox - cx;
  const fy = oy - cy;
  const half = fx * dx + fy * dy;
  const c = fx * fx + fy * fy - r * r;
  const root = half * half - c;
  if (root < 0) return null;
  const t = -half - Math.sqrt(root);
  return t >= 0 && t <= length ? t : null;
}

/** The first thing a course meets: a brick's edge or a disc of hers, whichever is nearer. */
function firstAlong(
  world: World,
  discs: readonly BossDisc[],
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  length: number,
): { t: number; mark: Mark } | null {
  let best = length;
  let found: Mark | null = null;
  for (const brick of world.bricks) {
    if (brick.dead) continue;
    const t = rayBox(
      ox,
      oy,
      dx,
      dy,
      best,
      brick.x - brick.w / 2,
      brick.y - brick.h / 2,
      brick.x + brick.w / 2,
      brick.y + brick.h / 2,
    );
    if (t !== null && t < best) {
      best = t;
      found = { brick, disc: null, x: brick.x, y: brick.y };
    }
  }
  for (const disc of discs) {
    const t = rayCircle(ox, oy, dx, dy, best, disc.x, disc.y, disc.radius);
    if (t !== null && t < best) {
      best = t;
      found = { brick: null, disc, x: disc.x, y: disc.y };
    }
  }
  return found ? { t: best, mark: found } : null;
}

/** The lowest thing in a column — the brick or disc whose underside hangs nearest the paddle — and where. */
function lowestInColumn(
  world: World,
  discs: readonly BossDisc[],
  x: number,
): { reach: number; mark: Mark } | null {
  let reach = WALL;
  let found: Mark | null = null;
  for (const brick of world.bricks) {
    if (brick.dead || Math.abs(brick.x - x) > brick.w / 2) continue;
    const bottom = brick.y + brick.h / 2;
    if (bottom > reach) {
      reach = bottom;
      found = { brick, disc: null, x: brick.x, y: brick.y };
    }
  }
  for (const disc of discs) {
    if (Math.abs(disc.x - x) > disc.radius) continue;
    const bottom = disc.y + disc.radius;
    if (bottom > reach) {
      reach = bottom;
      found = { brick: null, disc, x: disc.x, y: disc.y };
    }
  }
  return found ? { reach, mark: found } : null;
}

/** The mark nearest to a point, within `reach`. */
function nearestMark(all: readonly Mark[], x: number, y: number, reach: number): Mark | null {
  let best = reach;
  let found: Mark | null = null;
  for (const mark of all) {
    const d = Math.hypot(mark.x - x, mark.y - y);
    if (d <= best) {
      best = d;
      found = mark;
    }
  }
  return found;
}

const distanceFrom =
  (x: number, y: number) =>
  (mark: Mark): number =>
    Math.hypot(mark.x - x, mark.y - y);

/** Clears enemy falling shots within `radius` of `(x, y)`, leaving stolen player balls alone. */
function clearBulletsInCircle(world: World, x: number, y: number, radius: number): void {
  for (const bullet of world.bullets) {
    if (bullet.dead || bullet.vy <= 0 || bullet.stolen) continue;
    if (Math.hypot(bullet.x - x, bullet.y - y) <= radius + bullet.r) {
      bullet.dead = true;
      world.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
    }
  }
}

// ───────────────────────────── landing ─────────────────────────────

/**
 * One hit of a cast lands on a brick or a disc of hers. Returns whether it struck: past the
 * cast's cap, or as one of the hits she turns away on herself, it is only a light going out.
 */
export function landCompanionHit(
  world: World,
  cast: CompanionCast,
  mark: Mark,
  x: number,
  y: number,
): boolean {
  if (cast.landed >= cast.cap) return false;
  cast.landed++;
  const { brick, disc } = mark;
  const standing = disc !== null || (brick !== null && !brick.dead);
  if ((cast.self && SELF_FACTOR < 1 && cast.landed % 2 === 0) || !standing) {
    world.events.emit('bulletPop', { x, y, blocked: false });
    return false;
  }
  const s = world.live;
  const crit = world.rng.chance(s.critChance);
  const power = basePower(world) * cast.power * s.companionPowerMult * (crit ? s.critMult : 1);
  if (brick) applyDamage(world, brick, power, makeCtx(x, y, power, 'secondary', { crit }));
  else if (disc) world.strikeCharacterDisc(disc, power, 0, 1, x, y, crit);
  world.companionHits++;
  return true;
}

/** The bookkeeping a cast opens with: whose, which of her skills, how hard, and whether it is her it will be landing on. */
function openCast(world: World, id: string, bonus: number): CompanionCast {
  const companion = COMPANION_MAP[id];
  const skill = carriedSkill(world, id);
  return {
    id,
    kind: skill.kind,
    color: companion?.def.color ?? 0xffffff,
    boosted: bonus > 0,
    self: world.character?.def.id === id,
    cap: castHits(skill, bonus),
    power: skill.power,
    landed: 0,
  };
}

/** Where a companion's lights leave from: just over the middle of the paddle. */
function muzzle(world: World): { x: number; y: number } {
  return { x: world.paddle.x, y: world.paddle.y - PADDLE_H / 2 - 10 };
}

/** A light's look: its painter's key, its colour and its size. */
interface Look {
  visual: string;
  tint: number;
  r: number;
}

/** Puts one light on its way from `from` towards a mark, or towards a place. */
function launch(
  world: World,
  cast: CompanionCast,
  from: { x: number; y: number },
  target: { brick: Brick | null; disc: BossDisc | null; place: { x: number; y: number } | null },
  look: Look,
  armed: boolean,
): CompanionShot {
  const shot: CompanionShot = {
    id: allocId(),
    x: from.x,
    y: from.y,
    vx: 0,
    vy: -SHOT_SPEED,
    r: look.r,
    dead: false,
    visual: look.visual,
    tint: look.tint,
    speed: SHOT_SPEED,
    ttl: SHOT_TTL,
    brick: target.brick,
    disc: target.disc?.key ?? null,
    place: target.place,
    armed,
    cast,
  };
  world.companionShots.push(shot);
  return shot;
}

// ───────────────────────────── the casts ─────────────────────────────

/** Default seek fallback: emits embers directly towards the lowest marks on the field. */
function castSeek(world: World, cast: CompanionCast): void {
  const all = marks(world);
  // The lowest first: what is about to reach the danger line is what needs taking.
  all.sort((a, b) => b.y - a.y || a.x - b.x);
  const chosen = all.slice(0, cast.cap);
  const { y } = muzzle(world);
  chosen.forEach((mark, at) => {
    const spread = chosen.length === 1 ? 0 : (at / (chosen.length - 1) - 0.5) * 70;
    launch(
      world,
      cast,
      { x: world.paddle.x + spread, y },
      { brick: mark.brick, disc: mark.disc, place: null },
      { visual: 'foxfire', tint: cast.color, r: 6 },
      true,
    );
  });
}

/** 灼华's hanging lanterns: azure foxfires hung in an arc overhead for a beat, then dashing one by one to the lowest marks. */
function castLanterns(world: World, cast: CompanionCast): void {
  const all = marks(world);
  all.sort((a, b) => b.y - a.y || a.x - b.x);
  const chosen = all.slice(0, cast.cap);
  const { y } = muzzle(world);
  chosen.forEach((mark, at) => {
    const norm = chosen.length === 1 ? 0 : at / (chosen.length - 1) - 0.5;
    const x = clamp(world.paddle.x + norm * 110, WALL + 18, ARENA_W - WALL - 18);
    const arcY = y - 22 - (1 - 4 * norm * norm) * 18;
    const shot = launch(
      world,
      cast,
      { x, y: arcY },
      { brick: mark.brick, disc: mark.disc, place: null },
      { visual: 'foxfire', tint: cast.color, r: 7 },
      true,
    );
    shot.vx = 0;
    shot.vy = -24;
    shot.speed = 140;
    shot.accel = 1800;
    shot.top = 720;
    shot.hold = 0.24 + at * 0.055;
    shot.ttl = 3.0;
  });
}

/** 薇斯珀's lamp in one burst: a fan of lights up from where the paddle stands, each stopping at what it meets. */
function castFan(world: World, cast: CompanionCast): void {
  const discs = world.strikableDiscs();
  const from = muzzle(world);
  for (let at = 0; at < cast.cap; at++) {
    const off = cast.cap === 1 ? 0 : (at / (cast.cap - 1) - 0.5) * FAN_SPREAD;
    const dx = Math.sin(off);
    const dy = -Math.cos(off);
    const length = (from.y - WALL - 4) / Math.cos(off);
    const met = firstAlong(world, discs, from.x, from.y, dx, dy, length);
    const t = met?.t ?? length;
    launch(
      world,
      cast,
      from,
      {
        brick: met?.mark.brick ?? null,
        disc: met?.mark.disc ?? null,
        place: { x: from.x + dx * t, y: from.y + dy * t },
      },
      { visual: 'star', tint: cast.color, r: 6 },
      met != null,
    );
  }
}

/** 绯樱's core light: one heavy light up the paddle's column, bursting where it lands into petals that each find a neighbour. */
function castBurst(world: World, cast: CompanionCast): void {
  const s = world.live;
  const blast = 70 * s.companionRangeMult;
  const petalReach = PETAL_REACH * s.companionRangeMult;
  const discs = world.strikableDiscs();
  const from = muzzle(world);
  const length = from.y - WALL - 4;
  const met = firstAlong(world, discs, from.x, from.y, 0, -1, length);
  const place = { x: from.x, y: from.y - (met?.t ?? length) };
  const orb = launch(
    world,
    cast,
    from,
    { brick: null, disc: null, place },
    { visual: 'orb', tint: cast.color, r: 12 },
    false,
  );
  orb.onArrive = () => {
    world.events.emit('explode', { x: place.x, y: place.y, radius: blast, color: cast.color, kind: 'normal' });
    clearBulletsInCircle(world, place.x, place.y, blast);
    if (met) landCompanionHit(world, cast, met.mark, place.x, place.y);
    // The petals: neighbours of the burst, nearest first, the thing just struck left out.
    const near = marks(world)
      .filter((mark) => mark !== met?.mark && distanceFrom(place.x, place.y)(mark) <= petalReach)
      .sort((a, b) => distanceFrom(place.x, place.y)(a) - distanceFrom(place.x, place.y)(b));
    for (const mark of near.slice(0, cast.cap - 1)) {
      launch(
        world,
        cast,
        place,
        { brick: mark.brick, disc: mark.disc, place: null },
        { visual: 'mote', tint: cast.color, r: 5 },
        true,
      );
    }
  };
}

/** 诺瓦's chain: a column of cold light that follows the paddle, striking down itself every beat and taking the shots it crosses. */
function castBeam(world: World, cast: CompanionCast): void {
  world.companionBeam = { left: cast.cap * BEAM_TICK, whole: cast.cap * BEAM_TICK, tick: 0, cast };
}

/** How far from the walls and the paddle a landing is laid. */
const LANDING_MARGIN = 90;

/**
 * A cast thrown as one heavy thing that goes off where it lands (`castLanding`): how it looks on
 * the wing, how far the burst reaches either side of its landing (world units, before
 * `companionRangeMult`), what kind of blast it opens, and what share of one strike the wave wears
 * off everything standing in it — the explosion's own splash share, never counted among the cast's
 * hits.
 */
interface Landing {
  visual: string;
  r: number;
  /** The colour it flies and bursts in; null is her own (`cast.color`). */
  tint: number | null;
  burst: number;
  splash: number;
  kind: ExplosionKind;
  /**
   * Thrown slow, hung off the paddle for a beat, then gathering to a plunge — where a cast
   * without one flies its course at one speed.
   */
  gather?: { hold: number; drift: number; speed: number; accel: number; top: number; ttl: number };
}

/** Apollo: one arrow, a wave a third of the field wide, half a strike of splash. */
const APOLLO: Landing = {
  visual: 'arrow',
  r: 11,
  tint: 0xb06bff,
  burst: ARENA_W / 3,
  splash: 0.5,
  kind: 'arrow',
};

/**
 * The great fireball, thrown up: her own ball at half its width — the paddle's ground is not the
 * sky she throws it across — hung off the paddle for the beat hers hangs off her, then gathering
 * to the plunge. Its wave is her own width (`INFERNO_BURST`, the one the field cannot stand clear
 * of), and for that it wears the lighter: two fifths of a strike of splash, where Apollo's narrower
 * wave wears half.
 */
const FIREBALL: Landing = {
  visual: 'inferno',
  r: INFERNO_RADIUS / 2,
  tint: null,
  burst: INFERNO_BURST,
  splash: 0.4,
  kind: 'inferno',
  gather: { hold: 0.45, drift: 14, speed: 180, accel: 700, top: 560, ttl: 3.0 },
};

/**
 * 伊卡洛斯's Apollo and 卡奥斯's great fireball, turned round for the player's side — `Landing`
 * tells the two apart. One heavy thing that goes first for whatever of hers is standing — the boss
 * herself, then the wall of bricks — and, with neither on the field, for the crowded sky. It
 * bursts where it lands in a wave, wearing a share of a strike of splash off everything standing
 * in it (not counted as hits), sweeping every falling shot of hers about it; the mark and a
 * neighbour are struck besides, in the same order the landing was chosen (hers, then the wall),
 * and the clearing itself is the rest of the cast, not counted as hits.
 *
 * What the fireball does not do here is what her own does on the paddle (`World.burstBall`): a
 * wave thrown for the player never takes his balls.
 */
function castLanding(world: World, cast: CompanionCast, profile: Landing): void {
  const s = world.live;
  const burst = profile.burst * s.companionRangeMult;
  const all = marks(world);
  // The same order the cast strikes in: what of hers stands, then the wall, and only with
  // neither does the falling sky choose the landing.
  const standing = all.filter((mark) => mark.disc !== null);
  const wall = all.filter((mark) => mark.brick !== null);
  const falling = world.bullets.filter((shot) => !shot.dead && shot.vy > 0 && !shot.stolen);
  // The landing's worth is how much of the same kind stands about it; the lowest of equal worth
  // wins, so a tie goes to what is nearest the paddle.
  const density = (pool: readonly Mark[], x: number, y: number): number => {
    let value = 0;
    for (const mark of pool) {
      if (Math.hypot(mark.x - x, mark.y - y) <= burst) value++;
    }
    return value * 10_000 - y;
  };
  const spots: { x: number; y: number }[] = [];
  let worth: (x: number, y: number) => number;
  if (standing.length > 0) {
    for (const mark of standing) spots.push({ x: mark.x, y: mark.y });
    worth = (x, y) => density(standing, x, y);
  } else if (wall.length > 0) {
    for (const mark of wall) spots.push({ x: mark.x, y: mark.y });
    worth = (x, y) => density(wall, x, y);
  } else if (falling.length > 0) {
    for (const shot of falling) spots.push({ x: shot.x, y: shot.y });
    worth = (x, y) => {
      let value = 0;
      for (const shot of falling) {
        if (Math.hypot(shot.x - x, shot.y - y) <= burst) value++;
      }
      return value * 10_000 - y;
    };
  } else return;
  const ceiling = PADDLE_Y - LANDING_MARGIN;
  let landing = { x: ARENA_W / 2, y: ceiling };
  let best = -1;
  for (const spot of spots) {
    const x = clamp(spot.x, WALL + 70, ARENA_W - WALL - 70);
    const y = clamp(spot.y, WALL + 60, ceiling);
    const value = worth(x, y);
    if (value > best) {
      best = value;
      landing = { x, y };
    }
  }
  const tint = profile.tint ?? cast.color;
  const from = muzzle(world);
  // A gathered thing is a wide thing, and it hangs where it was born: clear above the paddle,
  // not sunk into it for the beat it gathers.
  if (profile.gather) from.y -= profile.r;
  const shot = launch(
    world,
    cast,
    from,
    { brick: null, disc: null, place: landing },
    { visual: profile.visual, tint, r: profile.r },
    false,
  );
  const gather = profile.gather;
  if (gather) {
    // Hung off the paddle for a beat, drifting up all the while, before it gathers to the plunge.
    shot.vx = 0;
    shot.vy = -gather.drift;
    shot.speed = gather.speed;
    shot.accel = gather.accel;
    shot.top = gather.top;
    shot.hold = gather.hold;
    shot.ttl = gather.ttl;
  }
  shot.onArrive = () => {
    // The burst strikes, too: everything standing in the wave wears its share of a strike of
    // splash, the explosion's own — the two strikes picked below stay the cast's counted hits,
    // and the splash is never booked among them.
    explode(
      world,
      landing.x,
      landing.y,
      burst,
      basePower(world) * cast.power * s.companionPowerMult * profile.splash,
      tint,
      profile.kind,
    );
    // The sky about the landing is emptied of her shots — the whole point of the cast, and not
    // counted among its hits. Stolen balls are the player's own, and are left alone.
    clearBulletsInCircle(world, landing.x, landing.y, burst);
    // The mark and its neighbour: two strikes besides the clearing, wherever something stands —
    // hers first and the wall after, the same rule the landing was chosen by.
    const now = marks(world);
    const near = (pool: readonly Mark[]): Mark[] =>
      pool
        .filter((mark) => distanceFrom(landing.x, landing.y)(mark) <= burst)
        .sort((a, b) => distanceFrom(landing.x, landing.y)(a) - distanceFrom(landing.x, landing.y)(b));
    const struck = [
      ...near(now.filter((mark) => mark.disc !== null)),
      ...near(now.filter((mark) => mark.brick !== null)),
    ];
    if (struck[0]) landCompanionHit(world, cast, struck[0], struck[0].x, struck[0].y);
    if (struck[1]) landCompanionHit(world, cast, struck[1], struck[1].x, struck[1].y);
  };
}

/**
 * 卡奥斯's chimera for the player's side: her hovering fireball, thrown up to where the sky is
 * thickest — the crowd of her falling shots first, for the embers are the point of the thing,
 * and where none gathers, the densest of what stands. It flies, hangs a beat, and blooms into a
 * patch of burning embers that sweeps the sky about it the whole time it burns and takes the
 * lowest thing standing in it every beat, up to the cast's cap.
 */
function castChimera(world: World, cast: CompanionCast): void {
  const radius = CHIMERA_RADIUS * world.live.companionRangeMult;
  const falling = world.bullets.filter((shot) => !shot.dead && shot.vy > 0 && !shot.stolen);
  const pool = falling.length > 0 ? null : marks(world);
  const spots: { x: number; y: number }[] = [];
  for (const shot of falling) spots.push({ x: shot.x, y: shot.y });
  if (pool) for (const mark of pool) spots.push({ x: mark.x, y: mark.y });
  const worth = (x: number, y: number): number => {
    let value = 0;
    if (falling.length > 0) {
      for (const shot of falling) {
        if (Math.hypot(shot.x - x, shot.y - y) <= radius) value++;
      }
    } else if (pool) {
      for (const mark of pool) {
        if (Math.hypot(mark.x - x, mark.y - y) <= radius) value++;
      }
    }
    return value * 10_000 - y;
  };
  const ceiling = PADDLE_Y - LANDING_MARGIN;
  let landing = { x: ARENA_W / 2, y: ceiling };
  let best = -1;
  for (const spot of spots) {
    const x = clamp(spot.x, WALL + 70, ARENA_W - WALL - 70);
    const y = clamp(spot.y, WALL + 60, ceiling);
    const value = worth(x, y);
    if (value > best) {
      best = value;
      landing = { x, y };
    }
  }
  const shot = launch(
    world,
    cast,
    muzzle(world),
    { brick: null, disc: null, place: landing },
    { visual: 'inferno', tint: cast.color, r: INFERNO_RADIUS / 3 },
    false,
  );
  shot.onArrive = () => {
    world.companionChimeras.push({
      x: landing.x,
      y: landing.y,
      r: radius,
      t: CHIMERA_HOLD,
      dur: CHIMERA_HOLD,
      fuse: CHIMERA_FUSE,
      tick: CHIMERA_TICK,
      struck: 0,
      cast,
    });
    world.events.emit('chimera', { kind: 'bloom', x: landing.x, y: landing.y, r: radius, color: cast.color });
  };
}

/** 苏棠's garden: marks told of across the field where it is densest, each opening a beat after the one before. */
function castBloom(world: World, cast: CompanionCast): void {
  const s = world.live;
  const neighbours = BLOOM_NEIGHBOURS * s.companionRangeMult;
  const spacing = BLOOM_SPACING * s.companionRangeMult;
  const radius = BLOOM_RADIUS * s.companionRangeMult;
  const all = marks(world);
  // Densest first: how much stands within a bloom's reach of a mark, and lower before higher.
  const density = (mark: Mark): number => {
    let around = 0;
    for (const other of all)
      if (other !== mark && distanceFrom(mark.x, mark.y)(other) <= neighbours) around++;
    return around * 10_000 + mark.y;
  };
  // Each mark a stride from the last, so the garden spreads and never heaps.
  const laid: Mark[] = [];
  for (const mark of [...all].sort((a, b) => density(b) - density(a))) {
    if (laid.length >= Math.ceil(cast.cap / 2)) break;
    if (laid.some((one) => distanceFrom(one.x, one.y)(mark) < spacing)) continue;
    laid.push(mark);
  }
  laid.forEach((mark, at) => {
    const wait = BLOOM_WAIT + at * BLOOM_STEP;
    const where = { x: mark.x, y: mark.y };
    world.tell(where.x, where.y, wait, cast.color, () => {
      if (world.state !== 'playing') return;
      world.events.emit('explode', {
        x: where.x,
        y: where.y,
        radius,
        color: cast.color,
        kind: 'normal',
      });
      clearBulletsInCircle(world, where.x, where.y, radius);
      // Scatter five decorative petal motes outward like the boss's bloom shower (armed: false, zero extra hits).
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2 + at * 0.4;
        const petal = launch(
          world,
          cast,
          where,
          {
            brick: null,
            disc: null,
            place: {
              x: where.x + Math.cos(angle) * radius,
              y: where.y + Math.sin(angle) * radius,
            },
          },
          { visual: 'mote', tint: cast.color, r: 4 },
          false,
        );
        petal.speed = 240;
        petal.ttl = 0.26;
      }
      // What was marked, if it still stands; then one brick beside it.
      landCompanionHit(world, cast, mark, where.x, where.y);
      const beside = all.find(
        (other) =>
          other.brick &&
          !other.brick.dead &&
          other !== mark &&
          distanceFrom(where.x, where.y)(other) <= radius,
      );
      if (beside) landCompanionHit(world, cast, beside, beside.x, beside.y);
    });
  });
}

/** Picks the target zone along the paddle's column of width `width`, snapping to the nearest target if the column is empty. */
function pickLaneTarget(world: World, fromX: number, width: number): { x: number; y: number } | null {
  const all = marks(world);
  if (all.length === 0) return null;
  const half = width / 2;
  const inLane = all.filter((mark) => Math.abs(mark.x - fromX) <= half);
  if (inLane.length > 0) {
    return {
      x: clamp(fromX, WALL + half, ARENA_W - WALL - half),
      y: inLane.reduce((low, mark) => Math.max(low, mark.y), -Infinity),
    };
  }
  const nearest = [...all].sort(
    (a, b) => Math.abs(a.x - fromX) - Math.abs(b.x - fromX) || b.y - a.y,
  )[0]!;
  return {
    x: clamp(nearest.x, WALL + half, ARENA_W - WALL - half),
    y: nearest.y,
  };
}

/**
 * Strikes across the lane `[x - width/2, x + width/2]` by stepping through targets from bottom
 * to top (piercing past front bricks into rear bricks and the boss), falling back to the nearest mark.
 */
function strikeLanePierce(
  world: World,
  cast: CompanionCast,
  x: number,
  y: number,
  width: number,
  stepIndex: number,
): boolean {
  const all = marks(world);
  if (all.length === 0) return false;
  const half = width / 2;
  const inLane = all
    .filter((mark) => Math.abs(mark.x - x) <= half)
    .sort((a, b) => b.y - a.y || Math.abs(a.x - x) - Math.abs(b.x - x));
  const target =
    inLane.length > 0
      ? inLane[stepIndex % inLane.length]!
      : all.sort((a, b) => distanceFrom(x, y)(a) - distanceFrom(x, y)(b))[0]!;
  landCompanionHit(world, cast, target, target.x, target.y);
  return true;
}

/** 妮姆芙's Paradise Song: a green cone of light poured up from the paddle to a patch on the field, striking on the beat. */
function castSong(world: World, cast: CompanionCast): void {
  const width = SONG_WIDTH * world.live.companionRangeMult;
  const from = muzzle(world);
  const target = pickLaneTarget(world, from.x, width);
  if (!target) return;
  world.companionSongs.push({
    fromX: from.x,
    fromY: from.y,
    toX: target.x,
    toY: target.y,
    width,
    age: 0,
    travel: SONG_TRAVEL,
    span: cast.cap * SONG_TICK + SONG_FADE,
    every: SONG_TICK,
    next: 0,
    beats: 0,
    cast,
  });
}

/** 阿斯特蕾亚's Super-Vibrating Photon Sword: a blue-white great sword thrusting up from below into the field. */
function castPlunge(world: World, cast: CompanionCast): void {
  const s = world.live;
  const width = PLUNGE_WIDTH * s.companionRangeMult;
  const from = muzzle(world);
  const target = pickLaneTarget(world, from.x, width);
  if (!target) return;
  world.companionPlunges.push({
    x: target.x,
    y: target.y,
    width,
    blade: PLUNGE_BLADE * s.companionRangeMult,
    color: PLUNGE_COLOR,
    age: 0,
    travel: PLUNGE_TRAVEL,
    span: cast.cap * PLUNGE_TICK + PLUNGE_FADE,
    every: PLUNGE_TICK,
    next: 0,
    beats: 0,
    landed: false,
    cast,
  });
}

/** How far back 日和's clock turns for the player: the shield returns to what it stood this many seconds ago. */
export const REWIND_SPAN = 6;

/**
 * What one turn of her clock would give back just now: the shield as it stood `span` seconds ago
 * against what stands at the moment — never more than `cap` points, and never past the shield's
 * own top. Nothing lost in its reach, or all of it given back since, and it is nothing.
 */
export function rewindGain(world: World, cap: number, span: number): number {
  const back = world.shieldAgo(span) - world.hp;
  return Math.max(0, Math.min(cap, back, world.maxHp - world.hp));
}

/**
 * 日和's clock, turned round for the player's side: what her own does for her — what was worn a
 * breath ago stands again — done for the shield. A cast inside a window turns the clock further
 * back as well as giving more back. Nothing flies and nothing is struck: the turn is the cast.
 */
function castRewind(world: World, cast: CompanionCast, bonus: number): void {
  const span = REWIND_SPAN * (1 + bonus);
  const gained = rewindGain(world, cast.cap, span);
  if (gained <= 0) return;
  const from = world.hp;
  world.restoreShield(gained);
  world.events.emit('rewind', {
    x: world.paddle.x,
    y: world.paddle.y - PADDLE_H / 2,
    from,
    to: world.hp,
    gained,
    color: cast.color,
    soft: true,
  });
}

/**
 * 日和's ward for the player's side — and, laid the same way, 伊卡洛斯's Aegis: the defence of
 * her own fight turned for the player. No longer a box about the paddle — the paddle blocks what
 * meets it already — the wall stands across the paddle's whole line (`World` takes shots at it),
 * and every blow the player would take while it holds is taken by a face instead
 * (`World.damagePlayer`). Gone with its last face or its time.
 */
function castWard(world: World, cast: CompanionCast): void {
  const look = cast.kind === 'aegis' ? 'hexa' : 'clock';
  world.playerWard = { t: WARD_HOLD, dur: WARD_HOLD, faces: cast.cap, max: cast.cap, gone: [], look };
  world.events.emit('ward', {
    kind: 'raise',
    x: world.paddle.x,
    y: world.paddle.y - PADDLE_H / 2,
    faces: cast.cap,
    side: 'player',
    look,
  });
}

/**
 * 日和's lightning for the player's side: lanes told of where the most of what stands lies — the
 * densest first, each of the rest on what the ones before left — and struck out of the sky, as
 * many bolts down a lane as the cast has to share. A field gathered narrower than three lanes
 * takes them about its middle instead, the way her own volley is laid.
 */
function castBolt(world: World, cast: CompanionCast): void {
  const all = marks(world);
  if (all.length === 0 || cast.cap <= 0) return;
  const width = BOLT_WIDTH * world.live.companionRangeMult;
  const half = width / 2;
  let lanes: number[] = [];
  let left = all;
  while (lanes.length < BOLT_LANES) {
    let best: number | null = null;
    let most = 0;
    for (const mark of left) {
      const count = left.filter((one) => Math.abs(one.x - mark.x) <= half).length;
      if (count > most) {
        most = count;
        best = mark.x;
      }
    }
    if (best === null) break;
    lanes.push(best);
    const lane = best;
    left = left.filter((mark) => Math.abs(mark.x - lane) > half);
  }
  if (lanes.length < BOLT_LANES) lanes = lanesAbout(lanes[0] ?? all[0]!.x, BOLT_LANES, BOLT_SPACING);
  const bolts: CompanionBolt[] = lanes.map((x) => ({
    x: clamp(x, WALL + half, ARENA_W - WALL - half),
    width,
    left: BOLT_TELL,
    whole: BOLT_TELL,
    count: 0,
    cast,
  }));
  for (let dealt = 0; dealt < cast.cap; dealt++) bolts[dealt % bolts.length]!.count++;
  world.companionBolts.push(...bolts.filter((bolt) => bolt.count > 0));
}

/**
 * One bolt comes down its lane: the lane is swept of what was falling in it as far as the bolt
 * reached, and what stands highest in it takes the bolt — the next below it the next time, where
 * the first has given way.
 */
function fireBolt(world: World, bolt: CompanionBolt): void {
  const half = bolt.width / 2;
  const highest = marks(world)
    .filter((mark) => Math.abs(mark.x - bolt.x) <= half)
    .sort((a, b) => a.y - b.y || Math.abs(a.x - bolt.x) - Math.abs(b.x - bolt.x))[0];
  // A lane with nothing standing in it is struck to the paddle's ground: nothing to hit, and the
  // whole of it swept.
  const reach = highest ? highest.y : world.paddle.y - PADDLE_H;
  for (const bullet of world.bullets) {
    if (bullet.dead || bullet.vy <= 0 || bullet.stolen) continue;
    if (Math.abs(bullet.x - bolt.x) <= half + bullet.r && bullet.y <= reach + bullet.r) {
      bullet.dead = true;
      world.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
    }
  }
  world.events.emit('bolt', { x0: bolt.x, y0: BOLT_SKY, x1: bolt.x, y1: reach, color: bolt.cast.color });
  if (highest) landCompanionHit(world, bolt.cast, highest, highest.x, highest.y);
}

/**
 * 妮姆芙's domain for the player's side: the interference she worked on the player's own shots in
 * her fight, opened on the enemy's instead. A band stands across the lower field, and takes at
 * once what has already come under it; while it stands it takes each shot as it comes under — as
 * many as the cast has hits for, no more. A shot made of one of the player's stolen balls is left
 * alone, as every cast leaves it: the ball is the paddle's to take back by the block.
 */
function castHack(world: World, cast: CompanionCast): void {
  world.companionHack = { t: HACK_HOLD, dur: HACK_HOLD, taken: 0, max: cast.cap, cast };
  world.events.emit('hack', { kind: 'open', x: ARENA_W / 2, y: HACK_Y, color: HACK_COLOR });
  takeUnder(world);
}

/**
 * The lowest thing standing in the column nearest `x`, for a light going back up one that stands
 * empty: the nearest column by distance alone, for the light has the whole field to cross — and
 * the lowest in it, as any of them goes.
 */
function nearestColumn(world: World, x: number): Mark | null {
  let best = Infinity;
  let found: Mark | null = null;
  for (const mark of marks(world)) {
    const off = Math.abs(mark.x - x) - mark.y / 1e6;
    if (off < best) {
      best = off;
      found = mark;
    }
  }
  return found;
}

/**
 * One shot of theirs, rewritten where it flew: the same chip of signal, in the cast's green,
 * hanging a breath where it stopped — the rewrite — then dashing back up at the field. It goes
 * to the lowest thing standing in its own column, the first it would meet going back; where its
 * column stands empty, to the lowest in the column nearest it; and where nothing stands at all,
 * it is only a light going out at the top — one that sweeps what it passes on the way, as any of
 * the player's lights does.
 */
function rewriteShot(world: World, cast: CompanionCast, bullet: Bullet): void {
  const mark =
    lowestInColumn(world, world.strikableDiscs(), bullet.x)?.mark ?? nearestColumn(world, bullet.x);
  const shot = launch(
    world,
    cast,
    { x: bullet.x, y: bullet.y },
    mark
      ? { brick: mark.brick, disc: mark.disc, place: null }
      : { brick: null, disc: null, place: { x: bullet.x, y: WALL + 14 } },
    { visual: 'bit', tint: HACK_COLOR, r: Math.max(6, bullet.r) },
    mark !== null,
  );
  shot.hold = HACK_GLITCH;
  shot.vy = 0;
  shot.speed = 300;
  shot.accel = 1500;
  shot.top = 640;
}

/**
 * Every shot of theirs under the domain's line that is not on its way up is taken, until the cast
 * has no more to give: the last one taken spends the domain.
 */
function takeUnder(world: World): void {
  const hack = world.companionHack;
  if (!hack) return;
  for (const bullet of world.bullets) {
    if (bullet.dead || bullet.stolen || bullet.vy < 0 || bullet.y < HACK_Y) continue;
    hack.taken++;
    bullet.dead = true;
    rewriteShot(world, hack.cast, bullet);
    world.events.emit('hack', { kind: 'take', x: bullet.x, y: bullet.y, color: HACK_COLOR });
    if (hack.taken >= hack.max) {
      closeHack(world);
      return;
    }
  }
}

function closeHack(world: World): void {
  world.companionHack = null;
  world.events.emit('hack', { kind: 'close', x: ARENA_W / 2, y: HACK_Y, color: HACK_COLOR });
}

/** Throws the companion's cast — whichever of her skills she is carried with. The clock has been paid and the rotation moved on; this is only what flies. */
export function castCompanionSkill(world: World, id: string, bonus: number): CompanionCast {
  const cast = openCast(world, id, bonus);
  const kind = cast.kind;
  if (kind === 'fan') castFan(world, cast);
  else if (kind === 'lanterns') castLanterns(world, cast);
  else if (kind === 'burst') castBurst(world, cast);
  else if (kind === 'beam') castBeam(world, cast);
  else if (kind === 'bloom') castBloom(world, cast);
  else if (kind === 'arrow') castLanding(world, cast, APOLLO);
  else if (kind === 'inferno') castLanding(world, cast, FIREBALL);
  else if (kind === 'rewind') castRewind(world, cast, bonus);
  else if (kind === 'ward' || kind === 'aegis') castWard(world, cast);
  else if (kind === 'bolt') castBolt(world, cast);
  else if (kind === 'hack') castHack(world, cast);
  else if (kind === 'chimera') castChimera(world, cast);
  else if (kind === 'song') castSong(world, cast);
  else if (kind === 'plunge') castPlunge(world, cast);
  else castSeek(world, cast);
  return cast;
}

// ───────────────────────────── in flight ─────────────────────────────

/**
 * Flies every light one step nearer its mark and lands it there. A light whose brick has been
 * broken or whose disc torn off under it looks for another near by; with none, it goes out.
 */
export function stepCompanionShots(world: World, dt: number): void {
  const shots = world.companionShots;
  if (shots.length === 0) return;
  const discs = world.strikableDiscs();
  let keep = 0;
  for (const shot of shots) {
    if (shot.dead) continue;
    if (shot.hold !== undefined && shot.hold > 0) {
      shot.hold -= dt;
      shot.y += shot.vy * dt;
      clearBulletsInCircle(world, shot.x, shot.y, shot.r);
      shots[keep++] = shot;
      continue;
    }
    if (shot.accel !== undefined && shot.top !== undefined) {
      shot.speed = Math.min(shot.top, shot.speed + shot.accel * dt);
    }
    shot.ttl -= dt;
    let brick = shot.brick && !shot.brick.dead ? shot.brick : null;
    let disc = shot.disc === null ? null : (discs.find((each) => each.key === shot.disc) ?? null);
    if ((shot.brick !== null && brick === null) || (shot.disc !== null && disc === null)) {
      // The mark is gone: the nearest other thing within reach takes it, or the light goes out.
      const next = nearestMark(marks(world), shot.x, shot.y, RETARGET_REACH);
      if (!next) {
        shot.dead = true;
        world.events.emit('bulletPop', { x: shot.x, y: shot.y, blocked: false });
        continue;
      }
      shot.brick = brick = next.brick;
      disc = next.disc;
      shot.disc = disc?.key ?? null;
      shot.place = null;
    }
    const tx = shot.place?.x ?? brick?.x ?? disc?.x;
    const ty = shot.place?.y ?? brick?.y ?? disc?.y;
    if (tx === undefined || ty === undefined) continue;
    const dx = tx - shot.x;
    const dy = ty - shot.y;
    const dist = Math.hypot(dx, dy);
    const step = shot.speed * dt;
    // It lands on the near face of what it meets, not its middle.
    const touch = brick
      ? Math.max(4, Math.min(brick.w, brick.h) / 2 - 2)
      : disc
        ? Math.max(4, disc.radius - 4)
        : 2;
    if (dist <= step + touch) {
      shot.x = tx;
      shot.y = ty;
      shot.dead = true;
      clearBulletsInCircle(world, tx, ty, shot.r);
      if (shot.armed && (brick || disc))
        landCompanionHit(world, shot.cast, { brick, disc, x: tx, y: ty }, tx, ty);
      if (shot.onArrive) shot.onArrive();
      continue;
    }
    shot.vx = (dx / dist) * shot.speed;
    shot.vy = (dy / dist) * shot.speed;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    clearBulletsInCircle(world, shot.x, shot.y, shot.r);
    if (shot.ttl <= 0) {
      shot.dead = true;
      world.events.emit('bulletPop', { x: shot.x, y: shot.y, blocked: false });
      continue;
    }
    shots[keep++] = shot;
  }
  shots.length = keep;
}

/** The beam's step: it follows the paddle, takes the shots it crosses, and strikes down itself a beat at a time. */
export function stepCompanionBeam(world: World, dt: number): void {
  const beam = world.companionBeam;
  if (!beam) return;
  const paddle = world.paddle;
  const x = paddle.x;
  for (const bullet of world.bullets) {
    if (bullet.dead || bullet.vy <= 0 || bullet.stolen) continue;
    if (bullet.y < paddle.y - PADDLE_H && Math.abs(bullet.x - x) < BEAM_WIDTH / 2 + bullet.r) {
      bullet.dead = true;
      world.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
    }
  }
  beam.tick -= dt;
  if (beam.tick <= 0) {
    beam.tick += BEAM_TICK;
    const discs = world.strikableDiscs();
    const low = lowestInColumn(world, discs, x);
    world.events.emit('laser', {
      x0: x,
      y0: paddle.y - PADDLE_H / 2,
      x1: x,
      y1: low?.reach ?? WALL,
      color: beam.cast.color,
    });
    if (low) landCompanionHit(world, beam.cast, low.mark, x, low.reach);
  }
  beam.left -= dt;
  if (beam.left <= 0) world.companionBeam = null;
}

/** Paradise Song's step: pours from the paddle to the field, clears enemy shots in its cone, and pulses on each beat until spent. */
export function stepCompanionSongs(world: World, dt: number): void {
  const songs = world.companionSongs;
  if (songs.length === 0) return;
  let keep = 0;
  for (const song of songs) {
    song.age += dt;
    const grown = clamp(song.age / song.travel, 0, 1);
    const reachX = song.fromX + (song.toX - song.fromX) * grown;
    const reachY = song.fromY + (song.toY - song.fromY) * grown;
    const tipW = 7 + (song.width - 7) * Math.pow(grown, 0.42);
    const spanY = song.fromY - reachY;
    if (spanY > 1) {
      for (const bullet of world.bullets) {
        if (bullet.dead || bullet.vy <= 0 || bullet.stolen) continue;
        if (bullet.y < reachY - bullet.r || bullet.y > song.fromY + bullet.r) continue;
        const u = clamp((song.fromY - bullet.y) / spanY, 0, 1);
        const cx = song.fromX + (reachX - song.fromX) * u;
        const hw = (8 + (tipW - 8) * u) / 2;
        if (Math.abs(bullet.x - cx) <= hw + bullet.r) {
          bullet.dead = true;
          world.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
        }
      }
    }
    if (song.age >= song.travel && song.beats < song.cast.cap) {
      song.next -= dt;
      while (song.next <= 0 && song.beats < song.cast.cap) {
        song.next += song.every;
        song.beats++;
        if (strikeLanePierce(world, song.cast, song.toX, song.toY, song.width, 0)) {
          world.events.emit('song', {
            x: song.toX,
            y: song.toY,
            width: song.width,
            depth: SONG_DEPTH,
            blocked: true,
          });
        }
      }
    }
    if (song.age < song.travel + song.span) songs[keep++] = song;
  }
  songs.length = keep;
}

/** Super-Vibrating Photon Sword's step: thrusts through bricks and the boss to the top wall, clears enemy shots in its blade, and strikes on the beat. */
export function stepCompanionPlunges(world: World, dt: number): void {
  const plunges = world.companionPlunges;
  if (plunges.length === 0) return;
  const point = 110;
  let keep = 0;
  for (const plunge of plunges) {
    plunge.age += dt;
    const up = plunge.age >= plunge.travel ? 1 : easeInCubic(clamp(plunge.age / plunge.travel, 0, 1));
    const tipY = ARENA_H + point - (ARENA_H + point - WALL) * up;
    for (const bullet of world.bullets) {
      if (bullet.dead || bullet.vy <= 0 || bullet.stolen) continue;
      if (
        bullet.y >= tipY - bullet.r &&
        bullet.y <= ARENA_H + bullet.r &&
        Math.abs(bullet.x - plunge.x) <= plunge.blade / 2 + bullet.r
      ) {
        bullet.dead = true;
        world.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
      }
    }
    if (plunge.age >= plunge.travel) {
      if (!plunge.landed) {
        plunge.landed = true;
        world.events.emit('plunge', {
          x: plunge.x,
          y: plunge.y,
          width: plunge.width,
          depth: PLUNGE_DEPTH,
          moment: 'fall',
          color: plunge.color,
        });
      }
      if (plunge.beats < plunge.cast.cap) {
        plunge.next -= dt;
        while (plunge.next <= 0 && plunge.beats < plunge.cast.cap) {
          plunge.next += plunge.every;
          const idx = plunge.beats;
          plunge.beats++;
          if (strikeLanePierce(world, plunge.cast, plunge.x, plunge.y, plunge.width, idx)) {
            world.events.emit('plunge', {
              x: plunge.x,
              y: plunge.y,
              width: plunge.width,
              depth: PLUNGE_DEPTH,
              moment: 'beat',
              color: plunge.color,
            });
          }
        }
      }
    }
    if (plunge.age < plunge.travel + plunge.span) plunges[keep++] = plunge;
  }
  plunges.length = keep;
}

/**
 * Her lightning's step: every lane told of is struck when its telling is up, told again a beat
 * for the bolt still to come, and let go with its last.
 */
export function stepCompanionBolts(world: World, dt: number): void {
  const bolts = world.companionBolts;
  if (bolts.length === 0) return;
  let keep = 0;
  for (const bolt of bolts) {
    bolt.left -= dt;
    if (bolt.left <= 0) {
      fireBolt(world, bolt);
      bolt.count--;
      bolt.left = BOLT_STEP;
      bolt.whole = BOLT_STEP;
    }
    if (bolt.count > 0) bolts[keep++] = bolt;
  }
  bolts.length = keep;
}

/** Her ward's step: it holds its time where no blow spends it, and is let down without one. */
export function stepCompanionWard(world: World, dt: number): void {
  const ward = world.playerWard;
  if (!ward) return;
  ward.t -= dt;
  if (ward.t > 0) return;
  world.playerWard = null;
  world.events.emit('ward', {
    kind: 'fade',
    x: world.paddle.x,
    y: world.paddle.y - PADDLE_H / 2,
    faces: ward.faces,
    side: 'player',
    look: ward.look,
  });
}

/**
 * The domain's step: what has come under it since the last one is taken, and — where nothing
 * more does — it goes out with its time. It keeps its own clock through a time stop, as
 * everything the player owns does.
 */
export function stepCompanionHack(world: World, dt: number): void {
  const hack = world.companionHack;
  if (!hack) return;
  hack.t -= dt;
  takeUnder(world);
  if (world.companionHack === hack && hack.t <= 0) closeHack(world);
}

/**
 * Her chimera's step: the hang, then the burn — the sky about it swept every beat, and what
 * stands in the embers takes the beat's strike, the lowest first, until the cast has none left
 * to give or the embers go out.
 */
export function stepCompanionChimera(world: World, dt: number): void {
  const patches = world.companionChimeras;
  if (patches.length === 0) return;
  let keep = 0;
  for (const patch of patches) {
    if (patch.fuse > 0) {
      patch.fuse -= dt;
      patches[keep++] = patch;
      continue;
    }
    patch.t -= dt;
    patch.tick -= dt;
    if (patch.tick <= 0) {
      patch.tick = CHIMERA_TICK;
      // The sky about it is swept — the point of the thing, not counted among its hits.
      clearBulletsInCircle(world, patch.x, patch.y, patch.r);
      if (patch.struck < patch.cast.cap) {
        const mark = marks(world)
          .filter((one) => Math.hypot(one.x - patch.x, one.y - patch.y) <= patch.r)
          .sort((a, b) => b.y - a.y || Math.abs(a.x - patch.x) - Math.abs(b.x - patch.x))[0];
        if (mark) {
          patch.struck++;
          landCompanionHit(world, patch.cast, mark, mark.x, mark.y);
        }
      }
    }
    if (patch.t > 0) {
      patches[keep++] = patch;
    } else {
      world.events.emit('chimera', {
        kind: 'fade',
        x: patch.x,
        y: patch.y,
        r: patch.r,
        color: patch.cast.color,
      });
    }
  }
  patches.length = keep;
}
