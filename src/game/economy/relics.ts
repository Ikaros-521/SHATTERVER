import { dict } from '../../core/i18n';
import type { EconomyState } from '../../core/storage';

/**
 * 拾遗 (Echoes) — the luck layer of the achievements: story fragments that occasionally drop
 * when a scoring run settles, gathered into short story lines in the codex's own tab.
 *
 * The drop is judged outside the simulation, on plain randomness — the seeded RNG that keeps a
 * run replayable must never learn about it (`RNG.fork` would spend the parent stream). A run
 * that earns no wallet pays no drops either: fixed-seed replays farm nothing here.
 *
 * Weighting is deliberately soft: the line featured this season drops four times as often as
 * the rest, so seasons and echoes feed each other, but nothing is ever exclusive — a patient
 * player completes every line without waiting for its season. A dry counter guarantees a drop
 * after {@link RELIC_PITY} dropless scoring runs, so a long dry spell bends before it breaks.
 *
 * Copy lives under `codex.relic.<id>` as `标题｜正文` and `codex.relicLine.<line>`; unowned
 * fragments show only a locked placeholder, because "what is it?" is the whole hook.
 */

export interface RelicDef {
  id: string;
  /** The story line this fragment completes. */
  line: string;
}

/** The story lines, in the order the codex shows them. */
export const RELIC_LINES = ['shatter', 'keepers', 'regions', 'ferry', 'wings', 'notes'] as const;
export type RelicLine = (typeof RELIC_LINES)[number];

export const RELICS: readonly RelicDef[] = [
  { id: 'sh1', line: 'shatter' },
  { id: 'sh2', line: 'shatter' },
  { id: 'sh3', line: 'shatter' },
  { id: 'kp-vesper', line: 'keepers' },
  { id: 'kp-knight', line: 'keepers' },
  { id: 'kp-fox', line: 'keepers' },
  { id: 'kp-astraea', line: 'keepers' },
  { id: 'kp-nymph', line: 'keepers' },
  { id: 'kp-ikaros', line: 'keepers' },
  { id: 'rg-sakura', line: 'regions' },
  { id: 'rg-sea', line: 'regions' },
  { id: 'rg-forest', line: 'regions' },
  { id: 'rg-rust', line: 'regions' },
  { id: 'lm1', line: 'ferry' },
  { id: 'lm2', line: 'ferry' },
  { id: 'lm3', line: 'ferry' },
  { id: 'w1', line: 'wings' },
  { id: 'w2', line: 'wings' },
  { id: 'w3', line: 'wings' },
  { id: 'n1', line: 'notes' },
  { id: 'n2', line: 'notes' },
  { id: 'n3', line: 'notes' },
  { id: 'n4', line: 'notes' },
];

/**
 * Base chance per scoring run that a fragment drops at all. Deliberately scarce — echoes are
 * meant to be found, not farmed: at this rate a drop lands roughly every seventeen runs, and a
 * full pool is a long season's work.
 */
export const RELIC_DROP_CHANCE = 0.06;
/** Scoring runs without a drop after which the next run drops one for certain. */
export const RELIC_PITY = 30;
/** How much heavier the season's featured line weighs in the drop pool. */
export const RELIC_FEATURED_WEIGHT = 4;

/** The season the echoes shipped in; its line leads the rotation, origin story first. */
const RELIC_SEASON_EPOCH = 2026 * 12 + 11;

/** The line this season features in the drop pool — seasons and echoes feed each other. */
export function featuredRelicLine(seasonIndex: number): RelicLine {
  const offset = seasonIndex - RELIC_SEASON_EPOCH;
  const step = ((offset % RELIC_LINES.length) + RELIC_LINES.length) % RELIC_LINES.length;
  return RELIC_LINES[step];
}

/**
 * Picks one unowned fragment, weighting the featured line higher. Pure: the caller supplies the
 * randomness, so tests pin it and the simulation never touches it. Returns null when everything
 * is owned — a completed codex simply stops dropping.
 */
export function rollRelicDrop(
  owned: readonly string[],
  seasonIndex: number,
  rand: () => number,
): string | null {
  const seen = new Set(owned);
  const featured = featuredRelicLine(seasonIndex);
  const pool: Array<{ id: string; weight: number }> = [];
  let total = 0;
  for (const relic of RELICS) {
    if (seen.has(relic.id)) continue;
    const weight = relic.line === featured ? RELIC_FEATURED_WEIGHT : 1;
    pool.push({ id: relic.id, weight });
    total += weight;
  }
  if (pool.length === 0 || total <= 0) return null;
  let pick = rand() * total;
  for (const entry of pool) {
    pick -= entry.weight;
    if (pick < 0) return entry.id;
  }
  return pool[pool.length - 1]!.id;
}

/**
 * The settlement-side drop step: one scoring run, one decision. Mutates the economy's `relics`
 * and `relicDry`, and returns the dropped id (or null). The dry counter counts every scoring
 * run, so the pity guarantee holds however thin the base chance plays.
 */
export function dropRelic(econ: EconomyState, seasonIndex: number, rand: () => number): string | null {
  const lucky = rand() < RELIC_DROP_CHANCE || econ.relicDry + 1 >= RELIC_PITY;
  const dropped = lucky ? rollRelicDrop(econ.relics, seasonIndex, rand) : null;
  econ.relicDry = dropped ? 0 : econ.relicDry + 1;
  if (dropped) econ.relics.push(dropped);
  return dropped;
}

/** The fragment's display title, as the locale writes it (the text before 「｜」). */
export function relicTitle(id: string): string {
  return relicText(id).split('｜')[0] ?? id;
}

/** The fragment's story body, as the locale writes it. */
export function relicBody(id: string): string {
  return relicText(id).split('｜')[1] ?? '';
}

function relicText(id: string): string {
  const row = dict().codex.relic as Partial<Record<string, string>> | undefined;
  return row?.[id] ?? '';
}
