/**
 * The cloud side of a run: identity, play sessions, submission, and the reads the UI needs.
 *
 * One rule shapes everything here — **a leaderboard must never cost the player a run**. Every call
 * is fire-and-forget from the game loop's point of view: a dead network, a rate limit or a
 * rejected score becomes a line on the results screen, never an exception, a freeze or a retry
 * storm. The local leaderboard is the source of truth for "what I did"; this is a mirror.
 *
 * Two platform constraints are handled honestly rather than hidden:
 *
 * - **No metadata field.** `POST /scores` carries a score and a streak, nothing else, so
 *   difficulty and mode cannot ride along with it. The only supported way to split the board is a
 *   *targeted* board, which an operator creates in the developer console — see
 *   {@link CATEGORY_BOARDS}. Until those boards exist, the game degrades to the three fan-out
 *   boards (`all-time`, `weekly`, `daily`) and says so in one place instead of failing per run.
 * - **ASCII handles only.** Enforced in `nickname.ts`; the reason is a hard 400 from the server.
 */

import { t } from '../core/i18n';
import type { RunRecord } from '../core/storage';
import type { DifficultyId } from '../game/difficulty';
import type { RunMode } from '../game/run';
import { isFrenzyRecord } from '../game/run';
import { seasonIndexAt, seasonStartMs } from '../game/season';
import {
  type BoardInfo,
  type BoardView,
  type CbFailure,
  type CloudApi,
  type GameInfo,
  type PlayerProfile,
  type PlayerRank,
} from './cheddaboards';
import { checkNickname } from './nickname';

/**
 * The targeted boards this game addresses. They must be created in the developer console
 * (Scoreboards → Board Type: **Targeted**) before they accept writes — a submit never creates one.
 * Ids are fixed here so the console only has to match them, and a missing board is quietly skipped
 * instead of retried.
 */
export const CATEGORY_BOARDS = {
  mode: { campaign: 'mode-campaign', endless: 'mode-endless', swarm: 'mode-swarm', frenzy: 'mode-frenzy' },
  difficulty: {
    standard: 'diff-standard',
    advanced: 'diff-advanced',
    hard: 'diff-hard',
    nightmare: 'diff-nightmare',
    abyss: 'diff-abyss',
  },
} as const satisfies Record<string, Record<string, string>>;

/** How long a board read is reused. The platform edge-caches for ~30 s, so this matches it. */
const BOARD_TTL_MS = 30_000;
/** Game metadata changes only when the operator changes it; a slow refresh is enough. */
const GAME_TTL_MS = 5 * 60_000;
/** How long a submit waits for the play-session start before going ahead without a token. */
const SESSION_WAIT_MS = 4000;

export interface NicknameOutcome {
  ok: boolean;
  /** The name the board will actually show (the server may have suffixed it). */
  nickname: string;
  pending: boolean;
  message: string;
  error?: string;
}

/** One board read still on the wire, tagged with the cache generation it belongs to. */
interface InflightBoard {
  generation: number;
  promise: Promise<BoardView | null>;
}

export interface CloudOutcome {
  ok: boolean;
  /** One line for the results screen. */
  message: string;
  /** Boards the score landed on, by id. */
  boards: string[];
  rank?: { rank: number; total: number };
  /**
   * This run's month-window rank per landed board (`'all-time'`, `'mode-endless'`,
   * …), when placed — the snapshots the season settlement's tier tables pay on.
   */
  seasonRanks?: Record<string, number>;
  /**
   * True when no retry can change the answer: this channel has no board the run can enter (a
   * frenzy run without a board of its own). The app keeps such a run out of its retry queue.
   */
  final?: boolean;
  error?: string;
}

export interface CloudDeps {
  client: CloudApi;
  playerId: string;
  nickname: string;
  /** Restored from the save: a rename chosen last session may still be waiting for a score. */
  pending?: boolean;
  /** Restored from the save: a score has been accepted before, so a profile exists. */
  scored?: boolean;
  /** Persists an identity change. Injected so tests do not need localStorage. */
  save?: (nickname: string, pending: boolean, scored: boolean) => void;
  now?: () => number;
}

