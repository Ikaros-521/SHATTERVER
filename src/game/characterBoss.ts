import { BOSS_EVERY, CAMPAIGN_LENGTH, isBossLevel } from './levels/generator';
import { hasAtLevel } from './latticeBoss';
import {
  bossDurabilityAt,
  discsOf,
  hitOrder,
  integrityOf,
  stageOf,
  stretchedHits,
  WEAR,
  type BossDisc,
  type CharacterAttack,
  type CharacterDef,
  type CharacterBossState,
  type CharacterPart,
  type PartLookState,
} from './character';
import { FROST_BONUS } from './combat';
import { HIYOU } from './hiyou';
import { VESPER } from './vesper';
import { FOX } from './fox';
import { KNIGHT } from './knight';
import { FLORE } from './flore';
import { IKAROS } from './ikaros';
import { NYMPH } from './nymph';
import { ASTRAEA } from './astraea';
import { CHAOS } from './chaos';
import { HIYORI } from './hiyori';
import type { BossPartId, PartState } from '../render/boss/types';

/**
 * A character boss as a fight: her state machine, all of it plain data + logic.
 *
 * Whoever she is (`CharacterDef`), her parts are discs that wear through three states and then
 * come off. She has four phases, cut on how much of her is standing; at the third her shield comes
 * off for good, and at the last she will not be talked to any more. What she says is handed to the
 * world as an event: the fight knows *when*, the words are somebody else's.
 *
 * Headless-testable: no rendering, no clock but the one the world gives her.
 */

/** What she says, as moments: the words are the i18n's. A cry is a skill's cast, announced as it leaves her. */
export type LineMoment =
  | 'intro'
  | 'phase2'
  | 'phase3'
  | 'phase4'
  | 'partDown'
  | 'defeated'
  | 'skillPlunge'
  | 'skillSong'
  | 'skillUranus'
  | 'skillApollo'
  | 'skillMedusa'
  | 'skillChimera'
  | 'skillPandora'
  | 'skillInferno'
  | 'skillGale'
  | 'skillBolt'
  | 'skillTempest'
  | 'skillCube'
  | 'skillRewind';

/**
 * The campaign's boss loop, in the order a run meets them: one entry per character boss and the
 * level she stands on, one every `BOSS_EVERY` from the tenth. The first sector keeps its lattice.
 * Past the campaign the two share the boss levels — she takes every other one, the lattice keeps
 * the levels between (`buildLevel` still cycles `BOSSES` there) — and the cast cycles through
 * hers in the order above, one every fifth level.
 *
 * Adding a boss is one entry here plus the three things every boss brings anyway — her pictures
 * (`render/boss/<id>`, registered in `app.ts`), her copy (`i18n`'s `characterBoss.<id>` and
 * `codex.bossDesc.<id>`, and the codex roster derives from this list) and her fight (`game/<id>.ts`).
 * The campaign stretches to meet her: `CHAPTERS` gains the chapter she closes.
 */
export interface BossLoopEntry {
  /** The campaign level she stands on. */
  level: number;
  def: CharacterDef;
}

export const BOSS_LOOP: readonly BossLoopEntry[] = [
  { level: 10, def: FOX },
  { level: 15, def: VESPER },
  { level: 20, def: HIYOU },
  { level: 25, def: KNIGHT },
  { level: 30, def: FLORE },
  { level: 35, def: IKAROS },
  { level: 40, def: NYMPH },
  { level: 45, def: ASTRAEA },
  { level: 50, def: CHAOS },
  { level: 55, def: HIYORI },
];

/**
 * The character standing on a level, if any: `opts.character` in the world is the build's say on
 * whether she may. The campaign casts her own level; past it the endless boss levels alternate —
 * hers, then the lattice's — and she cycles the loop in the order a first run meets them, met
 * taller by the durability curve's step every fifth level (`startCharacterBoss`).
 */
