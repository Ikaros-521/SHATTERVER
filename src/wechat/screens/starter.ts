/**
 * The starter screen (选择初始协议) as a widget tree.
 *
 * Mirrors the DOM dialog: mode eyebrow, the difficulty selector with its modifier line, the
 * carried-supply chips when the player owns any, the roster's sort chips once a shop protocol
 * joins, and the protocol cards — free starters first, then shop-unlocked ones in price order,
 * arranged by the chosen sort, same as `ui.ts`. Tapping a card is the start action (the DOM has
 * no separate start button either); the back button stays pinned below the scroll.
 *
 * The difficulty and sort choices persist through the shell (settings + storeSave), matching
 * `ui.ts`'s `updateSettings({ ... })`.
 */

import { t } from '../../core/i18n';
import type { SaveData } from '../../core/storage';
import { companionsAvailable, partySeats } from '../../game/companions';
import { PROTOCOLS, supplyCost, slotLimit } from '../../game/economy/catalog';
import {
  STARTERS,
  STARTER_SORT_IDS,
  sortStarters,
  type Starter,
  type StarterSortId,
} from '../../game/starters';
import { DIFFICULTIES, type DifficultyId } from '../../game/difficulty';
import {
  difficultyDetail,
  difficultyName,
  starterDesc,
  starterName,
  upgradeNameById,
} from '../../i18n/content';
import type { RunMode } from '../../game/run';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  row,
  scroll,
  sigil,
  spacer,
  type ScrollWidget,
  type Widget,
} from '../../ui/canvas/widgets';

export interface StarterState {
  mode: RunMode;
  difficulty: DifficultyId;
  sort: StarterSortId;
}

export interface StarterActions {
  back(): void;
  setDifficulty(id: DifficultyId): void;
  setSort(id: StarterSortId): void;
  /** Toggling is validated and persisted by the shell; the screen just rebuilds. */
  toggleLoadout(id: string): void;
  /** The party's three controls; all validated and persisted by the shell. */
  toggleParty(id: string): void;
  setCompanionAuto(id: string, auto: boolean): void;
  moveParty(id: string, to: number): void;
  start(starter: Starter): void;
}

