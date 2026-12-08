/**
 * The cloud leaderboard screen as a widget tree.
 *
 * Mirrors the DOM dialog (`ui/cloud.ts`): the head (eyebrow, title, the sub line), the nickname
 * field with its primary 保存昵称 button, the helper note under it with its coloured edge, the
 * board tabs, the ranked rows — the player's own lit and tagged 「你」 — and the footer's count
 * line beside the back button. Reads arrive asynchronously from the channel, so the tree is a
 * pure function of the shell's cache: `views[tab] === undefined` is the loading wording, `null`
 * the offline one, an array the ranked rows. Nickname editing rides the system keyboard
 * (`wx.showKeyboard`): the field and the button both open it, and the shell submits on confirm.
 */

import { t } from '../../core/i18n';
import { formatNumber, formatScore } from '../../core/math';
import { SEASON_BOARD_TIERS, SEASON_REWARD } from '../../game/season';
import type { BoardInfo } from '../../net/cheddaboards';
import { rgba } from '../../ui/canvas/theme';
import type { TextMeasurer } from '../../ui/canvas/text';
import { uniformMeasurer } from '../../ui/canvas/text';
import { button, chip, label, panel, paragraph, row, spacer, type Widget } from '../../ui/canvas/widgets';
import {
  backButton,
  dialogHead,
  dialogPadX,
  dialogScreen,
  dialogWidth,
  noteLine,
  rankBadge,
  tabButton,
  type DialogFrame,
} from './frame';

const ACCENT = 0x27e0ff;

/** One ranked entry, pre-coerced by the shell from the channel's `BoardView`. */
export interface CloudEntry {
  rank: number;
  nickname: string;
  score: number;
  streak: number;
  /** True on the best-ranked row that carries the player's own name (the DOM's 「你」). */
  mine?: boolean;
}

export interface CloudBoardState {
  tab: string;
  /** Per-tab cache: undefined = loading, null = unreadable, else the ranked rows. */
  views: Record<string, CloudEntry[] | null | undefined>;
  loaded: Record<string, boolean>;
  /**
   * Per-tab footer line (the DOM `.cloud-foot-text`): undefined until the read has rendered,
   * null when there is nothing to say, else the words.
   */
  foot?: Record<string, string | null | undefined>;
}

/** The edge a `.setting-note` wears: the DOM's `data-tone`. */
export type CloudTone = 'ok' | 'warn' | 'info';

export interface CloudBoardModel {
  nickname: string;
  tabs: readonly BoardInfo[];
  /** The helper line under the name row: the channel's standing, or the last rename's outcome. */
  note: { text: string; tone: CloudTone };
  /** The tab on screen and its footer line (see {@link CloudBoardState.foot}). */
  footLine: string | null | undefined;
}

export interface CloudBoardActions {
  back(): void;
  setTab(id: string): void;
  /** Opens the system keyboard; the shell submits on confirm and refreshes the note. */
  rename(): void;
}

/** Display keys for the boards whose names this game defines (the DOM `BOARD_KEYS`); operator boards keep theirs. */
const BOARD_KEYS: Record<string, string> = {
  'all-time': 'net.boardAllTime',
  weekly: 'net.boardWeekly',
  daily: 'net.boardDaily',
  season: 'net.boardSeason',
  'mode-endless': 'net.boardEndless',
  'mode-campaign': 'net.boardCampaign',
  'diff-abyss': 'net.boardAbyss',
  'cb-global': 'net.boardGlobal',
};

/** The select-box look of the DOM's text field: dark fill, white hairline, 4px corners. */
const FIELD_BOX = { fill: 'rgba(0, 0, 0, 0.35)', stroke: 'rgba(255, 255, 255, 0.2)', strokeW: 1, radius: 4 };

