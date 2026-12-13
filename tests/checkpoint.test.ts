import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCheckpoint,
  loadCheckpoint,
  parseCheckpoint,
  saveCheckpoint,
  type CheckpointData,
} from '../src/game/checkpoint';
import { difficultyOf } from '../src/game/difficulty';
import { Session } from '../src/game/session';
import { STARTERS } from '../src/game/starters';

const KEY = 'shatterverse.checkpoint.v1';
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

beforeEach(() => store.clear());

const DT = 1 / 60;

/** Plays a session until `predicate` holds or `seconds` pass. Drafts are resolved by taking the first option. */
function play(session: Session, predicate: () => boolean, seconds: number): number {
  let t = 0;
  while (!predicate() && t < seconds) {
    if (session.phase === 'draft') session.choose(session.draft[0]?.id ?? '');
    session.update(DT);
    t += DT;
  }
  return t;
}

/** Drains the player's lives from wherever the session stands, respecting invulnerability frames. */
function killPlayer(session: Session): void {
  const world = session.world;
  // Sit out the opening countdown first, then hammer until the world calls it: a hit inside the
  // invulnerability window does nothing, so each counted hit waits a second before the next.
  play(session, () => world.state === 'playing', 10);
  while (world.state !== 'dead') {
    if (world.state === 'playing') world.damagePlayer(1);
    session.update(DT);
    if (world.state === 'playing') play(session, () => false, 1.0);
  }
}

/** Snapshot → blob → parsed checkpoint: exactly what an accidental close replays. */
function roundTrip(session: Session, scoring = true): CheckpointData {
  saveCheckpoint(session, scoring);
  expect(store.get(KEY)).toBeTruthy();
  const cp = loadCheckpoint();
  expect(cp).not.toBeNull();
  return cp as CheckpointData;
}

/** Rebuilds the session the way `App.resumeRun` does: same seed and level, no starter re-applied. */
function restored(cp: CheckpointData): Session {
  const session = new Session(cp.run.mode, cp.run.seed, {
    level: cp.run.level,
    difficulty: difficultyOf(cp.run.difficulty),
    supplies: cp.options.supplies,
    companions: cp.options.companions,
    characterBoss: cp.options.characterBoss,
    restore: cp,
  });
  session.start();
  return session;
}

describe('checkpoint: playing-phase round trip', () => {
  it('puts a mid-run wall back exactly as it stood', () => {
    const session = new Session('campaign', 4242, { bot: true });
    play(session, () => session.run.levelsCleared >= 1, 600);
    if (session.phase === 'draft') session.choose(session.draft[0]!.id);
    expect(session.phase).toBe('playing');

    const cp = roundTrip(session);
    expect(cp.phase).toBe('playing');
    expect(cp.options.scoring).toBe(true);
    const resumed = restored(cp);

    expect(resumed.phase).toBe('playing');
    expect(resumed.world.level).toEqual(session.world.level);
    expect(resumed.world.bricks.length).toBe(session.world.bricks.length);
    expect(resumed.run.level).toBe(session.run.level);
    expect(resumed.run.levelsCleared).toBe(session.run.levelsCleared);
    expect(resumed.run.upgrades).toEqual(session.run.upgrades);
    expect(resumed.run.crystals).toBe(session.run.crystals);
    expect(resumed.run.hp).toBe(session.run.hp);
    expect(resumed.run.score).toBe(session.run.score);
  });

  it('continues past the resumed wall without a hitch', () => {
    const session = new Session('campaign', 4242, { bot: true });
    play(session, () => session.run.levelsCleared >= 2, 900);
    if (session.phase === 'draft') session.choose(session.draft[0]!.id);
    const cp = roundTrip(session);
    const resumed = restored(cp);
    // The restored run plays its own next wall: the loop works from where the snapshot stood.
    play(resumed, () => resumed.run.levelsCleared > cp.run.levelsCleared, 600);
    expect(resumed.run.levelsCleared).toBeGreaterThan(cp.run.levelsCleared);
  });

  it('keeps the opening protocol across a resume — the second checkpoint still names it', () => {
    const starter = STARTERS.find((one) => one.id === 'blank')!;
    const session = new Session('campaign', 4242, { bot: true, starter });
    play(session, () => session.run.levelsCleared >= 1, 600);
    if (session.phase === 'draft') session.choose(session.draft[0]!.id);
    const first = roundTrip(session);
    expect(first.options.starterId).toBe('blank');
    const resumed = restored(first);
    expect(resumed.starterId).toBe('blank');
    // The checkpoint a *resumed* run writes is the one the app comes back to: it must still know.
    const second = roundTrip(resumed);
    expect(second.options.starterId).toBe('blank');
    const twice = restored(second);
    expect(twice.starterId).toBe('blank');
  });
});

