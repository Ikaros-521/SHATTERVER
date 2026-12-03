/**
 * The draft screen: card contents, level notes, rarity tints and the reroll/skip pair.
 */
import { describe, expect, it } from 'vitest';
import { t } from '../src/core/i18n';
import { UPGRADES, UPGRADE_MAP } from '../src/game/upgrades/defs';
import { RARITY_INFO } from '../src/game/upgrades/present';
import type { UpgradeDef } from '../src/game/upgrades/types';
import { rarityName, upgradeName } from '../src/i18n/content';
import { uniformMeasurer } from '../src/ui/canvas/text';
import {
  hitTest,
  isTapTarget,
  layoutWidget,
  type ButtonWidget,
  type PanelWidget,
  type RowWidget,
  type Widget,
} from '../src/ui/canvas/widgets';
import { draftTree, type DraftActions, type DraftModel } from '../src/wechat/screens/draft';

const m = uniformMeasurer(0.5);

function options(): UpgradeDef[] {
  return [
    UPGRADE_MAP[UPGRADES[0]?.id as string] ?? (UPGRADES[0] as UpgradeDef),
    UPGRADES[1] as UpgradeDef,
    UPGRADES[2] as UpgradeDef,
  ];
}

function model(over: Partial<DraftModel> = {}): DraftModel {
  return {
    intro: false,
    code: '2-3',
    options: options(),
    levels: [0, 2, 5],
    crystals: 30,
    rerollCost: 25,
    skipReward: 15,
    banCosts: options().map(() => 30),
    armedBan: null,
    build: [{ id: options()[0]!.id, level: 2 }],
    armedDiscard: null,
    buildOpen: false,
    ...over,
  };
}

function actions(): {
  acts: DraftActions;
  state: { picked: string[]; rerolled: number; skipped: number; banned: string[]; toggles: number };
} {
  const state = { picked: [] as string[], rerolled: 0, skipped: 0, banned: [] as string[], toggles: 0 };
  const acts: DraftActions = {
    pick: (id) => state.picked.push(id),
    banArm: () => {},
    ban: (id) => state.banned.push(id),
    discardArm: () => {},
    discard: (id) => state.banned.push(id),
    reroll: () => state.rerolled++,
    skip: () => state.skipped++,
    toggleBuild: () => state.toggles++,
  };
  return { acts, state };
}

