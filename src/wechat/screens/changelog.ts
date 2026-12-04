/**
 * The release notes (更新日志) as a widget tree on the shared dialog frame — the canvas answer
 * to the DOM `Changelog` overlay: newest version first with its 「最新」 tag, every entry a head
 * of version, date and tag, a title, and its notes as accent-marked bullets. The notes' copy
 * lives in the shared dictionaries, so a language switch re-renders it, with the bullets' `<b>`
 * highlights kept as styled stretches. Pure view — the shell owns when this screen opens (after
 * an update, or from the menu's version link) and what closing it persists
 * (`settings.changelogSeen`).
 */

import { APP_VERSION } from '../../core/version';
import { dict, t } from '../../core/i18n';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  chip,
  label,
  panel,
  paragraph,
  rule,
  row,
  ruled,
  spacer,
  type Widget,
} from '../../ui/canvas/widgets';
import { backButton, dialogHead, dialogScreen, markupSpans, type DialogFrame } from './frame';

export interface ChangelogActions {
  back(): void;
}

const ACCENT = 0x27e0ff;
const INK_DIM = 'rgba(159, 176, 207, 1)';
const INK = 'rgba(234, 242, 255, 1)';
/** The DOM breakpoint that sets the notes at 13.5px. */
const PHONE_MAX = 560;
/** `.log-body`'s `padding-right`. */
const BODY_INSET = 8;

/** One `li` of `.log-notes`: the accent marker in its own column, the note hanging beside it. */
function noteItem(html: string, size: number, lineHeight: number, m: TextMeasurer): Widget {
  // A bare paragraph would claim the whole row; in a stretching column it takes what is left.
  return row(
    [
      label('•', { size, colorOverride: rgba(ACCENT, 1), lineHeight }),
      panel([paragraph('', { size, color: 'inkDim', lineHeight, spans: markupSpans(html, INK) })], {
        padding: 0,
        gap: 0,
        bg: false,
        stroke: false,
        stretch: true,
      }),
    ],
    { gap: Math.max(0, size * 1.15 - m.measure('•', size)), align: 'start', justify: 'start' },
  );
}

export function changelogTree(
  actions: ChangelogActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const phone = width <= PHONE_MAX;
  const copy = dict().changelog;
  const last = copy.versions.length - 1;
  const noteSize = phone ? 13.5 : 14;
  const noteLine = phone ? 1.65 : 1.7;

  // Every entry under the one on top is history, and reads a step quieter than what is new.
  const body: [number, Widget][] = copy.versions.flatMap((entry, index) => {
    const latest = index === 0;
    const ink = latest ? INK : INK_DIM;
    const versionSize = phone ? 16 : 18;
    const titleSize = phone ? (latest ? 15.5 : 15) : 17;
    const head = row(
      [
        label(`v${entry.version}`, {
          size: versionSize,
          weight: '800',
          spacing: versionSize * 0.06,
          lineHeight: 1.2,
          colorOverride: rgba(latest ? ACCENT : 0x9fb0cf, 1),
        }),
        label(entry.date, { size: 12, color: 'inkFaint', spacing: 1.44, lineHeight: 1.5 }),
        ...(latest ? [chip(copy.latest, ACCENT, { size: 10, padH: 8, padV: 1 })] : []),
      ],
      { gap: 12, rowGap: 4, align: 'baseline', wrap: true, justify: 'start' },
    );
    return [
      // A hairline over every entry but the first, then its 16px of padding — 2px over the first.
      ...(index === 0 ? [] : [[0, rule(0xffffff, false, 4, 4, 0.1)] as [number, Widget]]),
      [index === 0 ? 2 : 16, head],
      [
        8,
        label(entry.title, {
          size: titleSize,
          weight: '700',
          spacing: titleSize * 0.04,
          lineHeight: 1.35,
          colorOverride: ink,
        }),
      ],
      ...entry.notes.map(
        (note, i) => [i === 0 ? 8 : 5, noteItem(note, noteSize, noteLine, m)] as [number, Widget],
      ),
      // 18px of padding under the notes (46px under the last entry, room for the web's fade).
      [index === last ? 51 : 23, spacer(0)],
    ];
  });

  const frame: DialogFrame = {
    head: dialogHead(`CHANGELOG · v${APP_VERSION}`, copy.title, { sub: copy.sub, viewportH: height }),
    // `.log-body`'s 14px top margin rides on the head's 20px; its 4px under, on the foot's 24px.
    headGap: 34,
    body: panel([ruled(body)], { padding: 0, bleed: -BODY_INSET, gap: 0, bg: false, stroke: false }),
    foot: [backButton(t('changelog.close'), actions.back)],
    footGap: 28,
    boxWidth: Math.min(720, width * 0.94, width - 28),
  };
  return dialogScreen(frame, width, height, m);
}

/** True until the release notes of the running version have been shown on this device. */
export function changelogUnseen(settings: { changelogSeen: string }): boolean {
  return settings.changelogSeen !== APP_VERSION;
}