export function characterFor(level: number): CharacterDef | null {
  if (!isBossLevel(level) || BOSS_LOOP.length === 0) return null;
  const home = BOSS_LOOP.find((one) => one.level === level);
  if (home || level <= CAMPAIGN_LENGTH) return home?.def ?? null;
  const rank = level / BOSS_EVERY - 1 - CAMPAIGN_LENGTH / BOSS_EVERY;
  if (rank % 2 !== 0) return null;
  return BOSS_LOOP[Math.floor(rank / 2) % BOSS_LOOP.length]!.def;
}

/**
 * The character bosses whose campaign home stands before `level`: the backfill a save predating
 * the defeat record earns from its deepest campaign reach. Campaign is linear, so having reached
 * past her home means she went down on the way; the strict comparison keeps a loss ON her level
 * from counting (a reach of L is L's boss still standing — `finish.ts`'s `reached`).
 */
export function bossesDownedThrough(level: number): string[] {
  return BOSS_LOOP.filter((one) => one.level < level).map((one) => one.def.id);
}

/** How long the white of a hit takes to fade. */
const FLASH_TIME = 0.24;
/** How far a hit knocks the part it struck, in figure units, and how fast it goes home. */
const KNOCK = 4;
const KNOCK_HOME = 9;
/**
 * The farthest a part is ever knocked from where it hangs, in figure units: three blows' worth.
 * Blows from one side land faster than the part walks home — a ball trapped under a hem, a
 * volley of parried shots — and unchecked they walked it clean off the field: drawn above the
 * HUD, past the reach of any ball, with a guided ball steering at it for ever.
 */
const KNOCK_LIMIT = 3 * KNOCK;
/** Seconds into a phase before she throws what she held back for it. */
const HELD_DELAY = 1.0;

export interface PartCorrosion {
  t: number;
  ratio: number;
  power: number;
}

/** Active burn on one standing part: fractional blows per second, and the power that scores it. */
export interface PartBurn {
  t: number;
  /** Blows of wear per second — already scaled for her, so attack power falls out of the unit. */
  wear: number;
  power: number;
}

export interface CharacterBoss {
  /** Who she is: her parts, where she stands, what she throws. */
  def: CharacterDef;
  /**
   * The level she is fighting on: what she has to throw is kept for it (`bossShots.ts`) as it is
   * for a phase — a boss met deeper in the endless mode has one more thing to throw.
   */
  level: number;
  state: CharacterBossState;
  /** Hits taken per part, against its `hp`, since its last state change. */
  wear: Record<BossPartId, number>;
  /** Active corrosion timers per standing part, ticked alongside brick DoTs. */
  poison: Partial<Record<BossPartId, PartCorrosion>>;
  /** Active burn per standing part — the same family as corrosion, power-scaled. */
  burn: Partial<Record<BossPartId, PartBurn>>;
  /** Seconds of chill left per standing part: blows on it land harder, but she never freezes. */
  chill: Partial<Record<BossPartId, number>>;
  /** Seconds until the next DoT tick on corroded parts. */
  poisonTick: number;
  tilt: number;
  swayT: number;
  /** Seconds since her last line, so that two moments do not talk over each other. */
  quietFor: number;
  /** The line waiting to be said, if any. */
  pendingLine: LineMoment | null;
  /** Seconds until her next attack. Ticks only while the fight runs. */
  attackCd: number;
  /** Where she is in her list of attacks: which comes next. */
  attackAt: number;
  /** Whether each attack of hers has been thrown, where it is hers to throw once. */
  spent: boolean[];
  /** Seconds until she pours bricks into the field again, if she does. */
  reforgeCd: number;
  /** Seconds until she raises her ward again, if she has one: its own clock, beside her attacks. */
  wardCd: number;
  /**
   * How much tougher she stands here than on her own campaign level: the durability curve's ratio
   * (`bossDurabilityAt`), 1 where she is home. Blows a state of a part takes stretch by it.
   */
  stretch: number;
  /**
   * The difficulty tier's fire-rate multiplier (`bulletMult`), 1 at standard: her attacks come
   * round sooner by the same share the lattice boss's do. The lattice divides its shoot interval
   * by it; her clock divides the same way.
   */
  rate: number;
  /** How long a change of picture takes, where she is shown one a stage: the two are cross-faded over it. */
  stageFade: number;
  /** 0..1, how far the change to the picture showing has come; 1 when it is settled. */
  stageMix: number;
  /**
   * Seconds until her clock turns back, where it is about to (`CharacterDef.rewind`); null when
   * it is not. Set the moment her last picture first shows, and spent once.
   */
  rewindCd: number | null;
  /** Her clock has turned back once — the one time a fight it ever does. */
  rewound: boolean;
}

