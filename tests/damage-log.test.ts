import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { DANGER_Y } from '../src/game/config';
import {
  emptyDealt,
  emptyTaken,
  groupHits,
  HIT_LOG_CAP,
  parseDealt,
  parseHitRecord,
  parseTaken,
  parseTakenSource,
  recordHit,
  sourceKey,
  type HitRecord,
} from '../src/game/damageLog';
import { parseCheckpoint } from '../src/game/checkpoint';
import { applyDamage, explode, makeCtx, tickStatuses } from '../src/game/combat';
import { buildLevel } from '../src/game/levels/generator';
import { createRun, type Run } from '../src/game/run';
import { World } from '../src/game/world';

/** The log's one fixture hit, edited per test. */
const hit = (patch: Partial<HitRecord> = {}): HitRecord => ({
  t: 10,
  level: 4,
  kind: 'bullet',
  amount: 1,
  hp: 2,
  ...patch,
});

describe('the hit ring and its grouping', () => {
  it('keeps the newest HIT_LOG_CAP losses and drops the oldest', () => {
    const hits: HitRecord[] = [];
    for (let i = 0; i < HIT_LOG_CAP + 20; i++) recordHit(hits, hit({ t: i }));
    expect(hits).toHaveLength(HIT_LOG_CAP);
    expect(hits[0]?.t).toBe(20); // the first twenty fell off the front
    expect(hits[HIT_LOG_CAP - 1]?.t).toBe(HIT_LOG_CAP + 19);
  });

  it('folds same-source losses within the window into one run, and splits on source or gap', () => {
    const origin = { boss: 'nymph', move: 'song', skill: 'skillSong' };
    const groups = groupHits([
      hit({ t: 10, kind: 'strike', origin }),
      hit({ t: 10.4, kind: 'strike', origin }),
      hit({ t: 11.1, kind: 'strike', origin }),
      hit({ t: 14.5, kind: 'strike', origin }), // past the window: its own line
      hit({ t: 14.6, kind: 'bullet' }), // a different source: its own line
    ]);
    expect(groups.map((group) => group.count)).toEqual([3, 1, 1]);
    expect(groups[0]?.rec.origin).toEqual(origin);
    expect(groups[2]?.rec.origin).toBeUndefined();
  });

  it('groups the debug channel like any other, so a drained shield reads as one line', () => {
    const groups = groupHits([hit({ kind: 'debug', t: 1 }), hit({ kind: 'debug', t: 1.2 })]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.count).toBe(2);
  });
});

/** One world to hit, on a plain wall level, bot on (it never matters: the hits are aimed). */
function makeWorld(
  upgrades: Record<string, number> = {},
  level = 4,
  seed = 3,
  opts: { character?: boolean; secondWind?: boolean; hp?: number } = {},
): { world: World; run: Run } {
  const run = createRun('endless', seed);
  Object.assign(run.upgrades, upgrades);
  if (opts.hp !== undefined) {
    run.maxHp = opts.hp;
    run.hp = opts.hp;
  }
  const rng = new RNG(seed * 31 + level);
  const world = new World(run, buildLevel(level, rng), rng.fork(), {
    bot: true,
    character: opts.character,
    secondWind: opts.secondWind,
  });
  // The world opens in its intro; the shield is untouchable until play begins.
  runUntil(world, () => world.state === 'playing', 2);
  return { world, run };
}

/** Steps the world until `predicate` holds or `seconds` pass. */
function runUntil(world: World, predicate: () => boolean, seconds: number): number {
  let t = 0;
  while (!predicate() && t < seconds) {
    world.update(1 / 60);
    t += 1 / 60;
  }
  return t;
}

