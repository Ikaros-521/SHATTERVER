/**
 * The menu tree and the gesture root, driven together: structure, action dispatch, tap/drag
 * disambiguation and the dirty-frame contract the texture uploader will depend on.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_THEME } from '../src/ui/canvas/theme';
import { CanvasUi } from '../src/ui/canvas/root';
import { glitchAt, glitchKey, menuTree, type MenuActions } from '../src/ui/canvas/menu';
import { uniformMeasurer } from '../src/ui/canvas/text';
import type { Surface } from '../src/ui/canvas/surface';
import {
  button,
  drawWidget,
  label,
  layoutWidget,
  panel,
  scroll,
  type ButtonWidget,
  type LabelWidget,
  type PanelWidget,
  type ScrollWidget,
  type Widget,
} from '../src/ui/canvas/widgets';

const m = uniformMeasurer(0.5);

const fired: string[] = [];
const actions: MenuActions = {
  campaign: () => fired.push('campaign'),
  endless: () => fired.push('endless'),
  shop: () => fired.push('shop'),
  daily: () => fired.push('daily'),
  tutorial: () => fired.push('tutorial'),
  codex: () => fired.push('codex'),
  history: () => fired.push('history'),
  cloud: () => fired.push('cloud'),
  club: () => fired.push('club'),
  settings: () => fired.push('settings'),
  changelog: () => fired.push('changelog'),
};

const MODEL = {
  recordsText: '闯关最深 8 · 最高分 1,254,530',
  stardustText: '星尘 420',
  wishText: '心愿:轨道打击 · 还差 60',
  badgeText: '首礼',
  dailyBadge: null,
  seasonText: '赛季2026-12 · 余30天',
  showClub: false,
};

function menu(width = 400, height = 800): Widget {
  return menuTree(actions, MODEL, width, height);
}

function buttons(root: Widget, found: ButtonWidget[] = []): ButtonWidget[] {
  const walk = (w: Widget): void => {
    if (w.kind === 'button') found.push(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

beforeEach(() => {
  fired.length = 0;
});

describe('menuTree', () => {
  // root → [spacer, scroll(block)] → block → [head, gap, list, gap, foot]
  const scrollerOf = (root: Widget): ScrollWidget =>
    (root as { children: Widget[] }).children[1] as ScrollWidget;
  const blockOf = (root: Widget): { children: Widget[] } => scrollerOf(root).child as { children: Widget[] };
  const footOf = (root: Widget): { children: Widget[] } =>
    blockOf(root).children[4] as { children: Widget[] };

  it('builds the eleven entries inside one block that scrolls with its footer, the DOM way', () => {
    const root = menu();
    expect(root.kind).toBe('panel');
    const [top, scroller] = (root as { children: Widget[] }).children;
    expect(top?.kind).toBe('spacer'); // the centring slack above the block
    expect(scroller?.kind).toBe('scroll');
    const [head, , list, , foot] = blockOf(root).children;
    expect(head?.kind).toBe('panel');
    expect(list?.kind).toBe('panel');
    expect(foot?.kind).toBe('panel');
    const all = buttons(root);
    expect(all).toHaveLength(9);
    // The shop entry carries the badge as its gold pill; the daily one the day's best, here due (none).
    expect(all[2]?.badge).toBe('首礼');
    expect(all[3]?.badge).toBeUndefined();
    // Every entry shows its index in the leading column, the DOM menu's 01..09.
    expect(all[0]?.index).toBe('01');
    expect(all[3]?.index).toBe('04');
    expect(all[3]?.text).toBe('每日挑战');
    expect(all[8]?.index).toBe('09');
    expect(all[0]?.sub).toBe('CAMPAIGN · 55 SECTORS');
  });

  it("draws the entries to the DOM's `.menu-item`: white hairline, navy fill, full-ink label", () => {
    const all = buttons(menu());
    expect(all[0]?.strokeOverride).toBe('rgba(255, 255, 255, 0.12)');
    expect(all[0]?.fillOverride).toBe('rgba(10, 14, 32, 0.66)');
    expect(all[0]?.textColor).toBe('ink');
    expect(all[0]?.chamfer).toBe(true);
    expect(all[0]?.subSize).toBe(10);
    expect(all[0]?.subColor).toBe('inkFaint');
  });

  it("puts the hero's metrics on the DOM's clamp() rules for a phone", () => {
    // 390×797 is an iPhone 13 below its notch: logo clamp(52, min(14vh, 19vw), 150) → 74px.
    const root = menuTree(actions, MODEL, 390, 797);
    const head = blockOf(root).children[0] as { children: Widget[] };
    const hero = head.children[0] as LabelWidget;
    expect(hero.size).toBeCloseTo(74, 0);
    expect(hero.spacing).toBeCloseTo(hero.size * 0.14, 5);
    expect(hero.lineHeight).toBe(0.95);
    expect(hero.glowBlur).toBe(30);
    expect(hero.gradient).toEqual(['#ffffff', '#27e0ff', '#5a86ff']);
    const en = head.children[2] as LabelWidget;
    expect(en.size).toBeCloseTo(15.9, 0); // clamp(11, 2vh, 20)
    expect(en.spacing).toBeCloseTo(en.size * 0.8, 5);
    const list = blockOf(root).children[2] as { w: number };
    expect(list.w).toBeCloseTo(343.2, 1); // min(390px, 88vw)
  });

  it('fits a phone in one screen — the margins give before the block scrolls', () => {
    // Every glyph a full em (CJK width): the widest the real fonts ever lay this out. The
    // wishlist nudge is left out: that optional line is the one case the DOM lets scroll too.
    const root = menuTree(actions, { ...MODEL, wishText: null }, 390, 797, uniformMeasurer(1));
    const scroller = scrollerOf(root);
    expect(scroller.contentH).toBeLessThanOrEqual(scroller.viewportH + 0.01);
    // The full DOM margins overflow this phone: the gap above the list was trimmed to fit.
    const listGap = blockOf(root).children[1] as { h: number };
    expect(listGap.h).toBeLessThan(20);
  });

  it('lets the block scroll only when even the least margins cannot fit it', () => {
    const root = menuTree(actions, MODEL, 390, 500, uniformMeasurer(1));
    const scroller = scrollerOf(root);
    expect(scroller.contentH).toBeGreaterThan(scroller.viewportH);
    expect(scroller.offset).toBe(0);
  });

  it('carries the glitch frame into the hero', () => {
    const frame = { pink: { top: 0.12, bottom: 0.38, dx: -7, dy: -2 }, cyan: null };
    const root = menuTree(actions, MODEL, 400, 800, m, frame);
    const hero = (blockOf(root).children[0] as { children: Widget[] }).children[0] as LabelWidget;
    expect(hero.glitch).toBe(frame);
  });

  it('hides the stardust line on a brand-new player, and keeps the season line', () => {
    const root = menuTree(actions, { ...MODEL, stardustText: '', wishText: null, badgeText: null }, 400, 800);
    const foot = footOf(root);
    expect(foot.children).toHaveLength(2); // records + the closing row
    const tail = foot.children[1] as { children: Widget[] };
    const texts = tail.children.filter((w) => w.kind === 'label').map((w) => (w as LabelWidget).text);
    expect(texts).toEqual([MODEL.seasonText]);
  });

  it('opens the release notes from the version pill in the closing row', () => {
    const root = menu();
    const tail = footOf(root).children.at(-1) as { children: Widget[] };
    const pill = tail.children[0] as PanelWidget & { onTap: () => void };
    expect(pill.kind).toBe('panel');
    expect(pill.pill).toBe(true);
    expect(pill.fit).toBe(true);
    pill.onTap();
    expect(fired).toEqual(['changelog']);
  });

  it('dispatches each entry to its action', () => {
    const root = menu();
    buttons(root).forEach((entry) => entry.onTap());
    expect(fired).toEqual([
      'campaign',
      'endless',
      'shop',
      'daily',
      'tutorial',
      'codex',
      'history',
      'cloud',
      'settings',
    ]);
  });

  it('slides the game club in after the cloud board once its openlink is configured', () => {
    const root = menuTree(actions, { ...MODEL, showClub: true }, 400, 800);
    const all = buttons(root);
    expect(all).toHaveLength(10);
    // The club takes the ninth slot beside the cloud board; settings keeps the closing slot.
    expect(all[8]?.index).toBe('09');
    expect(all[8]?.text).toBe('游戏圈');
    expect(all[8]?.sub).toBe('COMMUNITY');
    expect(all[9]?.index).toBe('10');
    expect(all[9]?.text).toBe('设置');
    all[8]?.onTap();
    expect(fired).toEqual(['club']);
  });
});

describe('the hero glitch', () => {
  it('rests for most of its cycle and steps through the DOM keyframes', () => {
    const at = (p: number) => glitchAt(p);
    expect(at(0)).toBeNull();
    expect(at(0.5)).toBeNull();
    expect(at(0.88)).toBeNull();
    expect(at(0.895)).toEqual({ pink: { top: 0.12, bottom: 0.38, dx: -7, dy: -2 }, cyan: null });
    expect(at(0.905)?.cyan).toEqual({ top: 0.66, bottom: 0.92, dx: 7, dy: 2 });
    expect(at(0.925)?.pink).toEqual({ top: 0.58, bottom: 0.86, dx: 6, dy: 2 });
    expect(at(0.935)?.pink).toEqual({ top: 0.32, bottom: 0.6, dx: -4, dy: 1 });
    expect(at(0.935)?.cyan).toEqual({ top: 0.08, bottom: 0.3, dx: -6, dy: -1 });
    expect(at(0.955)).toEqual({ pink: null, cyan: { top: 0.42, bottom: 0.7, dx: 4, dy: -2 } });
    expect(at(0.97)).toBeNull();
    expect(at(1.905)?.cyan?.top).toBe(0.66); // the cycle repeats
  });

  it('keys equal frames alike, for change detection between repaints', () => {
    expect(glitchKey(null)).toBe(glitchKey(glitchAt(0.3)));
    expect(glitchKey(glitchAt(0.895))).not.toBe(glitchKey(glitchAt(0.905)));
    expect(glitchKey(glitchAt(0.905))).toBe(glitchKey(glitchAt(1.905)));
  });

  it('draws a glitching hero as clipped colour bands over the plain hero', () => {
    const ops: string[] = [];
    const s = fakeSurface().surface;
    s.clip = (_x, y, _w, h, draw) => {
      ops.push(`clip ${Math.round(y)} ${Math.round(h)}`);
      draw();
    };
    s.text = (str, x, y, style) => {
      ops.push(`text ${str} ${style.color} ${Math.round(x)} ${Math.round(y)}`);
    };
    const hero = label('碎界', {
      size: 74,
      weight: '900',
      align: 'center',
      lineHeight: 0.95,
      glitch: glitchAt(0.905)!,
    });
    layoutWidget(hero, 0, 0, 343, m);
    drawWidget(hero, s, DEFAULT_THEME);
    expect(ops[0]).toMatch(/^text 碎界 /);
    // Pink: top 12% + dy −2 on the 70px line box, 26% tall; cyan: top 66% + dy 2, 26% tall.
    expect(ops).toContain('clip 6 18');
    expect(ops).toContain('text 碎界 #ff2fb0 165 -2');
    expect(ops).toContain('text 碎界 #27e0ff 179 2');
  });
});

describe('CanvasUi over a rendered scene', () => {
  it('erases and paints the backdrop instead of filling the page', () => {
    const s = fakeSurface();
    let erased = 0;
    let veils = 0;
    s.surface.erase = () => {
      erased++;
    };
    const instance = new CanvasUi({ surface: s.surface, theme: DEFAULT_THEME });
    instance.setTree(menu());
    instance.frame();
    expect(s.clears).toBe(1); // no backdrop yet: the opaque page
    instance.setBackdrop((surface) => {
      veils++;
      expect(surface).toBe(s.surface);
    });
    expect(instance.frame()).toBe(true); // the switch repaints
    expect(s.clears).toBe(1);
    expect(erased).toBe(1);
    expect(veils).toBe(1);
    instance.setBackdrop(null);
    expect(instance.frame()).toBe(true);
    expect(s.clears).toBe(2);
    expect(erased).toBe(1);
  });

  it('lights the entry under the finger and repaints it dark when the finger leaves', () => {
    const s = fakeSurface();
    const instance = new CanvasUi({ surface: s.surface, theme: DEFAULT_THEME });
    instance.setTree(menu());
    instance.frame();
    const twin = menu();
    layoutWidget(twin, 0, 0, 400, m);
    const campaign = buttons(twin)[0] as ButtonWidget;
    const cx = (campaign.x ?? 0) + 2;
    const cy = (campaign.y ?? 0) + 2;
    instance.pointerDown(cx, cy);
    const live = buttons((instance as unknown as { tree: Widget }).tree)[0] as ButtonWidget;
    expect(live.pressed).toBe(true);
    expect(instance.frame()).toBe(true); // the highlight is a repaint
    // A drag past the slop lets the entry go without firing it.
    instance.pointerMove(cx, cy - 40);
    expect(live.pressed).toBe(false);
    expect(instance.frame()).toBe(true);
    instance.pointerUp(cx, cy - 40);
    expect(fired).toHaveLength(0);
    // A still tap fires, and the entry is unlit before the action runs.
    instance.pointerDown(cx, cy);
    instance.pointerUp(cx, cy);
    expect(fired).toEqual(['campaign']);
  });
});

/** A recording surface standing in for CanvasSurface. */
function fakeSurface(width = 400, height = 800): { surface: Surface; clears: number; paints: number } {
  let clears = 0;
  let paints = 0;
  const surface: Surface = {
    width,
    height,
    clear: () => {
      clears++;
    },
    box: () => {
      paints++;
    },
    clip: (_x, _y, _w, _h, draw) => draw(),
    text: () => {
      paints++;
    },
    measure: (str, size) => m.measure(str, size),
  };
  return {
    surface,
    get clears(): number {
      return clears;
    },
    get paints(): number {
      return paints;
    },
  };
}

