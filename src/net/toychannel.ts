/**
 * The B站 Toy channel: the game-facing leaderboard service behind the screen when the game runs
 * as a Bilibili Toy. The counterpart of `cloud.ts`, deliberately much smaller, because most of
 * what `Cloud` does here has a platform answer:
 *
 * - **Identity** is the B站 account (`getUserProfile`), so there is no rename flow, no pending
 *   state and no local identity file. Chinese nicknames work because they are the platform's own.
 * - **Sessions** do not exist — the platform validates submits server-side — so `beginRun` and
 *   `abandonRun` are no-ops.
 * - **Board slots** are the five numbered boards of {@link TOY_BOARDS}; the fan-out trio rides
 *   board 1's free `period` parameter, so the screen's tabs keep their Chedda ids and the UI code
 *   is shared verbatim.
 *
 * One thing this channel adds that Chedda does not have: a read-only mirror of the CheddaBoards
 * global board (the「全球榜」tab). The service echoes any Origin in CORS — verified — so a Toy
 * page may read it, and when the read fails for any reason the tab degrades to the screen's
 * ordinary "unreadable" message. Submits are never mirrored: the two services rank different
 * player populations, and writing both would double-count nobody while confusing everyone.
 */

import { t } from '../core/i18n';
import type { RunRecord } from '../core/storage';
import { isFrenzyRecord } from '../game/run';
import type { BoardInfo, BoardView, CloudApi, PlayerRank } from './cheddaboards';
import type { CloudOutcome, NicknameOutcome } from './cloud';
import { FANOUT_BOARDS, SEASON_TAB } from './cloud';
import type { Leaderboard } from './leaderboard';
import { TOY_BOARDS, ToyBoards, decompressToyScore, loadToySdk, type ToyFailure, type ToyLike } from './toy';
import { ToyWalletMirror, type WalletMirror } from './toywallet';

/** How long one board read is reused. Matches the Chedda edge cache; Toy reads cost quota. */
const BOARD_TTL_MS = 30_000;

/** Toy `period` for each windowed tab. The fan-out trio lives on board 1, the season on endless. */
const PERIOD_BY_TAB: Record<string, 'all' | 'week' | 'day' | 'month'> = {
  'all-time': 'all',
  weekly: 'week',
  daily: 'day',
  season: 'month',
};

/** Tabs beyond the fan-out trio, in display order. Ids keep the Chedda naming for the shared UI. */
const CATEGORY_TABS: readonly BoardInfo[] = [
  // Names are translated in the UI by scoreboardId; these are the canonical zh fallbacks.
  { scoreboardId: 'mode-endless', name: '无尽榜' },
  { scoreboardId: 'mode-campaign', name: '战役榜' },
  { scoreboardId: 'mode-swarm', name: '连波榜' },
  { scoreboardId: 'diff-abyss', name: '深渊榜' },
  { scoreboardId: 'cb-global', name: '全球榜' },
];

function boardSlot(tab: string): number | null {
  switch (tab) {
    case 'all-time':
    case 'weekly':
    case 'daily':
      return TOY_BOARDS.overall;
    // The season is the endless ladder's month window: same slot, different period, so it costs
    // no board slot and no extra submit — the endless submit already feeds it. The swarm runs
    // its own slot: its score curve is a different beast, and it must not climb this ladder.
    case SEASON_TAB.scoreboardId:
    case 'mode-endless':
      return TOY_BOARDS.endless;
    case 'mode-campaign':
      return TOY_BOARDS.campaign;
    case 'mode-swarm':
      return TOY_BOARDS.swarm;
    case 'diff-abyss':
      return TOY_BOARDS.abyss;
    default:
      return null;
  }
}

/** The tab a run's own mode board is shown under. */
function modeTab(record: RunRecord): string {
  return record.mode === 'campaign'
    ? 'mode-campaign'
    : record.mode === 'swarm'
      ? 'mode-swarm'
      : 'mode-endless';
}

/** The slot that mode board reads. */
function modeSlot(record: RunRecord): number {
  return record.mode === 'campaign'
    ? TOY_BOARDS.campaign
    : record.mode === 'swarm'
      ? TOY_BOARDS.swarm
      : TOY_BOARDS.endless;
}

function submitFailure(failure: ToyFailure): string {
  if (failure.kind === 'not-logged-in') return t('net.toyNotLoggedIn');
  if (failure.kind === 'rate-limited') return t('net.scoreRateLimited');
  return t('net.toyFailed');
}

export interface ToyChannelDeps {
  /** Resolves to the SDK. Defaults to the real loader; tests inject a resolved fake. */
  sdk?: () => Promise<ToyLike | null>;
  /** Read-only client for the Chedda global-board mirror. Null drops the「全球榜」tab data. */
  chedda?: Pick<CloudApi, 'getBoard'>;
  now?: () => number;
}

export class ToyChannel implements Leaderboard {
  readonly kind = 'toy' as const;
  /** Not a real id — the Toy platform does not expose one this game may keep. */
  readonly playerId = 'toy';
  /** The B站 nickname once `loadNickname` has resolved; empty before that. */
  nickname = '';
  /** Best-effort wallet mirror into the platform's per-user cloud storage. Never throws. */
  readonly wallet: WalletMirror;

