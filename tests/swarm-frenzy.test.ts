import { describe, expect, it } from 'vitest';
import {
  SWARM_BOSS_EVERY,
  SWARM_DRAFT_GAP,
  SWARM_LAND_HOLD,
  SWARM_POUR_GAP,
  SWARM_SPAWN_THRESHOLD,
  SWARM_WALL_HP,
  SWARM_WALL_HP_FROM,
  SWARM_XP_FIRST,
  SWARM_FRENZY_FEED,
  swarmFeed,
} from '../src/game/config';
import { defaultSave } from '../src/core/storage';
import { loadCheckpoint, parseCheckpoint } from '../src/game/checkpoint';
import { applyDamage, makeCtx } from '../src/game/combat';
import { BOSSES } from '../src/game/levels/definitions';
import { settleFinishedRun } from '../src/game/finish';
import { isFrenzy, type SwarmVariant } from '../src/game/run';
import { Session } from '../src/game/session';
import type { World } from '../src/game/world';
import { RNG } from '../src/core/rng';
import { rollDraft, rarityWeights } from '../src/game/upgrades/draft';
import { dict, setLang } from '../src/core/i18n';
import { sensible, simulate } from './sim';

/**
 * The swarm's frenzy feed (`config.ts`, `SWARM_FRENZY_FEED`): the variant a swarm run opens on
 * (`Run.swarmVariant`). What it changes is pinned here knob by knob — the standard ladder is
 * untouched, the frenzy feed holds nothing back from the ball, pours on its own clock, walks
 * its ladder in strides, reads the card table ahead, and settles off the swarm's records and
 * boards. The pacing gate at the end is calibrated by bot play, like the standard ladder's.
 */

const DT = 1 / 60;

/** A swarm session on `variant`; `autoDraft` takes the first option blind. */
function swarmSession(
  seed: number,
  variant: SwarmVariant,
  options: { bot?: boolean; autoDraft?: boolean } = {},
): Session {
  const session = new Session('swarm', seed, {
    bot: options.bot ?? false,
    swarmVariant: variant,
  });
  if (options.autoDraft) {
    session.events.on('draft', () => {
      session.choose(session.draft[0]?.id ?? '');
    });
  }
  session.start();
  return session;
}

/** Runs the session until `done` holds or `seconds` pass. */
function play(session: Session, done: () => boolean, seconds: number): void {
  let t = 0;
  while (!done() && t < seconds) {
    session.update(DT);
    t += DT;
  }
}

/** Live, plain (non-boss, non-poured) bricks standing in the world. */
function plainBricks(world: World): World['bricks'] {
  return world.bricks.filter((brick) => !brick.dead && !brick.poured && !brick.boss);
}

/** Shatters a brick outright, the way the tests thin a wall. */
function shatter(world: World, brick: World['bricks'][number]): void {
  world.killBrick(brick, {
    x: brick.x,
    y: brick.y,
    power: 1,
    source: 'ball',
    ball: null,
    crit: false,
    explosion: false,
  });
}

/** Thins the standing wall to `left` plain bricks and lets the feed answer for `seconds`. */
function thinTo(session: Session, left: number, seconds: number): void {
  const world = session.world;
  for (const brick of plainBricks(world).slice(left)) shatter(world, brick);
  play(session, () => false, seconds);
}

