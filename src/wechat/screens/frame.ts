/**
 * The shared frame of the DOM's `.dialog` screens — the shell's answer to a box that centres
 * itself in the screen and sizes to its content.
 *
 * `ui/styles.css` gives every menu screen the same three pieces: a head (`.eyebrow`, the `h2`,
 * the `.dialog-sub` line), a body that scrolls once the box reaches `92vh` (`.dialog-tall`), and
 * a foot (`.dialog-foot`) pinned under it. The box is `94–95vw` wide, padded `clamp(20px, 3.4vh,
 * 36px) 20px`, painted with the 170° navy glass, the accent hairline and two cut corners. Here
 * the body's natural height is measured first; the scroll viewport then takes whatever the head,
 * the foot and the cap leave, and the finished box stands in the middle of the screen — the DOM
 * `.screen`'s `margin: auto` — instead of stretching to the frame's full height.
 */

import { rgba, mix } from '../../ui/canvas/theme';
import { breakableAfter, uniformMeasurer, wrapText, type TextMeasurer } from '../../ui/canvas/text';
import {
  button,
  heading,
  hscroll,
  label,
  layoutWidget,
  panel,
  paragraph,
  row,
  scroll,
  spacer,
  type ButtonWidget,
  type ParagraphSpan,
  type ScrollWidget,
  type Widget,
} from '../../ui/canvas/widgets';

/** The DOM `clamp(lo, share·vh, hi)`. */
export function vh(lo: number, share: number, hi: number, viewportH: number): number {
  return Math.max(lo, Math.min(hi, viewportH * share));
}

/**
 * The `.dialog-head`: the eyebrow over the `h2`, then the optional `.dialog-sub` (14px, ink-dim,
 * `margin-top: 6px`). Left-aligned unless `centre` (the results head); `tint` recolours the
 * eyebrow (the results' red "RUN TERMINATED").
 */
export function dialogHead(
  eyebrowText: string,
  title: string,
  opts: { sub?: string; centre?: boolean; tint?: 'accent' | 'danger'; viewportH: number },
): Widget[] {
  const align = opts.centre ? 'center' : 'left';
  const head: Widget[] = [
    label(eyebrowText, {
      size: 11,
      color: opts.tint ?? 'accent',
      weight: '700',
      spacing: 11 * 0.34,
      lineHeight: 1.5,
      align,
    }),
    spacer(6),
    { ...heading(title, opts.viewportH), align },
  ];
  if (opts.sub !== undefined) {
    head.push(spacer(6), paragraph(opts.sub, { size: 14, color: 'inkDim', lineHeight: 1.5, align }));
  }
  return head;
}

/** The `.dialog-foot`'s full-width `返回`: the `.btn`'s own 12px padding around a 15px ghost. */
export function backButton(text: string, action: () => void): Widget {
  return button(text, action, { variant: 'ghost', size: 15, paddingH: 10, padV: 12, stretch: true });
}

/** The DOM `.btn` at its standard size, stretched to its share of a row (the results footer). */
export function wideButton(
  text: string,
  action: () => void,
  variant: 'primary' | 'ghost' | 'danger',
): Widget {
  return button(text, action, { variant, size: 15, paddingH: 10, padV: 12, stretch: true });
}

/**
 * A `.diff-btn` / `.sort-chip`: a content-sized box with the top-right and bottom-left corners
 * cut off, dark glass inside a hairline, its lines centred. `on` lights it in `colour` — the
 * hairline takes the colour, and the glass tints by `tint` (the difficulty chip's 14%, the sort
 * chip's accent at 12%) with an optional halo.
 */
export function cutChip(
  lines: Widget[],
  opts: {
    paddingX: number;
    paddingTop: number;
    paddingBottom: number;
    gap?: number;
    cut?: number;
    colour: number;
    on: boolean;
    onTap: () => void;
    /** The lit glass: how much of `colour` goes into the navy (0 keeps the unlit glass). */
    tint?: number;
    glow?: boolean;
  },
): Widget {
  const { colour, on } = opts;
  const lit = on && (opts.tint ?? 0) > 0;
  return panel(lines, {
    paddingX: opts.paddingX,
    paddingTop: opts.paddingTop,
    paddingBottom: opts.paddingBottom,
    gap: opts.gap ?? 0,
    fit: true,
    centre: true,
    onTap: opts.onTap,
    box: {
      fill: lit ? rgba(mix(0x0a0e20, colour, opts.tint ?? 0), 0.74) : 'rgba(10, 14, 32, 0.6)',
      stroke: on ? rgba(colour, 1) : 'rgba(255, 255, 255, 0.14)',
      strokeW: 1,
      bevel: opts.cut ?? 8,
      cuts: 'tr-bl',
      ...(on && opts.glow ? { glow: rgba(colour, 1), glowBlur: 18, glowInset: 6 } : {}),
    },
  });
}

