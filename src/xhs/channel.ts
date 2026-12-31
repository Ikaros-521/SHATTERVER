import { t } from '../core/i18n';
import type { RunRecord } from '../core/storage';
import { isFrenzyRecord } from '../game/run';
import type { BoardInfo, BoardView } from '../net/cheddaboards';
import type { CloudOutcome, NicknameOutcome } from '../net/cloud';
import type { Leaderboard, RankResult } from '../net/leaderboard';

type Period = 'all' | 'month' | 'week' | 'day';
type Query = { board: number; period: Period };
type Row = { rank: number; score: number; nickname: string | null };
type Standing =
  | { status: 'EXACT'; rank: number; score: number }
  | { status: 'NO_SCORE' | 'OVER_LIMIT' | 'NOT_PARTICIPATING'; rank: null; score: null };

export interface RankApi {
  submitScore(input: { board: number; score: number }): Promise<{ score: number }>;
  getRankList(input: Query): Promise<{ data: Row[] }>;
  getMyRank(input: Query): Promise<Standing>;
}

// Slot numbers and units are persistent platform data. The period windows share one submit.
const tabs = /* @__PURE__ */ new Map<string, Query>([
  ['all-time', { board: 1, period: 'all' }],
  ['weekly', { board: 1, period: 'week' }],
  ['daily', { board: 1, period: 'day' }],
  ['season', { board: 1, period: 'month' }],
  ['mode-endless', { board: 2, period: 'all' }],
  ['mode-campaign', { board: 3, period: 'all' }],
  ['mode-swarm', { board: 5, period: 'all' }],
  ['diff-abyss', { board: 4, period: 'all' }],
]);

// One platform unit = 10,000 points. Reserve the upper 10% of the platform range for
// exceptionally deep runs, using a continuous log tail through 1e30 game points.
const pivot = 9_000_000_000;
const scale = 100_000 / /* @__PURE__ */ Math.log(1e30 / pivot);
export function toXhsScore(points: number): number {
  return points <= pivot ? points / 10_000 : Math.min(1_000_000, 900_000 + Math.log(points / pivot) * scale);
}
export function fromXhsScore(value: number): number {
  return Math.round(value <= 900_000 ? value * 10_000 : pivot * Math.exp((value - 900_000) / scale));
}

function validScore(score: number): boolean {
  return Number.isFinite(score) && score >= 0 && score <= 1_000_000;
}

