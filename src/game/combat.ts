import { clamp } from '../core/math';
import {
  ARENA_H,
  ARENA_W,
  BASE_DMG,
  BREAKPOINT_MULT,
  COMBO_TIME,
  CHAIN_DECAY,
  LAST_STAND_BONUS,
  LAST_STAND_CAP,
  MARK_CROSS_MULT,
  MAX_BALLS,
  MAX_HOLES,
  PADDLE_H,
  PLAGUE_RADIUS,
  PORTAL_CD,
  PORTAL_TRIPS,
  PRISM_DAMAGE,
  PRISM_RANGE,
  SCORE_BRICK_CAP,
  SPLIT_CHILD_GAP,
  SPLIT_CHILD_SHARE,
  SPLIT_CHILD_SIZE,
  SWARM_LAND_KEEP,
  WALL,
  WILDFIRE_RADIUS,
} from './config';
import {
  BOSS_HP,
  BRICK_HP,
  makeBall,
  makeBrick,
  paddleAlone,
  MIN_FREE_BALLS,
  type Ball,
  type Brick,
  type Hole,
} from './entities';
import { REACTIONS, type ReactionDef, type ReactionId } from './levels/definitions';
import type { BossDisc } from './character';
import { laserCount } from './upgrades/stats';
import type { World } from './world';

/**
 * Where damage came from.
 *
 * - `ball`: a direct ball hit. The only source that can crit, execute (Reaper) or trigger on-hit procs.
 * - `secondary`: procs — explosions, lightning, echoes, lasers, shrapnel. Builds combo, never re-triggers on-hit effects.
 * - `dot`: burn / corrosion ticks.
 * - `area`: lingering zones (black holes, fire pools, auras). Does not build combo.
 */
export type DamageSource = 'ball' | 'secondary' | 'dot' | 'area';

export interface DamageCtx {
  x: number;
  y: number;
  /** Attack power behind the damage — what the procs it triggers scale from. */
  power: number;
  source: DamageSource;
  ball: Ball | null;
  crit: boolean;
  /** True when the damage came from an explosion. Gates Chain Reaction. */
  explosion: boolean;
  /**
   * Chain Reaction hop depth: 0 for the blast that opens a chain, +1 per re-explosion it causes.
   * Each link lands `CHAIN_DECAY ** chain` of its base damage, so long chains taper out instead
   * of sweeping the field at full loudness.
   */
  chain?: number;
  /**
   * The corrosion share of a DoT tick's damage, when the tick carried one — the part the HUD
   * names with its own green number, since percentage damage is the one nobody can see land.
   */
  poison?: number;
}

export type ExplosionKind = 'normal' | 'nova' | 'ice' | 'hole' | 'summon' | 'brick' | 'arrow' | 'inferno';

export const DOT_PERIOD = 0.4;
export const BURN_TIME = 3;
export const FROST_TIME = 1.6;
export const POISON_TIME = 3;
/**
 * Boss targets take 10% of any wear-per-second a status carries — both lattice bricks (percentage
 * corrosion) and character parts (every DoT, whose blow-unit dwarfs a brick's HP pool). One dial
 * for the whole "percentage effects melt bosses" family.
 */
export const BOSS_DOT_SCALE = 0.1;
/** Per-second corrosion cap as a multiple of attack power so endless scaling stays bound to builds. */
const POISON_POWER_CAP = 6;
/** Per-brick cooldown for elemental reactions, so they pop rhythmically instead of every single hit. */
const REACT_CD = 0.6;
const CHAIN_RANGE = 250;
/** Frozen (bricks) or chilled (her parts) targets take a third more from every blow. */
export const FROST_BONUS = 1.3;
/** Fire + lightning: radius and damage (as a fraction of attack power) of the Overload blast. */
const OVERLOAD_RADIUS = 80;
const OVERLOAD_DAMAGE = 0.45;

export const LASER_INTERVAL = 0.9;
export const LASER_DAMAGE = 0.6;
export const ORBITAL_INTERVAL = 4;
export const HOLE_TICK = 0.12;
export const POOL_TICK = 0.25;
export const SOLAR_PERIOD = 0.15;

/** A damage context for a strike that is no ball's: a proc, a protocol's, a companion's light. */
export const makeCtx = (
  x: number,
  y: number,
  power: number,
  source: DamageSource,
  patch: Partial<DamageCtx> = {},
): DamageCtx => ({
  x,
  y,
  power,
  source,
  ball: null,
  crit: false,
  explosion: false,
  ...patch,
});

