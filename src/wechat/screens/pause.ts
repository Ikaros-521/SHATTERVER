/**
 * The pause screen: resume, settings, or abandon the run — the DOM's narrow dialog over the
 * frozen run. Under the title sit the guides a newer run carries (the DOM `#pause-tricks`): a
 * primary protocol's own lines with the build ticking its upgrades, the 花式击球 rules with the
 * run's meter. Then the colour guide the DOM pause gained with the damage log (0.15.0), folded
 * until tapped: every hue the numbers wear, the build's output over the paddle's losses.
 * Walking away forfeits the run — no settlement, no cloud submit — the same rule the DOM's
 * 放弃本局 applies.
 */

import { t } from '../../core/i18n';
import { DEALT_COLORS, hitColor } from '../../game/damageColors';
import type { Drive } from '../../game/drives';
import type { TrickPlay } from '../../game/tricks';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import { rgba } from '../../ui/canvas/theme';
import { button, label, mark, panel, paragraph, row, spacer, type Widget } from '../../ui/canvas/widgets';
import { backButton, dialogHead, dialogScreen, vh, type DialogFrame } from './frame';
import { driveGuideBox, trickGuideBox } from './guides';

const ACCENT = 0x27e0ff;

export interface PauseState {
  openSupply?: () => void;
  guideOpen?: boolean;
  toggleGuide?: () => void;
  balance?: string;
  /** True while the colour guide is unfolded (the DOM `details.legend[open]`). */
  legendOpen: boolean;
  /** The run's seed, shown in the footer. */
  seed: number | string;
  /** The primary protocol the run plays, with its build: its guide leads the body. */
  drive?: { def: Drive; levels: Record<string, number> };
  /** The run's 花式击球 meter: the moves' guide, a used move ticked. */
  tricks?: TrickPlay;
}

export interface PauseActions {
  resume(): void;
  settings(): void;
  abandon(): void;
  toggleLegend(): void;
}

/** The dealt side of the DOM legend (`UI.LEGEND_DEALT`): colour + `log.legend.*` key. */
const LEGEND_DEALT: [number, string][] = [
  [0xffffff, 'ball'],
  [DEALT_COLORS.secondary, 'proc'],
  [DEALT_COLORS.area, 'zone'],
  [DEALT_COLORS.dot, 'dot'],
  [0xffd24a, 'crit'],
  [0xd9a6ff, 'execute'],
];

/** The taken side: the four channels a paddle actually loses shield to. */
const LEGEND_TAKEN: [string, string][] = [
  ['bullet', 'bullet'],
  ['beam', 'beamTaken'],
  ['strike', 'strikeTaken'],
  ['breach', 'breach'],
];

export function supplyTree(
  menu: ReturnType<typeof import('../../ui/supplyMenu').supplyMenu>,
  back: () => void,
  refresh: (text: string) => void,
  receipt: string,
  width: number,
  height: number,
  m: TextMeasurer,
): Widget {
  return dialogScreen(
    {
      boxWidth: Math.min(440, width * 0.94),
      head: dialogHead(menu.balance, menu.title, { viewportH: height }),
      body: panel(
        [
          paragraph([receipt, menu.status].filter(Boolean).join(' · '), { size: 12, color: 'ink' }),
          ...(menu.hint ? [paragraph(menu.hint, { size: 12, color: 'inkDim' })] : []),
          ...menu.items.map((item) =>
            button(
              item.text,
              () => {
                if (item.exchange()) refresh(t('pause.supplyDone') + ' · ' + item.text);
              },
              {
                size: 12,
                paddingV: 8,
                stretch: true,
                disabled: item.disabled,
                disabledOpacity: 0.75,
                sub: item.cost + (item.detail ? ' · ' + item.detail : ''),
                subSize: 11,
                subSpacing: 0,
              },
            ),
          ),
        ],
        { padding: 0, gap: 7, bg: false, stroke: false },
      ),
      foot: [backButton(t('common.back'), back)],
    },
    width,
    height,
    m,
  );
}

