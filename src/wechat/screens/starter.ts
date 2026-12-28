/**
 * The starter screen (选择初始协议) as a widget tree.
 *
 * Mirrors the DOM dialog piece by piece: the head (eyebrow, `h2`, the sub line), the difficulty
 * chips with their modifier line, the carried-supply and companion rows when the save owns any,
 * the roster's sort chips once a shop protocol joins, and the protocol cards — free starters
 * first, then shop-unlocked ones in price order, arranged by the chosen sort, same as `ui.ts`.
 * Two tall cards to a line, each a centred column (rarity, art, name, code, flavour, grant line);
 * past the free four plus one, compact three-up tiles take over. Tapping a card is the start
 * action (the DOM has no separate start button either).
 *
 * The difficulty and sort choices persist through the shell (settings + storeSave), matching
 * `ui.ts`'s `updateSettings({ ... })`.
 */

import { t } from '../../core/i18n';
import { SPEED_SCALE_BY_SETTING, type SaveData } from '../../core/storage';
import { chosenSkill, companionsAvailable, nextSkill, partySeats } from '../../game/companions';
import { PROTOCOLS, supplyCost, slotLimit } from '../../game/economy/catalog';
import {
  STARTERS,
  STARTER_SORT_IDS,
  sortStarters,
  type Starter,
  type StarterSortId,
} from '../../game/starters';
import { DIFFICULTIES, type DifficultyId } from '../../game/difficulty';
import { DRIVES, type Drive } from '../../game/drives';
import {
  companionSkillName,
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
  rule,
  sigil,
  spacer,
  type Widget,
} from '../../ui/canvas/widgets';
import { cutChip, dialogHead, dialogPadX, dialogScreen, dialogWidth, type DialogFrame } from './frame';

export interface StarterState {
  mode: RunMode;
  difficulty: DifficultyId;
  /** Clock rate for the endless mode; the campaign tab hides the toggle and runs at normal. */
  speed: 'normal' | 'double' | 'triple';
  /** The auto-overdrive switch: on, and a full meter fires itself the frame it fills. Every tab. */
  autoOverdrive: boolean;
  sort: StarterSortId;
}

export interface StarterActions {
  back(): void;
  setDifficulty(id: DifficultyId): void;
  toggleSpeed(): void;
  toggleAutoOverdrive(): void;
  setSort(id: StarterSortId): void;
  /** Toggling is validated and persisted by the shell; the screen just rebuilds. */
  toggleLoadout(id: string): void;
  /** The party's three controls; all validated and persisted by the shell. */
  toggleParty(id: string): void;
  setCompanionAuto(id: string, auto: boolean): void;
  moveParty(id: string, to: number): void;
  /** Takes a carried companion to the next of her skills round. */
  setCompanionSkill?(id: string): void;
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

