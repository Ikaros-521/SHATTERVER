/**
 * The resume ask (断点续玩) as a widget tree — the canvas answer to the DOM `ResumePrompt`
 * overlay: an interrupted run's depth, and the 继续/弃局 pair. Shown at boot before anything
 * else queues (the web prompt's same precedence); either answer is final and the shell carries
 * on with whatever was queued behind it.
 */

import { t } from '../../core/i18n';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  spacer,
  type Widget,
} from '../../ui/canvas/widgets';

export interface ResumeActions {
  /** Puts the checkpointed run back; the shell owns the restore and the storage. */
  accept(): void;
  /** Throws the checkpoint away for good and lands on the menu. */
  discard(): void;
}

export function resumeTree(
  level: number,
  actions: ResumeActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const pad = Math.max(16, Math.min(26, width * 0.045));
  const children: Widget[] = [
    label('RESUME', { size: 11, color: 'accent', weight: '700', alpha: 0.85, align: 'center', spacing: 3 }),
    label(t('resume.title'), { size: 24, weight: '900', align: 'center' }),
    paragraph(t('resume.body', { n: level }), { size: 13, color: 'inkDim', align: 'center', lineHeight: 1.6 }),
    spacer(14),
    button(t('resume.continue'), actions.accept, { variant: 'primary', size: 15, stretch: true }),
    spacer(6),
    button(t('resume.discard'), actions.discard, { variant: 'ghost', size: 15, stretch: true }),
  ];
  const build = (): Widget =>
    panel([panel(children, { padding: 14, gap: 6, bg: true, stroke: true })], {
      padding: pad,
      gap: 0,
      bg: false,
      stroke: false,
    });
  // The card is short; centre it in the frame rather than scroll.
  const probe = build();
  const h = layoutWidget(probe, 0, 0, width, m);
  const root = build();
  layoutWidget(root, 0, 0, width, m);
  // Recentre vertically once the real height is known.
  layoutWidget(root, 0, Math.max(0, (height - h) / 2), width, m);
  return root;
}
