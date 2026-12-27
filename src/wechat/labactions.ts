/**
 * The shell's writes into the build lab's state — the DOM panels' own rules, restated as pure
 * functions over the save (the shop's `shopactions.ts` in spirit). The screens only rebuild;
 * whatever changes here is the DOM `ResearchPanel.toggle` and `ArcadePanel.equip` verbatim.
 */

import { storeSave, type SaveData } from '../core/storage';
import { validSkills, type PathId } from '../game/research';

/**
 * Tracks the path, or untracks it when it already is the tracked one (the DOM `ResearchPanel.toggle`).
 * Returns the state's new tracking so the caller can tell a track from an untrack.
 */
export function toggleTrack(save: SaveData, id: PathId): boolean {
  const state = save.records.research;
  state.tracked = state.tracked === id ? null : id;
  storeSave(save);
  return state.tracked === id;
}

/**
 * Wears an earned star's ability into the 融合场, or takes it off (the DOM `ArcadePanel.equip`):
 * an equipped skill leaves; any other goes to the front of the line, kept to the slots the
 * stars have earned (`validSkills`). A star never earned changes nothing.
 */
export function equipSkill(save: SaveData, id: PathId): void {
  const state = save.records.research;
  if (!state.stars.includes(id)) return;
  state.equipped = state.equipped.includes(id)
    ? state.equipped.filter((x) => x !== id)
    : validSkills(state, [id, ...state.equipped]);
  storeSave(save);
}