/** Attack power shared by everything that is not a specific ball (lasers, procs after a DoT kill…). */
export function basePower(world: World): number {
  const s = world.live;
  let power = BASE_DMG * s.damageMult * world.level.damageMult * world.supplyPower;
  if (s.comboDamagePer10 > 0) power *= 1 + world.comboDamageBonus;
  if (world.odActive) power *= 2 * s.odDamageBonus;
  if (world.timeStop > 0) power *= 2;
  // 「背水协议」: hurt pays, capped so a nearly-empty shield is a bonus, not a payline.
  // 「绝境协议」: one shield left is the deepest cut — damage here, the meter in `gainEnergy`.
  if (s.lastStand > 0) {
    power *= 1 + Math.min(LAST_STAND_CAP, world.maxHp - world.hp) * LAST_STAND_BONUS * s.lastStand;
  }
  if (s.breakpoint && world.hp === 1) power *= BREAKPOINT_MULT;
  return power;
}

export function ballPower(world: World, ball: Ball): number {
  let power = basePower(world) * ball.mult;
  const merge = world.drive?.merge;
  if (merge?.host === ball) power *= 1.25 + merge.guests.length;
  if (ball.emp > 0) power *= 1 + world.live.empowerBonus;
  return power * (1 + ball.momentum);
}

// ───────────────────────────── damage pipeline ─────────────────────────────

/**
 * Applies damage to one brick and runs whatever follows: combo, energy, feedback events and —
 * if this blow was fatal — the brick's death procs (explosions, splits, shatters…).
 * Returns the damage actually dealt (clamped to remaining HP).
 */
export function applyDamage(world: World, brick: Brick, amount: number, ctx: DamageCtx): number {
  if (brick.dead || !(amount > 0) || !Number.isFinite(amount)) return 0;
  const s = world.live;

  let dmg = amount;
  let execute = false;
  if (
    ctx.source === 'ball' &&
    s.reaperRatio > 0 &&
    brick.bossRole !== 'core' &&
    brick.hp <= brick.maxHp * s.reaperRatio
  ) {
    dmg = brick.hp;
    execute = true;
  }
  if (brick.frostT > 0) dmg *= FROST_BONUS;
  // 「弱点标线」: the marked row takes more of everything — every source reads this funnel.
  // 「精准标记」pins the freshest break's column under the same bonus, and the crossing ×1.5 more.
  if (!brick.boss) {
    const marked = world.markedRow === brick.row;
    const pinned = world.markedCol === brick.col;
    // The crossing reads the row at full share and the ×1.5 as the pin's own value there;
    // the pin's half-share is for the column's spread outside the row.
    if (marked && pinned) dmg *= world.markMult * MARK_CROSS_MULT;
    else if (marked) dmg *= world.markMult;
    else if (pinned) dmg *= world.pinMult;
  }

  // 「护盾发生器」: a generator's neighbours clang blows off while charges last — the hit is
  // spent, no damage and no ailment. Burns and corrosion tick straight through (they are ticks,
  // not blows), so the status schools are the way in; felling the generator pops the aura.
  if (brick.shield > 0 && ctx.source !== 'dot') {
    brick.shield--;
    brick.flash = 1;
    world.events.emit('shieldHit', { x: ctx.x, y: ctx.y, brick });
    return 0;
  }

  // The swarm's landing hold: a brick the feed has just poured in keeps part of its hit points
  // until it has stood on the field a moment (`SWARM_LAND_HOLD`), whatever the source. A blow
  // that would cross the line takes it to the line and no further; one that lands on the line
  // takes nothing, and so leaves no hit to show.
  const held = brick.freshT !== undefined && brick.freshT > world.time;
  if (held) dmg = Math.min(dmg, Math.max(0, brick.hp - Math.max(1, brick.maxHp * SWARM_LAND_KEEP)));
  const buildsCombo = ctx.source === 'ball' || ctx.source === 'secondary';
  if (held && dmg <= 0) {
    if (buildsCombo && world.combo > 0) world.comboTimer = COMBO_TIME;
    return 0;
  }

  const dealt = Math.min(brick.hp, dmg);
  brick.hp -= dmg;
  brick.cloaked = false;
  brick.flash = 1;
  brick.scale = Math.min(1.35, brick.scale + 0.16);

  world.totalDamage += dealt;
  world.countDealt(ctx.source, dealt);
  // Score counts the damage a brick is worth and shrinks the rest, so it grows with what was
  // cleared rather than with the raw HP numbers of deep levels (`SCORE_BRICK_CAP`).
  const worth = SCORE_BRICK_CAP * (brick.bossRole ? BOSS_HP[brick.bossRole] : BRICK_HP[brick.type]);
  const points = brick.maxHp > worth ? (dealt * worth) / brick.maxHp : dealt;
  world.run.score +=
    points * (1 + world.combo * 0.01) * (1 + world.level.index * 0.25) * world.diff.scoreMult;
  if (buildsCombo) world.addCombo();

  world.events.emit('hit', {
    x: ctx.x,
    y: ctx.y,
    dmg: dealt,
    crit: ctx.crit,
    execute,
    source: ctx.source,
    brick,
    poison: ctx.poison !== undefined ? ctx.poison * (dealt / dmg) : undefined,
  });

  if (brick.hp <= 0) world.killBrick(brick, ctx);
  return dealt;
}