/** The campaign level a character stands on, by the loop: her entry's, or nowhere for one it does not know. */
const levelOf = (def: CharacterDef): number => BOSS_LOOP.find((one) => one.def === def)?.level ?? Infinity;

/**
 * The level a character's attacks are read at when she fights away from the loop's say — the
 * training ground's: her own home level, so that every rung she was given is hers there. A
 * character the loop does not know has every attack there is (nowhere: every rung is met).
 */
export const homeLevelOf = (def: CharacterDef): number => levelOf(def);

/**
 * Starts her, whole, at the top of the arena. 绯樱 if nobody is named; and at the level of the
 * sector she stands on if none is given — so that she has just what she has there. A character
 * the loop does not know has every attack there is.
 */
export function startCharacterBoss(def: CharacterDef = HIYOU, level = levelOf(def), rate = 1): CharacterBoss {
  const look = {} as Record<BossPartId, PartLookState>;
  const wear = {} as Record<BossPartId, number>;
  for (const part of def.parts) {
    look[part.id] = { state: 'intact', flash: 0, dx: 0, dy: 0 };
    wear[part.id] = 0;
  }
  // Whoever the endless mode metes her out to stands taller by the same step the lattice does:
  // her tuned blows stretched by the curve, never her shares redrawn.
  const home = levelOf(def);
  const stretch = Number.isFinite(home) && home > 0 ? bossDurabilityAt(level) / bossDurabilityAt(home) : 1;
  return {
    def,
    level,
    state: {
      x: def.x,
      y: def.y,
      face: 'idle',
      look,
      phase: 1,
      shielded: def.shield !== null,
      ward: null,
      integrity: 1,
      stage: stageOf(def, 1),
      line: null,
      defeated: false,
    },
    wear,
    poison: {},
    burn: {},
    chill: {},
    poisonTick: 0,
    tilt: 0,
    swayT: 0,
    quietFor: 0,
    pendingLine: 'intro',
    attackCd: 2.4,
    attackAt: 0,
    spent: def.attacks.map(() => false),
    reforgeCd: def.reforge?.every ?? 0,
    wardCd: def.ward?.first ?? 0,
    stretch,
    rate,
    stageFade: 0.45,
    stageMix: 1,
    rewindCd: null,
    rewound: false,
  };
}

/**
 * Advances her one step: sway, the fading of hits, the waiting line, the phase she has come to.
 * `dt` is the world's own delta. Emits nothing here — the world reads her.
 */
export function stepCharacterBoss(boss: CharacterBoss, dt: number): void {
  const { def } = boss;
  boss.swayT += dt;
  boss.state.x = def.x + Math.sin(boss.swayT * def.swayRate) * def.swayX;
  boss.state.y = def.y + Math.sin(boss.swayT * def.bobRate) * def.bobY;
  boss.tilt = Math.sin(boss.swayT * def.swayRate) * def.tilt;

  boss.quietFor += dt;
  // A picture part-way in settles, whatever else is happening to her.
  if (boss.stageMix < 1) boss.stageMix = Math.min(1, boss.stageMix + dt / boss.stageFade);
  boss.state.line = null;
  if (boss.pendingLine && boss.quietFor > 1.2) {
    boss.state.line = boss.pendingLine;
    boss.pendingLine = null;
    boss.quietFor = 0;
  }

  for (const part of def.parts) {
    const look = boss.state.look[part.id];
    if (!look) continue;
    if (look.flash > 0) look.flash = Math.max(0, look.flash - dt / FLASH_TIME);
    if (look.dx !== 0 || look.dy !== 0) {
      const home = Math.min(1, (KNOCK_HOME * dt) / (Math.hypot(look.dx, look.dy) || 1));
      look.dx -= look.dx * home;
      look.dy -= look.dy * home;
      if (Math.abs(look.dx) < 0.05 && Math.abs(look.dy) < 0.05) {
        look.dx = 0;
        look.dy = 0;
      }
    }
  }
}

