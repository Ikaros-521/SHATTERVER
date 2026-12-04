/**
 * The records screen (战绩排行) as a widget tree.
 *
 * Mirrors the DOM dialog piece by piece: the head (eyebrow, title, the run-count summary), the
 * campaign|endless tabs, the ranked rows — best first, the latest one lit — and the back button
 * under them. A row is the DOM `.rank-row`: a 58px rank badge in its medal colour, the score with
 * its chips and the run's build pushed to the right edge, and one meta line that ends in an
 * ellipsis. Rows are rebuilt from `records.history` on every show, exactly like the DOM rebuilds
 * its body.
 */

import { t } from '../../core/i18n';
import { formatNumber, formatScore, formatTime } from '../../core/math';
import type { RunRecord, SaveData } from '../../core/storage';
import { difficultyName } from '../../i18n/content';
import { difficultyOf } from '../../game/difficulty';
import { UPGRADE_MAP } from '../../game/upgrades/defs';
import { RARITY_INFO, upgradeColor } from '../../game/upgrades/present';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  chip,
  label,
  panel,
  paragraph,
  row,
  sigil,
  spacer,
  type ChipWidget,
  type LabelWidget,
  type Widget,
} from '../../ui/canvas/widgets';
import {
  backButton,
  dialogHead,
  dialogPadX,
  dialogScreen,
  dialogWidth,
  rankBadge,
  tabButton,
  type DialogFrame,
} from './frame';

const ACCENT = 0x27e0ff;
/** The DOM `.history-body`'s right padding: the rows stop this far short of the head's column. */
const BODY_GAP = 8;

export interface HistoryState {
  tab: 'campaign' | 'endless';
}

export interface HistoryActions {
  back(): void;
  setTab(tab: 'campaign' | 'endless'): void;
}

export function historyTree(
  save: SaveData,
  state: HistoryState,
  actions: HistoryActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const records = save.records;
  const newest = records.history.reduce((max, entry) => Math.max(max, entry.date), 0);

  const rows = records.history
    .filter((entry) => entry.mode === state.tab)
    .sort((a, b) => b.score - a.score || b.date - a.date);

  const summary = t('history.summary', {
    runs: records.runs,
    wins: records.wins,
    bricks: formatNumber(records.bricks),
  });

  // `.tabs`: bare text tabs 4px apart, the chosen one in the accent with its underline; 14px
  // of air under the row before the body.
  const body: Widget[] = [
    row(
      [
        tabButton(t('history.tabCampaign'), state.tab === 'campaign', () => actions.setTab('campaign')),
        tabButton(t('history.tabEndless'), state.tab === 'endless', () => actions.setTab('endless')),
      ],
      {
        gap: 4,
        align: 'start',
      },
    ),
    spacer(14),
  ];
  // The row's main column: the box, its padding, the badge column and the gap.
  const mainW = dialogWidth(width) - dialogPadX(width) * 2 - BODY_GAP - 32 - 58 - 14;
  if (rows.length === 0) {
    // `.history-empty`: a centred, tracked line with 48px of air above and below.
    body.push(
      panel(
        [
          paragraph(state.tab === 'campaign' ? t('history.emptyCampaign') : t('history.emptyEndless'), {
            size: 14,
            color: 'inkFaint',
            align: 'center',
          }),
        ],
        {
          paddingTop: 48,
          paddingBottom: 48,
          bg: false,
          stroke: false,
        },
      ),
    );
  } else {
    rows.forEach((entry, index) => {
      if (index > 0) body.push(spacer(8));
      body.push(rowWidget(entry, index, newest, mainW, m));
    });
  }

  const frame: DialogFrame = {
    head: dialogHead('RECORDS', t('history.title'), { sub: summary, viewportH: height }),
    body: panel(body, { padding: 0, bleed: -BODY_GAP, gap: 0, bg: false, stroke: false }),
    foot: [backButton(t('common.back'), actions.back)],
  };
  return dialogScreen(frame, width, height, m);
}