/**
 * A ball touched a brick. Returns true when the ball phased through instead of bouncing.
 *
 * Order matters: the hit itself first (it may kill, which runs death procs synchronously),
 * then on-hit procs only if the brick survived them.
 */
export function onBallHitBrick(
  world: World,
  ball: Ball,
  brick: Brick,
  nx: number,
  ny: number,
  cx: number,
  cy: number,
): boolean {
  const s = world.live;
  const power = ballPower(world, ball);
  const crit = world.rng.chance(s.critChance);
  const pierce = world.rng.chance(s.pierceChance) || world.tricks?.flight(ball) === 'pierce';
  ball.dryT = 0;
  // This contact spends one guidance charge; the paddle reloads them.
  if (ball.guided > 0) ball.guided--;
  ball.lock = 0;

  // Eraser bricks trade a ball for the hit — but never the last few, so a playable core always
  // remains. The ball still deals its damage; the price is the ball itself, not the punch.
  if (brick.type === 'eraser' && world.freeBallCount() > MIN_FREE_BALLS) {
    applyDamage(
      world,
      brick,
      power * (crit ? s.critMult : 1),
      makeCtx(cx, cy, power, 'ball', { ball, crit }),
    );
    world.voidBall(ball);
    return false;
  }

  const dealt = applyDamage(
    world,
    brick,
    power * (crit ? s.critMult : 1),
    makeCtx(cx, cy, power, 'ball', { ball, crit }),
  );
  // A shielded brick clanged the blow off: no damage landed, so no ailment sticks either.
  if (!brick.dead && dealt > 0) applyOnHit(world, brick, power);

  if (s.momentumPerHit > 0) ball.momentum = Math.min(s.momentumMax, ball.momentum + s.momentumPerHit);

  // 「传送砖」: a living twin forwards the ball — the hit lands, the trip continues from the
  // other end. Cooldown and a per-flight cap (the paddle reloads it) keep a pair from turning
  // into a pinball loop; felling one portal retires the route.
  if (brick.type === 'portal' && !brick.dead && brick.link !== null && ball.tpT <= 0 && ball.tpCount < PORTAL_TRIPS) {
    const twin = world.bricks.find((other) => other.id === brick.link);
    if (twin && !twin.dead) {
      ball.x = twin.x;
      ball.y = twin.y;
      ball.tpT = PORTAL_CD;
      ball.tpCount++;
      ball.ignore.set(brick.id, world.time + 0.05);
      ball.ignore.set(twin.id, world.time + 0.1);
      world.events.emit('portal', { x: cx, y: cy, brick, twin });
      return true;
    }
  }

  if (pierce) {
    if (s.pierceBonus > 0) ball.momentum = Math.min(s.momentumMax, ball.momentum + s.pierceBonus);
    ball.ignore.set(brick.id, world.time + Math.max(0.25, 160 / ball.speed));
    world.events.emit('pierce', { x: cx, y: cy, nx, ny, brick });
  } else {
    ball.ignore.set(brick.id, world.time + 0.05);
  }
  brick.kx -= nx * 5;
  brick.ky -= ny * 5;
  return pierce;
}

function applyOnHit(world: World, brick: Brick, power: number): void {
  const s = world.live;
  // Corrosion is percentage damage, the strongest currency per point in the game: it lands by
  // chance, not on every contact — a brick that shrugs it off can catch the next one.
  if (s.poison > 0 && world.rng.chance(s.poisonChance)) applyStatus(world, brick, 'poison', power);
  if (brick.dead) return;
  if (s.fire > 0) applyStatus(world, brick, 'burn', power);
  if (brick.dead) return;
  if (s.frost > 0 && world.rng.chance(s.freezeChance)) applyStatus(world, brick, 'frost', power);
  if (brick.dead) return;
  if (s.shock > 0 && brick.shockCd <= 0) {
    brick.shockCd = 0.3;
    chainLightning(world, brick, power);
  }
  if (s.echoChance > 0 && world.rng.chance(s.echoChance)) {
    world.after(s.echoDelay, () => {
      if (!brick.dead) {
        applyDamage(world, brick, power * s.echoDamage, makeCtx(brick.x, brick.y, power, 'secondary'));
        world.events.emit('echo', { x: brick.x, y: brick.y });
      }
    });
  }
}