describe('swarm frenzy: the feed is the run\u2019s variant', () => {
  it('a swarm run pours the feed its variant names, and only a swarm run carries one', () => {
    expect(swarmSession(3, 'frenzy').world.stream).toEqual(SWARM_FRENZY_FEED);
    expect(swarmSession(3, 'standard').world.stream).toEqual(swarmFeed('standard'));
    expect(swarmSession(3, 'frenzy').run.swarmVariant).toBe('frenzy');
    expect(isFrenzy(swarmSession(3, 'frenzy').run)).toBe(true);
    expect(isFrenzy(swarmSession(3, 'standard').run)).toBe(false);
    // An unknown value reads standard, and another mode never carries the variant.
    const forged = new Session('swarm', 3, { swarmVariant: 'turbo' as SwarmVariant });
    expect(forged.run.swarmVariant).toBe('standard');
    const campaign = new Session('campaign', 3, { swarmVariant: 'frenzy' });
    expect(campaign.run.swarmVariant).toBe('standard');
    expect(campaign.world.stream).toBeNull();
    expect(isFrenzy(campaign.run)).toBe(false);
  });

  it('the standard ladder is the constants, gathered; the frenzy feed moves every pacing knob', () => {
    const standard = swarmFeed('standard');
    expect(standard).toMatchObject({
      bossEvery: SWARM_BOSS_EVERY,
      spawnThreshold: SWARM_SPAWN_THRESHOLD,
      pourGap: SWARM_POUR_GAP,
      landHold: SWARM_LAND_HOLD,
      draftGap: SWARM_DRAFT_GAP,
      xpFirst: SWARM_XP_FIRST,
      ladderStride: 1,
      rarityStride: 1,
      rarityFloor: false,
      payoutMult: 1,
    });
    const frenzy = swarmFeed('frenzy');
    expect(frenzy.landHold).toBe(0);
    expect(frenzy.pourGap).toBeLessThan(standard.pourGap);
    expect(frenzy.pourSeconds).toBeLessThan(standard.pourSeconds);
    expect(frenzy.spawnThreshold).toBeGreaterThan(standard.spawnThreshold);
    expect(frenzy.waveSeconds).toBeLessThan(standard.waveSeconds);
    expect(frenzy.draftGap).toBeLessThan(standard.draftGap);
    expect(frenzy.rarityStride).toBeGreaterThan(1);
    expect(frenzy.rarityFloor).toBe(true);
    expect(frenzy.payoutMult).toBeLessThan(1);
    // A boss stands no oftener than on the standard ladder, per ladder wave.
    expect(frenzy.bossEvery / frenzy.ladderStride).toBeGreaterThanOrEqual(standard.bossEvery);
  });
});

describe('swarm frenzy: nothing is held back from the ball', () => {
  it('a poured brick carries no landing hold and takes what lands on it, from its first frame', () => {
    const session = swarmSession(9, 'frenzy', { bot: true });
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    for (const brick of plainBricks(world)) shatter(world, brick);
    play(session, () => world.streamWave > 1, 5);
    const brick = plainBricks(world)[0]!;
    expect(brick).toBeDefined();
    expect(brick.freshT).toBeUndefined();
    // Still sliding in: the frenzy wave lands fast, and is mown as it comes.
    const blow = applyDamage(world, brick, brick.maxHp * 100, makeCtx(brick.x, brick.y, 1, 'ball'));
    expect(blow).toBe(brick.maxHp);
    expect(brick.dead).toBe(true);
  });

  it('the pour itself is quicker than the standard ladder\u2019s', () => {
    const speedOf = (variant: SwarmVariant): number => {
      const session = swarmSession(9, variant, { bot: true });
      const world = session.world;
      play(session, () => world.state === 'playing', 3);
      for (const brick of plainBricks(world)) shatter(world, brick);
      play(session, () => world.streamWave > 1, 5);
      const sinking = world.bricks.filter((b) => !b.dead && !b.poured && b.vy > 0);
      return Math.max(...sinking.map((b) => b.vy));
    };
    expect(speedOf('frenzy')).toBeGreaterThan(speedOf('standard'));
  });
});

