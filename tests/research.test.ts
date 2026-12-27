import { describe, expect, it, vi } from 'vitest';
import { defaultSave, loadSave, storeSave } from '../src/core/storage';
import { settleFinishedRun } from '../src/game/finish';
import { Session } from '../src/game/session';
import { trainingSessionOptions } from '../src/game/training';
import { UPGRADE_MAP } from '../src/game/upgrades/defs';
import { meetsRequires } from '../src/game/upgrades/draft';
import { Trial, TRIALS, trialConfig } from '../src/game/trials';
import {
  ORBIT_DAYS,
  PATHS,
  freshResearch,
  nextUpgrade,
  pathById,
  pathProgress,
  rotationAt,
  restoreResearch,
  studyBuild,
  suggestPath,
  trialOpen,
} from '../src/game/research';

describe('build research', () => {
  const nova = pathById('supernova')!;
  it('follows the full dependency chain and highlights missing levels, not duplicates', () => {
    expect(nova.needs).toEqual({ explosive: 2, meltdown: 1, chainreaction: 1, supernova: 1 });
    expect(nextUpgrade(nova, { explosive: 1 })).toBe('explosive');
    expect(nextUpgrade(nova, nova.needs)).toBeUndefined();
    expect(pathProgress(nova, { explosive: 4, chainreaction: 1 })).toEqual([3, 5]);
    expect(pathById('constructor')).toBeUndefined();
    expect(trialOpen(freshResearch(), PATHS[0])).toBe(true);
    expect(trialOpen(freshResearch(), nova)).toBe(false);
  });

  it('credits recorded losses in each mode, ignoring unscored play, and respects tracking', () => {
    for (const mode of ['swarm', 'campaign', 'endless'] as const) {
      const save = defaultSave();
      const session = new Session(mode, 42);
      session.grant('explosive', 2);
      const state = save.records.research;
      settleFinishedRun(save, session, false, false, null);
      expect(state).toEqual(freshResearch());
      settleFinishedRun(save, session, false, true, null);
      expect(state.peaks.explosive).toBe(2);
      expect(trialOpen(state, nova)).toBe(true);
      expect(suggestPath(state, session.run.upgrades)).toBe(nova);
      state.tracked = 'rebound';
      expect(suggestPath(state, session.run.upgrades).id).toBe('rebound');
      studyBuild(state, { explosive: 1 });
      expect(state.peaks.explosive).toBe(2);
      expect(defaultSave().records.research).toEqual(freshResearch());
    }
  });

  it('migrates recent builds plus older first uses without treating separate runs as a completed build', () => {
    const state = restoreResearch(undefined, [{ build: { explosive: 2, meltdown: 1 } }], {
      chainreaction: true,
      void: true,
    });
    expect(pathProgress(nova, state.peaks)).toEqual([4, 5]);
    expect(state.peaks.supernova).toBeUndefined();
    expect(state.peaks.void).toBe(1);
    expect(state.stars).toEqual([]);
  });

  it('persists personal bests beyond the history window and repairs malformed entries', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    try {
      const save = defaultSave();
      save.records.research = {
        ...freshResearch(),
        tracked: 'supernova',
        peaks: { explosive: 88, unknown: 2, split: -2 },
        bestMs: { supernova: 7700, rebound: -1 },
        stars: ['rebound', 'supernova', 'supernova'],
      };
      storeSave(save);
      const restored = loadSave().records.research;
      expect(restored).toEqual({
        tracked: 'supernova',
        peaks: { explosive: 2 },
        bestMs: { supernova: 7700 },
        stars: ['supernova'],
        equipped: [],
        fusionBest: {},
        rotation: { days: 0, last: '' },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('featured trial rotation', () => {
  it('previews the next local day across year boundaries and covers every extra preset', () => {
    const seen = new Set<string>();
    for (let day = 29; day <= 33; day++) {
      const current = rotationAt(new Date(2026, 11, day, 23, 59));
      const next = rotationAt(new Date(2026, 11, day + 1));
      expect(current.tomorrow).toBe(next.today);
      expect(current.today).not.toBe(PATHS[0]);
      seen.add(current.today.id);
    }
    expect(seen.size).toBe(PATHS.length - 1);
  });

  it('counts a featured win once per date, retains missed-day progress and leaves permanent access alone', () => {
    const s = new Session('campaign', 9);
    const state = freshResearch();
    const dates = [new Date(2026, 11, 30), new Date(2026, 11, 31), new Date(2027, 0, 5)];
    for (const [i, now] of dates.entries()) {
      const { today, key } = rotationAt(now);
      const trial = new Trial(today.id, now);
      s.phase = 'over';
      trial.finish(state, s);
      s.phase = 'draft';
      new Trial('recursion', now).finish(state, s);
      expect(state.rotation.days).toBe(i);
      expect(suggestPath(state, {}, now)).toBe(today);
      trial.finish(state, s);
      new Trial(today.id, now).finish(state, s);
      expect(state.rotation).toEqual({ days: i + 1, last: key });
      expect(trialOpen(state, today)).toBe(false);
    }
    const previous = rotationAt(dates[0]);
    new Trial(previous.today.id, dates[0]).finish(state, s);
    expect(restoreResearch(state, [], {}).rotation).toEqual({ days: ORBIT_DAYS, last: '2027-01-05' });
    expect(state.peaks).toEqual({});
  });
});

describe('preset trials', () => {
  it('a loss cannot earn a star even when the bonus condition is met', () => {
    const state = freshResearch();
    const s = new Session('campaign', 1);
    s.phase = 'over';
    s.world.parries = 60;
    const trial = new Trial('rebound');
    expect(trial.finish(state, s)).toMatchObject({ won: false, star: false, value: 60 });
    expect(state).toEqual(freshResearch());
  });

  it('keeps a previous best and star on slower clears', () => {
    const s = new Session('campaign', 5);
    const state = freshResearch();
    const trial = new Trial('supernova');
    s.phase = 'draft';
    s.run.time = 30;
    expect(trial.finish(state, s).star).toBe(true);
    s.run.time = 30.01;
    expect(trial.finish(state, s)).toMatchObject({ won: true, star: false, record: false });
    expect(state.bestMs.supernova).toBe(30000);
    expect(state.stars).toEqual(['supernova']);
  });

  it.each(PATHS)(
    'can actually clear the $id trial and earn its bonus without changing normal progression',
    (path) => {
      const config = trialConfig(path);
      expect(config.companions).toEqual([]);
      for (const [id, level] of Object.entries(config.upgrades)) {
        expect(level).toBeLessThanOrEqual(UPGRADE_MAP[id].maxLevel);
        expect(meetsRequires(UPGRADE_MAP[id], config.upgrades)).toBe(true);
      }
      const state = freshResearch();
      const s = new Session('campaign', TRIALS[path.id].seed, {
        ...trainingSessionOptions(config),
        bot: true,
        botSloppy: true,
      });
      expect(s.world.boss?.def.id).toBe(config.boss);
      expect(s.world.character).toBeNull();
      const trial = new Trial(path.id);
      s.start();
      for (let frame = 0; frame < 90 * 60 && s.phase === 'playing'; frame++) {
        s.update(1 / 60);
        trial.sample(s);
      }
      expect(trial.finish(state, s)).toMatchObject({ won: true, star: true, record: true });
      expect(state.stars).toEqual([path.id]);
      expect(state.peaks).toEqual({});
    },
    15000,
  );
});
