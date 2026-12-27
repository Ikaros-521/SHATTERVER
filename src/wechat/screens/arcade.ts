/**
 * The 融合场 screen as a widget tree — the canvas answer to the DOM `#screen-arcade` at phone
 * width.
 *
 * The head carries the title with its star tally and the back button, then the two tabs (the
 * card fusions, the primary protocols) and the tab's one-line introduction. The body is the
 * tab's stages as a three-up grid of tiles — a stage's name over the two cards it pairs — over
 * the selected stage's detail: its hero, its guide (the 花式击球 rules, or a primary's own
 * lines), the six star abilities with the slots they fill, and the stage's objective with its
 * best time and, after a run, how that one went. The foot keeps the play button under a finger.
 *
 * Every rule is the DOM `ArcadePanel.render`'s; the shell owns the selection and the last
 * result, and persists the save where the DOM does (see `labactions.ts`).
 */

import { t } from '../../core/i18n';
import type { SaveData } from '../../core/storage';
import { skillSlots, PATHS, type PathId } from '../../game/research';
import { arcadeBoss, arcadeOpen, type ArcadeId, type ArcadeResult } from '../../game/arcade';
import { DRIVES, driveById } from '../../game/drives';
import { bossName, starterDesc, upgradeNameById } from '../../i18n/content';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import { mix, rgba } from '../../ui/canvas/theme';
import { button, label, panel, paragraph, row, rule, sigil, spacer, type Widget } from '../../ui/canvas/widgets';
import { cutChip, dialogScreen, vh, type DialogFrame } from './frame';
import { driveGuideBox, trickGuideBox } from './guides';
import { ARCADE_COMBOS, ARCADE_GROUPS, arcadeHint, arcadeMark, arcadeName, arcadeTint, type ArcadeGroup } from '../researchmodel';

/** The DOM's `max-width: 740px` block: the lab screens' phone type scale. */
const PHONE_MAX = 740;
/** The phone `.lab.dialog`'s own padding (14px 12px) in place of the dialog rule's. */
const PHONE_PAD_X = 12;
const PHONE_PAD_Y = 14;
const ACCENT = 0x27e0ff;
/** The selected tile's gradient: `#0c1727` with the stage's colour, to `#111931`. */
const NAVY = 0x0c1727;
/** `.arc-item` / `.arc-skill`: `#121a31bd` in a `#ffffff1f` hairline, 5px corners. */
const TILE = { fill: 'rgba(18, 26, 49, 0.74)', stroke: 'rgba(255, 255, 255, 0.12)', strokeW: 1, radius: 5 };
/** A locked skill: `#ffffff04` — barely a tile at all. */
const LOCKED = { fill: 'rgba(255, 255, 255, 0.016)', stroke: 'rgba(255, 255, 255, 0.12)', strokeW: 1, radius: 5 };

export interface ArcadeScreenState {
  /** The stage whose detail stands open. */
  selected: ArcadeId;
  /** The run that just came home, shown while its own stage is selected. */
  result: ArcadeResult | null;
}

export interface ArcadeActions {
  back(): void;
  select(id: ArcadeId): void;
  setGroup(group: ArcadeGroup): void;
  /** A star not yet earned: off to the lab, to the path that earns it. */
  study(id: PathId): void;
  /** An earned one: wear it into the arena, or take it off (persisted by the shell). */
  equip(id: PathId): void;
  start(id: ArcadeId): void;
}

