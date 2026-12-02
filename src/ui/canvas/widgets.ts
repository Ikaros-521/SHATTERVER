/**
 * The canvas UI's widget tree: plain data in, layout and drawing as pure functions over it.
 *
 * The DOM build rebuilds its screens from data whenever they are shown; this tree follows the
 * same discipline — each `show`/`renderXxx` constructs fresh widget values, then
 * {@link layoutWidget} computes frames and {@link drawWidget} paints them through a
 * {@link Surface}. There is no retained identity, no diffing, no framework: rebuilds are cheap
 * and stateless, which is exactly what a canvas needs.
 *
 * Layout is a single vertical-flow model with just enough freedom for this game's screens:
 * `panel` stacks children with padding and a background, `row` lines children up horizontally,
 * and everything else sizes to its content. Fixed pixels in, frames out — no CSS, no cascading.
 */

import { rgba } from './theme';
import type { Theme, ThemeColors } from './theme';
import type { Surface } from './surface';
import { wrapText } from './text';
import type { TextMeasurer } from './text';
import { sigilCanvas } from '../sigil';

/** A palette key, so widget data never hardcodes colours the theme owns. */
export type ColorKey = keyof ThemeColors;

export type Align = 'left' | 'center' | 'right';

interface Base {
  /** Layout output: the widget's frame in the surface's CSS px space. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** True while a finger holds this tap target: the DOM's :hover/:active highlight. */
  pressed?: boolean;
}

/**
 * One slice of the hero logo's glitch: a horizontal band of the glyphs (as fractions of the line
 * box, top to bottom) drawn again in a flat colour and shifted by (`dx`, `dy`).
 */
export interface GlitchSlice {
  top: number;
  bottom: number;
  dx: number;
  dy: number;
}

/** The two glitch layers the DOM logo animates through (`.logo-cn::before` pink, `::after` cyan). */
export interface GlitchFrame {
  pink: GlitchSlice | null;
  cyan: GlitchSlice | null;
}

export interface PanelWidget extends Base {
  kind: 'panel';
  /** Children stacked top to bottom inside the padding. */
  children: Widget[];
  /** Padding around the children; vertical rhythm comes from `gap`. */
  padding: number;
  /** Horizontal / vertical padding when the two differ; unset reads `padding`. */
  paddingX?: number;
  paddingY?: number;
  gap: number;
  /** Glass background fill; false draws no background at all. */
  bg: boolean;
  /** Accent hairline stroke around the panel. */
  stroke: boolean;
  /**
   * True inside a row: share the leftover width instead of claiming the full offer. Outside a
   * row the flag is meaningless — a top-level panel always spans its offered width anyway.
   */
  stretch: boolean;
  /**
   * The card look (the DOM `.card`): a tinted gradient fill, a light stroke and an outer glow,
   * all in this colour. Overrides `bg`/`stroke`. Centres auto-width children too (a card's
   * content is centred in the DOM build).
   */
  card?: number;
  /** Makes the whole panel a tap target (a card you press to choose it). */
  onTap?: () => void;
  /** Height floor (CSS px): the panel never lays out shorter, the way `min-height` reads. */
  minHeight?: number;
  /** A 3px bar in this colour down the glass panel's left edge (the shop's tinted rows). */
  bar?: number;
  /**
   * True inside a row: size to the content's own width instead of taking the full offer (the
   * DOM `width: auto` / `max-content`) — a chip-like tile in a wrapping grid.
   */
  fit?: boolean;
  /** The DOM 999px pill instead of the theme's corner radius (the version link). */
  pill?: boolean;
  /** Finished colour strings that replace the glass fill / the accent stroke (the version link). */
  fillOverride?: string;
  strokeOverride?: string;
  /**
   * A child outside the flow: already laid out in surface px, drawn over the panel and hit-tested
   * first — the DOM's `position: fixed` corner pieces (the menu's version link).
   */
  overlay?: Widget;
}

export interface SigilWidget extends Base {
  kind: 'sigil';
  /** The sigil's identity: an upgrade id, `starter:<id>`, `buff:<id>`… */
  id: string;
  /** 0xRRGGBB; tints the mark and its drop glow. */
  color: number;
  /** Side length in CSS px (sigils are square). */
  size: number;
}

/**
 * A drawn picture in a fixed box, contain-fitted — the canvas answer to the DOM codex's
 * `.codex-portrait` column (a Boss's own art, or her brick body). `source` is whatever the
 * platform's 2D context can `drawImage`; `natural` are its pixel dims for the fit. Null-safe:
 * the draw is skipped when the caller has nothing loaded yet (the tree still reserves the box).
 */
export interface PortraitWidget extends Base {
  kind: 'portrait';
  source: CanvasImageSource | null;
  /** The source's pixel dimensions, for the contain fit. */
  naturalW: number;
  naturalH: number;
  /** Box size in CSS px; the picture is fitted inside, centred. */
  boxW: number;
  boxH: number;
  /** Faint drop glow behind the picture, in the subject's colour. */
  glow?: string;
}

export interface RowWidget extends Base {
  kind: 'row';
  children: Widget[];
  gap: number;
  /** Vertical alignment of children shorter than the row. */
  align: 'start' | 'center' | 'end';
  /** True flows children onto further lines instead of overflowing (the menu footer). */
  wrap?: boolean;
  /**
   * Horizontal placement of a line inside the row, independent of the vertical `align` (the DOM
   * `justify-content`): a wrapping chip row keeps its children top-aligned but centres each line.
   */
  justify?: 'start' | 'center' | 'end';
}

