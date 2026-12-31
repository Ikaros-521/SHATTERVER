/**
 * The draft screen (选择一项强化) as a widget tree.
 *
 * The DOM phone draft at canvas fidelity. The `.screen` is a 14px-padded scroll that stands its
 * content in the middle of the viewport while it fits (the DOM `margin: auto`) and scrolls from
 * the top once it outgrows it. The header: eyebrow and title on the left, the crystal balance's
 * stone and count at the right; a wave sector's clear bonus as a line of chips under it. Each card
 * is the phone's 76px grid — the sigil in a leading column, and beside it the rarity line (its
 * name in the rarity's colour, its English in the faint ink) over the name, the rule text with its
 * coloured bold stretches, and the level jump — under a rarity-tinted face, with the ban tag in
 * the card's free corner. The build lab's marks ride above the level jump, one line each in
 * their own colour (the DOM `.lab-focus`); a card the tracked path still wants wears the path's
 * edge and a bar along its top (the `.lab-needed`). The build strip stays folded behind the footer's 「丢弃」 pill; open, it
 * is one sigil tile per owned upgrade, and a tap on a tile raises the discard question over the
 * strip. The footer is the reroll (primary, its price in a chip) and the skip (ghost, its reward
 * in a gold chip). Pure view: the shell owns the session and rebuilds this tree after every
 * pick/reroll/skip.
 */

import { t } from '../../core/i18n';
import { formatNumber } from '../../core/math';
import { PIN_MAX } from '../../game/config';
import type { SectorReward } from '../../game/session';
import { dependentsBrokenBy, losesRequirement } from '../../game/upgrades/draft';
import { mix } from '../../ui/canvas/theme';
import type { UpgradeDef } from '../../game/upgrades/types';
import { RARITY_INFO, upgradeColor } from '../../game/upgrades/present';
import { UPGRADE_MAP } from '../../game/upgrades/defs';
import { rarityName, upgradeDescribe, upgradeName } from '../../i18n/content';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  chip,
  crystalCount,
  eyebrow,
  heading,
  hscroll,
  label,
  layoutWidget,
  panel,
  paragraph,
  row,
  scroll,
  sigil,
  spacer,
  tile,
  type ParagraphSpan,
  type Widget,
} from '../../ui/canvas/widgets';

export interface DraftModel {
  openSupply?: () => void;
  /** `intro` marks the head-start draft shown before sector one opens. */
  intro: boolean;
  /** The cleared sector's display code (`1-4`); empty on the intro draft. */
  code: string;
  options: UpgradeDef[];
  amplifiers?: UpgradeDef[];
  /** Levels of each option in the run so far, option-index-aligned. */
  levels: number[];
  crystals: number;
  rerollCost: number;
  skipReward: number;
  /** The bonus a wave sector's clear granted, on each of the drafts it paid for; absent otherwise. */
  reward?: SectorReward | null;
  /** What banning each option costs right now, option-index-aligned. */
  banCosts: number[];
  /** The option with an open ban confirm (its tag shows the confirm pair), or null. */
  armedBan: string | null;
  /** The cards pinned on this table (`Session.pins`): the pill on each card reads itself against this. */
  pins: string[];
  /** What pinning a card costs (`Session.pinCost`). */
  pinCost: number;
  /** The run's owned upgrades (id + level) — the draft's build strip. */
  build: { id: string; level: number }[];
  /** The owned upgrade with an open discard confirm, or null. */
  armedDiscard: string | null;
  /** True while the build strip stands open (the DOM phone's quick-fold state). */
  buildOpen: boolean;
  /**
   * The build lab's marks per option, option-index-aligned (the DOM `.lab-focus` lines): the
   * tracked path's, a primary protocol's own upgrade note, the 融合 a card completes. Absent or
   * empty when the run carries none.
   */
  focus?: FocusMark[][];
}

/** One lab mark on a card's level line. */
export interface FocusMark {
  text: string;
  /** 0xRRGGBB: the path's, the protocol's or the 融合's own colour. */
  color: number;
  /** True on the tracked path's mark: the card itself wears the path's edge and top bar. */
  needed?: boolean;
}