export function arcadeTree(
  save: SaveData,
  state: ArcadeScreenState,
  actions: ArcadeActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const research = save.records.research;
  const id = state.selected;
  const drive = driveById(id);
  const color = arcadeTint(id);
  const tint = rgba(color, 1);
  const phone = width <= PHONE_MAX;
  const titleSize = vh(21, 0.032, 31, height);
  const copy = phone ? 12 : 13;
  const headSize = phone ? 13 : 15;
  const padX = phone ? PHONE_PAD_X : undefined;
  const padY = phone ? PHONE_PAD_Y : undefined;

  // ── head: the title line, the tabs, the tab's introduction ──
  const group: ArcadeGroup = drive ? 'primaries' : 'combos';
  const head: Widget[] = [
    row(
      [
        label(t('arcade.title'), { size: titleSize, weight: '800', spacing: titleSize * 0.08, lineHeight: 1.15 }),
        panel(
          [label(`★ ${research.stars.length}/${PATHS.length}`, { size: copy, weight: '700', color: 'gold', align: 'right' })],
          { padding: 0, gap: 0, bg: false, stroke: false, stretch: true },
        ),
        button(t('common.back'), actions.back, {
          variant: 'ghost',
          size: phone ? 12 : 14,
          paddingH: phone ? 10 : 16,
          padV: phone ? 8 : 9,
        }),
      ],
      { gap: 10, align: 'center' },
    ),
    spacer(14),
    row(
      ARCADE_GROUPS.map((name) => {
        const on = name === group;
        return cutChip(
          [
            label(t(`drive.${name}`), {
              size: 12,
              weight: '700',
              spacing: 12 * 0.08,
              align: 'center',
              lineHeight: 1.35,
              ...(on
                ? { colorOverride: rgba(ACCENT, 1), glow: rgba(ACCENT, 0.6), glowBlur: 12 }
                : { color: 'inkDim' }),
            }),
          ],
          {
            paddingX: 13,
            paddingTop: 5,
            paddingBottom: 5,
            cut: 7,
            colour: ACCENT,
            on,
            tint: 0.12,
            onTap: () => actions.setGroup(name),
          },
        );
      }),
      { gap: 6, align: 'start', wrap: true, justify: 'start' },
    ),
    spacer(8),
    paragraph(t(drive ? 'drive.try' : 'arcade.intro'), { size: copy, color: 'inkDim', lineHeight: 1.5 }),
  ];

  // ── body: the tab's stages as a three-up grid, then the selected one's detail ──
  // Every stage but the last fills three-up rows; the last spans its own row (the phone's
  // `.arc-item:last-child`), its copy inline.
  const choices: readonly ArcadeId[] = drive ? DRIVES.map((d) => d.id) : ARCADE_COMBOS;
  const rest = choices.slice(0, -1);
  const last = choices[choices.length - 1]!;
  const tiles: Widget[] = [];
  for (let i = 0; i < rest.length; i += 3) {
    tiles.push(
      row(rest.slice(i, i + 3).map((key) => stageTile(save, key, key === id, false, actions.select)), {
        gap: 5,
        align: 'start',
      }),
    );
    tiles.push(spacer(5));
  }
  tiles.push(stageTile(save, last, last === id, true, actions.select));

  const slots = skillSlots(research);
  const skills: Widget[] = [];
  for (let i = 0; i < PATHS.length; i += 3) {
    skills.push(
      row(
        PATHS.slice(i, i + 3).map((p) => skillTile(research, p, actions)),
        { gap: 6, align: 'start' },
      ),
    );
    if (i + 3 < PATHS.length) skills.push(spacer(6));
  }
  const best = research.fusionBest[id];
  const result = state.result?.id === id ? state.result : null;
  const open = arcadeOpen(research, id);

  const detail: Widget[] = [
    // `.lab-hero`: the stage's mark beside its name and rule, a hairline of its colour under.
    panel(
      [
        row(
          [
            sigil(arcadeMark(id, true), color, phone ? 56 : 84),
            panel(
              [
                label(arcadeName(id), { size: vh(19, 0.027, 26, height), weight: '800', colorOverride: tint, lineHeight: 1.2 }),
                spacer(4),
                paragraph(drive ? starterDesc(drive) : t(`arcade.${id}Desc`), { size: copy, color: 'inkDim', lineHeight: 1.5 }),
              ],
              { padding: 0, gap: 0, bg: false, stroke: false, stretch: true },
            ),
          ],
          { gap: phone ? 10 : 18, align: 'center' },
        ),
        rule(color, false, 4, 4, 0.32),
      ],
      { paddingX: phone ? 10 : 16, paddingTop: 10, paddingBottom: 0, gap: 0, stretch: true, box: { fill: 'rgba(255, 255, 255, 0.02)' } },
    ),
    drive ? driveGuideBox(drive, undefined, width) : trickGuideBox(undefined, width),
    row(
      [
        label(t('arcade.slots', { n: research.equipped.length, max: slots }), {
          size: headSize,
          weight: '700',
          spacing: headSize * 0.08,
        }),
        spacer(0, { flex: true }),
        label(t('arcade.unlocks'), { size: phone ? 11 : 13, color: 'inkDim' }),
      ],
      { gap: 10, align: 'center' },
    ),
    panel(skills, { padding: 0, gap: 0, bg: false, stroke: false }),
    // `.arc-goal`: the stage's objective in its colour, the best time beside it.
    row(
      [
        label(t('arcade.target', { name: bossName(arcadeBoss(id)) }), { size: 14, weight: '700', colorOverride: tint, lineHeight: 1.4 }),
        ...(best
          ? [spacer(0, { flex: true }), label(t('research.best', { time: (best / 1000).toFixed(2) }), { size: copy, color: 'inkDim' })]
          : []),
      ],
      { gap: 10, align: 'center' },
    ),
  ];
  if (result) {
    // `.lab-outcome`: how the last run went, over the box's top hairline.
    detail.push(
      panel(
        [
          hairline(),
          spacer(8),
          row(
            [
              label(
                `${t(result.won ? 'arcade.won' : 'arcade.lost')} · ${(result.timeMs / 1000).toFixed(2)}s${result.record ? ' · ' + t('research.newBest') : ''}`,
                { size: 14, weight: '700', colorOverride: tint, lineHeight: 1.4 },
              ),
              spacer(0, { flex: true }),
              label(t('arcade.results', { n: result.casts, k: result.styles }), { size: 14, colorOverride: tint, lineHeight: 1.4 }),
            ],
            { gap: 4, align: 'center', wrap: true, justify: 'start' },
          ),
        ],
        { padding: 0, gap: 0, bg: false, stroke: false },
      ),
    );
  }

  const body = panel(
    [panel(tiles, { padding: 0, gap: 0, bg: false, stroke: false }), spacer(8), panel(detail, { padding: 0, gap: 7, bg: false, stroke: false })],
    { padding: 0, gap: 0, bg: false, stroke: false },
  );

  // ── foot: the play button, the local-progress note under it ──
  const foot: Widget[] = [
    button(t(open ? (result ? 'arcade.retry' : 'arcade.play') : 'arcade.six'), () => actions.start(id), {
      variant: 'primary',
      size: phone ? 13 : 15,
      paddingH: 8,
      padV: 12,
      stretch: true,
      disabled: !open,
      fillOverride: tint,
    }),
    spacer(14),
    paragraph(t('arcade.local'), { size: copy, color: 'inkDim', align: 'center', lineHeight: 1.5 }),
  ];

  const frame: DialogFrame = { head, body, foot, padX, padY };
  return dialogScreen(frame, width, height, m);
}

