/**
 * The draft screen: card contents, level notes, rarity tints, the build strip and the footer.
 */
import { describe, expect, it } from 'vitest';
import { setLang, t } from '../src/core/i18n';
import { formatNumber } from '../src/core/math';
import { PIN_COST, PIN_MAX } from '../src/game/config';
import { UPGRADES, UPGRADE_MAP } from '../src/game/upgrades/defs';
import { RARITY_INFO } from '../src/game/upgrades/present';
import type { UpgradeDef } from '../src/game/upgrades/types';
import { rarityName, upgradeDescribe, upgradeName } from '../src/i18n/content';
import { rgba } from '../src/ui/canvas/theme';
import type { BoxStyle } from '../src/ui/canvas/surface';
import type { TextMeasurer } from '../src/ui/canvas/text';
import { uniformMeasurer } from '../src/ui/canvas/text';
import {
  hitTest,
  isTapTarget,
  layoutWidget,
  type ButtonWidget,
  type ChipWidget,
  type LabelWidget,
  type PanelWidget,
  type RowWidget,
  type TileWidget,
  type Widget,
} from '../src/ui/canvas/widgets';
import {
  draftTree,
  ruleSpans,
  type DraftActions,
  type DraftModel,
  type FocusMark,
} from '../src/wechat/screens/draft';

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
    pins: [],
    pinCost: PIN_COST,
    build: [{ id: options()[0]!.id, level: 2 }],
    armedDiscard: null,
    buildOpen: false,
    ...over,
  };
}

function actions(): {
  acts: DraftActions;
  state: {
    picked: string[];
    rerolled: number;
    skipped: number;
    banned: string[];
    pins: string[];
    toggles: number;
    armed: (string | null)[];
  };
} {
  const state = {
    picked: [] as string[],
    rerolled: 0,
    skipped: 0,
    banned: [] as string[],
    pins: [] as string[],
    toggles: 0,
    armed: [] as (string | null)[],
  };
  const acts: DraftActions = {
    pick: (id) => state.picked.push(id),
    banArm: (id) => state.armed.push(id),
    ban: (id) => state.banned.push(id),
    pinToggle: (id) => state.pins.push(id),
    discardArm: (id) => state.armed.push(id),
    discard: (id) => state.banned.push(id),
    reroll: () => state.rerolled++,
    skip: () => state.skipped++,
    toggleBuild: () => state.toggles++,
  };
  return { acts, state };
}

