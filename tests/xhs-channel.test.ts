import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RunRecord } from '../src/core/storage';
import { XhsChannel, fromXhsScore, toXhsScore, type RankApi } from '../src/xhs/channel';
import { createXhsChannel, prepareMiniTool } from '../src/xhs/platform';

const run: RunRecord = {
  mode: 'campaign',
  difficulty: 'standard',
  score: 12_345_678,
  level: 5,
  code: '1-5',
  name: 'SECTOR',
  combo: 0,
  damage: 0,
  kills: 0,
  time: 90,
  won: false,
  date: 1,
  seed: 123,
  build: {},
};

function sdk() {
  return {
    submitScore: vi.fn<RankApi['submitScore']>(async ({ score }) => ({ score })),
    getRankList: vi.fn<RankApi['getRankList']>(async () => ({
      data: [
        { rank: 1, score: 5.01, nickname: '小星' },
        { rank: 2, score: 5.01, nickname: null },
      ],
    })),
    getMyRank: vi.fn<RankApi['getMyRank']>(async ({ board }) => ({
      status: 'EXACT' as const,
      rank: 10 + board,
      score: toXhsScore(run.score),
    })),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('MiniTool public leaderboards', () => {
  it('needs 9.51 and all three methods, independently of storage availability', async () => {
    const api = sdk();
    for (const [buildVersion, miniTool, ready] of [
      [undefined, api, false],
      [9509999, api, false],
      ['9510000', api, true],
      [9551000, { ...api, getMyRank: undefined }, false],
    ] as const) {
      vi.stubGlobal('window', { xhs: { launchOptions: { miniToolEnv: { buildVersion } }, miniTool } });
      await prepareMiniTool([]);
      expect(!!createXhsChannel()).toBe(ready);
    }
    expect(api.getMyRank).not.toHaveBeenCalled();
  });

  it('keeps scores distinct and reversible within the platform range', () => {
    let last = 0;
    for (const score of [1, 999_999, 1_000_000, run.score, 9e9, 9e9 + 1, 1e10, 1e12, 1e20, 1e30]) {
      const value = toXhsScore(score);
      expect(value).toBeGreaterThan(last);
      expect(value).toBeLessThanOrEqual(1e6);
      if (score <= 1e12) expect(fromXhsScore(value)).toBe(score);
      else expect(fromXhsScore(value) / score).toBeCloseTo(1, 10);
      last = value;
    }
  });

  it.each([
    ['campaign', 'standard', [1, 3]],
    ['endless', 'abyss', [1, 2, 4]],
    ['swarm', 'abyss', [1, 5, 4]],
  ] as const)('submits %s on the matching slots with no identity fields', async (mode, difficulty, slots) => {
    const api = sdk();
    const channel = new XhsChannel(api);
    const outcome = await channel.finishRun({ ...run, mode, difficulty });
    expect(outcome.ok).toBe(true);
    expect(api.submitScore.mock.calls).toEqual(slots.map((board) => [{ board, score: 1234.5678 }]));
    expect(outcome.seasonRanks).toMatchObject({ 'all-time': 11, ['mode-' + mode]: slots[1] + 10 });
    if (difficulty === 'abyss') expect(outcome.seasonRanks?.['diff-abyss']).toBe(14);
    expect(outcome.rank?.rank).toBe(11);
    expect(api.getRankList).not.toHaveBeenCalled();
    expect(api.getMyRank.mock.calls).toContainEqual([{ board: slots[1], period: 'month' }]);
  });

  it('lands a frenzy run on the overall board alone, never on the swarm or abyss slots', async () => {
    const api = sdk();
    const channel = new XhsChannel(api);
    const outcome = await channel.finishRun({
      ...run,
      mode: 'swarm',
      frenzy: true,
      difficulty: 'abyss',
    });
    // The platform has no slot to spare for a board of its own, so it ranks on the overall
    // board — and nowhere else: on the swarm or the abyss ladder its score would read as a
    // swarm run played thousands of times over.
    expect(api.submitScore.mock.calls).toEqual([[{ board: 1, score: 1234.5678 }]]);
    expect(outcome.boards).toEqual(['all-time', 'weekly', 'daily', 'season']);
    expect(outcome.seasonRanks).toEqual({ 'all-time': 11 });
    // Only the overall board's month window is read back for the season payout.
    expect(api.getMyRank.mock.calls.filter(([query]) => query.period === 'month')).toEqual([
      [{ board: 1, period: 'month' }],
    ]);
  });

  it('maps each tab to the same list and self window, keeping platform names out of identity', async () => {
    const api = sdk();
    const channel = new XhsChannel(api);
    const boards = await channel.knownBoards();
    expect(boards).toHaveLength(8);
    for (const { scoreboardId } of boards) {
      const view = await channel.board(scoreboardId);
      await channel.myRank(scoreboardId);
      expect(view?.entries.map((e) => [e.nickname, e.score])).toEqual([
        ['小星', 50100],
        ['', 50100],
      ]);
    }
    expect(api.getRankList.mock.calls).toEqual(api.getMyRank.mock.calls);
    expect(api.getRankList.mock.calls).toEqual([
      [{ board: 1, period: 'all' }],
      [{ board: 1, period: 'week' }],
      [{ board: 1, period: 'day' }],
      [{ board: 1, period: 'month' }],
      [{ board: 2, period: 'all' }],
      [{ board: 3, period: 'all' }],
      [{ board: 5, period: 'all' }],
      [{ board: 4, period: 'all' }],
    ]);
    expect(channel.nickname).toBe('');
    expect(channel.playerId).toBe('');
    expect(await channel.board('unknown')).toBeNull();
  });

  it.each(['OVER_LIMIT', 'NO_SCORE', 'NOT_PARTICIPATING'] as const)(
    'distinguishes %s from network errors',
    async (status) => {
      const api = sdk();
      api.getMyRank.mockResolvedValue({ status, rank: null, score: null });
      const channel = new XhsChannel(api);
      expect(await channel.myRank()).toEqual({ status, rank: null });
      expect((await channel.finishRun(run)).seasonRanks).toEqual({});
    },
  );

  it('coalesces concurrent reads and expires at 30 seconds or Beijing midnight', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T15:59:55Z'));
    const api = sdk();
    const channel = new XhsChannel(api);
    await Promise.all([channel.board('daily'), channel.board('daily')]);
    await channel.board('daily');
    expect(api.getRankList).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    await channel.board('daily');
    await vi.advanceTimersByTimeAsync(30001);
    await channel.board('daily');
    expect(api.getRankList).toHaveBeenCalledTimes(3);
    await channel.finishRun(run);
    await channel.board('daily');
    expect(api.getRankList).toHaveBeenCalledTimes(4);
  });

  it('backs off on 2002, distinguishes real empty lists and never caches failed reads', async () => {
    vi.useFakeTimers();
    const api = sdk();
    api.getRankList.mockRejectedValue({ errCode: 2002 });
    const channel = new XhsChannel(api);
    const pending = channel.board('weekly');
    await vi.advanceTimersByTimeAsync(7500);
    expect(await pending).toBeNull();
    expect(api.getRankList).toHaveBeenCalledTimes(5);
    api.getRankList.mockResolvedValue({ data: [] });
    expect((await channel.board('weekly'))?.entries).toEqual([]);
  });

  it('stops after permission denial from any call and disables both entry points', async () => {
    const api = sdk();
    api.getRankList.mockRejectedValue({ errCode: 1005 });
    const channel = new XhsChannel(api);
    channel.onUnavailable = vi.fn();
    expect(await channel.board('daily')).toBeNull();
    expect(channel.unavailable).toBe(true);
    expect(channel.onUnavailable).toHaveBeenCalledOnce();
    expect(await channel.knownBoards()).toEqual([]);
    expect((await channel.finishRun(run)).ok).toBe(false);
    expect(api.submitScore).not.toHaveBeenCalled();
  });

  it('does not replay writes with unknown outcomes, rejected scores or rate limits', async () => {
    for (const code of [2004, 1004, 2009, 1005]) {
      const api = sdk();
      api.submitScore.mockRejectedValue({ errCode: code });
      api.getMyRank.mockResolvedValue({ status: 'NO_SCORE', rank: null, score: null });
      const channel = new XhsChannel(api);
      expect((await channel.finishRun(run)).ok).toBe(false);
      expect(api.submitScore).toHaveBeenCalledTimes(1);
      expect(api.getMyRank).toHaveBeenCalledTimes(code === 2004 ? 1 : 0);
    }
  });

  it('reconciles an uncertain write against today without replaying the slot', async () => {
    const api = sdk();
    api.submitScore.mockRejectedValueOnce({ errCode: 2004 });
    const result = await new XhsChannel(api).finishRun(run);
    expect(api.getMyRank).toHaveBeenCalledWith({ board: 1, period: 'day' });
    expect(result.ok).toBe(true);
    expect(api.submitScore.mock.calls.map(([q]) => q.board)).toEqual([1, 3]);
  });

  it('skips invalid runs and retains successful slots on partial failure', async () => {
    const api = sdk();
    const channel = new XhsChannel(api);
    for (const score of [0, -1, NaN, Infinity])
      expect((await channel.finishRun({ ...run, score })).ok).toBe(false);
    expect(api.submitScore).not.toHaveBeenCalled();
    api.submitScore.mockResolvedValueOnce({ score: 1234.5678 }).mockRejectedValueOnce({ errCode: 2009 });
    const result = await channel.finishRun(run);
    expect(result.boards).not.toContain('mode-campaign');
    expect(result.seasonRanks).toEqual({ 'all-time': 11 });
  });
});