export function starterTree(
  save: SaveData,
  state: StarterState,
  actions: StarterActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const pad = Math.max(16, Math.min(26, width * 0.045));

  // Free starters first, then shop-unlocked protocols in price order — the DOM order — then the
  // chosen sort arranges the whole roster.
  const roster: Starter[] = sortStarters(
    [...STARTERS, ...PROTOCOLS.filter((p) => save.economy.protocols.includes(p.id))],
    state.sort,
    save.economy.picksByStarter,
    starterName,
  );
  // Past the free four plus one shop protocol, tall cards stop fitting any screen: the
  // description leaves the tile and the roster reads as compact tiles, same as the DOM.
  const compact = roster.length > STARTERS.length + 1;

  // The DOM dialog's centred head and its segmented difficulty row: small two-line chips that
  // wrap, the chosen one lit in its tier colour.
  const children: Widget[] = [
    label(state.mode === 'campaign' ? t('starter.campaignEyebrow') : t('starter.endlessEyebrow'), {
      size: 11,
      color: 'accent',
      weight: '700',
      alpha: 0.85,
      align: 'center',
      spacing: 3,
    }),
    label(t('starter.title'), { size: 24, weight: '900', align: 'center' }),
    paragraph(t('starter.sub'), { size: 12, color: 'inkDim', align: 'center' }),
    spacer(6),
    row(
      DIFFICULTIES.map((tier) => {
        const selected = tier.id === state.difficulty;
        return button(difficultyName(tier), () => actions.setDifficulty(tier.id), {
          size: 14,
          paddingH: 10,
          sub: `${tier.en} · ×${tier.scoreMult}`,
          chamfer: true,
          ...(selected
            ? { variant: 'primary', strokeOverride: rgba(tier.color, 1) }
            : { variant: 'ghost' }),
        });
      }),
      // The DOM row wraps and centres its chips; a phone fits three or four to a line.
      { gap: 6, align: 'start', wrap: true, justify: 'center' },
    ),
    paragraph(difficultyDetail(state.difficulty).join(' · '), { size: 12, color: 'inkFaint', align: 'center' }),
    spacer(4),
  ];

  // Carried supplies, only when the player owns any (the DOM hides the row otherwise).
  if (save.economy.supplies.length > 0) {
    const clears = Object.values(save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
    const limit = slotLimit(save.records.runs, clears);
    children.push(
      label(t('shop.loadoutTitle'), { size: 13, color: 'inkDim', weight: '700' }),
      row(
        save.economy.supplies.map((id) =>
          button(t(`shop.supply.${id}.name`), () => actions.toggleLoadout(id), {
            variant: save.economy.loadout.includes(id) ? 'primary' : 'ghost',
            size: 13,
            paddingH: 12,
          }),
        ),
        { gap: 8, align: 'start' },
      ),
      label(t('shop.slots', { used: supplyCost(save.economy.loadout), limit }), {
        size: 11,
        color: 'inkFaint',
      }),
      spacer(4),
    );
  }

  // The companions' row, only once this save may carry anyone (the DOM's `renderParty`): one
  // line per companion — her name toggles the carry; carried, arrows move her in the turn order
  // and the pill says whether she throws on her own or waits for the player's word.
  const clears = Object.values(save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
  const available = companionsAvailable(save.economy.companions, save.records.bestCampaign, clears);
  if (available.length > 0) {
    const seats = partySeats(save.economy.companions, save.records.bestCampaign, clears);
    children.push(
      label(`${t('starter.partyTitle')} · ${t('shop.companion.seats', { used: save.economy.party.length, limit: seats })}`, {
        size: 13,
        color: 'inkDim',
        weight: '700',
      }),
      ...available.map((companion) => {
        const at = save.economy.party.indexOf(companion.id);
        const carried = at >= 0;
        const manual = save.economy.partyManual.includes(companion.id);
        const parts: Widget[] = [
          button(t(`characterBoss.${companion.id}.name`), () => actions.toggleParty(companion.id), {
            variant: carried ? 'primary' : 'ghost',
            size: 13,
            paddingH: 12,
            strokeOverride: rgba(companion.def.color, 1),
          }),
        ];
        if (carried) {
          parts.push(
            button('‹', () => actions.moveParty(companion.id, at - 1), { variant: 'ghost', size: 12, paddingH: 8 }),
            label(String(at + 1), { size: 13, weight: '800', color: 'gold' }),
            button('›', () => actions.moveParty(companion.id, at + 1), { variant: 'ghost', size: 12, paddingH: 8 }),
            button(t(manual ? 'shop.companion.manual' : 'shop.companion.auto'), () => actions.setCompanionAuto(companion.id, manual), {
              variant: manual ? 'ghost' : 'primary',
              size: 12,
              paddingH: 10,
            }),
          );
        }
        return row(parts, { gap: 8, align: 'start', wrap: true });
      }),
      spacer(4),
    );
  }

  // The roster's sort chips, once any shop protocol joins the four free starters.
  if (roster.length > STARTERS.length) {
    children.push(
      row(
        [
          label(t('starter.sort.label'), { size: 11, color: 'inkFaint' }),
          ...STARTER_SORT_IDS.map((id) =>
            button(t(`starter.sort.${id}`), () => actions.setSort(id), {
              variant: state.sort === id ? 'primary' : 'ghost',
              size: 12,
              paddingH: 10,
            }),
          ),
        ],
        { gap: 8, align: 'start' },
      ),
    );
  }

  // The roster as the DOM lays it out: a two-up grid of tall cards (three-up compact tiles once
  // the roster outgrows the tall cards). Cards in a row share the tallest one's height, like
  // `align-items: stretch`.
  const perRow = compact ? 3 : 2;
  const makeCard = (starter: Starter, index: number, minHeight: number): Widget => {
    const grants = Object.entries(starter.grants)
      .map(([id, level]) => (upgradeNameById(id) ? `${upgradeNameById(id)} Lv${level}` : null))
      .filter((text): text is string => text !== null);
    const grantLine = grants.length > 0 ? grants.join(' · ') : t('starter.crystals', { n: starter.crystals });
    const tint = rgba(starter.color, 1);
    const children: Widget[] = compact
      ? // The compact tile: art, name, grant line — the description rides on the shop screen.
        [
          sigil(`starter:${starter.id}`, starter.color, 52),
          label(starterName(starter), { size: 15, weight: '800', align: 'center' }),
          label(grantLine, { size: 10.5, weight: '700', color: 'inkDim', align: 'center' }),
        ]
      : [
          label(`PROTOCOL 0${index + 1}`, {
            size: 11,
            weight: '800',
            colorOverride: tint,
            align: 'center',
            spacing: 3,
          }),
          sigil(`starter:${starter.id}`, starter.color, 60),
          label(starterName(starter), { size: 17, weight: '800', align: 'center', spacing: 1 }),
          label(starter.en, { size: 10, weight: '700', color: 'inkFaint', align: 'center', spacing: 3 }),
          paragraph(starterDesc(starter), { size: 11.5, color: 'ink', align: 'center', lineHeight: 1.5 }),
          label(grantLine, { size: 11, weight: '800', color: 'inkDim', align: 'center', spacing: 1 }),
        ];
    return panel(children, {
      padding: compact ? 12 : 14,
      gap: compact ? 4 : 6,
      stretch: true,
      card: starter.color,
      onTap: () => actions.start(starter),
      minHeight,
    });
  };
  for (let i = 0; i < roster.length; i += perRow) {
    const line = roster.slice(i, i + perRow);
    // Measure the line's cards at their natural height, then re-make them at the tallest.
    const probeCards = line.map((starter, j) => makeCard(starter, i + j, 0));
    layoutWidget(row(probeCards, { gap: 10, align: 'start' }), 0, 0, width - pad * 2, m);
    const tallest = Math.max(...probeCards.map((c) => c.h));
    children.push(
      row(
        line.map((starter, j) => makeCard(starter, i + j, tallest)),
        { gap: 10, align: 'start' },
      ),
    );
  }

  const build = (viewportH: number): Widget =>
    panel(
      [
        scroll(panel(children, { padding: 0, gap: 7, bg: false, stroke: false }), viewportH),
        spacer(6),
        button(t('common.back'), actions.back, { variant: 'ghost', size: 15, stretch: true }),
      ],
      { padding: pad, gap: 6, bg: false, stroke: false },
    );

  // Two-pass layout, same discipline as the history screen: measure, then fit the viewport.
  const probe = build(height);
  layoutWidget(probe, 0, 0, width, m);
  const scroller = findScroll(probe);
  const overhead = probe.h - scroller.viewportH;
  const root = build(Math.max(120, height - overhead));
  layoutWidget(root, 0, 0, width, m);
  return root;
}

function findScroll(root: Widget): ScrollWidget {
  const found: ScrollWidget[] = [];
  const walk = (w: Widget): void => {
    if (w.kind === 'scroll') found.push(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  if (found.length === 0) throw new Error('starter screen has no scroll region');
  return found[0] as ScrollWidget;
}
