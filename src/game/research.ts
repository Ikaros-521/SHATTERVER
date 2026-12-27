import { UPGRADE_MAP } from './upgrades/defs';
import { dayKey } from './economy/coins';
import { FUSIONS } from './fusion';
import { DRIVES } from './drives';
import type { ArcadeId } from './arcade';

/** Only the levels needed to reach a capstone are tracked. Follow the actual draft
 * dependencies, including indirect ones (e.g. Meltdown needs Blast Core II). */
export function recipe(id: string): Record<string, number> {
  const needs: Record<string, number> = {};
  function visit(key: string, level: number): void {
    if ((needs[key] ?? 0) >= level) return;
    for (const [parent, n] of Object.entries(UPGRADE_MAP[key].requires ?? {})) visit(parent, n);
    needs[key] = level;
  }
  visit(id, 1);
  return needs;
}

const paths = [
  { id: 'recursion', entry: 'split', color: 0x58edff },
  { id: 'supernova', entry: 'explosive', color: 0xff986b },
  { id: 'rebound', entry: 'riposte', color: 0x67f8bc },
  { id: 'eventhorizon', entry: 'void', color: 0xbb98ff },
  { id: 'perpetuum', entry: 'resonator', color: 0xffd973 },
  { id: 'pinpoint', entry: 'weakline', color: 0xff86c7 },
] as const;

export type PathId = (typeof paths)[number]['id'];
export const PATHS = paths.map((p) => ({ ...p, needs: recipe(p.id) }));
export type BuildPath = (typeof PATHS)[number];
export function pathById(id: unknown): BuildPath | undefined {
  return PATHS.find((p) => p.id === id);
}

export interface ResearchState {
  tracked: PathId | null;
  /** Personal peaks per card across recorded final builds, never used as a playable build. */
  peaks: Record<string, number>;
  bestMs: Partial<Record<PathId, number>>;
  stars: PathId[];
  equipped: PathId[];
  fusionBest: Partial<Record<ArcadeId, number>>;
  rotation: { days: number; last: string };
}

export function freshResearch(): ResearchState {
  return {
    tracked: null,
    peaks: {},
    bestMs: {},
    stars: [],
    equipped: [],
    fusionBest: {},
    rotation: { days: 0, last: '' },
  };
}

export function skillSlots(state: ResearchState): number {
  return state.stars.length >= 3 ? 2 : Math.min(1, state.stars.length);
}

export function validSkills(state: ResearchState, ids: readonly PathId[]): PathId[] {
  return [...new Set(ids)].filter((id) => state.stars.includes(id)).slice(0, skillSlots(state));
}

/** Completed runs only. Seeing a draft or using the unrestricted training editor earns nothing. */
export function studyBuild(state: ResearchState, build: Record<string, number>): void {
  for (const path of PATHS) {
    for (const [id, cap] of Object.entries(path.needs)) {
      const n = build[id];
      if (Number.isFinite(n) && n >= 1) {
        state.peaks[id] = Math.max(state.peaks[id] ?? 0, Math.min(cap, Math.floor(n)));
      }
    }
  }
}

export function restoreResearch(
  raw: Partial<ResearchState> | undefined,
  history: readonly { build: Record<string, number> }[],
  firstUsed: Record<string, boolean>,
): ResearchState {
  const state = freshResearch();
  state.tracked = pathById(raw?.tracked)?.id ?? null;
  const rotation = raw?.rotation;
  if (
    rotation &&
    typeof rotation.last === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(rotation.last) &&
    Number.isSafeInteger(rotation.days) &&
    rotation.days > 0
  ) {
    state.rotation = { last: rotation.last, days: rotation.days };
  }
  if (raw?.peaks) studyBuild(state, raw.peaks);
  for (const { build } of history) studyBuild(state, build);
  for (const path of PATHS) {
    for (const id of Object.keys(path.needs)) {
      if (firstUsed[id] && !state.peaks[id]) state.peaks[id] = 1;
    }
    const time = raw?.bestMs?.[path.id];
    if (typeof time !== 'number' || !Number.isSafeInteger(time) || time < 1) continue;
    state.bestMs[path.id] = time;
    if (Array.isArray(raw?.stars) && raw.stars.includes(path.id)) state.stars.push(path.id);
  }
  state.equipped = validSkills(state, Array.isArray(raw?.equipped) ? raw.equipped : state.stars);
  for (const key of [...FUSIONS.map((f) => f.id), ...DRIVES.map((d) => d.id), 'master'] as const) {
    if (key === 'master' && state.stars.length < PATHS.length) continue;
    const time = raw?.fusionBest?.[key];
    if (typeof time === 'number' && Number.isSafeInteger(time) && time > 0) state.fusionBest[key] = time;
  }
  return state;
}

export function trialOpen(state: ResearchState, path: BuildPath): boolean {
  return path.id === 'recursion' || !!state.peaks[path.entry] || !!state.peaks[path.id];
}

export const ORBIT_DAYS = 3;

/** One extra preset is playable each local day. Use calendar dates to avoid DST drift.
 * No streak: missing a day never removes a clear or resets the cosmetic reward. */
export function rotationAt(now = new Date()) {
  const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  const pool = PATHS.slice(1);
  const index = ((day % pool.length) + pool.length) % pool.length;
  return { key: dayKey(now), today: pool[index], tomorrow: pool[(index + 1) % pool.length] };
}

/** How many card levels have been observed. The actual capstone must be picked in one real run. */
export function pathProgress(path: BuildPath, levels: Record<string, number>): [number, number] {
  let n = 0;
  let total = 0;
  for (const [id, amount] of Object.entries(path.needs)) {
    total += amount;
    n += Math.min(levels[id] ?? 0, amount);
  }
  return [n, total];
}

export function nextUpgrade(path: BuildPath, levels: Record<string, number>): string | undefined {
  return Object.keys(path.needs).find((id) => (levels[id] ?? 0) < path.needs[id]);
}

/** Prefer an explicit goal, then a trial this build just opened, then a playable unfinished one. */
export function suggestPath(
  state: ResearchState,
  build: Record<string, number> = {},
  now = new Date(),
): BuildPath {
  const tracked = pathById(state.tracked);
  if (tracked) return tracked;
  const open = PATHS.filter((p) => trialOpen(state, p));
  const { today, key } = rotationAt(now);
  return (
    open.find((p) => build[p.entry] && !state.bestMs[p.id]) ??
    (state.bestMs.recursion && state.rotation.last !== key ? today : undefined) ??
    open.find((p) => !state.bestMs[p.id]) ??
    open.find((p) => !state.stars.includes(p.id)) ??
    PATHS.find((p) => !state.peaks[p.id]) ??
    PATHS[0]
  );
}