/** Keeps what follows from how her parts are in step with how they are: how much of her stands, and which picture of her shows. */
function settle(boss: CharacterBoss): void {
  // With the blows each part has taken inside its state: the gauge falls per blow, not per state.
  boss.state.integrity = integrityOf(boss.def, boss.state.look, boss.wear, boss.stretch);
  const stage = stageOf(boss.def, boss.state.integrity);
  // A new picture begins to come the moment it is due: the one before stays while it settles.
  if (stage !== boss.state.stage) {
    boss.state.stage = stage;
    boss.stageMix = 0;
  }
}

function advancePartWear(boss: CharacterBoss, part: CharacterPart, look: PartLookState, blows: number): void {
  boss.wear[part.id]! += blows;
  const step = stretchedHits(part, boss.stretch);
  while (boss.wear[part.id]! >= step && look.state !== 'destroyed') {
    const at = WEAR.indexOf(look.state as 'intact' | 'damaged_1' | 'damaged_2');
    if (at < 0 || at >= WEAR.length - 1) {
      look.state = 'destroyed';
      delete boss.poison[part.id];
      delete boss.burn[part.id];
      delete boss.chill[part.id];
      break;
    }
    boss.wear[part.id]! -= step;
    look.state = WEAR[at + 1]!;
  }
  // A shield torn off by blows opens the core as surely as the third phase does.
  if (part.id === boss.def.shield && look.state === 'destroyed') boss.state.shielded = false;

  settle(boss);
}

/**
 * One blow lands on a part. `power` is the ball's power before defence; crits are the caller's.
 * `wearShare` is how much of a blow of wear the contact is worth — 1 for every ball and protocol
 * strike, less for procs whose brick-side damage is a fraction of a hit (the echo's 60%).
 * Returns the damage her armour let through.
 */
export function hitCharacterPart(
  boss: CharacterBoss,
  id: BossPartId,
  power: number,
  nx: number,
  ny: number,
  wearShare = 1,
): number {
  const part = boss.def.parts.find((each) => each.id === id);
  const look = boss.state.look[id];
  if (!part || !look || boss.state.defeated) return 0;
  if (look.state === 'destroyed') return 0;
  if (id === boss.def.core && boss.state.shielded) return 0;

  // Chill is the frost protocol's half that reaches her: no freeze — a boss who stops throwing
  // while chilled would chain-freeze herself out of every fight — but the hurt-per-blow half stays.
  const chilled = (boss.chill[id] ?? 0) > 0 ? FROST_BONUS : 1;
  const dealt = power * (1 - part.defense) * chilled;
  look.flash = 1;
  look.dx -= nx * KNOCK;
  look.dy -= ny * KNOCK;
  // Blows landing faster than the part walks home must not walk it off the field.
  const knocked = Math.hypot(look.dx, look.dy);
  if (knocked > KNOCK_LIMIT) {
    look.dx *= KNOCK_LIMIT / knocked;
    look.dy *= KNOCK_LIMIT / knocked;
  }
  // A part wears by the blow, not by the point of damage: its hp is how many blows a state takes,
  // and the armour shows up as less hurt per blow. The world scores what her armour let through.
  advancePartWear(boss, part, look, wearShare);
  return dealt;
}

