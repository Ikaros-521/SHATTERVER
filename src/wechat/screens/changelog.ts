/**
 * The release notes (更新日志) as a widget tree — the canvas answer to the DOM `Changelog`
 * overlay: newest version first with its 「latest」 tag, every entry as one card of version,
 * date, title and bullet notes. The notes' copy lives in the shared dictionaries, so a language
 * switch re-renders it; the DOM bullets' `<b>`/`<em>` markup is stripped the way the codex
 * rules are. Pure view — the shell owns when this screen opens (after an update, or from the
 * menu's version link) and what closing it persists (`settings.changelogSeen`).
 */

import { APP_VERSION } from '../../core/version';
import { dict, t } from '../../core/i18n';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  scroll,
  spacer,
  type ScrollWidget,
  type Widget,
} from '../../ui/canvas/widgets';

export interface ChangelogActions {
  back(): void;
}

export function changelogTree(
  actions: ChangelogActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const pad = Math.max(16, Math.min(26, width * 0.045));
  const copy = dict().changelog;

  const children: Widget[] = [
    label('RELEASE NOTES', { size: 11, color: 'accent', weight: '700', alpha: 0.85 }),
    label(copy.title, { size: 24, weight: '900' }),
    paragraph(copy.sub, { size: 12, color: 'inkDim' }),
    spacer(6),
    ...copy.versions.map((entry, index) =>
      panel(
        [
          label(`v${entry.version}`, { size: 16, weight: '800', color: 'accent' }),
          label(entry.date, { size: 11, color: 'inkFaint', weight: '700', spacing: 1.5 }),
          label(entry.title, { size: 15, weight: '700' }),
          ...entry.notes.map((note) => paragraph(note.replace(/<[^>]+>/g, ''), { size: 12.5, color: 'inkDim', lineHeight: 1.55 })),
          ...(index === 0 ? [label(copy.latest, { size: 11, weight: '800', color: 'gold' })] : []),
        ],
        { padding: 12, gap: 3, bg: true, stroke: index === 0, bar: index === 0 ? 0x27e0ff : 0x3a4a6e },
      ),
    ),
  ];

  const build = (viewportH: number): Widget =>
    panel(
      [
        scroll(panel(children, { padding: 0, gap: 7, bg: false, stroke: false }), viewportH),
        spacer(6),
        button(t('changelog.close'), actions.back, { variant: 'ghost', size: 15, stretch: true }),
      ],
      { padding: pad, gap: 6, bg: false, stroke: false },
    );

  // Two-pass layout, same discipline as the other screens.
  const probe = build(height);
  layoutWidget(probe, 0, 0, width, m);
  const scroller = (probe as { children: Widget[] }).children[0] as ScrollWidget;
  const overhead = probe.h - scroller.viewportH;
  const root = build(Math.max(120, height - overhead));
  layoutWidget(root, 0, 0, width, m);
  return root;
}

/** True until the release notes of the running version have been shown on this device. */
export function changelogUnseen(settings: { changelogSeen: string }): boolean {
  return settings.changelogSeen !== APP_VERSION;
}