/** Fan-out boards, in the order the UI shows them. */
export const FANOUT_BOARDS: readonly BoardInfo[] = [
  { scoreboardId: 'all-time', name: '总榜', period: 'allTime' },
  { scoreboardId: 'weekly', name: '本周', period: 'weekly' },
  { scoreboardId: 'daily', name: '今日', period: 'daily' },
];

/**
 * The season tab: the current calendar month's ladder. It is not a server board — the web
 * channel derives it from the all-time board by submit date ({@link Cloud.readSeasonBoard}),
 * the Toy channel reads the endless slot's month window, and a channel that can do neither
 * simply omits the tab. The name is translated in the UI by scoreboardId; this is the zh
 * fallback, like the fan-out names above.
 */
export const SEASON_TAB: BoardInfo = { scoreboardId: 'season', name: '赛季榜' };

export class Cloud {
  /** The channel marker: this class is the CheddaBoards-backed service. */
  readonly kind = 'chedda' as const;
  readonly playerId: string;
  /** The name the board shows. Empty until the player picks one. */
  nickname: string;
  /** A rename is held for the first submit (new player, no profile yet). */
  private pending: boolean;
  private scored: boolean;

  private readonly client: CloudApi;
  private readonly save: (nickname: string, pending: boolean, scored: boolean) => void;
  private readonly now: () => number;

  private game: GameInfo | null = null;
  private gameAt = 0;
  private readonly boardCache = new Map<string, { at: number; view: BoardView }>();
  /** Board reads still on the wire; concurrent readers of one board share them. */
  private readonly boardInflight = new Map<string, InflightBoard>();
  /** The last my-rank read and when it landed; the panel opens cost one call per 30 s, not two. */
  private rankCache: { at: number; value: PlayerRank } | null = null;
  /** A rank read still on the wire; concurrent readers join it. */
  private rankInflight: Promise<PlayerRank | null> | null = null;
  /** Bumped by {@link invalidate}: a read that started earlier must not write into the new cache. */
  private boardGeneration = 0;
  /** Boards the server has told us do not exist. Never asked twice in one session. */
  private readonly missing = new Set<string>();
  /** The in-flight play session for the run that is on screen. */
  private session: Promise<string | null> | null = null;
  private sessionToken: string | null = null;
  /**
   * Bumped every time a session is closed: a play-session start from an earlier run can still be
   * on the wire when the next run begins, and only the current generation may write the token or
   * close it.
   */
  private sessionGeneration = 0;

  constructor(deps: CloudDeps) {
    this.client = deps.client;
    this.playerId = deps.playerId;
    this.nickname = deps.nickname;
    this.pending = deps.pending === true;
    this.scored = deps.scored === true;
    this.save = deps.save ?? (() => undefined);
    this.now = deps.now ?? (() => Date.now());
  }

  // ───────────────────────────── identity ─────────────────────────────

  /**
   * Renames the player. Returns the name actually applied: a taken name comes back with a numeric
   * suffix, and a brand-new player's name is held (`pending`) until the first score creates the
   * profile. The caller shows `nickname`, never what was typed.
   */
  async rename(raw: string): Promise<NicknameOutcome> {
    const check = checkNickname(raw);
    if (!check.ok)
      return { ok: false, nickname: this.nickname, pending: this.pending, message: check.message };
    const result = await this.client.setNickname(this.playerId, check.value);
    if (!result.ok) {
      return {
        ok: false,
        nickname: this.nickname,
        pending: this.pending,
        message: renameFailureMessage(result),
        error: result.error,
      };
    }
    const applied = result.data.nickname || check.value;
    this.nickname = applied;
    this.pending = result.data.pending === true;
    if (!this.pending) this.scored = true;
    this.remember();
    return {
      ok: true,
      nickname: applied,
      pending: this.pending,
      message: this.pending
        ? t('net.renamePending', { name: applied })
        : t('net.renameApplied', { name: applied }),
    };
  }

