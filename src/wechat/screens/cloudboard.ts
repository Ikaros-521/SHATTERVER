/**
 * The cloud leaderboard screen as a widget tree.
 *
 * Reads arrive asynchronously from the channel, so the tree is a pure function of the shell's
 * cache: `views[tab] === undefined` is the loading skeleton, `null` the offline wording, an
 * array the ranked rows. Tab ids are the shared Chedda-style ones (`all-time`, `mode-endless`,
 * …) so this screen and the channel's `knownBoards()` stay in the same vocabulary. Nickname
 * editing rides the system keyboard (`wx.showKeyboard`): the 保存昵称 button opens it and the
 * shell submits on confirm, quoting the channel's outcome line here.
 */

import { t } from '../../core/i18n';
import { formatScore } from '../../core/math';
import type { BoardInfo } from '../../net/cheddaboards';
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
  spacer,
  type ScrollWidget,
  type Widget,
} from '../../ui/canvas/widgets';

/** One ranked entry, pre-coerced by the shell from the channel's `BoardView`. */
export interface CloudEntry {
  rank: number;
  nickname: string;
  score: number;
  streak: number;
}

export interface CloudBoardState {
  tab: string;
  /** Per-tab cache: undefined = loading, null = unreadable, else the ranked rows. */
  views: Record<string, CloudEntry[] | null | undefined>;
  loaded: Record<string, boolean>;
}

export interface CloudBoardModel {
  nickname: string;
  tabs: readonly BoardInfo[];
  /** The rename outcome's line while it is worth showing, then null. */
  message: string | null;
  messageOk: boolean;
}

export interface CloudBoardActions {
  back(): void;
  setTab(id: string): void;
  /** Opens the system keyboard; the shell submits on confirm and refreshes the message line. */
  rename(): void;
}

export function cloudBoardTree(
  model: CloudBoardModel,
  state: CloudBoardState,
  actions: CloudBoardActions,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
): Widget {
  const pad = Math.max(16, Math.min(26, width * 0.045));

  const children: Widget[] = [
    label('CLOUD · RANKING', { size: 11, color: 'accent', weight: '700', alpha: 0.85 }),
    label(t('cloud.title'), { size: 24, weight: '900' }),
    row(
      [
        panel(
          [
            label(
              model.nickname ? t('cloud.currentNickname', { name: model.nickname }) : t('cloud.nicknameLabel'),
              { size: 12, color: 'inkDim' },
            ),
          ],
          { padding: 0, gap: 0, bg: false, stroke: false, stretch: true },
        ),
        button(t('cloud.saveName'), actions.rename, { variant: 'tab', size: 12, paddingH: 10 }),
      ],
      { gap: 10, align: 'center' },
    ),
    ...(model.message !== null
      ? [paragraph(model.message, { size: 11, color: model.messageOk ? 'inkFaint' : 'gold', align: 'center' })]
      : []),
    spacer(6),
  ];

  // Tabs in two rows: the fan-out trio, then the category boards — bare text tabs, the board on
  // screen underlined in the accent (the DOM `.tab`).
  const fanout = model.tabs.slice(0, 3);
  const categories = model.tabs.slice(3);
  const tabRow = (ids: BoardInfo[]): Widget =>
    row(
      ids.map((board) =>
        button(board.name, () => actions.setTab(board.scoreboardId), {
          variant: 'tab',
          selected: board.scoreboardId === state.tab,
          size: 14,
          paddingH: 14,
        }),
      ),
      { gap: 2, align: 'start', justify: 'start', wrap: true },
    );
  children.push(tabRow(fanout));
  if (categories.length > 0) {
    children.push(tabRow(categories));
  }

  // ── the board body ──
  const view = state.views[state.tab];
  if (view === undefined) {
    children.push(paragraph(t('cloud.loading'), { size: 13, color: 'inkFaint' }));
  } else if (view === null) {
    children.push(paragraph(t('cloud.offline'), { size: 13, color: 'gold', alpha: 0.85 }));
  } else if (view.length === 0) {
    children.push(paragraph(t('cloud.emptyBoard'), { size: 13, color: 'inkFaint' }));
  } else {
    children.push(
      panel(
        view.map((entry) => rowWidget(entry)),
        { padding: 0, gap: 6, bg: false, stroke: false },
      ),
    );
  }

  const build = (viewportH: number): Widget =>
    panel(
      [
        scroll(panel(children, { padding: 0, gap: 7, bg: false, stroke: false }), viewportH),
        spacer(6),
        button(t('common.back'), actions.back, { variant: 'ghost', size: 15, stretch: true }),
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

/** One ranked row, the DOM `.rank-row` shape: a big rank badge, then the score over the name. */
function rowWidget(entry: CloudEntry): Widget {
  const medal = entry.rank === 1 ? '#ffd24a' : entry.rank === 2 ? '#cdd7ea' : entry.rank === 3 ? '#d99a6c' : null;
  return panel(
    [
      row(
        [
          label(String(entry.rank), {
            size: 26,
            weight: '800',
            align: 'center',
            color: 'inkFaint',
            ...(medal ? { colorOverride: medal, glow: medal } : {}),
          }),
          panel(
            [
              label(formatScore(entry.score), {
                size: 22,
                weight: '800',
                color: 'accent',
                glow: 'rgba(39, 224, 255, 0.4)',
                ...(entry.rank === 1 ? { colorOverride: '#ffd24a', glow: 'rgba(255, 210, 74, 0.45)' } : {}),
              }),
              label(entry.nickname, { size: 14, color: 'ink' }),
              ...(entry.streak > 0
                ? [label(t('cloud.streak', { n: entry.streak }), { size: 11, color: 'inkFaint' })]
                : []),
            ],
            { padding: 0, gap: 2, bg: false, stroke: false, stretch: true },
          ),
        ],
        { gap: 14, align: 'start' },
      ),
    ],
    { padding: 12, gap: 0, bg: true, stroke: true },
  );
}