describe('swarm frenzy: the feed pours on its own clock', () => {
  it('pours the next wave while more of the last one still stands than the standard feed asks', () => {
    const frenzy = swarmSession(7, 'frenzy', { bot: true });
    play(frenzy, () => frenzy.world.state === 'playing', 3);
    // Seven bricks stand: over the standard threshold, under the frenzy one.
    thinTo(frenzy, SWARM_SPAWN_THRESHOLD + 1, 2);
    expect(frenzy.world.streamWave).toBe(2);

    const standard = swarmSession(7, 'standard', { bot: true });
    play(standard, () => standard.world.state === 'playing', 3);
    thinTo(standard, SWARM_SPAWN_THRESHOLD + 1, 2);
    expect(standard.world.streamWave).toBe(1);
  });

  it('two pours come closer together than the standard floor allows', () => {
    const gapOf = (variant: SwarmVariant): number => {
      const session = swarmSession(21, variant, { bot: true });
      const world = session.world;
      play(session, () => world.state === 'playing', 3);
      const pours: number[] = [];
      for (let i = 0; i < 4; i++) {
        const before = world.streamWave;
        for (const brick of plainBricks(world)) shatter(world, brick);
        play(session, () => world.streamWave > before, 10);
        pours.push(world.time);
        if (world.boss) break;
      }
      return pours[1]! - pours[0]!;
    };
    expect(gapOf('frenzy')).toBeLessThan(gapOf('standard'));
    expect(gapOf('frenzy')).toBeLessThan(SWARM_POUR_GAP + 0.2);
  });

  it('a boss stands on the feed\u2019s own cadence, and walks the roster from its first def', () => {
    const session = swarmSession(11, 'frenzy');
    const world = session.world;
    play(session, () => world.state === 'playing', 3);
    const bossesAt: number[] = [];
    while (world.streamWave < SWARM_FRENZY_FEED.bossEvery) {
      const before = world.streamWave;
      for (const brick of plainBricks(world)) shatter(world, brick);
      play(session, () => world.streamWave > before, 10);
      if (world.boss && !world.boss.dead) bossesAt.push(world.streamWave);
    }
    // The standard ladder's first boss wave passed with no boss; the frenzy's first is its own.
    expect(bossesAt).toEqual([SWARM_FRENZY_FEED.bossEvery]);
    expect(SWARM_FRENZY_FEED.bossEvery).toBeGreaterThan(SWARM_BOSS_EVERY);
    expect(world.boss?.def).toBe(BOSSES[0]);
  });
});

describe('swarm frenzy: the ladder is walked in strides', () => {
  /** The hit points of a wave's plain bricks, as the feed rebuilds that wave on resume. */
  function plainHp(variant: SwarmVariant, wave: number): Set<number> {
    const live = swarmSession(5, variant);
    const cp = live.toCheckpoint(false);
    if (!cp) throw new Error('no checkpoint');
    cp.swarm = { wave, xpNext: SWARM_XP_FIRST, drafts: 0 };
    const restored = new Session('swarm', 5, { restore: cp });
    return new Set(
      plainBricks(restored.world)
        .filter((brick) => brick.type === 'normal')
        .map((brick) => brick.maxHp),
    );
  }

  it('a wave\u2019s wall is built at the ladder\u2019s depth for its stride, not the poured count', () => {
    // The frenzy feed's eighth ladder wave is its thirteenth poured one (stride 1.6): built
    // where the standard feed builds its eighth — the same depth, before the wall multiplier's
    // ramp.
    // Off the standard feed's boss waves (every fifth), and the frenzy feed's (every tenth).
    const ladder = SWARM_WALL_HP_FROM - 2;
    const poured = Math.round(ladder * SWARM_FRENZY_FEED.ladderStride);
    expect(poured).toBeGreaterThan(ladder);
    expect(plainHp('frenzy', poured)).toEqual(plainHp('standard', ladder));
    // Where the standard feed's sixteenth poured wave is already deeper into the ramp.
    expect(plainHp('frenzy', poured)).not.toEqual(plainHp('standard', poured));
    expect(SWARM_WALL_HP).toBeGreaterThan(1);
  });

  it('the wall multiplier ramps on ladder waves', () => {
    // Twenty-two poured frenzy waves are not quite fourteen ladder ones: the ramp has barely
    // begun where the standard feed's twenty-second wave is a third of the way up it.
    const wave = 22;
    const live = swarmSession(5, 'frenzy');
    const cp = live.toCheckpoint(false);
    if (!cp) throw new Error('no checkpoint');
    cp.swarm = { wave, xpNext: SWARM_XP_FIRST, drafts: 0 };
    const restored = new Session('swarm', 5, { restore: cp });
    const unit = (brick: World['bricks'][number]): number => brick.maxHp;
    const frenzy = plainBricks(restored.world)
      .filter((brick) => brick.type === 'normal')
      .map(unit);
    const standardLive = swarmSession(5, 'standard');
    const standardCp = standardLive.toCheckpoint(false);
    if (!standardCp) throw new Error('no checkpoint');
    standardCp.swarm = { wave, xpNext: SWARM_XP_FIRST, drafts: 0 };
    const standard = new Session('swarm', 5, { restore: standardCp });
    const standardWalls = plainBricks(standard.world)
      .filter((brick) => brick.type === 'normal')
      .map(unit);
    // Standard wave 20 has started its ramp; frenzy wave 20 (ladder 12.5) has not: at the same
    // poured count the frenzy wall is the lighter one.
    expect(Math.max(...frenzy)).toBeLessThan(Math.max(...standardWalls));
  });
});

