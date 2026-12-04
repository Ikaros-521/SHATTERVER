/**
 * The tutorial screen (新手说明) as a widget tree: a paged deck on the shared dialog frame.
 *
 * The DOM build shows this as a modal overlay: a heading block with the 跳过 button riding
 * top-right, a scrolling body of paragraphs, bullets, an illustration on the pages that carry
 * one and the level-mutator tiles, then the page dots over the 上一步 / 下一步 pair. On the
 * shell it is a screen with the same controls — the deck state lives here, the shell just
 * rebuilds on page turns. Page copy comes from the shared dictionaries with their inline
 * emphasis kept as styled stretches; the illustrations are the DOM deck's own scenes (see
 * `wechat/tutorialart`). First-run auto-show joins when the shell grows a launch path that
 * wants it; the menu entry is the route today.
 */

import { dict, t } from '../../core/i18n';
import { MAX_HP_BASE, OVERDRIVE_DURATION } from '../../game/config';
import { MODIFIERS } from '../../game/levels/definitions';
import { UPGRADES } from '../../game/upgrades/defs';
import { mutatorDesc, mutatorName } from '../../i18n/content';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  portrait,
  row,
  ruled,
  spacer,
  type Widget,
} from '../../ui/canvas/widgets';
import { tutorialArt } from '../tutorialart';
import { copyBlocks, dialogHead, dialogPadX, dialogScreen, markupSpans, type DialogFrame } from './frame';

export interface TutorialActions {
  /** Leaving the deck from any page; the shell marks the tutorial seen. */
  close(): void;
  /** Page turns; the shell rebuilds with the new page. */
  goto(page: number): void;
}

export interface TutorialPageView {
  eyebrow: string;
  title: string;
  /** The DOM body's HTML. */
  html: string;
  /** The illustration's name in the shared scene table. */
  art?: string;
  /** The page carries the level-mutator tiles. */
  mutators?: boolean;
}

/** The active language's deck, with the fact placeholders filled. */
export function tutorialPages(): TutorialPageView[] {
  return dict().tutorial.pages.map((page) => ({
    eyebrow: page.eyebrow,
    title: page.title,
    html: page.html
      .replace(/\{maxHp\}/g, String(MAX_HP_BASE))
      .replace(/\{overdrive\}/g, String(OVERDRIVE_DURATION))
      .replace(/\{upgrades\}/g, String(UPGRADES.length)),
    ...(page.art !== undefined ? { art: page.art } : {}),
    ...(page.mutators ? { mutators: true } : {}),
  }));
}

const ACCENT = 0x27e0ff;
const INK = 'rgba(234, 242, 255, 1)';
/** The DOM breakpoint that tightens the deck: 13.5px text, the dots above the buttons. */
const PHONE_MAX = 560;
/** `.tut-body`'s `padding-right`. */
const BODY_INSET = 8;

/** A page dot: a 9px ring, the current one an 11px accent disc. */
function pageDot(on: boolean, onTap: () => void): Widget {
  return panel([], {
    padding: on ? 5.65 : 4.5,
    fit: true,
    bg: false,
    stroke: false,
    onTap,
    box: on
      ? { fill: rgba(ACCENT, 1), pill: true }
      : { stroke: 'rgba(255, 255, 255, 0.3)', strokeW: 1, pill: true },
  });
}

/** One list item: the accent marker in its own column, the text hanging beside it. */
function bulletItem(html: string, size: number, lineHeight: number, m: TextMeasurer): Widget {
  // A bare paragraph would claim the whole row; in a stretching column it takes what is left.
  return row(
    [
      label('•', { size, colorOverride: rgba(ACCENT, 1), lineHeight }),
      panel([paragraph('', { size, color: 'inkDim', lineHeight, spans: markupSpans(html, INK) })], {
        padding: 0,
        gap: 0,
        bg: false,
        stroke: false,
        stretch: true,
      }),
    ],
    { gap: Math.max(0, size * 1.2 - m.measure('•', size)), align: 'start', justify: 'start' },
  );
}

/** The level-mutator tile: the modifier's colour in its edge, its name and English code, its description. */
function mutatorTile(modifier: (typeof MODIFIERS)[number]): Widget {
  const colour = modifier.color;
  return panel(
    [
      row(
        [
          label(mutatorName(modifier), {
            size: 13.5,
            weight: '700',
            lineHeight: 1.65,
            colorOverride: rgba(colour, 1),
          }),
          label(modifier.en, {
            size: 10.5,
            weight: '700',
            color: 'inkFaint',
            spacing: 10.5 * 0.18,
            lineHeight: 1.65,
          }),
        ],
        { gap: 8, align: 'baseline', justify: 'start' },
      ),
      spacer(4),
      paragraph(mutatorDesc(modifier), { size: 13, color: 'inkDim', lineHeight: 1.55 }),
    ],
    {
      padding: 10,
      paddingLeft: 15,
      paddingRight: 13,
      gap: 0,
      box: {
        fill: rgba(colour, 0.08),
        stroke: rgba(colour, 0.45),
        strokeW: 1,
        bar: rgba(colour, 1),
        radius: 8,
      },
    },
  );
}

