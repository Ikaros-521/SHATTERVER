/**
 * The 流派研究 screen (the build lab) as a widget tree — the canvas answer to the DOM
 * `#screen-research` at phone width.
 *
 * The head carries the title with its clear tally and the back button, and under it the
 * rotation line: today's featured trial (a chip in its own colour, ticked once cleared today),
 * tomorrow's, and the ring the rotation days light. The body is the six paths as a three-up
 * grid of tiles — name, progress, a hairline bar, the status mark in the corner — over the
 * selected path's detail: its hero (the capstone's sigil and rule), the build record with its
 * track toggle, the recipe as one tile per card the record wants, the 融合场 ability its star
 * unlocks, and the trial box (rule, star goal, loadout, the last outcome, or why it is locked).
 * The foot keeps the two actions under a finger: back to the protocols, and the trial itself.
 *
 * Every rule is the DOM `ResearchPanel.render`'s; the shell owns the selection, the tracking
 * flag and the last result, and persists the save where the DOM does.
 */

import { t } from '../../core/i18n';
import type { SaveData } from '../../core/storage';
import {
  ORBIT_DAYS,
  PATHS,
  pathById,
  pathProgress,
  rotationAt,
  trialOpen,
  type BuildPath,
  type PathId,
  type ResearchState,
} from '../../game/research';
import { trialBoss, trialConfig, type TrialResult } from '../../game/trials';
import { UPGRADE_MAP } from '../../game/upgrades/defs';
import { bossName, upgradeDescribe, upgradeNameById } from '../../i18n/content';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import { mix, rgba } from '../../ui/canvas/theme';
import {
  button,
  label,
  layoutWidget,
  meter,
  panel,
  paragraph,
  row,
  rule,
  sigil,
  spacer,
  type Widget,
} from '../../ui/canvas/widgets';
import { dialogPadX, dialogPadY, dialogScreen, dialogWidth, markupSpans, vh, type DialogFrame } from './frame';
import { goal, statusMark } from '../researchmodel';

const GOLD = 0xffd24a;
const INK = 'rgba(234, 242, 255, 1)';
/** `#070f21`: the navy a selected lab tile's gradient starts from. */
const NAVY = 0x070f21;
/** The DOM's `max-width: 740px` block: the lab screens' phone type scale. */
const PHONE_MAX = 740;
/** The phone `.lab.dialog`'s own padding (14px 12px) in place of the dialog rule's. */
const PHONE_PAD_X = 12;
const PHONE_PAD_Y = 14;

export interface ResearchScreenState {
  /** The path whose detail stands open. */
  selected: PathId;
  /** The trial that just came home, shown on its own path while that one is selected. */
  result: TrialResult | null;
}

export interface ResearchActions {
  back(): void;
  select(id: PathId): void;
  /** Tracks the selected path, or untracks it if it is the tracked one (persisted by the shell). */
  toggleTrack(): void;
  start(id: PathId): void;
  /** 「选择协议」: back to the starter screen, the DOM's route out of the lab. */
  choose(): void;
  /** Into the 融合场 — with the skill to equip once its star is earned. */
  visitArcade(skill?: PathId): void;
}