  /** True while a chosen name is waiting for the first score. */
  get nicknamePending(): boolean {
    return this.pending;
  }

  // ───────────────────────────── run lifecycle ─────────────────────────────

  /**
   * Opens the server-side window for a run. Called the moment a scoring run starts; the request
   * runs in the background so it can never delay the first frame.
   */
  beginRun(): void {
    this.endSession(); // a previous run that was abandoned must not be reused (bumps the generation)
    const generation = this.sessionGeneration;
    this.session = this.client
      .startPlaySession(this.playerId)
      .then((result) => {
        // A start from an earlier run can settle after this one began (abandon → restart); only
        // the current generation may write the token.
        if (generation === this.sessionGeneration) {
          this.sessionToken = result.ok ? result.data.ok : null;
        }
        return this.sessionToken;
      })
      .catch(() => null);
  }

  /** Closes the session of a run the player walked away from. No score is submitted. */
  abandonRun(): void {
    this.endSession();
  }

  /** Only ends the session this generation owns: a run superseded by a newer one stands down. */
  private endSession(generation = this.sessionGeneration): void {
    if (generation !== this.sessionGeneration) return;
    this.sessionGeneration++;
    const token = this.sessionToken;
    this.sessionToken = null;
    this.session = null;
    if (token) void this.client.endPlaySession(token);
  }

  // ───────────────────────────── submission ─────────────────────────────

  /**
   * Submits a finished run: the fan-out submit (which moves the player's profile bests and the
   * three standard boards), then the per-mode and per-difficulty boards when the operator has
   * created them. Never throws.
   */
  async finishRun(record: RunRecord): Promise<CloudOutcome> {
    const score = Math.max(0, Math.round(record.score));
    if (score <= 0) return { ok: false, message: t('net.scoreZero'), boards: [] };

    // Captured so the closing endSession below stands down if a newer run began while the submits
    // of this one were still on the wire.
    const generation = this.sessionGeneration;
    const token = await this.sessionTokenForSubmit();
    const game = await this.gameInfo();
    const boards = await this.existingBoards(game);
    const streak = Math.max(0, Math.round(record.combo));
    const submit = (scoreboardId?: string) =>
      this.client.submitScore({
        playerId: this.playerId,
        score,
        streak,
        ...(scoreboardId ? { scoreboardId } : {}),
        ...(token ? { playSessionToken: token } : {}),
      });
    // A targeted board is best-effort: a run must not be reported as failed because the operator
    // has not created it yet, and one the server turns out not to have is remembered, not asked
    // for again.
    const land = async (boardId: string): Promise<boolean> => {
      if (!boards.has(boardId) || this.missing.has(boardId)) return false;
      const result = await submit(boardId);
      if (result.ok) return true;
      if (result.kind === 'missing-board') this.missing.add(boardId);
      return false;
    };

    // A frenzy swarm run ranks on its own board and nowhere else: its score runs thousands of
    // times every other ladder's for the same minutes, so it must not climb the shared ones —
    // not the fan-out trio, not a difficulty board.
    if (isFrenzyRecord(record)) {
      const frenzy = CATEGORY_BOARDS.mode.frenzy;
      const landed = (await land(frenzy)) ? [frenzy] : [];
      this.endSession(generation);
      if (landed.length > 0) {
        this.scored = true;
        this.remember();
        void this.reconcileNickname();
      }
      // A board the operator has not created is not asked for again this session, so a retry
      // could not land the run either: say so, and the app keeps it out of its retry queue. A
      // board list that could not be fetched is no verdict — the next attempt may see the board.
      const noBoard = this.missing.has(frenzy) || (game !== null && !boards.has(frenzy));
      return {
        ok: landed.length > 0,
        message: landed.length > 0 ? t('net.uploaded') : t('net.scoreFailed'),
        boards: landed,
        ...(landed.length === 0 && noBoard ? { final: true } : {}),
      };
    }

    const landed: string[] = [];
    const fanout = await submit();
    if (fanout.ok) landed.push('all-time', 'weekly', 'daily');
    for (const boardId of [this.modeBoard(record.mode), this.difficultyBoard(record.difficulty)]) {
      if (!boardId || landed.includes(boardId)) continue;
      if (await land(boardId)) landed.push(boardId);
    }

    this.endSession(generation);

    if (fanout.ok) {
      this.scored = true;
      this.remember();
      void this.reconcileNickname();
    }

    const rank = fanout.ok ? await this.freshRank() : null;
    return {
      ok: fanout.ok,
      message: fanout.ok
        ? rank
          ? t('net.uploadedRank', { rank: rank.rank, total: rank.totalPlayers })
          : t('net.uploaded')
        : submitFailureMessage(fanout),
      boards: landed,
      ...(rank ? { rank: { rank: rank.rank, total: rank.totalPlayers } } : {}),
      ...(fanout.ok ? {} : { error: fanout.error }),
    };
  }