  private readonly sdkLoader: () => Promise<ToyLike | null>;
  private readonly chedda: Pick<CloudApi, 'getBoard'> | null;
  private readonly now: () => number;
  private client: ToyBoards | null = null;
  private readonly cache = new Map<string, { at: number; view: BoardView }>();
  /** Per-tab rank reads and when they landed; one SDK call per 30 s per tab instead of per open. */
  private readonly rankCache = new Map<string, { at: number; value: PlayerRank | null }>();
  /** Rank reads still on the wire, per tab; concurrent readers join instead of doubling the quota. */
  private readonly rankInflight = new Map<string, Promise<PlayerRank | null>>();

  constructor(deps: ToyChannelDeps = {}) {
    this.sdkLoader = deps.sdk ?? loadToySdk;
    this.chedda = deps.chedda ?? null;
    this.now = deps.now ?? (() => Date.now());
    this.wallet = new ToyWalletMirror(this.sdkLoader);
  }

  /** Resolves the SDK once and keeps it; null means the script never loaded or never defined it. */
  private async boards(): Promise<ToyBoards | null> {
    if (this.client) return this.client;
    const sdk = await this.sdkLoader();
    if (!sdk) return null;
    this.client = new ToyBoards(sdk);
    return this.client;
  }

  // ───────────────────────────── run lifecycle ─────────────────────────────

  beginRun(): void {} // No session concept: the platform validates submits itself.
  abandonRun(): void {}

  // ───────────────────────────── identity ─────────────────────────────

  /**
   * Fetches the player's B站 nickname for the screen's "you" highlight. Must run inside a user
   * gesture (the panel opens from a click) because the platform may show its data-consent dialog
   * on first use. A refusal or an unsupported environment leaves the nickname empty — that costs
   * the highlight, nothing else.
   */
  async loadNickname(): Promise<string | null> {
    if (this.nickname) return this.nickname; // One fetch per session: quota is shared by the Toy.
    const client = await this.boards();
    if (!client) return null;
    const result = await client.profile();
    if (result.ok && result.data) {
      this.nickname = result.data.nickname;
      return this.nickname;
    }
    return null;
  }

  /** The Toy channel never renames: the board shows the B站 nickname. */
  async rename(_raw: string): Promise<NicknameOutcome> {
    return {
      ok: false,
      nickname: this.nickname,
      pending: false,
      message: t('cloud.toyNote'),
    };
  }

  get nicknamePending(): boolean {
    return false;
  }

  // ───────────────────────────── submission ─────────────────────────────

  /**
   * Submits a finished run: the fan-out board slot, then the mode and abyss slots that apply.
   * Each slot keeps the player's historical best, so the three submits of one run agree by
   * construction. Never throws.
   */
  async finishRun(record: RunRecord): Promise<CloudOutcome> {
    const score = Math.max(0, Math.round(record.score));
    if (score <= 0) return { ok: false, message: t('net.scoreZero'), boards: [] };

    const client = await this.boards();
    if (!client) return { ok: false, message: t('net.toyUnavailable'), boards: [] };

    const landed: string[] = [];
    const fanout = await client.submit(TOY_BOARDS.overall, score);
    if (!fanout.ok) {
      // Every slot shares the same login and the same rate budget: if the fan-out submit was
      // refused, the extras can only fail the same way, and trying them would spend quota on
      // three identical refusals.
      this.invalidate();
      return { ok: false, message: submitFailure(fanout), boards: [] };
    }
    landed.push('all-time', 'weekly', 'daily');

    // The extra slots are best-effort, exactly like the category boards on Chedda: one rejected
    // slot must not turn a finished run into an error. The swarm submits to its own slot —
    // dropping it on the endless ladder would let a brick-stream score evict endless players.
    // A frenzy run has no extra slot: the platform has none to spare for a board of its own,
    // so it ranks on the fan-out board alone, and never on the swarm or the abyss ladder —
    // there its score would read as a swarm run played thousands of times over.
    const extras: Array<{ id: string; slot: number }> = isFrenzyRecord(record)
      ? []
      : [
          { id: modeTab(record), slot: modeSlot(record) },
          ...(record.difficulty === 'abyss' ? [{ id: 'diff-abyss', slot: TOY_BOARDS.abyss }] : []),
        ];
    for (const extra of extras) {
      const result = await client.submit(extra.slot, score);
      if (result.ok) landed.push(extra.id);
    }
    this.invalidate();

    const rank = await client.myRank(TOY_BOARDS.overall, 'all');
    const data = rank.ok ? rank.data : null;
    // The SDK's payload is host data passed through raw; only a well-shaped placed answer counts.
    const placed =
      data && typeof data.ranked === 'boolean' && data.ranked && Number.isFinite(data.rank)
        ? data.rank
        : null;
    // The season payout ranks boards, so every board this run landed on gets one month-window
    // rank read: overall always, the mode board, abyss when it applies. That matches the
    // cadence the outcome line already spends on the fan-out board, and a board the run missed
    // simply keeps its earlier snapshot. Campaign reads its own board — every mode ladder pays.
    const seasonRanks: Record<string, number> = {};
    const monthTabs: Array<[string, number]> = [
      ['all-time', TOY_BOARDS.overall],
      ...extras.map((extra) => [extra.id, extra.slot] as [string, number]),
    ];
    for (const [tab, slot] of monthTabs) {
      const month = await client.myRank(slot, 'month');
      const data = month.ok ? month.data : null;
      if (data && data.ranked === true && Number.isFinite(data.rank)) seasonRanks[tab] = data.rank;
    }
    return {
      ok: true,
      message:
        placed !== null ? `${t('net.uploaded')} · ${t('cloud.myRank', { rank: placed })}` : t('net.uploaded'),
      boards: landed,
      ...(placed !== null ? { rank: { rank: placed, total: 0 } } : {}),
      ...(Object.keys(seasonRanks).length > 0 ? { seasonRanks } : {}),
    };
  }