describe('swarm frenzy: the card table is read ahead', () => {
  /** Dealt tables for the first `drafts` drafts of a run, forced through both of its clocks. */
  function dealtTables(variant: SwarmVariant, seeds: number, drafts: number): string[][] {
    const tables: string[][] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const session = swarmSession(seed, variant, { bot: true });
      play(session, () => session.world.state === 'playing', 3);
      for (let d = 0; d < drafts; d++) {
        // The damage clock is filled by hand and the pacing floor is waited out by hand, so
        // each draft costs a frame: the table a draft at this depth is dealt is what is read.
        session.run.xp = session.xpNext;
        session.run.time += swarmFeed(variant).draftGap + 0.5;
        let seen: string[] = [];
        session.events.on('draft', () => {
          seen = session.draft.map((def) => def.rarity);
        });
        play(session, () => session.phase === 'draft', 1);
        tables.push(seen);
        session.choose(session.draft[0]!.id);
        play(session, () => session.phase === 'playing', 1);
      }
    }
    return tables;
  }

  it('rollDraft reads the rarity table at rarityLevel, and nothing else moves', () => {
    const levels = {};
    const counts = (options: Parameters<typeof rollDraft>[0]): Record<string, number> => {
      const tally: Record<string, number> = {};
      for (let i = 0; i < 600; i++) {
        for (const def of rollDraft({ ...options, rng: new RNG(1000 + i), levels })) {
          tally[def.rarity] = (tally[def.rarity] ?? 0) + 1;
        }
      }
      return tally;
    };
    const deep = counts({ levels, level: 2, rng: new RNG(1), rarityLevel: 12 });
    const atTwelve = counts({ levels, level: 12, rng: new RNG(1) });
    const atTwo = counts({ levels, level: 2, rng: new RNG(1) });
    expect(deep).toEqual(atTwelve);
    expect(deep).not.toEqual(atTwo);
    // The depth the frenzy feed reads: four levels in, then double the cards dealt.
    expect(1 + SWARM_FRENZY_FEED.rarityHead + SWARM_FRENZY_FEED.rarityStride * (6 - 1)).toBe(15);
    // And the deep-table floor holds where the feed asks for it: from its own depth, not the
    // ladder's.
    const share = (weights: Record<string, number>): number => {
      const top = weights.legendary + weights.mythic;
      return top / (weights.common + weights.rare + weights.epic + top);
    };
    expect(share(rarityWeights(30, 0, true))).toBeGreaterThan(0.099);
    expect(share(rarityWeights(SWARM_FRENZY_FEED.rarityFloorFrom, 0, true))).toBeLessThan(0.1);
    expect(
      share(
        rarityWeights(
          SWARM_FRENZY_FEED.rarityFloorFrom,
          0,
          true,
          undefined,
          SWARM_FRENZY_FEED.rarityFloorFrom,
        ),
      ),
    ).toBeGreaterThan(0.099);
    expect(SWARM_FRENZY_FEED.rarityFloorFrom).toBeLessThan(26);
  });

  it('a frenzy run is dealt the top of the table markedly more often, and from its early drafts', () => {
    const DRAFTS = 8;
    const SEEDS = 160;
    const share = (tables: string[][]): { top: number; epic: number } => {
      // Drafts three to eight: past the opening cards, where the standard table is still mostly
      // commons and rares.
      const late = tables.filter((_, i) => i % DRAFTS >= 2);
      const cards = late.flat();
      const top = cards.filter((rarity) => rarity === 'legendary' || rarity === 'mythic').length;
      const epic = cards.filter((rarity) => rarity === 'epic').length;
      return { top: top / cards.length, epic: (epic + top) / cards.length };
    };
    const standard = share(dealtTables('standard', SEEDS, DRAFTS));
    const frenzy = share(dealtTables('frenzy', SEEDS, DRAFTS));
    expect(frenzy.top).toBeGreaterThan(standard.top * 3);
    expect(frenzy.epic).toBeGreaterThan(standard.epic * 1.3);
  });

  it('what a reroll costs still reads the cards dealt, never the table\u2019s depth', () => {
    const frenzy = swarmSession(31, 'frenzy', { bot: true });
    play(frenzy, () => frenzy.world.state === 'playing', 3);
    frenzy.run.xp = frenzy.xpNext;
    frenzy.run.time += SWARM_FRENZY_FEED.draftGap + 0.5;
    play(frenzy, () => frenzy.phase === 'draft', 1);
    // The first card rerolls at the first level's price, whatever depth its table was read at.
    expect(frenzy.rerollCost).toBe(15 + 6);
    // The next card costs the feed's own price, grown on its own curve.
    expect(frenzy.xpNext).toBe(Math.round(SWARM_FRENZY_FEED.xpFirst * SWARM_FRENZY_FEED.xpGrowth));
  });
});