  const body: Widget[] = [
    // The `.diff-row`: small two-line chips that wrap and centre, the chosen one lit in its
    // tier colour (hairline, tinted glass, a halo and the name in the tier's own light).
    row(
      DIFFICULTIES.map((tier) => {
        const on = tier.id === state.difficulty;
        return cutChip(
          [
            label(difficultyName(tier), {
              size: 14,
              weight: '800',
              spacing: 14 * 0.12,
              lineHeight: 19.2 / 14,
              align: 'center',
              ...(on
                ? { colorOverride: rgba(tier.color, 1), glow: rgba(tier.color, 0.7), glowBlur: 12 }
                : {}),
            }),
            label(`${tier.en} · ×${tier.scoreMult}`, {
              size: 9,
              weight: '700',
              spacing: 9 * 0.14,
              lineHeight: 10.4 / 9,
              align: 'center',
              color: on ? 'inkDim' : 'inkFaint',
            }),
          ],
          {
            paddingX: 14,
            paddingTop: 7,
            paddingBottom: 6,
            gap: 1,
            colour: tier.color,
            on,
            tint: 0.14,
            glow: true,
            onTap: () => actions.setDifficulty(tier.id),
          },
        );
      }),
      { gap: 6, align: 'start', wrap: true, justify: 'center' },
    ),
    // `.diff-detail`: one centred modifier line with its own floor, 10px under the chips and
    // 16 above whatever comes next.
    spacer(10),
    paragraph(difficultyDetail(state.difficulty).join(' · '), {
      size: 12,
      color: 'inkFaint',
      align: 'center',
      lineHeight: 1.4,
    }),
  ];
  // The run's switches ride under the modifier line, the DOM `#speed-row`: one centred row of
  // chips in a tier's anatomy. The clock toggle is endless only — the campaign tab keeps its
  // pace whatever the save says — lit in the toggle's amber; the tap cycles standard → double →
  // triple. The auto-overdrive toggle stands on every tab, lit in the overdrive's cyan when on.
  const switches: Widget[] = [];
  if (state.mode !== 'campaign') {
    const on = state.speed !== 'normal';
    const amber = 0xffb84d;
    const speedName =
      state.speed === 'triple'
        ? t('starter.speedTriple')
        : state.speed === 'double'
          ? t('starter.speedDouble')
          : t('starter.speedNormal');
    switches.push(
      cutChip(
        [
          label(speedName, {
            size: 14,
            weight: '800',
            spacing: 14 * 0.12,
            lineHeight: 19.2 / 14,
            align: 'center',
            ...(on ? { colorOverride: rgba(amber, 1), glow: rgba(amber, 0.7), glowBlur: 12 } : {}),
          }),
          label(`${SPEED_SCALE_BY_SETTING[state.speed]}×`, {
            size: 9,
            weight: '700',
            spacing: 9 * 0.14,
            lineHeight: 10.4 / 9,
            align: 'center',
            color: on ? 'inkDim' : 'inkFaint',
          }),
        ],
        {
          paddingX: 14,
          paddingTop: 7,
          paddingBottom: 6,
          gap: 1,
          colour: amber,
          on,
          tint: 0.14,
          glow: true,
          onTap: () => actions.toggleSpeed(),
        },
      ),
    );
  }
  const cyan = 0x27e0ff;
  switches.push(
    cutChip(
      [
        label(t('starter.autoOd'), {
          size: 14,
          weight: '800',
          spacing: 14 * 0.12,
          lineHeight: 19.2 / 14,
          align: 'center',
          ...(state.autoOverdrive
            ? { colorOverride: rgba(cyan, 1), glow: rgba(cyan, 0.7), glowBlur: 12 }
            : {}),
        }),
        label(t(state.autoOverdrive ? 'starter.autoOdOn' : 'starter.autoOdOff'), {
          size: 9,
          weight: '700',
          spacing: 9 * 0.14,
          lineHeight: 10.4 / 9,
          align: 'center',
          color: state.autoOverdrive ? 'inkDim' : 'inkFaint',
        }),
      ],
      {
        paddingX: 14,
        paddingTop: 7,
        paddingBottom: 6,
        gap: 1,
        colour: cyan,
        on: state.autoOverdrive,
        tint: 0.14,
        glow: true,
        onTap: () => actions.toggleAutoOverdrive(),
      },
    ),
  );
  body.push(spacer(10), row(switches, { gap: 6, align: 'start', wrap: true, justify: 'center' }), spacer(16));