/**
 * The dialog box's width on a screen `width` wide: `min(cap, 94–95vw)`, and never past the
 * screen's own padding (the phone `.screen` pads 14px each side, which is what binds first).
 */
export function dialogWidth(width: number, narrow?: boolean): number {
  return Math.min(narrow ? 430 : 1040, width * (narrow ? 0.94 : 0.95), width - 28);
}

/**
 * The `.dialog`'s own padding, the 1px border included: `clamp(20px, 3vw, 44px)` across and
 * `clamp(20px, 3.4vh, 36px)` down — 21px on a phone, and wider on a desktop, where 3vw binds.
 */
export function dialogPadX(width: number): number {
  return vh(20, 0.03, 44, width) + 1;
}

export function dialogPadY(height: number): number {
  return vh(20, 0.034, 36, height) + 1;
}

/**
 * A note with a coloured edge down its left (the DOM `.setting-note`, the results' `.over-cloud`):
 * a 2px sliver as tall as the text, 10px of air, then the words in ink-dim. `ok` edges in the
 * accent, `warn` in the pink-red and says it in pink, `info` in plain white; the default is gold.
 */
export function noteLine(
  text: string,
  opts: {
    tone?: 'gold' | 'ok' | 'warn' | 'info';
    size?: number;
    lineHeight?: number;
    padV?: number;
    width: number;
  },
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const size = opts.size ?? 12;
  const lineHeight = opts.lineHeight ?? 1.6;
  const padV = opts.padV ?? 0;
  const tone = opts.tone ?? 'gold';
  const edge = tone === 'ok' ? 0x27e0ff : tone === 'warn' ? 0xff5c8a : tone === 'info' ? 0xffffff : 0xffd24a;
  const textW = opts.width - 12;
  const lines = Math.max(1, wrapText(text, size, textW, m).length);
  // The column runs 12px on past its box (the edge and the air), so the words end exactly at it.
  return panel(
    [
      row(
        [
          panel([spacer(lines * size * lineHeight)], {
            paddingX: 1,
            paddingTop: padV,
            paddingBottom: padV,
            fit: true,
            minWidth: 2,
            bg: false,
            stroke: false,
            box: { fill: rgba(edge, tone === 'info' ? 0.25 : 1) },
          }),
          panel(
            [
              paragraph(text, {
                size,
                lineHeight,
                ...(tone === 'warn' ? { colorOverride: '#ffb0c4' } : { color: 'inkDim' }),
              }),
            ],
            { padding: 0, paddingTop: padV, paddingBottom: padV, bg: false, stroke: false },
          ),
        ],
        { gap: 10, align: 'start', justify: 'start' },
      ),
    ],
    { padding: 0, bleed: -12, bg: false, stroke: false },
  );
}

/**
 * The DOM `.rank-badge`: a zero-padded rank in a fixed column, 26px tabular figures — gold with
 * its own light for the champion, silver and bronze after it, the faint ink for the rest.
 */
export function rankBadge(rank: number, column: number, medal?: number | null): Widget {
  return panel(
    [
      label(String(rank).padStart(2, '0'), {
        size: 26,
        weight: '800',
        align: 'center',
        lineHeight: 1.5,
        spacing: 26 * 0.04,
        colorOverride: rgba(medal ?? 0x66779c, 1),
        ...(medal ? { glow: rgba(medal, 0.55), glowBlur: 14 } : {}),
      }),
    ],
    { padding: 0, fit: true, minWidth: column, bg: false, stroke: false },
  );
}

/** The DOM `.tab`: 14px bold text in an 18px side padding, underlined in the accent while selected. */
export function tabButton(text: string, selected: boolean, onTap: () => void): Widget {
  return button(text, onTap, { variant: 'tab', selected, size: 14, paddingH: 18 });
}

/** One tab of a {@link shelfTabs} row. */
export interface ShelfTab {
  id: string;
  label: string;
}

