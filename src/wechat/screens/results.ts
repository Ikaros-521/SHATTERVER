/**
 * The results screen (结算) as a widget tree.
 *
 * Mirrors the DOM dialog at canvas fidelity: the centred head (outcome eyebrow, title, the sub
 * line), the stat tiles two to a line with the score lit in the accent, the 星尘 payout line, the
 * cloud-upload status line, the loss in words — the red-framed readout of the last hit, the
 * final seconds, the shield's losses and the damage's make-up — and the footer's grid of
 * buttons. Over the 星尘 line, a scored run offers the build lab's route for the build it
 * settled with (the DOM `#over-research`). Pure view — the shell assembles the model from the
 * settled session and owns the upload, updating `uploadLine` as the submit settles.
 */

import { t } from '../../core/i18n';
import { formatNumber, formatScore, formatTime } from '../../core/math';
import type { EconomyPayout, RunRecord } from '../../core/storage';
import { difficultyOf } from '../../game/difficulty';
import { relicTitle } from '../../game/economy/relics';
import { difficultyName } from '../../i18n/content';
import { UPGRADE_MAP } from '../../game/upgrades/defs';
import { upgradeColor } from '../../game/upgrades/present';
import type { CauseData } from '../../ui/causeText';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import { labLink, type LabLinkModel } from '../../ui/canvas/lablink';
import { rgba } from '../../ui/canvas/theme';
import {
  button,
  label,
  meter,
  panel,
  paragraph,
  row,
  rule,
  sigil,
  spacer,
  type Widget,
} from '../../ui/canvas/widgets';
import {
  dialogHead,
  dialogPadX,
  dialogScreen,
  dialogWidth,
  footGrid,
  noteLine,
  vh,
  type DialogFrame,
} from './frame';

const ACCENT = 0x27e0ff;
const DANGER = 0xff3d5a;

export interface ResultsModel {
  won: boolean;
  /** The run entry, null when the run did not score (debug/deep start). */
  record: RunRecord | null;
  fresh: string[];
  rank: { rank: number; total: number } | null;
  payout: EconomyPayout | null;
  /** The cloud upload's current line, or null to hide the row (`uploadOk` tints it). */
  uploadLine: string | null;
  uploadOk: boolean;
  /** The run's final build (upgrade ids and levels). */
  build: { id: string; level: number }[];
  /**
   * The loss, in words (`ui/causeText.ts` built it before the session was let go): the
   * structured readout the DOM results draws from, the same lines flattened for plain-text
   * surfaces, the narrator line, and the diagnostics text for the copy button. Null on a won
   * run, or where the shell predates the log.
   */
  cause?: {
    heading: string;
    lines: string[];
    quote: string | null;
    diag: string;
    data: CauseData;
  } | null;
  /** The build lab's route for this run's build (null or absent hides the link). */
  research?: LabLinkModel | null;
}

export interface ResultsActions {
  retry(): void;
  menu(): void;
  /** Into the build lab, from the route link over the 星尘 line. */
  research?(): void;
  /** Opens the local records screen (the DOM results' 查看战绩). */
  history(): void;
  /** Opens the cloud leaderboard (the DOM results' 云端榜单). */
  cloud(): void;
  /** Copies the run's diagnostics to the system clipboard, where the shell supports it. */
  copyDiag?(): void;
}