  // Carried supplies, only when the player owns any (the DOM hides the row otherwise): the
  // `.loadout-row` — a quiet title, pill chips with a hairline (gold once carried), the slot count.
  if (save.economy.supplies.length > 0) {
    const clears = Object.values(save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
    const limit = slotLimit(save.records.runs, clears);
    body.push(
      row(
        [
          label(t('shop.loadoutTitle'), { size: 12.5, color: 'inkDim' }),
          ...save.economy.supplies.map((id) => {
            const carried = save.economy.loadout.includes(id);
            return button(t(`shop.supply.${id}.name`), () => actions.toggleLoadout(id), {
              variant: 'ghost',
              pill: true,
              size: 12.5,
              paddingH: 12,
              padV: 5,
              fillOverride: 'rgba(0, 0, 0, 0)',
              strokeOverride: carried ? 'rgba(255, 210, 74, 1)' : 'rgba(39, 224, 255, 0.26)',
              textColor: carried ? 'gold' : 'inkDim',
            });
          }),
        ],
        { gap: 8, align: 'start', wrap: true },
      ),
      label(t('shop.slots', { used: supplyCost(save.economy.loadout), limit }), {
        size: 12,
        color: 'inkFaint',
      }),
      spacer(14),
    );
  }

  // The companions' row, only once this save may carry anyone (the DOM's `renderParty`): one
  // line per companion — her name toggles the carry; carried, arrows move her in the turn order
  // and the pill says whether she throws on her own or waits for the player's word.
  const clears = Object.values(save.economy.winsByDifficulty).some((n) => (n ?? 0) > 0) ? 1 : 0;
  const available = companionsAvailable(save.economy.companions, save.records.bestCampaign, clears);
  if (available.length > 0) {
    const seats = partySeats(save.economy.companions, save.records.bestCampaign, clears);
    body.push(
      label(
        `${t('starter.partyTitle')} · ${t('shop.companion.seats', { used: save.economy.party.length, limit: seats })}`,
        {
          size: 12.5,
          color: 'inkDim',
        },
      ),
      ...available.map((companion) => {
        const at = save.economy.party.indexOf(companion.id);
        const carried = at >= 0;
        const manual = save.economy.partyManual.includes(companion.id);
        const parts: Widget[] = [
          button(t(`characterBoss.${companion.id}.name`), () => actions.toggleParty(companion.id), {
            variant: 'ghost',
            pill: true,
            size: 12.5,
            paddingH: 12,
            padV: 5,
            fillOverride: 'rgba(0, 0, 0, 0)',
            strokeOverride: carried ? rgba(companion.def.color, 1) : 'rgba(39, 224, 255, 0.26)',
            textColor: carried ? 'gold' : 'inkDim',
            ...(carried ? { colorOverride: rgba(companion.def.color, 1) } : {}),
          }),
        ];
        if (carried) {
          parts.push(
            button('‹', () => actions.moveParty(companion.id, at - 1), {
              variant: 'ghost',
              size: 12,
              paddingH: 8,
            }),
            label(String(at + 1), { size: 13, weight: '800', color: 'gold' }),
            button('›', () => actions.moveParty(companion.id, at + 1), {
              variant: 'ghost',
              size: 12,
              paddingH: 8,
            }),
            button(
              t(manual ? 'shop.companion.manual' : 'shop.companion.auto'),
              () => actions.setCompanionAuto(companion.id, manual),
              {
                variant: manual ? 'ghost' : 'primary',
                size: 12,
                paddingH: 10,
              },
            ),
          );
          // A companion with more than the one skill wears a second pill: the one she is carried
          // with, and one press takes the next of hers round.
          const chosen = chosenSkill(companion.id, save.economy.partySkills);
          if (actions.setCompanionSkill && nextSkill(companion.id, chosen.kind)) {
            parts.push(
              button(
                companionSkillName(companion.id, chosen.kind),
                () => actions.setCompanionSkill?.(companion.id),
                {
                  variant: 'ghost',
                  size: 12,
                  paddingH: 10,
                  fillOverride: 'rgba(0, 0, 0, 0)',
                  strokeOverride: rgba(companion.def.color, 0.75),
                  textColor: 'ink',
                },
              ),
            );
          }
        }
        return row(parts, { gap: 8, align: 'start', wrap: true });
      }),
      spacer(14),
    );
  }

  // The roster's sort chips, once any shop protocol joins the four free starters: the
  // `.sort-row` — a tracked caption, then the chips (accent-lit when chosen).
  if (roster.length > STARTERS.length) {
    body.push(
      row(
        [
          label(t('starter.sort.label'), { size: 11, weight: '700', color: 'inkFaint', spacing: 11 * 0.18 }),
          ...STARTER_SORT_IDS.map((id) => {
            const on = state.sort === id;
            return cutChip(
              [
                label(t(`starter.sort.${id}`), {
                  size: 12,
                  weight: '700',
                  spacing: 12 * 0.08,
                  align: 'center',
                  ...(on
                    ? {
                        colorOverride: 'rgba(39, 224, 255, 1)',
                        glow: 'rgba(39, 224, 255, 0.6)',
                        glowBlur: 12,
                      }
                    : { color: 'inkDim' }),
                }),
              ],
              {
                paddingX: 13,
                paddingTop: 5,
                paddingBottom: 5,
                cut: 7,
                colour: 0x27e0ff,
                on,
                onTap: () => actions.setSort(id),
              },
            );
          }),
        ],
        { gap: 6, align: 'start', wrap: true, justify: 'center' },
      ),
      spacer(12),
    );
  }

  // The dialog box's inner width, where both grids lay out (see `dialogScreen`).
  const lineW = dialogWidth(width) - dialogPadX(width) * 2;
  // The primary protocols (the DOM `#drive-grid`): sorted like the roster, compact tiles whose
  // level line is the protocol's own rule and whose name wears its colour. A phone lays two to a
  // line, the fifth on a row of its own at the same width (a grid's empty cell takes the rest);
  // the desktop's five stand on one line. Each caption is the DOM `.drive-title`: the words,
  // then a hairline to the edge.
  const primaries = sortStarters(DRIVES, state.sort, save.economy.picksByStarter, starterName);
  const drivePerRow = width > DRIVE_PHONE_MAX ? primaries.length : 2;
  body.push(...sectionTitle(t('drive.primaries')));
  for (let i = 0; i < primaries.length; i += drivePerRow) {
    const line = primaries.slice(i, i + drivePerRow);
    const cells = (cards: Widget[]): Widget[] =>
      line.length < drivePerRow
        ? [...cards, ...Array.from({ length: drivePerRow - line.length }, () => spacer(0, { flex: true }))]
        : cards;
    // The cards in a line share the tallest one's height (the grid's stretch).
    const probes = line.map((drive) => driveCard(drive, width, 0, actions));
    layoutWidget(row(cells(probes), { gap: 10, align: 'start' }), 0, 0, lineW, m);
    const tallest = Math.max(...probes.map((c) => c.h));
    body.push(
      row(
        cells(line.map((drive) => driveCard(drive, width, tallest, actions))),
        { gap: 10, align: 'start' },
      ),
    );
    if (i + drivePerRow < primaries.length) body.push(spacer(10));
  }
  body.push(...sectionTitle(t('drive.classic')));

  // The roster as the DOM lays it out: two tall cards to a line, three compact tiles past the
  // threshold. Cards in a line share the tallest one's height, like `align-items: stretch`.
  const perRow = compact ? 3 : 2;
  const makeCard = (starter: Starter, index: number, minHeight: number): Widget => {
    const grants = Object.entries(starter.grants)
      .map(([id, level]) => (upgradeNameById(id) ? `${upgradeNameById(id)} Lv${level}` : null))
      .filter((text): text is string => text !== null);
    const grantLine = grants.length > 0 ? grants.join(' · ') : t('starter.crystals', { n: starter.crystals });
    const tint = rgba(starter.color, 1);
    // The phone `.card-starter`: a centred column — PROTOCOL tag, 60px art, name, code, the
    // flavour, and the grant line resting on the card's floor.
    const children: Widget[] = compact
      ? // The compact tile: art, name, grant line — the description rides on the shop screen.
        [
          sigil(`starter:${starter.id}`, starter.color, 52),
          label(starterName(starter), { size: 15, weight: '800', align: 'center' }),
          label(grantLine, { size: 10.5, weight: '700', color: 'inkDim', align: 'center' }),
        ]
      : [
          spacer(4),
          label(`PROTOCOL 0${index + 1}`, {
            size: 11,
            weight: '800',
            colorOverride: tint,
            align: 'center',
            spacing: 3.3,
          }),
          spacer(4),
          sigil(`starter:${starter.id}`, starter.color, 60),
          spacer(2),
          label(starterName(starter), {
            size: 17,
            weight: '800',
            align: 'center',
            spacing: 1.36,
            lineHeight: 1.2,
          }),
          label(starter.en, { size: 10, weight: '700', color: 'inkFaint', align: 'center', spacing: 3.2 }),
          spacer(12),
          paragraph(starterDesc(starter), { size: 11.5, color: 'inkDim', align: 'center', lineHeight: 1.5 }),
          spacer(0, { flex: true }),
          // `.card-level`: 14px of air over a 16px line box, never shorter than 30px; a long
          // grant list wraps where the column ends.
          panel(
            [
              paragraph(grantLine, {
                size: 12,
                weight: '800',
                color: 'inkDim',
                align: 'center',
                lineHeight: 16 / 12,
              }),
            ],
            {
              paddingTop: 14,
              paddingBottom: 4,
              minHeight: 34,
              bg: false,
              stroke: false,
            },
          ),
        ];
    return panel(children, {
      paddingX: compact ? 12 : 10,
      paddingY: compact ? 12 : 14,
      gap: compact ? 4 : 0,
      stretch: true,
      centre: true,
      card: starter.color,
      onTap: () => actions.start(starter),
      minHeight,
    });
  };
  for (let i = 0; i < roster.length; i += perRow) {
    const line = roster.slice(i, i + perRow);
    // Measure the line's cards at their natural height, then re-make them at the tallest.
    const probeCards = line.map((starter, j) => makeCard(starter, i + j, 0));
    layoutWidget(row(probeCards, { gap: 10, align: 'start' }), 0, 0, lineW, m);
    const tallest = Math.max(...probeCards.map((c) => c.h));
    body.push(
      row(
        line.map((starter, j) => makeCard(starter, i + j, tallest)),
        { gap: 10, align: 'start' },
      ),
    );
    if (i + perRow < roster.length) body.push(spacer(10));
  }

  const frame: DialogFrame = {
    head: dialogHead(
      state.mode === 'campaign' ? t('starter.campaignEyebrow') : t('starter.endlessEyebrow'),
      t('starter.title'),
      { sub: t('starter.sub'), viewportH: height },
    ),
    body: panel(body, { padding: 0, gap: 0, bg: false, stroke: false }),
    foot: [
      button(t('common.back'), actions.back, {
        variant: 'ghost',
        size: 15,
        paddingH: 10,
        padV: 12,
        stretch: true,
      }),
    ],
  };
  return dialogScreen(frame, width, height, m);
}

/** The DOM `max-width: 760px` block: where `#drive-grid` drops from five columns to two. */
const DRIVE_PHONE_MAX = 760;
/** `#drive-grid .card-level`'s colour, `#c6d4e9`. */
const DRIVE_COPY = 'rgba(198, 212, 233, 1)';

/** One `.drive-title`: the caption, then a hairline running to the dialog's edge. */
function sectionTitle(text: string): Widget[] {
  return [
    spacer(16),
    row([label(text, { size: 14 }), rule(0xffffff, false, 4, 4, 0.1)], { gap: 12, align: 'center' }),
    spacer(10),
  ];
}

/**
 * One primary protocol's card (the DOM `starterCardCompact` over `#drive-grid`): the compact
 * tile with the protocol's rule where a starter's grant line goes. A phone lays it out as a
 * 34px art beside the name, the rule on a line of its own; the desktop centres the column.
 */
function driveCard(drive: Drive, width: number, minHeight: number, actions: StarterActions): Widget {
  const phone = width <= DRIVE_PHONE_MAX;
  const tint = rgba(drive.color, 1);
  const ruleText = paragraph(starterDesc(drive), {
    size: 12,
    color: 'inkDim',
    colorOverride: DRIVE_COPY,
    align: phone ? 'left' : 'center',
    lineHeight: 1.45,
  });
  const name = label(starterName(drive), {
    size: phone ? 14 : 15,
    weight: '800',
    colorOverride: tint,
    align: phone ? 'left' : 'center',
    lineHeight: 1.3,
  });
  const children: Widget[] = phone
    ? [row([sigil(`starter:${drive.id}`, drive.color, 34), name], { gap: 5, align: 'center' }), ruleText]
    : [sigil(`starter:${drive.id}`, drive.color, 52), name, spacer(2), ruleText];
  return panel(children, {
    paddingX: phone ? 9 : 10,
    paddingY: phone ? 9 : 12,
    gap: phone ? 5 : 4,
    stretch: true,
    centre: !phone,
    card: drive.color,
    onTap: () => actions.start(drive),
    minHeight,
  });
}
