/**
 * The canvas UI kit: line breaking, layout, hit testing and draw calls — all pure, driven by an
 * injected measurer (half-em per character) so tests are deterministic without a canvas.
 */
import { describe, expect, it } from 'vitest';
import { CanvasUi } from '../src/ui/canvas/root';
import { DEFAULT_THEME } from '../src/ui/canvas/theme';
import { CanvasSurface } from '../src/ui/canvas/surface';
import { uniformMeasurer, wrapText } from '../src/ui/canvas/text';
import {
  BUTTON_MIN_H,
  button,
  drawWidget,
  hitTest,
  label,
  layoutWidget,
  panel,
  paragraph,
  row,
  scroll,
  spacer,
  type ButtonWidget,
  type Widget,
} from '../src/ui/canvas/widgets';

const m = uniformMeasurer(0.5); // every character costs half its em

describe('wrapText', () => {
  it('breaks CJK text at any character', () => {
    // 10 px per character at size 20; a 100 px line holds exactly ten.
    const lines = wrapText('碎界是一款把砖块打成碎片的弹球游戏', 20, 100, m);
    expect(lines[0]).toHaveLength(10);
    expect(lines.join('')).toBe('碎界是一款把砖块打成碎片的弹球游戏');
    for (const line of lines) expect(m.measure(line, 20)).toBeLessThanOrEqual(101);
  });

  it('breaks Latin text at spaces, never inside words', () => {
    expect(wrapText('aaa bbb ccc', 10, 40, m)).toEqual(['aaa bbb', 'ccc']);
    expect(wrapText('aaa bbb ccc', 10, 20, m)).toEqual(['aaa', 'bbb', 'ccc']);
  });

  it('keeps CJK breaks tight while Latin words stay whole in mixed text', () => {
    const lines = wrapText('中文 abc 中文', 10, 40, m);
    // '中文 abc 中' is exactly 9 characters = 40 px, so the line fills up and breaks after the
    // ideograph; the Latin word 'abc' was never split.
    expect(lines[0]).toBe('中文 abc 中');
    expect(lines).toHaveLength(2);
    expect(lines.join('')).toBe('中文 abc 中文');
    for (const line of lines) expect(m.measure(line, 10)).toBeLessThanOrEqual(41);
  });

  it('hard-splits a run that cannot fit a line at all', () => {
    expect(wrapText('aaaaaaaa', 10, 20, m)).toEqual(['aaaa', 'aaaa']);
  });

  it('returns one empty line for empty input', () => {
    expect(wrapText('', 10, 100, m)).toEqual(['']);
  });
});

describe('layoutWidget', () => {
  it('stacks panel children with padding and gap', () => {
    const tree = panel([label('A', { size: 10 }), label('B', { size: 10 })], { padding: 14, gap: 8 });
    const h = layoutWidget(tree, 0, 0, 100, m);
    // 14 + 13.5 + 8 + 13.5 + 14
    expect(h).toBeCloseTo(63);
    const [a, b] = tree.children;
    expect(a?.y).toBe(14);
    expect(b?.y).toBeCloseTo(35.5);
    // Children span the panel's inner width, not the full offer.
    expect(a?.x).toBe(14);
    expect(a?.w).toBe(72);
  });

  it('gives buttons the touch-target floor and label-derived width', () => {
    const b = button('开始', () => undefined, { size: 16 });
    const h = layoutWidget(b, 0, 0, 200, m);
    expect(b.h).toBe(BUTTON_MIN_H); // 16 * 2.2 = 35.2 < 44
    // The label's glyphs, the `.btn`'s 0.08em tracking between them, and the 18px side padding.
    expect(b.w).toBeCloseTo(2 * 16 * 0.5 + 16 * 0.08 + 36);
    expect(h).toBe(BUTTON_MIN_H);
  });

  it('sizes a paragraph from its wrapped line count', () => {
    const p = paragraph('碎界碎界碎界碎界碎界碎界', { size: 10, lineHeight: 2 });
    const h = layoutWidget(p, 0, 0, 50, m); // 5 px per character → ten per line → two lines
    expect(h).toBeCloseTo(2 * 10 * 2);
  });

  it('places row children left to right, centred vertically and horizontally', () => {
    const left = button('L', () => undefined, { size: 10 }); // 5 + 36 = 41 wide, 44 tall
    const right = label('R', { size: 10 }); // 5 wide, 13.5 tall
    const r = row([left, right], { gap: 10, align: 'center' });
    layoutWidget(r, 0, 0, 200, m);
    expect(left.x).toBe((200 - 56) / 2); // total = 41 + 10 + 5 = 56
    expect(right.x).toBe(left.x! + left.w + 10);
    expect(right.y).toBe((44 - 13.5) / 2);
    expect(left.y).toBe(0);
  });

  it('lays scroll children at the offset and reports the content height', () => {
    const inner = panel([label('A', { size: 10 }), label('B', { size: 10 }), label('C', { size: 10 })], {
      padding: 14,
      gap: 8,
    });
    const sc = scroll(inner, 50, 20);
    const h = layoutWidget(sc, 0, 0, 100, m);
    expect(h).toBe(50);
    expect(sc.contentH).toBeCloseTo(14 * 2 + 13.5 * 3 + 8 * 2);
    expect(inner.y).toBe(-20);
  });
});