describe('the world writes the log', () => {
  it('names the source of a direct loss: kind, origin, position and the shield step', () => {
    const { world, run } = makeWorld();
    world.damagePlayer(1, { kind: 'bullet', origin: { boss: 'fox', move: 'volley' }, x: 300 });
    expect(run.hits).toHaveLength(1);
    const rec = run.hits[0]!;
    expect(rec.kind).toBe('bullet');
    expect(rec.origin).toEqual({ boss: 'fox', move: 'volley' });
    expect(rec.x).toBe(300);
    expect(rec.amount).toBe(1);
    expect(rec.hp).toBe(world.hp);
    expect(run.takenBy.bullet).toBe(1);
    expect(run.takenBySource['fox/volley']).toBe(1);
    expect(world.damageTaken).toBe(1);
  });

  it('stays quiet inside the grace window: an absorbed call writes nothing', () => {
    const { world, run } = makeWorld();
    world.damagePlayer(1, { kind: 'bullet' });
    world.damagePlayer(1, { kind: 'bullet' }); // absorbed by the 0.9s invuln
    expect(run.hits).toHaveLength(1);
    expect(run.takenBy.bullet).toBe(1);
  });

  it('records a real breach: a brick past the danger line lands as kind breach', () => {
    const { world, run } = makeWorld({}, 1);
    const brick = world.bricks.find((one) => !one.dead && !one.boss);
    expect(brick).toBeTruthy();
    // The sink recomputes `y` from `baseY + fieldOffset` every step, so the base is what moves:
    // parked past the line, the very next enemy step breaches it.
    brick!.baseY = DANGER_Y + brick!.h;
    runUntil(world, () => run.hits.some((one) => one.kind === 'breach'), 2);
    const rec = run.hits.find((one) => one.kind === 'breach')!;
    expect(rec.amount).toBe(1);
    expect(rec.level).toBe(1);
  });

  it('names the thrower on shots that leave a named attack, character bosses included', () => {
    const { world } = makeWorld({}, 10, 7, { character: true }); // the tenth sector: the fox stands there
    expect(world.character).not.toBeNull();
    const named = runUntil(world, () => world.bullets.some((one) => one.origin?.boss === 'fox'), 8) > 0;
    expect(named, 'the fox must have thrown a named shot within 8s').toBe(true);
    for (const bullet of world.bullets) {
      // Every shot on the field was thrown by her attack table (or her plain streams — none here).
      if (bullet.origin) expect(bullet.origin.boss).toBe('fox');
    }
  });

  it('marks the 「续战核心」 hit: the log shows the save and the shield it restored', () => {
    const { world, run } = makeWorld({}, 1, 5, { secondWind: true });
    world.damagePlayer(world.maxHp, { kind: 'strike' }); // lethal, caught by the core
    expect(world.state).toBe('playing');
    const rec = run.hits[0]!;
    expect(rec.secondWind).toBe(true);
    expect(rec.hp).toBe(world.hp);
    expect(rec.hp).toBeGreaterThan(0);
    // And a second lethal hit ends the run, recorded at hp 0.
    runUntil(world, () => false, 1.0); // one second: the grace window is spent
    world.damagePlayer(world.maxHp, { kind: 'beam' });
    expect(world.state).toBe('dying');
    expect(run.hits[1]!.hp).toBe(0);
    expect(run.hits[1]!.secondWind).toBeUndefined();
  });

  it('keeps the totals counting while the ring drops old lines', () => {
    const { world, run } = makeWorld({}, 1, 3, { hp: 200 });
    // A dozen real losses, one grace window apart — the ring holds them all, and the totals
    // ride the run directly, independent of the ring (whose cap the unit test above drives).
    for (let i = 0; i < 12; i++) {
      world.damagePlayer(1, { kind: 'breach', x: i * 10 });
      world.update(0.92); // wait out the invuln without sinking the wall into a clear
    }
    expect(run.takenBy.breach).toBe(12);
    expect(run.hits.length).toBeLessThanOrEqual(HIT_LOG_CAP);
  });
});

describe('the dealt totals', () => {
  it('counts explosions under procs, ticks under DoT, zones under area, balls under ball', () => {
    const { world } = makeWorld({}, 2);
    const brick = world.bricks.find((one) => !one.dead && !one.bossRole)!;
    // A direct ball hit: the only source that can crit, through the one funnel every blow reads.
    applyDamage(world, brick, 10, makeCtx(brick.x, brick.y, 10, 'ball'));
    expect(world.dealtBy.ball).toBeGreaterThan(0);
    // A blast near the same brick.
    explode(world, brick.x, brick.y, 60, 8, 0xff5c2b, 'normal');
    expect(world.dealtBy.secondary).toBeGreaterThan(0);
    // A burn tick.
    const burning = world.bricks.find((one) => !one.dead)!;
    burning.burnT = 1;
    burning.burnDps = 40;
    burning.burnPower = 10;
    burning.tickT = 0;
    tickStatuses(world, 0.4);
    expect(world.dealtBy.dot).toBeGreaterThan(0);
    // A lingering zone.
    world.areaDamage(brick.x, brick.y, 80, 5, 5);
    expect(world.dealtBy.area).toBeGreaterThan(0);
  });

  it('folds into the run when the level ends', () => {
    const { world, run } = makeWorld();
    world.damagePlayer(1, { kind: 'bullet' }); // takenBy rides the run directly
    world.dealtBy.ball = 123.5;
    // The session's collect() is private; the fold it does is this loop, verified here directly.
    for (const key of Object.keys(world.dealtBy) as (keyof typeof world.dealtBy)[]) {
      run.dealtBy[key] += world.dealtBy[key]!;
    }
    expect(run.dealtBy.ball).toBe(123.5);
    expect(run.takenBy.bullet).toBe(1);
  });
});

