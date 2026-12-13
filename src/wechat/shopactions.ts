/**
 * The shop's state mutations, as pure functions over the save.
 *
 * Mirrors `app.ts`'s buy/equip/wish/trial actions verdict-for-verdict — the WeChat shell calls
 * these instead of reaching into `App` (which is DOM-bound). `pushWallet` is deliberately absent:
 * it mirrors the Toy wallet, which the WeChat package never runs. Each function persists through
 * `storeSave` and answers `true` when the save changed.
 */

import { storeSave, type SaveData } from '../core/storage';
import {
  chosenSkill,
  COMPANION_MAP,
  companionsAvailable,
  isCompanionSkill,
  mayBuyCompanion,
  nextSkill,
  partySeats,
  type CompanionSkillKind,
} from '../game/companions';
import { PROTOCOL_MAP, SUPPLY_MAP, isSupplyId, slotLimit, supplyCost } from '../game/economy/catalog';
import { SKIN_MAP, canBuySkin, canEquipSkin, type SkinKind } from '../render/skins';
import {
  canBuyTheme,
  canEquipTheme,
  isThemeId,
  themeMissing,
  themePartId,
  themeRemainder,
  type ThemeId,
} from '../render/themes/catalog';

/** Buys an opening protocol. False when unknown, owned, or unaffordable. */
export function buyProtocol(save: SaveData, id: string): boolean {
  const def = PROTOCOL_MAP[id];
  const econ = save.economy;
  if (!def || econ.protocols.includes(id) || econ.stardust < def.price) return false;
  econ.stardust -= def.price;
  econ.protocols.push(id);
  if (econ.wishlist === id) econ.wishlist = null;
  storeSave(save);
  return true;
}

/** Buys a supply. False when unknown, owned, or unaffordable; owning it ends its trial. */
export function buySupply(save: SaveData, id: string): boolean {
  if (!isSupplyId(id)) return false;
  const def = SUPPLY_MAP[id];
  const econ = save.economy;
  if (econ.supplies.includes(id) || econ.stardust < def.price) return false;
  econ.stardust -= def.price;
  econ.supplies.push(id);
  if (econ.wishlist === id) econ.wishlist = null;
  // Owning it ends the trial: a taste of something you now have would be dead weight.
  if (econ.trialSupply === id) econ.trialSupply = null;
  storeSave(save);
  return true;
}

/** Spends 星尘 on a cosmetic skin. False when unknown, owned, or unaffordable. */
export function buySkin(save: SaveData, id: string): boolean {
  const econ = save.economy;
  if (!SKIN_MAP[id] || !canBuySkin(econ.stardust, econ.skins, id)) return false;
  econ.stardust -= SKIN_MAP[id]!.price;
  econ.skins.push(id);
  if (econ.wishlist === id) econ.wishlist = null;
  storeSave(save);
  return true;
}

/** Equips an owned skin of the kind; null clears back to the stock look. */
export function equipSkin(save: SaveData, id: string | null, kind: SkinKind): boolean {
  const econ = save.economy;
  if (!canEquipSkin(econ.skins, id, kind)) return false;
  if (kind === 'ball') econ.skinBall = id;
  else if (kind === 'paddle') econ.skinPaddle = id;
  else econ.skinBg = id;
  storeSave(save);
  return true;
}

/**
 * Spends 星尘 on a whole theme at once: every part of it the wallet lacks, at the set price less
 * what its owned parts already cost (the DOM App's `buyTheme`, verdict-for-verdict).
 */
export function buyTheme(save: SaveData, id: string): boolean {
  if (!isThemeId(id)) return false;
  const econ = save.economy;
  if (!canBuyTheme(econ.stardust, econ.skins, id)) return false;
  econ.stardust -= themeRemainder(econ.skins, id);
  for (const kind of themeMissing(econ.skins, id)) {
    const part = themePartId(id, kind);
    econ.skins.push(part);
    if (econ.wishlist === part) econ.wishlist = null;
  }
  storeSave(save);
  return true;
}

/**
 * Wears a theme whole — its paddle, ball and background in the three slots at once — or, with
 * null, takes every theme off. Only ever a change of what is drawn: nothing in the run is touched.
 */
export function equipTheme(save: SaveData, id: string | null): boolean {
  const econ = save.economy;
  if (id === null) {
    econ.skinPaddle = null;
    econ.skinBall = null;
    econ.skinBg = null;
    storeSave(save);
    return true;
  }
  if (!isThemeId(id) || !canEquipTheme(econ.skins, id as ThemeId)) return false;
  econ.skinPaddle = themePartId(id, 'paddle');
  econ.skinBall = themePartId(id, 'ball');
  econ.skinBg = themePartId(id, 'bg');
  storeSave(save);
  return true;
}