export interface LabelWidget extends Base {
  kind: 'label';
  text: string;
  size: number;
  color: ColorKey;
  /** A finished `rgba()` string that wins over `color` — for data-driven colours (rarity tiers,
   *  difficulty tiers) that no fixed palette key can name. */
  colorOverride?: string;
  align: Align;
  alpha: number;
  weight: string;
  /** Extra px between characters; drawn char by char (the logo hero's wide tracking). */
  spacing?: number;
  /** Vertical gradient [top, mid, bottom] that replaces the flat colour (the logo hero). */
  gradient?: [string, string, string];
  /** Soft glow colour behind the glyphs (the logo hero's neon). */
  glow?: string;
  /** That glow's radius in px; unset is the caption-sized default. */
  glowBlur?: number;
  /** Height of the gradient's span in px (the DOM clips it to the line box). */
  gradientSpan?: number;
  /** Box height as a multiple of `size` (the DOM `line-height`); the default is the body ratio. */
  lineHeight?: number;
  /** The hero's glitch layers for this frame; absent or both-null draws the plain hero. */
  glitch?: GlitchFrame;
}

export interface ParagraphWidget extends Base {
  kind: 'paragraph';
  text: string;
  size: number;
  color: ColorKey;
  colorOverride?: string;
  align: Align;
  alpha: number;
  /** Line height as a multiple of `size`. */
  lineHeight: number;
}

export interface ButtonWidget extends Base {
  kind: 'button';
  text: string;
  /** Second line under the label (a menu entry's caption); omit for a single-line button. */
  sub?: string;
  /** Small right-aligned note (an index, a count), vertically centred; omit when unneeded. */
  trailing?: string;
  /**
   * A gold outlined pill at the right edge (the DOM `.menu-badge`: the shop entry's 「首局礼」);
   * its box is reserved out of the label's width.
   */
  badge?: string;
  /** Left-column accent index (the menu's 01..08); reserves its own leading column. */
  index?: string;
  /** True cuts the frame's top-right corner (the menu's chamfered entries). */
  chamfer?: boolean;
  /** True claims the full offered width (menu lists); false sizes to the content. */
  stretch: boolean;
  size: number;
  /** Font sizes of {@link sub} and {@link trailing}; derived by the builder, data here. */
  subSize: number;
  trailingSize: number;
  /**
   * `tab` is the DOM `.tab`: no box at all, a 2px underline in the accent while `selected`,
   * dim text otherwise — the shop's and the codex's shelf switch.
   */
  variant: 'primary' | 'ghost' | 'danger' | 'tab';
  /** The `tab` variant's selected state (the DOM `aria-selected`); ignored by other variants. */
  selected?: boolean;
  /** Overrides the variant's stroke colour (rarity-tinted cards); fill/text stay from the variant. */
  strokeOverride?: string;
  /** Overrides the variant's fill colour (the DOM menu entry's own translucent navy). */
  fillOverride?: string;
  /** The label's own palette colour (the DOM menu entry's full ink; ghost buttons stay dim). */
  textColor?: ColorKey;
  /** The caption's own palette colour (the DOM menu entry draws it in the faint ink). */
  subColor?: ColorKey;
  /** The caption's letter spacing in px (the DOM `.menu-label em`'s 0.3em tracking). */
  subSpacing?: number;
  /** The label's letter spacing in px (the DOM `.menu-label`'s 0.06em). */
  letterSpacing?: number;
  /**
   * Vertical padding of a two-line button; unset derives the legacy box (the label's own line
   * box plus the caption's, centred). A menu entry sets the DOM's `clamp()` value.
   */
  paddingV?: number;
  disabled: boolean;
  /** Horizontal padding around the label; height comes from the touch-target floor. */
  paddingH: number;
  /** The action, invoked by the gesture layer when a tap lands on this widget. */
  onTap: () => void;
}

export interface SpacerWidget extends Base {
  kind: 'spacer';
  h: number;
  /** True inside a row: grow to take the leftover width (a flexible gap), not a fixed 0. */
  flex?: boolean;
}

/** A hairline divider (the DOM `border-bottom: 1px dashed` between a form's rows). */
export interface RuleWidget extends Base {
  kind: 'rule';
  /** 0xRRGGBB; drawn faint whatever it is. */
  color: number;
  /** True draws dashes; false a solid hairline. */
  dashed: boolean;
}

/** A vertically scrolling region around one child. `offset` is written by the gesture layer. */
export interface ScrollWidget extends Base {
  kind: 'scroll';
  child: Widget;
  /** Visible height. */
  viewportH: number;
  /** Layout output: the child's full height (≥ viewport when scrollable). */
  contentH: number;
  /** Current scroll position, 0..contentH-viewportH; owned by the gesture layer. */
  offset: number;
}

export type Widget =
  | PanelWidget
  | RowWidget
  | LabelWidget
  | ParagraphWidget
  | ButtonWidget
  | SigilWidget
  | PortraitWidget
  | SpacerWidget
  | RuleWidget
  | ScrollWidget;

// ───────────────────────────── builders ─────────────────────────────

