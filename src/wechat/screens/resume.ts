/**
 * The resume ask (断点续玩) as a widget tree on the shared dialog frame — the canvas answer to
 * the DOM `ResumePrompt` overlay: a centred box with the interrupted run's depth, and the
 * 弃局 / 继续上局 pair sharing the foot. Shown at boot before anything else queues (the web
 * prompt's same precedence); either answer is final and the shell carries on with whatever was
 * queued behind it.
 */

import { t } from '../../core/i18n';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import { heading, paragraph, row, spacer, type Widget } from '../../ui/canvas/widgets';
import { dialogScreen, wideButton, type DialogFrame } from './frame';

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
  // The DOM head is the `h2` (6px over it) with the `.dialog-sub` 6px under; the foot's two
  // buttons share the width 10px apart, the primary one on the right.
  const frame: DialogFrame = {
    head: [spacer(6), { ...heading(t('resume.title'), height), align: 'left' }],
    headGap: 6,
    body: paragraph(t('resume.body', { n: Math.max(1, Math.floor(level)) }), {
      size: 14,
      color: 'inkDim',
      lineHeight: 1.5,
    }),
    foot: [
      row(
        [
          wideButton(t('resume.discard'), actions.discard, 'ghost'),
          wideButton(t('resume.continue'), actions.accept, 'primary'),
        ],
        { gap: 10 },
      ),
    ],
    footGap: 24,
    boxWidth: Math.min(900, width * 0.94, width - 28),
  };
  return dialogScreen(frame, width, height, m);
}
