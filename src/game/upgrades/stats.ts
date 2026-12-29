import { PARRY_DAMAGE } from '../config';
import { UPGRADES } from './defs';

/**
 * The whole build folded into one flat block of numbers.
 *
 * It is a pure function of (owned upgrades, levels cleared): the simulation reads it, never writes it,
 * and it is recomputed only when the build changes.
 */
export interface BuildStats {
  // --- balls ---
  ballCount: number;
  ballRadius: number;
  ballSpeed: number;
  /** Chance that a ball passes through a brick instead of bouncing. */
  pierceChance: number;
  /** Damage banked per pierce (Phantom Lance). */
  pierceBonus: number;
  /** Homing turn rate in rad/s. */
  homing: number;
  /** Guidance charges loaded per paddle return (and at a ball's birth). Needs `homing` to steer. */
  guidedCharges: number;
  /** Chance for a killed brick to split off a child ball. */
  splitChance: number;
  splitChildren: boolean;
  /** Damage ratio of mirror ghost balls; 0 disables them. */
  ghostRatio: number;
  momentumPerHit: number;
  momentumMax: number;
  // --- damage ---
  damageMult: number;
  critChance: number;
  critMult: number;
  comboDamagePer10: number;
  comboKeepPercent: number;
  echoChance: number;
  echoDamage: number;
  echoDelay: number;
  /** Execute threshold: bricks below this fraction of HP die instantly to ball hits. */
  reaperRatio: number;
  // --- elements (levels) ---
  fire: number;
  frost: number;
  shock: number;
  poison: number;
  voidChance: number;
  /** Burn DPS per fire level, as a fraction of attack power. */
  burnRatio: number;
  freezeChance: number;
  shockChains: number;
  shockDamage: number;
  poisonRatio: number;
  /** Chance a hit applies corrosion at all — the dose is percentage damage, so it lands sometimes. */
  poisonChance: number;
  // --- explosions ---
  /** Explosion damage per kill as a fraction of attack power; 0 disables player explosions. */
  explosionDamage: number;
  explosionRadius: number;
  explosionRadiusMult: number;
  /** Explosions triggered by explosions — the screen-clearing chain. */
  explosionChain: boolean;
  firePool: boolean;
  supernova: number;
  shatterCount: number;
  shatterDamage: number;
  iceBurst: boolean;
  // --- zones ---
  solarDps: number;
  solarRadius: number;
  holeDurationMult: number;
  holeRadiusMult: number;
  holeDamageMult: number;
  singularity: boolean;
  singularityDamageMult: number;
  // --- paddle ---
  paddleWidth: number;
  magnetRadius: number;
  empowerBonus: number;
  empowerDuration: number;
  laserLevel: number;
  /** Extra lanes do not raise the damage rank or enable a missing protocol. */
  extraBeams: number;
  beamPadding: number;
  autoRate: number;
  orbitalCount: number;
  orbitalDamage: number;
  /** Levels of the Riposte protocol: blocked shots are batted back while charges last. */
  riposte: number;
  /** A parried ball's damage as a fraction of attack power. */
  riposteDamage: number;
  /** Overdrive energy each parry refunds, as a fraction of a full meter (Kinetic Return). */
  riposteEnergy: number;
  /** Levels of the Weak Line protocol: the densest brick row is periodically marked vulnerable. */
  weakLine: number;
  /** Weak Line refreshes also pin the column of the last shattered brick; the crossing takes more. */
  pinpoint: boolean;
  /** Damage per point of lost shield (Backwater protocol), counted for up to LAST_STAND_CAP points. */
  lastStand: number;
  /** At exactly one shield: damage and overdrive gain multiplied (Breakpoint protocol). */
  breakpoint: boolean;
  // --- time ---
  timeStopInterval: number;
  timeStopDuration: number;
  // --- meta ---
  luck: number;
  crystalMult: number;
  /** Chance that a plain brick drops crystals at all. Luck adds to it; the Gold Rush buff makes it certain. */
  crystalChance: number;
  growthPerLevel: number;
  maxHpBonus: number;
  odDurationMult: number;
  odDamageBonus: number;
  /** Multiplier on overdrive energy gained from any source. */
  odGain: number;
  /** Releases a screen-wide shockwave when Overdrive ends. */
  afterglow: boolean;
  /** Bricks shattered during Overdrive extend it. */
  criticalMass: boolean;
  // --- paddle ---
  /** How much further from the centre a catch may land and still count as perfect. */
  perfectWindow: number;
  /** Multiplier on the energy a perfect catch grants. */
  perfectEnergy: number;
  // --- ball ---
  /** Times a lost ball bounces off the floor instead of waiting to relaunch. */
  floorBounces: number;
  // --- time ---
  /** Fraction taken off the wall's descent and the bullets' speed. */
  slowField: number;
  // --- defense ---
  /** Chance for a hit to be dodged outright, losing nothing. */
  evade: number;
  // --- elements ---
  /** A corroded brick spreads its corrosion when it shatters. */
  plague: boolean;
  /** A burning brick sets its neighbours alight when it shatters. */
  wildfire: boolean;
  /** Levels of the automatic thunder strike. */
  thunder: number;
  // --- laser ---
  /** Laser hits refract sideways into a neighbour on each side. */
  prism: boolean;
  // --- resonance (temporary buffs) ---
  buffDurationMult: number;
  /** How much sooner the next capsule is due. */
  buffRate: number;
  /** Extra damage and ball speed while any buff is active. */
  buffDamage: number;
  buffSpeed: number;
  /** Every capsule also triggers a second, shorter buff. */
  buffTwin: boolean;
  /** Overdrive pauses the buff countdowns; buffs triple the overdrive energy gained. */
  buffPerpetuum: boolean;
  // --- companion (the carried party) ---
  /** Multiplier on the seconds a companion's own clock charges a cast at. */
  companionCdMult: number;
  /** Multiplier on the damage every companion hit lands. */
  companionPowerMult: number;
  /** Multiplier on how far a companion's casts reach: blast radii, cone and blade widths. */
  companionRangeMult: number;
  // --- set by buffs only ---
  /** Bullets are stopped under the paddle instead of having to be blocked. */
  aegis: boolean;
}