/** Fresh widgets carry meaningless frame zeros; builders keep call sites short, not clever. */
export function panel(
  children: Widget[],
  opts: {
    padding?: number;
    /** Horizontal / vertical padding when the two differ (see {@link PanelWidget.paddingX}). */
    paddingX?: number;
    paddingY?: number;
    gap?: number;
    bg?: boolean;
    stroke?: boolean;
    stretch?: boolean;
    /** The card look in this colour (see {@link PanelWidget.card}). */
    card?: number;
    /** Makes the whole panel tappable. */
    onTap?: () => void;
    /** Height floor in CSS px (see {@link PanelWidget.minHeight}). */
    minHeight?: number;
    /** A 3px bar in this colour down the left edge (see {@link PanelWidget.bar}). */
    bar?: number;
    /** Size to the content's own width inside a row (see {@link PanelWidget.fit}). */
    fit?: boolean;
    /** The DOM 999px pill (see {@link PanelWidget.pill}). */
    pill?: boolean;
    fillOverride?: string;
    strokeOverride?: string;
    /** A fixed-position child drawn over the panel (see {@link PanelWidget.overlay}). */
    overlay?: Widget;
  } = {},
): PanelWidget {
  return {
    kind: 'panel',
    children,
    padding: opts.padding ?? 14,
    paddingX: opts.paddingX,
    paddingY: opts.paddingY,
    gap: opts.gap ?? 8,
    bg: opts.bg ?? true,
    stroke: opts.stroke ?? true,
    stretch: opts.stretch ?? false,
    card: opts.card,
    onTap: opts.onTap,
    minHeight: opts.minHeight,
    bar: opts.bar,
    fit: opts.fit,
    pill: opts.pill,
    fillOverride: opts.fillOverride,
    strokeOverride: opts.strokeOverride,
    overlay: opts.overlay,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };
}

/** A procedural sigil mark (see `ui/sigil.ts`), centred in the space it is offered. */
export function sigil(id: string, color: number, size: number): SigilWidget {
  return { kind: 'sigil', id, color, size, x: 0, y: 0, w: 0, h: 0 };
}

/** A drawn picture in a fixed box, contain-fitted (the codex Boss rows' portrait column). */
export function portrait(
  source: CanvasImageSource | null,
  naturalW: number,
  naturalH: number,
  boxW: number,
  boxH: number,
  glow?: string,
): PortraitWidget {
  return { kind: 'portrait', source, naturalW, naturalH, boxW, boxH, glow, x: 0, y: 0, w: 0, h: 0 };
}

export function row(
  children: Widget[],
  opts: {
    gap?: number;
    align?: 'start' | 'center' | 'end';
    wrap?: boolean;
    /** Horizontal placement of each line (the DOM `justify-content`); defaults to `align`. */
    justify?: 'start' | 'center' | 'end';
  } = {},
): RowWidget {
  return {
    kind: 'row',
    children,
    gap: opts.gap ?? 8,
    align: opts.align ?? 'center',
    wrap: opts.wrap ?? false,
    justify: opts.justify,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };
}

export function label(
  text: string,
  opts: {
    size?: number;
    color?: ColorKey;
    colorOverride?: string;
    align?: Align;
    alpha?: number;
    weight?: string;
    spacing?: number;
    gradient?: [string, string, string];
    glow?: string;
    glowBlur?: number;
    gradientSpan?: number;
    lineHeight?: number;
    glitch?: GlitchFrame;
  } = {},
): LabelWidget {
  return {
    kind: 'label',
    text,
    size: opts.size ?? 15,
    color: opts.color ?? 'ink',
    colorOverride: opts.colorOverride,
    align: opts.align ?? 'left',
    alpha: opts.alpha ?? 1,
    weight: opts.weight ?? '400',
    spacing: opts.spacing,
    gradient: opts.gradient,
    glow: opts.glow,
    glowBlur: opts.glowBlur,
    gradientSpan: opts.gradientSpan,
    lineHeight: opts.lineHeight,
    glitch: opts.glitch,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };
}

export function paragraph(
  text: string,
  opts: {
    size?: number;
    color?: ColorKey;
    colorOverride?: string;
    align?: Align;
    alpha?: number;
    lineHeight?: number;
  } = {},
): ParagraphWidget {
  return {
    kind: 'paragraph',
    text,
    size: opts.size ?? 15,
    color: opts.color ?? 'ink',
    colorOverride: opts.colorOverride,
    align: opts.align ?? 'left',
    alpha: opts.alpha ?? 1,
    lineHeight: opts.lineHeight ?? 1.45,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };
}

/** Touch-target floor: every button is at least this tall, whatever the label size. */
export const BUTTON_MIN_H = 44;