describe('swarm frenzy: a resumed run keeps its feed', () => {
  it('the checkpoint carries the variant, the card price and the cards dealt', () => {
    const live = swarmSession(77, 'frenzy', { bot: true });
    play(live, () => live.world.state === 'playing', 3);
    const cp = live.toCheckpoint(false);
    expect(cp?.run.swarmVariant).toBe('frenzy');
    cp!.swarm = { wave: 45, xpNext: 987654, drafts: 17 };
    const back = parseCheckpoint(JSON.parse(JSON.stringify(cp)));
    const restored = new Session('swarm', 77, { restore: back ?? undefined, bot: true });
    expect(restored.run.swarmVariant).toBe('frenzy');
    expect(restored.world.stream).toEqual(SWARM_FRENZY_FEED);
    expect(restored.world.streamWave).toBe(45);
    expect(restored.xpNext).toBe(987654);
    expect(restored.rerollCost).toBe(15 + 17 * 6);
    expect(restored.run.speedScale).toBe(1);
  });

  it('a snapshot from before the variant existed reads the standard ladder', () => {
    const live = swarmSession(31, 'standard', { bot: true });
    play(live, () => live.world.state === 'playing', 3);
    const cp = live.toCheckpoint(false);
    if (!cp) throw new Error('no checkpoint');
    delete (cp.run as { swarmVariant?: unknown }).swarmVariant;
    // Through the parser, as a resume always is: the missing field reads standard there.
    const parsed = parseCheckpoint(JSON.parse(JSON.stringify(cp)));
    const restored = new Session('swarm', 31, {
      restore: parsed ?? undefined,
      bot: true,
      swarmVariant: 'frenzy',
    });
    // The snapshot's run wins over the option, as the clock rate does — and reads standard.
    expect(restored.run.swarmVariant).toBe('standard');
    expect(restored.world.stream).toEqual(swarmFeed('standard'));
    expect(loadCheckpoint()).toBeNull();
  });
});

