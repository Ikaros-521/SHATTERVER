import type { CharacterDef } from './character';
import { BOSS_LOOP } from './characterBoss';

/**
 * `Object.prototype.hasOwnProperty.call`, under a short name. `Object.hasOwn` is ES2022 and
 * absent on older WeChat runtime devices; `in` would answer for `Object.prototype` members.
 */
const hasOwn = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);


/**
 * Companions: the character bosses, fighting on the player's side for a change.
 *
 * Whoever the loop casts as a boss (`characterBoss.ts`) is a companion here as well — the roster
 * is read off `BOSS_LOOP`, so a new boss brings a companion with her and nothing in this file
 * grows but her one line. What a companion *does* is her own signature barrage turned round
 * (`companionSkills.ts`): the fox's embers that find their own way, the stargazer's lamp volley,
 * the knight's cold light, the garden's blooms — thrown up the field from the paddle instead of
 * down it at the paddle. Some of them keep more than the one skill — the other devices of their
 * own fight, turned round the same way — and a carried companion is carried with one of them
 * (`CompanionPick.skill`): 日和's clock turns back for the player and gives the shield back what
 * it lost a breath ago (`rewind`), or stands about the paddle as a box of six faces that takes a
 * blow for each (`ward`), or lets its lightning down the lanes where the most of the field
 * stands (`bolt`); and 妮姆芙, who rewrote the player's own shots in her fight, opens a domain
 * that rewrites the enemy's for the player — every shot that comes under it turned round and sent
 * back up the field (`hack`).
 *
 * Each companion keeps a clock of her own (`World`): a cast costs her the same every time, she
 * holds it until it is spent, and no one's readiness holds anyone else back — three carried
 * companions open on their own beats, never fighting over one charge. What keeps "bring three"
 * a matter of variety and not of power is the length of the clock: long enough that a full
 * party's casts add up to about the pace one companion alone used to keep.
 */

/** What a companion's cast does, in one word — which routine in `companionSkills.ts` throws it. */
export type CompanionSkillKind =
  | 'seek'
  | 'lanterns'
  | 'fan'
  | 'burst'
  | 'beam'
  | 'bloom'
  | 'arrow'
  | 'song'
  | 'plunge'
  | 'inferno'
  | 'rewind'
  | 'ward'
  | 'aegis'
  | 'chimera'
  | 'bolt'
  | 'hack';

export interface CompanionSkill {
  kind: CompanionSkillKind;
  /**
   * The most hits one cast lands before the momentum bonus. A hard cap: never an estimate.
   * For `rewind` — the one cast that strikes nothing — it is the most shield points one cast
   * gives back; for `ward`, the faces its box opens with, a blow taken for each; for `hack`,
   * the shots its domain may rewrite, a return each.
   */
  hits: number;
  /**
   * Damage multiplier per hit relative to `basePower(world)`: narrower or single-target casts
   * hit harder. Unused by `rewind` and `ward`, which deal no damage at all.
   */
  power: number;
}

export interface CompanionDef {
  /** Her id as the fight, the dictionary and the save all know her: `CharacterDef.id`. */
  id: string;
  def: CharacterDef;
  /** The campaign level she stands on: clearing it makes her a companion, for no stardust. */
  home: number;
  /** What the shop asks for her, for the player who cannot reach her chapter. */
  price: number;
  /** Every skill she may be carried with, the one she comes with first. */
  skills: readonly CompanionSkill[];
  /** The one she comes with: the first of `skills`, and what a carried pick with no choice throws. */
  skill: CompanionSkill;
}

/** What each of them throws on the player's side by default, by boss id. A boss with no line here throws the default. */
const SKILLS: Readonly<Record<string, CompanionSkill>> = {
  // 焰狐·灼华: single-target hanging lanterns with minimal bullet-clearing footprint → high per-hit power.
  fox: { kind: 'lanterns', hits: 6, power: 2.3 },
  // 星炉占星师·薇斯珀: wide fan that can miss outer rays unless aimed close → compensated per-hit power.
  vesper: { kind: 'fan', hits: 8, power: 1.7 },
  // 樱之誓约·绯樱: column core burst + 8 homing petals + blast clear.
  hiyou: { kind: 'burst', hits: 9, power: 1.3 },
  // 白银骑士·诺瓦: narrowest 36px column requiring active tracking → highest single-lane power.
  knight: { kind: 'beam', hits: 5, power: 3.0 },
  // 繁花·苏棠: widest auto-aimed AoE across the whole field → baseline 1.0x per hit across 10 strikes.
  flore: { kind: 'bloom', hits: 10, power: 1.0 },
  // 空之女王·伊卡洛斯: a 240px clear that goes first for the boss, then the wall, with only 2 direct hits → heavy single-strike burst.
  ikaros: { kind: 'arrow', hits: 2, power: 3.5 },
  // 电子之翼·妮姆芙: wide 124px cone clearing shots continuously with 8 guaranteed beat strikes.
  nymph: { kind: 'song', hits: 8, power: 1.25 },
  // 黄金之翼·阿斯特蕾亚: full-column piercing blade with lane clear across 8 strikes.
  astraea: { kind: 'plunge', hits: 8, power: 1.5 },
  // 漆黑之翼·卡奥斯: her great fireball thrown up — hung a beat, then a burst as wide as her
  // own, two counted strikes and a light splash over everything standing in the wave.
  chaos: { kind: 'inferno', hits: 2, power: 3.0 },
  // 古钟之风·日和: her clock turned back for the player, the shield to what it stood seconds
  // ago. She strikes nothing: her hits are the shield points one cast gives back.
  hiyori: { kind: 'rewind', hits: 2, power: 1 },
};

