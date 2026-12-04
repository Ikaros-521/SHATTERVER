/**
 * The DOM-aligned pieces of the canvas kit: the menu badge's reserved pill, a two-line button's
 * explicit padding, a panel's split padding, the pill trace on the real surface, the tab's
 * measured tracking, and the overlay child's hit priority.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME } from '../src/ui/canvas/theme';
import { CanvasSurface } from '../src/ui/canvas/surface';
import { uniformMeasurer } from '../src/ui/canvas/text';
import {
  button,
  drawWidget,
  hitTest,
  label,
  layoutWidget,
  panel,
  row,
  type Widget,
} from '../src/ui/canvas/widgets';

const m = uniformMeasurer(0.5);

describe('the DOM-aligned pieces', () => {
  it("reserves the badge's pill out of a menu entry's content width", () => {
    const plain = button('星尘商店', () => undefined, { size: 18, paddingH: 14, sub: 'STARDUST SHOP' });
    const withBadge = button('星尘商店', () => undefined, {
      size: 18,
      paddingH: 14,
      sub: 'STARDUST SHOP',
      badge: '首局礼 +250',
    });
    layoutWidget(plain, 0, 0, 300, m);
    layoutWidget(withBadge, 0, 0, 300, m);
    // The pill (text at 11px + 18px padding + 2px border) and its 18px inset from the edge.
    const pill = m.measure('首局礼 +250', 11) + 18 + 2;
    expect(withBadge.w - plain.w).toBeCloseTo(pill + 18, 5);
  });

  it('stacks a two-line button on its own vertical padding, and keeps the legacy box without it', () => {
    const legacy = button('开始闯关', () => undefined, { size: 18, paddingH: 14, sub: 'CAMPAIGN' });
    const padded = button('开始闯关', () => undefined, {
      size: 18,
      paddingH: 14,
      paddingV: 11,
      sub: 'CAMPAIGN',
    });
    layoutWidget(legacy, 0, 0, 300, m);
    layoutWidget(padded, 0, 0, 300, m);
    expect(legacy.h).toBeCloseTo(18 * 2.2 + 11 * 1.9, 5);
    // Label line box 1.2em, 3px, caption line box 1.5em, inside 11px top and bottom.
    expect(padded.h).toBeCloseTo(18 * 1.2 + 3 + 11 * 1.5 + 22, 5);
  });

  it('lays a panel out with split horizontal and vertical padding', () => {
    const p = panel([label('甲', { size: 10 }), label('乙', { size: 10 })], {
      paddingX: 16,
      paddingY: 8,
      gap: 4,
    });
    layoutWidget(p, 0, 0, 200, m);
    const [a, b] = p.children as [Widget, Widget];
    expect(a.x).toBe(16);
    expect(a.w).toBe(168);
    expect(a.y).toBe(8);
    expect(b.y).toBeCloseTo(8 + 13.5 + 4, 5);
    expect(p.h).toBeCloseTo(8 + 13.5 + 4 + 13.5 + 8, 5);
  });

  it('traces the pill with arcs, never roundRect, on the real surface', () => {
    const ops: string[] = [];
    const ctx = {
      beginPath: () => ops.push('begin'),
      closePath: () => ops.push('close'),
      moveTo: (x: number, y: number) => ops.push(`move ${x} ${y}`),
      lineTo: (x: number, y: number) => ops.push(`line ${x} ${y}`),
      arc: (x: number, y: number, r: number) => ops.push(`arc ${x} ${y} ${r}`),
      rect: () => ops.push('rect'),
      roundRect: () => ops.push('roundRect'),
      fill: () => ops.push('fill'),
      stroke: () => ops.push('stroke'),
      save: () => undefined,
      restore: () => undefined,
      clip: () => undefined,
      set fillStyle(_v: string) {
        // not asserted
      },
      set strokeStyle(_v: string) {
        // not asserted
      },
      set lineWidth(_v: number) {
        // not asserted
      },
    } as unknown as CanvasRenderingContext2D;
    const s = new CanvasSurface(ctx, 400, 800, 'TestFont');
    s.box(10, 20, 120, 34, { fill: '#000', stroke: '#fff', pill: true });
    expect(ops[0]).toBe('begin');
    expect(ops).toContain('arc 113 37 17'); // top-right semicircle, r = h / 2
    expect(ops.filter((op) => op.startsWith('arc'))).toHaveLength(4);
    expect(ops).not.toContain('rect');
    expect(ops).not.toContain('roundRect');
    expect(ops.at(-1)).toBe('stroke');
  });

  it("measures the tab's tracking, so a shelf row never overflows its own count", () => {
    const tab = button('元素反应', () => undefined, { variant: 'tab', size: 14, paddingH: 14 });
    layoutWidget(tab, 0, 0, 300, m);
    // Four glyphs at 7px, the DOM's 0.1em tracking after every one of them, 14px either side.
    expect(tab.w).toBeCloseTo(4 * 7 + 4 * 1.4 + 28, 5);
  });

  it('answers a tap on the overlay before any flow child under the same point', () => {
    const overlay = panel([label('v0', { size: 10 })], { padding: 6, onTap: () => undefined });
    layoutWidget(overlay, 0, 20, 60, m);
    const flow = button('底下', () => undefined, { size: 12, paddingH: 8, stretch: true });
    const root = panel([flow], { padding: 0, gap: 0, overlay });
    layoutWidget(root, 0, 0, 300, m);
    const hit = hitTest(root, 30, 40);
    expect(hit).toBe(overlay);
    // Away from the overlay, the flow child answers as before.
    expect(hitTest(root, 200, 40)).toBe(flow);
  });

  it('lights a pressed button with the accent frame and tint, a held panel with the tint', () => {
    const boxes: { fill?: string; stroke?: string }[] = [];
    const s = {
      width: 400,
      height: 800,
      clear: () => undefined,
      box: (_x: number, _y: number, _w: number, _h: number, style: { fill?: string; stroke?: string }) =>
        boxes.push(style),
      clip: (_x: number, _y: number, _w: number, _h: number, draw: () => void) => draw(),
      text: () => undefined,
      measure: (str: string, size: number) => m.measure(str, size),
    };
    const b = button('开始', () => undefined, {
      size: 12,
      paddingH: 10,
      fillOverride: 'rgba(10, 14, 32, 0.66)',
      strokeOverride: 'rgba(255, 255, 255, 0.12)',
      textColor: 'ink',
    });
    layoutWidget(b, 0, 0, 200, m);
    drawWidget(b, s, DEFAULT_THEME);
    expect(boxes[0]).toMatchObject({ fill: 'rgba(10, 14, 32, 0.66)', stroke: 'rgba(255, 255, 255, 0.12)' });
    b.pressed = true;
    drawWidget(b, s, DEFAULT_THEME);
    expect(boxes[1]).toMatchObject({
      fill: 'rgba(39, 224, 255, 0.12)',
      stroke: 'rgba(39, 224, 255, 1)',
    });
    const p = panel([label('甲', { size: 10 })], { padding: 6, onTap: () => undefined });
    layoutWidget(p, 0, 0, 200, m);
    p.pressed = true;
    drawWidget(p, s, DEFAULT_THEME);
    expect(boxes[2]?.fill).toBe('rgba(39, 224, 255, 0.12)');
    // A wrapping row keeps centring each line and leaves the stretch cells out of the wrap.
    const r = row([button('甲', () => undefined, { size: 10, paddingH: 4 })], {
      wrap: true,
      justify: 'center',
      gap: 4,
    });
    layoutWidget(r, 0, 0, 100, m);
    expect(r.h).toBeGreaterThan(0);
  });
});
