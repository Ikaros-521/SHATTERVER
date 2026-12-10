import { hashString } from '../core/rng';

/**
 * 「每日挑战」— the daily challenge: one seeded endless run a day.
 *
 * The seed derives from the local day key, so everyone who starts the challenge that day plays
 * the same walls, the same draft stream, the same luck. The scoring run lands on the cloud
 * boards through the ordinary path — and the Toy overall slot's `day` window (the cloud
 * screen's existing 「每日」 tab, fed by every scoring run) therefore ranks the day's
 * challengers on the same content without a board slot of its own.
 *
 * The once-a-day gate burns on a *completed* run (`finishRun` in the DOM app): quitting a bad
 * start leaves the day open, so the restart is still today's scored challenge. Retries after
 * a settled day play on as unscored practice.
 */

/** The day's seed: same key, same run, everywhere. */
export function dailySeed(dayKey: string): number {
  return hashString(`shatterverse-daily-${dayKey}`);
}

/** True when today's scored challenge has not been settled yet (a fresh day, or unfinished). */
export function challengeDue(state: { date: string; done: boolean }, today: string): boolean {
  return state.date !== today || !state.done;
}