export function pauseTree(
  actions: PauseActions,
  state: PauseState,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  // The DOM `.dialog-narrow` at its full `94vw`: its menu list is wider than the box's column
  // and holds it open, where every other dialog shrinks to the screen's padding.
  const boxW = width * 0.94;
  const listW = Math.min(390, width * 0.88);
  // Small phones drop the captions and shrink the label (the DOM's short-host query).
  const small = width < 700 && height < 760;
  const labelSize = small ? 13.5 : vh(14, 0.022, 19, height);

  // The guides first (the DOM `#pause-tricks`): the protocol's own lines when the run plays
  // one, the 花式击球 rules when a meter is in play — both under a 14px break.
  const body: Widget[] = [];
  if (state.openSupply) {
    body.push(
      button(t('pause.exchange') + '   ◆ ' + state.balance, state.openSupply, {
        variant: 'gold',
        size: 14,
        stretch: true,
      }),
      spacer(8),
    );
  }
  if (state.toggleGuide && (state.drive || state.tricks)) {
    body.push(
      button(t('pause.guide'), state.toggleGuide, {
        size: 12,
        variant: 'ghost',
        trailing: state.guideOpen ? '−' : '+',
      }),
      spacer(6),
    );
  }
  if (!state.toggleGuide || state.guideOpen) {
    if (state.drive) body.push(driveGuideBox(state.drive.def, state.drive.levels, width), spacer(14));
    if (state.tricks) body.push(trickGuideBox(state.tricks, width), spacer(14));
  }
  body.push(legend(state.legendOpen, actions.toggleLegend));
  // The list's top margin and the legend's bottom one collapse into the larger (the DOM blocks).
  body.push(spacer(Math.max(vh(12, 0.03, 34, height), 14)));
  body.push(
    panel(
      [
        menuItem(t('pause.resume'), 'RESUME', labelSize, small, actions.resume),
        spacer(vh(5, 0.01, 10, height)),
        menuItem(t('pause.settings'), 'SETTINGS', labelSize, small, actions.settings),
        spacer(vh(5, 0.01, 10, height)),
        menuItem(t('pause.abandon'), 'ABANDON RUN', labelSize, small, actions.abandon),
      ],
      { padding: 0, bleed: Math.max(0, listW - (boxW - 40)), bg: false, stroke: false },
    ),
  );

  const frame: DialogFrame = {
    boxWidth: boxW,
    head: dialogHead('PAUSED', t('pause.title'), { viewportH: height }),
    body: panel(body, { padding: 0, gap: 0, bg: false, stroke: false }),
    foot: [
      row(
        [
          label('SEED', { size: 11, weight: '700', color: 'inkFaint', spacing: 11 * 0.24, lineHeight: 1.5 }),
          label(String(state.seed), {
            size: 11,
            weight: '700',
            color: 'inkDim',
            spacing: 11 * 0.08,
            lineHeight: 1.5,
          }),
        ],
        { gap: 6, align: 'center', justify: 'start' },
      ),
    ],
  };
  return dialogScreen(frame, width, height, m);
}

/**
 * The DOM `.menu-item`: its own translucent navy, a white hairline, the top-right corner cut
 * off, the label over its small tracked caption — both left-aligned in an 18px inset.
 */
function menuItem(text: string, caption: string, size: number, small: boolean, onTap: () => void): Widget {
  return button(text, onTap, {
    size,
    ...(small ? {} : { sub: caption, subSize: 10, subSpacing: 3 }),
    letterSpacing: size * 0.06,
    textColor: 'ink',
    subColor: 'inkFaint',
    // The DOM's 12px padding around a 1px border reads as 13 inside the kit's frame.
    paddingV: 13,
    paddingH: 19,
    chamfer: true,
    fillOverride: 'rgba(10, 14, 32, 0.66)',
    strokeOverride: 'rgba(255, 255, 255, 0.12)',
    stretch: true,
  });
}

/**
 * `details.legend`: an accent-edged box whose summary line folds the guide away. Only the
 * summary toggles it — the list under it is reading, not a switch.
 */
function legend(open: boolean, toggle: () => void): Widget {
  const children: Widget[] = [
    panel(
      [
        row(
          [
            // The disclosure triangle, drawn rather than typed: the glyph is not on every host.
            mark(
              8,
              open
                ? [
                    [0, 0.1],
                    [1, 0.1],
                    [0.5, 0.95],
                  ]
                : [
                    [0.08, 0],
                    [0.08, 1],
                    [0.95, 0.5],
                  ],
              0x66779c,
              1.4,
            ),
            label(t('log.legendTitle'), {
              size: 12.5,
              weight: '700',
              color: 'inkFaint',
              spacing: 12.5 * 0.16,
              lineHeight: 1.5,
            }),
          ],
          { gap: 7, align: 'center', justify: 'start' },
        ),
      ],
      { padding: 0, bg: false, stroke: false, onTap: toggle },
    ),
  ];
  if (open) {
    children.push(
      spacer(8),
      group(
        t('log.legendDealt'),
        LEGEND_DEALT.map(([color, key]) => entry(color, t(`log.legend.${key}`))),
      ),
      spacer(6),
      group(
        t('log.legendTaken'),
        LEGEND_TAKEN.map(([kind, key]) => entry(hitColor(kind), t(`log.legend.${key}`))),
      ),
    );
  }
  return panel(children, {
    paddingX: 14,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 0,
    box: { stroke: rgba(ACCENT, 0.2), strokeW: 1, radius: 8 },
  });
}

/** One column of the guide: its tracked heading, 4px of air, the entries 3px apart. */
function group(title: string, entries: Widget[]): Widget {
  return panel(
    [
      label(title, { size: 11, weight: '700', color: 'inkFaint', spacing: 11 * 0.16, lineHeight: 1.5 }),
      spacer(4),
      panel(entries, { padding: 0, gap: 3, bg: false, stroke: false }),
    ],
    { padding: 0, gap: 0, bg: false, stroke: false },
  );
}

/** One entry: the 7px dot in its own light, 7px of air, the words in ink-dim. */
function entry(color: number, text: string): Widget {
  return row(
    [
      panel([], {
        paddingX: 3.5,
        paddingTop: 3.5,
        paddingBottom: 3.5,
        fit: true,
        box: { fill: rgba(color, 1), pill: true, glow: rgba(color, 0.7), glowBlur: 8 },
      }),
      label(text, { size: 12.5, color: 'inkDim', lineHeight: 1.5 }),
    ],
    { gap: 7, align: 'center', justify: 'start' },
  );
}
