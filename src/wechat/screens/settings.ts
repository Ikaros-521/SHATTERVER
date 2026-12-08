/**
 * The settings screen as a widget tree.
 *
 * The DOM dialog piece by piece: nine `.setting` rows — the label on the left, a 140px control
 * column on the right, a faint dashed rule between them — then the performance readout and the
 * full-width 完成. The controls are drawn the way the DOM's read: sliders under the finger,
 * accent checkboxes, select boxes that open a picker sheet, and the seed field on the system
 * keyboard. Every change goes through the shell, which persists to the save; language
 * additionally flips the i18n module state so every rebuild re-reads its strings. Volume takes
 * effect on the audio stack at once; quality, on the next run's effects.
 */

import { t, type Lang } from '../../core/i18n';
import type { SaveData, Settings } from '../../core/storage';
import type { QualityLevel } from '../../render/layout';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  checkbox,
  chevron,
  label,
  panel,
  row,
  rule,
  slider,
  spacer,
  type Widget,
} from '../../ui/canvas/widgets';
import {
  dialogHead,
  dialogScreen,
  pickerSheet,
  withSheet,
  type DialogFrame,
  type PickerOption,
} from './frame';

/** The two selects, by the setting they edit. */
export type SettingsPicker = 'language' | 'quality';

/** What the screen shows of the shell's frame sampler (the DOM `PerfInfo`, minus the governor). */
export interface SettingsPerf {
  fps: number;
  /** Mean rate of the slowest five percent of frames: how bad the stutters get. */
  lowFps: number;
  /** Share of frames that were late, 0..1. */
  jank: number;
  /** Frames the figures rest on; under 30 the readout still says it is collecting. */
  samples: number;
}

export interface SettingsState {
  /** The select whose picker sheet is up, if any. */
  picker: SettingsPicker | null;
}

export interface SettingsActions {
  back(): void;
  /** Persists to the save (the shell also stores); the screen rebuilds afterwards. */
  update(patch: Partial<Settings>): void;
  setLanguage(lang: Lang): void;
  setPicker(picker: SettingsPicker | null): void;
  /** Opens the system keyboard over the seed field; the shell writes what is confirmed. */
  editSeed(): void;
}

const LANGS: { id: Lang; label: string }[] = [
  { id: 'zh', label: '中文' },
  { id: 'en', label: 'English' },
  { id: 'ja', label: '日本語' },
  { id: 'ko', label: '한국어' },
];

/** Read per call: the labels are `t()` results and must follow a live language switch. */
function qualities(): { id: QualityLevel; label: string }[] {
  return [
    { id: 'low', label: t('settings.qualityLow') },
    { id: 'medium', label: t('settings.qualityMedium') },
    { id: 'high', label: t('settings.qualityHigh') },
  ];
}

/** The phone `.setting`: a 140px control column 16px off the label, 13px of air above and under. */
const CONTROL_W = 140;
const ROW_GAP = 16;
const ROW_PAD = 13;
/** A select box's and the text field's look: the DOM rule's dark fill, white hairline, 4px corners. */
const FIELD_BOX = { fill: 'rgba(0, 0, 0, 0.35)', stroke: 'rgba(255, 255, 255, 0.2)', strokeW: 1, radius: 4 };
/** 13px text inside a 32px field: a 14px line box between two 9px paddings. */
const FIELD_LINE = 14 / 13;
const FIELD_PAD = 9;