  // ───────────────────────────── reads for the UI ─────────────────────────────

  /** Every tab this channel can serve; the ids are the ones the shared screen already knows. */
  async knownBoards(): Promise<BoardInfo[]> {
    // The Chedda mirror only exists when a client was handed in; the platform package omits it.
    const categories = CATEGORY_TABS.filter((tab) => this.chedda || tab.scoreboardId !== 'cb-global');
    return [...FANOUT_BOARDS, SEASON_TAB, ...categories];
  }

  /** A tab's entries, from a 30-second cache. Null when unreadable — never an exception. */
  async board(scoreboardId: string, limit = 100): Promise<BoardView | null> {
    const cached = this.cache.get(scoreboardId);
    if (cached && this.now() - cached.at < BOARD_TTL_MS) return cached.view;

    let view: BoardView | null = null;
    if (scoreboardId === 'cb-global') {
      view = this.chedda ? await this.cheddaBoard(limit) : null;
    } else {
      const slot = boardSlot(scoreboardId);
      const client = slot !== null ? await this.boards() : null;
      if (client && slot !== null) {
        const period = PERIOD_BY_TAB[scoreboardId] ?? 'all';
        const result = await client.rankList(slot, period, limit);
        // Host data passes through raw by design, so the shape is checked here at the consumption
        // point: anything but an array leaves the view unset and the cached/null fallback stands.
        if (result.ok && Array.isArray(result.data)) {
          view = {
            scoreboardId,
            entries: result.data.map((item) => ({
              rank: item.rank,
              nickname: item.nickname,
              // Submit-side compression is inverted here, at the only place that knows about it,
              // so the screen shows the score that was actually played.
              score: decompressToyScore(item.score),
              streak: 0, // The platform does not carry our streak metadata; the row shows none.
            })),
          };
        }
      }
    }
    if (view) this.cache.set(scoreboardId, { at: this.now(), view });
    return view ?? cached?.view ?? null;
  }

  /**
   * This player's position on a windowed board — the fan-out board by default, `'season'` for
   * the endless month window — from a 30-second cache. The platform gives no total, so none is
   * shown.
   */
  async myRank(tab = 'all-time'): Promise<PlayerRank | null> {
    const cached = this.rankCache.get(tab);
    if (cached && this.now() - cached.at < BOARD_TTL_MS) return cached.value;
    const inflight = this.rankInflight.get(tab);
    if (inflight) return inflight;
    const promise = this.readMyRank(tab).finally(() => {
      if (this.rankInflight.get(tab) === promise) this.rankInflight.delete(tab);
    });
    this.rankInflight.set(tab, promise);
    return promise;
  }

  private async readMyRank(tab: string): Promise<PlayerRank | null> {
    const client = await this.boards();
    if (!client) return null;
    const slot = tab === SEASON_TAB.scoreboardId ? TOY_BOARDS.endless : TOY_BOARDS.overall;
    const result = await client.myRank(slot, PERIOD_BY_TAB[tab] ?? 'all');
    if (!result.ok) return null;
    const data = result.data;
    // Host shape: an unplaced, malformed or mis-typed answer is no rank rather than a crash.
    if (!data || typeof data.ranked !== 'boolean' || !Number.isFinite(data.rank)) return null;
    if (!data.ranked) return null;
    const value: PlayerRank = {
      rank: data.rank,
      score: decompressToyScore(data.score),
      streak: 0,
      totalPlayers: 0,
    };
    this.rankCache.set(tab, { at: this.now(), value });
    return value;
  }

  invalidate(): void {
    this.cache.clear();
    // A submit just rewrote this player's best: the cached ranks must not outlive it.
    this.rankCache.clear();
    this.rankInflight.clear();
  }

  private async cheddaBoard(limit: number): Promise<BoardView | null> {
    if (!this.chedda) return null;
    const result = await this.chedda.getBoard('all-time', limit);
    return result.ok ? result.data : null;
  }
}