/** Applies or refreshes corrosion on one standing, unshielded part of a character boss. */
export function applyCharacterCorrosion(
  boss: CharacterBoss,
  id: BossPartId,
  ratio: number,
  power: number,
  duration: number,
): void {
  if (boss.state.defeated || !(ratio > 0)) return;
  if (!characterPartStands(boss, id)) return;
  const prev = boss.poison[id];
  boss.poison[id] = {
    t: duration,
    ratio: Math.max(prev?.ratio ?? 0, ratio),
    power: Math.max(prev?.power ?? 0, power),
  };
}

/** Applies or refreshes burn on one standing, unshielded part: fractional blows per second. */
export function applyCharacterBurn(
  boss: CharacterBoss,
  id: BossPartId,
  wearPerSec: number,
  power: number,
  duration: number,
): void {
  if (boss.state.defeated || !(wearPerSec > 0)) return;
  if (!characterPartStands(boss, id)) return;
  const prev = boss.burn[id];
  boss.burn[id] = {
    t: duration,
    wear: Math.max(prev?.wear ?? 0, wearPerSec),
    power: Math.max(prev?.power ?? 0, power),
  };
}

/** Chills one standing part for `duration`: blows on it land harder while it lasts. She never freezes. */
export function applyCharacterChill(boss: CharacterBoss, id: BossPartId, duration: number): void {
  if (boss.state.defeated || !(duration > 0)) return;
  if (!characterPartStands(boss, id)) return;
  boss.chill[id] = duration;
}

/** Whether a part may take status or wear right now: standing, and the core only once her shield is down. */
export function characterPartStands(boss: CharacterBoss, id: BossPartId): boolean {
  const look = boss.state.look[id];
  if (!look || look.state === 'destroyed') return false;
  if (id === boss.def.core && boss.state.shielded) return false;
  return true;
}

/**
 * How many blows a part still takes before it is torn off — what is left of its current state
 * and every state behind it — at the stretch she fights. Zero for a part that is gone. Her
 * shield changes nothing here: a part behind it still holds its blows, it only cannot take
 * them yet.
 */
export function blowsLeft(boss: CharacterBoss, id: BossPartId): number {
  const part = boss.def.parts.find((each) => each.id === id);
  const look = boss.state.look[id];
  if (!part || !look || look.state === 'destroyed') return 0;
  const at = Math.max(0, WEAR.indexOf(look.state as (typeof WEAR)[number]));
  return Math.max(0, (WEAR.length - at) * stretchedHits(part, boss.stretch) - (boss.wear[id] ?? 0));
}

/**
 * Advances one part's wear by fractional `blows` — every DoT on her walks through here, as a ball
 * blow walks through `hitCharacterPart`. Returns the damage equivalent the world scores: `power`
 * per blow of wear, the same rate a blow of that power is scored at.
 */
export function wearCharacterPart(boss: CharacterBoss, id: BossPartId, blows: number, power: number): number {
  if (boss.state.defeated || !(blows > 0)) return 0;
  const part = boss.def.parts.find((each) => each.id === id);
  const look = boss.state.look[id];
  if (!part || !look || look.state === 'destroyed') return 0;
  if (id === boss.def.core && boss.state.shielded) return 0;

  look.flash = Math.max(look.flash, 0.35);
  advancePartWear(boss, part, look, blows);
  return power * blows;
}

/**
 * Ticks percentage corrosion on one part, converting `rate * dt` of its total durability into
 * fractional wear. Returns the damage equivalent scored by the world.
 */
export function corrodeCharacterPart(
  boss: CharacterBoss,
  id: BossPartId,
  rate: number,
  power: number,
  dt: number,
): number {
  if (!(rate > 0) || !(dt > 0)) return 0;
  const part = boss.def.parts.find((each) => each.id === id);
  if (!part) return 0;
  const totalBlows = stretchedHits(part, boss.stretch) * WEAR.length;
  return wearCharacterPart(boss, id, totalBlows * rate * dt, power);
}

/**
 * The attack due now, taking the next in her list and winding the clock for the one after. Only
 * asked while the fight runs — the world gates on that.
 */