export function cloudBoardTree(
  model: CloudBoardModel,
  state: CloudBoardState,
  actions: CloudBoardActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const innerW = dialogWidth(width) - dialogPadX(width) * 2;
  // The phone query that hands the badge's width back and steps the score down a size.
  const phone = width <= 560;

  // `.cloud-name`: the field (a tracked caption over a dark input box) and, flush with its
  // bottom, the primary small button that opens the keyboard.
  const field = panel(
    [
      label(t('cloud.nicknameLabel'), {
        size: 11,
        weight: '700',
        color: 'inkFaint',
        spacing: 11 * 0.18,
        lineHeight: 1.5,
      }),
      spacer(6),
      panel(
        [
          label(model.nickname || t('cloud.nicknamePlaceholder'), {
            size: 13,
            weight: '600',
            spacing: 13 * 0.06,
            lineHeight: 14.8 / 13,
            ...(model.nickname ? {} : { color: 'inkFaint' }),
            ellipsize: true,
          }),
        ],
        { paddingX: 10, paddingTop: 9, paddingBottom: 9, onTap: actions.rename, box: FIELD_BOX },
      ),
    ],
    { padding: 0, gap: 0, bg: false, stroke: false, stretch: true },
  );

  const body: Widget[] = [
    spacer(4),
    row(
      [
        field,
        button(t('cloud.saveName'), actions.rename, { variant: 'primary', size: 13, paddingH: 16, padV: 8 }),
      ],
      {
        gap: 10,
        align: 'end',
        justify: 'start',
      },
    ),
    spacer(12),
    noteLine(model.note.text, { tone: model.note.tone, width: innerW }, m),
  ];

  // `#cloud-tabs` 16px under the note, wrapping; the body follows at the tabs' 14px margin.
  if (model.tabs.length > 0) {
    body.push(
      spacer(16),
      row(
        model.tabs.map((board) =>
          tabButton(
            BOARD_KEYS[board.scoreboardId] ? t(BOARD_KEYS[board.scoreboardId] as string) : board.name,
            board.scoreboardId === state.tab,
            () => actions.setTab(board.scoreboardId),
          ),
        ),
        { gap: 4, align: 'start', justify: 'start', wrap: true },
      ),
    );
    body.push(spacer(14));
  }

  // ── the board body (`.cloud-empty` keeps 44px of air above and under its line) ──
  const empty = (text: string): Widget =>
    panel([paragraph(text, { size: 13.5, color: 'inkFaint', lineHeight: 1.7, align: 'center' })], {
      paddingX: 12,
      paddingTop: 44,
      paddingBottom: 44,
      bg: false,
      stroke: false,
    });
  // The season tab's reward line: the reason to climb, quoted from the payout tables so the
  // board can never promise a number the settlement would not pay.
  if (state.tab === 'season') {
    const none = { top: 0, high: 0 };
    body.push(
      noteLine(
        t('cloud.seasonRewards', {
          overallTop: (SEASON_BOARD_TIERS['all-time'] ?? none).top,
          overallHigh: (SEASON_BOARD_TIERS['all-time'] ?? none).high,
          endlessTop: (SEASON_BOARD_TIERS['mode-endless'] ?? none).top,
          endlessHigh: (SEASON_BOARD_TIERS['mode-endless'] ?? none).high,
          abyssTop: (SEASON_BOARD_TIERS['diff-abyss'] ?? none).top,
          abyssHigh: (SEASON_BOARD_TIERS['diff-abyss'] ?? none).high,
          campaignTop: (SEASON_BOARD_TIERS['mode-campaign'] ?? none).top,
          campaignHigh: (SEASON_BOARD_TIERS['mode-campaign'] ?? none).high,
          swarmTop: (SEASON_BOARD_TIERS['mode-swarm'] ?? none).top,
          swarmHigh: (SEASON_BOARD_TIERS['mode-swarm'] ?? none).high,
          play: SEASON_REWARD,
        }),
        { tone: 'ok', size: 11.5, lineHeight: 1.7, padV: 7, width: innerW },
        m,
      ),
      spacer(8),
    );
  }
  const view = state.views[state.tab];
  if (view === undefined) {
    body.push(empty(t('cloud.loading')));
  } else if (view === null) {
    body.push(empty(t('cloud.offline')));
  } else if (view.length === 0) {
    body.push(empty(t('cloud.emptyBoard')));
  } else {
    view.forEach((entry, index) => {
      if (index > 0) body.push(spacer(8));
      body.push(rowWidget(entry, phone));
    });
  }

  // The foot: the count line takes the left (`margin-right: auto`) once the read has rendered —
  // even empty, it still keeps its 12px gap off the button — else the button spans the box.
  const back = backButton(t('common.back'), actions.back);
  const footText = model.footLine ?? '';
  const footStyle = { size: 11.5, color: 'inkFaint' as const, spacing: 11.5 * 0.1, lineHeight: 1.5 };
  const foot: Widget[] =
    model.footLine === undefined
      ? [back]
      : // A line too long to share with the button stands above it.
        m.measure(footText, 11.5, '400') + 12 + 150 <= innerW
        ? [row([label(footText, footStyle), back], { gap: 12, align: 'center', justify: 'start' })]
        : [label(footText, footStyle), back];

  const frame: DialogFrame = {
    head: dialogHead('CLOUD · RANKING', t('cloud.title'), { sub: t('cloud.sub'), viewportH: height }),
    body: panel(body, { padding: 0, gap: 0, bg: false, stroke: false }),
    foot,
  };
  return dialogScreen(frame, width, height, m);
}