export function resultsTree(
  model: ResultsModel,
  actions: ResultsActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const record = model.record;
  const tier = record ? difficultyOf(record.difficulty) : undefined;
  const tierSuffix =
    tier && tier.id !== 'standard' ? t('over.diffSuffix', { name: difficultyName(tier) }) : '';
  const head = dialogHead(
    model.won ? 'CAMPAIGN COMPLETE' : 'RUN TERMINATED',
    model.won ? t('over.titleWon') : t('over.titleLost'),
    {
      // An unscored run (a debug start) has no level to stop at: the title stands alone.
      ...(record
        ? {
            sub: model.won
              ? `${t('over.subWon')}${tierSuffix ? `（${difficultyName(tier!)}）` : ''}`
              : `${tierSuffix}${record.mode === 'campaign' ? t('over.campaignMode') : t('over.endlessMode')} · ${t('over.stopAt', { code: record.mode === 'campaign' ? `${record.code} ` : '', name: record.name })}`,
          }
        : {}),
      centre: true,
      tint: model.won ? 'accent' : 'danger',
      viewportH: height,
    },
  );

  const body: Widget[] = [];

  // The `.tiles` (two to a line on a phone): a tracked caption over a big tabular value, the
  // score tile lit in the accent with its record/rank note under it.
  if (record) {
    const scoreNote = model.fresh.includes('score')
      ? t('over.newRecord')
      : model.rank && model.rank.total > 1
        ? t('over.rankNote', { rank: model.rank.rank, total: model.rank.total })
        : undefined;
    const levelText = record.mode === 'campaign' ? record.code : t('over.endlessLevel', { n: record.level });
    const tiles: [string, string, string?][] = [
      [t('over.tileScore'), formatScore(record.score), scoreNote],
      [t('over.tileLevel'), levelText, model.fresh.includes('level') ? t('over.newRecord') : undefined],
      [t('over.tileDamage'), formatNumber(record.damage)],
      [t('over.tileCombo'), String(record.combo)],
      [t('over.tileBricks'), formatNumber(record.kills)],
      [t('over.tileTime'), formatTime(record.time)],
    ];
    const valueSize = vh(22, 0.034, 34, height);
    const tile = (caption: string, value: string, note: string | undefined, accent: boolean): Widget =>
      panel(
        [
          label(caption, { size: 11, weight: '700', color: 'inkFaint', spacing: 11 * 0.26 }),
          spacer(4),
          label(value, {
            size: valueSize,
            weight: '800',
            lineHeight: 1.1,
            ...(accent ? { colorOverride: rgba(ACCENT, 1), glow: rgba(ACCENT, 0.6), glowBlur: 20 } : {}),
          }),
          ...(note
            ? [
                spacer(4),
                label(note, { size: 11, weight: '800', color: 'gold', spacing: 11 * 0.2, lineHeight: 1.5 }),
              ]
            : []),
        ],
        {
          paddingX: 12,
          paddingTop: 10,
          paddingBottom: 10,
          stretch: true,
          box: { fill: 'rgba(255, 255, 255, 0.03)', stroke: 'rgba(255, 255, 255, 0.09)', strokeW: 1 },
        },
      );
    for (let i = 0; i < tiles.length; i += 2) {
      body.push(
        row(
          tiles.slice(i, i + 2).map(([caption, value, note], j) => tile(caption, value, note, i + j === 0)),
          { gap: 8, align: 'start' },
        ),
      );
      if (i + 2 < tiles.length) body.push(spacer(8));
    }
    body.push(spacer(10));
  }

  // `#over-research`: the lab's route this run's build points at, a 14px break under the tiles.
  if (model.research) {
    body.push(spacer(14), labLink(model.research, () => actions.research?.()));
  }

  // The 星尘 payout (`.over-stardust`): one gold total, its parts beside it on the baseline —
  // under it when they cannot share the line — and the halving note when capped.
  if (model.payout && model.payout.total > 0) {
    const parts: string[] = [t('shop.earnedRun', { n: model.payout.runPaid })];
    if (model.payout.gift > 0) parts.push(t('shop.earnedGift', { n: model.payout.gift }));
    if (model.payout.firstUse > 0) parts.push(t('shop.earnedFirstUse', { n: model.payout.firstUse }));
    if (model.payout.milestones > 0) parts.push(t('shop.earnedMilestone', { n: model.payout.milestones }));
    if (model.payout.missions > 0) parts.push(t('shop.earnedDaily', { n: model.payout.missions }));
    if (model.payout.achievements > 0)
      parts.push(t('shop.earnedAchievements', { n: model.payout.achievements }));
    if (model.payout.relic) parts.push(t('shop.relicFound', { name: relicTitle(model.payout.relic) }));
    const total = t('shop.earnedLine', { n: model.payout.total });
    const partsText = parts.join(' · ');
    const totalW = m.measure(total, 17, '700');
    const partsW = m.measure(partsText, 12.5, '400');
    const innerW = dialogWidth(width) - dialogPadX(width) * 2;
    const gold = { size: 17, weight: '700', color: 'gold' as const, lineHeight: 1.5 };
    const dim = { size: 12.5, color: 'inkDim' as const, lineHeight: 1.5 };
    body.push(
      totalW + 14 + partsW <= innerW
        ? row([label(total, gold), label(partsText, dim)], { gap: 14, align: 'end', justify: 'start' })
        : panel([label(total, gold), label(partsText, dim)], {
            padding: 0,
            gap: 4,
            bg: false,
            stroke: false,
          }),
    );
    if (model.payout.halved) {
      body.push(label(t('shop.earnedHalved'), { size: 12, color: 'inkFaint', lineHeight: 1.5 }));
    }
  }

  // The cloud upload's one line (`.over-cloud`): the shared note — an accent edge, pink-red and
  // in pink on a warning.
  if (model.uploadLine !== null) {
    body.push(
      spacer(10),
      noteLine(
        model.uploadLine,
        {
          tone: model.uploadOk ? 'ok' : 'warn',
          size: 12.5,
          width: dialogWidth(width) - dialogPadX(width) * 2,
        },
        m,
      ),
    );
  }

  // The loss, in words (the DOM `#over-cause`): one red-framed readout.
  const cause = model.cause;
  if (
    cause &&
    (cause.data.last ||
      cause.data.timeline.length > 0 ||
      cause.data.taken.length > 0 ||
      cause.data.dealt.length > 0)
  ) {
    body.push(spacer(14), causePanel(cause.data, width, m));
  }

  // The `.results-build`: the FINAL BUILD sigil grid, strongest first.
  if (model.build.length > 0) {
    body.push(
      spacer(22),
      label('FINAL BUILD', { size: 11, color: 'accent', weight: '700', alpha: 0.85, spacing: 3 }),
      spacer(8),
      row(
        model.build.map((entry) => {
          const def = UPGRADE_MAP[entry.id];
          // The DOM `.sigil-tile`: the mark in a small lit square, its level at the corner.
          return panel(
            [
              sigil(entry.id, def ? upgradeColor(def.tags, def.rarity) : 0xeaf2ff, 40),
              label(String(entry.level), { size: 10, weight: '800', color: 'gold', align: 'right' }),
            ],
            { padding: 3, gap: 0, fit: true },
          );
        }),
        { gap: 8, align: 'start', justify: 'start', wrap: true },
      ),
    );
  }

  const frame: DialogFrame = {
    head,
    body: panel(body, { padding: 0, gap: 0, bg: false, stroke: false }),
    foot: footGrid([
      button(t('over.retry'), actions.retry, {
        variant: 'primary',
        size: 15,
        paddingH: 10,
        padV: 12,
        stretch: true,
      }),
      button(t('over.viewHistory'), actions.history, {
        variant: 'ghost',
        size: 15,
        paddingH: 10,
        padV: 12,
        stretch: true,
      }),
      ...(actions.copyDiag
        ? [
            button(t('over.copyDiag'), actions.copyDiag, {
              variant: 'ghost',
              size: 15,
              paddingH: 10,
              padV: 12,
              stretch: true,
            }),
          ]
        : []),
      button(t('over.cloudBoard'), actions.cloud, {
        variant: 'ghost',
        size: 15,
        paddingH: 10,
        padV: 12,
        stretch: true,
      }),
      button(t('over.backToMenu'), actions.menu, {
        variant: 'ghost',
        size: 15,
        paddingH: 10,
        padV: 12,
        stretch: true,
      }),
    ]),
    // The web's results page is one flow (the DOM `.screen` scrolls the whole dialog), and the
    // hit log needs that room: under a pinned head and foot on a notched phone its body is only
    // ~390px tall — less than the tiles, the payout and the upload line together — and the hit
    // log's top border was all that showed above the buttons.
    scrollAll: true,
  };
  return dialogScreen(frame, width, height, m);
}

