import { describe, expect, it } from 'vitest';
import { simulate, sensible, summarize, type Policy } from './sim';

/**
 * The fun dashboard — the run metrics a felt-fun claim has to move, printed in one table.
 *
 * Nothing here gates a release: it is a measurement instrument, not a balance gate. Run it
 * before and after any pacing/feedback/decision change and compare the two tables:
 *
 *   FUN_REPORT=1 npx vitest run tests/fun-report.test.ts
 *
 * What each column means:
 * - `payoff/min`: kills + elemental reactions + perfect catches + overdrives + parries per
 *   minute of play — how often the field answers the player with an event.
 * - `decisions/h`: drafts resolved per hour — the roguelike's choice cadence.
 * - `blocks` / `perfectBlocks`: the paddle's defensive verbs, which the block achievement
 *   grades; `parries` the riposte school's counter.
 * - `maxCombo`, `damageTaken`: the streak the run strung together and what it cost.
 *
 * The bot plays the lattice stand-in (`simulate` opens no character bosses — the documented
 * harness boundary), so absolute numbers are a lower bound on a human's event rate; the point
 * is the before/after delta on the same instrument.
 */

const RUN = import.meta.env.FUN_REPORT === '1';

/** Seeds away from the balance suite's own — a dashboard sample, not a second gate set. */
const SEEDS = [51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62];

interface Row {
  seed: number;
  won: boolean;
  min: number;
  payoffPerMin: number;
  decisionsPerH: number;
  blocks: number;
  perfectBlocks: number;
  parries: number;
  maxCombo: number;
  damageTaken: number;
}

describe.skipIf(!RUN)('fun dashboard', () => {
  it('prints the payoff pacing of a campaign sample', () => {
    const rows: Row[] = [];
    for (const seed of SEEDS) {
      let decisions = 0;
      const counting: Policy = (draft, levels, rng) => {
        decisions++;
        return sensible(draft, levels, rng);
      };
      const result = simulate({ seed, policy: counting });
      const run = result.session.run;
      const minutes = Math.max(0.01, run.time / 60);
      const payoff = run.kills + run.reactionTriggers + run.perfects + run.overdrives + run.parries;
      rows.push({
        seed,
        won: result.won,
        min: Math.round(minutes * 10) / 10,
        payoffPerMin: Math.round((payoff / minutes) * 10) / 10,
        decisionsPerH: Math.round((decisions / minutes) * 60),
        blocks: run.blocks,
        perfectBlocks: run.perfectBlocks,
        parries: run.parries,
        maxCombo: run.maxCombo,
        damageTaken: run.damageTaken,
      });
    }
    console.table(rows);
    const payoff = summarize(rows.map((row) => row.payoffPerMin));
    const decisions = summarize(rows.map((row) => row.decisionsPerH));
    const blocks = summarize(rows.map((row) => row.blocks));
    const perfectBlocks = summarize(rows.map((row) => row.perfectBlocks));
    console.log(
      'payoff/min',
      payoff,
      '\ndecisions/h',
      decisions,
      '\nblocks',
      blocks,
      '\nperfectBlocks',
      perfectBlocks,
    );
    // Sanity, not a balance gate: the instrument itself must produce signal.
    expect(payoff.median).toBeGreaterThan(0);
    expect(decisions.median).toBeGreaterThan(0);
  });
});