export function defaultStats(): BuildStats {
  return {
    // Four balls from the first second: the screen should never be empty.
    ballCount: 4,
    ballRadius: 1,
    ballSpeed: 1,
    pierceChance: 0,
    pierceBonus: 0,
    homing: 0,
    guidedCharges: 1,
    splitChance: 0,
    splitChildren: false,
    ghostRatio: 0,
    momentumPerHit: 0,
    momentumMax: 0,

    damageMult: 1,
    critChance: 0.05,
    critMult: 2,
    comboDamagePer10: 0,
    comboKeepPercent: 0,
    echoChance: 0,
    echoDamage: 0.6,
    echoDelay: 0.25,
    reaperRatio: 0,

    fire: 0,
    frost: 0,
    shock: 0,
    poison: 0,
    voidChance: 0,
    burnRatio: 0.45,
    freezeChance: 0,
    shockChains: 0,
    shockDamage: 0.45,
    poisonRatio: 0,
    poisonChance: 0,

    explosionDamage: 0,
    explosionRadius: 0,
    explosionRadiusMult: 1,
    explosionChain: false,
    firePool: false,
    supernova: 0,
    shatterCount: 0,
    shatterDamage: 0.3,
    iceBurst: false,

    solarDps: 0,
    solarRadius: 80,
    holeDurationMult: 1,
    holeRadiusMult: 1,
    holeDamageMult: 1,
    singularity: false,
    singularityDamageMult: 1,

    paddleWidth: 1,
    magnetRadius: 0,
    empowerBonus: 0,
    empowerDuration: 3,
    laserLevel: 0,
    extraBeams: 0,
    beamPadding: 0,
    autoRate: 1,
    orbitalCount: 0,
    orbitalDamage: 3,

    riposte: 0,
    riposteDamage: PARRY_DAMAGE,
    riposteEnergy: 0,
    weakLine: 0,
    pinpoint: false,
    lastStand: 0,
    breakpoint: false,

    timeStopInterval: 0,
    timeStopDuration: 0,

    luck: 0,
    crystalMult: 1,
    crystalChance: 0.2,
    growthPerLevel: 0,
    maxHpBonus: 0,
    odDurationMult: 1,
    odDamageBonus: 1,
    odGain: 0,
    afterglow: false,
    criticalMass: false,

    perfectWindow: 0,
    perfectEnergy: 0,

    floorBounces: 0,

    slowField: 0,

    evade: 0,

    plague: false,
    wildfire: false,
    thunder: 0,

    prism: false,

    buffDurationMult: 1,
    buffRate: 0,
    buffDamage: 0,
    buffSpeed: 0,
    buffTwin: false,
    buffPerpetuum: false,

    companionCdMult: 1,
    companionPowerMult: 1,
    companionRangeMult: 1,

    aegis: false,
  };
}

export function laserCount(stats: BuildStats): number {
  return stats.laserLevel > 0 ? stats.laserLevel + stats.extraBeams : 0;
}

/** Folds every owned upgrade into one stat block. Pure and deterministic. */
export function computeStats(levels: Record<string, number>, levelsCleared: number): BuildStats {
  const stats = defaultStats();
  for (const def of UPGRADES) {
    const level = levels[def.id] ?? 0;
    if (level > 0) def.apply(stats, Math.min(level, def.maxLevel));
  }
  stats.damageMult += stats.growthPerLevel * levelsCleared;
  return stats;
}