function errorCode(error: unknown): number | undefined {
  return (error as { errCode?: number } | null)?.errCode;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Only in-memory, short-lived reads. Invalidating never lets an older request repopulate a slot. */
class Reads<T> {
  private entries = new Map<
    string,
    { expires: number; pending: Promise<T | null>; timer: ReturnType<typeof setTimeout> }
  >();

  clear(): void {
    for (const entry of this.entries.values()) clearTimeout(entry.timer);
    this.entries.clear();
  }

  read(query: Query, load: () => Promise<T | null>): Promise<T | null> {
    const key = query.board + ':' + query.period;
    const now = Date.now();
    const cached = this.entries.get(key);
    if (cached && cached.expires > now) return cached.pending;
    if (cached) clearTimeout(cached.timer);
    // All platform periods turn over at Beijing midnight.
    const midnight = now + 86_400_000 - ((now + 28_800_000) % 86_400_000);
    const expires = Math.min(now + 30_000, midnight);
    // Remove the reference on expiry even if this tab is never opened again.
    const timer = setTimeout(() => this.entries.delete(key), expires - now);
    const pending = load()
      .catch(() => null)
      .then((value) => {
        if (value === null && this.entries.get(key)?.pending === pending) {
          clearTimeout(timer);
          this.entries.delete(key);
        }
        return value;
      });
    this.entries.set(key, { expires, pending, timer });
    return pending;
  }
}

export class XhsChannel implements Leaderboard {
  readonly kind = 'xhs';
  readonly playerId = '';
  readonly nickname = '';
  readonly nicknamePending = false;
  unavailable = false;
  onUnavailable?: () => void;
  private lists = new Reads<BoardView>();
  private ranks = new Reads<RankResult>();

  constructor(private readonly api: RankApi) {}

  beginRun(): void {}
  abandonRun(): void {}

  async rename(): Promise<NicknameOutcome> {
    return { ok: false, nickname: '', pending: false, message: t('cloud.sub') };
  }

  invalidate(): void {
    this.lists.clear();
    this.ranks.clear();
  }

  private async request<T>(call: () => Promise<T>, writing = false): Promise<T> {
    for (let attempt = 0; !this.unavailable; attempt++) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await Promise.race([
          call(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject({ errCode: writing ? 2004 : 0 }), 8000);
          }),
        ]);
        if (!this.unavailable) return result;
      } catch (error) {
        const code = errorCode(error);
        if (code === 1005 || code === 10003 || (code === 2008 && attempt > 0)) {
          if (!this.unavailable) {
            this.unavailable = true;
            this.invalidate();
            this.onUnavailable?.();
          }
        } else if (
          (!writing && code === 2002 && attempt < 4) ||
          ((code === 2008 || code === 2999) && attempt === 0)
        ) {
          await wait(500 * 2 ** attempt);
          continue;
        }
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error('Rank unavailable');
  }

  async knownBoards(): Promise<BoardInfo[]> {
    return this.unavailable
      ? []
      : [...tabs.keys()].map((scoreboardId) => ({ scoreboardId, name: scoreboardId }));
  }

  async board(scoreboardId: string): Promise<BoardView | null> {
    const query = tabs.get(scoreboardId);
    if (!query || this.unavailable) return null;
    return this.lists.read(query, async () => {
      const { data } = await this.request(() => this.api.getRankList({ ...query }));
      if (
        !Array.isArray(data) ||
        data.length > 100 ||
        !data.every(
          (row) => Number.isInteger(row?.rank) && row.rank >= 1 && row.rank <= 100 && validScore(row.score),
        )
      )
        return null;
      return {
        scoreboardId,
        entries: data.map((row) => ({
          rank: row.rank,
          nickname: typeof row.nickname === 'string' ? row.nickname.trim() : '',
          score: fromXhsScore(row.score),
          streak: 0,
        })),
      };
    });
  }

  private standing(query: Query): Promise<RankResult | null> {
    if (this.unavailable) return Promise.resolve(null);
    return this.ranks.read(query, async () => {
      const result = await this.request(() => this.api.getMyRank({ ...query }));
      switch (result.status) {
        case 'EXACT':
          if (
            !Number.isInteger(result.rank) ||
            result.rank < 1 ||
            result.rank > 500 ||
            !validScore(result.score)
          )
            return null;
          return { rank: result.rank, score: fromXhsScore(result.score), streak: 0, totalPlayers: 0 };
        case 'OVER_LIMIT':
        case 'NO_SCORE':
        case 'NOT_PARTICIPATING':
          return { rank: null, status: result.status };
        default:
          return null;
      }
    });
  }

  async myRank(tab = 'all-time'): Promise<RankResult | null> {
    const query = tabs.get(tab);
    return query ? this.standing(query) : null;
  }

  async finishRun(record: RunRecord): Promise<CloudOutcome> {
    const boards: string[] = [];
    const fail = (key: string) => ({ ok: false, boards, message: t(key) });
    if (this.unavailable) return fail('cloud.xhsUnavailable');
    if (!Number.isFinite(record.score) || record.score <= 0) return fail('net.scoreZero');

    const score = toXhsScore(record.score);
    // A frenzy swarm run ranks on the overall board alone: the platform has no slot to spare
    // for a board of its own, and its score must not climb the swarm or the abyss ladder — it
    // would read as a swarm run played thousands of times over.
    const frenzy = isFrenzyRecord(record);
    const targets = frenzy ? ['all-time'] : ['all-time', 'mode-' + record.mode];
    if (record.difficulty === 'abyss' && !frenzy) targets.push('diff-abyss');
    let problem = '';
    for (const id of targets) {
      const query = tabs.get(id)!;
      try {
        const result = await this.request(() => this.api.submitScore({ board: query.board, score }), true);
        if (!validScore(result?.score) || result.score < score) throw { errCode: 2004 };
      } catch (error) {
        if (this.unavailable) return fail('cloud.xhsUnavailable');
        const code = errorCode(error);
        if (code === 2004) {
          // The server may have accepted this write. Reconcile the best score once, never resend.
          this.ranks.clear();
          const mine = await this.standing({ board: query.board, period: 'day' });
          if (this.unavailable) return fail('cloud.xhsUnavailable');
          if (mine?.rank == null || mine.score !== record.score) {
            problem = 'cloud.xhsPending';
            break;
          }
        } else {
          problem = code === 2009 ? 'net.scoreRateLimited' : 'cloud.xhsFailed';
          break;
        }
      }
      boards.push(id);
    }
    this.invalidate();
    if (!boards.length) return fail(problem);
    const seasonRanks: Record<string, number> = {};
    const [mine] = await Promise.all([
      this.myRank(),
      ...boards.map(async (id) => {
        const rank = await this.standing({ board: tabs.get(id)!.board, period: 'month' });
        if (rank?.rank != null) seasonRanks[id] = rank.rank;
      }),
    ]);
    if (this.unavailable) return fail('cloud.xhsUnavailable');
    const message = problem
      ? t(problem === 'cloud.xhsPending' ? problem : 'cloud.xhsPartial')
      : t('net.uploaded');
    return {
      ok: true,
      boards: [...boards, 'weekly', 'daily', 'season'],
      seasonRanks,
      message: mine?.rank != null ? message + ' · ' + t('cloud.myRank', { rank: mine.rank }) : message,
      ...(mine?.rank != null ? { rank: { rank: mine.rank, total: 0 } } : {}),
    };
  }
}
