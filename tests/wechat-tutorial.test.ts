/**
 * The tutorial deck: page contents, the skip/dots/prev/next wiring, the placeholder facts and
 * the illustrations' painter.
 */
import { describe, expect, it } from 'vitest';
import { t } from '../src/core/i18n';
import { MAX_HP_BASE, OVERDRIVE_DURATION } from '../src/game/config';
import { UPGRADES } from '../src/game/upgrades/defs';
import { clearTutorialArtCache } from '../src/wechat/tutorialart';
import { tutorialTree, tutorialPages } from '../src/wechat/screens/tutorial';
import { copyBlocks } from '../src/wechat/screens/frame';
import { uniformMeasurer } from '../src/ui/canvas/text';
import { layoutWidget, type ButtonWidget, type PanelWidget, type Widget } from '../src/ui/canvas/widgets';
import { TUTORIAL_ART } from '../src/ui/tutorialArt';

const m = uniformMeasurer(0.5);

function tree(page: number, goto: (n: number) => void, close: () => void): Widget {
  return tutorialTree(page, { close, goto }, 400, 800, m);
}

const noop = (): void => {};

/** Every widget of the tree, overlays and scrollers included. */
function all(root: Widget): Widget[] {
  const found: Widget[] = [];
  const walk = (w: Widget): void => {
    found.push(w);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'panel' && w.overlay) walk(w.overlay);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return found;
}

const buttons = (root: Widget): ButtonWidget[] =>
  all(root).filter((w): w is ButtonWidget => w.kind === 'button');

/** The page dots: small square tappable panels. */
function dots(root: Widget): PanelWidget[] {
  return all(root).filter(
    (w): w is PanelWidget =>
      w.kind === 'panel' && w.onTap !== undefined && w.fit === true && w.children.length === 0,
  );
}

describe('tutorialPages', () => {
  it('fills the fact placeholders and keeps only the inline markup', () => {
    const pages = tutorialPages();
    expect(pages.length).toBeGreaterThan(3);
    const text = pages.map((p) => p.eyebrow + p.title + p.html).join('\n');
    expect(text.includes('{maxHp}')).toBe(false);
    expect(text.includes(String(MAX_HP_BASE))).toBe(true);
    expect(text.includes(String(OVERDRIVE_DURATION))).toBe(true);
    expect(text.includes(String(UPGRADES.length))).toBe(true);
    // The bodies split into paragraphs and list items; nothing but <b>/<kbd> survives inline.
    for (const page of pages) {
      const blocks = copyBlocks(page.html);
      expect(blocks.length).toBeGreaterThan(0);
      expect(
        blocks
          .map((b) => b.html)
          .join('')
          .replace(/<\/?(?:b|kbd)>/g, ''),
      ).not.toMatch(/[<>]/);
    }
  });

  it('names an illustration the shared scene table draws, and only where the DOM deck has one', () => {
    for (const page of tutorialPages()) {
      if (page.art !== undefined) expect(TUTORIAL_ART[page.art]).toBeTypeOf('string');
    }
    expect(tutorialPages().some((p) => p.art !== undefined)).toBe(true);
    expect(tutorialPages().some((p) => p.mutators)).toBe(true);
  });
});

describe('tutorialTree', () => {
  it('keeps 上一步 on the first page but disabled, and closes the last page through 开始游戏', () => {
    const first = buttons(tree(0, noop, noop));
    const prev = first.find((b) => b.text === t('tutorial.prev'));
    expect(prev).toBeDefined();
    expect(prev?.disabled).toBe(true);
    expect(first.find((b) => b.text === t('tutorial.next'))?.disabled).toBe(false);
    // The skip control rides every page.
    expect(first.find((b) => b.text === t('tutorial.skip'))).toBeDefined();

    const last = buttons(tree(tutorialPages().length - 1, noop, noop));
    expect(last.find((b) => b.text === t('tutorial.start'))).toBeDefined();
    expect(last.find((b) => b.text === t('tutorial.prev'))?.disabled).toBe(false);
  });

  it('dispatches next/prev as page turns, skip and the last button as close', () => {
    let wentTo = -1;
    let closed = 0;
    buttons(
      tree(
        1,
        (n) => (wentTo = n),
        () => closed++,
      ),
    )
      .find((b) => b.text === t('tutorial.next'))
      ?.onTap();
    expect(wentTo).toBe(2);
    buttons(
      tree(
        2,
        (n) => (wentTo = n),
        () => closed++,
      ),
    )
      .find((b) => b.text === t('tutorial.prev'))
      ?.onTap();
    expect(wentTo).toBe(1);
    buttons(
      tree(
        0,
        (n) => (wentTo = n),
        () => closed++,
      ),
    )
      .find((b) => b.text === t('tutorial.skip'))
      ?.onTap();
    expect(closed).toBe(1);
    buttons(
      tree(
        tutorialPages().length - 1,
        (n) => (wentTo = n),
        () => closed++,
      ),
    )
      .find((b) => b.text === t('tutorial.start'))
      ?.onTap();
    expect(closed).toBe(2);
  });

  it('renders one tappable dot per page — the current one larger — and a dot turns to its page', () => {
    const pages = tutorialPages().length;
    let wentTo = -1;
    const root = tree(1, (n) => (wentTo = n), noop);
    layoutWidget(root, 0, 0, 400, m);
    const marks = dots(root);
    expect(marks).toHaveLength(pages);
    expect(marks.map((d) => d.w)).toEqual(marks.map((_, i) => (i === 1 ? 11.3 : 9)));
    marks[4]?.onTap?.();
    expect(wentTo).toBe(4);
  });

  it('lays out without overflow, narrower inside the dialog than the screen', () => {
    const root = tree(3, noop, noop);
    const height = layoutWidget(root, 0, 0, 400, m);
    expect(height).toBe(800);
    const box = all(root).find((w) => w.kind === 'panel' && w.dialog === true);
    expect(box).toBeDefined();
    expect(box?.x).toBeGreaterThanOrEqual(14);
    expect((box?.x ?? 0) + (box?.w ?? 0)).toBeLessThanOrEqual(400 - 14);
  });
});

describe('tutorialArt', () => {
  it('goes without its picture where no canvas can be made (a test run)', () => {
    clearTutorialArtCache();
    const globals = globalThis as { wx?: unknown };
    const saved = globals.wx;
    delete globals.wx;
    const pages = all(tree(1, noop, noop));
    expect(pages.some((w) => w.kind === 'portrait')).toBe(false);
    globals.wx = saved;
  });
});
