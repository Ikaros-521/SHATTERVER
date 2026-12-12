/**
 * The training ground: its roster, the config it opens runs from, and the promise that a
 * training run records nothing.
 *
 * Rule side first (`game/training.ts`), then a real `Session` built from a config — bot-less,
 * stepped by hand — and finally the copy tables against the release red lines, since the
 * shared-dict guards never see this screen's own words.
 */
import { describe, expect, it } from 'vitest';
import { defaultSave } from '../src/core/storage';
import { settleFinishedRun } from '../src/game/finish';
import { BOSS_LOOP } from '../src/game/characterBoss';
import { hasAtLevel } from '../src/game/latticeBoss';
import { BOSSES } from '../src/game/levels/definitions';
import { Session } from '../src/game/session';
import {
  DEFAULT_TRAINING_LEVEL,
  TRAINING_LEVELS,
  campaignPicksAt,
  nativeBossIdAt,
  normalizeTrainingConfig,
  randomTrainingBuild,
  summarizeTraining,
  trainingBossOptions,
  trainingCharacterDef,
  trainingSessionOptions,
  trainingStarters,
} from '../src/game/training';
import { UPGRADES, UPGRADE_MAP } from '../src/game/upgrades/defs';
import { trainingDicts } from '../src/ui/trainingText';

const DT = 1 / 60;

describe('training roster', () => {
  it('offers every campaign boss level, fifth sectors through the end', () => {
    expect(TRAINING_LEVELS).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  });

  it('derives one option per boss, straight from the codex roster', () => {
    const options = trainingBossOptions();
    expect(options).toHaveLength(BOSS_LOOP.length + BOSSES.length);
    for (const option of options) {
      expect(TRAINING_LEVELS).toContain(option.nativeLevel);
      // Every pick resolves back to itself through the roster.
      expect(options.some((one) => one.id === option.id)).toBe(true);
    }
  });

  it('has a native cast for every boss level', () => {
    for (const level of TRAINING_LEVELS) {
      const native = nativeBossIdAt(level);
      expect(trainingBossOptions().some((one) => one.id === native)).toBe(true);
    }
    // The cast's first boss is the fox at the tenth; the fifth keeps its lattice.
    expect(nativeBossIdAt(10)).toBe('fox');
    expect(nativeBossIdAt(5)).toBe('warden');
    expect(trainingCharacterDef('knight')?.id).toBe('knight');
    expect(trainingCharacterDef('warden')).toBeNull();
  });
});

describe('normalizeTrainingConfig', () => {
  it('falls back to the fox home sector on nothing', () => {
    const config = normalizeTrainingConfig(null);
    expect(config.level).toBe(DEFAULT_TRAINING_LEVEL);
    expect(config.boss).toBe(nativeBossIdAt(DEFAULT_TRAINING_LEVEL));
    expect(config.difficulty).toBe('standard');
    expect(config.starter).toBe('blank');
    expect(config.upgrades).toEqual({});
  });

  it('resolves native and drops what it cannot read', () => {
    const config = normalizeTrainingConfig({
      level: 15,
      boss: 'native',
      difficulty: 'nightmare',
      starter: 'no-such-protocol',
      upgrades: { multiball: 999, 'not-a-card': 2, wide: -1 },
    });
    expect(config.boss).toBe('vesper');
    expect(config.difficulty).toBe('nightmare');
    expect(config.starter).toBe('blank');
    // Levels clamp to each card's cap; unknown and non-positive ids drop.
    expect(config.upgrades).toEqual({ multiball: UPGRADE_MAP['multiball']!.maxLevel });
  });

  it('rejects a level that is not a boss level', () => {
    expect(normalizeTrainingConfig({ level: 7 }).level).toBe(DEFAULT_TRAINING_LEVEL);
    expect(normalizeTrainingConfig({ level: 25 }).level).toBe(25);
  });
});