describe('swarm frenzy: it settles on a ladder of its own', () => {
  /** A settled swarm run on `variant`, with `score` and ten minutes on the clock. */
  function settled(
    variant: SwarmVariant,
    seed: number,
    score: number,
  ): { save: ReturnType<typeof defaultSave>; result: ReturnType<typeof settleFinishedRun> } {
    const save = defaultSave();
    const session = swarmSession(seed, variant, { bot: true });
    play(session, () => session.world.state === 'playing', 3);
    session.run.score = score;
    session.run.time = 600;
    return { save, result: settleFinishedRun(save, session, false, true, null) };
  }

  it('lands in the history marked as its feed, and sets its own records — never the swarm’s', () => {
    const save = defaultSave();
    save.records.bestSwarm = 1;
    save.records.bestScore = 1;
    save.records.bestFrenzy = 1;
    save.records.bestFrenzyScore = 1;
    const session = swarmSession(5, 'frenzy', { bot: true });
    play(session, () => session.world.state === 'playing', 3);
    session.run.score = 9_000_000;
    session.run.levelsCleared = 40;
    const result = settleFinishedRun(save, session, false, true, null);
    expect(result.record?.mode).toBe('swarm');
    expect(result.record?.frenzy).toBe(true);
    expect(save.records.history[0]?.frenzy).toBe(true);
    // Forty-one waves and a score that dwarf the standard feed’s: the frenzy’s own two records
    // move, the swarm’s and the overall best stay where they were.
    expect(result.record!.level).toBe(41);
    expect(result.fresh).toEqual(['level', 'score']);
    expect(save.records.bestFrenzy).toBe(41);
    expect(save.records.bestFrenzyScore).toBe(9_000_000);
    expect(save.records.bestSwarm).toBe(1);
    expect(save.records.bestScore).toBe(1);
    // The boards take it like any run: onto its own board, by the record’s frenzy mark.
    expect(result.cloudEligible).toBe(true);
  });

  it('a weaker frenzy run sets no record, and a fixed seed still stays local', () => {
    const save = defaultSave();
    save.records.bestFrenzy = 50;
    save.records.bestFrenzyScore = 9_000_000;
    const session = swarmSession(5, 'frenzy', { bot: true });
    play(session, () => session.world.state === 'playing', 3);
    session.run.score = 500;
    expect(settleFinishedRun(save, session, false, true, null).fresh).toEqual([]);
    expect(save.records.bestFrenzy).toBe(50);
    expect(save.records.bestFrenzyScore).toBe(9_000_000);
    save.settings.seed = 'replay';
    expect(
      settleFinishedRun(save, swarmSession(6, 'frenzy', { bot: true }), false, true, null).cloudEligible,
    ).toBe(false);
  });

  it('pays its score share at the feed’s rate, its time share untouched', () => {
    const frenzy = settled('frenzy', 5, 9_000_000).result.payout!;
    const standard = settled('standard', 5, 9_000_000).result.payout!;
    const timeCoins = Math.floor(600 / 25);
    const scoreCoins = Math.floor(Math.sqrt(9_000_000) / 40);
    // Both saves pay their day's first run doubled; the ratio between them is the feed's share.
    expect(frenzy.earned).toBe(
      standard.earned - 2 * (scoreCoins - Math.floor(scoreCoins * SWARM_FRENZY_FEED.payoutMult)),
    );
    expect(frenzy.earned).toBe(2 * (timeCoins + Math.floor(scoreCoins * SWARM_FRENZY_FEED.payoutMult)));
    // The one-time rewards (the first gift) are the same on both; the run share is the feed's.
    expect(frenzy.runPaid).toBe(2 * (timeCoins + Math.floor(scoreCoins * SWARM_FRENZY_FEED.payoutMult)));
    expect(frenzy.runPaid).toBeLessThan(standard.runPaid / 3);
  });

  it('ranks among its own feed’s runs on the local table', () => {
    const save = defaultSave();
    const run = (variant: SwarmVariant, score: number): ReturnType<typeof settleFinishedRun> => {
      const session = swarmSession(5, variant, { bot: true });
      play(session, () => session.world.state === 'playing', 3);
      session.run.score = score;
      return settleFinishedRun(save, session, false, true, null);
    };
    run('standard', 1000);
    expect(run('frenzy', 9_000_000).rank).toEqual({ rank: 1, total: 1 });
    expect(run('frenzy', 500).rank).toEqual({ rank: 2, total: 2 });
    expect(run('standard', 2000).rank).toEqual({ rank: 1, total: 2 });
    expect(save.records.history.filter((entry) => entry.frenzy)).toHaveLength(2);
  });

  it('a standard swarm run still sets its best, goes to the boards, and leaves the frenzy’s records alone', () => {
    const { save, result } = settled('standard', 5, 9_000_000);
    expect(result.record?.frenzy).toBeUndefined();
    expect(result.fresh).toContain('level');
    expect(result.fresh).toContain('score');
    expect(save.records.bestSwarm).toBe(result.record?.level);
    expect(save.records.bestFrenzy).toBe(0);
    expect(save.records.bestFrenzyScore).toBe(0);
    expect(result.cloudEligible).toBe(true);
  });
});