// ───────────────────────────── statuses & reactions ─────────────────────────────

function react(world: World, brick: Brick, id: ReactionId): void {
  brick.reactCd = REACT_CD;
  const first = world.discoverReaction(id);
  world.reactions++;
  world.events.emit('reaction', { id, x: brick.x, y: brick.y, first });
}

/** Applies one elemental status, resolving any reaction with statuses already on the brick. */
export function applyStatus(
  world: World,
  brick: Brick,
  kind: 'burn' | 'frost' | 'poison',
  power: number,
): void {
  if (brick.dead) return;
  const s = world.live;
  const melt = (): void => {
    react(world, brick, 'melt');
    brick.frostT = 0;
    brick.burnT = 0;
    applyDamage(world, brick, power * 1.2, makeCtx(brick.x, brick.y, power, 'secondary'));
  };
  const venom = (): void => {
    react(world, brick, 'venom');
    brick.burnT = 0;
    brick.poisonT = 0;
    explode(world, brick.x, brick.y, 110, power, 0x8dff5a, 'normal', power);
  };

  if (kind === 'burn') {
    if (brick.reactCd <= 0 && brick.frostT > 0) melt();
    if (!brick.dead && brick.reactCd <= 0 && brick.poisonT > 0) venom();
    if (brick.dead) return;
    const dps = power * s.burnRatio * s.fire;
    if (dps >= brick.burnDps || brick.burnT <= 0) {
      brick.burnDps = dps;
      brick.burnPower = power;
    }
    brick.burnT = BURN_TIME;
  } else if (kind === 'frost') {
    if (brick.reactCd <= 0 && brick.burnT > 0) melt();
    if (brick.dead) return;
    if (brick.frostT <= 0) world.events.emit('freeze', { x: brick.x, y: brick.y });
    brick.frostT = FROST_TIME;
  } else {
    if (brick.reactCd <= 0 && brick.burnT > 0) venom();
    if (brick.dead) return;
    brick.poisonRatio = Math.max(brick.poisonRatio, s.poisonRatio);
    brick.poisonPower = Math.max(brick.poisonPower, power);
    brick.poisonT = POISON_TIME;
  }
}

/** Lightning falls on `origin` for `amount`, then jumps on as the build's chain. */
export function strikeLightning(world: World, origin: Brick, amount: number, power: number): void {
  applyDamage(world, origin, amount, makeCtx(origin.x, origin.y, power, 'secondary'));
  if (!origin.dead) chainLightning(world, origin, power);
}

/** Lightning jumps from the struck brick to its nearest neighbours — bricks, and discs of hers in reach. */
function chainLightning(world: World, origin: Brick, power: number): void {
  const s = world.live;
  // Frost is applied before shock on the same hit, so owning both elements upgrades every chain.
  const superconduct = origin.frostT > 0;
  const jumps = s.shockChains + (superconduct ? 2 : 0);
  const color = superconduct ? 0x9be8ff : 0xffe14d;

  const targets: { d2: number; brick: Brick | null; disc: BossDisc | null }[] = [];
  for (const brick of world.bricks) {
    if (brick.dead || brick === origin) continue;
    const dx = brick.x - origin.x;
    const dy = brick.y - origin.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= CHAIN_RANGE * CHAIN_RANGE) targets.push({ d2, brick, disc: null });
  }
  for (const disc of world.strikableDiscs()) {
    const dx = disc.x - origin.x;
    const dy = disc.y - origin.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= CHAIN_RANGE * CHAIN_RANGE) targets.push({ d2, brick: null, disc });
  }
  targets.sort((a, b) => a.d2 - b.d2);

  const damage = power * (superconduct ? 0.9 : s.shockDamage);
  // Superconduct is a discovery in its own right: record it when the discharge starts on a frozen
  // brick, ahead of overload — `react` starts `REACT_CD`, so on a brick that is both, only the
  // first check wins, and the frozen case is the one that was never being recorded.
  if (superconduct && origin.reactCd <= 0) {
    react(world, origin, 'superconduct');
  }
  // Overload: lightning discharging through a brick that is already burning detonates it.
  if (origin.burnT > 0 && origin.reactCd <= 0) {
    react(world, origin, 'overload');
    explode(
      world,
      origin.x,
      origin.y,
      OVERLOAD_RADIUS,
      power * OVERLOAD_DAMAGE,
      0xffe14d,
      'normal',
      power * OVERLOAD_DAMAGE,
    );
  }
  for (const { brick, disc } of targets.slice(0, jumps)) {
    const tx = brick ? brick.x : disc!.x;
    const ty = brick ? brick.y : disc!.y;
    world.events.emit('bolt', { x0: origin.x, y0: origin.y, x1: tx, y1: ty, color });
    if (!brick) {
      // A disc of hers takes the jump as a blow, and holds no ailments to carry it further.
      const d = Math.hypot(origin.x - tx, origin.y - ty) || 1;
      world.strikeCharacterDisc(disc!, damage, (origin.x - tx) / d, (origin.y - ty) / d, tx, ty);
      continue;
    }
    applyDamage(world, brick, damage, makeCtx(brick.x, brick.y, power, 'secondary'));
    if (brick.dead) continue;
    if (superconduct) applyStatus(world, brick, 'frost', power);
    if (!brick.dead && brick.burnT > 0 && brick.reactCd <= 0) {
      react(world, brick, 'overload');
      explode(
        world,
        brick.x,
        brick.y,
        OVERLOAD_RADIUS,
        power * OVERLOAD_DAMAGE,
        0xffe14d,
        'normal',
        power * OVERLOAD_DAMAGE,
      );
    }
  }
}