function walk(root: Widget, visit: (w: Widget) => void): void {
  const step = (w: Widget): void => {
    visit(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(step);
    if (w.kind === 'panel' && w.overlay) step(w.overlay);
    if (w.kind === 'scroll') step(w.child);
  };
  step(root);
}

function ofKind<K extends Widget['kind']>(root: Widget, kind: K): Extract<Widget, { kind: K }>[] {
  const found: Extract<Widget, { kind: K }>[] = [];
  walk(root, (w) => {
    if (w.kind === kind) found.push(w as Extract<Widget, { kind: K }>);
  });
  return found;
}

const buttons = (root: Widget): ButtonWidget[] => ofKind(root, 'button');
const tiles = (root: Widget): TileWidget[] => ofKind(root, 'tile');
const labels = (root: Widget): string[] => ofKind(root, 'label').map((l) => l.text);
const chips = (root: Widget): ChipWidget[] => ofKind(root, 'chip');
/** Every word on the screen: labels and paragraph stretches alike. */
function words(root: Widget): string[] {
  const found: string[] = [];
  walk(root, (w) => {
    if (w.kind === 'label' || w.kind === 'paragraph') found.push(w.text);
  });
  return found;
}

/** The option cards: the DOM `.card` — rarity-tinted tappable panels, in offer order. */
function cards(root: Widget): PanelWidget[] {
  const found: PanelWidget[] = [];
  walk(root, (w) => {
    if (w.kind === 'panel' && w.card !== undefined && w.onTap) found.push(w);
  });
  return found;
}

describe('ruleSpans', () => {
  it('turns the rule text’s <b> stretches into the DOM’s coloured bold, and strips any other tag', () => {
    const color = 0xffe14d;
    const spans = ruleSpans('命中释放<b>闪电链</b>，跳跃 <b>2</b> 个目标。<i>x</i>', color);
    expect(spans.map((s) => s.text)).toEqual(['命中释放', '闪电链', '，跳跃 ', '2', ' 个目标。x']);
    expect(spans[0]).toEqual({ text: '命中释放' });
    expect(spans[1]).toEqual({
      text: '闪电链',
      colorOverride: rgba(color, 1),
      weight: '800',
      glow: rgba(color, 0.65),
      glowBlur: 14,
    });
    expect(ruleSpans('没有标记', color)).toEqual([{ text: '没有标记' }]);
  });
});

describe('draftTree', () => {
  it('builds one rarity-tinted card per option, laid out like the DOM phone card', () => {
    const { acts } = actions();
    const tree = draftTree(model(), acts, 400, 800, m);
    layoutWidget(tree, 0, 0, 400, m);
    const optionCards = cards(tree);
    expect(optionCards).toHaveLength(3);
    const first = optionCards[0]!;
    const def = options()[0]!;
    const rarity = RARITY_INFO[def.rarity];
    // Tinted by its rarity, and the whole card is the pick target.
    expect(first.card).toBe(rarity.color);
    expect(typeof first.onTap).toBe('function');
    // One body row: the 76px art beside the text column, from the row's top (the grid's art row).
    expect(first.children).toHaveLength(1);
    const body = first.children[0] as RowWidget;
    expect(body.align).toBe('start');
    expect(body.children[0]?.kind).toBe('sigil');
    expect(body.children[0]!.w).toBe(76);
    // The text column spans the rest of the card's width, not a centred block of its own.
    const column = body.children[1] as PanelWidget;
    expect(column.x).toBe(76 + 12 + body.x);
    expect(column.x + column.w).toBe(first.x + first.w - 14);
    // The rarity line: the name in the rarity's colour, the English in the faint ink, 10px apart.
    const rarityLine = column.children[0] as RowWidget;
    const [name, en] = rarityLine.children as unknown as [
      { text: string; colorOverride?: string },
      { text: string; color: string; colorOverride?: string },
    ];
    expect(name.text).toBe(rarityName(def.rarity));
    expect(name.colorOverride).toBe(rgba(rarity.color, 1));
    expect(en.text).toBe(rarity.en);
    expect(en.color).toBe('inkFaint');
    expect(en.colorOverride).toBeUndefined();
    expect(rarityLine.gap).toBe(10);
    // The name, then the rule text with its bold stretches, then the level jump.
    expect(labels(column)[2]).toBe(upgradeName(def));
    const rule = ofKind(column, 'paragraph')[0]!;
    expect(rule.text).toBe(upgradeDescribe(def, 1).replace(/<[^>]+>/g, ''));
    expect(rule.spans?.some((span) => span.weight === '800')).toBe(true);
    expect(labels(column).at(-1)).toBe(t('draft.newUpgrade'));
  });

  it('lights the NEW note like the DOM (.card-level.new), and leaves a level jump unlit', () => {
    const { acts } = actions();
    // The note is the card body's last label; the corner overlay (the pin's price) is not body.
    const notes = cards(draftTree(model(), acts, 400, 800, m)).map((card) =>
      card.children.flatMap((child) => ofKind(child, 'label')).at(-1)!,
    );
    expect(notes[0]!.text).toBe(t('draft.newUpgrade'));
    expect(notes[0]!.colorOverride).toBe('#7dffe0');
    expect(notes[0]!.glow).toBe('rgba(125, 255, 224, 0.7)');
    expect(notes[1]!.text).toBe('Lv 2 → 3');
    expect(notes[1]!.glow).toBeUndefined();
    expect(notes[1]!.color).toBe('inkDim');
    // The max level says so.
    const maxed = cards(draftTree(model({ levels: [0, 0, 99] }), acts, 400, 800, m));
    const maxedNote = maxed[2]!.children.flatMap((child) => ofKind(child, 'label')).at(-1)!;
    expect(maxedNote.text).toContain(t('draft.maxed'));
  });

  it('disables reroll when the crystals cannot cover the cost, and wires the actions', () => {
    const { acts, state } = actions();
    const poor = draftTree(model({ crystals: 10 }), acts, 400, 800, m);
    const reroll = buttons(poor).find((b) => b.text === t('draft.reroll'));
    const skip = buttons(poor).find((b) => b.text === t('draft.skip'));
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

  it('pressing the ban tag in the card’s corner never falls through to the pick', () => {
    const { acts, state } = actions();
    const tree = draftTree(model(), acts, 400, 800, m);
    layoutWidget(tree, 0, 0, 400, m);
    const first = cards(tree)[0]!;
    // The corners are one transparent overlay row over the card's whole top edge — the pin
    // pill on the left shoulder, the ban tag pinned 6px in from the top-right (the DOM's
    // `position: absolute; top: 6px; right: 6px`), over the corner of the text column.
    const corners = buttons(first.overlay as Widget);
    const tag = corners.find((b) => b.text === `${t('draft.ban')} ◆30`)!;
    expect(tag.pill).toBe(true);
    // The corners panel rides the card's border box with its own 10/8 inset — the DOM card's
    // 10px corner gap, carried over.
    expect(tag.x + tag.w).toBe(first.x + first.w - 10);
    expect(tag.y).toBe(first.y + 8);
    expect(tag.x).toBeGreaterThan(first.x + first.w - 90);
    // The deepest tap target under the tag is the tag itself, not the card around it.
    const hit = hitTest(tree, tag.x + 2, tag.y + 2);
    expect(hit).toBe(tag);
    if (isTapTarget(hit)) hit.onTap();
    expect(state.picked).toEqual([]); // the card did not pick
    expect(state.armed).toEqual([options()[0]!.id]);
    // Armed, the corner shows the confirm pair: the gold confirm, a ghost way back.
    const asked = cards(draftTree(model({ armedBan: options()[0]!.id }), acts, 400, 800, m))[0]!;
    // (The pin pill shares the corner row and carries no variant of its own, so the pair is
    // found by its words, not by variant.)
    const pair = buttons(asked.overlay as Widget).filter(
      (b) => b.text === `${t('draft.banConfirm')} ◆30` || b.text === t('draft.banCancel'),
    );
    expect(pair.map((b) => b.variant)).toEqual(['gold', 'ghost']);
    expect(pair[0]!.text).toBe(`${t('draft.banConfirm')} ◆30`);
    // A press on the card's name — a leaf with no action of its own — bubbles to the card.
    const onName = hitTest(tree, first.x + 100, first.y + 60);
    expect(onName).toBe(first);
    if (isTapTarget(onName)) onName.onTap();
    expect(state.picked).toEqual([options()[0]?.id]);
  });

  it('the pin pill pins from its own corner, and the empty middle still picks the card', () => {
    const { acts, state } = actions();
    const tree = draftTree(model(), acts, 400, 800, m);
    layoutWidget(tree, 0, 0, 400, m);
    const first = cards(tree)[0]!;
    const pin = buttons(first.overlay as Widget).find((b) => b.text.startsWith(t('draft.pin')))!;
    expect(pin.pill).toBe(true);
    expect(pin.x).toBe(first.x + 10);
    expect(pin.y).toBe(first.y + 8);
    const hit = hitTest(tree, pin.x + 2, pin.y + 2);
    expect(hit).toBe(pin);
    if (isTapTarget(hit)) hit.onTap();
    expect(state.pins).toEqual([options()[0]!.id]); // pinned, not picked
    expect(state.picked).toEqual([]);
    // A pinned card's pill fills: the same word, the fill reads the state.
    const pinned = cards(draftTree(model({ pins: [options()[0]!.id] }), acts, 400, 800, m))[0]!;
    const again = buttons(pinned.overlay as Widget).find((b) => b.text === t('draft.pin'))!;
    expect(again.fillOverride).toBe('rgba(39, 224, 255, 0.22)');
    // And the row's empty middle hands the press to the card, as the old overlay did.
    const mid = hitTest(tree, first.x + first.w / 2, pin.y + 2);
    expect(mid).toBe(first);
    if (isTapTarget(mid)) mid.onTap();
    expect(state.picked).toEqual([options()[0]?.id]);
  });

  it('the pin pill carries its price beside it, and dims while no pin can go', () => {
    const { acts } = actions();
    const pillOf = (tree: Widget, index: number): ButtonWidget =>
      buttons(cards(tree)[index]!.overlay as Widget).find((b) => b.text === t('draft.pin'))!;
    const priceOf = (tree: Widget, index: number): LabelWidget | undefined =>
      ofKind(cards(tree)[index]!.overlay as Widget, 'label').find((l) => l.text.startsWith('◆'));
    // Affordable: the word — and beside it, not inside it, the price of asking for it.
    const open = draftTree(model({ crystals: PIN_COST }), acts, 400, 800, m);
    expect(pillOf(open, 0).text).toBe(t('draft.pin'));
    expect(priceOf(open, 0)?.text).toBe(`◆${formatNumber(PIN_COST)}`);
    expect(pillOf(open, 0).disabled).toBe(false);
    // One crystal short: dimmed, like the ban's tag.
    expect(pillOf(draftTree(model({ crystals: PIN_COST - 1 }), acts, 400, 800, m), 0).disabled).toBe(true);
    // Both slots standing: a pinned pill still unpins (the word alone, no price to pay); the
    // third cannot pin.
    const full = model({
      pins: options()
        .slice(0, PIN_MAX)
        .map((def) => def.id),
    });
    const tree = draftTree(full, acts, 400, 800, m);
    for (let i = 0; i < PIN_MAX; i++) {
      expect(pillOf(tree, i).text).toBe(t('draft.pin'));
      expect(pillOf(tree, i).disabled).toBe(false);
      expect(priceOf(tree, i)).toBeUndefined();
    }
    expect(pillOf(tree, PIN_MAX).disabled).toBe(true);
  });

  it('the pin corner stops short of the rarity line in every language', () => {
    // Device-shaped metrics: kana, han and the crystal glyph run a full em, digits and Latin a
    // little over half. The half-em-every-character stand-in hides how wide a corner really is.
    const device: TextMeasurer = {
      measure: (text, size) =>
        [...text].reduce(
          (sum, ch) => sum + size * (/[\u2e80-\u9fff\uf900-\ufaff\u25c6]/.test(ch) ? 1 : 0.58),
          0,
        ),
    };
    const { acts } = actions();
    try {
      for (const lang of ['zh', 'en', 'ja', 'ko'] as const) {
        setLang(lang);
        const tree = draftTree(model({ crystals: PIN_COST }), acts, 400, 800, device);
        layoutWidget(tree, 0, 0, 400, device);
        for (const [index, card] of cards(tree).entries()) {
          const overlay = card.overlay as Widget;
          const pill = buttons(overlay).find((b) => b.text === t('draft.pin'))!;
          const price = ofKind(overlay, 'label').find((l) => l.text === `◆${formatNumber(PIN_COST)}`)!;
          // The price stands beside its pill, on the pill's line…
          expect(price.x).toBeGreaterThanOrEqual(pill.x + pill.w);
          expect(price.y).toBeGreaterThanOrEqual(pill.y);
          expect(price.y + price.h).toBeLessThanOrEqual(pill.y + pill.h);
          // …and the whole corner ends before the text column, where the rarity line begins.
          const rarityLine = ofKind(card, 'label').find(
            (l) => l.text === rarityName(options()[index]!.rarity),
          )!;
          expect(Math.max(pill.x + pill.w, price.x + price.w)).toBeLessThan(rarityLine.x);
        }
      }
    } finally {
      setLang('zh');
    }
  });

  it('uses the head-start eyebrow on the intro draft', () => {
    const texts = labels(draftTree(model({ intro: true, code: '' }), actions().acts, 400, 800, m));
    expect(texts).toContain(t('shop.headstartEyebrow'));
  });

  it('counts off a wave sector’s bonus on the drafts it granted, and nowhere else', () => {
    const reward = { crystals: 150, shield: 1, picks: 3, pick: 2 };
    const chipsOf = (over: Partial<DraftModel>): string[] =>
      chips(draftTree(model(over), actions().acts, 400, 800, m)).map((c) => c.text);
    const textsOf = (over: Partial<DraftModel>): string[] =>
      labels(draftTree(model(over), actions().acts, 400, 800, m));

    expect(textsOf({ code: '5-1', reward })).toContain(
      t('draft.rewardEyebrow', { code: '5-1', n: 2, total: 3 }),
    );
    expect(textsOf({ code: '5-1', reward })).toContain(t('draft.rewardTitle'));
    expect(chipsOf({ code: '5-1', reward })).toEqual([
      t('draft.rewardCrystals', { n: 150 }),
      t('draft.rewardShield', { n: 1 }),
      t('draft.rewardPicks', { n: 3 }),
    ]);
    // The chips wear their own colours: gold crystals, mint shield, accent picks.
    const colours = ofKind(draftTree(model({ reward }), actions().acts, 400, 800, m), 'chip').map(
      (c) => c.color,
    );
    expect(colours).toEqual([0xffc93c, 0x7dffe0, 0x27e0ff]);

    // A full shield restored nothing: the line leaves it out rather than promising "+0".
    expect(chipsOf({ reward: { ...reward, shield: 0 } })).toHaveLength(2);

    // Every other draft reads as it did.
    expect(textsOf({})).toContain(t('draft.eyebrow', { code: '2-3' }));
    expect(chipsOf({})).toEqual([]);
    // So does the opening draft, whatever the model carries.
    expect(textsOf({ intro: true, code: '', reward })).toContain(t('shop.headstartEyebrow'));
    expect(chipsOf({ intro: true, code: '', reward })).toEqual([]);
  });

  it('stands a short table in the middle of the viewport, and scrolls a tall one from the top', () => {
    const short = draftTree(model(), actions().acts, 400, 800, m);
    layoutWidget(short, 0, 0, 400, m);
    const column = (short as { child: PanelWidget }).child;
    expect(short.kind).toBe('scroll');
    // The DOM `.screen > *` margin: auto — the block is centred while it fits.
    expect(column.y).toBeCloseTo((800 - column.h) / 2, 0);
    expect(column.h).toBeLessThan(800);
    // Eighteen cards cannot fit: the column starts at the top edge and scrolls.
    const many = draftTree(model({ options: UPGRADES.slice(0, 18) }), actions().acts, 400, 800, m);
    layoutWidget(many, 0, 0, 400, m);
    const tall = (many as { child: PanelWidget }).child;
    expect(tall.y).toBe(0);
    expect((many as { contentH: number }).contentH).toBeGreaterThan(800);
  });

  describe('the DOM phone draft parity', () => {
    it('folds the build strip by default, and the footer pill unfolds it', () => {
      const acts = actions();
      const root = draftTree(model({ build: [{ id: options()[0]!.id, level: 2 }] }), acts.acts, 400, 800, m);
      layoutWidget(root, 0, 0, 400, m);
      // Folded (quick-closed): no tiles anywhere.
      expect(tiles(root)).toHaveLength(0);
      // The footer's 丢弃 pill reads as the DOM's — the count rides in its tooltip, not its face.
      const pill = buttons(root).find((b) => b.text === t('draft.buildToggle'));
      expect(pill).toBeDefined();
      pill!.onTap();
      expect(acts.state.toggles).toBe(1);
      // Open: one 44px sigil tile per owned upgrade, each with its removal cross.
      const open = draftTree(model({ buildOpen: true }), acts.acts, 400, 800, m);
      layoutWidget(open, 0, 0, 400, m);
      expect(tiles(open)).toHaveLength(1);
      expect(tiles(open)[0]).toMatchObject({ id: options()[0]!.id, level: 2, size: 44, cross: true });
    });

    it('styles the footer like the DOM: reroll primary with its price chip, skip ghost with a gold gain', () => {
      const root = draftTree(model({ build: [] }), actions().acts, 400, 800, m);
      layoutWidget(root, 0, 0, 400, m);
      const reroll = buttons(root).find((b) => b.text === t('draft.reroll'))!;
      const skip = buttons(root).find((b) => b.text === t('draft.skip'))!;
      expect(reroll.variant).toBe('primary');
      expect(reroll.chip?.text).toBe('◆ 25');
      expect(reroll.padV).toBe(12);
      expect(skip.variant).toBe('ghost');
      expect(skip.chip?.text).toBe('+◆ 15');
      expect(skip.chip?.colorOverride).toBe(rgba(0xffd24a, 1));
      // The three keep one line, centred, inside the column.
      const foot = ofKind(root, 'row').at(-1)!;
      expect(foot.w).toBe(400 - 28);
      for (const b of buttons(root)) expect(b.y + b.h).toBeLessThanOrEqual(foot.y + foot.h + 0.5);
      // An opening pick is forfeited when skipped, not traded: no promise of crystals.
      const intro = buttons(draftTree(model({ intro: true, build: [] }), actions().acts, 400, 800, m));
      expect(intro.find((b) => b.text === t('draft.skip'))!.chip).toBeUndefined();
      // No build: the 丢弃 pill stays out of the footer entirely.
      expect(buttons(root).some((b) => b.text === t('draft.buildToggle'))).toBe(false);
    });

    it('carries the header like the DOM: eyebrow, tracked title, the stone and count at the right', () => {
      const { acts } = actions();
      const root = draftTree(model({ crystals: 1234 }), acts, 400, 800, m);
      layoutWidget(root, 0, 0, 400, m);
      const [eyebrow, title] = ofKind(root, 'label');
      expect(eyebrow.text).toBe('SECTOR 2-3 CLEAR');
      expect(title.text).toBe(t('draft.title'));
      // `.screen h2`: clamp(24px, 3.6vh, 38px) — 28.8px at 800 tall, tracked 0.08em.
      expect(title.size).toBeCloseTo(28.8, 5);
      expect(title.spacing).toBeCloseTo(28.8 * 0.08, 5);
      const gem = ofKind(root, 'gem')[0]!;
      const count = ofKind(root, 'label').find((l) => l.text === formatNumber(1234))!;
      expect(gem.color).toBe(0xffd24a);
      expect(gem.y + gem.h / 2).toBeCloseTo(count.y + count.h / 2, 5); // the pair is centred as one
      expect(count.x + count.w).toBeCloseTo(400 - 14, 5); // at the column's right edge
    });
  });

  describe('draft build strip', () => {
    it('runs a long build along one scrollable row, each tile keeping its 44px', () => {
      // Eighteen owned upgrades: one row of 44px tiles that scrolls sideways past the strip's
      // edge, as the DOM's overflow-x strip does — never crushed, never wrapped into a tall block.
      const roster = UPGRADES.slice(0, 18).map((def, i) => ({ id: def.id, level: (i % 3) + 1 }));
      const root = draftTree(model({ build: roster, buildOpen: true }), actions().acts, 400, 800, m);
      layoutWidget(root, 0, 0, 400, m);
      const found = tiles(root);
      expect(found).toHaveLength(18);
      expect(new Set(found.map((tile) => tile.y)).size).toBe(1);
      for (const tile of found) expect(tile.w).toBe(44);
      const strip = ofKind(root, 'scroll').find((s) => s.axis === 'x')!;
      expect(strip.contentW).toBeGreaterThan(strip.w);
      expect((strip.child as RowWidget).children[0]!.x).toBe(strip.x); // scrolled to its start
      // Strongest first, as the DOM's owned list: by rarity, then by id.
      const ranks = found.map((tile) => RARITY_INFO[UPGRADE_MAP[tile.id]!.rarity].rank);
      expect([...ranks].sort((a, b) => b - a)).toEqual(ranks);
    });

    it('asks before a discard, and says why a level another upgrade stands on cannot go', () => {
      const { acts, state } = actions();
      // explosive Lv1 carries chainreaction, which requires it: explosive is locked.
      const build = [
        { id: 'explosive', level: 1 },
        { id: 'chainreaction', level: 1 },
      ];
      const locked = draftTree(model({ build, buildOpen: true }), acts, 400, 800, m);
      const byId = new Map(tiles(locked).map((tile) => [tile.id, tile]));
      expect(byId.get('explosive')).toMatchObject({ locked: true, cross: false });
      expect(byId.get('chainreaction')).toMatchObject({ locked: false, cross: true });

      // Asking on explosive — the level chainreaction stands on — is refused before anything
      // moves: the question stays up in gold, names the holder, and only offers its way back.
      const lockedAsk = draftTree(
        model({ build, buildOpen: true, armedDiscard: 'explosive' }),
        acts,
        400,
        800,
      );
      const said = words(lockedAsk);
      expect(said).toContain(
        t('draft.discardLocked', {
          name: upgradeName(UPGRADE_MAP['explosive']!),
          deps: upgradeName(UPGRADE_MAP['chainreaction']!),
        }),
      );
      const back = buttons(lockedAsk).filter((b) => b.text === t('draft.discardBack'));
      expect(back).toHaveLength(1);
      expect(buttons(lockedAsk).some((b) => b.variant === 'danger')).toBe(false);
      // A free level asks its plain question and confirms the drop.
      // A free level asks its plain question and confirms the drop.
      const free = draftTree(
        model({ build, buildOpen: true, armedDiscard: 'chainreaction' }),
        acts,
        400,
        800,
      );
      expect(words(free).some((line) => line.includes(upgradeName(UPGRADE_MAP['chainreaction']!)))).toBe(
        true,
      );
      const confirm = buttons(free).find((b) => b.text === t('draft.discardConfirm'))!;
      expect(confirm.variant).toBe('danger');
      confirm.onTap();
      expect(state.banned).toEqual(['chainreaction']);
    });
  });
});

describe('draftTree: the build lab marks', () => {
  type Small = LabelWidget & { y: number };
  /**
   * A card's 12px lines: its lab marks, then the level note they sit over (the column's last
   * small label, whichever wording it takes).
   */
  function smallLines(card: Widget): { marks: Small[]; level: Small } {
    const small = ofKind(card, 'label').filter((l): l is Small => l.size === 12);
    return { marks: small.slice(0, -1), level: small.at(-1)! };
  }

  it('prints each option’s marks above its level line, each in its own colour', () => {
    const focus: FocusMark[][] = [
      [{ text: '◇ 分裂协议 · 还差 2 级', color: 0x58edff }],
      [],
      [
        { text: '弧光斩 · 精准校准', color: 0x82ffe2 },
        { text: '烟花盛宴', color: 0xffd24a },
      ],
    ];
    const tree = draftTree(model({ focus }), actions().acts, 400, 800, m);
    const [first, bare, third] = cards(tree);
    const a = smallLines(first!);
    const b = smallLines(bare!);
    const c = smallLines(third!);
    expect(a.marks.map((l) => l.text)).toEqual(['◇ 分裂协议 · 还差 2 级']);
    expect(b.marks).toEqual([]);
    expect(c.marks.map((l) => l.text)).toEqual(['弧光斩 · 精准校准', '烟花盛宴']);
    expect(a.marks[0]!.colorOverride).toBe(rgba(0x58edff, 1));
    expect(c.marks[1]!.colorOverride).toBe(rgba(0xffd24a, 1));
    // The marks close higher than the level note they sit over.
    expect(a.marks[0]!.y).toBeLessThan(a.level.y);
    expect(c.marks[1]!.y).toBeLessThan(c.level.y);
  });

  it('gives a card the tracked path still wants the path’s edge, glow and top bar', () => {
    const path = 0x58edff;
    const focus: FocusMark[][] = [[], [{ text: '◇ 分裂协议', color: path, needed: true }], []];
    const tree = draftTree(model({ focus }), actions().acts, 400, 800, m);
    const [plain, needed, other] = cards(tree) as (PanelWidget & { box?: BoxStyle })[];
    expect(needed!.box).toMatchObject({
      stroke: rgba(path, 1),
      glow: rgba(path, 1),
      topBar: rgba(path, 1),
    });
    // A card nobody waits on keeps the rarity preset: no face of its own.
    expect(plain!.box).toBeUndefined();
    expect(other!.box).toBeUndefined();
  });
});