/**
 * One ranked row, the DOM `.rank-row.cloud-row`: a rank badge in its medal colour, the name over
 * its streak line, the score flush with the row's right edge. The player's own row is lit.
 */
function rowWidget(entry: CloudEntry, phone: boolean): Widget {
  const top = entry.rank <= 3 ? entry.rank : 0;
  const medal = top === 1 ? 0xffd24a : top === 2 ? 0xcdd7ea : top === 3 ? 0xd99a6c : null;
  const scoreColor = top === 1 ? 0xffd24a : ACCENT;
  const main = panel(
    [
      row(
        [
          panel(
            [
              label(entry.nickname, {
                size: 16,
                weight: '700',
                spacing: 16 * 0.04,
                lineHeight: 1.5,
                ellipsize: true,
              }),
            ],
            {
              padding: 0,
              bg: false,
              stroke: false,
              stretch: true,
            },
          ),
          ...(entry.mine
            ? [chip(t('cloud.you'), ACCENT, { size: 10, padH: 8, padV: 2, outline: true })]
            : []),
        ],
        { gap: 10, align: 'center', justify: 'start' },
      ),
      spacer(4),
      ...(entry.streak > 0
        ? [
            label(t('cloud.streak', { n: formatNumber(entry.streak) }), {
              size: 12.5,
              color: 'inkFaint',
              spacing: 12.5 * 0.04,
              lineHeight: 1.5,
              ellipsize: true,
            }),
          ]
        : []),
    ],
    { padding: 0, gap: 0, bg: false, stroke: false, stretch: true },
  );
  return panel(
    [
      row(
        [
          rankBadge(entry.rank, phone ? 48 : 58, medal),
          main,
          label(formatScore(entry.score), {
            size: phone ? 20 : 25,
            weight: '800',
            align: 'right',
            lineHeight: 1.1,
            colorOverride: rgba(scoreColor, 1),
            glow: rgba(scoreColor, 0.4),
            glowBlur: 16,
          }),
        ],
        { gap: phone ? 10 : 14, align: 'center', justify: 'start' },
      ),
    ],
    {
      paddingX: 16,
      paddingTop: 12,
      paddingBottom: 12,
      box: entry.mine
        ? { fill: rgba(ACCENT, 0.06), stroke: rgba(ACCENT, 0.5), strokeW: 1 }
        : { fill: 'rgba(255, 255, 255, 0.025)', stroke: 'rgba(255, 255, 255, 0.07)', strokeW: 1 },
    },
  );
}