/** One ranked run: the DOM `.rank-row` — rank badge, score + chips + build icons, one meta line. */
function rowWidget(entry: RunRecord, index: number, newest: number, mainW: number, m: TextMeasurer): Widget {
  const rank = index + 1;
  const fresh = entry.date === newest && newest > 0;
  const where =
    entry.mode === 'campaign'
      ? t(entry.won ? 'history.whereWon' : 'history.whereLost', { code: entry.code, name: entry.name }).trim()
      : t('history.whereEndless', { level: entry.level });
  const meta = t('history.metaRow', {
    where,
    combo: formatNumber(entry.combo),
    damage: formatNumber(entry.damage),
    time: formatTime(entry.time),
    date: dateLabel(entry.date),
  });

  // The top three badges (and the champion's score) take their medal colours.
  const medal = rank === 1 ? 0xffd24a : rank === 2 ? 0xcdd7ea : rank === 3 ? 0xd99a6c : null;
  const scoreColor = rank === 1 ? 0xffd24a : ACCENT;

  // The score and its chips lead the line (`.rank-scoreline`, 10px apart).
  const chipOpts = { size: 10, padH: 8, padV: 2, outline: true } as const;
  const lead: (LabelWidget | ChipWidget)[] = [
    label(formatScore(entry.score), {
      size: 25,
      weight: '800',
      lineHeight: 1.1,
      colorOverride: rgba(scoreColor, 1),
      glow: rgba(scoreColor, 0.4),
      glowBlur: 16,
    }),
  ];
  if (entry.difficulty !== 'standard') {
    const tier = difficultyOf(entry.difficulty);
    lead.push(chip(difficultyName(tier), tier.color, chipOpts));
  }
  if (entry.won) lead.push(chip('WIN', 0xffd24a, chipOpts));
  if (fresh) lead.push(chip(t('history.chipLatest'), ACCENT, chipOpts));

  // `.rank-build`: the run's build, strongest first, pushed to the right edge with `margin-left:
  // auto` — 20px marks 3px apart, the overflow counted. A phone's scoreline wraps: marks that
  // cannot stand beside the score drop to a line of their own, flush right.
  const build = Object.entries(entry.build)
    .map(([id, level]) => ({ def: UPGRADE_MAP[id], level }))
    .filter(
      (item): item is { def: NonNullable<(typeof UPGRADE_MAP)[string]>; level: number } =>
        item.def !== undefined && item.level > 0,
    )
    .sort((a, b) => RARITY_INFO[b.def.rarity].rank - RARITY_INFO[a.def.rarity].rank);
  const count = build.length;
  const groupW = (shown: number): number =>
    shown * 20 +
    3 * Math.max(0, shown - 1) +
    (shown < count ? 3 + m.measure(`+${count - shown}`, 11, '700') : 0);
  const group = (shown: number): Widget[] => {
    const icons: Widget[] = build
      .slice(0, shown)
      .map(({ def }) => sigil(def.id, upgradeColor(def.tags, def.rarity), 20));
    if (shown < count) icons.push(label(`+${count - shown}`, { size: 11, weight: '700', color: 'inkFaint' }));
    return icons;
  };
  const leadW =
    lead.reduce((sum, widget) => {
      if (widget.kind === 'chip')
        return sum + m.measure(widget.text, 10, '800') + 2.2 * (Array.from(widget.text).length - 1) + 18;
      return sum + m.measure(widget.text, widget.size, widget.weight);
    }, 0) +
    10 * (lead.length - 1);

  const scoreline: Widget[] = [];
  if (count === 0) {
    scoreline.push(row(lead, { gap: 10, align: 'center', justify: 'start' }));
  } else if (groupW(count) <= mainW - leadW - 10) {
    // All on one line: the marks take whatever the score leaves, at the right edge.
    scoreline.push(
      row(
        [
          ...lead,
          spacer(0, { flex: true }),
          row(group(count), { gap: 3, align: 'center', justify: 'start' }),
        ],
        { gap: 10, align: 'center', justify: 'start' },
      ),
    );
  } else {
    // Wrapped: as many marks as a whole line of the column holds.
    let shown = count;
    while (shown > 1 && groupW(shown) > mainW) shown--;
    scoreline.push(
      row(lead, { gap: 10, align: 'center', justify: 'start' }),
      row([spacer(0, { flex: true }), row(group(shown), { gap: 3, align: 'center', justify: 'start' })], {
        gap: 10,
        align: 'center',
        justify: 'start',
      }),
    );
  }

  const main = panel(
    [
      ...scoreline,
      spacer(4),
      label(meta, { size: 12.5, color: 'inkFaint', spacing: 12.5 * 0.04, lineHeight: 1.5, ellipsize: true }),
    ],
    { padding: 0, gap: 10, bg: false, stroke: false, stretch: true },
  );

  return panel([row([rankBadge(rank, 58, medal), main], { gap: 14, align: 'center', justify: 'start' })], {
    paddingX: 16,
    paddingTop: 12,
    paddingBottom: 12,
    // The latest run's row is lit in the accent, like `.rank-row.fresh`.
    box: fresh
      ? {
          fill: 'rgba(255, 255, 255, 0.025)',
          stroke: rgba(ACCENT, 0.55),
          strokeW: 1,
          glow: rgba(ACCENT, 0.14),
          glowBlur: 18,
        }
      : { fill: 'rgba(255, 255, 255, 0.025)', stroke: 'rgba(255, 255, 255, 0.07)', strokeW: 1 },
  });
}

/** `MM.DD hh:mm`, same shape as the DOM build's date label. */
function dateLabel(date: number): string {
  const d = new Date(date);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
