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

import { mix, rgba } from './theme';
import type { Theme, ThemeColors } from './theme';
import type { BoxStyle, Surface } from './surface';
import { wrapRich, wrapText } from './text';
import type { RichRun, RichSegment, TextMeasurer } from './text';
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

/**
 * A corner of the panel an {@link PanelWidget.overlay} pins itself to (the DOM `position: absolute`),
 * or `fill` for one that takes the panel's whole box (a modal sheet over a screen).
 */
export type Anchor = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'fill';

export interface PanelWidget extends Base {
  kind: 'panel';
  /** Children stacked top to bottom inside the padding. */
  children: Widget[];
  /** Padding around the children; vertical rhythm comes from `gap`. */
  padding: number;
  /** Horizontal / vertical padding when the two differ; unset reads `padding`. */
  paddingX?: number;
  paddingY?: number;
  /** The top / bottom edge on its own (the DOM `padding: 5px 10px 8px`); unset reads `paddingY`. */
  paddingTop?: number;
  paddingBottom?: number;
  /** The left / right edge on its own (a row whose 3px bar is a border in the DOM); unset reads `paddingX`. */
  paddingLeft?: number;
  paddingRight?: number;
  /**
   * Px the content box runs on past the right padding — a child wider than its column, the way
   * the pause menu's `88vw` list overflows the dialog's box on a phone.
   */
  bleed?: number;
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
   * all in this colour. Overrides `bg`/`stroke`. Children are centred only when {@link centre}
   * is set — the DOM card centres its column on a desktop, but lays it out as a grid on a phone.
   */
  card?: number;
  /** Centres auto-width children inside a card (the desktop `.card`'s column). */
  centre?: boolean;
  /**
   * The DOM `.dialog` look instead of the glass panel: the 170deg navy gradient, the hairline,
  /** The DOM `.dialog` look instead of the glass panel (see {@link PanelWidget.dialog}). */
  dialog?: boolean;
  /**
   * A finished box style in place of every preset — for a look with no preset of its own (the
   * starter's difficulty chip). Beats {@link card} and {@link dialog}.
   */
  box?: BoxStyle;
  /** Makes the whole panel a tap target (a card you press to choose it). */
  onTap?: () => void;
  /** Height floor (CSS px): the panel never lays out shorter, the way `min-height` reads. */
  minHeight?: number;
  /** Width floor (CSS px) for a {@link fit} panel: a column at least this wide however short its text. */
  minWidth?: number;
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
   * A child outside the flow, drawn over the panel and hit-tested first — the DOM's
   * `position: fixed` corner pieces (the menu's version link), laid out where it stands.
   */
  overlay?: Widget;
  /**
   * Pins {@link overlay} to a corner of the panel at layout time (the DOM `position: absolute;
   * top/right`), {@link overlayInset} px in from the two edges; `fill` stretches it over the
   * panel's whole box. Unset, the overlay keeps its frame.
   */
  overlayAnchor?: Anchor;
  overlayInset?: number;
  /** A corner radius in px in place of the theme's (the DOM `border-radius: 10px` cards). */
  radius?: number;
  /** The DOM `opacity` on the whole panel and everything in it (1 = solid). */
  opacity?: number;
  /**
   * Caps a {@link fit} panel short of the width it is offered: a text block that keeps its own
   * width while it fits the room and wraps once it does not (a flex item that may shrink).
   */
  maxWidth?: number;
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
  /**
   * Vertical alignment of children shorter than the row. `baseline` levels the text children's
   * baselines (the DOM `align-items: baseline` of a name over its code); other children keep
   * the top edge.
   */
  align: 'start' | 'center' | 'end' | 'baseline';
  /** True flows children onto further lines instead of overflowing (the menu footer). */
  wrap?: boolean;
  /** Air between the lines of a wrapping row; defaults to `gap` (the DOM `row-gap`). */
  rowGap?: number;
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
  /**
   * True cuts the text with a trailing ellipsis once it runs past its frame (the DOM
   * `text-overflow: ellipsis; white-space: nowrap`), instead of overflowing or wrapping.
   */
  ellipsize?: boolean;
  /** The hero's glitch layers for this frame; absent or both-null draws the plain hero. */
  glitch?: GlitchFrame;
}

/** One styled stretch of a rich paragraph (the DOM `<b>` inside a card's rule text). */
export interface ParagraphSpan {
  text: string;
  /** A finished `rgba()` string for this stretch; unset reads the paragraph's colour. */
  colorOverride?: string;
  /** CSS font-weight digits; unset reads the paragraph's. */
  weight?: string;
  /** Glow behind these glyphs (the DOM `text-shadow` on `.card-desc b`). */
  glow?: string;
  /** That glow's radius in px; the default matches the `.card-desc b`'s 14px shadow. */
  glowBlur?: number;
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
  /** CSS font-weight digits for the plain stretches; the default is the body's 400. */
  weight?: string;
  /**
   * Styled stretches that replace `text` (the DOM paragraph's inline `<b>`s). Laid out as one
   * flow — a line breaks between any two stretches the way it would inside one string.
   */
  spans?: ParagraphSpan[];
}

/** The `.cost` / `.gain` chip beside a `.btn`'s label: a small dark pill with a number in it. */
export interface ButtonChip {
  text: string;
  /** A finished `rgba()` string for the chip's text; unset inherits the label's colour (`.cost`). */
  colorOverride?: string;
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
  /** True rounds the box into a 999px pill (the DOM `.card-ban-btn`) instead of the `.btn` cuts. */
  pill?: boolean;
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
  variant: 'primary' | 'ghost' | 'danger' | 'gold' | 'tab';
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
  /**
   * A single-line `.btn`'s vertical padding (12px, or 8px on `.btn-small`). Set, the button is
   * exactly one line box plus twice this — the DOM's height, with no touch-target floor.
   */
  padV?: number;
  /** The chip right of the label, 10px after it (the DOM `.btn`'s `gap`). */
  chip?: ButtonChip;
  disabled: boolean;
  /** Horizontal padding around the label; height comes from the touch-target floor. */
  paddingH: number;
  /** A fixed width (a flex item shrunk by its row); unset sizes to the content. */
  width?: number;
  /** A finished box in place of the variant's face (the DOM's gold outline pills). */
  box?: BoxStyle;
  /** A finished colour string for the label, beating every palette colour. */
  textOverride?: string;
  /** The chip's gap after the label; unset is the `.btn`'s 10px (a `.cost` adds an 8px margin). */
  chipGap?: number;
  /** A disabled button's opacity (the DOM `.btn:disabled`'s 0.38; the shop's `.locked` 0.55). */
  disabledOpacity?: number;
  /** The action, invoked by the gesture layer when a tap lands on this widget. */
  onTap: () => void;
}

export interface SpacerWidget extends Base {
  kind: 'spacer';
  h: number;
  /**
   * True inside a row: grow to take the leftover width (a flexible gap), not a fixed 0. Inside a
   * panel with a height floor it takes the leftover height instead (the DOM `margin-top: auto`).
   */
  flex?: boolean;
}

/** A hairline divider (the DOM `border-bottom: 1px dashed` between a form's rows). */
export interface RuleWidget extends Base {
  kind: 'rule';
  /** 0xRRGGBB; drawn faint whatever it is. */
  color: number;
  /** True draws dashes; false a solid hairline. */
  dashed: boolean;
  /** The dash and the gap between dashes, in px (a DOM `1px dashed` steps finer than a hairline). */
  dash: number;
  gap: number;
  /** The hairline's own opacity; unset is the divider's faint 0.1 / 0.16. */
  alpha?: number;
}

/**
 * A range input (the DOM `input[type=range]` under `accent-color`): a 5px track, the stretch
 * behind the thumb in the accent and the rest grey, the thumb a 16px disc. A press anywhere on
 * it — or a drag that began there — moves the thumb under the finger and reports the value.
 */
export interface SliderWidget extends Base {
  kind: 'slider';
  /** Stable name across rebuilds: a drag re-finds the slider by it in the tree of the moment. */
  id: string;
  /** 0..1. */
  value: number;
  /** Track length in CSS px. */
  size: number;
  onInput: (value: number) => void;
}

/**
 * A small stroked glyph — a select's chevron — drawn from points in a unit box stretched to
 * `size` (square). The answer to marks a font may not carry on every host.
 */
export interface MarkWidget extends Base {
  kind: 'mark';
  size: number;
  /** 0..1 coordinates, joined by round strokes. */
  points: [number, number][];
  /** 0xRRGGBB. */
  color: number;
  /** Stroke width in CSS px. */
  width: number;
}

/** A checkbox (the DOM `input[type=checkbox]` under `accent-color`): a 22px box, ticked in the accent. */
export interface CheckboxWidget extends Base {
  kind: 'checkbox';
  checked: boolean;
  onTap: () => void;
}

/**
 * A scrolling region around one child, down the page by default. `offset` is written by the
 * gesture layer. A horizontal one (`axis: 'x'`) takes a single-line {@link row} for its child and
 * scrolls it sideways under its viewport (the DOM `overflow-x: auto` with its scrollbar hidden).
 */
export interface ScrollWidget extends Base {
  kind: 'scroll';
  child: Widget;
  axis?: 'x';
  /** Visible height. */
  viewportH: number;
  /** Layout output (horizontal only): the row's full width, gaps included. */
  contentW?: number;
  /** Layout output: the child's full height (≥ viewport when scrollable). */
  contentH: number;
  /** Current scroll position, 0..contentH-viewportH; owned by the gesture layer. */
  offset: number;
  /**
   * True stands the child in the middle of the viewport while it is shorter than it (the DOM
   * `.screen`'s `margin: auto`), top-aligned and scrollable once it outgrows it.
   */
  centre?: boolean;
}

/**
 * A tag (the DOM `.chip`): a pill washed in a colour at 11%, edged at 60%, the words in it.
 */
export interface ChipWidget extends Base {
  kind: 'chip';
  text: string;
  /** True leaves the inside clear and draws the edge in the full colour (the DOM `.rank-chip`). */
  outline?: boolean;
  /** 0xRRGGBB; the wash, the edge and the words. */
  color: number;
  size: number;
  padH: number;
  padV: number;
}

/**
 * A proportion bar (the DOM `.cause-bar`): a pill track with coloured stretches laid end to end,
 * each as wide as its share of the whole. Inside a row it takes the leftover width.
 */
export interface MeterWidget extends Base {
  kind: 'meter';
  /** Each stretch: its colour and its share (any unit; divided by the total). */
  segments: { color: number; share: number }[];
  /** Track height in CSS px. */
  size: number;
  /**
   * A progress bar instead (the DOM `.shop-daily-bar`): the first segment's colour fills this
   * share of the track, 0..1, round-ended.
   */
  fraction?: number;
}

/** The DOM `.crystal::before`: a gold stone turned 45°, a white ring inset and a glow around it. */
export interface GemWidget extends Base {
  kind: 'gem';
  /** The stone's bounding box in CSS px (its diagonal before the turn); square. */
  size: number;
  /** 0xRRGGBB. */
  color: number;
}

/**
 * A sigil tile (the DOM `.sigil-tile`): the mark in a small bordered box, its level in a badge
 * hanging off the bottom-right corner, and — where something is discarded — a cross off the top-right.
 */
export interface TileWidget extends Base {
  kind: 'tile';
  /** The sigil's identity. */
  id: string;
  /** 0xRRGGBB; the mark and its drop glow. */
  color: number;
  /** 0xRRGGBB; the border and the level badge. */
  rarity: number;
  /** The level the badge shows. */
  level: number;
  /** The tile's side in CSS px; square. */
  size: number;
  /** True draws the removal cross in the top-right corner (the draft's build strip). */
  cross?: boolean;
  /** True dims and greys the mark behind a lock: a dependent stands on this level. */
  locked?: boolean;
  /** True rings the level badge in white (the DOM `.sigil-tile.maxed`): the upgrade is at its last. */
  maxed?: boolean;
  /** Makes the tile a tap target. */
  onTap?: () => void;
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
  | ScrollWidget
  | GemWidget
  | TileWidget
  | ChipWidget
  | MeterWidget
  | SliderWidget
  | CheckboxWidget
  | MarkWidget;

// ───────────────────────────── builders ─────────────────────────────

/** Fresh widgets carry meaningless frame zeros; builders keep call sites short, not clever. */
export function panel(
  children: Widget[],
  opts: {
    padding?: number;
    /** Horizontal / vertical padding when the two differ (see {@link PanelWidget.paddingX}). */
    paddingX?: number;
    paddingY?: number;
    /** The top / bottom edge on its own (see {@link PanelWidget.paddingTop}). */
    paddingTop?: number;
    paddingBottom?: number;
    /** The left / right edge on its own (see {@link PanelWidget.paddingLeft}). */
    paddingLeft?: number;
    paddingRight?: number;
    /** Px the content box runs past the right padding (see {@link PanelWidget.bleed}). */
    bleed?: number;
    gap?: number;
    bg?: boolean;
    stroke?: boolean;
    stretch?: boolean;
    /** The card look in this colour (see {@link PanelWidget.card}). */
    card?: number;
    /** Centres auto-width children inside a card (see {@link PanelWidget.centre}). */
    centre?: boolean;
    /** The DOM `.dialog` look (see {@link PanelWidget.dialog}). */
    dialog?: boolean;
    /** A finished box style in place of every preset (see {@link PanelWidget.box}). */
    box?: BoxStyle;
    /** Makes the whole panel tappable. */
    onTap?: () => void;
    /** Height floor in CSS px (see {@link PanelWidget.minHeight}). */
    minHeight?: number;
    /** Width floor in CSS px for a fit panel (see {@link PanelWidget.minWidth}). */
    minWidth?: number;
    /** A 3px bar in this colour down the left edge (see {@link PanelWidget.bar}). */
    bar?: number;
    /** Size to the content's own width inside a row (see {@link PanelWidget.fit}). */
    fit?: boolean;
    /** The DOM 999px pill (see {@link PanelWidget.pill}). */
    pill?: boolean;
    fillOverride?: string;
    strokeOverride?: string;
    /** A child drawn over the panel (see {@link PanelWidget.overlay}). */
    overlay?: Widget;
    /** Pins the overlay to a corner of the panel (see {@link PanelWidget.overlayAnchor}). */
    overlayAnchor?: Anchor;
    overlayInset?: number;
    /** A corner radius in px (see {@link PanelWidget.radius}). */
    radius?: number;
    /** The DOM `opacity` on the whole panel (see {@link PanelWidget.opacity}). */
    opacity?: number;
    /** Caps a fit panel's width (see {@link PanelWidget.maxWidth}). */
    maxWidth?: number;
  } = {},
): PanelWidget {
  return {
    kind: 'panel',
    children,
    padding: opts.padding ?? 14,
    paddingX: opts.paddingX,
    paddingY: opts.paddingY,
    paddingTop: opts.paddingTop,
    paddingBottom: opts.paddingBottom,
    paddingLeft: opts.paddingLeft,
    paddingRight: opts.paddingRight,
    bleed: opts.bleed,
    gap: opts.gap ?? 8,
    bg: opts.bg ?? true,
    stroke: opts.stroke ?? true,
    stretch: opts.stretch ?? false,
    card: opts.card,
    centre: opts.centre,
    dialog: opts.dialog,
    box: opts.box,
    onTap: opts.onTap,
    minHeight: opts.minHeight,
    minWidth: opts.minWidth,
    bar: opts.bar,
    fit: opts.fit,
    pill: opts.pill,
    fillOverride: opts.fillOverride,
    strokeOverride: opts.strokeOverride,
    overlay: opts.overlay,
    overlayAnchor: opts.overlayAnchor,
    overlayInset: opts.overlayInset,
    radius: opts.radius,
    opacity: opts.opacity,
    maxWidth: opts.maxWidth,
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
    align?: 'start' | 'center' | 'end' | 'baseline';
    wrap?: boolean;
    /** Air between the lines of a wrapping row; defaults to `gap`. */
    rowGap?: number;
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
    rowGap: opts.rowGap,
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
    ellipsize?: boolean;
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
    ellipsize: opts.ellipsize,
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
    weight?: string;
    /** Styled stretches replacing `text` (see {@link ParagraphWidget.spans}). */
    spans?: ParagraphSpan[];
  } = {},
): ParagraphWidget {
  return {
    kind: 'paragraph',
    text: opts.spans ? opts.spans.map((span) => span.text).join('') : text,
    size: opts.size ?? 15,
    color: opts.color ?? 'ink',
    colorOverride: opts.colorOverride,
    align: opts.align ?? 'left',
    alpha: opts.alpha ?? 1,
    lineHeight: opts.lineHeight ?? 1.45,
    weight: opts.weight,
    spans: opts.spans,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };
}

/**
 * Widgets each with its own air above — the DOM's per-element margins, in order. The first
 * widget stands flush; an `above` of 0 is no spacer at all.
 */
export function ruled(pairs: [number, Widget][]): Widget {
  const out: Widget[] = [];
  for (const [above, widget] of pairs) {
    if (out.length > 0 && above > 0) out.push(spacer(above));
    out.push(widget);
  }
  return panel(out, { padding: 0, gap: 0, bg: false, stroke: false });
}

/** The DOM `.crystal::before` stone; `size` is its bounding box (the diagonal of the turned square). */
export function gem(size: number, color: number): GemWidget {
  return { kind: 'gem', size, color, x: 0, y: 0, w: 0, h: 0 };
}

/**
 * The DOM `.crystal`: the gold stone, 6px of air, the count in bold — `size` is the count's
 * font size (`.crystal-big` is 22px, the HUD's is smaller).
 */
export function crystalCount(text: string, size = 22): RowWidget {
  return row([gem(size * 0.9, 0xffd24a), label(text, { size, weight: '800', spacing: size * 0.04 })], {
    gap: 6,
    align: 'center',
  });
}

/** A proportion bar (see {@link MeterWidget}); the DOM `.cause-bar`'s 8px track unless given. */
export function meter(
  segments: { color: number; share: number }[],
  size = 8,
  fraction?: number,
): MeterWidget {
  return { kind: 'meter', segments, size, fraction, x: 0, y: 0, w: 0, h: 0 };
}

/** A tag in a colour (see {@link ChipWidget}); the DOM `.chip`'s 11px text and 2px/9px padding unless given. */
export function chip(
  text: string,
  color: number,
  opts: { size?: number; padH?: number; padV?: number; outline?: boolean } = {},
): ChipWidget {
  return {
    kind: 'chip',
    text,
    color,
    outline: opts.outline,
    size: opts.size ?? 11,
    padH: opts.padH ?? 9,
    padV: opts.padV ?? 2,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };
}

/** The DOM `.eyebrow`: 11px bold caps in the accent, tracked a third of an em. */
export function eyebrow(text: string): LabelWidget {
  return label(text, { size: 11, color: 'accent', weight: '700', spacing: 11 * 0.34, lineHeight: 1.5 });
}

/** The DOM `.screen h2`: `clamp(24px, 3.6vh, 38px)` over the viewport's height, bold and tracked. */
export function heading(text: string, viewportH: number): LabelWidget {
  const size = Math.max(24, Math.min(38, viewportH * 0.036));
  return label(text, { size, weight: '800', spacing: size * 0.08, lineHeight: 1.15 });
}

/** A sigil tile with its level badge (see {@link TileWidget}). */
export function tile(
  id: string,
  color: number,
  rarity: number,
  level: number,
  size: number,
  opts: { cross?: boolean; locked?: boolean; maxed?: boolean; onTap?: () => void } = {},
): TileWidget {
  return {
    kind: 'tile',
    id,
    color,
    rarity,
    level,
    size,
    cross: opts.cross,
    locked: opts.locked,
    maxed: opts.maxed,
    onTap: opts.onTap,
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
    variant?: 'primary' | 'ghost' | 'danger' | 'gold' | 'tab';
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
    pill?: boolean;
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
    /** The `.cost`/`.gain` chip right of a single-line label (see {@link ButtonWidget.chip}). */
    chip?: ButtonChip;
    /** A single-line `.btn`'s vertical padding (see {@link ButtonWidget.padV}). */
    padV?: number;
    /** A fixed width (see {@link ButtonWidget.width}). */
    width?: number;
    /** A finished face (see {@link ButtonWidget.box}). */
    box?: BoxStyle;
    /** A finished label colour (see {@link ButtonWidget.textOverride}). */
    textOverride?: string;
    /** The chip's gap (see {@link ButtonWidget.chipGap}). */
    chipGap?: number;
    /** A disabled button's opacity (see {@link ButtonWidget.disabledOpacity}). */
    disabledOpacity?: number;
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
    pill: opts.pill,
    stretch: opts.stretch ?? false,
    size,
    strokeOverride: opts.strokeOverride,
    fillOverride: opts.fillOverride,
    textColor: opts.textColor,
    subColor: opts.subColor,
    subSpacing: opts.subSpacing,
    letterSpacing: opts.letterSpacing,
    paddingV: opts.paddingV,
    chip: opts.chip,
    padV: opts.padV,
    width: opts.width,
    box: opts.box,
    textOverride: opts.textOverride,
    chipGap: opts.chipGap,
    disabledOpacity: opts.disabledOpacity,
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

/**
 * The `tab` variant's metrics, the DOM `.tab`: 0.1em of tracking after every glyph (CSS counts the
 * last one too), lines at the body's 1.35 ratio, 8px paddings and the 2px border-bottom.
 */
const TAB_SPACING = 1.4;
const TAB_LINE = 1.35;
const TAB_PAD = 8;
const TAB_BORDER = 2;

/** The pill a badge draws as: [width, height] at its own font size, with its 9px side padding. */
function badgeBox(text: string, m: TextMeasurer): { w: number; h: number } {
  return { w: m.measure(text, 11) + 18 + 2, h: 11 * 1.5 + 4 + 2 };
}

/** Vertical breathing room; `flex` makes it a flexible gap (a row's width, a floored panel's height). */
export function spacer(h: number, opts: { flex?: boolean } = {}): SpacerWidget {
  return { kind: 'spacer', x: 0, y: 0, w: 0, h, flex: opts.flex };
}

/** A faint hairline across the offered width; 1px tall. `dash`/`gap` step a dashed rule. */
export function rule(color: number, dashed = true, dash = 4, gap = 4, alpha?: number): RuleWidget {
  return { kind: 'rule', color, dashed, dash, gap, alpha, x: 0, y: 0, w: 0, h: 1 };
}

/** The DOM slider's 16px thumb radius. */
const SLIDER_THUMB = 8;

/** A range input with a 140px track unless given (see {@link SliderWidget}). */
export function slider(
  id: string,
  value: number,
  onInput: (value: number) => void,
  size = 140,
): SliderWidget {
  return { kind: 'slider', id, value, size, onInput, x: 0, y: 0, w: 0, h: 0 };
}

/** A stroked glyph from unit-box points (see {@link MarkWidget}). */
export function mark(size: number, points: [number, number][], color: number, width: number): MarkWidget {
  return { kind: 'mark', size, points, color, width, x: 0, y: 0, w: 0, h: 0 };
}

/** A select's chevron: the UA's light V, 12px wide. */
export function chevron(): MarkWidget {
  return mark(
    12,
    [
      [0.5, 0.78],
      [0.08, 0.3],
      [0.92, 0.3],
    ],
    0xdde4f2,
    1.6,
  );
}

/** The DOM `.setting`'s 22px checkbox (see {@link CheckboxWidget}). */
export function checkbox(checked: boolean, onTap: () => void): CheckboxWidget {
  return { kind: 'checkbox', checked, onTap, x: 0, y: 0, w: 0, h: 0 };
}

export function scroll(child: Widget, viewportH: number, offset = 0, centre = false): ScrollWidget {
  return { kind: 'scroll', child, viewportH, contentH: 0, offset, centre, x: 0, y: 0, w: 0, h: 0 };
}

/** The horizontal form (see {@link ScrollWidget.axis}): a row of tiles that runs past its viewport. */
export function hscroll(child: RowWidget, viewportH: number, offset = 0): ScrollWidget {
  return { kind: 'scroll', child, axis: 'x', viewportH, contentH: viewportH, offset, x: 0, y: 0, w: 0, h: 0 };
}

// ───────────────────────────── layout ─────────────────────────────

const LABEL_LINE = 1.35; // label height as a multiple of its size

/**
 * The DOM `.btn`'s line box as a multiple of its font size (`line-height: normal` on the game's
 * stack): 15px reads 20–21px, 13px about 18px. Shared by the layout and the draw so a label sits
 * exactly where its box was measured.
 */
export const BTN_LINE = 1.4;
/** The `.btn`'s font weight. */
const BTN_WEIGHT = '800';
/** The `.btn`'s gap between its label and its chip. */
const BTN_GAP = 10;
/** The `.cost`/`.gain` chip: 12px text with 9px side padding, a 2px vertical padding. */
const CHIP_SIZE = 12;
const CHIP_PAD_H = 9;
const CHIP_PAD_V = 2;
/** The `.btn` clip-path's cut corners, and the corners of the DOM `.dialog`. */
const BTN_BEVEL = 10;
const DIALOG_BEVEL = 20;

/** The `.tab`'s label lines: its text wrapped to the width left inside the paddings. */
function tabLines(w: ButtonWidget, m: TextMeasurer): string[] {
  // A line of n glyphs spans n-1 tracked gaps; one spacing held back keeps the last glyph inside.
  return wrapText(w.text, w.size, Math.max(1, w.w - w.paddingH * 2 - TAB_SPACING), m);
}

/**
 * The width a button claims inside a row: its caller's fixed width, a share of the leftover when
 * stretched, its natural width otherwise — which for a tab is the DOM button's own box, tracking
 * after the last glyph included.
 */
function buttonAutoWidth(w: ButtonWidget, m: TextMeasurer): number {
  if (w.width !== undefined) return w.width;
  // A stretched button in a row shares the space instead of sizing to content.
  if (w.stretch) return -1; // stretch marker: resolved in the second pass
  if (w.variant === 'tab') {
    return w.paddingH * 2 + m.measure(w.text, w.size, '700') + Math.max(0, [...w.text].length) * TAB_SPACING;
  }
  // The caption line counts too: a two-line chip sized to its title alone would wrap the
  // caption into a column.
  return buttonContentWidth(w, m);
}

/** A tracked run's width: its glyphs plus the tracking between them. */
function trackedWidth(text: string, size: number, spacing: number, m: TextMeasurer, weight?: string): number {
  const base = m.measure(text, size, weight);
  return spacing > 0 ? base + spacing * Math.max(0, Array.from(text).length - 1) : base;
}

/** The chip a `.btn` draws beside its label: [width, height] at its own font size. */
function chipBox(text: string, m: TextMeasurer): { w: number; h: number } {
  return { w: m.measure(text, CHIP_SIZE, '800') + CHIP_PAD_H * 2, h: CHIP_SIZE * BTN_LINE + CHIP_PAD_V * 2 };
}

/** The width a button needs for its content: its widest line plus the trailing note or badge. */
function buttonContentWidth(w: ButtonWidget, m: TextMeasurer): number {
  const textW = buttonTextWidth(w, m);
  const subW = w.sub !== undefined ? trackedWidth(w.sub, w.subSize, w.subSpacing ?? 0, m) : 0;
  const trailingW = w.trailing !== undefined ? m.measure(w.trailing, w.trailingSize) + w.paddingH * 0.7 : 0;
  const badgeW = w.badge !== undefined ? badgeBox(w.badge, m).w + 18 : 0;
  const chipW = w.chip ? (w.chipGap ?? BTN_GAP) + chipBox(w.chip.text, m).w : 0;
  return (
    Math.max(textW, subW) +
    w.paddingH * 2 +
    trailingW +
    badgeW +
    chipW +
    (w.index !== undefined ? INDEX_COL + INDEX_GAP : 0)
  );
}

function autoWidth(w: Widget, width: number, m: TextMeasurer): number {
  // A tracked label is drawn glyph by glyph, so its frame must cover the tracking too.
  if (w.kind === 'label') return trackedWidth(w.text, w.size, w.spacing ?? 0, m);
  // A paragraph's own width is its unwrapped line: inside a fit panel it keeps that until a cap
  // or the offer makes it wrap (a flex item's max-content basis).
  if (w.kind === 'paragraph') return Math.min(width, m.measure(w.text, w.size, w.weight));
  if (w.kind === 'chip') return trackedWidth(w.text, w.size, w.size * 0.08, m, '700') + w.padH * 2 + 2;
  if (w.kind === 'sigil' || w.kind === 'gem' || w.kind === 'tile' || w.kind === 'slider') return w.size;
  if (w.kind === 'checkbox') return 22;
  if (w.kind === 'mark') return w.size;
  if (w.kind === 'portrait') return w.boxW;
  if (w.kind === 'button') return buttonAutoWidth(w, m);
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
  if (w.kind === 'meter') return -1; // a bar fills what its row leaves
  if (w.kind === 'panel' && w.stretch) return -1; // share the leftover, like a stretched button
  if (w.kind === 'panel' && w.fit) {
    // A fit panel sizes to its widest child (a small sigil tile), not to the whole line.
    let maxChild = 0;
    const inset = (w.paddingLeft ?? w.paddingX ?? w.padding) + (w.paddingRight ?? w.paddingX ?? w.padding);
    for (const child of w.children) {
      const cw = autoWidth(child, Math.max(0, width - inset), m);
      maxChild = Math.max(maxChild, cw === -1 ? 0 : cw);
    }
    return Math.min(width, w.maxWidth ?? width, Math.max(w.minWidth ?? 0, maxChild + inset));
  }
  return width;
}

/** How far a text child's baseline sits below its frame's top (glyphs are drawn from the em box's top). */
const TEXT_ASCENT = 0.84;

/** The row's `baseline` alignment: the line's first text child sets the baseline, the others drop to it. */
function baselineY(child: Widget, siblings: Widget[], top: number): number {
  const isText = (one: Widget | undefined): one is LabelWidget | ParagraphWidget =>
    one !== undefined && (one.kind === 'label' || one.kind === 'paragraph');
  if (!isText(child)) return top;
  const ref = siblings.find(isText);
  return ref ? ref.y + (ref.size - child.size) * TEXT_ASCENT : top;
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
      const padLeft = w.paddingLeft ?? w.paddingX ?? w.padding;
      const padRight = w.paddingRight ?? w.paddingX ?? w.padding;
      const padTop = w.paddingTop ?? w.paddingY ?? w.padding;
      const padBottom = w.paddingBottom ?? w.paddingY ?? w.padding;
      const innerX = x + padLeft;
      const innerW = width - padLeft - padRight + (w.bleed ?? 0);
      // A flexible gap starts every pass at nothing, so a relayout at another width re-splits
      // the leftover rather than keeping the last pass's share.
      const flexes = w.children.filter((c) => c.kind === 'spacer' && c.flex) as SpacerWidget[];
      for (const gap of flexes) gap.h = 0;
      let cy = y + padTop;
      for (let i = 0; i < w.children.length; i++) {
        const child = w.children[i] as Widget;
        const h = layoutWidget(child, innerX, cy, innerW, m);
        // A centring card centres whatever sized itself to its content (a sigil, a caption), the
        // way the desktop DOM `.card` centres its column; full-width children stay put.
        if (w.centre === true && child.w < innerW - 0.5) child.x = innerX + (innerW - child.w) / 2;
        cy += h + (i < w.children.length - 1 ? w.gap : 0);
      }
      const contentH = cy - y + padBottom;
      const floor = w.minHeight ?? 0;
      if (flexes.length > 0 && contentH < floor) {
        // The column has room to spare (a card stretched to its row's tallest): the flexible
        // gaps take it, which is the DOM's `margin-top: auto` pinning what follows to the floor.
        for (const gap of flexes) gap.h = (floor - contentH) / flexes.length;
        cy = y + padTop;
        for (let i = 0; i < w.children.length; i++) {
          const child = w.children[i] as Widget;
          const h = layoutWidget(child, innerX, cy, innerW, m);
          if (w.centre === true && child.w < innerW - 0.5) child.x = innerX + (innerW - child.w) / 2;
          cy += h + (i < w.children.length - 1 ? w.gap : 0);
        }
      }
      w.h = Math.max(floor, cy - y + padBottom);
      // An overlay pinned `fill` takes the panel's whole box (a modal sheet over a screen); an
      // anchored one takes its natural width, then sits in the panel's corner; an unanchored one
      // keeps the frame its owner gave it.
      if (w.overlay && w.overlayAnchor === 'fill' && w.overlay.kind === 'panel') {
        w.overlay.minHeight = w.h;
        layoutWidget(w.overlay, x, y, w.w, m);
      } else if (w.overlay && w.overlayAnchor) {
        const inset = w.overlayInset ?? 0;
        const ow = autoWidth(w.overlay, innerW, m);
        const right = w.overlayAnchor === 'top-right' || w.overlayAnchor === 'bottom-right';
        const bottom = w.overlayAnchor === 'bottom-right' || w.overlayAnchor === 'bottom-left';
        const ox = right ? x + w.w - inset - ow : x + inset;
        const oh = layoutWidget(w.overlay, ox, y + inset, ow, m);
        if (bottom) layoutWidget(w.overlay, ox, y + w.h - inset - oh, ow, m);
      }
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
        const lineGap = w.rowGap ?? w.gap;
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
              w.align === 'baseline'
                ? baselineY(
                    child,
                    line.map((i) => w.children[i] as Widget),
                    cursorY,
                  )
                : w.align === 'start'
                  ? cursorY
                  : w.align === 'end'
                    ? cursorY + lineH - child.h
                    : cursorY + (lineH - child.h) / 2;
            if (child.y !== aligned) layoutWidget(child, cx, aligned, widths[i] as number, m);
            lineH = Math.max(lineH, aligned - cursorY + child.h);
            cx += (widths[i] as number) + w.gap;
          }
          cursorY += lineH + lineGap;
          height += lineH + lineGap;
        }
        w.w = width;
        w.h = Math.max(0, height - lineGap);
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
          w.align === 'baseline'
            ? baselineY(child, w.children, y)
            : w.align === 'start'
              ? y
              : w.align === 'end'
                ? y + height - child.h
                : y + (height - child.h) / 2;
        if (child.y !== aligned) layoutWidget(child, slots[i] as number, aligned, widths[i] as number, m);
        height = Math.max(height, aligned - y + child.h);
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
      w.h = paragraphLines(w, width, m).length * w.size * w.lineHeight;
      return w.h;
    }
    case 'button': {
      if (!w.stretch) w.w = buttonAutoWidth(w, m) as number;
      // The DOM `.tab`: its label's lines between two 8px paddings, the 2px border under them
      // (`padV` overrides the padding — the phone codex tabs' 7px).
      if (w.variant === 'tab') {
        w.h = tabLines(w, m).length * w.size * TAB_LINE + (w.padV ?? TAB_PAD) * 2 + TAB_BORDER;
        return w.h;
      }
      // A single-line `.btn` is its line box between two paddings — the DOM's height exactly.
      if (w.padV !== undefined) {
        w.h = w.size * BTN_LINE + w.padV * 2;
        return w.h;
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
    case 'gem': {
      w.w = w.size;
      w.h = w.size;
      return w.h;
    }
    case 'tile': {
      w.w = w.size;
      w.h = w.size;
      return w.h;
    }
    case 'chip': {
      // An outlined chip's line box is the font's own (the DOM leaves `line-height` normal).
      w.w =
        trackedWidth(w.text, w.size, w.outline ? w.size * 0.22 : w.size * 0.08, m, '800') + w.padH * 2 + 2;
      w.h = (w.outline ? 15 : w.size * BTN_LINE) + w.padV * 2 + 2;
      return w.h;
    }
    case 'meter': {
      w.h = w.size;
      return w.h;
    }
    case 'slider': {
      // The hit box is taller than the 16px input: a finger has more to land on, and the row it
      // sits in is taller still.
      w.w = w.size;
      w.h = 24;
      return w.h;
    }
    case 'checkbox': {
      w.w = 22;
      w.h = 22;
      return w.h;
    }
    case 'mark': {
      w.w = w.size;
      w.h = w.size;
      return w.h;
    }
    case 'scroll': {
      w.h = w.viewportH;
      if (w.axis === 'x' && w.child.kind === 'row') {
        // The row keeps its content width (it never wraps), laid out from the scroll position.
        const inner = w.child;
        w.contentW =
          inner.children.reduce((sum, c) => sum + Math.max(0, autoWidth(c, width, m)), 0) +
          inner.gap * Math.max(0, inner.children.length - 1);
        layoutWidget(inner, x - w.offset, y, w.contentW, m);
        return w.h;
      }
      w.contentH = layoutWidget(w.child, x, y - w.offset, width, m);
      // A centred scroll stands a short child in the middle of its viewport (the DOM `.screen`'s
      // `margin: auto`); once the child outgrows the viewport it scrolls from the top as usual.
      if (w.centre && w.contentH < w.viewportH) {
        layoutWidget(w.child, x, y + (w.viewportH - w.contentH) / 2, width, m);
      }
      return w.h;
    }
  }
}

/** A laid-out stretch's width, summed character by character as the line breaker measured it. */
function richWidth(text: string, w: ParagraphWidget, weight: string | undefined, m: TextMeasurer): number {
  let sum = 0;
  for (const ch of [...text]) sum += m.measure(ch, w.size, weight);
  return sum;
}

/** The paragraph's lines: one flow across its styled spans, or the plain text. */
function paragraphLines(w: ParagraphWidget, width: number, m: TextMeasurer): RichSegment[][] {
  if (w.spans) {
    const runs: RichRun[] = w.spans.map((span) => ({ text: span.text, weight: span.weight ?? w.weight }));
    return wrapRich(runs, w.size, width, m);
  }
  return wrapText(w.text, w.size, width, m).map((text) => [{ run: 0, text }]);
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
  if (w.kind === 'tile') return typeof w.onTap === 'function';
  if (w.kind === 'checkbox') return true;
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

/**
 * A button variant's box and label colour — the DOM's three `.btn` faces. Primary is the solid
 * accent gradient with its cyan halo and dark ink; ghost the faint white glass; danger is the
 * discard red (`.btn-discard`). All three wear the `.btn` clip-path's cut corners.
 */
function buttonColors(theme: Theme, variant: ButtonWidget['variant']): { box: BoxStyle; text: string } {
  // The one face a fixed gradient draws: the colour into its light end, left to right, with
  // the colour's own halo (`0 0 26px -8px` read as blur 26 around a shape 8px in).
  const face = (color: number, light: string, glow: string): { box: BoxStyle; text: string } => ({
    box: {
      gradient: [rgba(color, 1), light],
      gradientDeg: 100,
      gradientStop: 1,
      glow,
      glowBlur: 26,
      glowInset: 8,
      bevel: BTN_BEVEL,
    },
    text: '#04060f',
  });
  switch (variant) {
    case 'primary':
      return face(theme.colors.accent, '#9ff5ff', rgba(theme.colors.accent, 0.9));
    case 'danger':
      return face(theme.colors.danger, '#ff8fa0', rgba(theme.colors.danger, 0.9));
    // The ban confirm (`.card-ban-confirm`): gold — nothing owned is lost, only crystals.
    case 'gold':
      return face(theme.colors.gold, '#ffe28a', 'rgba(255, 201, 60, 0.9)');
    default:
      return {
        box: { fill: 'rgba(255, 255, 255, 0.05)', stroke: 'rgba(255, 255, 255, 0.2)', bevel: BTN_BEVEL },
        text: colorOf(theme, 'ink'),
      };
  }
}

/** A `.btn` label's tracking: the caller's, else the DOM's 0.08em (tabs keep their own). */
function buttonTextSpacing(w: ButtonWidget): number {
  if (w.variant === 'tab') return TAB_SPACING;
  return w.letterSpacing ?? w.size * 0.08;
}

/** A single-line `.btn` label's width, measured at the weight it is drawn in. */
function buttonTextWidth(w: ButtonWidget, m: TextMeasurer): number {
  return trackedWidth(w.text, w.size, buttonTextSpacing(w), m, BTN_WEIGHT);
}

/**
 * A label's text as drawn: cut to its frame with an ellipsis when it overflows and asked to be
 * (see {@link LabelWidget.ellipsize}); whole otherwise.
 */
function ellipsized(w: LabelWidget, s: Surface): string {
  if (!w.ellipsize) return w.text;
  const width = (text: string): number => trackedWidth(text, w.size, w.spacing ?? 0, s, w.weight);
  if (width(w.text) <= w.w) return w.text;
  const chars = [...w.text];
  while (chars.length > 0 && width(chars.join('') + '…') > w.w) chars.pop();
  return chars.join('') + '…';
}

/** Paints `w` and its descendants at their laid-out frames. Run `layoutWidget` first. */
export function drawWidget(w: Widget, s: Surface, theme: Theme): void {
  switch (w.kind) {
    case 'panel': {
      // The DOM `opacity` on a whole element: the box and everything in it sit behind one veil.
      const layered = w.opacity !== undefined && w.opacity < 1 && typeof s.alpha === 'function';
      if (layered) s.alpha?.(w.opacity as number);
      if (w.box) {
        // A finished look the screen composed itself (the difficulty chip, a toggle): the DOM rule
        // had no counterpart among the presets. Held, it takes the accent frame like any panel.
        s.box(
          w.x,
          w.y,
          w.w,
          w.h,
          w.pressed === true ? { ...w.box, stroke: rgba(theme.colors.accent, 1) } : w.box,
        );
      } else if (w.card !== undefined) {
        // The DOM `.card`: a 165° gradient from the tint at 16% over navy to near-black by 56%,
        // a stroke at 55% of the tint, and the rarity light glowing out from under it (its
        // `0 0 46px -20px` read as blur 46 around a shape 20px in).
        s.box(w.x, w.y, w.w, w.h, {
          gradient: [rgba(mix(0x0c1026, w.card, 0.16), 0.975), 'rgba(6, 8, 22, 0.98)'],
          stroke: rgba(w.card, 0.55),
          strokeW: 1,
          radius: 16,
          glow: rgba(w.card, 1),
          glowBlur: 46,
          glowInset: 20,
        });
      } else if (w.dialog) {
        // The DOM `.dialog`: the 170deg navy glass, the accent hairline, its faint halo and the
        // 20px corners cut off the top-right and bottom-left by the clip-path.
        s.box(w.x, w.y, w.w, w.h, {
          gradient: ['rgba(12, 17, 40, 0.95)', 'rgba(6, 8, 22, 0.975)'],
          gradientDeg: 170,
          gradientStop: 1,
          stroke: rgba(theme.colors.line, 0.26),
          strokeW: 1,
          glow: rgba(theme.colors.accent, 0.6),
          glowBlur: 80,
          glowInset: 40,
          bevel: DIALOG_BEVEL,
          cuts: 'tr-bl',
        });
      } else if (w.bg) {
        // A held tappable panel lights the way the DOM's :hover does (the version link).
        const held = w.pressed === true && typeof w.onTap === 'function';
        s.box(w.x, w.y, w.w, w.h, {
          fill: held
            ? rgba(theme.colors.accent, 0.12)
            : (w.fillOverride ?? rgba(theme.colors.glass, theme.glassAlpha)),
          ...(w.stroke ? { stroke: w.strokeOverride ?? rgba(theme.colors.line, 0.5), strokeW: 1 } : {}),
          ...(w.pill ? { pill: true } : { radius: w.radius ?? theme.radius }),
          ...(w.bar !== undefined ? { bar: rgba(w.bar, 1) } : {}),
        });
      } else if (w.stroke) {
        s.box(w.x, w.y, w.w, w.h, {
          stroke: w.strokeOverride ?? rgba(theme.colors.line, 0.5),
          strokeW: 1,
          ...(w.pill ? { pill: true } : { radius: w.radius ?? theme.radius }),
          ...(w.bar !== undefined ? { bar: rgba(w.bar, 1) } : {}),
        });
      }
      for (const child of w.children) drawWidget(child, s, theme);
      if (w.overlay) drawWidget(w.overlay, s, theme);
      if (layered) s.alpha?.(1);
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
      s.text(ellipsized(w, s), labelX(w), w.y, {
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
      const lines = paragraphLines(w, w.w, s);
      const base = colorOf(theme, w.color, w.colorOverride);
      const lineHeight = w.size * w.lineHeight;
      let ly = w.y;
      for (const line of lines) {
        // An aligned paragraph needs its line's width before its first stretch can be placed.
        const full = line.reduce(
          (sum, seg) => sum + richWidth(seg.text, w, w.spans?.[seg.run]?.weight, s),
          0,
        );
        let lx = paragraphX(w);
        if (w.align === 'right') lx -= full;
        else if (w.align === 'center') lx -= full / 2;
        for (const seg of line) {
          const span = w.spans?.[seg.run];
          s.text(seg.text, lx, ly, {
            size: w.size,
            color: span?.colorOverride ?? base,
            align: 'left',
            alpha: w.alpha,
            weight: span?.weight ?? w.weight,
            glow: span?.glow,
            glowBlur: span?.glowBlur,
          });
          lx += richWidth(seg.text, w, span?.weight, s);
        }
        ly += lineHeight;
      }
      return;
    }
    case 'button': {
      if (w.variant === 'tab') {
        // The DOM `.tab`: bare text, centred line by line in its 8px paddings, with a 2px accent
        // underline while selected.
        const ink = w.selected ? rgba(theme.colors.accent, 1) : colorOf(theme, 'inkDim');
        const lines = tabLines(w, s);
        const lineH = w.size * TAB_LINE;
        let ly = w.y + (w.padV ?? TAB_PAD) + (lineH - w.size) / 2;
        for (const line of lines) {
          s.text(line, w.x + w.w / 2, ly, {
            size: w.size,
            color: ink,
            align: 'center',
            weight: '700',
            spacing: TAB_SPACING,
          });
          ly += lineH;
        }
        if (w.selected) {
          // A bare rule along the bottom edge; drawn as a flat box.
          s.box(w.x, w.y + w.h - TAB_BORDER, w.w, TAB_BORDER, { fill: rgba(theme.colors.accent, 1) });
        }
        return;
      }
      // A disabled button is the whole face at the DOM `:disabled` opacity — chip and label too
      // where the surface can veil them; else the label alone dims.
      const dim = w.disabled ? (w.disabledOpacity ?? 0.38) : 1;
      const layered = dim < 1 && typeof s.alpha === 'function';
      if (layered) s.alpha?.(dim);
      const alpha = dim < 1 && !layered ? dim : 1;
      // The variant's face, in the shape the caller asked for: the menu entry's chamfer, or a
      // round pill (the draft's ban tag), else the `.btn` clip-path the face came with.
      const colors = buttonColors(theme, w.variant);
      const shape: Partial<BoxStyle> = w.chamfer
        ? { chamfer: 12, bevel: undefined }
        : w.pill
          ? { pill: true, bevel: undefined }
          : {};
      // A finished box of the caller's (the DOM's gold outline pills) stands in for the face.
      const box: BoxStyle = w.box
        ? { ...w.box }
        : {
            ...colors.box,
            ...(w.fillOverride !== undefined ? { fill: w.fillOverride, gradient: undefined } : {}),
            ...(w.strokeOverride !== undefined ? { stroke: w.strokeOverride } : {}),
            ...shape,
          };
      // Pressed is the DOM hover under the finger — the preset faces only, since the DOM's own
      // outline pills have no hover rule: the accent frame and its tint.
      const pressed = w.pressed === true && w.box === undefined;
      if (pressed) {
        box.fill = rgba(theme.colors.accent, 0.12);
        box.gradient = undefined;
        box.stroke = rgba(theme.colors.accent, 1);
      }
      s.box(w.x, w.y, w.w, w.h, box);
      const ink = w.textOverride ?? (w.textColor !== undefined ? colorOf(theme, w.textColor) : colors.text);
      const spacing = buttonTextSpacing(w);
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
      } else if (w.stretch && w.index === undefined) {
        // A stretched button is a flex row's share: its label sits in the middle.
        s.text(w.text, w.x + w.w / 2, w.y + (w.h - w.size) / 2, {
          size: w.size,
          color: ink,
          align: 'center',
          alpha,
          weight: BTN_WEIGHT,
          spacing,
        });
      } else {
        // Content-sized: the label starts at the padding, where an inline-flex `.btn` puts it —
        // and so does an indexed entry whose caption the host dropped: its label stays in the
        // column the captioned one fills, in the captioned one's 700.
        s.text(w.text, labelX, w.y + (w.h - w.size) / 2, {
          size: w.size,
          color: ink,
          alpha,
          weight: w.index !== undefined ? '700' : BTN_WEIGHT,
          spacing,
        });
      }
      if (w.chip) {
        // The `.cost`/`.gain` chip: a dark pill 10px after the label, its number in the label's colour.
        const cb = chipBox(w.chip.text, s);
        const cx = labelX + buttonTextWidth(w, s) + (w.chipGap ?? BTN_GAP);
        const cy = w.y + (w.h - cb.h) / 2;
        s.box(cx, cy, cb.w, cb.h, { fill: 'rgba(0, 0, 0, 0.22)', pill: true });
        s.text(w.chip.text, cx + CHIP_PAD_H, cy + (cb.h - CHIP_SIZE) / 2, {
          size: CHIP_SIZE,
          color: w.chip.colorOverride ?? ink,
          alpha,
          weight: BTN_WEIGHT,
          spacing: CHIP_SIZE * 0.04,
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
      if (layered) s.alpha?.(1);
      return;
    }
    case 'gem': {
      // The stone: a square turned 45° (its side is the bounding box over √2), the inset white
      // ring and the gold halo.
      s.diamond?.(w.x + w.w / 2, w.y + w.h / 2, w.size * Math.SQRT1_2, {
        fill: rgba(w.color, 1),
        stroke: 'rgba(255, 255, 255, 0.75)',
        strokeW: 1.5,
        glow: rgba(w.color, 1),
        glowBlur: 8,
      });
      return;
    }
    case 'chip': {
      // The outlined form tracks its letters wide and centres its line in the box.
      s.box(
        w.x,
        w.y,
        w.w,
        w.h,
        w.outline
          ? { stroke: rgba(w.color, 1), strokeW: 1 }
          : { fill: rgba(w.color, 0.11), stroke: rgba(w.color, 0.6), strokeW: 1, pill: true },
      );
      s.text(w.text, w.x + w.padH + 1, w.y + (w.outline ? (w.h - w.size * 1.5) / 2 : 1 + w.padV), {
        size: w.size,
        color: rgba(w.color, 1),
        weight: w.outline ? '800' : '700',
        spacing: w.outline ? w.size * 0.22 : w.size * 0.08,
      });
      return;
    }
    case 'meter': {
      if (w.fraction !== undefined) {
        // A progress bar: the faint track, the first segment's colour as far as the fraction says.
        const share = Math.max(0, Math.min(1, w.fraction));
        const first = w.segments[0];
        s.box(w.x, w.y, w.w, w.h, { fill: 'rgba(255, 255, 255, 0.08)', radius: w.h / 2 });
        if (first && share > 0) {
          s.box(w.x, w.y, Math.max(w.h, w.w * share), w.h, { fill: rgba(first.color, 1), radius: w.h / 2 });
        }
        return;
      }
      const total = w.segments.reduce((sum, seg) => sum + Math.max(0, seg.share), 0);
      // The track is the pill the stretches are clipped to, so a full-width one keeps the round end.
      s.box(w.x, w.y, w.w, w.h, { fill: 'rgba(255, 255, 255, 0.06)', radius: w.h / 2 });
      s.clip(w.x, w.y, w.w, w.h, () => {
        let cx = w.x;
        for (const seg of w.segments) {
          const sw = total > 0 ? (w.w * Math.max(0, seg.share)) / total : 0;
          if (sw > 0) s.box(cx, w.y, sw, w.h, { fill: rgba(seg.color, 1) });
          cx += sw;
        }
      });
      return;
    }
    case 'tile': {
      // A held tile lights the way a hovered one does: its own colour on the border.
      s.box(w.x, w.y, w.w, w.h, {
        fill: 'rgba(255, 255, 255, 0.035)',
        stroke: w.pressed ? rgba(w.color, 1) : rgba(w.rarity, 0.5),
        strokeW: 1,
        radius: 8,
      });
      // The mark inside the 3px padding and the 1px border, its drop light at 6px.
      const inset = 4;
      const side = w.w - inset * 2;
      s.image?.(
        sigilCanvas(w.id, w.color).canvas,
        w.x + inset,
        w.y + inset,
        side,
        side,
        rgba(w.color, 0.75),
        6,
      );
      if (w.locked) {
        // A locked tile's mark sits at 35% under grey: dimmed here, then the padlock over it.
        s.box(w.x + inset, w.y + inset, side, side, { fill: 'rgba(9, 13, 30, 0.62)' });
        const gold = rgba(theme.colors.gold, 1);
        s.box(w.x + w.w / 2 - 3.5, w.y + w.h / 2 - 9, 7, 8, { stroke: gold, strokeW: 1.5, radius: 4 });
        s.box(w.x + w.w / 2 - 6.5, w.y + w.h / 2 - 4, 13, 9, {
          fill: 'rgba(6, 9, 24, 0.9)',
          stroke: gold,
          strokeW: 1.5,
          radius: 2,
        });
      }
      if (w.cross) {
        // The removal cross: a small dark disc off the top-right corner with an × in it.
        s.box(w.x + w.w - 16, w.y + 2, 14, 14, {
          fill: 'rgba(6, 9, 24, 0.9)',
          stroke: 'rgba(255, 255, 255, 0.38)',
          strokeW: 1,
          pill: true,
        });
        s.text('×', w.x + w.w - 9, w.y + 2.5, {
          size: 11,
          color: rgba(theme.colors.ink, 1),
          align: 'center',
          weight: '700',
        });
      }
      // The level badge hangs off the bottom-right corner, in the rarity's colour.
      const bw = Math.max(17, s.measure(String(w.level), 10, '800') + 8);
      s.box(w.x + w.w - bw + 5, w.y + w.h - 17 + 5, bw, 17, {
        fill: rgba(w.rarity, 1),
        pill: true,
        ...(w.maxed ? { glow: '#fff', glowBlur: 2 } : {}),
      });
      s.text(String(w.level), w.x + w.w - bw / 2 + 5, w.y + w.h - 17 + 5 + (17 - 10) / 2, {
        size: 10,
        color: '#05060f',
        align: 'center',
        weight: '800',
      });
      return;
    }
    case 'slider': {
      const accent = rgba(theme.colors.accent, 1);
      const cy = w.y + w.h / 2;
      const travel = Math.max(0, w.w - SLIDER_THUMB * 2);
      const tx = w.x + SLIDER_THUMB + travel * Math.max(0, Math.min(1, w.value));
      const trackY = cy - 2.5;
      // The UA track under `accent-color`: grey behind the thumb, the accent before it. The
      // filled stretch is clipped to the pill so its right end stays under the thumb.
      s.box(w.x, trackY, w.w, 5, { fill: '#3b3b3b', radius: 2.5 });
      s.clip(w.x, trackY, w.w, 5, () => s.box(w.x, trackY, tx - w.x, 5, { fill: accent }));
      s.box(tx - SLIDER_THUMB, cy - SLIDER_THUMB, SLIDER_THUMB * 2, SLIDER_THUMB * 2, {
        fill: accent,
        pill: true,
      });
      return;
    }
    case 'checkbox': {
      if (!w.checked) {
        // Unticked: the UA's grey outline.
        s.box(w.x, w.y, 22, 22, { stroke: 'rgba(255, 255, 255, 0.45)', strokeW: 1.5, radius: 3 });
        return;
      }
      s.box(w.x, w.y, 22, 22, { fill: rgba(theme.colors.accent, 1), radius: 3 });
      // The tick: the UA draws it a flat dark grey over the accent.
      s.stroke?.(
        [
          [w.x + 5, w.y + 11.5],
          [w.x + 9.5, w.y + 16],
          [w.x + 17, w.y + 7],
        ],
        { color: '#3b3736', width: 2.6 },
      );
      return;
    }
    case 'mark': {
      s.stroke?.(
        w.points.map(([px, py]) => [w.x + px * w.w, w.y + py * w.h] as [number, number]),
        { color: rgba(w.color, 1), width: w.width },
      );
      return;
    }
    case 'spacer':
      return;
    case 'rule': {
      // A faint hairline: dashed in 4-on/4-off steps when asked, else solid.
      const y = w.y + 0.5;
      const color = rgba(w.color, w.alpha ?? (w.dashed ? 0.1 : 0.16));
      if (!w.dashed) {
        s.box(w.x, y, w.w, 1, { fill: color });
        return;
      }
      for (let x = w.x; x < w.x + w.w; x += w.dash + w.gap) {
        s.box(x, y, Math.min(w.dash, w.x + w.w - x), 1, { fill: color });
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
