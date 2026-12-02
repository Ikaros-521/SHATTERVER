/**
 * The title screen's attract-mode build, shared by the DOM app and the WeChat shell: the same
 * showy handful of upgrades for both, always from the pool, always at the demo's own levels.
 */
import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { DEMO_LEVELS, DEMO_POOL, demoLevel, demoStarter } from '../src/game/attract';

describe('attract mode', () => {
  it('draws 9–13 pool upgrades at level 1–2, each once', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const starter = demoStarter(new RNG(seed));
      const ids = Object.keys(starter.grants);
      expect(ids.length).toBeGreaterThanOrEqual(9);
      expect(ids.length).toBeLessThanOrEqual(13);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) {
        expect(DEMO_POOL).toContain(id);
        expect([1, 2]).toContain(starter.grants[id]);
      }
      // The empty `demo` starter: nothing else rides along into the title's run.
      expect(starter.id).toBe('demo');
      expect(starter.crystals).toBe(0);
    }
  });

  it('opens on one of the demo sectors', () => {
    for (let seed = 1; seed <= 40; seed++) expect(DEMO_LEVELS).toContain(demoLevel(new RNG(seed)));
  });
});