export function button(
  text: string,
  onTap: () => void,
  opts: {
    variant?: 'primary' | 'ghost' | 'danger' | 'tab';
    /** The `tab` variant's selected state. */
    selected?: boolean;
    disabled?: boolean;
    size?: number;
    paddingH?: number;
    sub?: string;
    trailing?: string;
    /** A gold outlined pill at the right edge (see {@link ButtonWidget.badge}). */
    badge?: string;
    index?: string;
    chamfer?: boolean;
    stretch?: boolean;
    strokeOverride?: string;
    fillOverride?: string;
    textColor?: ColorKey;
    subColor?: ColorKey;
    subSpacing?: number;
    letterSpacing?: number;
    paddingV?: number;
    /** The caption's font size; unset derives it from the label (the DOM menu entry uses a fixed 10px). */
    subSize?: number;
  } = {},
): ButtonWidget {
  const size = opts.size ?? 16;
  return {
    kind: 'button',
    text,
    sub: opts.sub,
    trailing: opts.trailing,
    badge: opts.badge,
    index: opts.index,
    chamfer: opts.chamfer,
    stretch: opts.stretch ?? false,
    size,
    strokeOverride: opts.strokeOverride,
    fillOverride: opts.fillOverride,
    textColor: opts.textColor,
    subColor: opts.subColor,
    subSpacing: opts.subSpacing,
    letterSpacing: opts.letterSpacing,
    paddingV: opts.paddingV,
    subSize: opts.subSize ?? Math.max(10, Math.round(size * 0.62)),
    trailingSize: Math.max(10, Math.round(size * 0.72)),
    variant: opts.variant ?? 'ghost',
    selected: opts.selected,
    disabled: opts.disabled ?? false,
    paddingH: opts.paddingH ?? 18,
    onTap,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };
}

/** The menu entry's leading index column and the gap after it (the DOM `.menu-item` grid). */
const INDEX_COL = 36;
const INDEX_GAP = 12;
/** Caption metrics of a two-line button: the DOM `.menu-label`'s 1.2 line box, 3px, the `em`'s 1.5. */
const SUB_GAP = 3;
const SUB_LINE = 1.5;

/** The `tab` variant's letter spacing (the DOM `.tab`'s tracking), measured as well as drawn. */
const TAB_SPACING = 1.5;

/** The pill a badge draws as: [width, height] at its own font size, with its 9px side padding. */
function badgeBox(text: string, m: TextMeasurer): { w: number; h: number } {
  return { w: m.measure(text, 11) + 18 + 2, h: 11 * 1.5 + 4 + 2 };
}

/** Vertical breathing room; `flex` makes it a flexible gap inside a row instead. */
export function spacer(h: number, opts: { flex?: boolean } = {}): SpacerWidget {
  return { kind: 'spacer', x: 0, y: 0, w: 0, h, flex: opts.flex };
}

/** A faint hairline across the offered width; 1px tall. */
export function rule(color: number, dashed = true): RuleWidget {
  return { kind: 'rule', color, dashed, x: 0, y: 0, w: 0, h: 1 };
}

export function scroll(child: Widget, viewportH: number, offset = 0): ScrollWidget {
  return { kind: 'scroll', child, viewportH, contentH: 0, offset, x: 0, y: 0, w: 0, h: 0 };
}

// ───────────────────────────── layout ─────────────────────────────

const LABEL_LINE = 1.35; // label height as a multiple of its size

/** A tracked run's width: its glyphs plus the tracking between them. */
function trackedWidth(text: string, size: number, spacing: number, m: TextMeasurer): number {
  const base = m.measure(text, size);
  return spacing > 0 ? base + spacing * Math.max(0, Array.from(text).length - 1) : base;
}

/** The width a button needs for its content: its widest line plus the trailing note or badge. */
function buttonContentWidth(w: ButtonWidget, m: TextMeasurer): number {
  const textW = trackedWidth(w.text, w.size, w.variant === 'tab' ? TAB_SPACING : (w.letterSpacing ?? 0), m);
  const subW = w.sub !== undefined ? trackedWidth(w.sub, w.subSize, w.subSpacing ?? 0, m) : 0;
  const trailingW = w.trailing !== undefined ? m.measure(w.trailing, w.trailingSize) + w.paddingH * 0.7 : 0;
  const badgeW = w.badge !== undefined ? badgeBox(w.badge, m).w + 18 : 0;
  return (
    Math.max(textW, subW) +
    w.paddingH * 2 +
    trailingW +
    badgeW +
    (w.index !== undefined ? INDEX_COL + INDEX_GAP : 0)
  );
}

function autoWidth(w: Widget, width: number, m: TextMeasurer): number {
  // A tracked label is drawn glyph by glyph, so its frame must cover the tracking too.
  if (w.kind === 'label') return trackedWidth(w.text, w.size, w.spacing ?? 0, m);
  if (w.kind === 'sigil') return w.size;
  if (w.kind === 'portrait') return w.boxW;
  if (w.kind === 'button') {
    // A stretched button in a row shares the space instead of sizing to content.
    if (w.stretch) return -1; // stretch marker: resolved in the second pass
    // The caption line counts too: a two-line chip sized to its title alone would wrap the
    // caption into a column.
    return buttonContentWidth(w, m);
  }
  if (w.kind === 'row') {
    // A control group nested in a row sizes to its chips on one line, capped at the offer: a
    // wider group wraps inside the space it is given rather than pushing its label out.
    let sum = w.gap * Math.max(0, w.children.length - 1);
    for (const child of w.children) {
      const cw = autoWidth(child, width, m);
      sum += cw === -1 ? 0 : cw;
    }
    return Math.min(width, sum);
  }
  if (w.kind === 'spacer') return w.flex ? -1 : 0; // a flexible gap shares the leftover
  if (w.kind === 'rule') return -1; // spans whatever the row leaves
  if (w.kind === 'panel' && w.stretch) return -1; // share the leftover, like a stretched button
  if (w.kind === 'panel' && w.fit) {
    // A fit panel sizes to its widest child (a small sigil tile), not to the whole line.
    let maxChild = 0;
    const inset = (w.paddingX ?? w.padding) * 2;
    for (const child of w.children) {
      const cw = autoWidth(child, Math.max(0, width - inset), m);
      maxChild = Math.max(maxChild, cw === -1 ? 0 : cw);
    }
    return Math.min(width, maxChild + inset);
  }
  return width;
}