export function settingsTree(
  save: SaveData,
  state: SettingsState,
  actions: SettingsActions,
  perf: SettingsPerf | null,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const s = save.settings;
  const body: Widget[] = [];

  // The seven rows, a dashed rule after each but the last (the DOM `.setting`'s border-bottom).
  const rows: Widget[] = [
    settingRow(
      t('settings.language'),
      selectBox(LANGS.find((lang) => lang.id === s.language)?.label ?? '', () =>
        actions.setPicker('language'),
      ),
    ),
    settingRow(
      t('settings.music'),
      sliderField('music', s.music, (v) => actions.update({ music: v })),
    ),
    settingRow(
      t('settings.sfx'),
      sliderField('sfx', s.sfx, (v) => actions.update({ sfx: v })),
    ),
    // A checkbox row is a `<label>`: the words toggle it as much as the box does.
    settingRow(
      t('settings.shake'),
      checkboxField(s.shake, (v) => actions.update({ shake: v })),
      () => actions.update({ shake: !s.shake }),
    ),
    settingRow(
      t('settings.flashes'),
      checkboxField(s.flashes, (v) => actions.update({ flashes: v })),
      () => actions.update({ flashes: !s.flashes }),
    ),
    settingRow(
      t('settings.paddleFx'),
      checkboxField(s.paddleFx, (v) => actions.update({ paddleFx: v })),
      () => actions.update({ paddleFx: !s.paddleFx }),
    ),
    settingRow(
      t('settings.glow'),
      checkboxField(s.glow, (v) => actions.update({ glow: v })),
      () => actions.update({ glow: !s.glow }),
    ),
    settingRow(
      t('settings.quality'),
      selectBox(qualities().find((quality) => quality.id === s.quality)?.label ?? '', () =>
        actions.setPicker('quality'),
      ),
    ),
    settingRow(
      t('settings.seed'),
      panel(
        [
          label(s.seed || t('settings.seedPlaceholder'), {
            size: 13,
            weight: '600',
            lineHeight: FIELD_LINE,
            ...(s.seed ? {} : { color: 'inkFaint' }),
            ellipsize: true,
          }),
        ],
        {
          paddingX: 10,
          paddingTop: FIELD_PAD,
          paddingBottom: FIELD_PAD,
          fit: true,
          minWidth: CONTROL_W,
          onTap: actions.editSeed,
          box: FIELD_BOX,
        },
      ),
    ),
  ];
  rows.forEach((widget, index) => {
    body.push(widget);
    if (index < rows.length - 1) body.push(rule(0xffffff, true, 2, 2));
  });

  // `section.perf`: the frame-rate readout over a dashed rule — collecting until it has 30 frames.
  if (perf) {
    const line =
      perf.samples < 30
        ? t('settings.perfCollecting')
        : t('settings.perfLine', {
            fps: Math.round(perf.fps),
            low: Math.round(perf.lowFps),
            jank: Math.round(perf.jank * 100),
          });
    body.push(
      spacer(14),
      rule(0xffffff, true, 2, 2),
      panel(
        [
          row(
            [
              label(t('settings.perfHead'), { size: 13, weight: '600', color: 'inkDim', lineHeight: 1.5 }),
              spacer(0, { flex: true }),
              label(line, { size: 13, weight: '600', color: 'inkDim', lineHeight: 1.5, ellipsize: true }),
            ],
            { gap: 16, align: 'center', justify: 'start' },
          ),
        ],
        { padding: 0, paddingTop: 12, bg: false, stroke: false },
      ),
    );
  }

  const frame: DialogFrame = {
    narrow: true,
    head: dialogHead('SETTINGS', t('settings.title'), { viewportH: height }),
    body: panel(body, { padding: 0, gap: 0, bg: false, stroke: false }),
    foot: [
      button(t('settings.done'), actions.back, {
        variant: 'primary',
        size: 15,
        paddingH: 10,
        padV: 12,
        stretch: true,
      }),
    ],
  };
  const root = dialogScreen(frame, width, height, m);

  // A select's choices, over everything (the phone's native picker).
  const picker = state.picker;
  if (picker === null) return root;
  const language = picker === 'language';
  const options: PickerOption[] = language
    ? LANGS.map((lang) => ({ value: lang.id, label: lang.label }))
    : qualities().map((quality) => ({ value: quality.id, label: quality.label }));
  const pick = (value: string): void => {
    actions.setPicker(null);
    if (language) actions.setLanguage(value as Lang);
    else actions.update({ quality: value as QualityLevel });
  };
  const sheet = pickerSheet(
    language ? t('settings.language') : t('settings.quality'),
    options,
    language ? s.language : s.quality,
    { pick, close: () => actions.setPicker(null) },
    width,
    height,
  );
  return withSheet(root, sheet);
}

/** The `.setting` row: the label, a flexible gap, the control column — 13px of air above and under. */
function settingRow(caption: string, control: Widget, onTap?: () => void): Widget {
  const line = row(
    [label(caption, { size: 15, weight: '600', lineHeight: 1.5 }), spacer(0, { flex: true }), control],
    {
      gap: ROW_GAP,
      align: 'center',
      justify: 'start',
    },
  );
  return panel([line], {
    padding: 0,
    paddingTop: ROW_PAD,
    paddingBottom: ROW_PAD,
    bg: false,
    stroke: false,
    ...(onTap ? { onTap } : {}),
  });
}

/** A select box: the option in force, the UA's chevron at the right edge; a press opens the picker. */
function selectBox(text: string, open: () => void): Widget {
  return panel(
    [
      row(
        [
          label(text, { size: 13, weight: '600', lineHeight: FIELD_LINE, ellipsize: true }),
          spacer(0, { flex: true }),
          chevron(),
        ],
        {
          gap: 6,
          align: 'center',
          justify: 'start',
        },
      ),
    ],
    {
      paddingX: 10,
      paddingTop: FIELD_PAD,
      paddingBottom: FIELD_PAD,
      fit: true,
      minWidth: CONTROL_W,
      onTap: open,
      box: FIELD_BOX,
    },
  );
}

/**
 * The range input: 140px of track, 2px in from the column's edge (the UA's side margin). `id`
 * names the setting for the gesture layer, which re-finds the slider by it across rebuilds.
 */
function sliderField(id: string, value: number, set: (value: number) => void): Widget {
  return panel([slider(id, value, set, CONTROL_W)], {
    paddingX: 2,
    paddingY: 0,
    fit: true,
    minWidth: CONTROL_W + 4,
    bg: false,
    stroke: false,
  });
}

/** The 22px checkbox, 4px in from the column's edge (the UA's margin), on a line box of its own. */
function checkboxField(value: boolean, set: (value: boolean) => void): Widget {
  // The column itself is 140px wide; the box stands at its start (`justify-self: start`).
  return panel(
    [
      panel(
        [
          panel([checkbox(value, () => set(!value))], {
            padding: 0,
            fit: true,
            minWidth: 22,
            minHeight: 28.8,
            bg: false,
            stroke: false,
          }),
        ],
        {
          paddingX: 4,
          paddingY: 0,
          fit: true,
          bg: false,
          stroke: false,
        },
      ),
    ],
    { padding: 0, fit: true, minWidth: CONTROL_W, bg: false, stroke: false },
  );
}
