/**
 * The two guides a preset run and the 融合场 share (the DOM `trickGuide` / `driveGuide` in
 * `ui/arcade.ts`): the 花式击球 rules in the `.arc-learn` box, and a primary protocol's own
 * lines. The pause screen shows them for the run in hand (its live meter ticking the moves off,
 * its build ticking the protocol's upgrades); the 融合场 shows the plain instructions.
 */

import { t } from '../../core/i18n';
import type { Drive } from '../../game/drives';
import type { TrickPlay } from '../../game/tricks';
import { rgba } from '../../ui/canvas/theme';
import { label, panel, paragraph, row, spacer, type ParagraphSpan, type Widget } from '../../ui/canvas/widgets';
import { TRICK_MOVES, driveGuideLines } from '../researchmodel';

/** The DOM `max-width: 740px` block's type for the guide. */
const PHONE_MAX = 740;
/** `.arc-learn`: `#ffffff06` over `#ffffff0f`. */
const BOX = { fill: 'rgba(255, 255, 255, 0.024)', stroke: 'rgba(255, 255, 255, 0.06)', strokeW: 1 };

/**
 * The 花式击球 guide: one paragraph — the live charge rule while a meter is in play, else how
 * the moves work — over the three moves in their own colours, a used one ticked.
 */
export function trickGuideBox(play?: TrickPlay, width?: number): Widget {
  const phone = width !== undefined && width <= PHONE_MAX;
  const size = phone ? 11 : 13;
  const copy = phone ? 12 : 13;
  const used = play?.moves;
  const moves = row(
    TRICK_MOVES.map((move) =>
      label(`${used?.has(move.kind) ? '✓ ' : ''}${t(`arcade.${move.kind}Tip`)}`, {
        size,
        weight: '700',
        colorOverride: rgba(move.color, 1),
        lineHeight: 1.4,
      }),
    ),
    { gap: phone ? 8 : 12, rowGap: phone ? 3 : 4, align: 'center', wrap: true, justify: 'start' },
  );
  return panel(
    [
      paragraph(t(play ? 'arcade.charge' : 'arcade.how'), { size: copy, color: 'inkDim', lineHeight: 1.5 }),
      spacer(phone ? 4 : 6),
      moves,
    ],
    { paddingX: phone ? 8 : 12, paddingY: phone ? 6 : 10, gap: 0, stretch: true, box: BOX },
  );
}

/** A primary protocol's lines: its rule first (with the build), the jet note, then its two upgrades. */
export function driveGuideBox(drive: Drive, levels?: Record<string, number>, width?: number): Widget {
  const phone = width !== undefined && width <= PHONE_MAX;
  const copy = phone ? 12 : 13;
  const tint = rgba(drive.color, 1);
  const line = (lead: string, rest: string): Widget =>
    paragraph('', {
      size: copy,
      color: 'inkDim',
      lineHeight: 1.5,
      spans: [...(lead !== '' ? [{ text: lead, weight: '700', colorOverride: tint } as ParagraphSpan] : []), { text: rest }],
    });
  const lines = driveGuideLines(drive, levels).map((entry) => line(entry.lead, entry.rest));
  return panel(lines, { paddingX: phone ? 8 : 12, paddingY: phone ? 6 : 10, gap: 4, stretch: true, box: BOX });
}