/** Points the one-run free trial at an unowned supply; the same id again clears it. */
export function setTrialSupply(save: SaveData, id: string): void {
  const econ = save.economy;
  // A trial is a taste of something not owned yet: unknown or owned ids are refused.
  if (!isSupplyId(id) || econ.supplies.includes(id)) return;
  econ.trialSupply = econ.trialSupply === id ? null : id;
  storeSave(save);
}

/** Toggles a supply in the carried loadout. False when unowned or the earned slots are full. */
export function toggleLoadout(save: SaveData, id: string): boolean {
  if (!isSupplyId(id)) return false;
  const econ = save.economy;
  if (!econ.supplies.includes(id)) return false;
  const index = econ.loadout.indexOf(id);
  if (index >= 0) econ.loadout.splice(index, 1);
  else {
    // Slot gates read the record, so carrying more is always earned by playing, never bought.
    const clears = Object.values(econ.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
    if (supplyCost(econ.loadout) + SUPPLY_MAP[id].slots > slotLimit(save.records.runs, clears)) {
      return false;
    }
    econ.loadout.push(id);
  }
  storeSave(save);
  return true;
}

/** Points the menu/results nudge at a catalog item, or clears the nudge when it is the same one. */
export function toggleWishlist(save: SaveData, id: string): void {
  const econ = save.economy;
  if (!PROTOCOL_MAP[id] && !isSupplyId(id)) return;
  econ.wishlist = econ.wishlist === id ? null : id;
  storeSave(save);
}

// ───────────────────────────── companions ─────────────────────────────

/** 1 once any campaign has been won on any tier; the seat and unlock gates read it. */
function campaignClears(save: SaveData): number {
  return Object.values(save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
}

/** Every companion this save may carry: bought with stardust, or cleared on her own level. */
export function companionsOwned(save: SaveData) {
  const { economy, records } = save;
  return companionsAvailable(economy.companions, records.bestCampaign, campaignClears(save));
}

/** Spends 星尘 on a companion — for the player who cannot reach her chapter. False when unavailable or unaffordable. */
export function buyCompanion(save: SaveData, id: string): boolean {
  const econ = save.economy;
  const available = companionsOwned(save).map((one) => one.id);
  if (!mayBuyCompanion(econ.stardust, available, id)) return false;
  econ.stardust -= COMPANION_MAP[id]!.price;
  econ.companions.push(id);
  if (econ.wishlist === id) econ.wishlist = null;
  storeSave(save);
  return true;
}

/** Carries a companion into the next run, or takes her out. False when she is not available or the seats are full. */
export function toggleParty(save: SaveData, id: string): boolean {
  const econ = save.economy;
  if (!companionsOwned(save).some((one) => one.id === id)) return false;
  const index = econ.party.indexOf(id);
  if (index >= 0) {
    econ.party.splice(index, 1);
    econ.partyManual = econ.partyManual.filter((one) => one !== id);
  } else {
    const seats = partySeats(econ.companions, save.records.bestCampaign, campaignClears(save));
    if (econ.party.length >= seats) return false;
    econ.party.push(id);
  }
  storeSave(save);
  return true;
}

/** Sets where a carried companion takes her turn: on her own (`auto`), or at the player's word. */
export function setCompanionAuto(save: SaveData, id: string, auto: boolean): void {
  const econ = save.economy;
  if (!econ.party.includes(id)) return;
  const manual = econ.partyManual.filter((one) => one !== id);
  if (!auto) manual.push(id);
  econ.partyManual = manual;
  storeSave(save);
}

/**
 * Carries a companion with another of her skills — the next one round where `kind` is left out.
 * False when she is not available or the skill is not one of hers.
 */
export function setCompanionSkill(save: SaveData, id: string, kind?: CompanionSkillKind): boolean {
  const econ = save.economy;
  if (!companionsOwned(save).some((one) => one.id === id)) return false;
  const chosen = kind ?? nextSkill(id, chosenSkill(id, econ.partySkills).kind)?.kind;
  if (!chosen || !isCompanionSkill(id, chosen)) return false;
  econ.partySkills = { ...econ.partySkills, [id]: chosen };
  storeSave(save);
  return true;
}

/** Moves a carried companion to `to` in the turn order. */
export function moveParty(save: SaveData, id: string, to: number): void {
  const econ = save.economy;
  const from = econ.party.indexOf(id);
  if (from < 0) return;
  econ.party.splice(from, 1);
  econ.party.splice(Math.max(0, Math.min(econ.party.length, to)), 0, id);
  storeSave(save);
}