describe('hitTest', () => {
  function tree(): { root: Widget; b: ButtonWidget } {
    const b = button('打', () => undefined, { size: 10, paddingH: 10 }); // 15 wide, 44 tall
    const root = panel([label('标题', { size: 20 }), row([b], { gap: 0 })], { padding: 10, gap: 10 });
    layoutWidget(root, 0, 0, 100, m);
    return { root, b };
  }

  it('returns the deepest widget under the point', () => {
    const { root, b } = tree();
    // Row starts at y = 10 + 27 + 10 = 47; the button is its only, centred child.
    expect(hitTest(root, b.x + 1, b.y + 1)).toBe(b);
    // Inside the panel but on nothing tappable (a caption, a gap): nothing to press. A press
    // there must not fire, and must not be swallowed by the label either.
    expect(hitTest(root, 50, 44)).toBeNull();
    expect(hitTest(root, 15, 15)).toBeNull(); // on the title label
    // Outside everything.
    expect(hitTest(root, 500, 500)).toBeNull();
  });

  it('bubbles a press on a card caption to the tappable card', () => {
    let fired = 0;
    const card = panel([label('卡片标题', { size: 14 })], {
      padding: 10,
      card: 0x27e0ff,
      onTap: () => fired++,
    });
    const root = panel([card], { padding: 0, bg: false, stroke: false });
    layoutWidget(root, 0, 0, 200, m);
    // The label is a leaf without its own action: the card answers for it.
    expect(hitTest(root, card.x + 12, card.y + 12)?.kind).toBe('panel');
    // A card without onTap stays inert.
    const plain = panel([label('x', { size: 14 })], { padding: 10 });
    layoutWidget(plain, 0, 0, 200, m);
    expect(hitTest(plain, plain.x + 12, plain.y + 12)).toBeNull();
    // And the gesture layer fires the card from anywhere on it.
    const ui = new CanvasUi({
      surface: {
        width: 200,
        height: 200,
        clear: () => undefined,
        box: () => undefined,
        clip: (_x: number, _y: number, _w: number, _h: number, draw: () => void) => draw(),
        text: () => undefined,
        measure: (str: string, size: number) => m.measure(str, size),
      },
      theme: DEFAULT_THEME,
    });
    ui.setTree(root);
    ui.pointerDown(card.x + 12, card.y + 12);
    ui.pointerUp(card.x + 12, card.y + 12);
    expect(fired).toBe(1);
  });

  it('answers for a scroll viewport and maps its offset', () => {
    const inner = panel([button('远处的按钮', () => undefined, { size: 10, paddingH: 10 })], { padding: 10 });
    const sc = scroll(inner, 40, 10);
    layoutWidget(sc, 0, 0, 100, m);
    const b = inner.children[0] as ButtonWidget;
    // offset 10 lifts the child panel to y=-10, so the button's frame sits at y=0: still inside
    // the 40 px viewport, and hit exactly where it draws.
    expect(b.y).toBe(0);
    expect(hitTest(sc, b.x + 1, b.y + 1)).toBe(b);
    expect(hitTest(sc, 50, 500)).toBeNull(); // below the viewport
  });

  it('carries the body scroller across a same-tab redraw', () => {
    // The shop page's shape: a centring page scroller around the box, the shelf's own scroller
    // nested inside it. 200 px of cards in a 40 px viewport leaves 160 to travel.
    const makeTree = (): { page: Widget; body: ReturnType<typeof scroll> } => {
      const body = scroll(panel([spacer(100), spacer(100)], { padding: 0, gap: 0 }), 40);
      const page = scroll(panel([body], { padding: 0, bg: false, stroke: false }), 200, 0, true);
      return { page, body };
    };
    const ui = new CanvasUi({
      surface: {
        width: 100,
        height: 200,
        clear: () => undefined,
        box: () => undefined,
        clip: (_x: number, _y: number, _w: number, _h: number, draw: () => void) => draw(),
        text: () => undefined,
        measure: (str: string, size: number) => m.measure(str, size),
      },
      theme: DEFAULT_THEME,
    });
    const first = makeTree();
    ui.setTree(first.page);
    // Drag the shelf up 30 px: the mark reads the body scroller, not the still-settled page one.
    ui.pointerDown(first.body.x + 5, first.body.y + 5);
    ui.pointerMove(first.body.x + 5, first.body.y - 25);
    ui.pointerUp(first.body.x + 5, first.body.y - 25);
    expect(ui.scrollMark()).toBe(30);
    // The redraw starts from the top (setTree hands over a fresh tree); restoring puts the shelf
    // back where it was, and a mark past the end clamps to the new content's limit.
    const mark = ui.scrollMark();
    ui.setTree(makeTree().page);
    expect(ui.scrollMark()).toBe(0);
    ui.restoreScrollMark(mark);
    expect(ui.scrollMark()).toBe(30);
    ui.restoreScrollMark(500);
    expect(ui.scrollMark()).toBe(160);
  });
});

