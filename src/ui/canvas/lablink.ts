/**
 * A build-lab link (the DOM `.lab-link`): the one-tap route preview the menu, the results screen
 * and the lab screens share — a path's sigil, a title over a dim line, and the path's mark with a
 * chevron at the right edge, the whole row washed in the path's colour with a 3px bar down its
 * left. The same sigil and colour identify a path everywhere it is shown.
 *
 * Pure view: every string arrives ready-formatted, and the tap is a callback.
 */

import { mix, rgba } from './theme';
import { panel, row, sigil, spacer, label, paragraph, type Widget } from './widgets';

export interface LabLinkModel {
  /** The title (`流派研究 · <capstone>`); wraps where the column ends. */
  title: string;
  /** The dim line under the title (the note, the summary, the progress). */
  line: string;
  /** The sigil's identity (the path's id, a capstone card's). */
  sigil: string;
  /** 0xRRGGBB: the path's colour — the sigil, the wash, the border and the mark. */
  color: number;
  /** The mark before the chevron: a star won, a clear, open (▷) or locked (◇). */
  mark: string;
  /** True once the rotation's days lit the gold ring around the sigil (the DOM `.lab-symbol.orbit`). */
  ring: boolean;
}

/** The DOM `.lab-link`'s metrics: 42px art, 12px gap, 10px 14px padding. */
const ART = 42;
const GAP = 12;
const PAD_X = 14;
const PAD_Y = 10;
/** The menu's `.lab-launch .lab-link` on a phone: 34px art, 7px gap, 6px 10px padding. */
const COMPACT_ART = 34;
const COMPACT_GAP = 7;
const COMPACT_PAD_X = 10;
const COMPACT_PAD_Y = 6;
/** `.lab-copy`: 3px between its two lines, each on a 1.3 line box. */
const COPY_GAP = 3;
const COPY_LINE = 1.3;

/**
 * Builds the link. `compact` is the menu's launch row (a phone's smaller art and padding); the
 * default is the full size the results debrief wears. Stretches to the width it is offered.
 */
export function labLink(
  model: LabLinkModel,
  onTap: () => void,
  opts: { compact?: boolean } = {},
): Widget {
  const compact = opts.compact ?? false;
  const art = compact ? COMPACT_ART : ART;
  const tint = rgba(model.color, 1);
  const copy: Widget[] = [
    label(model.title, { size: 15, weight: '700', lineHeight: COPY_LINE }),
    ...(model.line !== '' ? [spacer(COPY_GAP), paragraph(model.line, { size: 12, color: 'inkDim', lineHeight: COPY_LINE })] : []),
  ];
  return panel(
    [
      row(
        [
          model.ring ? ringed(sigil(model.sigil, model.color, art)) : sigil(model.sigil, model.color, art),
          panel(copy, { padding: 0, gap: 0, bg: false, stroke: false, stretch: true }),
          // The mark and the chevron: the path's colour, never wrapped.
          label(`${model.mark}  ›`, { size: 16, weight: '700', colorOverride: tint, lineHeight: COPY_LINE }),
        ],
        { gap: compact ? COMPACT_GAP : GAP, align: 'center' },
      ),
    ],
    {
      paddingX: compact ? COMPACT_PAD_X : PAD_X,
      paddingY: compact ? COMPACT_PAD_Y : PAD_Y,
      gap: 0,
      stretch: true,
      onTap,
      box: {
        // `linear-gradient(110deg, color-mix(path 12%, #070f21), #0a1228e6)`.
        gradient: [rgba(mix(0x070f21, model.color, 0.12), 1), 'rgba(10, 18, 40, 0.9)'],
        gradientDeg: 110,
        stroke: rgba(model.color, 0.46),
        strokeW: 1,
        radius: 5,
        // `box-shadow: inset 3px 0 var(--path)`.
        bar: tint,
      },
    },
  );
}

/** The lit sigil: a gold hairline ring around the mark with its faint light (`.lab-symbol.orbit::before`). */
function ringed(mark: Widget): Widget {
  return panel([mark], {
    paddingX: 2,
    paddingTop: 2,
    paddingBottom: 2,
    fit: true,
    bg: false,
    box: {
      stroke: 'rgba(255, 223, 128, 0.53)',
      strokeW: 1,
      pill: true,
      glow: 'rgba(255, 207, 70, 0.35)',
      glowBlur: 9,
    },
  });
}
