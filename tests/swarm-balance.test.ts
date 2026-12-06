import { describe, expect, it } from 'vitest';
import { sensible, simulate } from './sim';

/**
 * The swarm mode's pacing gate, calibrated by bot play (`sim.ts`): a competent drafter on the
 * standard tier should land a run in the target band — long enough to feel like a session, short
 * enough to end. The assertions read game-time only (deterministic per seed), so this gate does
 * not share the wall-clock sensitivity of the frame-time checks.
 *
 * Calibrated 2026-12-06, after the mid-run build fix (`refreshBuild`) made drafted cards real:
 * bot medians 21.6–25.4 min over seeds 11–14 (waves 308–348, all deaths by breach) — the wall
 * durability curve is what catches a competent build now. Re-tuned on the same day when a hot
 * build could thin the field faster than a wave poured in: `SWARM_POUR_GAP` is the flood lock,
 * and it must hold (a flood run showed 300 waves in four seconds). The knobs live in `config.ts`
 * under `SWARM_*`.
 */

/** Bot drafter, standard tier, standard seeds. */
const SEEDS = [11, 12, 13];
/** Target session length for a competent player, in game-time minutes. */
const TARGET_MIN = 30;
/** Tolerance half-width of the band, in minutes. */
const BAND_MIN = 10;

describe('swarm balance (bot players)', () => {
  it(
    `a competent run lands near ${TARGET_MIN} minutes (median within ±${BAND_MIN}) and reaches deep waves`,
    () => {
      const times: number[] = [];
      const waves: number[] = [];
      for (const seed of SEEDS) {
        const result = simulate({ seed, mode: 'swarm', policy: sensible, maxSeconds: 3600 });
        const seconds = result.seconds;
        times.push(seconds);
        waves.push(result.session.world.streamWave);
        // A capped run means the mode never ends — the spiral is too soft, not too hard.
        expect(result.session.phase, `seed ${seed} must end by death, not hit the cap`).toBe('over');
      }
      times.sort((a, b) => a - b);
      const medianMin = times[Math.floor(times.length / 2)]! / 60;
      expect(
        medianMin,
        `median swarm run ${medianMin.toFixed(1)}min (waves ${waves.join(',')})`,
      ).toBeGreaterThanOrEqual(TARGET_MIN - BAND_MIN);
      expect(medianMin).toBeLessThanOrEqual(TARGET_MIN + BAND_MIN);
      // Depth floor: the run must actually climb — a short run that never left the shallows
      // would pass the clock while failing the mode.
      for (const wave of waves) expect(wave).toBeGreaterThanOrEqual(15);
    },
    1_800_000,
  );
});
