import type { DamageSource } from './combat';

/**
 * The run's hit log: what took the shield down, and what the build dealt out.
 *
 * Every shield loss flows through `World.damagePlayer`, which now knows its source — the shot
 * that slipped past, the beam that struck its lane, the beat the paddle stood under, the brick
 * that sank past the line — and writes one `HitRecord` into `run.hits`, a small ring that rides
 * the run. The outgoing side counts by category (`Run.dealtBy`) so the results screen can say
 * what the build's damage was made of. Everything here is plain data and pure functions: the HUD,
 * the results screen and the WeChat shell all read the same records, and no draw touches the
 * simulation's random stream.
 */

/** How the paddle lost shield. The log's colour and wording both key off this. */
export type HitKind = 'bullet' | 'beam' | 'strike' | 'breach' | 'debug';

/** The kinds a player can actually be hit by; `debug` is the test hook and stays out of copy. */
export const PLAYER_HIT_KINDS: readonly HitKind[] = ['bullet', 'beam', 'strike', 'breach'];

/**
 * Who threw what. `boss` names the thrower (a character boss's id, a lattice boss's id, or
 * `turret`); `move` names the attack (a pattern key, `aimed` for the plain shot, `steal` for a
 * rewritten ball); `skill` names a cried skill when the attack announced one, so the four named
 * skills show their own names instead of the pattern's. Raw ids — the wording is applied at
 * display time, in the reader's language.
 */
export interface ShotOrigin {
  boss: string;
  move: string;
  skill?: string;
}

/** One shield loss. Written by the world the moment the loss is settled. */
export interface HitRecord {
  /** Run time, in seconds, when the loss landed. */
  t: number;
  /** The 1-based level it happened on. */
  level: number;
  kind: HitKind;
  /** Shields the hit cost. */
  amount: number;
  /** Shield after the hit: 0 means the run ended here, 2 marks a 「续战核心」 save. */
  hp: number;
  /** Where across the field, in world units — for the diagnostics readout. */
  x?: number;
  /** Who threw it, when something did. */
  origin?: ShotOrigin;
  /** The 「续战核心」 caught this hit. */
  secondWind?: boolean;
}

/** The log's cap. Old losses fall off the front; the totals (`Run.takenBy`) keep counting. */
export const HIT_LOG_CAP = 120;

/** Losses this close together, from the same source, read as one line (`×n`). */
const MERGE_WINDOW = 2.5;

/** Where the build's damage comes from — the `DamageSource` categories, as totals. */
export type DealtBy = Record<DamageSource, number>;
/** Shields lost, by kind. */
export type TakenBy = Record<HitKind, number>;

export const emptyDealt = (): DealtBy => ({ ball: 0, secondary: 0, dot: 0, area: 0 });

export const emptyTaken = (): TakenBy => ({ bullet: 0, beam: 0, strike: 0, breach: 0, debug: 0 });

/** Adds `amount` to a totals record, creating the key if it is new (source keys are open-ended). */
export function addTaken(taken: TakenBy, kind: HitKind, amount: number): void {
  taken[kind] = (taken[kind] ?? 0) + amount;
}

/** Records one hit into the run's ring, oldest first. */
export function recordHit(hits: HitRecord[], rec: HitRecord): void {
  hits.push(rec);
  if (hits.length > HIT_LOG_CAP) hits.splice(0, hits.length - HIT_LOG_CAP);
}

/** A run of losses folded into one line: the first record stands for the run, `count` says how many. */
export interface GroupedHit {
  rec: HitRecord;
  count: number;
  /** The newest loss in the run. */
  until: number;
}

/**
 * Folds consecutive losses from the same source, within `MERGE_WINDOW` of each other, into runs —
 * a song's beats, a barrage's leaks and a sinking row all read as one line each instead of a wall
 * of timestamps. The records themselves are never changed.
 */
export function groupHits(hits: readonly HitRecord[]): GroupedHit[] {
  const groups: GroupedHit[] = [];
  const key = (rec: HitRecord): string => `${rec.kind}|${rec.origin?.boss ?? ''}/${rec.origin?.move ?? ''}`;
  for (const rec of hits) {
    const last = groups[groups.length - 1];
    if (last && key(last.rec) === key(rec) && rec.t - last.until <= MERGE_WINDOW) {
      last.count++;
      last.until = rec.t;
      continue;
    }
    groups.push({ rec, count: 1, until: rec.t });
  }
  return groups;
}