/** The DOM `.tab`'s side padding and the `.tabs`' gap between neighbours. */
const TAB_PAD = 18;
const TAB_GAP = 4;
const TAB_TRACKING = 1.4;
/** A one-line tab's box, the height the scrolling fallback needs before it has laid out. */
const TAB_ONE_LINE = 14 * 1.35 + 18;

/**
 * The DOM `.tabs`: bare text tabs 4px apart, each as wide as its label. Where the row would
 * overrun, the DOM's flex items shrink and their labels wrap — which reads well only while every
 * label still fits two lines (the Chinese shelves on a phone, one glyph over another). Past that
 * (on the web the Latin tabs run off the screen and the kana ones pile up three lines high) the
 * row keeps its natural width and scrolls sideways instead.
 */
export function shelfTabs(
  tabs: readonly ShelfTab[],
  selected: string,
  onTap: (id: string) => void,
  width: number,
  m: TextMeasurer,
): Widget {
  // The DOM button's own box: the glyphs, the tracking CSS adds after every one of them, the
  // paddings.
  const box = (text: string): number =>
    TAB_PAD * 2 + m.measure(text, 14, '700') + Math.max(0, [...text].length) * TAB_TRACKING;
  const make = (tab: ShelfTab, fixed?: number): ButtonWidget =>
    button(tab.label, () => onTap(tab.id), {
      variant: 'tab',
      selected: tab.id === selected,
      size: 14,
      paddingH: TAB_PAD,
      ...(fixed === undefined ? {} : { width: fixed }),
    });
  const widths = tabs.map((tab) => box(tab.label));
  const room = width - TAB_GAP * (tabs.length - 1);
  const natural = row(
    tabs.map((tab) => make(tab)),
    { gap: TAB_GAP, align: 'start', justify: 'start' },
  );
  const total = widths.reduce((sum, w) => sum + w, 0);
  if (total <= room) return natural;

  // Flex shrink: every item gives up a share of the overflow in proportion to its width, but
  // never past its longest unbreakable run (the flex `min-width: auto`).
  const floor = tabs.map((tab) => {
    let widest = 0;
    let run = '';
    for (const ch of [...tab.label]) {
      run += ch;
      if (breakableAfter(ch) || ch === ' ') {
        widest = Math.max(widest, box(run.trim()));
        run = '';
      }
    }
    return Math.max(widest, box(run.trim()));
  });
  const shrunk = widths.slice();
  for (let pass = 0; pass < tabs.length; pass++) {
    const over = shrunk.reduce((sum, w) => sum + w, 0) - room;
    if (over <= 0) break;
    const give = shrunk.map((w, i) => Math.max(0, w - (floor[i] as number)));
    const slack = give.reduce((sum, w) => sum + w, 0);
    if (slack <= 0) break;
    for (let i = 0; i < shrunk.length; i++) {
      shrunk[i] = (shrunk[i] as number) - over * ((give[i] as number) / slack);
    }
  }
  const lines = tabs.map((tab, i) =>
    wrapText(tab.label, 14, (shrunk[i] as number) - TAB_PAD * 2 - TAB_TRACKING, m),
  );
  if (
    shrunk.reduce((sum, w) => sum + w, 0) <= room + 0.5 &&
    lines.every((tabLines) => tabLines.length <= 2)
  ) {
    return row(
      tabs.map((tab, i) => make(tab, shrunk[i])),
      { gap: TAB_GAP, align: 'start', justify: 'start' },
    );
  }
  return hscroll(natural, TAB_ONE_LINE);
}

export interface DialogFrame {
  /** Above the scroll (see {@link dialogHead}); omitted for a body-only box. */
  head?: Widget[];
  /** What scrolls when the box reaches its cap. */
  body: Widget;
  /** The `.dialog-foot`'s widgets, stacked with a 12px gap (see {@link footGrid}). */
  foot?: Widget[];
  /** `.dialog-narrow` (94vw) instead of `.dialog-wide` (95vw). */
  narrow?: boolean;
  /** The head's `margin-bottom`; the DOM's is 20px. */
  headGap?: number;
  /** The foot's `margin-top`; the DOM's is 24px. */
  footGap?: number;
  /**
   * The box's own width, for the one dialog the DOM does not shrink to the screen's padding (the
   * pause box, held open by its overflowing menu list).
   */
  boxWidth?: number;
  /**
   * Scrolls the whole box — head, body and foot — as one page, the way the DOM `.screen` does,
   * instead of pinning the head and the foot around a body of its own. The results screen uses it:
   * its body (the tiles, the payout, the hit log) is longer than the pinned area leaves room for,
   * and a pinned foot would slice the hit log down to its top border.
   */
  scrollAll?: boolean;
  /**
   * The box's own padding in place of the dialog's rule, for the one dialog the DOM re-pads on a
   * phone (`.lab.dialog`: 14px 12px).
   */
  padX?: number;
  padY?: number;
}