export function tutorialTree(
  page: number,
  actions: TutorialActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const phone = width <= PHONE_MAX;
  const pages = tutorialPages();
  const clamped = Math.max(0, Math.min(pages.length - 1, page));
  const current = pages[clamped] as TutorialPageView;
  const last = clamped >= pages.length - 1;
  const boxWidth = Math.min(760, width * 0.94, width - 28);
  // `.tut-body`: the dialog's inner width less its own `padding-right`.
  const textW = boxWidth - dialogPadX(width) * 2 - BODY_INSET;
  const size = phone ? 13.5 : 15;
  const lineHeight = phone ? 1.65 : 1.75;

  // The skip control rides top-right beside the heading block, which keeps whatever is left.
  const skip = button(t('tutorial.skip'), actions.close, {
    variant: 'ghost',
    size: 13,
    paddingH: 16,
    padV: 8,
  });
  layoutWidget(row([skip], { gap: 0 }), 0, 0, textW, m);
  const head = row(
    [
      panel(dialogHead(current.eyebrow, current.title, { sub: t('tutorial.sub'), viewportH: height }), {
        padding: 0,
        gap: 0,
        bg: false,
        stroke: false,
        stretch: true,
      }),
      skip,
    ],
    { gap: 16, align: 'start', justify: 'start' },
  );

  // The body: the illustration (centred, at most 480px wide), then the copy's blocks with the
  // DOM's margins — 10px under a paragraph, 4px around a list item, the art 10–12px above.
  const body: [number, Widget][] = [];
  const art = current.art !== undefined ? tutorialArt(current.art) : null;
  if (art !== null) {
    const artW = Math.min(480, textW);
    body.push([0, portrait(art.source, art.width, art.height, artW, (artW * art.height) / art.width)]);
  }
  let previous: 'art' | 'p' | 'li' | null = art !== null ? 'art' : null;
  for (const block of copyBlocks(current.html)) {
    const kind = block.list ? 'li' : 'p';
    const gap =
      previous === null
        ? 0
        : previous === 'art'
          ? phone
            ? 10
            : 12
          : previous === 'li' && kind === 'li'
            ? 8
            : 10;
    body.push([
      gap,
      block.list
        ? bulletItem(block.html, size, lineHeight, m)
        : paragraph('', { size, color: 'inkDim', lineHeight, spans: markupSpans(block.html, INK) }),
    ]);
    previous = kind;
  }
  // The level-mutator grid: a paragraph's 10px and the grid's own 4px, then the tiles 10px apart
  // — in one column on a phone, two from the DOM's 280px minimum upward.
  if (current.mutators) {
    const tiles = MODIFIERS.map((modifier) => mutatorTile(modifier));
    const lines: [number, Widget][] = [];
    for (let i = 0; i < tiles.length; i += phone ? 1 : 2) {
      const line = tiles.slice(i, i + (phone ? 1 : 2));
      lines.push([
        lines.length === 0 ? (previous === null ? 4 : 14) : 10,
        line.length === 1 ? (line[0] as Widget) : row(line, { gap: 10 }),
      ]);
    }
    body.push(...lines);
  }

  // Whatever comes last — a paragraph or the grid — carries its own 10px under it.
  if (body.length > 0) body.push([10, spacer(0)]);
  // The dots, and the 上一步 / 下一步 pair: on a phone the dots take their own line above two
  // equal buttons; wider, they sit centred in the leftover beside the two buttons.
  const dots = row(
    pages.map((_page, i) => pageDot(i === clamped, () => actions.goto(i))),
    { gap: 8, align: 'center', justify: 'center' },
  );
  const prev = button(t('tutorial.prev'), () => actions.goto(clamped - 1), {
    variant: 'ghost',
    size: 15,
    paddingH: 10,
    padV: 12,
    disabled: clamped === 0,
    ...(phone ? { stretch: true } : {}),
  });
  const next = button(
    last ? t('tutorial.start') : t('tutorial.next'),
    () => (last ? actions.close() : actions.goto(clamped + 1)),
    { variant: 'primary', size: 15, paddingH: 10, padV: 12, ...(phone ? { stretch: true } : {}) },
  );
  const foot = phone
    ? ruled([
        [0, dots],
        [10, row([prev, next], { gap: 10 })],
      ])
    : row([panel([dots], { padding: 0, gap: 0, bg: false, stroke: false, stretch: true }), prev, next], {
        gap: 16,
        align: 'center',
        justify: 'start',
      });

  // `.tut-body`'s 14px top margin rides on the head's 20px; its 4px under, on the foot's 24px.
  const frame: DialogFrame = {
    head: [head],
    headGap: 34,
    body: panel([ruled(body)], { padding: 0, bleed: -BODY_INSET, gap: 0, bg: false, stroke: false }),
    foot: [foot],
    footGap: 28,
    boxWidth,
  };
  return dialogScreen(frame, width, height, m);
}