export function characterAttack(boss: CharacterBoss): CharacterAttack {
  const list = boss.def.attacks;
  // What passes her by: an attack held back for a later phase, one this level has not come to,
  // or one she has already spent — the clock winds just the same, so she hesitates — and the one
  // after it is due instead. From where the list left off, not from its start: what comes next
  // follows the round she is in.
  let at = boss.attackAt % Math.max(1, list.length);
  let next = list[at] ?? list[0]!;
  for (
    let i = 0;
    i < list.length &&
    ((next.phase ?? 1) > boss.state.phase || boss.spent[at] || !hasAtLevel(next, boss.level));
    i++
  ) {
    at = (at + 1) % Math.max(1, list.length);
    next = list[at] ?? list[0]!;
  }
  boss.attackAt = (at + 1) % Math.max(1, list.length);
  // She gets quicker as she loses parts — and waits longer only where the attack itself asks it.
  // The tier's fire rate shares it out the way it does the lattice's turret clock.
  boss.attackCd =
    Math.max(boss.def.attackCd[boss.state.phase - 1] ?? boss.def.attackCd[0] ?? 2.5, next.cd ?? 0) /
    boss.rate;
  // Nothing of hers is due — every one held back, not yet hers or spent: she throws nothing, at no cost.
  if ((next.phase ?? 1) > boss.state.phase || boss.spent[at] || !hasAtLevel(next, boss.level))
    return { ...next, kind: '' };
  if (next.once) boss.spent[at] = true;
  // An orb scatters wider from the third phase on where its entry says how wide; one that says
  // nothing keeps the burst it always had — a late phase never takes a burst away.
  return {
    ...next,
    scatter: boss.state.phase >= 3 ? (next.scatterLate ?? next.scatter ?? 0) : (next.scatter ?? 0),
  };
}

/**
 * The phase she has come to, and whether this step crossed into a new one. Crossing into the third
 * tears her shield off for good, if it is still on her — `fell` names it when it did — and from
 * there the core is fair game. What she held back for the phase she has just come to is her next
 * move: her last stand opens with it.
 */
export function characterPhase(boss: CharacterBoss): {
  phase: number;
  changed: boolean;
  /** The part this step tore off by itself, if any. */
  fell: BossPartId | null;
} {
  const cut = boss.def.phases;
  let phase: number;
  if (cut) {
    // On her gauge itself, the blows her parts have taken inside their states counted: she is in
    // her second phase once no more than cut[0] of her stands, her third at cut[1], her last at
    // cut[2]. A hair under a threshold is at it, as with her pictures.
    const { integrity } = boss.state;
    phase =
      integrity <= cut[2] + 1e-9 ? 4 : integrity <= cut[1] + 1e-9 ? 3 : integrity <= cut[0] + 1e-9 ? 2 : 1;
  } else {
    let standing = 0;
    let total = 0;
    for (const part of boss.def.parts) {
      const weight = part.weight;
      total += weight;
      if (boss.state.look[part.id]?.state !== 'destroyed') standing += weight;
    }
    // By what she has lost, not what stands: the phases fall as the fight goes on, and a part half
    // broken has not lost its whole weight.
    const lost = 1 - standing / total;
    phase = lost >= 0.85 ? 4 : lost >= 0.55 ? 3 : lost >= 0.215 ? 2 : 1;
  }
  const changed = phase > boss.state.phase;
  let fell: BossPartId | null = null;
  if (changed) {
    boss.state.phase = phase;
    // The shield is down for good from the third phase: it comes off her, and the core is fair game.
    if (phase >= 3 && boss.def.shield) {
      boss.state.shielded = false;
      const shield = boss.state.look[boss.def.shield];
      if (shield && shield.state !== 'destroyed') {
        shield.state = 'destroyed';
        boss.wear[boss.def.shield] = 0;
        settle(boss);
        fell = boss.def.shield;
      }
    }
    if (phase === 2) boss.pendingLine = 'phase2';
    if (phase === 3) boss.pendingLine = 'phase3';
    if (phase === 4) boss.pendingLine = 'phase4';
    // What she kept for this phase is due now, not when its turn comes round: thrown within
    // HELD_DELAY of the phase opening — sooner only where her clock was about to fire anyway.
    const held = boss.def.attacks.findIndex(
      (attack, at) => attack.phase === phase && !boss.spent[at] && hasAtLevel(attack, boss.level),
    );
    if (held >= 0) {
      boss.attackAt = held;
      boss.attackCd = Math.min(boss.attackCd, HELD_DELAY);
    }
  }
  return { phase, changed, fell };
}

