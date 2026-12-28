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
import { DRIVES, driveById } from '../src/game/drives';
import { starterDesc } from '../src/i18n/content';
import { starterTree, type StarterActions } from '../src/wechat/screens/starter';
import { uniformMeasurer } from '../src/ui/canvas/text';
import type { ButtonWidget, LabelWidget, PanelWidget, Widget } from '../src/ui/canvas/widgets';
import { layoutWidget } from '../src/ui/canvas/widgets';
import { DIFFICULTIES, type DifficultyId } from '../src/game/difficulty';
import { difficultyName } from '../src/i18n/content';
import { rgba } from '../src/ui/canvas/theme';

const m = uniformMeasurer(0.5);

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
function allCardsOf(root: Widget): PanelWidget[] {
  const found: PanelWidget[] = [];
  const walk = (w: Widget): void => {
    if (w.kind === 'panel' && w.card !== undefined && w.onTap) found.push(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

/** The card's sigil identity (`starter:<id>`), wherever it sits in the card. */
function cardMark(card: Widget): string | null {
  let id: string | null = null;
  const walk = (w: Widget): void => {
    if (w.kind === 'sigil' && id === null) id = w.id;
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
  };
  walk(card);
  return id;
}

/** The classic roster's cards: everything but the primary protocols' own grid. */
function cardsOf(root: Widget): PanelWidget[] {
  return allCardsOf(root).filter((card) => !driveById(cardMark(card)?.slice(8) ?? ''));
}

/** The primary protocols' cards (the DOM `#drive-grid`). */
function driveCardsOf(root: Widget): PanelWidget[] {
  return allCardsOf(root).filter((card) => !!driveById(cardMark(card)?.slice(8) ?? ''));
}

/** Every label under a widget. */
function labelsOf(w: Widget): string[] {
  return allLabelsOf(w).map((one) => one.text);
}

/** Every label widget under a widget. */
function allLabelsOf(w: Widget): LabelWidget[] {
  const out: LabelWidget[] = [];
  const walk = (one: Widget): void => {
    if (one.kind === 'label') out.push(one);
    if (one.kind === 'panel' || one.kind === 'row') one.children.forEach(walk);
    if (one.kind === 'scroll') walk(one.child);
  };
  walk(w);
  return out;
}

/** The first label under a widget with this exact text. */
function labelOf(w: Widget, text: string): LabelWidget | undefined {
  return allLabelsOf(w).find((one) => one.text === text);
}

/** Every paragraph's text under a widget. */
function paragraphsOfText(w: Widget): string[] {
  const out: string[] = [];
  const walk = (one: Widget): void => {
    if (one.kind === 'paragraph') out.push(one.text);
    if (one.kind === 'panel' || one.kind === 'row') one.children.forEach(walk);
    if (one.kind === 'scroll') walk(one.child);
  };
  walk(w);
  return out;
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
    toggleSpeed(): void {},
    toggleAutoOverdrive(): void {},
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
  const root = starterTree(
    save,
    { mode: 'campaign', difficulty, speed: 'normal', autoOverdrive: false, sort },
    acts,
    400,
    800,
    m,
  );
  layoutWidget(root, 0, 0, 400, m); // re-lay so nested probe rows carry final frames too
  return root;
}

/** The three sort chips by their labels: cutChip panels with an accent stroke while active. */
function sortChipsOf(root: Widget): PanelWidget[] {
  const labels = [t('starter.sort.default'), t('starter.sort.frequent'), t('starter.sort.name')];
  return chipsOf(root, labels);
}

/** The tappable cutChips whose subtree says one of `labels`. */
function chipsOf(root: Widget, labels: string[]): PanelWidget[] {
  const found: PanelWidget[] = [];
  const walk = (w: Widget): void => {
    if (
      w.kind === 'panel' &&
      w.onTap !== undefined &&
      w.children.some((c) => c.kind === 'label' && labels.includes(c.text))
    ) {
      found.push(w);
    }
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

function starterNameOf(id: string): string {
  const starter = [...STARTERS, ...PROTOCOLS].find((s) => s.id === id);
  if (!starter) throw new Error(`unknown starter ${id}`);
  return starter.name;
}

describe('starterTree', () => {
  it('lists the five difficulty tiers with the chosen one highlighted', () => {
    const names = DIFFICULTIES.map((tier) => difficultyName(tier));
    const chips = chipsOf(tree(defaultSave()), names);
    expect(chips).toHaveLength(DIFFICULTIES.length);
    for (const tier of DIFFICULTIES) {
      const chip = chips.find((c) =>
        c.children.some((c2) => c2.kind === 'label' && c2.text === difficultyName(tier)),
      );
      expect(chip?.box?.stroke).toBe(
        tier.id === 'standard' ? rgba(tier.color, 1) : 'rgba(255, 255, 255, 0.14)',
      );
    }

    const abyss = chipsOf(tree(defaultSave(), actions(), 'abyss'), names).find((c) =>
      c.children.some((c2) => c2.kind === 'label' && c2.text === difficultyName(DIFFICULTIES.at(-1)!)),
    );
    expect(abyss?.box?.stroke).toBe(rgba(DIFFICULTIES.at(-1)!.color, 1));
  });

  it('shows one big card per free starter, two to a row, each with its sigil and number', () => {
    const cards = cardsOf(tree(defaultSave()));
    expect(cards).toHaveLength(STARTERS.length);
    // Two-up like the DOM phone layout: the first pair shares a top edge and a height.
    expect(cards[0]?.y).toBe(cards[1]?.y);
    expect(cards[0]?.h).toBe(cards[1]?.h);
    expect(cards[0]?.w).toBeGreaterThan(150);
    // Every card carries its PROTOCOL number and the protocol's sigil.
    for (const [i, card] of cards.entries()) {
      const number = card.children.find((c) => c.kind === 'label' && c.text.startsWith('PROTOCOL'));
      expect((number as { text: string } | undefined)?.text).toBe(`PROTOCOL 0${i + 1}`);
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
    expect(carried?.textColor).toBe('gold');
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
    expect(texts.some((line) => line.includes(t('shop.companion.seats', { used: 1, limit: seats })))).toBe(
      true,
    );
    const name = chips.find((b) => b.text === t(`characterBoss.${COMPANIONS[0]!.id}.name`));
    expect(name?.textColor).toBe('gold'); // carried
    expect(chips.some((b) => b.text === t('shop.companion.manual'))).toBe(true);
    expect(chips.some((b) => b.text === '‹' || b.text === '›')).toBe(true);
  });

  it('gives a carried companion with more than the one skill a pill naming it, which takes the next of hers', () => {
    const save = defaultSave();
    save.economy.companions = ['hiyori', 'fox'];
    save.economy.party = ['hiyori', 'fox'];
    save.economy.partySkills = { hiyori: 'bolt' };
    const buttonsOf = (acts: StarterActions): ButtonWidget[] => {
      const found: ButtonWidget[] = [];
      const walk = (w: Widget): void => {
        if (w.kind === 'button') found.push(w);
        if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
        if (w.kind === 'scroll') walk(w.child);
      };
      walk(tree(save, acts));
      return found;
    };
    const taken: string[] = [];
    const chips = buttonsOf(
      actions({
        setCompanionSkill: (id: string): void => {
          taken.push(id);
        },
      }),
    );
    // Her pill names the skill chosen for her, and asks the shell for the next of hers.
    const pill = chips.find((b) => b.text === t('companion.hiyori.skills.bolt.name'));
    expect(pill).toBeDefined();
    pill?.onTap?.();
    expect(taken).toEqual(['hiyori']);
    // A companion with the one skill wears no pill, and without the door none is drawn at all.
    expect(chips.some((b) => b.text === t('companion.fox.skills.lanterns.name'))).toBe(false);
    expect(buttonsOf(actions()).some((b) => b.text === t('companion.hiyori.skills.bolt.name'))).toBe(false);
  });

  it('hides the sort chips until a shop protocol is owned, then marks the active one', () => {
    expect(sortChipsOf(tree(defaultSave()))).toHaveLength(0);

    const save = defaultSave();
    save.economy.protocols = ['chrono'];
    const chips = sortChipsOf(tree(save));
    expect(chips.map((b) => b.box?.stroke)).toEqual([
      'rgba(39, 224, 255, 1)',
      'rgba(255, 255, 255, 0.14)',
      'rgba(255, 255, 255, 0.14)',
    ]);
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
    // The two screen paragraphs (sub + detail), plus each primary protocol's own rule.
    expect(paragraphsOf(tree(save))).toBe(2 + DRIVES.length);
    for (const card of compact) {
      expect(card.children.some((c) => c.kind === 'paragraph')).toBe(false);
      expect(card.children.some((c) => c.kind === 'label' && c.text.startsWith('PROTOCOL'))).toBe(false);
    }

    // Five cards stay big: every card keeps its description paragraph, its grant-line
    // paragraph and its number.
    save.economy.protocols = PROTOCOLS.slice(0, 1).map((p) => p.id);
    const big = cardsOf(tree(save));
    expect(paragraphsOf(tree(save))).toBe(2 + DRIVES.length + 5 * 2);
    expect(
      big.filter((c) => c.children.some((k) => k.kind === 'label' && k.text.startsWith('PROTOCOL'))),
    ).toHaveLength(5);
  });
});

describe('starterTree: the primary protocols grid', () => {
  it('lists the five protocols over the classic roster, under their own captions', () => {
    const root = tree(defaultSave());
    const drives = driveCardsOf(root);
    expect(drives).toHaveLength(DRIVES.length);
    expect(drives.map((card) => driveById(cardMark(card)!.slice(8))!.id)).toEqual(DRIVES.map((d) => d.id));
    // Two to a line on a phone, the fifth on a row of its own — over an empty cell, so it keeps
    // its column's width and left edge instead of stretching across the line; all above the roster.
    expect(drives[0]?.y).toBe(drives[1]?.y);
    expect(drives[2]?.y).toBe(drives[3]?.y);
    expect(drives[2]?.y).toBeGreaterThan(drives[0]?.y ?? 0);
    expect(drives[4]?.w).toBeCloseTo(drives[0]!.w, 1);
    expect(drives[4]?.x).toBeCloseTo(drives[0]!.x, 5);
    const roster = cardsOf(root);
    expect(roster[0]?.y).toBeGreaterThan(drives[4]!.y + drives[4]!.h);
    const texts = labelsOf(root);
    expect(texts.indexOf(t('drive.primaries'))).toBeGreaterThanOrEqual(0);
    expect(texts.indexOf(t('drive.classic'))).toBeGreaterThan(texts.indexOf(t('drive.primaries')));
  });

  it('names each in its own colour, with its rule where a grant line goes, and starts on tap', () => {
    const started: string[] = [];
    const drives = driveCardsOf(tree(defaultSave(), actions({ start: (starter) => void started.push(starter.id) })));
    for (const [i, drive] of DRIVES.entries()) {
      const card = drives[i]!;
      expect(labelsOf(card)).toContain(drive.name);
      expect(paragraphsOfText(card)).toContain(starterDesc(drive));
      const name = labelOf(card, drive.name);
      expect(name?.colorOverride).toBe(rgba(drive.color, 1));
      card.onTap?.();
    }
    expect(started).toEqual(DRIVES.map((d) => d.id));
  });

  it('sorts the grid with the roster', () => {
    const save = defaultSave();
    save.economy.protocols = ['chrono'];
    save.economy.picksByStarter = { tidejet: 4, starcore: 2 };
    const ids = driveCardsOf(tree(save, actions(), 'standard', 'frequent')).map((card) => cardMark(card)!.slice(8));
    expect(ids.indexOf('tidejet')).toBe(0);
    expect(ids.indexOf('starcore')).toBe(1);
  });
});

/** The starter screen on the endless tab, laid out at a phone width. */
function endlessTree(
  save: SaveData,
  acts: StarterActions = actions(),
  speed: 'normal' | 'double' | 'triple' = 'normal',
  autoOverdrive = false,
): Widget {
  const root = starterTree(
    save,
    { mode: 'endless', difficulty: 'standard', speed, autoOverdrive, sort: 'default' },
    acts,
    400,
    800,
    m,
  );
  layoutWidget(root, 0, 0, 400, m); // re-lay so nested probe rows carry final frames too
  return root;
}

describe('starterTree: clock toggle', () => {
  const speedLabels = [t('starter.speedNormal'), t('starter.speedDouble'), t('starter.speedTriple')];

  it('shows the speed chip on the endless tab and taps through to toggleSpeed', () => {
    const toggles: number[] = [];
    const chip = chipsOf(
      endlessTree(defaultSave(), actions({ toggleSpeed: () => void toggles.push(1) }), 'normal'),
      speedLabels,
    )[0];
    expect(chip).toBeDefined();
    chip?.onTap?.();
    expect(toggles).toHaveLength(1);
  });

  it('lights the chip in its amber when a scaled pace is preselected', () => {
    for (const speed of ['double', 'triple'] as const) {
      const chip = chipsOf(endlessTree(defaultSave(), actions(), speed), [
        speed === 'double' ? t('starter.speedDouble') : t('starter.speedTriple'),
      ])[0];
      expect(chip?.box?.stroke, speed).toBe(rgba(0xffb84d, 1));
    }
  });

  it('hides the toggle on the campaign tab whatever the save says', () => {
    const save = defaultSave();
    save.settings.speed = 'triple';
    expect(chipsOf(tree(save), speedLabels)).toHaveLength(0);
  });
});

describe('starterTree: auto-overdrive toggle', () => {
  const autoLabel = t('starter.autoOd');
  /** The chip's small second line: the switch's state. */
  const stateOf = (chip: PanelWidget | undefined): string | undefined =>
    chip ? allLabelsOf(chip).find((one) => one.text !== autoLabel)?.text : undefined;

  it('stands on the campaign tab too, unlit and off by default', () => {
    const chip = chipsOf(tree(defaultSave()), [autoLabel])[0];
    expect(chip).toBeDefined();
    expect(chip?.box?.stroke).toBe('rgba(255, 255, 255, 0.14)');
    expect(stateOf(chip)).toBe(t('starter.autoOdOff'));
  });

  it('taps through to toggleAutoOverdrive', () => {
    const toggles: number[] = [];
    const chip = chipsOf(
      tree(defaultSave(), actions({ toggleAutoOverdrive: () => void toggles.push(1) })),
      [autoLabel],
    )[0];
    chip?.onTap?.();
    expect(toggles).toHaveLength(1);
  });

  it('lights in the overdrive cyan and says on when switched', () => {
    const chip = chipsOf(endlessTree(defaultSave(), actions(), 'normal', true), [autoLabel])[0];
    expect(chip?.box?.stroke).toBe(rgba(0x27e0ff, 1));
    expect(stateOf(chip)).toBe(t('starter.autoOdOn'));
  });

  it('shares the endless tab row with the clock toggle', () => {
    const root = endlessTree(defaultSave(), actions(), 'double');
    const auto = chipsOf(root, [autoLabel])[0];
    const speed = chipsOf(root, [t('starter.speedDouble')])[0];
    expect(speed).toBeDefined();
    // One centred line: the two chips sit on the same top edge, the clock first.
    expect(auto?.y).toBe(speed?.y);
    expect(speed!.x).toBeLessThan(auto!.x);
  });
});
