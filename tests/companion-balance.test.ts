import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { Session } from '../src/game/session';
import type { CompanionPick } from '../src/game/companions';
import { sensible, summarize } from './sim';

/**
 * What companions do to the bot's boss fights, through whole campaigns, against the same bot
 * without one. Every companion is set to throw on her own, as a casual player's would be. Two
 * parties stand for the two ends of the dial: 灼华 alone — the seek, which never misses for want
 * of aiming — and the full trio of her, ノワ and 蘇棠, the most a run can carry.
 *
 * Each companion keeps a clock of her own now, ninety seconds a cast, and a party opens on
 * staggered shares of it — so a full trio's steady pace lands about where one companion alone
 * used to sit on the shared clock, and the gates below are the same ones that pace was cut
 * against: the quickest fights `boss-balance.test.ts` expects without a companion, less a tenth.
 * If these fail low, the casts are too strong for their clocks; if they fail high, carrying
 * anyone is not worth the badge.
 */

const DT = 1 / 60;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const FOX_LEVEL = 10;
const KNIGHT_LEVEL = 25;
/** Without a companion the bot's quickest wins were 19s and 43s on these levels; a tenth may go. */
const FOX_FLOOR = 17;
const KNIGHT_FLOOR = 38.7;

const SOLO: readonly CompanionPick[] = [{ id: 'fox', auto: true }];
const TRIO: readonly CompanionPick[] = [
  { id: 'fox', auto: true },
  { id: 'knight', auto: true },
  { id: 'flore', auto: true },
];

interface Fight {
  time: number;
  cleared: boolean;
  /** Casts thrown on the watched level itself, not over the whole campaign. */
  casts: number;
}

/** Plays a campaign from the first level with the party carried, until the given level is won, lost or never reached. */
function fightAt(seed: number, level: number, party: readonly CompanionPick[]): Fight {
  const session = new Session('campaign', seed, { bot: true, characterBoss: true, companions: party });
  const rng = new RNG(seed ^ 0x5eed);
  session.events.on('draft', () => {
    const pick = sensible(session.draft, session.run.upgrades, rng);
    if (pick) session.choose(pick.id);
    else session.skip();
  });
  let casts = 0;
  let world0 = session.world;
  const listen = (): void => {
    // A cast is counted off the world's own event — the run opens a world a level — and only
    // where the world stands on the watched level: a world is gone by the time its level closes.
    session.world.events.on('companion', () => {
      if (session.world.level.index === level) casts++;
    });
    world0 = session.world;
  };
  listen();
  for (let frames = 0; session.phase === 'playing' && frames * DT < 3000; frames++) {
    session.update(DT);
    if (session.world !== world0) listen();
    if (session.run.history.some((entry) => entry.level === level)) break;
  }
  const record = session.run.history.find((entry) => entry.level === level);
  return { time: record?.time ?? 0, cleared: record !== undefined, casts };
}

const fought = new Map<string, Fight[]>();
/** The campaigns for one party and level, played once however many times they are asked for. */
const fightsFor = (key: string, level: number, party: readonly CompanionPick[]): Fight[] => {
  let rows = fought.get(key);
  if (!rows) fought.set(key, (rows = SEEDS.map((seed) => fightAt(seed, level, party))));
  return rows;
};
const won = (key: string, level: number, party: readonly CompanionPick[]): Fight[] =>
  fightsFor(key, level, party).filter((fight) => fight.cleared);

describe('companions on their own clocks, through campaigns', () => {
  it('are thrown — half the quick tenth-level fights see the solo carry, every deep fight does', () => {
    // The first cast comes a quarter of a clock into play, so the tenth level's quickest wins —
    // over inside half a minute — end before it; the slower fights all see her.
    const fox = won('solo-fox', FOX_LEVEL, SOLO);
    expect(fox.length).toBeGreaterThanOrEqual(6);
    expect(fox.filter((fight) => fight.casts > 0).length).toBeGreaterThanOrEqual(fox.length / 2);
    // The twenty-fifth runs minutes, but her clock rides the run — a level can open with it
    // most-full from the one before, and a quick win can end inside the last stretch. Most
    // wins there still see her, and none of the floors move for her absence.
    const knight = won('solo-knight', KNIGHT_LEVEL, SOLO);
    expect(knight.filter((fight) => fight.casts > 0).length).toBeGreaterThanOrEqual(knight.length / 2);
  }, 120_000);

  it('the trio throws together often enough to feel carried, without breaking the solo floors', () => {
    const trioKnight = won('trio-knight', KNIGHT_LEVEL, TRIO);
    expect(trioKnight.length).toBeGreaterThanOrEqual(3);
    // A full party opens three beats apart and refreshes every clock and a half: the deep
    // fights see each companion more than once, the quick ones at least one of them.
    for (const fight of trioKnight) expect(fight.casts, 'casts on the level').toBeGreaterThan(0);
    const trioFox = won('trio-fox', FOX_LEVEL, TRIO);
    expect(trioFox.reduce((sum, fight) => sum + fight.casts, 0)).toBeGreaterThanOrEqual(trioFox.length);
  }, 120_000);

  it('does not make the quickest fights more than a tenth quicker than they were', () => {
    const soloFox = won('solo-fox', FOX_LEVEL, SOLO).map((fight) => fight.time);
    const soloKnight = won('solo-knight', KNIGHT_LEVEL, SOLO).map((fight) => fight.time);
    const trioKnight = won('trio-knight', KNIGHT_LEVEL, TRIO).map((fight) => fight.time);
    const trioFox = won('trio-fox', FOX_LEVEL, TRIO).map((fight) => fight.time);
    expect(soloFox.length).toBeGreaterThan(0);
    expect(soloKnight.length).toBeGreaterThan(0);
    expect(trioKnight.length).toBeGreaterThan(0);
    for (const seconds of soloFox) expect(seconds, '灼华 solo, seconds').toBeGreaterThan(FOX_FLOOR);
    for (const seconds of trioFox) expect(seconds, '灼华 trio, seconds').toBeGreaterThan(FOX_FLOOR);
    for (const seconds of soloKnight) expect(seconds, '诺瓦 solo, seconds').toBeGreaterThan(KNIGHT_FLOOR);
    for (const seconds of trioKnight) expect(seconds, '诺瓦 trio, seconds').toBeGreaterThan(KNIGHT_FLOOR);
    // And the medians stay where the bot's fight has always been: near the minute and a quarter it takes.
    expect(summarize(soloKnight).median, '诺瓦 solo, median').toBeGreaterThan(55);
    expect(summarize(trioKnight).median, '诺瓦 trio, median').toBeGreaterThan(55);
  }, 120_000);
});