/**
 * Lays `w` out at (x, y) across `width`, writing back every frame including its descendants'.
 * Returns the laid-out height. `width` is the space offered; widgets that auto-size may use less.
 */
export function layoutWidget(w: Widget, x: number, y: number, width: number, m: TextMeasurer): number {
  w.x = x;
  w.y = y;
  w.w = width;
  switch (w.kind) {
    case 'panel': {
      const padX = w.paddingX ?? w.padding;
      const padY = w.paddingY ?? w.padding;
      const innerX = x + padX;
      const innerW = width - padX * 2;
      let cy = y + padY;
      for (let i = 0; i < w.children.length; i++) {
        const child = w.children[i] as Widget;
        const h = layoutWidget(child, innerX, cy, innerW, m);
        // A card centres whatever sized itself to its content (a sigil, a caption), the way the
        // DOM `.card` centres its column; full-width children stay put.
        if (w.card !== undefined && child.w < innerW - 0.5) child.x = innerX + (innerW - child.w) / 2;
        cy += h + (i < w.children.length - 1 ? w.gap : 0);
      }
      w.h = Math.max(w.minHeight ?? 0, cy - y + padY);
      return w.h;
    }
    case 'row': {
      // Auto-width widgets are measured first, then every child is laid out at its slot —
      // laying out at (0,0) and translating would leave nested panels' subtrees behind.
      const widths = w.children.map((child) => autoWidth(child, width, m));
      // Stretched children (-1 markers) share whatever the fixed-width children leave over.
      const stretchIdx: number[] = [];
      let fixed = w.gap * Math.max(0, w.children.length - 1);
      for (let i = 0; i < widths.length; i++) {
        const cw = widths[i] as number;
        if (cw === -1) stretchIdx.push(i);
        else fixed += cw;
      }
      if (stretchIdx.length > 0) {
        const share = Math.max(0, (width - fixed) / stretchIdx.length);
        for (const i of stretchIdx) widths[i] = share;
      }
      let height = 0;
      if (w.wrap && stretchIdx.length === 0) {
        // Greedy wrapping: children flow onto further lines once one is full (the DOM footer's
        // flex-wrap). Line spacing reuses the row gap. Stretch cells never wrap — they share.
        const lines: number[][] = [[]];
        let used = 0;
        for (let i = 0; i < w.children.length; i++) {
          const cw = widths[i] as number;
          const line = lines[lines.length - 1] as number[];
          const need = (line.length > 0 ? w.gap : 0) + cw;
          if (used + need > width && line.length > 0) {
            lines.push([i]);
            used = cw;
          } else {
            line.push(i);
            used += need;
          }
        }
        let cursorY = y;
        const justify = w.justify ?? w.align;
        for (const line of lines) {
          const total = line.reduce((sum, i) => sum + (widths[i] as number), 0) + w.gap * (line.length - 1);
          // Each child lays out at its final slot (see the single-line branch below for why).
          let cx = x;
          if (justify === 'center') cx = x + (width - total) / 2;
          else if (justify === 'end') cx = x + width - total;
          let lineH = 0;
          for (const i of line) {
            lineH = Math.max(
              lineH,
              layoutWidget(w.children[i] as Widget, cx, cursorY, widths[i] as number, m),
            );
            cx += (widths[i] as number) + w.gap;
          }
          // Shorter children take their vertical alignment within the line.
          cx = justify === 'center' ? x + (width - total) / 2 : justify === 'end' ? x + width - total : x;
          for (const i of line) {
            const child = w.children[i] as Widget;
            const aligned =
              w.align === 'start'
                ? cursorY
                : w.align === 'end'
                  ? cursorY + lineH - child.h
                  : cursorY + (lineH - child.h) / 2;
            if (child.y !== aligned) layoutWidget(child, cx, aligned, widths[i] as number, m);
            cx += (widths[i] as number) + w.gap;
          }
          cursorY += lineH + w.gap;
          height += lineH + w.gap;
        }
        w.w = width;
        w.h = Math.max(0, height - w.gap);
        return w.h;
      }
      // Place each child at its final slot BEFORE laying it out: a child with a subtree (a card
      // panel) writes its descendants' frames during layout, and translating only the child
      // afterwards would leave that subtree behind at the origin.
      const total = widths.reduce((sum, cw) => sum + cw, 0) + w.gap * Math.max(0, w.children.length - 1);
      const justify = w.justify ?? w.align;
      let startX = x;
      if (justify === 'center') startX = x + (width - total) / 2;
      else if (justify === 'end') startX = x + width - total;
      const slots: number[] = [];
      let sx = startX;
      for (let i = 0; i < w.children.length; i++) {
        slots.push(sx);
        sx += (widths[i] as number) + w.gap;
      }
      // First pass measures heights (frames written at the final x already), then shorter
      // children are re-laid at their aligned y.
      for (let i = 0; i < w.children.length; i++) {
        height = Math.max(
          height,
          layoutWidget(w.children[i] as Widget, slots[i] as number, y, widths[i] as number, m),
        );
      }
      for (let i = 0; i < w.children.length; i++) {
        const child = w.children[i] as Widget;
        const aligned =
          w.align === 'start' ? y : w.align === 'end' ? y + height - child.h : y + (height - child.h) / 2;
        if (child.y !== aligned) layoutWidget(child, slots[i] as number, aligned, widths[i] as number, m);
      }
      w.w = width;
      w.h = height;
      return w.h;
    }
    case 'label': {
      // The frame keeps the offered width so aligned labels hit-test where they draw; the text
      // itself is anchored inside the frame by `labelX`.
      w.h = w.size * (w.lineHeight ?? LABEL_LINE);
      return w.h;
    }
    case 'paragraph': {
      const lines = wrapText(w.text, w.size, width, m);
      w.h = lines.length * w.size * w.lineHeight;
      return w.h;
    }
    case 'button': {
      const textW = trackedWidth(
        w.text,
        w.size,
        w.variant === 'tab' ? TAB_SPACING : (w.letterSpacing ?? 0),
        m,
      );
      const subW = w.sub !== undefined ? trackedWidth(w.sub, w.subSize, w.subSpacing ?? 0, m) : 0;
      const trailingW =
        w.trailing !== undefined ? m.measure(w.trailing, w.trailingSize) + w.paddingH * 0.7 : 0;
      const badgeW = w.badge !== undefined ? badgeBox(w.badge, m).w + 18 : 0;
      if (!w.stretch) {
        w.w =
          Math.max(textW, subW) +
          w.paddingH * 2 +
          trailingW +
          badgeW +
          (w.index !== undefined ? INDEX_COL + INDEX_GAP : 0);
      }
      // Two lines stack the DOM's way (label line box, 3px, caption line box) inside the vertical
      // padding; unset, the padding is whatever centres that stack in the legacy box.
      const lines = w.size * 1.2 + (w.sub !== undefined ? SUB_GAP + w.subSize * SUB_LINE : 0);
      const padV = w.paddingV ?? (w.sub !== undefined ? (w.size * 2.2 + w.subSize * 1.9 - lines) / 2 : 0);
      const contentH = w.sub !== undefined ? lines + padV * 2 : w.size * 2.2;
      w.h = Math.max(BUTTON_MIN_H, contentH);
      return w.h;
    }
    case 'spacer':
      return w.h;
    case 'rule':
      w.h = 1;
      return w.h;
    case 'sigil': {
      w.w = w.size;
      w.h = w.size;
      return w.h;
    }
    case 'portrait': {
      w.w = w.boxW;
      w.h = w.boxH;
      return w.h;
    }
    case 'scroll': {
      w.h = w.viewportH;
      w.contentH = layoutWidget(w.child, x, y - w.offset, width, m);
      return w.h;
    }
  }
}

