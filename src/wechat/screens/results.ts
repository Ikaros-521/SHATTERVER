/**
 * The results screen (结算) as a widget tree.
 *
 * Mirrors the DOM dialog at canvas fidelity: outcome eyebrow and title, the score headline with
 * its record/rank note, the six stat tiles, the 星尘 payout line, the cloud-upload status line,
 * and the retry/menu pair. Pure view — the shell assembles the model from the settled session
 * and owns the upload, updating `uploadLine` as the submit settles.
 */

import { t } from '../../core/i18n';
import { formatNumber, formatScore, formatTime } from '../../core/math';
import type { EconomyPayout, RunRecord } from '../../core/storage';
import { difficultyOf } from '../../game/difficulty';
import { relicTitle } from '../../game/economy/relics';
import { UPGRADE_MAP } from '../../game/upgrades/defs';
import { upgradeColor } from '../../game/upgrades/present';
import { difficultyName } from '../../i18n/content';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import {
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  row,
  scroll,
  sigil,
  spacer,
  type ScrollWidget,
  type Widget,
} from '../../ui/canvas/widgets';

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
  /** The run's final build (upgrade ids and levels), for the FINAL BUILD sigil grid. */
  build: { id: string; level: number }[];
  /**
   * The loss, in words (`ui/causeText.ts` built it before the session was let go): the cause
   * lines pre-localized, the narrator line, and the diagnostics text for the copy button. Null
   * on a won run, or where the shell predates the log.
   */
  cause?: { heading: string; lines: string[]; quote: string | null; diag: string } | null;
}

export interface ResultsActions {
  retry(): void;
  menu(): void;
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
  const pad = Math.max(16, Math.min(26, width * 0.045));
  const record = model.record;
  const children: Widget[] = [];

  if (record) {
    const tier = difficultyOf(record.difficulty);
    const tierSuffix = tier.id !== 'standard' ? t('over.diffSuffix', { name: difficultyName(tier) }) : '';
    // The DOM `.results-head`: the outcome, the title and the sub line, all centred.
    children.push(
      label(model.won ? 'CAMPAIGN COMPLETE' : 'RUN TERMINATED', {
        size: 11,
        color: model.won ? 'accent' : 'danger',
        weight: '700',
        alpha: 0.85,
        align: 'center',
        spacing: 3,
      }),
      label(model.won ? t('over.titleWon') : t('over.titleLost'), {
        size: 28,
        weight: '900',
        align: 'center',
      }),
      paragraph(
        model.won
          ? `${t('over.subWon')}${tierSuffix ? `（${difficultyName(tier)}）` : ''}`
          : `${tierSuffix}${record.mode === 'campaign' ? t('over.campaignMode') : t('over.endlessMode')} · ${t('over.stopAt', { code: record.mode === 'campaign' ? `${record.code} ` : '', name: record.name })}`,
        { size: 12, color: 'inkDim', align: 'center' },
      ),
      spacer(10),
    );

    // The DOM `.tiles`: three to a row, big tabular values, the score tile lit in the accent
    // with its record/rank note under it.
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
    for (let i = 0; i < tiles.length; i += 3) {
      children.push(
        row(
          tiles.slice(i, i + 3).map(([caption, value, note], j) => statTile(caption, value, note, i + j === 0)),
          { gap: 8, align: 'start' },
        ),
      );
    }

    // The 星尘 payout: one gold total, its parts after it, the halving note when capped.
    if (model.payout && model.payout.total > 0) {
      const parts: string[] = [t('shop.earnedRun', { n: model.payout.runPaid })];
      if (model.payout.gift > 0) parts.push(t('shop.earnedGift', { n: model.payout.gift }));
      if (model.payout.firstUse > 0) parts.push(t('shop.earnedFirstUse', { n: model.payout.firstUse }));
      if (model.payout.milestones > 0) {
        parts.push(t('shop.earnedMilestone', { n: model.payout.milestones }));
      }
      if (model.payout.missions > 0) parts.push(t('shop.earnedDaily', { n: model.payout.missions }));
      if (model.payout.achievements > 0) {
        parts.push(t('shop.earnedAchievements', { n: model.payout.achievements }));
      }
      if (model.payout.relic) parts.push(t('shop.relicFound', { name: relicTitle(model.payout.relic) }));
      children.push(
        spacer(4),
        label(t('shop.earnedLine', { n: model.payout.total }), {
          size: 17,
          color: 'gold',
          weight: '800',
          align: 'center',
        }),
        paragraph(parts.join(' · '), { size: 11, color: 'inkFaint', align: 'center' }),
        ...(model.payout.halved
          ? [paragraph(t('shop.earnedHalved'), { size: 11, color: 'inkFaint', align: 'center' })]
          : []),
      );
    }

    if (model.uploadLine !== null) {
      children.push(
        paragraph(model.uploadLine, {
          size: 12,
          color: model.uploadOk ? 'inkDim' : 'gold',
          alpha: 0.9,
          align: 'center',
        }),
      );
    }

    // The loss, in words (the DOM `#over-cause`): the heading, the pre-built lines in a quiet
    // panel, the narrator line under it, and the copy button in the scroll body — the pinned
    // footer keeps its own three buttons and stays untouched.
    if (model.cause) {
      if (model.cause.lines.length > 0) {
        children.push(
          spacer(8),
          label(model.cause.heading, {
            size: 11,
            color: 'danger',
            weight: '700',
            alpha: 0.9,
            align: 'center',
            spacing: 3,
          }),
          panel(
            model.cause.lines.map((line) => paragraph(line, { size: 12, color: 'inkDim' })),
            { padding: 10, gap: 4, bg: true, stroke: false },
          ),
        );
      }
      if (model.cause.quote) {
        children.push(
          paragraph(`「${model.cause.quote}」`, { size: 12, color: 'inkFaint', align: 'center' }),
        );
      }
      if (actions.copyDiag) {
        children.push(
          spacer(4),
          button(t('over.copyDiag'), actions.copyDiag, { variant: 'ghost', size: 13, stretch: true }),
        );
      }
    }

    // The DOM `.results-build`: the FINAL BUILD sigil grid, strongest first.
    if (model.build.length > 0) {
      children.push(
        spacer(6),
        label('FINAL BUILD', { size: 11, color: 'accent', weight: '700', alpha: 0.85, align: 'center', spacing: 3 }),
        spacer(2),
        row(
          model.build.map((entry) => {
            const def = UPGRADE_MAP[entry.id];
            // The DOM `.sigil-tile`: the mark in a small lit square, its level at the corner.
            return panel(
              [
                sigil(entry.id, def ? upgradeColor(def.tags, def.rarity) : 0xeaf2ff, 40),
                label(String(entry.level), { size: 10, weight: '800', color: 'gold', align: 'right' }),
              ],
              { padding: 3, gap: 0, bg: true, stroke: false, fit: true },
            );
          }),
          { gap: 8, align: 'start', justify: 'center', wrap: true },
        ),
      );
    }
  } else {
    // An unscored run (debug start): the outcome, then nothing else to settle.
    children.push(
      label(model.won ? t('over.titleWon') : t('over.titleLost'), { size: 28, weight: '900', align: 'center' }),
      paragraph(model.won ? t('over.subWon') : t('over.titleLost'), { size: 12, color: 'inkDim', align: 'center' }),
    );
  }