/** The kind that took the most shield, or null when nothing did. */
export function dominantKind(taken: TakenBy): HitKind | null {
  let best: HitKind | null = null;
  let bestAmount = 0;
  for (const kind of PLAYER_HIT_KINDS) {
    if ((taken[kind] ?? 0) > bestAmount) {
      best = kind;
      bestAmount = taken[kind]!;
    }
  }
  return best;
}

/** The source that took the most shield, or null. Keys are `boss/move` pairs. */
export function dominantSource(sources: Record<string, number>): ShotOrigin | null {
  let best: ShotOrigin | null = null;
  let bestAmount = 0;
  for (const [key, amount] of Object.entries(sources)) {
    if (amount <= bestAmount) continue;
    const slash = key.indexOf('/');
    if (slash < 0) continue;
    best = { boss: key.slice(0, slash), move: key.slice(slash + 1) };
    bestAmount = amount;
  }
  return best;
}

/** The origin a totals key was built from (`boss/move`). */
export const sourceKey = (origin: ShotOrigin): string => `${origin.boss}/${origin.move}`;

/**
 * The losses in the last `seconds` before the run ended — the reading of how the shield came
 * down, newest first. `before` is the run time of the end.
 */
export function recentHits(hits: readonly HitRecord[], before: number, seconds = 10): HitRecord[] {
  return hits.filter((rec) => before - rec.t <= seconds).slice(-8).reverse();
}

/** Coerces a stored hit record, field by field; null drops it from the log. */
export function parseHitRecord(raw: unknown): HitRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<HitRecord>;
  const num = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN;
  const t = num(r.t);
  const amount = num(r.amount);
  const hp = num(r.hp);
  if (!Number.isFinite(t) || !Number.isFinite(amount) || !Number.isFinite(hp)) return null;
  if (!PLAYER_HIT_KINDS.includes(r.kind as HitKind)) return null;
  let origin: ShotOrigin | undefined;
  if (r.origin && typeof r.origin === 'object') {
    const o = r.origin as Partial<ShotOrigin>;
    if (typeof o.boss === 'string' && typeof o.move === 'string' && o.boss && o.move) {
      origin = {
        boss: o.boss.slice(0, 24),
        move: o.move.slice(0, 24),
        ...(typeof o.skill === 'string' && o.skill ? { skill: o.skill.slice(0, 24) } : {}),
      };
    }
  }
  const x = num(r.x);
  return {
    t: Math.max(0, t),
    level: Math.max(1, Math.floor(num(r.level) || 1)),
    kind: r.kind as HitKind,
    amount: Math.max(0, amount),
    hp: Math.max(0, hp),
    ...(Number.isFinite(x) ? { x: Math.max(0, x) } : {}),
    ...(origin ? { origin } : {}),
    ...(r.secondWind === true ? { secondWind: true } : {}),
  };
}

/** Coerces a stored totals record of the four dealt categories. */
export function parseDealt(raw: unknown): DealtBy {
  const dealt = emptyDealt();
  if (raw && typeof raw === 'object') {
    const r = raw as Record<string, unknown>;
    for (const key of Object.keys(dealt) as DamageSource[]) {
      const value = r[key];
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) dealt[key] = value;
    }
  }
  return dealt;
}

/** Coerces a stored totals record of the hit kinds, dropping unknown ones (old saves, typos). */
export function parseTaken(raw: unknown): TakenBy {
  const taken = emptyTaken();
  if (raw && typeof raw === 'object') {
    const r = raw as Record<string, unknown>;
    for (const kind of Object.keys(taken) as HitKind[]) {
      const value = r[kind];
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) taken[kind] = value;
    }
  }
  return taken;
}

/** Coerces a stored per-source totals record: `boss/move` keys, finite amounts, capped count. */
export function parseTakenSource(raw: unknown): Record<string, number> {
  const sources: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return sources;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(sources).length >= 40) break;
    if (!key.includes('/') || key.length > 64) continue;
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) sources[key] = value;
  }
  return sources;
}