/** Advances timers and ticks damage-over-time. Runs even during time stop: it is the player's damage. */
export function tickStatuses(world: World, dt: number): void {
  for (const brick of world.bricks) {
    if (brick.dead) continue;
    if (brick.shockCd > 0) brick.shockCd -= dt;
    if (brick.reactCd > 0) brick.reactCd -= dt;
    if (brick.frostT > 0) brick.frostT -= dt;
    const burning = brick.burnT > 0;
    const poisoned = brick.poisonT > 0;
    if (burning) brick.burnT -= dt;
    if (poisoned) brick.poisonT -= dt;
    if (!burning && !poisoned) continue;

    brick.tickT -= dt;
    if (brick.tickT > 0) continue;
    brick.tickT = DOT_PERIOD;

    let amount = 0;
    let power = 0;
    let poisonShare: number | undefined;
    if (burning) {
      amount += brick.burnDps * DOT_PERIOD;
      power = brick.burnPower;
    }
    if (poisoned) {
      const rate = brick.poisonRatio * (brick.boss ? BOSS_DOT_SCALE : 1);
      const rawDps = brick.maxHp * rate;
      const dps = brick.poisonPower > 0 ? Math.min(rawDps, brick.poisonPower * POISON_POWER_CAP) : rawDps;
      const share = dps * DOT_PERIOD;
      amount += share;
      poisonShare = share;
      power = Math.max(power, brick.poisonPower);
    }
    applyDamage(
      world,
      brick,
      amount,
      makeCtx(brick.x, brick.y, power, 'dot', { poison: poisonShare }),
    );
  }
  world.tickCharacterStatuses(dt);
}

// ───────────────────────────── death & procs ─────────────────────────────

/**
 * Everything that happens because a brick died. Called by the world from its death queue, so
 * procs that kill more bricks (chain reactions) are iterative rather than recursive.
 */
export function processDeath(world: World, brick: Brick, ctx: DamageCtx): void {
  const s = world.live;
  // A blast that kills carries its own loudness as `ctx.power`; the bricks it fells react as to
  // the strike behind the blast, never to the blast itself. Carrying the loudness forward would
  // compound every chain, spread and burst hop over hop — the promise is no decay, not growth.
  const power = ctx.explosion ? basePower(world) : ctx.power || basePower(world);
  world.killed++;
  world.dropLoot(brick);
  world.events.emit('kill', { brick, big: brick.tier >= 9 || brick.boss });

  if (
    ctx.ball &&
    s.splitChance > 0 &&
    (!ctx.ball.child || s.splitChildren) &&
    world.rng.chance(s.splitChance)
  ) {
    spawnChild(world, brick.x, brick.y, ctx.ball);
  }
  if (brick.type === 'explosive') explode(world, brick.x, brick.y, 120, power * 1.5, 0xffa63d, 'brick');
  // 「护盾发生器」: its aura was a loan — the generator going down pops every shield it handed out.
  if (brick.type === 'generator') breakShields(world, brick);
  // 「分裂砖」: two half-size bricks take its place, pushed this tick so the clear check sees them.
  if (brick.type === 'splitter') spawnSplit(world, brick);
  // Contagion: a brick that shatters while corroding or burning hands its ailment to its neighbours.
  if (s.plague && brick.poisonT > 0) spreadStatus(world, brick.x, brick.y, PLAGUE_RADIUS, 'poison', power);
  if (s.wildfire && brick.burnT > 0) spreadStatus(world, brick.x, brick.y, WILDFIRE_RADIUS, 'burn', power);
  if (s.explosionDamage > 0 && (!ctx.explosion || s.explosionChain)) {
    // Each chain link lands CHAIN_DECAY of the link before it, so a wall of re-explosions
    // tapers out geometrically instead of sweeping the field at full loudness.
    const hops = ctx.chain ?? 0;
    const dmg =
      power * (ctx.explosion ? Math.max(1, s.explosionDamage) : s.explosionDamage) * Math.pow(CHAIN_DECAY, hops);
    explode(world, brick.x, brick.y, s.explosionRadius, dmg, 0xff5c2b, 'normal', undefined, hops + 1);
  }
  if (s.iceBurst && brick.frostT > 0) explode(world, brick.x, brick.y, 130, power * 1.2, 0x9be8ff, 'ice');
  if (s.shatterCount > 0)
    spawnShards(world, brick.x, brick.y, s.shatterCount, power * s.shatterDamage, brick.color);
  if (s.voidChance > 0 && world.rng.chance(s.voidChance * (brick.boss ? 3 : 1)))
    spawnHole(world, brick.x, brick.y, power);
}