  // The body scrolls under a pinned footer (the DOM dialog scrolls its content the same way):
  // a long build or a tall phone's stats must never push the buttons off the screen. Two-pass
  // layout fits the viewport to whatever the footer actually measures.
  const build = (viewportH: number): Widget =>
    panel(
      [
        scroll(panel(children, { padding: 0, gap: 6, bg: false, stroke: false }), viewportH),
        spacer(10),
        button(t('over.retry'), actions.retry, { variant: 'primary', size: 15, stretch: true }),
        spacer(4),
        // The DOM footer's secondary entries, as one pair of ghost buttons.
        row(
          [
            button(t('over.viewHistory'), actions.history, { variant: 'ghost', size: 13, stretch: true }),
            button(t('over.cloudBoard'), actions.cloud, { variant: 'ghost', size: 13, stretch: true }),
          ],
          { gap: 8, align: 'start' },
        ),
        spacer(4),
        button(t('over.backToMenu'), actions.menu, { variant: 'ghost', size: 15, stretch: true }),
      ],
      { padding: pad, gap: 6, bg: false, stroke: false },
    );
  const probe = build(height);
  layoutWidget(probe, 0, 0, width, m);
  const probeScroller = (probe as { children: Widget[] }).children[0] as ScrollWidget;
  const overhead = probe.h - probeScroller.viewportH;
  const root = build(Math.max(120, height - overhead));
  layoutWidget(root, 0, 0, width, m);
  return root;
}

/** One DOM `.tile`: the tracked caption over a big tabular value, and its record note. */
function statTile(caption: string, value: string, note: string | undefined, accent: boolean): Widget {
  return panel(
    [
      label(caption, { size: 11, weight: '700', color: 'inkFaint', spacing: 2.5 }),
      label(value, {
        size: 24,
        weight: '800',
        color: 'ink',
        ...(accent ? { colorOverride: '#27e0ff', glow: 'rgba(39, 224, 255, 0.6)' } : {}),
      }),
      ...(note ? [label(note, { size: 11, weight: '800', color: 'gold', spacing: 2 })] : []),
    ],
    { padding: 12, gap: 4, bg: true, stroke: true, stretch: true },
  );
}