export interface DraftActions {
  pick(id: string): void;
  reroll(): void;
  skip(): void;
  /** Opens (id) or closes (null) the ban confirm over one offered card. */
  banArm(id: string | null): void;
  /** Confirms the ban: pays the cost and drops the card off this run's pool. */
  ban(id: string): void;
  /** Pins or unpins one offered card, for crystals: it then stays on the table through rerolls. */
  pinToggle(id: string): void;
  /** Opens (id) or closes (null) the discard confirm over one owned upgrade. */
  discardArm(id: string | null): void;
  /** Confirms the discard: the upgrade drops one level (or leaves at its last). */
  discard(id: string): void;
  /** Folds the build strip open or shut (the footer's 「丢弃」 pill). */
  toggleBuild(): void;
}

/** `#0c1026` / `#060816`: the two navies a card's gradient runs between (see `widgets` `card`). */
const CARD_NAVY = 0x0c1026;
const CARD_DARK = 'rgba(6, 8, 22, 0.98)';

/** The DOM phone card's grid: the art column and the gap before the text. */
const ART = 76;
const ART_GAP = 12;
/** Line boxes of the text column, as multiples of their font size (`.card-rarity` 1.38, `.card-name` 1.2). */
const RARITY_LINE = 1.38;
const NAME_LINE = 1.2;

/** `clamp(lo, vh, hi)` over the viewport's height — the DOM's `clamp(lo, Xvh, hi)`. */
function vh(lo: number, share: number, hi: number, viewportH: number): number {
  return Math.max(lo, Math.min(hi, viewportH * share));
}

/**
 * `upgradeDescribe` is HTML for the DOM cards: its `<b>`s mark the changed numbers and keywords,
 * which the DOM draws in the upgrade's colour at weight 800 with a glow. Canvas draws raw text,
 * so the markup becomes styled stretches here; any other tag comes off.
 */
export function ruleSpans(html: string, color: number): ParagraphSpan[] {
  const spans: ParagraphSpan[] = [];
  const tint = rgba(color, 1);
  for (const part of html.split(/(<b>.*?<\/b>)/g)) {
    if (!part) continue;
    const bold = part.startsWith('<b>') && part.endsWith('</b>');
    const text = part.replace(/<[^>]+>/g, '');
    if (!text) continue;
    spans.push(
      bold ? { text, colorOverride: tint, weight: '800', glow: rgba(color, 0.65), glowBlur: 14 } : { text },
    );
  }
  return spans;
}