/** How worn a part's state is: nought whole, a step a state, and past the last for one torn off. */
const wornOf = (state: PartState): number => (state === 'destroyed' ? WEAR.length : WEAR.indexOf(state));

/**
 * Turns her clock back (`CharacterDef.rewind`): what was worn comes back, the least standing
 * first, half a state of it at a time — a part's blows inside its state heal before the state
 * itself steps back, so the picture eases back with the gauge — until `to` of her stands again
 * or nothing is left to give. A part that was torn off comes back worn, never whole: what the
 * clock brings back is what was, a breath ago. Returns how much of her came back. Her phase is
 * not touched — what the fight taught her stays learned — and her pictures follow the gauge.
 */
export function rewindCharacter(boss: CharacterBoss, to: number): number {
  const before = boss.state.integrity;
  for (let guard = 0; guard < 60; guard++) {
    if (integrityOf(boss.def, boss.state.look, boss.wear, boss.stretch) >= to - 1e-9) break;
    let pick: CharacterPart | null = null;
    let picked = -1;
    let bulk = 0;
    for (const part of boss.def.parts) {
      const look = boss.state.look[part.id];
      if (!look || look.state === 'intact') continue;
      const worn = wornOf(look.state);
      // The least standing first — gone before worn, worn before whole — and of two as worn as
      // each other, the one that is more of her.
      if (!pick || worn > picked || (worn === picked && part.weight > bulk)) {
        pick = part;
        picked = worn;
        bulk = part.weight;
      }
    }
    if (!pick) break;
    const look = boss.state.look[pick.id]!;
    const step = stretchedHits(pick, boss.stretch);
    // Half a state of healing: the blows inside the state first, and a state given back only
    // where the healing spills past the blows she had taken inside it.
    let wear = (boss.wear[pick.id] ?? 0) - step * 0.5;
    while (wear < 0 && look.state !== 'intact') {
      look.state = WEAR[wornOf(look.state) - 1]!;
      wear += step;
    }
    boss.wear[pick.id] = look.state === 'intact' ? Math.max(0, Math.min(wear, step)) : wear;
    look.dx = 0;
    look.dy = 0;
  }
  settle(boss);
  return boss.state.integrity - before;
}

/** True once every part of her is gone. */
export function characterDefeated(boss: CharacterBoss): boolean {
  return hitOrder(boss.def).every((part) => boss.state.look[part.id]?.state === 'destroyed');
}

/** Her discs this moment, for the sweep and the renderer alike. */
export function characterDiscsOf(boss: CharacterBoss): BossDisc[] {
  return discsOf(boss.def, boss.state.look, boss.state, boss.tilt, boss.state.stage);
}

/**
 * Where she throws from: one place a part still on its feet — its first disc the picture showing
 * draws, and where the picture leaves the whole part out, the first of it anywhere. The ball only
 * meets what is drawn; what she holds is hers while the part stands, so a picture that does not
 * draw her lamp does not take it out of her hand. Nothing here is swept.
 */
export function characterMuzzlesOf(boss: CharacterBoss): BossDisc[] {
  const drawn = characterDiscsOf(boss);
  const out: BossDisc[] = [];
  for (const part of hitOrder(boss.def)) {
    const here =
      drawn.find((disc) => disc.id === part.id) ??
      discsOf(boss.def, boss.state.look, boss.state, boss.tilt).find((disc) => disc.id === part.id);
    if (here) out.push(here);
  }
  return out;
}

/** Reused resting look, so that a headless test can build a frame without the renderer. */
export { restingLook } from '../render/boss/types';
