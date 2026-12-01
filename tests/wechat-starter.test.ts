/**
 * The starter screen: difficulty selector, loadout chips, roster sort and protocol cards,
 * driven against a default save shape.
 */
import { describe, expect, it } from 'vitest';
import { t } from '../src/core/i18n';
import { defaultSave, type SaveData } from '../src/core/storage';
import { STARTERS, type StarterSortId } from '../src/game/starters';
import { COMPANIONS, partySeats } from '../src/game/companions';
import { PROTOCOLS } from '../src/game/economy/catalog';
import { starterTree, type StarterActions } from '../src/wechat/screens/starter';
import { uniformMeasurer } from '../src/ui/canvas/text';
import type { ButtonWidget, PanelWidget, Widget } from '../src/ui/canvas/widgets';
import { layoutWidget } from '../src/ui/canvas/widgets';
import type { DifficultyId } from '../src/game/difficulty';

const m = uniformMeasurer(0.5);

function buttonsOf(root: Widget): ButtonWidget[] {
  const found: ButtonWidget[] = [];
  const walk = (w: Widget): void => {
    if (w.kind === 'button') found.push(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

function paragraphsOf(root: Widget): number {
  let found = 0;
  const walk = (w: Widget): void => {
    if (w.kind === 'paragraph') found++;
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

/** The protocol cards: the DOM `.card` — tappable panels carrying a sigil mark. */
function cardsOf(root: Widget): PanelWidget[] {
  const found: PanelWidget[] = [];
  const walk = (w: Widget): void => {
    if (w.kind === 'panel' && w.card !== undefined && w.onTap) found.push(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

/** A card's displayed name: its biggest label. */
function cardName(card: PanelWidget): string {
  const labels = card.children.filter((c) => c.kind === 'label');
  let best = '';
  let size = -1;
  for (const l of labels) {
    if (l.kind === 'label' && l.size > size && !l.text.startsWith('PROTOCOL')) {
      best = l.text;
      size = l.size;
    }
  }
  return best;
}

function actions(seed: Partial<StarterActions> = {}): StarterActions {
  return {
    back(): void {},
    setDifficulty(): void {},
    setSort(): void {},
    toggleLoadout(): void {},
    toggleParty(): void {},
    setCompanionAuto(): void {},
    moveParty(): void {},
    start(): void {},
    ...seed,
  };
}

function tree(
  save: SaveData,
  acts: StarterActions = actions(),
  difficulty: DifficultyId = 'standard',
  sort: StarterSortId = 'default',
): Widget {
  const root = starterTree(save, { mode: 'campaign', difficulty, sort }, acts, 400, 800, m);
  layoutWidget(root, 0, 0, 400, m); // re-lay so nested probe rows carry final frames too
  return root;
}

/** The three sort chips by their labels. */
function sortChipsOf(root: Widget): ButtonWidget[] {
  const labels = [t('starter.sort.default'), t('starter.sort.frequent'), t('starter.sort.name')];
  return buttonsOf(root).filter((b) => labels.includes(b.text));
}

function starterNameOf(id: string): string {
  const starter = [...STARTERS, ...PROTOCOLS].find((s) => s.id === id);
  if (!starter) throw new Error(`unknown starter ${id}`);
  return starter.name;
}

describe('starterTree', () => {
  it('lists the five difficulty tiers with the chosen one highlighted', () => {
    const variants: string[] = [];
    buttonsOf(tree(defaultSave()))
      .filter((b) => b.sub?.includes('×'))
      .forEach((b) => variants.push(b.variant));
    expect(variants).toEqual(['primary', 'ghost', 'ghost', 'ghost', 'ghost']);

    const abyss = buttonsOf(tree(defaultSave(), actions(), 'abyss')).find((b) => b.sub?.includes('ABYSS'));
    expect(abyss?.variant).toBe('primary');
  });

  it('shows one big card per free starter, two to a row, each with its sigil and number', () => {
    const cards = cardsOf(tree(defaultSave()));
    expect(cards).toHaveLength(STARTERS.length);
    // Two-up like the DOM phone layout: the first pair shares a top edge and a height.
    expect(cards[0]?.y).toBe(cards[1]?.y);
    expect(cards[0]?.h).toBe(cards[1]?.h);
    expect(cards[0]?.w).toBeGreaterThan(150);
    // Every card leads with its PROTOCOL number and carries the protocol's sigil.
    for (const [i, card] of cards.entries()) {
      expect(card.children[0]?.kind).toBe('label');
      expect((card.children[0] as { text: string }).text).toBe(`PROTOCOL 0${i + 1}`);
      expect(card.children.some((c) => c.kind === 'sigil')).toBe(true);
    }
  });

  it('dispatches card taps to start with the tapped starter', () => {
    const started: string[] = [];
    const cards = cardsOf(
      tree(defaultSave(), actions({ start: (starter) => void started.push(starter.id) })),
    );
    cards[1]?.onTap?.();
    expect(started).toEqual([STARTERS[1]?.id]);
  });

  it('hides the loadout row when the player owns no supplies', () => {
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree(defaultSave()));
    expect(texts.some((line) => line.includes(t('shop.loadoutTitle')))).toBe(false);
  });

  it('shows loadout chips with slot usage when supplies are owned', () => {
    const save = defaultSave();
    save.economy.supplies = ['cache', 'spare'];
    save.economy.loadout = ['cache'];
    const texts: string[] = [];
    const chips: ButtonWidget[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label') texts.push(w.text);
      if (w.kind === 'button' && w.sub === undefined) chips.push(w);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree(save));
    expect(texts.some((line) => line.includes(t('shop.loadoutTitle')))).toBe(true);
    const carried = chips.find((b) => b.text === t('shop.supply.cache.name'));
    expect(carried?.variant).toBe('primary');
  });

  it('hides the party row until the save may carry a companion, then shows her controls', () => {
    const plain = defaultSave();
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree(plain));
    expect(texts.some((line) => line.includes(t('starter.partyTitle')))).toBe(false);

    // A bought companion opens the row at once; carry her and mark her manual.
    const save = defaultSave();
    save.economy.companions = [COMPANIONS[0]!.id];
    save.economy.party = [COMPANIONS[0]!.id];
    save.economy.partyManual = [COMPANIONS[0]!.id];
    texts.length = 0;
    const chips: ButtonWidget[] = [];
    const walk2 = (w: Widget): void => {
      if (w.kind === 'label') texts.push(w.text);
      if (w.kind === 'button') chips.push(w);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk2);
      if (w.kind === 'scroll') walk2(w.child);
    };
    walk2(tree(save));
    const seats = partySeats(save.economy.companions, save.records.bestCampaign, 0);
    expect(texts.some((line) => line.includes(t('shop.companion.seats', { used: 1, limit: seats })))).toBe(true);
    const name = chips.find((b) => b.text === t(`characterBoss.${COMPANIONS[0]!.id}.name`));
    expect(name?.variant).toBe('primary'); // carried
    expect(chips.some((b) => b.text === t('shop.companion.manual'))).toBe(true);
    expect(chips.some((b) => b.text === '‹' || b.text === '›')).toBe(true);
  });

  it('hides the sort chips until a shop protocol is owned, then marks the active one', () => {
    expect(sortChipsOf(tree(defaultSave()))).toHaveLength(0);

    const save = defaultSave();
    save.economy.protocols = ['chrono'];
    const chips = sortChipsOf(tree(save));
    expect(chips.map((b) => b.variant)).toEqual(['primary', 'ghost', 'ghost']);
  });

  it('reorders the cards under the frequent sort by picks, catalog order breaking ties', () => {
    const save = defaultSave();
    save.economy.protocols = ['chrono'];
    save.economy.picksByStarter = { barrage: 4 };
    const cards = cardsOf(tree(save, actions(), 'standard', 'frequent'));
    expect(cards.map(cardName)).toEqual([
      starterNameOf('barrage'),
      starterNameOf('blank'),
      starterNameOf('battery'),
      starterNameOf('element'),
      starterNameOf('chrono'),
    ]);
  });

  it('drops the description and the numbering once the roster goes compact', () => {
    const save = defaultSave();
    // Six cards — the compact threshold: three to a row, art + name + grant line only, no
    // description and no PROTOCOL number. The two screen paragraphs (sub + detail) remain.
    save.economy.protocols = PROTOCOLS.slice(0, 2).map((p) => p.id);
    const compact = cardsOf(tree(save));
    expect(compact).toHaveLength(6);
    expect(compact[0]?.y).toBe(compact[1]?.y);
    expect(compact[1]?.y).toBe(compact[2]?.y);
    expect(compact[3]?.y).toBeGreaterThan(compact[0]?.y ?? 0);
    expect(paragraphsOf(tree(save))).toBe(2);
    for (const card of compact) {
      expect(card.children.some((c) => c.kind === 'paragraph')).toBe(false);
      expect(card.children.some((c) => c.kind === 'label' && c.text.startsWith('PROTOCOL'))).toBe(false);
    }

    // Five cards stay big: every card keeps its description paragraph and its number.
    save.economy.protocols = PROTOCOLS.slice(0, 1).map((p) => p.id);
    const big = cardsOf(tree(save));
    expect(paragraphsOf(tree(save))).toBe(2 + 5);
    expect(big.filter((c) => c.children.some((k) => k.kind === 'label' && k.text.startsWith('PROTOCOL')))).toHaveLength(5);
  });
});