/** One `.arc-item`: a stage's name over its pair, in the stage's colour once it is the one selected. */
function stageTile(
  save: SaveData,
  id: ArcadeId,
  selected: boolean,
  wide: boolean,
  onSelect: (id: ArcadeId) => void,
): Widget {
  const tint = rgba(arcadeTint(id), 1);
  const cleared = !!save.records.research.fusionBest[id];
  const name = label(`${arcadeName(id)}${cleared ? ' ✓' : ''}`, {
    size: 12,
    weight: '700',
    colorOverride: selected ? tint : undefined,
    color: 'ink',
    align: 'center',
    lineHeight: 1.4,
  });
  const hint = label(arcadeHint(id), { size: 11, color: 'inkDim', align: 'center', lineHeight: 1.4 });
  return panel(
    [wide ? row([name, hint], { gap: 12, align: 'center', justify: 'center' }) : panel([name, hint], { padding: 0, gap: 2, bg: false, stroke: false, centre: true })],
    {
      paddingX: 5,
      paddingTop: 7,
      paddingBottom: 7,
      gap: 2,
      stretch: true,
      centre: true,
      onTap: () => onSelect(id),
      box: selected
        ? {
            gradient: [rgba(mix(NAVY, arcadeTint(id), 0.17), 1), '#111931'],
            gradientDeg: 100,
            stroke: rgba(arcadeTint(id), 0.6),
            strokeW: 1,
            radius: 5,
            bar: tint,
          }
        : TILE,
    },
  );
}

/** One `.arc-skill`: a star ability — worn (✓), earned (★), or locked (☆, off to its path). */
function skillTile(research: SaveData['records']['research'], path: { id: PathId; color: number }, actions: ArcadeActions): Widget {
  const key = path.id;
  const owned = research.stars.includes(key);
  const worn = research.equipped.includes(key);
  const tint = rgba(path.color, 1);
  return panel(
    [
      label(`${worn ? '✓ ' : owned ? '★ ' : '☆ '}${t(`arcade.${key}`)}`, {
        size: 12,
        weight: '700',
        color: owned ? 'ink' : 'inkDim',
        colorOverride: owned ? tint : undefined,
        align: 'center',
        lineHeight: 1.4,
      }),
      label(owned ? t(`arcade.${key}Desc`) : `${upgradeNameById(key)} ›`, {
        size: 11,
        color: 'inkDim',
        align: 'center',
        lineHeight: 1.4,
      }),
    ],
    {
      paddingX: 5,
      paddingTop: 7,
      paddingBottom: 7,
      gap: 2,
      stretch: true,
      centre: true,
      onTap: () => (owned ? actions.equip(key) : actions.study(key)),
      box: owned && worn
        ? {
            gradient: [rgba(mix(NAVY, path.color, 0.17), 1), '#111931'],
            gradientDeg: 100,
            stroke: rgba(path.color, 0.6),
            strokeW: 1,
            radius: 5,
            bar: tint,
          }
        : owned
          ? TILE
          : LOCKED,
    },
  );
}

/** A 1px hairline in the faint white the lab's boxes share (`.lab-outcome`'s top border). */
function hairline(): Widget {
  return rule(0xffffff, false, 4, 4, 0.11);
}