describe('the one-press deal', () => {
  /** The picks a build holds, levels summed — the count the panel's button dresses to. */
  const picksOf = (build: Record<string, number>): number =>
    Object.values(build).reduce((sum, level) => sum + level, 0);
  /** A tiny deterministic generator, so a test never leans on Math.random. */
  const lcg = (seed: number) => (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;

  it('owes a sector one pick per cleared sector', () => {
    expect(campaignPicksAt(5)).toBe(4);
    expect(campaignPicksAt(35)).toBe(34);
    expect(campaignPicksAt(45)).toBe(44);
    expect(campaignPicksAt(50)).toBe(49);
    expect(campaignPicksAt(55)).toBe(54);
  });

  it('deals exactly the sector count, never past a card cap', () => {
    for (const level of TRAINING_LEVELS) {
      const build = randomTrainingBuild(level, lcg(level + 1));
      expect(picksOf(build)).toBe(campaignPicksAt(level));
      for (const [id, level_] of Object.entries(build)) {
        const def = UPGRADE_MAP[id];
        expect(def, id).toBeDefined();
        expect(level_).toBeLessThanOrEqual(def!.maxLevel);
      }
    }
  });

  it('re-deals a fresh hand on the next press', () => {
    expect(randomTrainingBuild(40, lcg(7))).not.toEqual(randomTrainingBuild(40, lcg(8)));
  });

  it('spills what a cap leaves onto the cards after it', () => {
    // rng pinned to zero draws the pool's first card every time: it climbs to its own cap, then
    // the deal moves on — and the count still lands.
    const build = randomTrainingBuild(10, () => 0);
    expect(picksOf(build)).toBe(9);
    for (const [id, level_] of Object.entries(build)) {
      expect(level_).toBeLessThanOrEqual(UPGRADE_MAP[id]!.maxLevel);
    }
  });
});

describe('trainingSessionOptions', () => {
  it('brings the picked build in before the first level opens', () => {
    const config = normalizeTrainingConfig({
      level: 20,
      boss: 'knight',
      starter: 'blank',
      upgrades: { multiball: 3, wide: 2 },
    });
    const options = trainingSessionOptions(config);
    expect(options.level).toBe(20);
    expect(options.supplies).toEqual([]);
    expect(options.characterBoss).toBe(true);
    expect(options.bossDef?.id).toBe('knight');
    expect(options.starter?.grants).toEqual({ multiball: 3, wide: 2 });
  });

  it('leaves the lattice standing when a lattice boss is picked', () => {
    const config = normalizeTrainingConfig({ level: 10, boss: 'solar', difficulty: 'abyss' });
    const options = trainingSessionOptions(config);
    expect(options.characterBoss).toBe(false);
    expect(options.bossDef).toBeUndefined();
    expect(options.difficulty?.id).toBe('abyss');
  });

  it('offers the free protocols and the shop protocols, ownership waived', () => {
    const ids = trainingStarters().map((one) => one.id);
    expect(ids).toContain('blank');
    expect(ids.length).toBeGreaterThan(4);
  });
});

describe('a training session', () => {
  it('opens on the chosen boss with the chosen build', () => {
    const config = normalizeTrainingConfig({
      level: 15,
      boss: 'vesper',
      difficulty: 'hard',
      upgrades: { multiball: 2 },
    });
    const session = new Session('campaign', 12345, trainingSessionOptions(config));
    expect(session.run.level).toBe(15);
    expect(session.world.character?.def.id).toBe('vesper');
    expect(session.difficulty.id).toBe('hard');
    // Ball count reads the build: the base four plus two multiball levels.
    expect(session.world.balls).toHaveLength(4 + 2);
  });

  it('gives the named boss her whole kit, whatever level she was lent to', () => {
    // The ground exists to try a boss against her every move: 妮姆芙 lent to the tenth level —
    // the default — still sings (the song is a 25th-level rung), jams (30) and steals (35). Her
    // attacks are read at her home level, not the level she stands on; her durability was always
    // cut at home. (Found the hard way: the song never came in the ground, 2026-12-01.)
    const config = normalizeTrainingConfig({ level: 10, boss: 'nymph' });
    const session = new Session('campaign', 4242, trainingSessionOptions(config));
    expect(session.world.level.index).toBe(10);
    const boss = session.world.character!;
    expect(boss.def.id).toBe('nymph');
    expect(boss.level).toBe(40);
    for (const attack of boss.def.attacks) expect(hasAtLevel(attack, boss.level)).toBe(true);
    // The campaign's own cast, met where the loop puts her, is read at that level as ever.
    const home = new Session('campaign', 4242, { characterBoss: true });
    expect(home.world.character).toBeNull();
  });

  it('stands a lattice boss where a lattice boss was asked', () => {
    const config = normalizeTrainingConfig({ level: 5, boss: 'warden' });
    const session = new Session('campaign', 777, trainingSessionOptions(config));
    expect(session.world.character).toBeNull();
    expect(session.world.boss).not.toBeNull();
  });

  it('runs, and reads back a summary of the fight', () => {
    const config = normalizeTrainingConfig({ level: 20, boss: 'knight', upgrades: { multiball: 1 } });
    const session = new Session('campaign', 42, trainingSessionOptions(config));
    session.start();
    for (let t = 0; t < 3; t += DT) session.update(DT);
    expect(session.run.time).toBeGreaterThan(0);

    const summary = summarizeTraining(session, false);
    expect(summary.won).toBe(false);
    expect(summary.time).toBeGreaterThan(0);
    expect(summary.bossName.length).toBeGreaterThan(0);
    expect(summary.level).toBe(20);
    expect(summary.hp).toBeGreaterThan(0);
    // The knight has taken at most a scratch in three seconds.
    expect(summary.bossLeft).not.toBeNull();
    expect(summary.bossLeft!).toBeGreaterThan(0.9);
    expect(summary.bossLeft!).toBeLessThanOrEqual(1);
  });

  it('summarizes a lattice fight by its remaining durability', () => {
    const config = normalizeTrainingConfig({ level: 5, boss: 'warden' });
    const session = new Session('campaign', 43, trainingSessionOptions(config));
    session.start();
    for (let t = 0; t < 1; t += DT) session.update(DT);
    const summary = summarizeTraining(session, false);
    expect(summary.bossLeft).not.toBeNull();
    expect(summary.bossLeft!).toBeGreaterThan(0.5);
  });

  it('reads a defeated lattice boss as nothing standing', () => {
    // A maxed build through the bot drops the fifth-level warden in seconds; the hp readout
    // freezes at its last frame once the fight stops, and must not read as a whole boss.
    const grants = Object.fromEntries(UPGRADES.map((def) => [def.id, def.maxLevel]));
    const session = new Session('campaign', 5, {
      starter: { id: 't', name: '', en: '', desc: '', color: 0, grants, crystals: 999 },
      level: 5,
      bot: true,
    });
    session.start();
    let t = 0;
    while (session.phase === 'playing' && t < 300) {
      session.update(DT);
      t += DT;
    }
    expect(session.phase).not.toBe('over'); // the bot wins
    const summary = summarizeTraining(session, true);
    expect(summary.won).toBe(true);
    expect(summary.bossLeft).toBe(0);
  });
});

describe('a training run records nothing', () => {
  it('settles to nulls and leaves the save byte-identical', () => {
    const config = normalizeTrainingConfig({ level: 15, boss: 'vesper', upgrades: { multiball: 1 } });
    const session = new Session('campaign', 88, trainingSessionOptions(config));
    session.start();
    for (let t = 0; t < 2; t += DT) session.update(DT);
    session.run.time = 615;
    session.run.score = 990_000;

    const save = defaultSave();
    const before = JSON.stringify(save);
    // The App calls this with `scoring: false` for every training run — the same gate the
    // deep-start debug runs use; here it is asserted in the training context itself.
    const result = settleFinishedRun(save, session, false, false, 'blank');
    expect(result.record).toBeNull();
    expect(result.fresh).toEqual([]);
    expect(result.payout).toBeNull();
    expect(result.rank).toBeNull();
    expect(JSON.stringify(save)).toBe(before);
  });
});

describe('training copy red lines', () => {
  // The release-copy rules the shared-dict guards apply elsewhere (AGENTS §2), pointed at the
  // training ground's own four tables: violence and disease imagery, absolutes, wallet words,
  // fantasy beings and the platform-flagged English and neighbouring-language terms.
  const BANNED: RegExp[] = [
    /死|尸|杀|血|武器|弹药|军事|瘟疫|疫|毒|爆头|击杀|封禁|封印|魔法|精灵|废土/,
    /0MB|极致|最强|唯一|绝对|顶级/,
    /抽卡|计费|入账|钱包|充值|付费|收费|到账|提现/,
    /(killer|weapon|death|bomb|blood|wallet|gacha|enchanted|elven|neptune|plague)/i,
    /pays|buy\b/i,
    /精霊|ガチャ|課金|封印|不死/,
    /봉인|가챠|마법|정령/,
  ];

  const dicts = trainingDicts();

  it('keeps the four tables on the same keys, with no empty copy', () => {
    const [zh, en, ja, ko] = [dicts.zh, dicts.en, dicts.ja, dicts.ko];
    for (const table of [en, ja, ko]) {
      expect(Object.keys(table).sort()).toEqual(Object.keys(zh).sort());
    }
    for (const table of [zh, en, ja, ko]) {
      for (const [key, text] of Object.entries(table)) {
        expect(text.length, `${key} is empty`).toBeGreaterThan(0);
      }
    }
  });

  it('passes every line through the release vocabulary', () => {
    for (const [lang, table] of Object.entries(dicts)) {
      for (const [key, text] of Object.entries(table)) {
        for (const pattern of BANNED) {
          expect(pattern.test(text), `${lang}.${key} trips ${pattern}: ${text}`).toBe(false);
        }
      }
    }
  });
});
