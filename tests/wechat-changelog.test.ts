/**
 * The release-notes screen: newest first with the latest tag, the bullets' emphasis kept as
 * styled stretches, and the unseen check that opens them after an update.
 */
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../src/core/version';
import { dict, setLang } from '../src/core/i18n';
import { changelogTree, changelogUnseen } from '../src/wechat/screens/changelog';
import { uniformMeasurer } from '../src/ui/canvas/text';
import { layoutWidget, type ButtonWidget, type Widget } from '../src/ui/canvas/widgets';

const m = uniformMeasurer(0.5);

function tree(): Widget {
  return changelogTree({ back(): void {} }, 400, 800, m);
}

function texts(root: Widget): string[] {
  const out: string[] = [];
  const walk = (w: Widget): void => {
    if (w.kind === 'label' || w.kind === 'paragraph' || w.kind === 'chip') out.push(w.text);
    if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
    if (w.kind === 'scroll') walk(w.child);
  };
  walk(root);
  return out;
}

describe('changelogTree', () => {
  it('lists every release, the running version first under the latest tag', () => {
    setLang('zh');
    const versions = dict().changelog.versions;
    const out = texts(tree());
    for (const entry of versions) {
      expect(out.some((line) => line.includes(`v${entry.version}`))).toBe(true);
      expect(out).toContain(entry.title);
    }
    expect(out).toContain(dict().changelog.latest);
    // The head entry is the running version; `tests/changelog.test.ts` enforces it in the dict.
    expect(out.some((line) => line.includes(`v${APP_VERSION}`))).toBe(true);
  });

  it("keeps the bullets' emphasis as bold stretches, with no markup left in the text", () => {
    const spans: { weight?: string }[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'paragraph' && w.spans !== undefined) spans.push(...w.spans);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(tree());
    for (const line of texts(tree())) expect(line.includes('<')).toBe(false);
    expect(spans.some((span) => span.weight === '700')).toBe(true);
  });

  it('fits a phone viewport and hands the close button back', () => {
    const root = tree();
    const height = layoutWidget(root, 0, 0, 400, m);
    expect(height).toBeGreaterThan(200);
    const buttons: ButtonWidget[] = [];
    const walk = (w: Widget): void => {
      if (w.kind === 'button') buttons.push(w);
      if (w.kind === 'panel' || w.kind === 'row') w.children.forEach(walk);
      if (w.kind === 'scroll') walk(w.child);
    };
    walk(root);
    expect(buttons.at(-1)?.text).toBe(dict().changelog.close);
  });
});

describe('changelogUnseen', () => {
  it('opens only when the saved version lags the running one', () => {
    expect(changelogUnseen({ changelogSeen: APP_VERSION })).toBe(false);
    expect(changelogUnseen({ changelogSeen: '0.0.9' })).toBe(true);
    expect(changelogUnseen({ changelogSeen: '' })).toBe(true);
  });
});