/** 「护盾发生器」 dies: every shield it handed its neighbours pops with it. */
function breakShields(world: World, gen: Brick): void {
  for (const brick of world.bricks) {
    if (brick.dead || brick.shield <= 0) continue;
    // Same orthogonal aura the shields were handed out with (`wireMechanisms`).
    if (Math.abs(brick.col - gen.col) + Math.abs(brick.row - gen.row) <= 1) {
      brick.shield = 0;
      world.events.emit('shieldHit', { x: brick.x, y: brick.y, brick });
    }
  }
}

/**
 * 「分裂砖」 dies: two half-size bricks take its place, in the parent's own cell. They are plain
 * bricks at half the level's hp unit — never split again — and they join the wall this tick, so
 * a killing blow can never clear a level whose splinters are still pending.
 */
function spawnSplit(world: World, brick: Brick): void {
  const unit = brick.maxHp / BRICK_HP[brick.type];
  const hp = Math.max(1, Math.round(unit * SPLIT_CHILD_SHARE));
  for (const side of [-1, 1]) {
    const child = makeBrick({
      col: brick.col,
      row: brick.row,
      type: 'normal',
      hp,
      color: brick.color,
      seed: world.rng.next(),
    });
    child.w = brick.w * SPLIT_CHILD_SIZE;
    child.h = brick.h * SPLIT_CHILD_SIZE;
    child.x = brick.x + side * brick.w * SPLIT_CHILD_GAP;
    child.baseX = child.x;
    child.y = brick.y;
    child.baseY = brick.baseY;
    world.bricks.push(child);
    world.brickTotal++;
  }
}

/**
 * Radial damage with no falloff — every brick inside takes the full amount.
 *
 * `dmg` is not always power × explosionDamage (venom bursts and overload blasts pass raw power
 * or a fixed fraction), so callers whose damage is not already explosion-scaled pass `poolPower`
 * to state the fire-pool strength directly; the default keeps the kill-explosion behaviour of
 * dividing by `explosionDamage`.
 *
 * `chain` is the Chain Reaction hop depth handed to the bricks this blast damages — 0 for any
 * blast that opens a chain, +1 per link a Chain Reaction build appends.
 */
export function explode(
  world: World,
  x: number,
  y: number,
  radius: number,
  dmg: number,
  color: number,
  kind: ExplosionKind,
  poolPower?: number,
  chain = 0,
): void {
  const s = world.live;
  if (
    kind === 'normal' &&
    world.timeStop > 0 &&
    world.tricks?.active.has('delay') &&
    world.tricks.hold([world, x, y, radius, dmg, color, kind, poolPower, chain])
  )
    return;
  let reach = radius * s.explosionRadiusMult;
  let amount = dmg;
  if (kind === 'normal' && s.supernova > 0 && world.rng.chance(s.supernova)) {
    reach *= 3.5;
    amount *= 3;
    kind = 'nova';
  }
  world.events.emit('explode', { x, y, radius: reach, color, kind });

  for (const brick of world.bricks) {
    if (brick.dead) continue;
    const dx = brick.x - x;
    const dy = brick.y - y;
    // Pad by part of the brick's size so edge bricks count as "inside" rather than being missed by a hair.
    const limit = reach + Math.min(brick.w, brick.h) * 0.4;
    if (dx * dx + dy * dy <= limit * limit) {
      applyDamage(
        world,
        brick,
        amount,
        makeCtx(brick.x, brick.y, amount, 'secondary', { explosion: true, power: dmg, chain }),
      );
    }
  }
  // She stands where her summons fall: a blast that reaches her lands on each disc it covers.
  // Explosion-borne, so a part it tears off whole pays base power for its death proc, never the
  // blast — and the splash on her body wears a fraction of a blow, reading the blast's points (a
  // fraction of a hit on a brick) in her blow unit, the way the echo's re-hit does.
  for (const disc of world.strikableDiscs()) {
    const dx = disc.x - x;
    const dy = disc.y - y;
    const limit = reach + disc.radius;
    if (dx * dx + dy * dy <= limit * limit) {
      const d = Math.hypot(dx, dy) || 1;
      world.strikeCharacterDisc(disc, amount, -dx / d, -dy / d, disc.x, disc.y, false, true, 0.5);
    }
  }
  if (s.firePool && kind === 'normal' && world.pools.length < 24) {
    world.pools.push({
      x,
      y,
      r: reach * 0.7,
      life: 2,
      power: poolPower ?? dmg / Math.max(0.01, s.explosionDamage),
      tick: 0,
      dead: false,
    });
  }
}