export function researchTree(
  save: SaveData,
  state: ResearchScreenState,
  actions: ResearchActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const research = save.records.research;
  const path = pathById(state.selected) ?? PATHS[0];
  const { id } = path;
  const { today, tomorrow, key } = rotationAt();
  const { days, last } = research.rotation;
  const ring = days >= ORBIT_DAYS;
  const phone = width <= PHONE_MAX;
  const titleSize = vh(21, 0.032, 31, height);
  const copy = phone ? 12 : 13;
  const headSize = phone ? 13 : 15;
  const padX = phone ? PHONE_PAD_X : dialogPadX(width);
  const padY = phone ? PHONE_PAD_Y : dialogPadY(height);
  // The dialog box's inner width, where the body lays out (see `dialogScreen`).
  const innerW = dialogWidth(width) - padX * 2;

  // ── head: the title line, then the rotation ──
  const head: Widget[] = [
    row(
      [
        label(t('research.title'), { size: titleSize, weight: '800', spacing: titleSize * 0.08, lineHeight: 1.15 }),
        // `#lab-tally` takes the middle (`margin-right: auto`): the clears of six, then the stars.
        panel(
          [
            label(
              `${t('research.clearCount', { n: Object.keys(research.bestMs).length, total: PATHS.length })}   ·   ★ ${research.stars.length}`,
              { size: copy, weight: '700', color: 'gold', align: 'right' },
            ),
          ],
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
    spacer(8),
    row(
      [
        // Today's featured trial: a chip in its colour, ticked once today's clear is in.
        panel(
          [
            label(`${last === key ? '✓ ' : ''}${t('research.today')} · ${upgradeNameById(today.id)} ›`, {
              size: copy,
              weight: '700',
              colorOverride: rgba(today.color, 1),
              lineHeight: 1.35,
            }),
          ],
          {
            paddingX: 10,
            paddingTop: 6,
            paddingBottom: 6,
            fit: true,
            onTap: () => actions.select(today.id),
            box: { fill: rgba(today.color, 0.09), stroke: rgba(today.color, 0.4), strokeW: 1, radius: 4 },
          },
        ),
        label(`${t('research.tomorrow')} · ${upgradeNameById(tomorrow.id)}`, {
          size: copy,
          color: 'inkDim',
          lineHeight: 1.35,
        }),
        label(t(ring ? 'research.lit' : 'research.ring', { n: days, total: ORBIT_DAYS }), {
          size: copy,
          weight: '700',
          color: 'gold',
          lineHeight: 1.35,
        }),
      ],
      { gap: 10, rowGap: 5, align: 'center', wrap: true, justify: 'start' },
    ),
  ];

  // ── body: the six paths as a three-up grid, then the selected one's detail ──
  const rows: Widget[] = [];
  for (let i = 0; i < PATHS.length; i += 3) {
    rows.push(
      row(
        PATHS.slice(i, i + 3).map((p) => pathTile(research, p, p.id === id, today, actions.select)),
        { gap: 5, align: 'start' },
      ),
    );
    if (i + 3 < PATHS.length) rows.push(spacer(5));
  }
  const body = panel(
    [
      panel(rows, { padding: 0, gap: 0, bg: false, stroke: false }),
      spacer(8),
      panel(detail(research, path, state.result, actions, phone, headSize, copy, innerW, height, m), {
        padding: 0,
        gap: 8,
        bg: false,
        stroke: false,
      }),
    ],
    { padding: 0, gap: 0, bg: false, stroke: false },
  );

  // ── foot: the two actions, the local-progress note under them ──
  const unlocked = trialOpen(research, path);
  const canStart = unlocked || path === today;
  const replay = !!research.bestMs[id] || state.result?.id === id;
  const foot: Widget[] = [
    row(
      [
        button(t('research.choose'), actions.choose, {
          variant: 'ghost',
          size: phone ? 13 : 15,
          paddingH: 8,
          padV: 12,
          stretch: true,
        }),
        button(t(replay ? 'research.again' : 'research.start'), () => actions.start(id), {
          variant: 'primary',
          size: phone ? 13 : 15,
          paddingH: 8,
          padV: 12,
          stretch: true,
          disabled: !canStart,
          // `.lab-actions .btn:not(.btn-ghost) { background: var(--path) }`.
          fillOverride: rgba(path.color, 1),
        }),
      ],
      { gap: 10, align: 'start' },
    ),
    spacer(14),
    paragraph(t('research.local'), { size: copy, color: 'inkDim', align: 'center', lineHeight: 1.5 }),
  ];

  const frame: DialogFrame = {
    head,
    body,
    foot,
    padX,
    padY,
  };
  return dialogScreen(frame, width, height, m);
}

/**
 * One `.lab-path` on a phone: the capstone's name over its record's share of the recipe, a
 * hairline bar, and its status mark in the free corner. The selected one wears the path's
 * wash, border and left bar; the rest the plain tile.
 */
function pathTile(
  state: ResearchState,
  p: BuildPath,
  selected: boolean,
  today: BuildPath,
  onSelect: (id: PathId) => void,
): Widget {
  const [n, total] = pathProgress(p, state.peaks);
  const starred = state.stars.includes(p.id);
  const tint = rgba(p.color, 1);
  return panel(
    [
      label(upgradeNameById(p.id), { size: 13, weight: '700', align: 'center', lineHeight: 1.3 }),
      spacer(3),
      label(`${state.tracked === p.id ? t('research.tracking') + ' · ' : ''}${n}/${total}`, {
        size: 10,
        color: 'inkDim',
        align: 'center',
        lineHeight: 1.3,
      }),
      spacer(2),
      // `.lab-copy i`: the record's share of the recipe, a 3px bar in the path's colour.
      row([meter([{ color: p.color, share: n }], 3, total > 0 ? n / total : 0)], { gap: 0 }),
    ],
    {
      paddingX: 6,
      paddingTop: 8,
      paddingBottom: 8,
      gap: 0,
      stretch: true,
      centre: true,
      onTap: () => onSelect(p.id),
      // The status mark sits in the free corner (the DOM's absolute `b`), gold once starred.
      overlay: label(statusMark(state, p, today), {
        size: 11,
        weight: '700',
        colorOverride: starred ? rgba(GOLD, 1) : tint,
      }),
      overlayAnchor: 'bottom-right',
      overlayInset: 6,
      box: selected
        ? {
            gradient: [rgba(mix(NAVY, p.color, 0.12), 1), 'rgba(10, 18, 40, 0.9)'],
            gradientDeg: 110,
            stroke: rgba(p.color, 0.46),
            strokeW: 1,
            radius: 5,
            // `box-shadow: inset 3px 0 var(--path)`.
            bar: tint,
          }
        : { fill: 'rgba(13, 20, 42, 0.75)', stroke: 'rgba(255, 255, 255, 0.11)', strokeW: 1, radius: 5 },
    },
  );
}

/** `#lab-detail`: the selected path's hero, record, recipe, reward and trial box. */
function detail(
  state: ResearchState,
  path: BuildPath,
  result: TrialResult | null,
  actions: ResearchActions,
  phone: boolean,
  headSize: number,
  copy: number,
  innerW: number,
  height: number,
  m: TextMeasurer,
): Widget[] {
  const { id, color } = path;
  const tint = rgba(color, 1);
  const tracking = state.tracked === id;
  const unlocked = trialOpen(state, path);
  const earned = state.stars.includes(id);
  const time = state.bestMs[id];
  const done = result?.id === id ? result : null;
  const config = trialConfig(path);
  // `.lab-hero h3`: `clamp(19px, 2.7vh, 26px)`.
  const nameSize = vh(19, 0.027, 26, height);

  // `.lab-hero`: the capstone's sigil beside its name and rule, a hairline of its colour under.
  const hero = panel(
    [
      row(
        [
          sigil(id, color, phone ? 56 : 84),
          panel(
            [
              label(upgradeNameById(id), { size: nameSize, weight: '800', colorOverride: tint, lineHeight: 1.2 }),
              spacer(4),
              paragraph('', {
                size: copy,
                color: 'inkDim',
                lineHeight: 1.5,
                spans: markupSpans(upgradeDescribe(UPGRADE_MAP[id], 1), INK),
              }),
            ],
            { padding: 0, gap: 0, bg: false, stroke: false, stretch: true },
          ),
        ],
        { gap: phone ? 10 : 18, align: 'center' },
      ),
      rule(color, false, 4, 4, 0.32),
    ],
    { paddingX: phone ? 10 : 16, paddingTop: 10, paddingBottom: 0, gap: 0, stretch: true, box: { fill: 'rgba(255, 255, 255, 0.02)' } },
  );

  // `.lab-line`: the record's heading, the track toggle at the row's end (`#lab-track`).
  const line = row(
    [
      label(t('research.library'), { size: headSize, weight: '700', spacing: headSize * 0.08 }),
      spacer(0, { flex: true }),
      button(t(tracking ? 'research.untrack' : 'research.track'), actions.toggleTrack, {
        variant: 'ghost',
        size: 13,
        paddingH: 14,
        padV: 6,
        box: {
          fill: tracking ? rgba(color, 0.15) : 'rgba(0, 0, 0, 0)',
          stroke: rgba(color, 0.5),
          strokeW: 1,
          radius: 4,
        },
        textOverride: tint,
      }),
    ],
    { gap: 10, align: 'center' },
  );

  // `ol.lab-recipe`: one tile per card the record wants, lit where the peak meets the need.
  // Flex items stretch to the row's tallest: the tiles are measured once, then re-made at that floor.
  const tile = ([key, required]: [string, number], floor = 0): Widget => {
    const level = state.peaks[key] ?? 0;
    const lit = level >= required;
    return panel(
      [
        // An unlit card's mark is greyed out (the DOM's grayscale filter).
        sigil(key, lit ? color : 0x66779c, 32),
        spacer(3),
        paragraph(upgradeNameById(key), {
          size: copy,
          color: lit ? 'ink' : 'inkDim',
          align: 'center',
          lineHeight: 1.3,
        }),
        label(`${level}/${required}${lit ? ' ✓' : ''}`, {
          size: copy,
          weight: '700',
          color: lit ? 'ink' : 'inkDim',
          colorOverride: lit ? tint : undefined,
          align: 'center',
        }),
      ],
      {
        paddingX: 4,
        paddingTop: 8,
        paddingBottom: 8,
        gap: 0,
        stretch: true,
        centre: true,
        minHeight: floor,
        box: { fill: 'rgba(255, 255, 255, 0.024)', stroke: 'rgba(255, 255, 255, 0.08)', strokeW: 1 },
      },
    );
  };
  const wants = Object.entries(path.needs) as [string, number][];
  const probes = wants.map((entry) => tile(entry));
  layoutWidget(row(probes, { gap: 7, align: 'start' }), 0, 0, innerW, m);
  const tallest = Math.max(...probes.map((probe) => probe.h));
  const recipe = row(
    wants.map((entry) => tile(entry, tallest)),
    { gap: 7, align: 'start' },
  );

  // `.arc-reward`: the 融合场 ability the star unlocks, or the invitation to earn it.
  const reward = panel(
    [
      label(
        `${earned ? '★ ' : '☆ '}${t(earned ? 'arcade.use' : 'arcade.earn', { name: t('arcade.' + id) })}  ›`,
        { size: phone ? 12 : 14, weight: '700', color: 'gold', lineHeight: 1.4 },
      ),
      label(t(`arcade.${id}Desc`), { size: phone ? 11 : 12, color: 'inkDim', lineHeight: 1.4 }),
    ],
    {
      paddingX: phone ? 8 : 13,
      paddingTop: phone ? 6 : 9,
      paddingBottom: phone ? 6 : 9,
      gap: 4,
      stretch: true,
      onTap: () => actions.visitArcade(earned ? id : undefined),
      box: {
        gradient: ['rgba(255, 207, 97, 0.08)', 'rgba(255, 255, 255, 0.012)'],
        gradientDeg: 105,
        gradientStop: 1,
        stroke: earned ? 'rgba(255, 213, 121, 0.59)' : 'rgba(255, 207, 97, 0.2)',
        strokeW: 1,
        radius: 5,
      },
    },
  );

  // `.lab-trial`: the rule, the star goal, the loadout, and how the last one went.
  const trial: Widget[] = [
    row(
      [
        label(t('research.trial'), { size: headSize, weight: '700', spacing: headSize * 0.08 }),
        ...(time
          ? [
              spacer(0, { flex: true }),
              label(t('research.best', { time: (time / 1000).toFixed(2) }), { size: copy, color: 'inkDim' }),
            ]
          : []),
      ],
      { gap: 10, align: 'center' },
    ),
    spacer(4),
    paragraph(t('research.rule', { name: bossName(trialBoss(id)) }), { size: copy, color: 'inkDim', lineHeight: 1.5 }),
    spacer(4),
    label(`★ ${goal(id)}${state.stars.includes(id) ? '  ✓' : ''}`, { size: 15, weight: '700', color: 'gold', lineHeight: 1.45 }),
    paragraph(
      Object.entries(config.upgrades)
        .map(([key, n]) => upgradeNameById(key) + (n > 1 ? ' Lv' + n : ''))
        .join(' · '),
      { size: 12, color: 'inkDim', lineHeight: 1.5 },
    ),
  ];
  if (done) {
    trial.push(
      spacer(8),
      hairline(),
      spacer(8),
      row(
        [
          label(
            `${t(done.won ? 'research.won' : 'research.failed')} · ${(done.timeMs / 1000).toFixed(2)}s${done.record ? ' · ' + t('research.newBest') : ''}`,
            { size: 14, weight: '700', colorOverride: tint, lineHeight: 1.4 },
          ),
          spacer(0, { flex: true }),
          label(`${goal(id, done.value)}${done.star ? '  ★ ' + t('research.star') : ''}`, {
            size: 14,
            colorOverride: tint,
            lineHeight: 1.4,
          }),
        ],
        { gap: 4, align: 'center', wrap: true, justify: 'start' },
      ),
    );
  }
  if (!unlocked) {
    trial.push(
      spacer(8),
      hairline(),
      spacer(8),
      paragraph(t(path === rotationAt().today ? 'research.keep' : 'research.unlock', { name: upgradeNameById(path.entry) }), {
        size: copy,
        color: 'ink',
        colorOverride: tint,
        lineHeight: 1.5,
      }),
    );
  }

  return [
    hero,
    line,
    recipe,
    paragraph(`${t('research.peaks')} ${t('research.hint')}`, { size: copy, color: 'inkDim', lineHeight: 1.5 }),
    reward,
    panel(trial, {
      padding: phone ? 10 : 16,
      gap: 4,
      stretch: true,
      box: { fill: 'rgba(255, 255, 255, 0.024)', stroke: 'rgba(255, 255, 255, 0.08)', strokeW: 1, radius: 5 },
    }),
  ];
}

/** A 1px hairline in the faint white the lab's boxes share (`.lab-outcome`'s top border). */
function hairline(): Widget {
  return rule(0xffffff, false, 4, 4, 0.11);
}