/**
 * What else she may be carried with, past the one she comes with: the other devices of her own
 * fight, turned round for the player's side the same way. The order is the order her pill cycles.
 */
const FURTHER_SKILLS: Readonly<Record<string, readonly CompanionSkill[]>> = {
  // 空之女王·伊卡洛斯: her Aegis — the joined hexagon panels of her own fight, laid across the
  // paddle's whole line for the player: whatever comes down is taken at the wall, a face a blow.
  ikaros: [{ kind: 'aegis', hits: 6, power: 1 }],
  // 电子之翼·妮姆芙: her interference turned on the enemy — a domain across the lower field that
  // rewrites six of their shots into lights of the player's own, each sent back up at what stands.
  // Lighter a strike than her song's beat: what it turns away was coming for the shield besides.
  nymph: [{ kind: 'hack', hits: 6, power: 1.2 }],
  // 漆黑之翼·卡奥斯: her chimera — a fireball hung over the crowd, blooming into a patch of
  // burning embers that sweeps the sky about it and strikes on the beat while it burns.
  chaos: [{ kind: 'chimera', hits: 4, power: 1.2 }],
  // 古钟之风·日和: her clock's defence about the paddle — six faces, a blow taken for the player
  // each — and its lightning: lanes told of where the most of the field stands, and struck.
  hiyori: [
    { kind: 'ward', hits: 6, power: 1 },
    { kind: 'bolt', hits: 6, power: 1.6 },
  ],
};

/** What a boss throws for the player who has not been given a line of her own above. */
const DEFAULT_SKILL: CompanionSkill = { kind: 'seek', hits: 6, power: 2.0 };

/** Stardust the shop asks for them, down the loop; whoever stands past the priced ones asks this much more each. */
const PRICES = [500, 800, 1200, 1800, 2400];
const PRICE_STEP = 600;

export const COMPANIONS: readonly CompanionDef[] = BOSS_LOOP.map(({ level, def }, at) => {
  const skill = SKILLS[def.id] ?? DEFAULT_SKILL;
  return {
    id: def.id,
    def,
    home: level,
    price: PRICES[at] ?? (PRICES[PRICES.length - 1] ?? 500) + PRICE_STEP * (at - PRICES.length + 1),
    skills: [skill, ...(FURTHER_SKILLS[def.id] ?? [])],
    skill,
  };
});

export const COMPANION_MAP: Readonly<Record<string, CompanionDef>> = Object.fromEntries(
  COMPANIONS.map((companion) => [companion.id, companion]),
);

export function isCompanionId(value: unknown): value is string {
  return typeof value === 'string' && hasOwn(COMPANION_MAP, value);
}

/**
 * One companion as carried into a run: who, whether she throws on her own or waits to be asked,
 * and which of her skills she throws.
 */
export interface CompanionPick {
  id: string;
  auto: boolean;
  /** Which of her skills she throws, by its kind. Left out, the one she comes with. */
  skill?: CompanionSkillKind;
}

/**
 * The skill a carried pick throws: the one chosen for her where it is one of hers, and the one
 * she comes with where nothing was — or where a save still remembers a skill she no longer has.
 */
export function skillOf(id: string, pick?: { skill?: CompanionSkillKind } | null): CompanionSkill {
  const skills = COMPANION_MAP[id]?.skills;
  return skills?.find((skill) => skill.kind === pick?.skill) ?? skills?.[0] ?? DEFAULT_SKILL;
}

/** Whether `kind` is one of hers: what a save, a checkpoint or a panel may carry into a run. */
export function isCompanionSkill(id: string, kind: unknown): kind is CompanionSkillKind {
  return typeof kind === 'string' && (COMPANION_MAP[id]?.skills ?? []).some((skill) => skill.kind === kind);
}

/**
 * The skill a save chose for `id` — what its panels read back — and the one she comes with
 * where nothing was, or a skill she no longer has.
 */
export function chosenSkill(id: string, skills: Readonly<Record<string, string>>): CompanionSkill {
  const kind = skills[id];
  return skillOf(id, { skill: isCompanionSkill(id, kind) ? kind : undefined });
}

