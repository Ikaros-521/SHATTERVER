import { BOSS_LOOP } from '../game/characterBoss';
import { RELICS } from '../game/economy/relics';
import type { SaveData } from '../core/storage';
import type { CardRevealItem } from './ui';

/**
 * The catch-up pick for a save that earned its collection before the ceremony existed: the most
 * recent thing it holds, so the one ceremony it gets back reads as honoring its latest feat.
 * Both record arrays are acquisition-ordered, so "newest" is simply the last valid entry —
 * bosses first (the portrait card is the louder stage), relics second, stale ids skipped.
 */
export function catchupRevealItem(save: SaveData): CardRevealItem | null {
  const knownBosses = new Set(BOSS_LOOP.map((one) => one.def.id));
  const bosses = save.records.bossDefeated;
  for (let i = bosses.length - 1; i >= 0; i--) {
    if (knownBosses.has(bosses[i]!)) return { kind: 'boss', id: bosses[i]! };
  }
  const knownRelics = new Set(RELICS.map((relic) => relic.id));
  const relics = save.economy.relics;
  for (let i = relics.length - 1; i >= 0; i--) {
    if (knownRelics.has(relics[i]!)) return { kind: 'relic', id: relics[i]! };
  }
  return null;
}