// ───────────────────────────── hit testing ─────────────────────────────

/**
 * The deepest widget whose frame contains the point, or null. Children are searched back to
 * front, so later (visually on top) siblings win. A `scroll` container answers for its whole
 * viewport even where the child has gaps — the drag that scrolls it must not fall through.
 */
export function hitTest(w: Widget, px: number, py: number): Widget | null {
  return hitTestBubble(w, px, py, null);
}

/**
 * The deepest widget under the point that a tap can act on. A leaf that is not itself
 * interactive (a label, a sigil) does not swallow the press: it bubbles to the nearest
 * interactive ancestor — a card's caption inside the card — so pressing anywhere on a tappable
 * card chooses it, exactly like a DOM `<button class="card">`.
 */
function hitTestBubble(w: Widget, px: number, py: number, fallback: Widget | null): Widget | null {
  if (px < w.x || px >= w.x + w.w || py < w.y || py >= w.y + w.h) return null;
  const self: Widget | null = isTapTarget(w) ? w : fallback;
  if (w.kind === 'panel' || w.kind === 'row') {
    // The overlay sits over every flow child, so it answers first.
    if (w.kind === 'panel' && w.overlay) {
      const hit = hitTestBubble(w.overlay, px, py, self);
      if (hit) return hit;
    }
    for (let i = w.children.length - 1; i >= 0; i--) {
      const hit = hitTestBubble(w.children[i] as Widget, px, py, self);
      if (hit) return hit;
    }
  }
  if (w.kind === 'scroll') return hitTestBubble(w.child, px, py, self) ?? self;
  return self;
}

/** A live button, or a panel that carries a tap action. */
export type TapTarget = ButtonWidget | (PanelWidget & { onTap: () => void });

/** True when a tap on this widget should fire something: a live button or a tappable panel. */
export function isTapTarget(w: Widget | null): w is TapTarget {
  if (!w) return false;
  if (w.kind === 'button') return !w.disabled;
  return w.kind === 'panel' && typeof w.onTap === 'function';
}

/** Walks every widget depth-first (front to back), parents before children. */
export function forEachWidget(w: Widget, visit: (widget: Widget) => void): void {
  visit(w);
  if (w.kind === 'panel' || w.kind === 'row') {
    for (const child of w.children) forEachWidget(child, visit);
    if (w.kind === 'panel' && w.overlay) forEachWidget(w.overlay, visit);
  } else if (w.kind === 'scroll') {
    forEachWidget(w.child, visit);
  }
}

// ───────────────────────────── drawing ─────────────────────────────