/** Hands an ailment from a shattered brick to every brick around it. */
function spreadStatus(
  world: World,
  x: number,
  y: number,
  radius: number,
  kind: 'burn' | 'frost' | 'poison',
  power: number,
): void {
  const r2 = radius * radius;
  for (const brick of world.bricks) {
    if (brick.dead) continue;
    const dx = brick.x - x;
    const dy = brick.y - y;
    if (dx * dx + dy * dy <= r2) applyStatus(world, brick, kind, power);
  }
}

// ───────────────────────────── spawners ─────────────────────────────

export function spawnChild(world: World, x: number, y: number, parent: Ball): void {
  if (world.balls.length >= MAX_BALLS) return;
  const child = makeBall({
    x,
    y,
    angle: world.rng.range(0, Math.PI * 2),
    speed: parent.speed,
    radius: parent.radius * 0.72,
    mult: 0.45,
    child: true,
    ttl: 4,
  });
  child.guided = world.live.guidedCharges;
  world.balls.push(child);
  world.events.emit('split', { x, y });
}

export function spawnShards(
  world: World,
  x: number,
  y: number,
  count: number,
  power: number,
  color: number,
): void {
  if (world.shards.length > 400) return;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + world.rng.range(-0.4, 0.4);
    const speed = world.rng.range(700, 1050);
    world.shards.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: world.rng.range(0.35, 0.6),
      power,
      color,
      dead: false,
    });
  }
}

export function spawnHole(world: World, x: number, y: number, power: number): void {
  if (world.holes.length >= MAX_HOLES) return;
  const s = world.live;
  // Keep the lens fully on screen so its post-process distortion reads as a circle, not a clipped arc.
  x = clamp(x, 120, ARENA_W - 120);
  y = clamp(y, 120, ARENA_H - 120);
  const life = 1.3 * s.holeDurationMult;
  const hole: Hole = { x, y, r: 72 * s.holeRadiusMult, life, maxLife: life, power, tick: 0, dead: false };
  world.holes.push(hole);
  world.events.emit('hole', { hole, phase: 'spawn' });
}

export function hitShard(world: World, brick: Brick, x: number, y: number, power: number): void {
  applyDamage(world, brick, power, makeCtx(x, y, power, 'secondary'));
}

// ───────────────────────────── paddle-mounted weapons ─────────────────────────────

/** Lasers rise from the paddle and hit the topmost obstruction in their lane — brick or disc of hers. They also clear bullets. */
export function fireLasers(world: World): void {
  const s = world.live;
  const paddle = world.paddle;
  const power = basePower(world);
  const n = laserCount(s);
  const damage = power * LASER_DAMAGE * s.laserLevel;
  const discs = world.strikableDiscs();

  for (let i = 0; i < n; i++) {
    const x = n === 1 ? paddle.x : paddle.x + ((i / (n - 1)) * 2 - 1) * paddle.halfW * 0.7;
    let target: Brick | null = null;
    let discTarget: BossDisc | null = null;
    let reach = paddle.y;
    for (const brick of world.bricks) {
      if (brick.dead || Math.abs(brick.x - x) > brick.w / 2 + s.beamPadding) continue;
      const bottom = brick.y + brick.h / 2;
      if (bottom < reach) {
        reach = bottom;
        target = brick;
        discTarget = null;
      }
    }
    // Her discs stand in the lane the same way: the beam lands on whichever of them and the bricks
    // is the obstruction highest up.
    for (const disc of discs) {
      if (Math.abs(disc.x - x) > disc.radius + s.beamPadding) continue;
      const bottom = disc.y + disc.radius;
      if (bottom < reach) {
        reach = bottom;
        discTarget = disc;
        target = null;
      }
    }
    // An empty lane is swept to the top of the wall — the beam is drawn the whole way up, not as
    // a flash at the paddle's own height.
    if (!target && !discTarget) reach = WALL;
    // The beam burns only the lane it actually crosses — down to the paddle, up to whatever
    // obstructed it. Her arrow and her great fireball are not swept either: the paddle alone
    // sets them off, and neither is ever silently deleted without its blast.
    for (const bullet of world.bullets) {
      if (
        !bullet.dead &&
        !paddleAlone(bullet) &&
        bullet.y > reach &&
        bullet.y < paddle.y &&
        Math.abs(bullet.x - x) < 12 + s.beamPadding
      ) {
        bullet.dead = true;
        world.events.emit('bulletPop', { x: bullet.x, y: bullet.y, blocked: false });
      }
    }
    world.events.emit('laser', { x0: x, y0: paddle.y - PADDLE_H / 2, x1: x, y1: reach, width: 5 + s.beamPadding });
    if (target) {
      applyDamage(world, target, damage, makeCtx(x, reach, power, 'secondary'));
      world.tricks?.refract(target, power);
      if (s.prism) refract(world, x, reach, power, discs, target);
    } else if (discTarget) {
      world.strikeCharacterDisc(discTarget, damage, 0, 1, x, reach);
      if (s.prism) refract(world, x, reach, power, discs, discTarget);
    }
  }
}

