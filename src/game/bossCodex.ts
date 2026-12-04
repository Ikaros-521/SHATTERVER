import { dict } from '../core/i18n';
import { bossName, bossTitle } from '../i18n/content';
import { BOSS_LOOP } from './characterBoss';
import { BOSSES } from './levels/definitions';
import { BOSS_EVERY, CAMPAIGN_LENGTH } from './levels/generator';

/**
 * The Boss 图鉴's roster, in the order a run meets them.
 *
 * Derived from the registries themselves so a new boss walks in on its own: the campaign's boss
 * levels are the character loop's (`BOSS_LOOP`) or fall back to the lattice `BOSSES` entry, and
 * every lattice boss the campaign hides behind a character still shows here, at the endless level
 * where it first stands. The copy per entry lives under `codex.bossDesc.<id>`;
 * `tests/boss-codex.test.ts` walks the registries against this roster and those keys, so adding a
 * boss without its 图鉴 entry fails the build.
 *
 * Deriving the character slots from `BOSS_LOOP` pulls the fight definitions in; that is lighter
 * than it sounds — the fights' own files bring layout tables, not the WebP art, which is fetched
 * through `render/boss/<id>/art` alone and stays out of the WeChat codex screen's reach.
 */

export interface BossCodexEntry {
  /** The roster key: the copy lives under `codex.bossDesc.<id>`. */
  id: string;
  kind: 'lattice' | 'character';
  /** The campaign level it stands on, where it does. */
  level: number | null;
  /** The first endless level it stands at, where the campaign hides it behind a character. */
  endlessFrom: number | null;
  color: number;
}

/** The campaign's character bosses, derived from the loop itself: one less table to keep in step. */
const CHARACTER_SLOTS: readonly { level: number; id: string; color: number }[] = BOSS_LOOP.map(
  ({ level, def }) => ({ level, id: def.id, color: def.color }),
);

/** Every boss, in the order a run meets them. */
export function bossCodexEntries(): BossCodexEntry[] {
  const entries: BossCodexEntry[] = [];
  const hidden = new Map<string, number>(); // lattice id → its place in BOSSES

  // Every campaign sector, whether or not the lattice has a boss of its own for it: a sector
  // past the lattice's own cycle is a character's home, and still belongs in the roster.
  const slots = Math.max(BOSSES.length, Math.round(CAMPAIGN_LENGTH / BOSS_EVERY));
  for (let slot = 1; slot <= slots; slot++) {
    const level = BOSS_EVERY * slot;
    const def = BOSSES[slot - 1];
    const character = CHARACTER_SLOTS.find((who) => who.level === level);
    if (character) {
      entries.push({ id: character.id, kind: 'character', level, endlessFrom: null, color: character.color });
      if (def) hidden.set(def.id, slot - 1);
    } else if (def) {
      entries.push({ id: def.id, kind: 'lattice', level, endlessFrom: null, color: def.color });
    }
  }

  // What the campaign hid behind a character still stands in the endless mode: the first boss
  // level past the campaign that is the lattice's own. The endless boss levels alternate, hers
  // and the lattice's, and the lattice's rungs are what `endlessBossOrdinal` counts — so the
  // roster's first hidden boss stands on the very first lattice rung, the next one rung of ten
  // levels later, and so round the roster, whatever its size.
  for (const [id, index] of hidden) {
    const def = BOSSES[index];
    if (!def) continue;
    const level = CAMPAIGN_LENGTH + BOSS_EVERY * (2 + 2 * mod(index, BOSSES.length));
    entries.push({ id, kind: 'lattice', level: null, endlessFrom: level, color: def.color });
  }
  return entries;
}

/** The non-negative short way round: an index into a cycle of `n`, from any integer. */
function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/** The boss's name, as the locale writes it: the cast's name plate, or the lattice def's. */
export function bossCodexName(entry: BossCodexEntry): string {
  if (entry.kind === 'character') return castPlate()[entry.id]?.name ?? entry.id;
  const def = BOSSES.find((one) => one.id === entry.id);
  return def ? bossName(def) : entry.id;
}

/** The boss's title, likewise. */
export function bossCodexTitle(entry: BossCodexEntry): string {
  if (entry.kind === 'character') return castPlate()[entry.id]?.title ?? '';
  const def = BOSSES.find((one) => one.id === entry.id);
  return def ? bossTitle(def) : '';
}

/** The boss's code line: the cast's EMBER, or the lattice def's romanised WARDEN-0. */
export function bossCodexCode(entry: BossCodexEntry): string {
  if (entry.kind === 'character') return castPlate()[entry.id]?.code ?? '';
  return BOSSES.find((one) => one.id === entry.id)?.en ?? '';
}

/** The barrage description under `codex.bossDesc.<id>`. */
export function bossCodexDesc(entry: BossCodexEntry): string {
  const descs = dict().codex.bossDesc as Partial<Record<string, string>> | undefined;
  return descs?.[entry.id] ?? '';
}

/** The character bosses' name plates, keyed the way the roster keys them. */
function castPlate(): Record<string, { name: string; title: string; code: string } | undefined> {
  return dict().characterBoss as Record<string, { name: string; title: string; code: string } | undefined>;
}