function buttons(root: Widget): ButtonWidget[] {
  const found: ButtonWidget[] = [];
  const walk = (w: Widget): void => {
    if (w.kind === 'button') found.push(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

/** The option cards: the DOM `.card` — rarity-tinted tappable panels, in offer order. */
function cards(root: Widget): PanelWidget[] {
  const found: PanelWidget[] = [];
  const walk = (w: Widget): void => {
    // A card is a tappable tinted panel; the build strip's tiles are buttons, not panels.
    if (w.kind === 'panel' && w.card !== undefined && w.onTap) found.push(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

/** Every label under a widget, depth-first. */
function labels(root: Widget): string[] {
  const found: string[] = [];
  const walk = (w: Widget): void => {
    if (w.kind === 'label') found.push(w.text);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

describe('draftTree', () => {
  it('builds one rarity-tinted card per option, laid out like the DOM phone card', () => {
    const { acts } = actions();
    const tree = draftTree(model(), acts, 400, 800, m);
    layoutWidget(tree, 0, 0, 400, m);
    const optionCards = cards(tree);
    expect(optionCards).toHaveLength(3);
    const first = optionCards[0]!;
    // Tinted by its rarity, and the whole card is the pick target.
    expect(first.card).toBe(RARITY_INFO[options()[0]!.rarity].color);
    expect(typeof first.onTap).toBe('function');
    // One body row: the leading sigil beside the text column.
    expect(first.children).toHaveLength(1);
    const body = first.children[0] as RowWidget;
    expect(body.children[0]?.kind).toBe('sigil');
    const text = labels(first);
    expect(text[0]).toBe(`${rarityName(options()[0]!.rarity)} · ${RARITY_INFO[options()[0]!.rarity].en}`);
    expect(text[1]).toBe(upgradeName(options()[0]!));
    // The ban pill sits at the rarity line's right — the DOM corner pill's row.
    const rarityRow = (body.children[1] as PanelWidget).children[0] as RowWidget;
    const bans = buttons(rarityRow).filter((b) => b.text.startsWith(t('draft.ban')));
    expect(bans).toHaveLength(1);
    expect(bans[0]?.text).toContain('◆30');
    // It sits at the row's right edge, not the left where the words are.
    expect(bans[0]!.x).toBeGreaterThan(rarityRow.x + rarityRow.w / 2);
  });

  it('words the level jump, NEW and maxed states like the DOM cards', () => {
    const texts = labels(draftTree(model(), actions().acts, 400, 800, m));
    expect(texts).toContain(t('draft.newUpgrade')); // level 0
    expect(texts.some((line) => line.includes('Lv 2 → 3'))).toBe(true); // mid-level
    expect(texts.some((line) => line.includes(t('draft.maxed')))).toBe(true); // at maxLevel
  });

  it('disables reroll when the crystals cannot cover the cost, and wires the actions', () => {
    const { acts, state } = actions();
    const all = buttons(draftTree(model({ crystals: 10 }), acts, 400, 800, m));
    const reroll = all.find((b) => b.text === t('draft.reroll'));
    const skip = all.find((b) => b.text === t('draft.skip'));
    expect(reroll?.disabled).toBe(true);
    expect(skip?.disabled).toBe(false);

    const rich = draftTree(model({ crystals: 100 }), acts, 400, 800, m);
    layoutWidget(rich, 0, 0, 400, m);
    cards(rich)[0]?.onTap?.();
    buttons(rich)
      .find((b) => b.text === t('draft.reroll'))
      ?.onTap();
    buttons(rich)
      .find((b) => b.text === t('draft.skip'))
      ?.onTap();
    expect(state.rerolled).toBe(1);
    expect(state.skipped).toBe(1);
    expect(state.picked).toEqual([options()[0]?.id]);
  });

  it('pressing the ban pill inside a card never falls through to the pick', () => {
    const { acts, state } = actions();
    const tree = draftTree(model(), acts, 400, 800, m);
    layoutWidget(tree, 0, 0, 400, m);
    const first = cards(tree)[0]!;
    // The deepest tap target under the pill is the pill itself, not the card around it.
    const pill = buttons(first).find((b) => b.text.startsWith(t('draft.ban')))!;
    const hit = hitTest(tree, pill.x + 2, pill.y + 2);
    expect(hit).toBe(pill);
    if (isTapTarget(hit)) hit.onTap();
    expect(state.picked).toEqual([]); // the card did not pick
    // A press on the card's name — a leaf with no action of its own — bubbles to the card.
    const nameY = (first.children[0] as RowWidget).y + 14;
    const onName = hitTest(tree, first.x + 100, nameY);
    expect(onName).toBe(first);
    if (isTapTarget(onName)) onName.onTap();
    expect(state.picked).toEqual([options()[0]?.id]);
  });

  it('uses the head-start eyebrow on the intro draft', () => {
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(draftTree(model({ intro: true, code: '' }), actions().acts, 400, 800, m));
    expect(texts).toContain(t('shop.headstartEyebrow'));
  });

  it('counts off a wave sector’s bonus on the drafts it granted, and nowhere else', () => {
    const texts: string[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'label') texts.push(w.text);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    const reward = { crystals: 150, shield: 1, picks: 3, pick: 2 };
    const lines = (over: Partial<DraftModel>): string[] => {
      texts.length = 0;
      walk(draftTree(model(over), actions().acts, 400, 800, m));
      return [...texts];
    };
    const bonus = (all: string[]): string | undefined =>
      all.find((text) => text.startsWith(t('draft.rewardTitle')));

    const texts2 = lines({ code: '5-1', reward });
    expect(texts2).toContain(t('draft.rewardEyebrow', { code: '5-1', n: 2, total: 3 }));
    expect(bonus(texts2)).toContain(t('draft.rewardCrystals', { n: 150 }));
    expect(bonus(texts2)).toContain(t('draft.rewardShield', { n: 1 }));
    expect(bonus(texts2)).toContain(t('draft.rewardPicks', { n: 3 }));

    // A full shield restored nothing: the line leaves it out rather than promising "+0".
    const full = lines({ reward: { ...reward, shield: 0 } });
    expect(bonus(full)).toBeDefined();
    expect(bonus(full)).not.toContain(t('draft.rewardShield', { n: 0 }));

    // Every other draft reads as it did.
    const plain = lines({});
    expect(plain).toContain(t('draft.eyebrow', { code: '2-3' }));
    expect(bonus(plain)).toBeUndefined();
    // So does the opening draft, whatever the model carries.
    const intro = lines({ intro: true, code: '', reward });
    expect(intro).toContain(t('shop.headstartEyebrow'));
    expect(bonus(intro)).toBeUndefined();
  });

  describe('the DOM phone draft parity', () => {
    it('folds the build strip by default, and the footer pill unfolds it', () => {
      const acts = actions();
      const root = draftTree(model({ build: [{ id: options()[0]!.id, level: 2 }] }), acts.acts, 400, 800, m);
      layoutWidget(root, 0, 0, 400, m);
      // Folded: no tiles anywhere.
      const tiles = buttons(root).filter((b) => b.sub?.startsWith('Lv'));
      expect(tiles).toHaveLength(0);
      // The footer's 丢弃 pill quotes the count and toggles.
      const pill = buttons(root).find((b) => b.text.startsWith(t('draft.buildToggle')));
      expect(pill).toBeDefined();
      expect(pill!.text).toContain('1');
      pill!.onTap();
      expect(acts.state.toggles).toBe(1);
    });

    it('styles the footer like the DOM: reroll primary, skip ghost', () => {
      const root = draftTree(model({ build: [] }), actions().acts, 400, 800, m);
      layoutWidget(root, 0, 0, 400, m);
      const reroll = buttons(root).find((b) => b.text === t('draft.reroll'))!;
      const skip = buttons(root).find((b) => b.text === t('draft.skip'))!;
      expect(reroll.variant).toBe('primary');
      expect(skip.variant).toBe('ghost');
      // No build: the 丢弃 pill stays out of the footer entirely.
      expect(buttons(root).some((b) => b.text.startsWith(t('draft.buildToggle')))).toBe(false);
    });
  });

  describe('draft build strip', () => {
    it('wraps a long build onto several lines instead of crushing every tile onto one', () => {
      // Eighteen owned upgrades: the old stretch-in-wrap row forced them all onto one line,
      // each tile crushed to ~16px (names unreadable, Lv numerals overlapping).
      const roster = UPGRADES.slice(0, 18).map((def, i) => ({ id: def.id, level: (i % 3) + 1 }));
      const acts = actions();
      const root = draftTree(model({ build: roster, buildOpen: true }), acts.acts, 400, 800, m);
      layoutWidget(root, 0, 0, 400, m);
      const tiles: ButtonWidget[] = [];
      const walk = (w: Widget): void => {
        if (w.kind === 'button' && w.sub?.startsWith('Lv')) tiles.push(w);
        if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
        if (w.kind === 'scroll') walk(w.child);
      };
      walk(root);
      expect(tiles).toHaveLength(18);
      // The tiles flowed onto more than one line...
      const ys = new Set(tiles.map((tile) => tile.y));
      expect(ys.size).toBeGreaterThan(1);
      // ...and each kept room for its own name: no tile narrower than its measured text.
      for (const tile of tiles) {
        const nameW = m.measure(tile.text, 11) + 16; // paddingH 8 both sides
        expect(tile.w).toBeGreaterThanOrEqual(nameW);
      }
    });
  });
});
