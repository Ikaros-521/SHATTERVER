/**
 * The settings screen: the sliders, the checkboxes, the select pickers, the seed field and the
 * frame-rate readout — the persistence itself lives in the shell and is exercised there.
 */
import { describe, expect, it } from 'vitest';
import { defaultSave, type SaveData } from '../src/core/storage';
import { t } from '../src/core/i18n';
import {
  settingsTree,
  type SettingsActions,
  type SettingsPerf,
  type SettingsPicker,
} from '../src/wechat/screens/settings';
import { uniformMeasurer } from '../src/ui/canvas/text';
import { layoutWidget, type PanelWidget, type Widget } from '../src/ui/canvas/widgets';

const m = uniformMeasurer(0.5);

function harness(
  save: SaveData = defaultSave(),
  picker: SettingsPicker | null = null,
  perf: SettingsPerf | null = null,
): {
  save: SaveData;
  acts: SettingsActions;
  patches: Partial<SaveData['settings']>[];
  langs: string[];
  pickers: (SettingsPicker | null)[];
  edits: number[];
  tree: Widget;
} {
  const patches: Partial<SaveData['settings']>[] = [];
  const langs: string[] = [];
  const pickers: (SettingsPicker | null)[] = [];
  const edits: number[] = [];
  const acts: SettingsActions = {
    back(): void {},
    update: (patch) => {
      patches.push(patch);
      Object.assign(save.settings, patch);
    },
    setLanguage: (lang) => {
      langs.push(lang);
      save.settings.language = lang;
    },
    setPicker: (which) => pickers.push(which),
    editSeed: () => {
      edits.push(1);
    },
  };
  const tree = settingsTree(save, { picker }, acts, perf, 400, 800, m);
  return { save, acts, patches, langs, pickers, edits, tree };
}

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

const ofKind = <K extends Widget['kind']>(root: Widget, kind: K): Extract<Widget, { kind: K }>[] =>
  all(root).filter((w): w is Extract<Widget, { kind: K }> => w.kind === kind);

/** The tappable panels whose subtree says `text` — a select box, a toggle row. */
function tappable(root: Widget, text: string): PanelWidget[] {
  return ofKind(root, 'panel').filter(
    (w) => w.onTap !== undefined && all(w).some((inner) => 'text' in inner && inner.text === text),
  );
}

const texts = (root: Widget): string[] =>
  all(root)
    .filter((w) => 'text' in w)
    .map((w) => String(w.text));

describe('settingsTree', () => {
  it('shows the two volume sliders at the saved values, and a drag dispatches the patch', () => {
    const save = defaultSave();
    save.settings.music = 0.3;
    save.settings.sfx = 0.8;
    const { tree, patches } = harness(save);
    const sliders = ofKind(tree, 'slider');
    expect(sliders.map((s) => s.id)).toEqual(['music', 'sfx']);
    expect(sliders.map((s) => s.value)).toEqual([0.3, 0.8]);
    sliders[1]?.onInput(0.75);
    expect(patches).toEqual([{ sfx: 0.75 }]);
  });

  it('toggles are a checkbox the words flip as much as the box does', () => {
    const save = defaultSave();
    save.settings.shake = true;
    save.settings.flashes = false;
    save.settings.paddleFx = true;
    save.settings.glow = true;
    const { tree, patches } = harness(save);
    const boxes = ofKind(tree, 'checkbox');
    expect(boxes.map((b) => b.checked)).toEqual([true, false, true, true]);
    // The box itself…
    boxes[0]?.onTap();
    expect(patches).toEqual([{ shake: false }]);
    // …and the row's words.
    tappable(tree, t('settings.flashes'))[0]?.onTap?.();
    expect(patches[1]).toEqual({ flashes: true });
    // The two effect switches read and patch their own settings.
    tappable(tree, t('settings.paddleFx'))[0]?.onTap?.();
    expect(patches[2]).toEqual({ paddleFx: false });
    tappable(tree, t('settings.glow'))[0]?.onTap?.();
    expect(patches[3]).toEqual({ glow: false });
    // A flipped-off save rebuilds with those boxes off (the taps above mutated the save too).
    save.settings.shake = false;
    expect(ofKind(harness(save).tree, 'checkbox').map((b) => b.checked)).toEqual([
      false,
      true,
      false,
      false,
    ]);
  });

  it('the language select opens the picker, and a choice dispatches the language and closes it', () => {
    const zh = '中文';
    const first = harness();
    tappable(first.tree, zh)[0]?.onTap?.();
    expect(first.pickers).toEqual(['language']);

    const open = harness(defaultSave(), 'language');
    const english = ofKind(open.tree, 'button').find((b) => b.text === 'English');
    expect(english).toBeDefined();
    english?.onTap();
    expect(open.langs).toEqual(['en']);
    expect(open.pickers.at(-1)).toBeNull();
  });

  it('the quality select is the other picker, and its choice is a settings patch', () => {
    const open = harness(defaultSave(), 'quality');
    const labels = ['low', 'medium', 'high'].map((id) =>
      t(`settings.quality${id[0]?.toUpperCase() ?? ''}${id.slice(1)}`),
    );
    const options = ofKind(open.tree, 'button').filter((b) => labels.includes(b.text));
    expect(options).toHaveLength(3);
    // Pick whatever is not the current quality.
    const other = options.find((b) => b.fillOverride === undefined);
    expect(other).toBeDefined();
    other?.onTap();
    expect(open.patches).toHaveLength(1);
    expect(open.patches[0]).toHaveProperty('quality');
    expect(open.pickers.at(-1)).toBeNull();
  });

  it('the seed field asks the shell for the keyboard', () => {
    const save = defaultSave();
    const { tree, edits } = harness(save);
    // The field shows the seed, or the placeholder while there is none.
    tappable(tree, save.settings.seed || t('settings.seedPlaceholder'))[0]?.onTap?.();
    expect(edits).toHaveLength(1);
  });

  it('reads the frame rate once it has thirty frames, and says so until then', () => {
    expect(
      texts(harness(defaultSave(), null, { fps: 59.6, lowFps: 41.2, jank: 0.012, samples: 12 }).tree),
    ).toContain(t('settings.perfCollecting'));
    const line = t('settings.perfLine', { fps: 60, low: 41, jank: 1 });
    expect(
      texts(harness(defaultSave(), null, { fps: 59.6, lowFps: 41.2, jank: 0.012, samples: 30 }).tree),
    ).toContain(line);
    // Without a readout (no collector on this host) nothing about the frame rate is said.
    expect(texts(harness().tree).some((text) => text === t('settings.perfHead'))).toBe(false);
  });

  it('lays the dialog out centred inside a phone viewport, and the done button closes it', () => {
    let closed = 0;
    const acts = {
      back: () => closed++,
      update: () => undefined,
      setLanguage: () => undefined,
      setPicker: () => undefined,
      editSeed: () => undefined,
    };
    const tree = settingsTree(defaultSave(), { picker: null }, acts, null, 400, 800, m);
    expect(layoutWidget(tree, 0, 0, 400, m)).toBe(800);
    const box = ofKind(tree, 'panel').find((w) => w.dialog === true);
    expect(box).toBeDefined();
    expect(box?.y).toBeGreaterThan(0);
    expect((box?.y ?? 0) + (box?.h ?? 0)).toBeLessThan(800);
    const done = ofKind(tree, 'button').find((b) => b.text === t('settings.done'));
    expect(done?.variant).toBe('primary');
    done?.onTap();
    expect(closed).toBe(1);
  });
});
