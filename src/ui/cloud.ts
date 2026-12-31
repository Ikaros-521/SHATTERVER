/**
 * The cloud leaderboard screen.
 *
 * Owns one DOM section and nothing else, so adding the leaderboard to the game did not mean
 * threading it through the existing screens. It leans on the styles the local records screen
 * already uses (`rank-row`, `rank-badge`, `rank-score`), which is what keeps the two boards
 * looking like one feature.
 *
 * Two things it must get right:
 * - **Show the name the server applied**, never the text in the box: a taken name comes back
 *   suffixed, and a new player's name is only held until their first score.
 * - **Stay readable when offline**, because that is a normal state for a browser game with a
 *   flaky connection — not an error worth alarming the player about.
 *
 * On the B站 Toy channel (`cloud.kind === 'toy'`) the nickname flow does not exist: identity is
 * the platform's B站 nickname — Chinese included, content-safety is the platform's — so the rename
 * row is hidden and the header copy says who the boards belong to.
 */

import type { AudioDirector } from '../audio/director';
import { t } from '../core/i18n';
import { formatNumber, formatScore } from '../core/math';
import { SEASON_BOARD_TIERS, SEASON_REWARD } from '../game/season';
import type { BoardInfo, BoardView } from '../net/cheddaboards';
import type { Leaderboard, RankResult } from '../net/leaderboard';
import { NICKNAME_MAX, NICKNAME_MIN, checkNickname } from '../net/nickname';
import { byId, el, scoreEl, setText } from './dom';

type Tone = 'ok' | 'warn' | 'info';

/** Display keys for the boards whose names this game defines; operator boards keep server names. */
const BOARD_KEYS: Record<string, string> = {
  'all-time': 'net.boardAllTime',
  weekly: 'net.boardWeekly',
  daily: 'net.boardDaily',
  season: 'net.boardSeason',
  'mode-endless': 'net.boardEndless',
  'mode-campaign': 'net.boardCampaign',
  'mode-swarm': 'net.boardSwarm',
  'mode-frenzy': 'net.boardFrenzy',
  'diff-abyss': 'net.boardAbyss',
  'diff-standard': 'net.boardDiffStandard',
  'diff-advanced': 'net.boardDiffAdvanced',
  'diff-hard': 'net.boardDiffHard',
  'diff-nightmare': 'net.boardDiffNightmare',
  'cb-global': 'net.boardGlobal',
};

function boardLabel(board: BoardInfo): string {
  const key = BOARD_KEYS[board.scoreboardId];
  return key ? t(key) : board.name;
}

export class CloudPanel {
  private boardId = 'all-time';
  private boards: BoardInfo[] = [];
  /** Bumped on every refresh, so a slow response for an old tab cannot overwrite a newer one. */
  private generation = 0;
  private busy = false;
  /** True on the B站 Toy channel, where the nickname UI is hidden and the platform names you. */
  private readonly toy: boolean;
  /**
   * The last body this panel rendered. When the nickname arrives after the board did, the「你」
   * chip is added by re-rendering this — the Toy platform's read quota is shared, so a late
   * nickname must not cost a second board read.
   */
  private lastBody: { boardId: string; view: BoardView; rank: RankResult | null } | null = null;

  private readonly input = byId<HTMLInputElement>('cloud-nickname');
  private readonly saveButton = byId<HTMLButtonElement>('cloud-save-name');
  private readonly note = byId('cloud-name-note');
  private readonly tabs = byId('cloud-tabs');
  private readonly body = byId('cloud-body');
  private readonly foot = byId('cloud-foot');

