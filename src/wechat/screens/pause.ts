/**
 * The pause screen: resume, or abandon the run. Walking away forfeits the run — no settlement,
 * no cloud submit — the same rule the DOM's 放弃本局 applies. Below the buttons sits the colour
 * guide the DOM pause gained with the damage log (0.15.0): every hue the numbers wear, the
 * build's output and the paddle's losses side by side. The card renders full-width with
 * headroom: `CanvasUi.setTree` relayouts every root at (0,0,width), so hand-positioned frames
 * do not survive the install.
 */

import { t } from '../../core/i18n';
import { DEALT_COLORS, hitColor } from '../../game/damageColors';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import { button, label, panel, row, spacer, type Widget } from '../../ui/canvas/widgets';

export interface PauseActions {
  resume(): void;
  abandon(): void;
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

export function pauseTree(
  actions: PauseActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  void m;
  const pad = Math.max(18, Math.min(30, width * 0.06));
  // One legend entry: the coloured dot glyph and the words, on one quiet line.
  const entry = (color: number, key: string): Widget =>
    row(
      [
        label('●', { size: 11, colorOverride: `#${color.toString(16).padStart(6, '0')}` }),
        label(t(`log.legend.${key}`), { size: 12, color: 'inkDim' }),
      ],
      { gap: 7, align: 'start' },
    );
  const group = (title: string, entries: Widget[]): Widget =>
    panel([label(title, { size: 11, color: 'accent', weight: '700', alpha: 0.85 }), ...entries], {
      padding: 0,
      gap: 5,
      bg: false,
      stroke: false,
    });
  // Stacked, not side by side: the longest entry (触发 · 爆炸、闪电、光束、碎片) must fit a
  // 360px phone's column, and the tall card still clears the small-phone viewport.
  const legend = panel(
    [
      group(
        t('log.legendDealt'),
        LEGEND_DEALT.map(([color, key]) => entry(color, key)),
      ),
      group(
        t('log.legendTaken'),
        LEGEND_TAKEN.map(([kind, key]) => entry(hitColor(kind), key)),
      ),
    ],
    { padding: 0, gap: 12, bg: false, stroke: false },
  );
  return panel(
    [
      spacer(Math.round(height * 0.08)),
      label('PAUSED', { size: 11, color: 'accent', weight: '700', alpha: 0.85 }),
      label(t('pause.title'), { size: 26, weight: '900' }),
      spacer(16),
      button(t('pause.resume'), actions.resume, { variant: 'primary', size: 16, stretch: true }),
      spacer(4),
      button(t('pause.abandon'), actions.abandon, { variant: 'danger', size: 15, stretch: true }),
      spacer(12),
      label(t('log.legendTitle'), { size: 13, color: 'inkDim', weight: '700', spacing: 1 }),
      spacer(8),
      legend,
    ],
    { padding: pad, gap: 8, bg: false, stroke: false },
  );
}