describe('CanvasUi', () => {
  function make(width = 400, height = 800): { ui: CanvasUi; s: ReturnType<typeof fakeSurface> } {
    const s = fakeSurface(width, height);
    const instance = new CanvasUi({ surface: s.surface, theme: DEFAULT_THEME });
    instance.setTree(menu(width, height));
    return { ui: instance, s };
  }

  it('paints only dirty frames', () => {
    const { ui, s } = make();
    expect(ui.frame()).toBe(true); // first frame after setTree
    expect(s.clears).toBe(1);
    expect(ui.frame()).toBe(false);
    expect(ui.frame()).toBe(false);
    expect(s.clears).toBe(1);
  });

  it('fires a button on tap at its laid-out position', () => {
    const { ui } = make();
    ui.frame();
    // A freshly built tree has zero frames; lay out a twin with the same data first.
    const twin = menu();
    layoutWidget(twin, 0, 0, 400, m);
    const campaign = buttons(twin)[0];
    ui.pointerDown((campaign.x ?? 0) + 2, (campaign.y ?? 0) + 2);
    ui.pointerUp((campaign.x ?? 0) + 2, (campaign.y ?? 0) + 2);
    expect(fired).toContain('campaign');
  });

  it('scrolls a drag instead of firing the button under it', () => {
    const { ui } = make();
    ui.frame();
    const twin = menu();
    layoutWidget(twin, 0, 0, 400, m);
    const campaign = buttons(twin)[0];
    const cx = (campaign.x ?? 0) + 2;
    const cy = (campaign.y ?? 0) + 2;
    ui.pointerDown(cx, cy);
    ui.pointerMove(cx, cy - 40); // far past TAP_SLOP: a drag
    ui.pointerUp(cx, cy - 40);
    expect(fired).toHaveLength(0); // the drag ate the tap
  });

  it('ignores taps on disabled buttons', () => {
    const s = fakeSurface();
    const instance = new CanvasUi({ surface: s.surface, theme: DEFAULT_THEME });
    const disabled = button('禁用', () => fired.push('nope'), { disabled: true, size: 12, paddingH: 8 });
    const root = panel([disabled], { padding: 10, gap: 0 });
    instance.setTree(root);
    instance.frame();
    instance.pointerDown(disabled.x + 2, disabled.y + 2);
    instance.pointerUp(disabled.x + 2, disabled.y + 2);
    expect(fired).not.toContain('nope');
  });

  it('marks dirty again when a drag moves the scroll offset', () => {
    const { ui, s } = make(400, 500); // short viewport → the list overflows → scrollable
    ui.frame();
    expect(s.clears).toBe(1);
    // Drag inside the scroll region.
    ui.pointerDown(200, 200);
    ui.pointerMove(200, 140);
    ui.pointerUp(200, 140);
    expect(ui.frame()).toBe(true);
    // root → [centring spacer, scroll]: the scroll region is the root's second child.
    const scroller = ((ui as unknown as { tree: Widget }).tree as { children: Widget[] }).children[1] as {
      offset: number;
    };
    expect(scroller.offset).toBeGreaterThan(0);
  });

  it('clamps the scroll offset to the content height', () => {
    const s = fakeSurface();
    const instance = new CanvasUi({ surface: s.surface, theme: DEFAULT_THEME });
    const inner = panel(
      Array.from({ length: 6 }, () => label('占位', { size: 12 })),
      { padding: 10, gap: 6 },
    );
    const sc = scroll(inner, 100);
    instance.setTree(sc);
    instance.frame();
    instance.pointerDown(50, 50);
    instance.pointerMove(50, -100000);
    instance.pointerUp(50, -100000);
    expect(sc.offset).toBe(Math.max(0, sc.contentH - 100));
  });
});

describe('button with sub and trailing', () => {
  it('grows for the caption line and the trailing note', () => {
    const b = button('开始闯关', () => undefined, {
      size: 17,
      paddingH: 16,
      sub: 'CAMPAIGN · 25 SECTORS',
      trailing: '01',
    });
    layoutWidget(b, 0, 0, 300, m);
    expect(b.h).toBeGreaterThan(44); // two lines exceed the touch floor
    expect(b.w).toBeGreaterThan(17 * 0.5 * 4 + 32); // label + padding alone would be smaller
  });
});