/**
 * The skill of hers after `kind`, round to the first: what one press of her pill chooses. Null
 * where she has the one skill and nothing to choose.
 */
export function nextSkill(id: string, kind?: CompanionSkillKind): CompanionSkill | null {
  const skills = COMPANION_MAP[id]?.skills ?? [];
  if (skills.length < 2) return null;
  const at = skills.findIndex((skill) => skill.kind === kind);
  return skills[(Math.max(0, at) + 1) % skills.length]!;
}

// ───────────────────────────── each companion's own clock ─────────────────────────────

/** Seconds of one companion's own clock a cast costs, whoever she is. */
export const COMPANION_COST = 90;
/**
 * How much of her clock each carried companion opens with, by her place in the party: the first
 * comes part-way into play, each after her a beat further behind — a party opens in a rhythm,
 * not all at once.
 */
export const START_CHARGE: readonly number[] = [0.7, 0.55, 0.4];
/** Seconds after a perfect catch, perfect block or parry during which a cast lands harder. */
export const MOMENTUM_WINDOW = 2;
/** The quarter: how much harder an autopilot cast inside the window lands, as a share of its hits. */
export const MOMENTUM_BONUS = 0.25;
/** The half: how much harder a hand-thrown cast inside the window lands. Momentum pays the player's own timing first. */
export const MOMENTUM_BONUS_MANUAL = 0.5;
/** How long a companion set to throw on her own waits for a momentum window before going without. */
export const AUTO_HOLD = 3;
/** What a cast is worth against herself: she will not hit herself with the whole of it. */
export const SELF_FACTOR = 0.5;

/** The hits one cast of `skill` may land: its own, or grown by a momentum bonus — rounded, so a small cast gains a whole hit and never a phantom. */
export function castHits(skill: CompanionSkill, bonus: number): number {
  return bonus > 0 ? Math.round(skill.hits * (1 + bonus)) : skill.hits;
}

// ───────────────────────────── seats ─────────────────────────────

export interface CompanionSeatGate {
  /** 2-based seat the gate unlocks. Seat 1 is always open to anyone with a companion. */
  slot: number;
  kind: 'companions' | 'campaign-clear';
  count: number;
}

/**
 * Seat 2 opens with the third companion, seat 3 with the first campaign clear: carrying a whole
 * party belongs to a player who has met most of them.
 */
export const COMPANION_SEATS: readonly CompanionSeatGate[] = [
  { slot: 2, kind: 'companions', count: 3 },
  { slot: 3, kind: 'campaign-clear', count: 1 },
];

/** How many seats this player has earned: one, and one more per gate met. */
export function companionSeats(companions: number, campaignClears: number): number {
  let seats = 1;
  for (const gate of COMPANION_SEATS) {
    const value = gate.kind === 'companions' ? companions : campaignClears;
    if (value >= gate.count) seats = Math.max(seats, gate.slot);
  }
  return seats;
}

/**
 * Whether a boss has been beaten on her own level, in any run ever: the record stands one past
 * her level once her sector has fallen (a loss on her level leaves it at her level), and a won
 * campaign clears every level there is — hers whether or not it is the last.
 */
export function clearedCompanion(home: number, bestCampaign: number, campaignClears: number): boolean {
  return bestCampaign > home || campaignClears > 0;
}

/**
 * Every companion this save may carry: the ones bought, and the ones cleared on their own level.
 * `campaignClears` is 1 once any campaign has been won.
 */
export function companionsAvailable(
  bought: readonly string[],
  bestCampaign: number,
  campaignClears: number,
): CompanionDef[] {
  return COMPANIONS.filter(
    (one) => bought.includes(one.id) || clearedCompanion(one.home, bestCampaign, campaignClears),
  );
}

/** Whether `stardust` buys her: she must be one still to be had, and the stardust must cover her price. */
export function mayBuyCompanion(stardust: number, available: readonly string[], id: string): boolean {
  return isCompanionId(id) && !available.includes(id) && stardust >= COMPANION_MAP[id]!.price;
}

/** The seats this save has earned for its party: one to start, more with more companions and a campaign clear. */
export function partySeats(bought: readonly string[], bestCampaign: number, campaignClears = 0): number {
  return companionSeats(companionsAvailable(bought, bestCampaign, campaignClears).length, campaignClears);
}

/**
 * The party as a run carries it: every carried id that is still a companion, in the order saved,
 * each throwing on her own unless she was set to wait, and each with the skill chosen for her
 * where one was. Ids the roster does not know are dropped, and so is a skill she does not have.
 */
export function partyPicks(
  party: readonly string[],
  manual: readonly string[],
  skills: Readonly<Record<string, string>> = {},
): CompanionPick[] {
  return party.filter(isCompanionId).map((id) => {
    const skill = skills[id];
    return { id, auto: !manual.includes(id), ...(isCompanionSkill(id, skill) ? { skill } : {}) };
  });
}
