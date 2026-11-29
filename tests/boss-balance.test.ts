import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { Session } from '../src/game/session';
import { sensible, summarize } from './sim';

/**
 * The tenth level's boss through whole campaigns, bot-played with the builds a player really has
 * there. She was given 912 blows once — three times the last boss's, for a boss five levels
 * earlier — and took the bot three and a half minutes a fight. This keeps her where she was set
 * instead: about a minute, and her last stand thrown exactly once.
 *
 * The bot catches and blocks almost perfectly but cannot aim at her, so its figures bound a sharp
 * player from below; what they must not do is drift. The numbers are the sensible drafter's, seed
 * by seed, at a fixed step — they do not move unless the fight or the builds do.
 */

const DT = 1 / 60;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const LEVEL = 10;
/** The campaign's last boss: guarded more loosely below, since the bot cannot aim at her. */
const LAST = 15;

interface Fight {
  /** Seconds the level took, where she was beaten. */
  time: number;
  cleared: boolean;
  /** Balls in play as the level opened: the base four, or more where the build split them. */
  balls: number;
  /** Her eight-shot volleys: the one burst, thrown the moment her last phase opens. */
  bursts: number;
  /** How each sort of shot she throws was drawn, once each: what a fight actually saw of her. */
  visuals: Set<string | undefined>;
  /** Seconds the fight spent in each of her phases, 1 to 4: how much of her it lived to see. */
  phases: number[];
}

/** Plays a campaign from the first level until the given one is won, lost or never reached. */
function fightAt(seed: number, level: number): Fight {
  const session = new Session('campaign', seed, { bot: true, characterBoss: true });
  const rng = new RNG(seed ^ 0x5eed);
  session.events.on('draft', () => {
    const pick = sensible(session.draft, session.run.upgrades, rng);
    if (pick) session.choose(pick.id);
    else session.skip();
  });
  const out: Fight = {
    time: 0,
    cleared: false,
    balls: 0,
    bursts: 0,
    visuals: new Set(),
    phases: [0, 0, 0, 0],
  };
  // Bullets are id'd as they are spawned, ever upwards within a level: the ones id'd past the
  // last frame's top are new since (the world drops spent ones from the middle).
  let top = 0;
  let opened = false;
  for (let frames = 0; session.phase === 'playing' && frames * DT < 2400; frames++) {
    session.update(DT);
    const world = session.world;
    if (world.level.index === level && world.state === 'playing') {
      if (!opened) {
        opened = true;
        out.balls = world.balls.length;
        top = 0;
      }
      const phase = world.character?.state.phase ?? 1;
      out.phases[phase - 1]! += DT;
      const fresh = world.bullets.filter((bullet) => bullet.id > top);
      for (const bullet of fresh) {
        top = Math.max(top, bullet.id);
        out.visuals.add(bullet.big ? 'orb' : bullet.visual);
      }
      // The shots of one frame that are neither her stars nor her orb: a volley's.
      if (fresh.filter((bullet) => !bullet.visual && !bullet.big).length >= 6) out.bursts++;
    }
    // Cleared: the run has written the level into its history and opened the next.
    if (session.run.history.some((entry) => entry.level === level)) break;
  }
  const record = session.run.history.find((entry) => entry.level === level);
  if (record) {
    out.time = record.time;
    out.cleared = true;
  }
  return out;
}

const fightAtTen = (seed: number): Fight => fightAt(seed, LEVEL);

let fought: Fight[] | null = null;
/** The twelve fights, played once however many times they are asked for. */
const fights = (): Fight[] => (fought ??= SEEDS.map(fightAtTen));
const each = (): [number, Fight][] => SEEDS.map((seed, at) => [seed, fights()[at]!]);