function colorOf(theme: Theme, key: ColorKey, override?: string): string {
  return override ?? rgba(theme.colors[key], 1);
}

function buttonColors(
  theme: Theme,
  variant: ButtonWidget['variant'],
): { fill: string; stroke: string; text: string } {
  const glass = rgba(theme.colors.glass, theme.glassAlpha);
  switch (variant) {
    case 'primary':
      return {
        fill: rgba(theme.colors.accent, 0.16),
        stroke: rgba(theme.colors.accent, 0.9),
        text: colorOf(theme, 'ink'),
      };
    case 'danger':
      return {
        fill: rgba(theme.colors.danger, 0.14),
        stroke: rgba(theme.colors.danger, 0.8),
        text: colorOf(theme, 'ink'),
      };
    default:
      return { fill: glass, stroke: rgba(theme.colors.accent, 0.35), text: colorOf(theme, 'inkDim') };
  }
}

/** Paints `w` and its descendants at their laid-out frames. Run `layoutWidget` first. */
export function drawWidget(w: Widget, s: Surface, theme: Theme): void {
  switch (w.kind) {
    case 'panel': {
      if (w.card !== undefined) {
        // The DOM `.card`: a 165° gradient from the tint at 16% into near-black, a stroke at 55%
        // of the tint, and the rarity light glowing out from under it.
        s.box(w.x, w.y, w.w, w.h, {
          gradient: [rgba(w.card, 0.16), 'rgba(6, 8, 22, 0.98)'],
          stroke: rgba(w.card, 0.55),
          strokeW: 1,
          radius: theme.radius + 4,
          glow: rgba(w.card, 1),
        });
      } else if (w.bg) {
        // A held tappable panel lights the way the DOM's :hover does (the version link).
        const held = w.pressed === true && typeof w.onTap === 'function';
        s.box(w.x, w.y, w.w, w.h, {
          fill: held
            ? rgba(theme.colors.accent, 0.12)
            : (w.fillOverride ?? rgba(theme.colors.glass, theme.glassAlpha)),
          ...(w.stroke ? { stroke: w.strokeOverride ?? rgba(theme.colors.line, 0.5), strokeW: 1 } : {}),
          ...(w.pill ? { pill: true } : { radius: theme.radius }),
          ...(w.bar !== undefined ? { bar: rgba(w.bar, 1) } : {}),
        });
      } else if (w.stroke) {
        s.box(w.x, w.y, w.w, w.h, {
          stroke: w.strokeOverride ?? rgba(theme.colors.line, 0.5),
          strokeW: 1,
          ...(w.pill ? { pill: true } : { radius: theme.radius }),
          ...(w.bar !== undefined ? { bar: rgba(w.bar, 1) } : {}),
        });
      }
      for (const child of w.children) drawWidget(child, s, theme);
      if (w.overlay) drawWidget(w.overlay, s, theme);
      return;
    }
    case 'sigil': {
      // The mark and its tinted drop light, centred in the laid-out square. `image` is optional
      // on the interface: a test double without it simply draws no mark.
      s.image?.(sigilCanvas(w.id, w.color).canvas, w.x, w.y, w.w, w.h, rgba(w.color, 0.8));
      return;
    }
    case 'portrait': {
      if (!w.source || w.naturalW <= 0 || w.naturalH <= 0) return;
      // Contain fit, centred in the box (the DOM `object-fit: contain; object-position: center`).
      const scale = Math.min(w.w / w.naturalW, w.h / w.naturalH);
      const dw = w.naturalW * scale;
      const dh = w.naturalH * scale;
      s.image?.(w.source, w.x + (w.w - dw) / 2, w.y + (w.h - dh) / 2, dw, dh, w.glow);
      return;
    }
    case 'row':
      for (const child of w.children) drawWidget(child, s, theme);
      return;
    case 'label': {
      s.text(w.text, labelX(w), w.y, {
        size: w.size,
        color: colorOf(theme, w.color, w.colorOverride),
        align: w.align,
        alpha: w.alpha,
        weight: w.weight,
        spacing: w.spacing,
        glow: w.glow,
        glowBlur: w.glowBlur,
        gradient: w.gradient,
        gradientSpan: w.gradientSpan,
      });
      // The glitch layers: a band of the same glyphs redrawn flat and shifted, clipped to where
      // the DOM's `clip-path: inset()` band lands after its `transform: translate()`.
      for (const [slice, color] of [
        [w.glitch?.pink, '#ff2fb0'],
        [w.glitch?.cyan, '#27e0ff'],
      ] as const) {
        if (!slice) continue;
        const bandTop = w.y + slice.top * w.h + slice.dy;
        const bandH = (slice.bottom - slice.top) * w.h;
        s.clip(w.x - 24, bandTop, w.w + 48, bandH, () =>
          s.text(w.text, labelX(w) + slice.dx, w.y + slice.dy, {
            size: w.size,
            color,
            align: w.align,
            weight: w.weight,
            spacing: w.spacing,
          }),
        );
      }
      return;
    }
    case 'paragraph': {
      const lines = wrapText(w.text, w.size, w.w, s);
      const lineHeight = w.size * w.lineHeight;
      let ly = w.y;
      for (const line of lines) {
        s.text(line, paragraphX(w), ly, {
          size: w.size,
          color: colorOf(theme, w.color, w.colorOverride),
          align: w.align,
          alpha: w.alpha,
        });
        ly += lineHeight;
      }
      return;
    }
    case 'button': {
      const alpha = w.disabled ? 0.4 : 1;
      if (w.variant === 'tab') {
        // The DOM `.tab`: bare text, with a 2px accent underline while selected.
        const ink = w.selected ? rgba(theme.colors.accent, 1) : colorOf(theme, 'inkDim');
        s.text(w.text, w.x + w.w / 2, w.y + (w.h - w.size) / 2, {
          size: w.size,
          color: ink,
          align: 'center',
          alpha,
          weight: '700',
          spacing: TAB_SPACING,
        });
        if (w.selected) {
          // A bare rule along the bottom edge; drawn as a flat box.
          s.box(w.x, w.y + w.h - 2, w.w, 2, { fill: rgba(theme.colors.accent, 1) });
        }
        return;
      }
      const colors = buttonColors(theme, w.variant);
      // Pressed is the DOM `.menu-item:hover`: the accent frame and its tint, under the finger.
      const pressed = w.pressed === true;
      s.box(w.x, w.y, w.w, w.h, {
        fill: pressed ? rgba(theme.colors.accent, 0.12) : (w.fillOverride ?? colors.fill),
        stroke: pressed ? rgba(theme.colors.accent, 1) : (w.strokeOverride ?? colors.stroke),
        strokeW: 1,
        radius: theme.radius,
        ...(w.chamfer ? { chamfer: 12 } : {}),
      });
      const ink = w.textColor !== undefined ? colorOf(theme, w.textColor) : colors.text;
      // The index sits in its own leading column (the menu's 01..08), accent-coloured.
      const labelX = w.x + w.paddingH + (w.index !== undefined ? INDEX_COL + INDEX_GAP : 0);
      if (w.index !== undefined) {
        s.text(w.index, w.x + w.paddingH, w.y + (w.h - 13 * 1.2) / 2, {
          size: 13,
          color: rgba(theme.colors.accent, 1),
          align: 'left',
          alpha,
          weight: '800',
          spacing: 1.3,
        });
      }
      // Two lines stack the DOM's way (label line box, 3px, caption line box) and centre in the
      // box — the same arithmetic the layout used for the height.
      const lines = w.size * 1.2 + (w.sub !== undefined ? SUB_GAP + w.subSize * SUB_LINE : 0);
      if (w.sub !== undefined) {
        const blockTop = w.y + (w.h - lines) / 2;
        s.text(w.text, labelX, blockTop + (w.size * 1.2 - w.size) / 2, {
          size: w.size,
          color: ink,
          align: 'left',
          alpha,
          weight: '700',
          spacing: w.letterSpacing,
        });
        s.text(w.sub, labelX, blockTop + w.size * 1.2 + SUB_GAP + (w.subSize * SUB_LINE - w.subSize) / 2, {
          size: w.subSize,
          color: w.subColor !== undefined ? colorOf(theme, w.subColor) : colors.text,
          align: 'left',
          alpha: w.subColor !== undefined ? alpha : alpha * 0.62,
          weight: '700',
          spacing: w.subSpacing,
        });
      } else {
        s.text(w.text, w.x + w.w / 2, w.y + (w.h - w.size) / 2, {
          size: w.size,
          color: ink,
          align: 'center',
          alpha,
          weight: '600',
        });
      }
      if (w.trailing !== undefined) {
        s.text(w.trailing, w.x + w.w - w.paddingH, w.y + (w.h - w.trailingSize) / 2, {
          size: w.trailingSize,
          color: colors.text,
          align: 'right',
          alpha: alpha * 0.55,
          weight: '600',
        });
      }
      if (w.badge !== undefined) {
        // The DOM `.menu-badge`: a gold outlined pill 18px in from the right edge, centred.
        const box = badgeBox(w.badge, s);
        const bx = w.x + w.w - 18 - box.w;
        const by = w.y + (w.h - box.h) / 2;
        s.box(bx, by, box.w, box.h, { stroke: rgba(theme.colors.gold, 1), strokeW: 1, pill: true });
        s.text(w.badge, bx + box.w / 2, by + (box.h - 11) / 2, {
          size: 11,
          color: rgba(theme.colors.gold, 1),
          align: 'center',
          alpha,
          spacing: 0.66,
        });
      }
      return;
    }
    case 'spacer':
      return;
    case 'rule': {
      // A faint hairline: dashed in 4-on/4-off steps when asked, else solid.
      const y = w.y + 0.5;
      const color = rgba(w.color, w.dashed ? 0.1 : 0.16);
      if (!w.dashed) {
        s.box(w.x, y, w.w, 1, { fill: color });
        return;
      }
      for (let x = w.x; x < w.x + w.w; x += 8) {
        s.box(x, y, Math.min(4, w.x + w.w - x), 1, { fill: color });
      }
      return;
    }
    case 'scroll':
      s.clip(w.x, w.y, w.w, w.h, () => drawWidget(w.child, s, theme));
      return;
  }
}

/** X anchor for a label within its frame, honouring its alignment. */
function labelX(w: LabelWidget): number {
  if (w.align === 'left') return w.x;
  if (w.align === 'right') return w.x + w.w;
  return w.x + w.w / 2;
}

function paragraphX(w: ParagraphWidget): number {
  if (w.align === 'left') return w.x;
  if (w.align === 'right') return w.x + w.w;
  return w.x + w.w / 2;
}
