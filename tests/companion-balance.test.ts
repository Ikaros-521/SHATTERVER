import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { Session } from '../src/game/session';
import type { CompanionPick } from '../src/game/companions';
import { sensible, summarize } from './sim';

/**
 * What a companion does to the bot's boss fights, through whole campaigns, against the same
 * bot without one. The companion is set to throw on her own, as a casual player's would be, and
 * she is 灼华 — the seek, which never misses for want of aiming.
 *
 * The gates are the quickest fights `boss-balance.test.ts` has come to expect without a
 * companion, less a tenth: a companion is worth about that much of the sharpest fight a bot can
 * put up, and no more. If these fail low, the cast is too strong for the clock it rides; if
 * they fail high, she is not worth carrying.
 */

const DT = 1 / 60;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const FOX_LEVEL = 10;
const KNIGHT_LEVEL = 25;
/** Without a companion the bot's quickest wins were 19s and 43s on these levels; a tenth may go. */
const FOX_FLOOR = 17;
const KNIGHT_FLOOR = 38.7;

const PARTY: readonly CompanionPick[] = [{ id: 'fox', auto: true }];

interface Fight {
  time: number;
  cleared: boolean;
  casts: number;
}

/** Plays a campaign from the first level with the party carried, until the given level is won, lost or never reached. */
function fightAt(seed: number, level: number): Fight {
  const session = new Session('campaign', seed, { bot: true, characterBoss: true, companions: PARTY });
  const rng = new RNG(seed ^ 0x5eed);
  session.events.on('draft', () => {
    const pick = sensible(session.draft, session.run.upgrades, rng);
    if (pick) session.choose(pick.id);
    else session.skip();
  });
  let casts = 0;
  let world0 = session.world;
  const listen = (): void => {
    // A cast is counted off the world's own event: the counter belongs to a world, and a world
    // is gone by the time its level closes.
    session.world.events.on('companion', () => {
      casts++;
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

let fought: { fox: Fight[]; knight: Fight[] } | null = null;
/** The sixteen campaigns, played once however many times they are asked for. */
const fights = (): { fox: Fight[]; knight: Fight[] } =>
  (fought ??= {
    fox: SEEDS.map((seed) => fightAt(seed, FOX_LEVEL)),
    knight: SEEDS.map((seed) => fightAt(seed, KNIGHT_LEVEL)),
  });
const won = (level: 'fox' | 'knight'): Fight[] => fights()[level].filter((fight) => fight.cleared);

describe('a companion on her own, through campaigns', () => {
  it('is thrown, and thrown again the longer a fight runs', () => {
    // The tenth level comes seconds after the clock first fills: most fights there see her once.
    const fox = won('fox');
    expect(fox.length).toBeGreaterThanOrEqual(6);
    expect(fox.reduce((sum, fight) => sum + fight.casts, 0)).toBeGreaterThanOrEqual(fox.length);
    for (const fight of won('knight')) expect(fight.casts).toBeGreaterThan(0);
  }, 120_000);

  it('does not make the quickest fights more than a tenth quicker than they were', () => {
    const fox = won('fox').map((fight) => fight.time);
    const knight = won('knight').map((fight) => fight.time);
    expect(fox.length).toBeGreaterThan(0);
    expect(knight.length).toBeGreaterThan(0);
    for (const seconds of fox) expect(seconds, '灼华, seconds').toBeGreaterThan(FOX_FLOOR);
    for (const seconds of knight) expect(seconds, '诺瓦, seconds').toBeGreaterThan(KNIGHT_FLOOR);
    // And the median stays where the bot's fight has always been: near the minute and a quarter it takes.
    expect(summarize(knight).median, '诺瓦, median').toBeGreaterThan(55);
  }, 120_000);
});