describe("the tenth level's boss, through campaigns", () => {
  // Twelve whole campaigns to the tenth level, played for the first test that asks: near five
  // seconds of simulation on their own, which the default timeout does not leave room for on a
  // busy machine.
  it('is beaten by every build the bot brings her, inside two minutes', () => {
    for (const [seed, fight] of each()) {
      expect(fight.cleared, `seed ${seed}: beaten`).toBe(true);
      expect(fight.time, `seed ${seed}: seconds`).toBeLessThan(120);
    }
  }, 60_000);

  it('takes about a minute to a four-ball build — the common one — and about half that to more', () => {
    const four = fights()
      .filter((fight) => fight.balls <= 5)
      .map((fight) => fight.time);
    // Most seeds draft no extra ball by the tenth level: the base build is the one to tune for.
    expect(four.length).toBeGreaterThanOrEqual(6);
    expect(summarize(four).median, 'four balls, median').toBeGreaterThan(35);
    expect(summarize(four).median, 'four balls, median').toBeLessThan(85);
    const more = fights()
      .filter((fight) => fight.balls > 5)
      .map((fight) => fight.time);
    if (more.length > 0) expect(summarize(more).median, 'more balls, median').toBeLessThan(60);
  }, 60_000);

  it('throws her one burst a fight — the last stand happens, and happens once', () => {
    for (const [seed, fight] of each()) expect(fight.bursts, `seed ${seed}: bursts`).toBe(1);
  }, 60_000);

  it('has by her third phase thrown her star-curtain and rung out her ring — the tenth level is where the fixed patterns begin', () => {
    for (const [seed, fight] of each()) {
      // The sweep and the ring both throw round amber shots; her orb is the only other thing she
      // draws that is not a standard diamond or a star.
      expect(fight.visuals.has('mote'), `seed ${seed}: the curtain or the ring`).toBe(true);
      expect(fight.visuals.has('star'), `seed ${seed}: her rain`).toBe(true);
      expect(fight.visuals.has('orb'), `seed ${seed}: her orb`).toBe(true);
    }
  }, 60_000);
});

describe("the fifteenth level's boss, through campaigns", () => {
  let fought: Fight[] | null = null;
  /** The twelve fights, played once however many times they are asked for. */
  const fights = (): Fight[] => (fought ??= SEEDS.map((seed) => fightAt(seed, LAST)));

  it('brings out what moves as her phases come, in a real fight: the cross and the darts from her second, the rest from her third', () => {
    // Only a fight that lived in a phase long enough can have seen to the end of its round: the
    // cross is thrown the moment the second opens, the darts three attacks later; the ring opens
    // the third, the seekers close it. Most fights live that long; the rest are not asked.
    const second = fights().filter((fight) => fight.phases[1]! >= 6);
    const third = fights().filter((fight) => fight.phases[2]! >= 8);
    expect(second.length).toBeGreaterThanOrEqual(8);
    expect(third.length).toBeGreaterThanOrEqual(5);
    for (const fight of fights()) {
      expect(fight.visuals.has('shard'), 'the closing cross').toBe(true);
    }
    for (const fight of second) expect(fight.visuals.has('dart'), 'the darts').toBe(true);
    for (const fight of third) {
      expect(fight.visuals.has('mote'), 'the ring, the weave or the spiral').toBe(true);
      expect(fight.visuals.has('seeker'), 'the seekers').toBe(true);
    }
  }, 120_000);

  it('is a fight the bot breaks even on at the worst — and never a quick one: she is the last boss', () => {
    const won = fights().filter((fight) => fight.cleared);
    // The bot cannot aim at her core. It won three in ten of these before her round grew — her
    // orb's scatter, which was its end, came round once in two attacks — and wins about one in
    // two now (eight of these twelve; 15 of 32 seeds measured): the scatter comes round once in
    // eight, and what took its place lands where the paddle can meet it. What must hold is that
    // the bot is not shut out — half its builds or more see her beaten, where a third did before —
    // and that no win is a walk-over: she is 292 blows deep, and a fight with her runs minutes
    // whatever she throws.
    expect(won.length).toBeGreaterThanOrEqual(6);
    for (const fight of won) expect(fight.time).toBeGreaterThan(60);
  }, 120_000);
});