/** One choice of a {@link pickerSheet}. */
export interface PickerOption {
  value: string;
  label: string;
}

/**
 * A select's choices, the way a phone shows a native picker: the screen dimmed, the options in
 * a small cut-corner card over the middle. The option in force wears the accent frame.
 */
export function pickerSheet(
  title: string,
  options: PickerOption[],
  current: string,
  actions: { pick(value: string): void; close(): void },
  width: number,
  height: number,
): Widget {
  const rows: Widget[] = [
    label(title, { size: 11, color: 'accent', weight: '700', spacing: 11 * 0.34, lineHeight: 1.5 }),
    spacer(14),
  ];
  for (const option of options) {
    const on = option.value === current;
    rows.push(
      button(option.label, () => actions.pick(option.value), {
        size: 15,
        paddingH: 14,
        padV: 12,
        stretch: true,
        chamfer: true,
        ...(on ? { fillOverride: 'rgba(39, 224, 255, 0.12)', strokeOverride: 'rgba(39, 224, 255, 1)' } : {}),
      }),
    );
  }
  // The card swallows the taps that land on it: only the veil around it closes the sheet. It
  // sizes to its floor inside a centring row (a column child alone would take the whole veil).
  const card = panel(rows, {
    dialog: true,
    paddingX: 16,
    paddingY: 18,
    fit: true,
    minWidth: Math.min(320, width - 32) - 32,
    onTap: () => {},
  });
  return panel(
    [
      spacer(0, { flex: true }),
      row([card], { justify: 'center', align: 'center' }),
      spacer(0, { flex: true }),
    ],
    {
      padding: 16,
      minHeight: height,
      bg: false,
      stroke: false,
      onTap: actions.close,
      box: { fill: 'rgba(3, 4, 12, 0.68)' },
    },
  );
}

/** Puts a modal {@link pickerSheet} over a finished screen root. */
export function withSheet(root: Widget, sheet: Widget): Widget {
  return panel([root], { padding: 0, bg: false, stroke: false, overlay: sheet, overlayAnchor: 'fill' });
}

/**
 * Lays the frame out as the DOM would and returns the screen's root: a centring scroll around
 * the dialog box. `height` is the UI viewport below the top inset.
 */
export function dialogScreen(frame: DialogFrame, width: number, height: number, m: TextMeasurer): Widget {
  const padY = frame.padY ?? dialogPadY(height);
  const padX = frame.padX ?? dialogPadX(width);
  const boxW = frame.boxWidth ?? dialogWidth(width, frame.narrow);
  const side = (width - boxW) / 2;
  // `.dialog-tall`'s `max-height: 92vh`; every shell dialog gets the cap, so the foot stays reachable.
  const maxH = Math.round(height * 0.92);

  // The one box that scrolls as a page (see `DialogFrame.scrollAll`): no cap, no pinned parts —
  // the whole dialog is the scroller's child, centred while it is shorter than the screen and
  // scrolling from the top once it outgrows it, exactly like the DOM's `.screen > *`.
  if (frame.scrollAll) {
    const inside: Widget[] = [];
    if (frame.head && frame.head.length > 0) {
      inside.push(
        panel(frame.head, { padding: 0, gap: 0, bg: false, stroke: false }),
        spacer(frame.headGap ?? 20),
      );
    }
    inside.push(frame.body);
    if (frame.foot && frame.foot.length > 0) {
      inside.push(
        spacer(frame.footGap ?? 24),
        panel(frame.foot, { padding: 0, gap: 12, bg: false, stroke: false }),
      );
    }
    const box = panel(
      [panel(inside, { dialog: true, paddingX: padX, paddingTop: padY, paddingBottom: padY, gap: 0 })],
      { paddingX: side, padding: 0, bg: false, stroke: false },
    );
    const page = scroll(box, height, 0, true);
    layoutWidget(page, 0, 0, width, m);
    return page;
  }

  // The body's own scroller, kept by reference: a head may carry a scroll of its own (a tab
  // strip that runs sideways), and it is the body's height the two passes are about.
  const held: { body: ScrollWidget | null } = { body: null };
  const build = (viewportH: number): Widget => {
    const inside: Widget[] = [];
    if (frame.head && frame.head.length > 0) {
      inside.push(
        panel(frame.head, { padding: 0, gap: 0, bg: false, stroke: false }),
        spacer(frame.headGap ?? 20),
      );
    }
    held.body = scroll(frame.body, viewportH);
    inside.push(held.body);
    if (frame.foot && frame.foot.length > 0) {
      inside.push(
        spacer(frame.footGap ?? 24),
        panel(frame.foot, { padding: 0, gap: 12, bg: false, stroke: false }),
      );
    }
    return panel(
      [panel(inside, { dialog: true, paddingX: padX, paddingTop: padY, paddingBottom: padY, gap: 0 })],
      { paddingX: side, padding: 0, bg: false, stroke: false },
    );
  };

  // Measure with no viewport: the probe's height is then everything but the body, and the
  // scroller's content height is the body's own.
  const probe = build(0);
  layoutWidget(probe, 0, 0, width, m);
  const scroller = held.body as ScrollWidget;
  const overhead = probe.h - scroller.viewportH;
  const viewportH = Math.max(0, Math.min(scroller.contentH, maxH - overhead));
  const root = scroll(build(viewportH), height, 0, true);
  layoutWidget(root, 0, 0, width, m);
  return root;
}