/**
 * Prism: a laser that lands splits sideways, into the nearest brick on either side of the hit —
 * or the nearest disc of hers, within the same reach.
 */
function refract(
  world: World,
  x: number,
  y: number,
  power: number,
  discs: readonly BossDisc[],
  primary: Brick | BossDisc,
): void {
  for (const side of [-1, 1]) {
    let target: Brick | null = null;
    let discTarget: BossDisc | null = null;
    let best = PRISM_RANGE;
    for (const brick of world.bricks) {
      // With a wider lane the primary target can itself be to one side of the beam.
      if (brick.dead || brick === primary) continue;
      const gap = (brick.x - x) * side - brick.w / 2;
      // Only bricks level with the hit: a beam bending up or down the wall would not read as a refraction.
      if (gap <= 0 || gap >= best || Math.abs(brick.y - y) > brick.h) continue;
      best = gap;
      target = brick;
      discTarget = null;
    }
    for (const disc of discs) {
      if (disc === primary) continue;
      const gap = (disc.x - x) * side - disc.radius;
      if (gap <= 0 || gap >= best || Math.abs(disc.y - y) > disc.radius) continue;
      best = gap;
      discTarget = disc;
      target = null;
    }
    if (!target && !discTarget) continue;
    const tx = target ? target.x : discTarget!.x;
    const ty = target ? target.y : discTarget!.y;
    world.events.emit('laser', { x0: x, y0: y, x1: tx, y1: ty });
    if (target) {
      applyDamage(world, target, power * PRISM_DAMAGE, makeCtx(tx, ty, power, 'secondary'));
    } else {
      world.strikeCharacterDisc(discTarget!, power * PRISM_DAMAGE, 0, 1, tx, ty);
    }
  }
}

/** Orbital lances: vertical beams that pierce every brick in a column — and every disc of hers under one. */
export function fireOrbital(world: World): void {
  const s = world.live;
  if (!s.orbitalCount) return;
  const alive = world.bricks.filter((b) => !b.dead);
  const discs = world.strikableDiscs();
  if (alive.length === 0 && discs.length === 0) return;
  const power = basePower(world);

  for (let i = 0; i < s.orbitalCount + s.extraBeams; i++) {
    // The column is drawn by lot from the field and her alike: both are worth a lance.
    const onDisc =
      discs.length > 0 &&
      (alive.length === 0 || world.rng.chance(discs.length / (discs.length + alive.length)));
    const x = onDisc ? world.rng.pick(discs).x : world.rng.pick(alive).x;
    world.events.emit('beam', { x, color: 0xffe14d, width: 30 + 2 * s.beamPadding, padding: s.beamPadding });
    for (const brick of alive) {
      if (brick.dead || Math.abs(brick.x - x) > brick.w / 2 + 16 + s.beamPadding) continue;
      applyDamage(world, brick, power * s.orbitalDamage, makeCtx(x, brick.y, power, 'secondary'));
    }
    for (const disc of discs) {
      if (Math.abs(disc.x - x) > disc.radius + 16 + s.beamPadding) continue;
      world.strikeCharacterDisc(disc, power * s.orbitalDamage, 0, 1, disc.x, disc.y);
    }
  }
}

/** Reaction metadata by id, for the codex and toasts. */
export const REACTION_INFO: Record<ReactionId, ReactionDef> = Object.fromEntries(
  REACTIONS.map((r) => [r.id, r]),
) as Record<ReactionId, ReactionDef>;