/**
 * `#over-cause`: the red-framed column — the hit that ended the run, the final seconds as a
 * dotted list, the shield's losses and the damage's make-up as proportion bars, the tip, and the
 * narrator's last word under a hairline.
 */
function causePanel(data: CauseData, width: number, m: TextMeasurer): Widget {
  const innerW = dialogWidth(width) - dialogPadX(width) * 2 - 32;
  // A caption column: tracked small print, never narrower than the DOM's 74px floor.
  const cap = (text: string, spacing: number): Widget =>
    panel([label(text, { size: 11, weight: '700', color: 'inkFaint', spacing })], {
      padding: 0,
      fit: true,
      minWidth: 74,
      bg: false,
      stroke: false,
    });
  const rows: Widget[] = [];

  if (data.last) {
    rows.push(
      row(
        [
          cap(t('over.causeLast'), 11 * 0.18),
          label(data.last.text, {
            size: 15,
            weight: '800',
            colorOverride: rgba(data.last.color, 1),
            lineHeight: 1.5,
          }),
          spacer(10, { flex: true }),
          label(`${formatNumber(data.last.prev)}→${formatNumber(data.last.hp)}`, {
            size: 12.5,
            color: 'inkDim',
          }),
        ],
        { gap: 10, align: 'center' },
      ),
    );
  }

  if (data.timeline.length > 0) {
    const list = data.timeline.map((entry) => {
      const color = rgba(entry.color, 1);
      return row(
        [
          // The 7px dot with its own light.
          panel([], {
            paddingX: 3.5,
            paddingTop: 3.5,
            paddingBottom: 3.5,
            fit: true,
            box: { fill: color, pill: true, glow: rgba(entry.color, 0.7), glowBlur: 8 },
          }),
          panel([label(entry.when, { size: 12, color: 'inkFaint', lineHeight: 22 / 12 })], {
            padding: 0,
            fit: true,
            minWidth: 52,
            bg: false,
            stroke: false,
          }),
          label(entry.label, { size: 13, color: 'inkDim', lineHeight: 22 / 13 }),
          spacer(0, { flex: true }),
          // The cost pill: dark, the number in the hit's colour.
          panel(
            [
              label(`-${formatNumber(entry.amount)}`, {
                size: 12,
                weight: '800',
                colorOverride: color,
                lineHeight: 18 / 12,
              }),
            ],
            {
              paddingX: 9,
              paddingTop: 2,
              paddingBottom: 2,
              fit: true,
              box: { fill: 'rgba(0, 0, 0, 0.22)', pill: true },
            },
          ),
          label(`${formatNumber(entry.prev)}→${formatNumber(entry.hp)}`, { size: 12.5, color: 'inkDim' }),
        ],
        // Left-placed however it is aligned vertically (a row's `align` would centre it across too).
        { gap: 8, align: 'center', justify: 'start' },
      );
    });
    rows.push(
      spacer(2),
      label(t('over.causeTimeline'), { size: 11, weight: '700', color: 'inkFaint', spacing: 11 * 0.26 }),
      row([spacer(4), panel(list, { padding: 0, gap: 3, bg: false, stroke: false })], {
        gap: 0,
        align: 'start',
      }),
    );
  }

  // A `.cause-share` line: caption, bar, counts — the counts drop under when the three cannot
  // share the line (the DOM's `flex-wrap`).
  const share = (caption: string, segments: { color: number; share: number }[], counts: string): Widget[] => {
    const countsW = m.measure(counts, 12.5, '400');
    const onOneLine = 74 + 10 + 100 + 10 + countsW <= innerW;
    const line = (withCounts: boolean): Widget =>
      row(
        [
          cap(caption, 11 * 0.18),
          meter(segments, 8),
          ...(withCounts ? [label(counts, { size: 12.5, color: 'inkDim', lineHeight: 1.5 })] : []),
        ],
        { gap: 10, align: 'center' },
      );
    return onOneLine
      ? [line(true)]
      : [line(false), label(counts, { size: 12.5, color: 'inkDim', lineHeight: 1.5 })];
  };
  const takenTotal = data.taken.reduce((sum, part) => sum + part.amount, 0);
  if (takenTotal > 0) {
    rows.push(
      ...share(
        t('over.causeTaken'),
        data.taken.map((part) => ({ color: part.color, share: part.amount })),
        data.taken.map((part) => `${part.label} ${formatNumber(part.amount)}`).join(' · '),
      ),
    );
  }
  if (data.dealt.reduce((sum, part) => sum + part.pct, 0) > 0) {
    rows.push(
      ...share(
        t('over.causeDealt'),
        data.dealt.map((part) => ({ color: part.color, share: part.pct })),
        data.dealt.map((part) => `${part.label} ${Math.round(part.pct * 100)}%`).join(' · '),
      ),
    );
  }
  if (data.tip) rows.push(paragraph(data.tip, { size: 12.5, color: 'inkDim', lineHeight: 1.5 }));
  if (data.quote) {
    rows.push(
      row([rule(0xffffff, false)], { gap: 0, align: 'start' }),
      paragraph(`「${data.quote}」`, { size: 13, color: 'inkFaint', align: 'center', lineHeight: 1.5 }),
    );
  }

  return panel(rows, {
    paddingX: 16,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 8,
    box: { fill: 'rgba(255, 61, 90, 0.045)', stroke: rgba(DANGER, 0.35), strokeW: 1 },
  });
}