export function draftTree(
  model: DraftModel,
  actions: DraftActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  // The `.screen`'s padding: 14px on a phone, 24px past its breakpoint.
  const pad = width <= 560 ? 14 : 24;
  const accent = 0x27e0ff;
  const gold = 0xffd24a;
  const reward = model.intro ? null : (model.reward ?? null);
  const owned: Record<string, number> = {};
  for (const entry of model.build) owned[entry.id] = entry.level;

  const children: Widget[] = [
    // The DOM `.draft-head`: eyebrow + title on the left, the crystal balance big at the right.
    row(
      [
        panel(
          [
            eyebrow(
              model.intro
                ? t('shop.headstartEyebrow')
                : reward
                  ? t('draft.rewardEyebrow', { code: model.code, n: reward.pick, total: reward.picks })
                  : t('draft.eyebrow', { code: model.code }),
            ),
            spacer(6),
            heading(t('draft.title'), height),
          ],
          { padding: 0, gap: 0, bg: false, stroke: false, fit: true },
        ),
        spacer(0, { flex: true }),
        model.openSupply ? button(t('pause.exchange'), model.openSupply, {
          size: 12, sub: '◆ ' + formatNumber(model.crystals), subSize: 12, subSpacing: 0,
          paddingH: 8, paddingV: 5, variant: 'gold',
        }) : crystalCount(formatNumber(model.crystals), 22),
      ],
      { gap: 16, align: 'center' },
    ),
  ];
  // What the sector's clear paid, on one line of chips under the heading. The DOM lets that
  // line pull itself up into the heading's margin (a negative top margin), then spaces the
  // cards off it by the same margin again.
  const headGap = vh(14, 0.026, 26, height);
  if (reward) {
    const chips: Widget[] = [
      label(t('draft.rewardTitle'), {
        size: 12,
        color: 'gold',
        weight: '800',
        spacing: 12 * 0.24,
        lineHeight: 1.5,
      }),
      chip(t('draft.rewardCrystals', { n: formatNumber(reward.crystals) }), 0xffc93c, {
        size: 12,
        padH: 12,
        padV: 4,
      }),
    ];
    if (reward.shield > 0) {
      chips.push(
        chip(t('draft.rewardShield', { n: reward.shield }), 0x7dffe0, { size: 12, padH: 12, padV: 4 }),
      );
    }
    chips.push(chip(t('draft.rewardPicks', { n: reward.picks }), accent, { size: 12, padH: 12, padV: 4 }));
    children.push(
      spacer(headGap - vh(4, 0.012, 12, height)),
      row(chips, { gap: 8, align: 'center', wrap: true }),
    );
  }
  children.push(spacer(headGap));

  model.options.forEach((def, index) => {
    const level = model.levels[index] ?? 0;
    const next = level + 1;
    const rarity = RARITY_INFO[def.rarity];
    const color = upgradeColor(def.tags, def.rarity);
    const isNew = level === 0;
    const levelText = isNew
      ? t('draft.newUpgrade')
      : next >= def.maxLevel
        ? `Lv ${level} → ${next} · ${t('draft.maxed')}`
        : `Lv ${level} → ${next}`;
    // The ban corner: its price at rest, the confirm pair once asked. Locked when the crystals
    // cannot cover it or this is the table's last card — a table banned empty has nowhere to pick.
    const banCost = model.banCosts[index] ?? 0;
    const banLocked = model.crystals < banCost || model.options.length <= 1;
    const marks = model.focus?.[index];
    // The tracked path's mark washes the card: its edge and a 3px bar along its top in the
    // path's colour, over the card's own gradient (the DOM `#draft-cards .lab-needed`).
    const needed = marks?.find((mark) => mark.needed === true)?.color;
    const banCorner: Widget =
      model.armedBan === def.id
        ? row(
            [
              button(`${t('draft.banConfirm')} ◆${formatNumber(banCost)}`, () => actions.ban(def.id), {
                variant: 'gold',
                size: 11,
                paddingH: 16,
                padV: 8,
              }),
              button(t('draft.banCancel'), () => actions.banArm(null), {
                variant: 'ghost',
                size: 11,
                paddingH: 16,
                padV: 5,
              }),
            ],
            { gap: 4, align: 'start' },
          )
        : button(`${t('draft.ban')} ◆${formatNumber(banCost)}`, () => actions.banArm(def.id), {
            size: 11,
            letterSpacing: 11 * 0.04,
            paddingH: 10,
            padV: 3,
            pill: true,
            textColor: 'gold',
            fillOverride: 'rgba(8, 12, 28, 0.85)',
            strokeOverride: rgba(gold, 0.45),
            disabled: banLocked,
          });

    // The text column: the rarity line and the name share the art's 76px — the grid grows both
    // rows equally under them — then the rule text 5px on, and the level jump 8px under that.
    const nameSize = 21;
    const raritySize = 11;
    const nameH = nameSize * NAME_LINE;
    const grow = Math.max(0, (ART - raritySize * RARITY_LINE - nameH) / 2);
    const textColumn = panel(
      [
        row(
          [
            label(rarityName(def.rarity), {
              size: raritySize,
              weight: '800',
              colorOverride: rgba(rarity.color, 1),
              spacing: raritySize * 0.3,
              lineHeight: RARITY_LINE,
            }),
            label(rarity.en, {
              size: raritySize,
              weight: '800',
              color: 'inkFaint',
              spacing: raritySize * 0.3,
              lineHeight: RARITY_LINE,
            }),
          ],
          { gap: 10, align: 'start' },
        ),
        spacer(grow),
        label(upgradeName(def), {
          size: nameSize,
          weight: '800',
          spacing: nameSize * 0.08,
          lineHeight: NAME_LINE,
        }),
        spacer(grow + 5),
        paragraph('', {
          size: 13,
          color: 'ink',
          lineHeight: 1.55,
          spans: ruleSpans(upgradeDescribe(def, next), color),
        }),
        spacer(8),
        // The lab's marks, each on its own line above the level jump, in its own colour.
        ...(marks ?? []).map((mark) =>
          label(mark.text, {
            size: 12,
            color: 'ink',
            colorOverride: rgba(mark.color, 1),
            lineHeight: 16 / 12,
          }),
        ),
        label(levelText, {
          size: 12,
          weight: '800',
          color: 'inkDim',
          colorOverride: isNew ? '#7dffe0' : undefined,
          glow: isNew ? 'rgba(125, 255, 224, 0.7)' : undefined,
          glowBlur: 12,
          spacing: 12 * 0.14,
          lineHeight: 16 / 12,
        }),
      ],
      { padding: 0, gap: 0, bg: false, stroke: false, stretch: true },
    );
    // The pin corner: the ban tag's quiet twin on the other shoulder. Its price sits beside the
    // pill instead of inside it — the corner has only the art column and its margins to fit in,
    // and a Japanese pill is four kana wide before any price — so it still stops short of the
    // text column's rarity line. Pinned reads at a glance (the pill fills with its own colour)
    // and shows the word alone — the word never changes, the state rides the fill. Dimmed while
    // no pin can go: the crystals cannot cover it, or both slots stand.
    const pinned = model.pins.includes(def.id);
    const pinLocked = !pinned && (model.crystals < model.pinCost || model.pins.length >= PIN_MAX);
    const pinPill = button(t('draft.pin'), () => actions.pinToggle(def.id), {
      size: 11,
      letterSpacing: 11 * 0.04,
      paddingH: 6,
      padV: 3,
      pill: true,
      textColor: 'accent',
      fillOverride: pinned ? 'rgba(39, 224, 255, 0.22)' : 'rgba(8, 12, 28, 0.85)',
      strokeOverride: pinned ? rgba(0x27e0ff, 1) : rgba(0x27e0ff, 0.45),
      disabled: pinLocked,
    });
    const pinCorner: Widget = pinned
      ? pinPill
      : row(
          [
            pinPill,
            label(`◆${formatNumber(model.pinCost)}`, {
              size: 11,
              weight: '700',
              color: 'accent',
              alpha: pinLocked ? 0.45 : 0.78,
            }),
          ],
          { gap: 3, align: 'center' },
        );
    // The whole card picks; the corner tags are the deeper tap targets, so a press on one pins
    // or bans and never falls through to the pick — a press anywhere else lands on the card.
    // One transparent panel carries both shoulders (the overlay slot is single, and `fill`
    // stretches a panel, not a row): neither the wrapper nor its row claims a press, so the
    // empty middle hands it back to the card, exactly like the old single-corner overlay did.
    children.push(
      panel([row([sigil(def.id, color, ART), textColumn], { gap: ART_GAP, align: 'start' })], {
        paddingX: 14,
        paddingY: 12,
        gap: 0,
        card: rarity.color,
        // The card's own face with the path's edge, its bar and its light (`0 0 25px -12px`).
        ...(needed !== undefined
          ? {
              box: {
                gradient: [rgba(mix(CARD_NAVY, rarity.color, 0.16), 0.975), CARD_DARK],
                stroke: rgba(needed, 1),
                strokeW: 1,
                radius: 16,
                glow: rgba(needed, 1),
                glowBlur: 25,
                glowInset: 12,
                topBar: rgba(needed, 1),
              },
            }
          : {}),
        onTap: () => actions.pick(def.id),
        overlay: panel([row([pinCorner, spacer(0, { flex: true }), banCorner], { gap: 0, align: 'start' })], {
          paddingX: 10,
          paddingY: 8,
          gap: 0,
          bg: false,
          stroke: false,
          stretch: true,
        }),
        overlayAnchor: 'fill',
      }),
    );
  });

  if (model.amplifiers?.length) {
    children.push(
      spacer(12),
      label(t('draft.amplifiers'), { size: 14, color: 'accent', weight: '800' }),
      paragraph(t('draft.amplifierHint'), { size: 12, color: 'inkDim' }),
    );
    for (const def of model.amplifiers) {
      const next = (owned[def.id] ?? 0) + 1;
      const color = RARITY_INFO[def.rarity].color;
      children.push(
        spacer(6),
        panel(
          [
            label(`${upgradeName(def)} · Lv${next}/${def.maxLevel}`, {
              size: 14,
              colorOverride: rgba(color, 1),
              weight: '800',
            }),
            paragraph('', { size: 13, color: 'ink', spans: ruleSpans(upgradeDescribe(def, next), color) }),
          ],
          { padding: 10, gap: 4, onTap: () => actions.pick(def.id) },
        ),
      );
    }
  }

  // The build strip, folded by default like the DOM phone's (`quick-closed`): the footer's
  // 「丢弃」 pill unfolds it. Open, it is one sigil tile per owned upgrade (strongest first), a
  // cross on each; a tap raises the question over the strip — a second tap confirms.
  const build = model.build
    .map((entry) => ({ def: UPGRADE_MAP[entry.id], level: entry.level }))
    .filter((entry): entry is { def: UpgradeDef; level: number } => entry.def !== undefined)
    .sort(
      (a, b) =>
        RARITY_INFO[b.def.rarity].rank - RARITY_INFO[a.def.rarity].rank || a.def.id.localeCompare(b.def.id),
    );
  if (model.buildOpen && build.length > 0) {
    // The DOM `.draft-build`: 5px over the bar, 13px under the tiles (5 of them room for the level
    // badges that hang off their corners); asking, the `.draft-build-bar.asking` that covers it —
    // 3px over the question, 5px under its buttons — over a strip that keeps its height.
    const strip = (inner: Widget, ask: boolean): Widget =>
      panel([inner], {
        paddingX: 10,
        ...(ask ? { paddingTop: 3, paddingBottom: 5, minHeight: 100 } : { paddingTop: 5, paddingBottom: 8 }),
        gap: 0,
        fillOverride: ask ? 'rgba(8, 10, 26, 0.98)' : 'rgba(255, 255, 255, 0.03)',
        strokeOverride: rgba(accent, 0.26),
      });
    const tiles = hscroll(
      row(
        build.map(({ def, level }) => {
          const locked = dependentsBrokenBy(def.id, owned, level - 1).length > 0;
          return tile(def.id, upgradeColor(def.tags, def.rarity), RARITY_INFO[def.rarity].color, level, 44, {
            cross: !locked,
            locked,
            maxed: level >= def.maxLevel,
            onTap: () => actions.discardArm(model.armedDiscard === def.id ? null : def.id),
          });
        }),
        { gap: 8, align: 'start' },
      ),
      // One row, scrolled sideways past the strip's edge (the DOM `overflow-x: auto`, its
      // scrollbar hidden): the strip keeps its height however long the build grows.
      44,
    );
    // Content-sized at the left of its bar (the DOM's `.draft-build-bar .btn-small { flex: none }`
    // beats the toggle's own `flex: 1 1 auto`).
    const bar = panel(
      [
        button(
          `${t('draft.buildToggle')} · ${build.length} ${model.buildOpen ? '▴' : '▾'}`,
          () => actions.toggleBuild(),
          { variant: 'ghost', size: 13, paddingH: 14, padV: 5 },
        ),
      ],
      { padding: 0, gap: 0, bg: false, stroke: false, minHeight: 38 },
    );
    const disc = model.armedDiscard;
    if (!disc) {
      children.push(
        spacer(10),
        strip(panel([bar, tiles, spacer(5)], { padding: 0, gap: 0, bg: false, stroke: false }), false),
      );
    } else {
      // The question covers the strip's own box: the level it stands at, what leaves with it,
      // and the confirm (the discard red) beside its way back.
      const held = owned[disc] ?? 0;
      const name = UPGRADE_MAP[disc] ? upgradeName(UPGRADE_MAP[disc]) : disc;
      const holders = dependentsBrokenBy(disc, owned, held - 1);
      const leaves = model.options.filter((option) => losesRequirement(option, disc, owned, held - 1));
      const askText =
        held <= 1
          ? t('draft.discardAsk', { name })
          : t('draft.discardAskLower', { name, lv: held, next: held - 1 });
      const depsText =
        leaves.length > 0
          ? t('draft.discardAskDeps', {
              deps: leaves.map((option) => upgradeName(option)).join(t('common.listSep')),
            })
          : '';
      const locked = holders.length > 0;
      children.push(
        spacer(10),
        strip(
          panel(
            [
              paragraph(
                locked
                  ? t('draft.discardLocked', {
                      name,
                      deps: holders.map((option) => upgradeName(option)).join(t('common.listSep')),
                    })
                  : `${askText}${depsText}`,
                { size: 12.5, color: locked ? 'gold' : 'ink', lineHeight: 1.5 },
              ),
              row(
                locked
                  ? [
                      button(t('draft.discardBack'), () => actions.discardArm(null), {
                        variant: 'ghost',
                        size: 13,
                        paddingH: 14,
                        padV: 5,
                      }),
                    ]
                  : [
                      button(t('draft.discardConfirm'), () => actions.discard(disc), {
                        variant: 'danger',
                        size: 13,
                        paddingH: 14,
                        padV: 5,
                      }),
                      button(t('draft.discardCancel'), () => actions.discardArm(null), {
                        variant: 'ghost',
                        size: 13,
                        paddingH: 14,
                        padV: 5,
                      }),
                    ],
                { gap: 12, align: 'start' },
              ),
            ],
            { padding: 0, gap: 4, bg: false, stroke: false },
          ),
          true,
        ),
      );
    }
  }

  // The DOM `.draft-foot`: the phone's 丢弃 fold pill, then the reroll(primary)/skip(ghost) pair,
  // each with its crystal chip on the label's line. Centred and content-wide; where the three
  // cannot share the row, the pair gives up side padding before it gives up one line.
  const foot = (available: number): Widget => {
    const rerollH = 28;
    const skipH = 28;
    const items: Widget[] = [];
    if (build.length > 0) {
      items.push(
        button(t('draft.buildToggle'), () => actions.toggleBuild(), {
          variant: 'ghost',
          size: 13,
          paddingH: 10,
          padV: 8,
        }),
      );
    }
    const reroll = (paddingH: number): Widget =>
      button(t('draft.reroll'), actions.reroll, {
        variant: 'primary',
        size: 15,
        paddingH,
        padV: 12,
        chip: { text: `◆ ${formatNumber(model.rerollCost)}` },
        disabled: model.crystals < model.rerollCost,
      });
    // An opening pick is forfeited when skipped, not traded — promising crystals here would lie.
    const skip = (paddingH: number): Widget =>
      button(t('draft.skip'), actions.skip, {
        variant: 'ghost',
        size: 15,
        paddingH,
        padV: 12,
        chip: model.intro
          ? undefined
          : { text: `+◆ ${formatNumber(model.skipReward)}`, colorOverride: rgba(gold, 1) },
      });
    items.push(reroll(rerollH), skip(skipH));
    const measure = (list: Widget[]): number =>
      list.reduce((sum, w) => sum + autoW(w, available, m), 0) + 16 * (list.length - 1);
    let squeeze = 0;
    while (squeeze < 14 && measure(items) > available) {
      squeeze++;
      items[items.length - 2] = reroll(rerollH - squeeze);
      items[items.length - 1] = skip(skipH - squeeze);
    }
    return row(items, { gap: 16, align: 'center', justify: 'center', wrap: true });
  };

  // The strip in the DOM is never `hidden` while the run owns anything — folded out of sight
  // on a phone, but still there — so its footer keeps the shorter gap whenever a build exists.
  const footGap = build.length > 0 ? vh(10, 0.016, 16, height) : vh(14, 0.026, 26, height);
  const column = panel([...children, spacer(footGap), foot(width - pad * 2)], {
    padding: pad,
    gap: 0,
    bg: false,
    stroke: false,
  });
  // The scroll stands the column in the middle of the viewport while it fits (the DOM
  // `margin: auto`); the height only comes out of the layout, so the centring is the scroll's own.
  const root = scroll(column, height, 0, true);
  layoutWidget(root, 0, 0, width, m);
  return root;
}

/** A widget's natural width at the offered width — what a row gives it before any stretch. */
function autoW(w: Widget, width: number, m: TextMeasurer): number {
  const probe = panel([w], { padding: 0, gap: 0, bg: false, stroke: false, fit: true });
  layoutWidget(probe, 0, 0, width, m);
  return w.w;
}