describe('checkpoint: draft-phase round trip', () => {
  it('brings the same cards, rerolls and bans back to the table', () => {
    const session = new Session('campaign', 777, { bot: true });
    play(session, () => session.phase === 'draft', 600);
    expect(session.phase).toBe('draft');
    session.reroll();
    // Fund a ban so the pool-shrinking path is on the table when the snapshot is taken.
    session.run.crystals += 500;
    session.ban(session.draft[0]!.id);

    const cp = roundTrip(session);
    expect(cp.phase).toBe('draft');
    const resumed = restored(cp);

    expect(resumed.phase).toBe('draft');
    expect(resumed.draft.map((def) => def.id)).toEqual(session.draft.map((def) => def.id));
    expect(resumed.rerolls).toBe(session.rerolls);
    expect(resumed.bans).toEqual(session.bans);
    expect(resumed.rerollCost).toBe(session.rerollCost);
    expect(resumed.run.crystals).toBe(session.run.crystals);
  });

  it('accepts a card off the restored table and opens the next wall', () => {
    const session = new Session('campaign', 777, { bot: true });
    play(session, () => session.phase === 'draft', 600);
    const cp = roundTrip(session);
    const resumed = restored(cp);
    const picking = resumed.draft[0]!.id;
    expect(resumed.choose(picking)).toBe(true);
    expect(resumed.phase).toBe('playing');
    expect(resumed.run.upgrades[picking]).toBe(1);
  });
});

describe('checkpoint: wave-sector rewards', () => {
  it('restores how many reward drafts are still owed', () => {
    // A wave sector pays its drafts together at the sector's end: two waves, two drafts owed.
    // The state is built directly rather than played into — a bot cannot be relied on to hold a
    // deep endless sector, and what is under test is the reward state's ride home, not the fight.
    const cp = parseCheckpoint({
      version: 1,
      savedAt: 0,
      phase: 'draft',
      draft: ['fire', 'wide'],
      rerolls: 1,
      bans: [],
      introPicks: 0,
      introTaken: 0,
      reward: { crystals: 120, shield: 1, picks: 2, pick: 1 },
      rewardPicks: 2,
      run: {
        mode: 'endless',
        seed: 909,
        difficulty: 'standard',
        level: 27,
        levelsCleared: 1,
        upgrades: { fire: 2 },
        stats: {},
        hp: 3,
        maxHp: 3,
        bonusHp: 0,
        secondWindUsed: false,
        crystals: 140,
        score: 0,
        time: 0,
        kills: 0,
        totalDamage: 0,
        maxCombo: 0,
        damageTaken: 0,
        history: [],
        reactions: [],
        perfects: 0,
        capsules: 0,
        overdrives: 0,
        reactionTriggers: 0,
        bosses: 0,
        companionT: {},
      },
      options: { starterId: null, supplies: [], companions: [], characterBoss: false, scoring: true },
    });
    expect(cp).not.toBeNull();
    const session = new Session('endless', 909, { level: 27, restore: cp! });
    session.start();

    expect(session.phase).toBe('draft');
    expect(session.sectorReward).toEqual({ crystals: 120, shield: 1, picks: 2, pick: 1 });
    expect(session.draft.map((def) => def.id)).toEqual(['fire', 'wide']);

    // The same state survives the storage round trip untouched.
    saveCheckpoint(session, true);
    const again = restored(loadCheckpoint()!);
    expect(again.phase).toBe('draft');
    expect(again.sectorReward).toEqual(session.sectorReward);
    expect(again.draft.map((def) => def.id)).toEqual(['fire', 'wide']);

    // Spending one pick leaves the next owed at its own depth; the last one spends into the
    // next sector, not into a dead end.
    session.choose(session.draft[0]!.id);
    expect(session.phase).toBe('draft');
    expect(session.sectorReward?.pick).toBe(2);
    session.choose(session.draft[0]!.id);
    expect(session.phase).toBe('playing');
    expect(session.run.level).toBe(28);
  });
});

