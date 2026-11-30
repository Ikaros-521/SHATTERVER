import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { Session } from '../src/game/session';
import type { UpgradeDef } from '../src/game/upgrades/types';
import { sensible, type Policy } from './sim';

const DT = 1 / 60;

interface Playthrough {
  /** Shield points lost across the whole run. */
  damageTaken: number;
  /** Sectors cleared. */
  cleared: number;
  won: boolean;
  upgrades: Record<string, number>;
}

function play(seed: number, policy: Policy, options: { sloppy?: boolean } = {}): Playthrough {
  const session = new Session('campaign', seed, {
    bot: true,
    botSloppy: options.sloppy ?? true,
    characterBoss: true,
  });
  const rng = new RNG(seed ^ 0x5eed);
  session.events.on('draft', () => {
    const pick = policy(session.draft, session.run.upgrades, rng);
    if (pick) session.choose(pick.id);
    else session.skip();
  });
  for (let frames = 0; session.phase === 'playing' && frames * DT < 2400; frames++) {
    session.update(DT);
  }
  return {
    damageTaken: session.run.damageTaken,
    cleared: session.run.levelsCleared,
    won: session.phase === 'won',
    upgrades: { ...session.run.upgrades },
  };
}

/**
 * The committed archetype player: whenever the draft shows a Backwater-school card, it takes
 * it; otherwise it drafts like anyone competent.
 */
const backwaterChaser: Policy = (draft: UpgradeDef[], levels: Record<string, number>, rng: RNG) =>
  draft.find((def) => def.id === 'breakpoint' || def.id === 'laststand') ?? sensible(draft, levels, rng);

describe('the sloppy bot', () => {
  it('bleeds through a whole campaign — the fuel the risk school runs on', () => {
    for (const seed of [1, 3]) {
      const sloppy = play(seed, sensible);
      expect(sloppy.damageTaken, `seed ${seed}: shield lost by the end`).toBeGreaterThanOrEqual(4);
      // Seeded slips: the same seed replays the same run.
      const again = play(seed, sensible);
      expect(again.damageTaken, `seed ${seed}: replay`).toBe(sloppy.damageTaken);
    }
  }, 300_000);

  it('gives the Backwater school a run worth having — and the school pays its way', () => {
    let owners = 0;
    let paying = 0;
    for (const seed of [1, 3, 5, 7, 9, 11]) {
      const run = play(seed, backwaterChaser);
      if ((run.upgrades.laststand ?? 0) > 0) {
        owners++;
        // Owning it is only half the deal: a sloppy player is hurt often enough that the
        // bonus is live, and the build still goes the distance — the school is not a trap.
        expect(run.damageTaken, `seed ${seed}: hurt enough for the bonus`).toBeGreaterThanOrEqual(4);
        if (run.cleared >= 12 || run.won) paying++;
      }
    }
    expect(owners, 'drafts where the school is even offered').toBeGreaterThanOrEqual(3);
    expect(paying, 'owners that still go the distance').toBeGreaterThanOrEqual(owners - 1);
  }, 600_000);
});