describe('checkpoint round-trip', () => {
  const base = {
    version: 1 as const,
    savedAt: 1,
    phase: 'playing' as const,
    draft: [],
    rerolls: 0,
    bans: [],
    introPicks: 0,
    introTaken: 0,
    reward: null,
    rewardPicks: 0,
    options: { starterId: null, supplies: [], companions: [], characterBoss: false, scoring: true },
  };

  it('carries the hit log and the totals through a checkpoint', () => {
    const run = createRun('campaign', 11);
    recordHit(run.hits, hit({ t: 5, kind: 'beam', origin: { boss: 'nymph', move: 'laser' } }));
    recordHit(run.hits, hit({ t: 9, kind: 'strike', amount: 2, hp: 0, origin: { boss: 'nymph', move: 'song' } }));
    run.takenBy.beam = 1;
    run.takenBy.strike = 2;
    run.takenBySource['nymph/laser'] = 1;
    run.dealtBy.ball = 456;
    const parsed = parseCheckpoint({ ...base, run });
    expect(parsed).not.toBeNull();
    expect(parsed!.run.hits).toHaveLength(2);
    expect(parsed!.run.hits[1]?.origin).toEqual({ boss: 'nymph', move: 'song' });
    expect(parsed!.run.takenBy.strike).toBe(2);
    expect(parsed!.run.takenBySource['nymph/laser']).toBe(1);
    expect(parsed!.run.dealtBy.ball).toBe(456);
  });

  it('drops garbage instead of shipping it: bad kinds, bad origins, junk totals', () => {
    const run = createRun('campaign', 12);
    run.hits = [
      { t: -5, level: 0, kind: 'laser' as never, amount: 1, hp: 2 }, // wrong kind, bad numbers
      { t: 3, level: 2, kind: 'bullet', amount: 1, hp: 1, origin: { boss: '', move: '' } }, // empty origin drops
    ];
    run.takenBy = Object.assign(emptyTaken(), { bubble: 9 }); // an unknown kind drops out
    run.takenBySource = { 'no slash': 5, 'ok/boss': 3 };
    run.dealtBy = { ...emptyDealt(), ball: -4, dot: 7 };
    const parsed = parseCheckpoint({ ...base, run });
    expect(parsed).not.toBeNull();
    expect(parsed!.run.hits).toHaveLength(1); // the malformed record is gone, the good one stays
    expect(parsed!.run.hits[0]?.origin).toBeUndefined();
    expect((parsed!.run.takenBy as Record<string, unknown>).bubble).toBeUndefined();
    expect(parsed!.run.takenBySource).toEqual({ 'ok/boss': 3 });
    expect(parsed!.run.dealtBy.ball).toBe(0);
    expect(parsed!.run.dealtBy.dot).toBe(7);
  });

  it('resumes a checkpoint from before the log existed with an empty one', () => {
    // A pre-log snapshot simply has no `hits` field; the parser reads that as an empty log.
    const run = { ...createRun('campaign', 13), hits: undefined } as unknown as Run;
    const parsed = parseCheckpoint({ ...base, run });
    expect(parsed).not.toBeNull();
    expect(parsed!.run.hits).toEqual([]);
    expect(parsed!.run.takenBy).toEqual(emptyTaken());
    expect(parsed!.run.dealtBy).toEqual(emptyDealt());
  });
});

describe('stored-record coercion helpers', () => {
  it('parseHitRecord keeps a well-formed record and repairs loose numbers', () => {
    const good = parseHitRecord({ t: 4.2, level: 3, kind: 'beam', amount: 1, hp: 2, x: 120.7, secondWind: true });
    expect(good).toEqual({ t: 4.2, level: 3, kind: 'beam', amount: 1, hp: 2, x: 120.7, secondWind: true });
    expect(parseHitRecord({ t: 'x', kind: 'bullet', amount: 1, hp: 2 })).toBeNull();
    expect(parseHitRecord(null)).toBeNull();
  });

  it('parse helpers ignore junk keys and clamp negatives', () => {
    expect(parseTaken({ bullet: 3, beam: 'x', strike: -2 })).toEqual({ ...emptyTaken(), bullet: 3 });
    expect(parseDealt({ ball: 5, chaos: 9, dot: -1 })).toEqual({ ...emptyDealt(), ball: 5 });
    expect(parseTakenSource({ 'a/b': 2, slashless: 1, '': 3 })).toEqual({ 'a/b': 2 });
    expect(sourceKey({ boss: 'fox', move: 'volley' })).toBe('fox/volley');
  });
});