describe('checkpoint: the party', () => {
  it('keeps the skill each companion was carried with, where it is one of hers', () => {
    // Built directly rather than played into: what is under test is the choice's ride home.
    const cp = parseCheckpoint({
      version: 1,
      savedAt: 0,
      phase: 'draft',
      draft: ['fire', 'wide'],
      rerolls: 0,
      bans: [],
      introPicks: 0,
      introTaken: 0,
      run: {
        mode: 'endless',
        seed: 909,
        difficulty: 'standard',
        level: 27,
        levelsCleared: 1,
        upgrades: {},
        stats: {},
        hp: 3,
        maxHp: 3,
        bonusHp: 0,
        secondWindUsed: false,
        crystals: 0,
        score: 0,
        time: 0,
        kills: 0,
        totalDamage: 0,
        maxCombo: 0,
        damageTaken: 0,
        history: [],
        reactions: [],
        perfects: 0,
        capsules: 0,
        overdrives: 0,
        reactionTriggers: 0,
        bosses: 0,
        companionT: {},
      },
      options: {
        starterId: null,
        supplies: [],
        companions: [
          { id: 'hiyori', auto: true, skill: 'bolt' },
          // A skill she does not have, and a checkpoint from before there was a choice.
          { id: 'fox', auto: false, skill: 'ward' },
          { id: 'vesper', auto: false },
        ],
        characterBoss: false,
        scoring: true,
      },
    });
    expect(cp).not.toBeNull();
    expect(cp!.options.companions).toEqual([
      { id: 'hiyori', auto: true, skill: 'bolt' },
      { id: 'fox', auto: false },
      { id: 'vesper', auto: false },
    ]);
    const session = restored(cp!);
    // The run carries each with the skill kept for her, and the rest with the one they come with.
    expect(session.world.party.map((pick) => pick.skill)).toEqual(['bolt', undefined, undefined]);
    // And it survives the storage round trip untouched.
    saveCheckpoint(session, true);
    expect(loadCheckpoint()!.options.companions).toEqual(cp!.options.companions);
  });
});

describe('checkpoint: lifecycle', () => {
  it('clears on a deliberate walk away and reads back null', () => {
    const session = new Session('campaign', 5, { bot: true });
    play(session, () => session.phase === 'draft', 600);
    saveCheckpoint(session, true);
    expect(loadCheckpoint()).not.toBeNull();
    clearCheckpoint();
    expect(loadCheckpoint()).toBeNull();
  });

  it('a finished run snapshots to nothing and clears what it wrote', () => {
    const session = new Session('campaign', 5, { bot: true });
    play(session, () => session.phase === 'draft', 600);
    saveCheckpoint(session, true);
    // Back into play, then drain the shield: the run ends where a checkpoint once stood.
    session.choose(session.draft[0]!.id);
    killPlayer(session);
    expect(session.phase).toBe('over');
    expect(session.toCheckpoint(true)).toBeNull();
    saveCheckpoint(session, true);
    expect(loadCheckpoint()).toBeNull();
  });

  it('a corrupted blob reads as no checkpoint', () => {
    const session = new Session('campaign', 5, { bot: true });
    play(session, () => session.phase === 'draft', 600);
    saveCheckpoint(session, true);
    const blob = store.get(KEY)!;
    // Flip one payload character: the checksum fails and the plaintext parse throws.
    const flipped = (blob[0] === 'S' ? 'X' : 'S') + blob.slice(1);
    store.set(KEY, flipped);
    expect(loadCheckpoint()).toBeNull();
    store.set(KEY, 'not json at all');
    expect(loadCheckpoint()).toBeNull();
  });

  it('drops unknown upgrade ids and recomputes the stat block', () => {
    const session = new Session('campaign', 5, { bot: true });
    play(session, () => session.phase === 'draft', 600);
    const cp = roundTrip(session);
    const tainted = parseCheckpoint({
      ...cp,
      run: {
        ...cp.run,
        upgrades: { ...cp.run.upgrades, 'renamed-since-the-save': 3, 'also-gone': 1 },
        stats: { ...cp.run.stats, attack: 999 },
        hp: 9999,
      },
      draft: [...cp.draft, 'also-gone'],
      bans: [...cp.bans, 'renamed-since-the-save'],
    });
    expect(tainted).not.toBeNull();
    expect(tainted!.run.upgrades['renamed-since-the-save']).toBeUndefined();
    expect(tainted!.draft).not.toContain('also-gone');
    expect(tainted!.bans).not.toContain('renamed-since-the-save');
    // Stats and the shield are rebuilt from the surviving build, never trusted from the blob.
    expect(tainted!.run.stats).toEqual(cp.run.stats);
    expect(tainted!.run.hp).toBeLessThanOrEqual(tainted!.run.maxHp);
  });

  it('carries the scoring flag a run started with', () => {
    const session = new Session('campaign', 5, { bot: true });
    play(session, () => session.phase === 'draft', 600);
    expect(roundTrip(session, false).options.scoring).toBe(false);
    expect(roundTrip(session, true).options.scoring).toBe(true);
  });
});