  /**
   * The token for this run's submit. Waits for a start that is still in flight, but only briefly:
   * the results screen should not sit on "uploading" for the full request budget, and a score
   * submitted without a token is still accepted while time validation is off.
   */
  private async sessionTokenForSubmit(): Promise<string | null> {
    if (this.sessionToken) return this.sessionToken;
    if (!this.session) return null;
    return Promise.race([
      this.session,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), SESSION_WAIT_MS)),
    ]);
  }

  private modeBoard(mode: RunMode): string | null {
    // The swarm runs its own board (created on the console like the others): mixing its
    // brick-stream score curve into the endless ladder would evict endless players.
    if (mode === 'campaign') return CATEGORY_BOARDS.mode.campaign;
    if (mode === 'swarm') return CATEGORY_BOARDS.mode.swarm;
    return CATEGORY_BOARDS.mode.endless;
  }

  private difficultyBoard(difficulty: DifficultyId): string | null {
    return (CATEGORY_BOARDS.difficulty as Record<string, string>)[difficulty] ?? null;
  }

  /**
   * A name chosen before the first score is held by the server; if it was taken in the meantime,
   * the profile is created as `Player_N` instead. The SDKs re-send the rename at that point and so
   * does this: read the profile once after the first accepted score, and rename again if the name
   * that landed is not the one that was asked for.
   */
  private async reconcileNickname(): Promise<void> {
    if (!this.pending || !this.nickname) return;
    const profile = await this.client.getProfile(this.playerId);
    if (!profile.ok) return;
    const landed = profile.data.nickname ?? '';
    if (landed && landed !== this.nickname) {
      // Someone else owns the name; ask again so the player gets the suffixed version.
      const retry = await this.client.setNickname(this.playerId, this.nickname);
      if (retry.ok) {
        this.nickname = retry.data.nickname || this.nickname;
        this.pending = retry.data.pending === true;
        this.remember();
        return;
      }
    }
    this.pending = false;
    this.remember();
  }

  private remember(): void {
    this.save(this.nickname, this.pending, this.scored);
  }

  // ───────────────────────────── reads for the UI ─────────────────────────────

  /** Game metadata, cached for a few minutes. Null when the service cannot be reached. */
  async gameInfo(force = false): Promise<GameInfo | null> {
    const fresh = this.game !== null && this.now() - this.gameAt < GAME_TTL_MS;
    if (fresh && !force) return this.game;
    const result = await this.client.getGame();
    if (!result.ok) return this.game;
    this.game = result.data;
    this.gameAt = this.now();
    if (result.data.scoreboards) {
      for (const board of result.data.scoreboards) this.missing.delete(board.scoreboardId);
    }
    return this.game;
  }

  /** Boards that exist for this game, including the fan-out trio when metadata is unavailable. */
  async knownBoards(): Promise<BoardInfo[]> {
    const game = await this.gameInfo();
    const listed = game?.scoreboards ?? [];
    const byId = new Map<string, BoardInfo>();
    for (const board of FANOUT_BOARDS) byId.set(board.scoreboardId, board);
    for (const board of listed) {
      // The three fan-out boards keep this game's own labels; anything the operator created keeps
      // the name they gave it in the console.
      const known = byId.get(board.scoreboardId);
      byId.set(board.scoreboardId, {
        ...board,
        name: known?.name ?? board.name ?? board.scoreboardId,
      });
    }
    const boards = [...byId.values()];
    // The season tab rides right after the fan-out trio: it is always derivable, so it does not
    // wait on the operator having created any boards.
    const trioEnd = boards.findIndex((board) => board.scoreboardId === 'daily') + 1;
    boards.splice(trioEnd > 0 ? trioEnd : boards.length, 0, SEASON_TAB);
    return boards;
  }

  /** Which of our category boards the operator has actually created. */
  async existingBoards(game: GameInfo | null): Promise<Set<string>> {
    if (!game) return new Set();
    return new Set((game.scoreboards ?? []).map((board) => board.scoreboardId));
  }

  /** Whether time validation is on, so the UI can explain a rejected score. */
  async timeValidation(): Promise<boolean> {
    const game = await this.gameInfo();
    return game?.timeValidationEnabled === true;
  }

  /**
   * A board's entries, served from a 30-second cache. Concurrent reads of one board share a single
   * request, and a read that started before {@link invalidate} can still return to its own caller
   * but never writes over the cache a newer read has filled. Null when unreadable.
   */
  async board(scoreboardId: string, limit = 100): Promise<BoardView | null> {
    if (this.missing.has(scoreboardId)) return null;
    const cached = this.boardCache.get(scoreboardId);
    if (cached && this.now() - cached.at < BOARD_TTL_MS) return cached.view;
    const inflight = this.boardInflight.get(scoreboardId);
    if (inflight) return inflight.promise;

    const entry: InflightBoard = { generation: this.boardGeneration, promise: Promise.resolve(null) };
    entry.promise = this.readBoard(scoreboardId, limit, entry);
    this.boardInflight.set(scoreboardId, entry);
    return entry.promise;
  }

  private async readBoard(
    scoreboardId: string,
    limit: number,
    entry: InflightBoard,
  ): Promise<BoardView | null> {
    try {
      // The season tab is derived, not fetched: one all-time read feeds the date filter below.
      if (scoreboardId === SEASON_TAB.scoreboardId) {
        const view = await this.readSeasonBoard(limit);
        if (view && entry.generation === this.boardGeneration) {
          this.boardCache.set(scoreboardId, { at: this.now(), view });
        }
        return view ?? this.boardCache.get(scoreboardId)?.view ?? null;
      }
      const result = await this.client.getBoard(scoreboardId, limit);
      // Only the current generation may fill the cache: a slow earlier response that lands after
      // a newer one must not serve stale entries for the next 30 seconds.
      if (entry.generation === this.boardGeneration) {
        if (!result.ok && result.kind === 'missing-board') this.missing.add(scoreboardId);
        else if (result.ok) this.boardCache.set(scoreboardId, { at: this.now(), view: result.data });
      }
      return result.ok ? result.data : (this.boardCache.get(scoreboardId)?.view ?? null);
    } finally {
      // Stand down if invalidate() cleared the map and a newer request took the slot.
      if (this.boardInflight.get(scoreboardId) === entry) this.boardInflight.delete(scoreboardId);
    }
  }

  /**
   * The web season board: the all-time board filtered down to bests set this season. Chedda has
   * no month window on reads, but every entry carries when its best was set, so the filter is
   * exact for the ranks it shows. Its blind spot: a player whose all-time best predates the
   * season keeps that old timestamp even on a lower new submit, so this view undercounts
   * exactly the "grounded hard last season, playing again now" slice — the Toy channel sees
   * those rows. A display-only view either way: season payouts never read it.
   */
  private async readSeasonBoard(limit: number): Promise<BoardView | null> {
    const result = await this.client.getBoard('all-time', 1000);
    if (!result.ok) return null;
    const startMs = seasonStartMs(seasonIndexAt(new Date()));
    // `submittedAt` is documented as nanoseconds, but a self-hosted mirror may send milliseconds
    // or seconds: bucket by magnitude instead of trusting one unit.
    const atMs = (nanos: number): number =>
      nanos > 1e15 ? nanos / 1e6 : nanos > 1e11 ? nanos : nanos * 1000;
    const entries = result.data.entries.filter(
      (entry) => typeof entry.submittedAt === 'number' && atMs(entry.submittedAt) >= startMs,
    );
    return {
      scoreboardId: SEASON_TAB.scoreboardId,
      entries: entries.slice(0, limit).map((entry, index) => ({ ...entry, rank: index + 1 })),
      // The total is only stated when the read provably held everyone: a filtered slice of a
      // 1000-row cap says nothing about the rows it never saw.
      ...(entries.length <= limit ? { totalEntries: entries.length } : {}),
    };
  }

  /**
   * This player's position on the game-wide board, from a 30-second cache so repeated panel
   * opens do not spend the request budget twice. Null until a score has created the profile; a
   * failed read is not cached, so the next call retries. The tab argument exists for the shared
   * interface — Chedda ranks one game-wide position per player and has no per-board answer, so
   * every tab reads the same thing and the season tab simply shows no rank line.
   */
  async myRank(_tab?: string): Promise<PlayerRank | null> {
    if (!this.scored) return null;
    const cached = this.rankCache;
    if (cached && this.now() - cached.at < BOARD_TTL_MS) return cached.value;
    if (this.rankInflight) return this.rankInflight;
    return this.freshRank();
  }

  /** An uncached rank read for a submit that just landed: its line must show the new score. */
  private freshRank(): Promise<PlayerRank | null> {
    const request = this.client
      .myRank(this.playerId)
      .then((result) => {
        if (!result.ok) return null;
        this.rankCache = { at: this.now(), value: result.data };
        return result.data;
      })
      .catch(() => null)
      .finally(() => {
        if (this.rankInflight === request) this.rankInflight = null;
      });
    this.rankInflight = request;
    return request;
  }

  /** The player's profile, used to learn the name the server applied to a pending rename. */
  async profile(): Promise<PlayerProfile | null> {
    const result = await this.client.getProfile(this.playerId);
    return result.ok ? result.data : null;
  }

  /** Forgets cached board and rank reads, so opening the leaderboard always shows the latest submit. */
  invalidate(): void {
    this.boardCache.clear();
    // In-flight reads of the previous generation are dropped from the map too: the next read joins
    // nothing stale, and the generation bump keeps their late results out of the cache.
    this.boardInflight.clear();
    this.boardGeneration++;
    this.gameAt = 0;
    this.rankCache = null;
    this.rankInflight = null;
  }
}

function renameFailureMessage(failure: CbFailure): string {
  if (failure.kind === 'nickname') {
    // The server's own wording is precise; the local check should have caught it, so show it as-is
    // with a short localized hint.
    return t('net.renameRejected', { error: failure.error });
  }
  if (failure.kind === 'rate-limited') return t('net.renameRateLimited');
  if (failure.kind === 'network' || failure.kind === 'timeout') return t('net.renameOffline');
  return t('net.renameFailed', { error: failure.error });
}

function submitFailureMessage(failure: CbFailure): string {
  if (failure.kind === 'rejected') return t('net.scoreRejected');
  if (failure.kind === 'rate-limited') return t('net.scoreRateLimited');
  if (failure.kind === 'network' || failure.kind === 'timeout') return t('net.scoreOffline');
  return t('net.scoreFailed');
}
