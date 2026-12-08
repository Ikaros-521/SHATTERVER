import type { EconomyState, SeasonBest } from '../core/storage';

/**
 * Seasons — calendar-month ranked windows with an auto-settled participation reward.
 *
 * The boards keep every historical best forever, so anyone past the first few entries has
 * nothing left to chase. A season gives every ladder a recurring finish line: at rollover the
 * finished month pays out on each board the player held a month-window rank on — the overall
 * month window as the headline ladder, then endless, abyss, campaign and swarm with tables
 * of their own — plus a participation reward for playing at all. It settles automatically like the
 * milestones: no claim step, because "forgot to claim" is a dead-end screen, not a hook.
 *
 * Nothing here talks to a server. The season index *is* the calendar month, computed from the
 * local clock, so every device agrees on the boundaries. A hand-rolled clock could farm the
 * participation reward once per imagined month; at 200 a month that is not worth defending.
 *
 * Per-channel reality: only the Toy channel can report a month-window rank per board today, so
 * its snapshots (`EconomyState.season.best`) stay empty everywhere else and those seasons pay
 * the participation reward only. That is the intended degradation, not a gap — the web channel's
 * season board is a display filtered from the all-time board and is never used for payouts.
 */

/** Stardust for finishing a season with at least one scoring run. */
export const SEASON_REWARD = 200;

/** Rank at or above which a board's top bonus pays. */
export const SEASON_TOP_RANK = 10;
/** Rank at or above which a board's high bonus pays. */
export const SEASON_HIGH_RANK = 100;

/**
 * Per-board season payout tables, keyed by board tab id. The overall month window pays best —
 * it is the headline ladder every mode feeds. Endless and abyss pay the same top bonus (endless
 * is the flagship ladder, abyss is its hardest gate); campaign pays a step below, since its
 * ladder refills with every difficulty climb rather than with depth. Swarm pays a step under
 * that again — its ladder is the newest and the least climbed, so a rank there says the least.
 * Bonuses within one board
 * are exclusive (top10 *or* top100), across boards they stack.
 */
export const SEASON_BOARD_TIERS: Record<string, { top: number; high: number }> = {
  'all-time': { top: 1000, high: 500 },
  'mode-endless': { top: 800, high: 300 },
  'diff-abyss': { top: 800, high: 400 },
  'mode-campaign': { top: 600, high: 300 },
  'mode-swarm': { top: 500, high: 250 },
};

/** What a finished season paid, as the menu banner quotes it. */
export interface SeasonSettlementView {
  /** Absolute month index the settlement belongs to. */
  index: number;
  /** The best month-window rank the season saw, when its channel could report one. */
  rank: number | null;
  /** Stardust paid with the settlement; always at least {@link SEASON_REWARD}. */
  reward: number;
}

/** The reward a finished season earns: participation, plus one tier bonus per ranked board. */
export function seasonRewardOf(runs: number, best: SeasonBest | undefined): number {
  if (runs < 1) return 0;
  let reward = SEASON_REWARD;
  for (const [tab, rank] of Object.entries(best ?? {})) {
    const tiers = SEASON_BOARD_TIERS[tab];
    if (!tiers) continue;
    if (rank <= SEASON_TOP_RANK) reward += tiers.top;
    else if (rank <= SEASON_HIGH_RANK) reward += tiers.high;
  }
  return reward;
}

/** The best month-window rank across boards, for the banner's single-number quote. */
export function seasonBestRank(best: SeasonBest | undefined): number | null {
  const ranks = Object.values(best ?? {});
  return ranks.length > 0 ? Math.min(...ranks) : null;
}

/**
 * The calendar month a date falls in, as one ever-growing index (`year * 12 + month`). Local
 * time throughout: the board windows are platform-side, but the boundaries every device's
 * banner and settlement agree on are the player's own calendar.
 */
export function seasonIndexAt(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth();
}

/** `YYYY-MM` tag for menus and notes; purely presentational. */
export function seasonTagOf(index: number): string {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** Whole days between now and the season's end; 1 on the season's last day. */
export function seasonDaysLeft(index: number, now: Date): number {
  const end = new Date(Math.floor(index / 12), (index % 12) + 1, 1).getTime();
  const day = 24 * 60 * 60 * 1000;
  return Math.max(1, Math.ceil((end - now.getTime()) / day));
}

/** Local timestamp of the season's first instant, for date-filtering board entries. */
export function seasonStartMs(index: number): number {
  return new Date(Math.floor(index / 12), index % 12, 1).getTime();
}

/**
 * Rolls the season state forward when the calendar has moved past it, settling the finished
 * season into `settled` and paying its reward. Idempotent within a month; the state on a fresh
 * save (index 0) just arms itself. Returns whether the state moved, so callers know to persist.
 * Runs where the wallet pays nothing (fixed seeds) never reach this via `settleEconomy`, so a
 * replayed seed cannot roll a season either.
 */
export function advanceSeason(econ: EconomyState, now: Date): boolean {
  const index = seasonIndexAt(now);
  if (econ.season.index === 0) {
    econ.season.index = index;
    return true;
  }
  if (econ.season.index === index) return false;
  const previous = econ.season;
  const reward = seasonRewardOf(previous.runs, previous.best);
  if (previous.runs >= 1) {
    // One-time by nature, so it bypasses the daily soft cap like every other one-time reward.
    econ.season.settled = {
      index: previous.index,
      rank: seasonBestRank(previous.best),
      reward,
    };
    econ.stardust += reward;
    econ.lifetime += reward;
  } else {
    // A season skipped entirely clears the old banner: quoting a two-seasons-ago payout as
    // "last season" would be a lie.
    econ.season.settled = null;
  }
  econ.season.index = index;
  econ.season.runs = 0;
  econ.season.best = {};
  return true;
}