describe('swarm frenzy: copy is in all four languages', () => {
  const languages = ['zh', 'en', 'ja', 'ko'] as const;
  const KEYS: [string, string][] = [
    ['starter', 'frenzy'],
    ['starter', 'frenzyOn'],
    ['starter', 'frenzyOff'],
    ['starter', 'frenzyHint'],
    ['starter', 'frenzyEyebrow'],
    ['draft', 'frenzyEyebrow'],
    ['over', 'frenzySuffix'],
    ['history', 'whereFrenzy'],
    ['history', 'tabFrenzy'],
    ['history', 'emptyFrenzy'],
    ['net', 'boardFrenzy'],
    ['menu', 'recordFrenzy'],
    ['callouts', 'frenzyToast'],
    ['callouts', 'frenzyToastBody'],
  ];
  for (const lang of languages) {
    it(`carries the frenzy copy in ${lang}`, () => {
      setLang(lang);
      const table = dict() as unknown as Record<string, Record<string, string>>;
      for (const [section, key] of KEYS)
        expect(table[section]?.[key], `${lang} ${section}.${key}`).toBeTruthy();
    });
  }
});

/**
 * The frenzy feed's pacing gate, calibrated by bot play like the standard ladder's
 * (`swarm-balance.test.ts`): seeds 11-13 on the standard tier, lattice bosses only, read on
 * game-time. Final numbers at calibration (2026-12-30, stride 1.6): 11.0 / 11.0 / 14.6 minutes,
 * 226 / 239 / 368 waves, against the standard ladder's 14.5-18.8 minutes and 44-129 waves —
 * about three times the waves a minute, and a run that still ends by death inside the band.
 */
describe('swarm frenzy balance (bot players)', () => {
  const SEEDS = [11, 12, 13];
  const BAND_MIN: [number, number] = [6, 22];

  it('mows at least twice as fast as the standard ladder, and ends by death inside the band', () => {
    const times: number[] = [];
    for (const seed of SEEDS) {
      const standard = simulate({ seed, mode: 'swarm', policy: sensible, maxSeconds: 3600 });
      const frenzy = simulate({
        seed,
        mode: 'swarm',
        swarmVariant: 'frenzy',
        policy: sensible,
        maxSeconds: 3600,
      });
      // A capped run means the mode never ends — the spiral is too soft, not too hard.
      expect(frenzy.session.phase, `seed ${seed} must end by death`).toBe('over');
      const rate = (result: { seconds: number; session: Session }): number =>
        result.session.world.streamWave / result.seconds;
      expect(rate(frenzy), `seed ${seed} waves a minute`).toBeGreaterThan(rate(standard) * 2);
      expect(frenzy.session.world.streamWave).toBeGreaterThan(15);
      times.push(frenzy.seconds);
    }
    times.sort((a, b) => a - b);
    const medianMin = times[Math.floor(times.length / 2)]! / 60;
    expect(medianMin, `median frenzy run ${medianMin.toFixed(1)}min`).toBeGreaterThanOrEqual(BAND_MIN[0]);
    expect(medianMin).toBeLessThanOrEqual(BAND_MIN[1]);
  }, 1_800_000);
});