  constructor(
    private readonly cloud: Leaderboard,
    private readonly audio: AudioDirector,
  ) {
    this.toy = cloud.kind === 'toy';
    if (__XHS__) {
      this.input.closest<HTMLElement>('.cloud-name')!.hidden = true;
      return;
    }
    if (this.toy) this.adaptToToy();
    this.saveButton.addEventListener('click', () => void this.saveNickname());
    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') void this.saveNickname();
    });
    // Live validation, so the player learns the rule before pressing the button.
    this.input.addEventListener('input', () => {
      const raw = this.input.value.trim();
      if (raw.length === 0) {
        this.setNote(t('cloud.noteRule', { min: NICKNAME_MIN, max: NICKNAME_MAX }), 'info');
        return;
      }
      const check = checkNickname(raw);
      this.setNote(
        check.ok ? t('cloud.noteOk', { name: check.value }) : check.message,
        check.ok ? 'ok' : 'warn',
      );
    });
  }

  /** Opens the screen: refreshes everything it shows. */
  open(): void {
    this.audio.ui('uiClick');
    this.refreshNotes();
    if (this.toy) {
      void this.primeNickname();
    }
    void this.refresh();
  }

  /** Re-writes the nickname helper line from current state; also the language-switch hook. */
  private refreshNotes(): void {
    if (__XHS__) {
      this.note.hidden = true;
      return;
    }
    if (this.toy) {
      this.setNote(t('cloud.toyNote'), 'info');
      return;
    }
    this.input.value = this.cloud.nickname;
    this.input.maxLength = NICKNAME_MAX;
    if (this.cloud.nickname === '') {
      this.setNote(t('cloud.noNickname', { min: NICKNAME_MIN, max: NICKNAME_MAX }), 'info');
    } else if (this.cloud.nicknamePending) {
      this.setNote(t('cloud.pendingNickname', { name: this.cloud.nickname }), 'info');
    } else {
      this.setNote(t('cloud.currentNickname', { name: this.cloud.nickname }), 'ok');
    }
  }

  /** Re-renders the screen's copy in the active language. */
  applyLanguage(): void {
    if (this.toy) this.adaptToToy();
    this.refreshNotes();
    this.renderTabs();
  }

  private setNote(text: string, tone: Tone): void {
    this.note.hidden = false;
    this.note.dataset.tone = tone;
    setText(this.note, text);
  }

  /**
   * On B站, swaps the screen's header copy and hides the rename row: the boards there belong to
   * the Toy platform and the player is named by their B站 account. Scoped to this screen's own
   * dialog, which this panel owns.
   */
  private adaptToToy(): void {
    const head = document.querySelector('#screen-cloud .dialog-head');
    const eyebrow = head?.querySelector<HTMLElement>('.eyebrow');
    const sub = head?.querySelector<HTMLElement>('.dialog-sub');
    if (eyebrow) setText(eyebrow, t('cloud.toyEyebrow'));
    if (sub) setText(sub, t('cloud.toySub'));
    const row = this.input.closest<HTMLElement>('.cloud-name');
    if (row) row.hidden = true;
  }

  /**
   * Asks the platform for the B站 nickname, so the player's own row can be highlighted. Runs
   * inside the click that opened this screen — the user gesture the platform's first-use consent
   * dialog requires. After it resolves the already-rendered board is re-drawn so the「你」chip
   * appears without a second read; if the board has not landed yet, this generation's read is
   * joined instead of restarted (both layers dedupe it), and before anything arrives the list
   * simply shows no highlight, which is the whole cost of a refusal.
   */
  private async primeNickname(): Promise<void> {
    const name = (await this.cloud.loadNickname?.()) ?? null;
    if (!name) return;
    this.setNote(t('cloud.toyNoteNamed', { name }), 'ok');
    const cached = this.lastBody;
    if (cached && cached.boardId === this.boardId) {
      this.renderBody(cached.boardId, cached.view, cached.rank);
    } else {
      void this.refreshBody(this.generation);
    }
  }

  // ───────────────────────────── nickname ─────────────────────────────

  private async saveNickname(): Promise<void> {
    if (this.busy) return;
    const raw = this.input.value;
    const check = checkNickname(raw);
    if (!check.ok) {
      this.setNote(check.message, 'warn');
      this.audio.ui('deny');
      return;
    }
    this.busy = true;
    this.saveButton.disabled = true;
    this.setNote(t('cloud.saving'), 'info');
    const outcome = await this.cloud.rename(raw);
    this.busy = false;
    this.saveButton.disabled = false;
    // The server is the authority on the final spelling; show what it kept.
    this.input.value = outcome.nickname;
    this.setNote(outcome.message, outcome.ok ? 'ok' : 'warn');
    this.audio.ui(outcome.ok ? 'pick' : 'deny', outcome.ok ? 2 : undefined);
    if (outcome.ok) void this.refresh();
  }

  // ───────────────────────────── boards ─────────────────────────────

  async refresh(): Promise<void> {
    const generation = ++this.generation;
    this.boards = await this.cloud.knownBoards();
    if (generation !== this.generation) return;
    if (!this.boards.some((board) => board.scoreboardId === this.boardId)) {
      this.boardId = this.boards[0]?.scoreboardId ?? 'all-time';
    }
    this.renderTabs();
    await this.refreshBody(generation);
  }

  private renderTabs(): void {
    this.tabs.replaceChildren(
      ...this.boards.map((board) => {
        const tab = el('button', {
          class: 'tab',
          type: 'button',
          text: boardLabel(board),
          'aria-selected': String(board.scoreboardId === this.boardId),
        });
        tab.addEventListener('click', () => {
          if (this.boardId === board.scoreboardId) return;
          this.boardId = board.scoreboardId;
          this.audio.ui('uiClick');
          this.renderTabs();
          void this.refreshBody(++this.generation);
        });
        return tab;
      }),
    );
    // The fan-out trio always exists; anything beyond it is a board the operator created.
    this.tabs.dataset.mode = this.boards.length > 3 ? 'all' : 'fanout';
  }

  private async refreshBody(generation: number): Promise<void> {
    const boardId = this.boardId;
    this.foot.replaceChildren();
    this.body.scrollTop = 0;
    this.body.replaceChildren(el('p', { class: 'cloud-empty', text: t('cloud.loading') }));

    const [view, rank] = await Promise.all([
      // Read depth is the board's display cap: top 100 on every channel. The Toy platform's
      // backend caps reads at 100, so this is the largest number both services agree on.
      this.cloud.board(boardId, 100),
      __XHS__
        ? this.cloud.myRank(boardId)
        : boardId === 'all-time' || boardId === 'season'
          ? this.cloud.myRank(boardId === 'season' ? 'season' : undefined)
          : Promise.resolve(null),
    ]);
    if (generation !== this.generation || boardId !== this.boardId) return;
    this.renderBody(boardId, view, rank);
  }

  /**
   * The season tab's reward line — the reason to climb at all, quoted straight from the payout
   * tables so the board can never promise a number the settlement would not pay.
   */
  private seasonNote(): HTMLElement {
    const tiers = SEASON_BOARD_TIERS;
    const none = { top: 0, high: 0 };
    const overall = tiers['all-time'] ?? none;
    const endless = tiers['mode-endless'] ?? none;
    const abyss = tiers['diff-abyss'] ?? none;
    const campaign = tiers['mode-campaign'] ?? none;
    const swarm = tiers['mode-swarm'] ?? none;
    return el('p', {
      class: 'cloud-season-note',
      text: t('cloud.seasonRewards', {
        overallTop: overall.top,
        overallHigh: overall.high,
        endlessTop: endless.top,
        endlessHigh: endless.high,
        abyssTop: abyss.top,
        abyssHigh: abyss.high,
        campaignTop: campaign.top,
        campaignHigh: campaign.high,
        swarmTop: swarm.top,
        swarmHigh: swarm.high,
        play: SEASON_REWARD,
      }),
    });
  }

  /** Draws one fetched board read. Also the re-render path when only the nickname has arrived. */
  private renderBody(boardId: string, view: BoardView | null, rank: RankResult | null): void {
    this.lastBody = this.toy && view ? { boardId, view, rank } : null;

    const note = boardId === 'season' ? [this.seasonNote()] : [];
    this.foot.replaceChildren();
    if (!view) {
      // The reward note stays up even when the read failed: it is the reason to climb at all.
      this.body.replaceChildren(
        ...note,
        el('p', { class: 'cloud-empty', text: t(__XHS__ ? 'cloud.xhsReadFailed' : 'cloud.offline') }),
      );
      return;
    }

    const entries = view.entries ?? [];
    if (entries.length === 0) {
      this.body.replaceChildren(...note, el('p', { class: 'cloud-empty', text: t('cloud.emptyBoard') }));
    } else {
      const mine = this.cloud.nickname;
      // MiniTool nicknames may repeat. Match the unique position and score in the same
      // period. Other channels use the first matching nickname.
      let mineMatched = false;
      this.body.replaceChildren(
        ...note,
        ...entries.map((entry, index) => {
          const isMine =
            !mineMatched &&
            (__XHS__
              ? rank?.rank === entry.rank && rank.score === entry.score
              : mine !== '' && entry.nickname === mine);
          if (isMine) mineMatched = true;
          const row = el(
            'div',
            { class: `rank-row cloud-row${index < 3 ? ` top${index + 1}` : ''}${isMine ? ' mine' : ''}` },
            el('div', { class: 'rank-badge', text: String(entry.rank).padStart(2, '0') }),
            el(
              'div',
              { class: 'rank-main' },
              el(
                'div',
                { class: 'rank-scoreline' },
                el('span', {
                  class: 'rank-name',
                  text: __XHS__ && !entry.nickname ? t('cloud.xhsAnonymous') : entry.nickname,
                }),
                isMine ? el('span', { class: 'rank-chip new', text: t('cloud.you') }) : null,
              ),
              el('div', {
                class: 'rank-meta',
                text: entry.streak > 0 ? t('cloud.streak', { n: formatNumber(entry.streak) }) : '',
              }),
            ),
            scoreEl(formatScore(entry.score)),
          );
          row.style.animationDelay = `${Math.min(index, 12) * 35}ms`;
          return row;
        }),
      );
    }

    // The Toy platform does not report board totals, so the count is only shown when it is known;
    // a "共 N 条" that counted the visible slice would be a lie.
    const parts: string[] = [];
    if (typeof view.totalEntries === 'number')
      parts.push(t('cloud.totalEntries', { n: formatNumber(view.totalEntries) }));
    if (rank?.rank != null) {
      parts.push(
        rank.totalPlayers > 0
          ? t('cloud.myRankOf', { rank: rank.rank, total: rank.totalPlayers })
          : t('cloud.myRank', { rank: rank.rank }),
      );
      if (__XHS__) parts.push(formatScore(rank.score));
    } else if (__XHS__) {
      if (!rank) parts.push(t('cloud.xhsRankFailed'));
      else if (rank.status === 'OVER_LIMIT') parts.push(t('cloud.xhsOverLimit'));
      else parts.push(t(rank.status === 'NO_SCORE' ? 'cloud.xhsNoScore' : 'cloud.xhsNotPlaying'));
    }
    this.foot.append(el('span', { class: 'cloud-foot-text', text: parts.join(' · ') }));
  }

  /** Drop visible names and ignore delayed reads when leaving a MiniTool board. */
  close(): void {
    this.generation++;
    this.body.replaceChildren();
    this.foot.replaceChildren();
  }
}