/**
 * The `.dialog-foot`'s buttons laid `perRow` to a line of equal shares (the results footer):
 * each line a full-width row, `gap` between neighbours.
 */
export function footGrid(buttons: Widget[], perRow = 2, gap = 12): Widget[] {
  const lines: Widget[] = [];
  for (let i = 0; i < buttons.length; i += perRow) {
    const line = buttons.slice(i, i + perRow);
    lines.push(line.length === 1 ? (line[0] as Widget) : row(line, { gap, align: 'start' }));
  }
  return lines;
}

/**
 * The DOM copy's inline markup as styled stretches: `<b>` in `emphasis` at 700, `<kbd>` (a key
 * cap on the web) in `keyCap` at 700, every other tag dropped.
 */
export function markupSpans(
  html: string,
  emphasis: string,
  keyCap = 'rgba(234, 242, 255, 1)',
): ParagraphSpan[] {
  const out: ParagraphSpan[] = [];
  const styled = (text: string, open: string): ParagraphSpan =>
    open === 'b'
      ? { text, weight: '700', colorOverride: emphasis }
      : open === 'kbd'
        ? { text, weight: '700', colorOverride: keyCap }
        : { text };
  const tags = /<(\/?)([a-z]+)[^>]*>/g;
  let last = 0;
  let open = '';
  for (let hit = tags.exec(html); hit !== null; hit = tags.exec(html)) {
    const text = html.slice(last, hit.index);
    if (text.length > 0) out.push(styled(text, open));
    const tag = hit[2] as string;
    if (hit[1] === '/') {
      if (tag === open) open = '';
    } else if (tag === 'b' || tag === 'kbd') open = tag;
    last = hit.index + hit[0].length;
  }
  const tail = html.slice(last);
  if (tail.length > 0) out.push(styled(tail, open));
  return out;
}

/** One block of a DOM body: a paragraph, or one bullet of a list. */
export interface CopyBlock {
  /** The block's HTML (inline markup only). */
  html: string;
  list: boolean;
}

/** Splits a DOM body (`<p>…</p>`, `<ul><li>…</li></ul>`) into its blocks, whitespace collapsed. */
export function copyBlocks(html: string): CopyBlock[] {
  const out: CopyBlock[] = [];
  const tags = /<(\/?)(p|ul|li)[^>]*>/g;
  let open: 'p' | 'li' | null = null;
  let last = 0;
  for (let hit = tags.exec(html); hit !== null; hit = tags.exec(html)) {
    const text = html.slice(last, hit.index).replace(/\s+/g, ' ').trim();
    if (hit[1] === '/') {
      if (open !== null && text.length > 0) out.push({ html: text, list: open === 'li' });
      open = null;
    } else if (hit[2] !== 'ul') open = hit[2] as 'p' | 'li';
    last = hit.index + hit[0].length;
  }
  return out;
}