describe('drawWidget', () => {
  /** A recording surface: enough of CanvasSurface to check what the tree paints. */
  class FakeSurface {
    boxes: { x: number; y: number; w: number; h: number; fill?: string; stroke?: string }[] = [];
    texts: { str: string; x: number; y: number; alpha: number }[] = [];
    clips: { x: number; y: number; w: number; h: number }[] = [];
    surface = {
      width: 400,
      height: 800,
      clear: (): void => undefined,
      box: (x: number, y: number, w: number, h: number, style: { fill?: string; stroke?: string }): void => {
        this.boxes.push({ x, y, w, h, fill: style.fill, stroke: style.stroke });
      },
      clip: (x: number, y: number, w: number, h: number, draw: () => void): void => {
        this.clips.push({ x, y, w, h });
        draw();
      },
      text: (str: string, x: number, y: number, style: { size: number; alpha?: number }): void => {
        this.texts.push({ str, x, y, alpha: style.alpha ?? 1 });
      },
      measure: (str: string, size: number): number => m.measure(str, size),
    };
  }

  it('paints a button as box plus its label at the padding, dimmed when disabled', () => {
    const f = new FakeSurface();
    const theme = DEFAULT_THEME;
    const enabled = button('开始', () => undefined, { size: 10, paddingH: 10 });
    layoutWidget(enabled, 0, 0, 100, m);
    drawWidget(enabled, f.surface, theme);
    expect(f.boxes).toHaveLength(1);
    // A content-sized `.btn` is an inline-flex row: the label starts at the padding, not centred.
    expect(f.texts).toEqual([{ str: '开始', x: 10, y: (44 - 10) / 2, alpha: 1 }]);

    const disabled = button('开始', () => undefined, { disabled: true, size: 10, paddingH: 10 });
    layoutWidget(disabled, 0, 0, 100, m);
    const f2 = new FakeSurface();
    drawWidget(disabled, f2.surface, theme);
    expect(f2.texts[0]?.alpha).toBe(0.38); // the DOM `.btn:disabled` opacity
  });

  it('clips scroll contents to the viewport', () => {
    const f = new FakeSurface();
    const sc = scroll(label('内容', { size: 10 }), 40);
    layoutWidget(sc, 0, 0, 100, m);
    drawWidget(sc, f.surface, DEFAULT_THEME);
    expect(f.clips).toEqual([{ x: 0, y: 0, w: 100, h: 40 }]);
    expect(f.texts).toHaveLength(1);
  });
});

describe('CanvasSurface.text', () => {
  it('configures font, alignment and alpha on the context', () => {
    const calls: { font?: string; align?: string; baseline?: string; alpha?: number }[] = [];
    const ctx = {
      set font(value: string) {
        calls.push({ font: value });
      },
      set textAlign(value: CanvasTextAlign) {
        calls[calls.length - 1]!.align = value;
      },
      set textBaseline(value: CanvasTextBaseline) {
        calls[calls.length - 1]!.baseline = value;
      },
      set globalAlpha(value: number) {
        calls[calls.length - 1]!.alpha = value;
      },
      set fillStyle(_value: string) {
        // not asserted
      },
      fillText: (): void => undefined,
      measureText: (): TextMetrics => ({ width: 42 }) as TextMetrics,
    } as unknown as CanvasRenderingContext2D;
    const s = new CanvasSurface(ctx, 400, 800, 'TestFont');
    s.text('你好', 10, 20, { size: 16, color: '#fff', align: 'center', weight: '700' });
    expect(calls[0]).toMatchObject({ align: 'center', baseline: 'top', alpha: 1 });
    expect(calls[0]?.font).toContain('700 16px TestFont');
    expect(s.measure('你好', 16)).toBe(42);
  });
});
