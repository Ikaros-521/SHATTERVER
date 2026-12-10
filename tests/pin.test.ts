import { describe, expect, it } from 'vitest';
import { parseCheckpoint } from '../src/game/checkpoint';
import { RNG } from '../src/core/rng';
import { PROTOCOL_MAP } from '../src/game/economy/catalog';
import { Session } from '../src/game/session';
import { UPGRADE_MAP } from '../src/game/upgrades/defs';
import { PIN_BOOST, PIN_MAX, rollDraft } from '../src/game/upgrades/draft';

/**
 * 「钉选」— the player's hand on the draft's direction: a pinned card stays on its table through
 * the table's rerolls, and draws PIN_BOOST heavier in its rarity on every later deal of the run,
 * at most PIN_MAX at a time.
 *
 * The rules pinned here: the toggle is draft-time only and asks from a card on the table;
 * unpinning is always free; the cap binds; the boost is visible in the deal statistics without
 * changing which rarities the table draws; a reroll leaves the pinned cards where they are; and
 * the pins ride a checkpoint whole.
 */

/** A session standing in its opening draft (the headstart supply grants one). */
function draftSession(seed = 3): Session {
  const session = new Session('campaign', seed, { supplies: ['headstart'] });
  session.start();
  expect(session.phase).toBe('draft');
  return session;
}

describe('pin rules', () => {
  it('pins a card on the table and unpins it again', () => {
    const session = draftSession();
    const id = session.draft[0]!.id;
    expect(session.pin(id)).toBe(true);
    expect(session.pins).toEqual([id]);
    expect(session.pin(id)).toBe(false);
    expect(session.pins).toEqual([]);
  });

  it('binds at the cap and refuses cards off the table', () => {
    const session = draftSession();
    for (const def of session.draft.slice(0, PIN_MAX)) {
      expect(session.pin(def.id)).toBe(true);
    }
    // The table's next card (or, with a short table, any unoffered card) meets the cap.
    const next = session.draft[PIN_MAX]?.id ?? 'multiball';
    expect(session.pin(next)).toBeNull();
    // An id from the pool that the table never dealt: refused even with slots free.
    const other = draftSession(7);
    const offTable = Object.keys(UPGRADE_MAP).find((id) => !other.draft.some((option) => option.id === id))!;
    expect(other.pin(offTable)).toBeNull();
  });

  it('a freed slot pins again, and the cap counts live pins only', () => {
    const session = draftSession();
    const [first, second, third] = session.draft;
    expect(session.pin(first!.id)).toBe(true);
    expect(session.pin(second!.id)).toBe(true);
    expect(session.pin(third?.id ?? 'multiball')).toBeNull();
    expect(session.pin(first!.id)).toBe(false);
    expect(session.pin(third?.id ?? 'multiball')).toBe(true);
  });

  it('pins are refused once the run leaves the draft', () => {
    const session = draftSession();
    const id = session.draft[0]!.id;
    session.choose(id);
    expect(session.phase).toBe('playing');
    expect(session.pin(session.draft[0]?.id ?? 'multiball')).toBeNull();
  });

  it('a pin retires when its card is picked or banned: the slot frees for the next want', () => {
    // Picked: an owned card is never offered again, so its pin goes with it.
    const session = draftSession();
    const [first] = session.draft;
    session.pin(first!.id);
    session.choose(first!.id);
    expect(session.pins).toEqual([]);

    // Banned: a card that can never be dealt again would hold its slot dead — it retires too.
    const other = draftSession(7);
    other.run.crystals += 1000;
    const [a, b] = other.draft;
    other.pin(a!.id);
    other.pin(b!.id);
    expect(other.ban(a!.id)).toBe(true);
    expect(other.pins).toEqual([b!.id]);
  });
});

describe('a reroll keeps the pinned cards', () => {
  /** A draft session with crystals enough for as many rerolls as a test needs. */
  function funded(seed = 3): Session {
    const session = draftSession(seed);
    session.run.crystals = 10_000;
    return session;
  }

  it('holds a pinned card in its slot, still pinned, and re-deals the open slots', () => {
    const session = funded();
    const [, pinned] = session.draft;
    expect(session.pin(pinned!.id)).toBe(true);
    const cost = session.rerollCost;
    const before = session.run.crystals;
    expect(session.reroll()).toBe(true);
    // The price is the reroll it always was.
    expect(session.run.crystals).toBe(before - cost);
    expect(session.rerollCost).toBe(cost + 12);
    const ids = session.draft.map((def) => def.id);
    expect(ids).toHaveLength(3);
    expect(ids[1]).toBe(pinned!.id);
    expect(new Set(ids).size).toBe(3);
    expect(session.pins).toEqual([pinned!.id]);
    // The snapshot carries the held card where it stands, pin and all.
    const parsed = parseCheckpoint(session.toCheckpoint(true));
    expect(parsed?.draft[1]).toBe(pinned!.id);
    expect(parsed?.pins).toEqual([pinned!.id]);
    // Still the pick it was: choosing it takes the card, and its pin retires with it.
    expect(session.choose(pinned!.id)).toBe(true);
    expect(session.pins).toEqual([]);
  });

  it('two pins hold both their slots and re-deal the one left open', () => {
    const session = funded();
    const [first, , third] = session.draft;
    session.pin(first!.id);
    session.pin(third!.id);
    expect(session.reroll()).toBe(true);
    const ids = session.draft.map((def) => def.id);
    expect(ids).toHaveLength(3);
    expect(ids[0]).toBe(first!.id);
    expect(ids[2]).toBe(third!.id);
    expect(new Set(ids).size).toBe(3);
    expect(session.pins).toEqual([first!.id, third!.id]);
  });

  it('a card unpinned before the reroll goes with it like any other', () => {
    // Nothing is held for it: across enough runs, the fresh table leaves it out sometimes —
    // a held card would sit on every one of them.
    let kept = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const session = funded(seed);
      const [unpinned] = session.draft;
      session.pin(unpinned!.id);
      expect(session.pin(unpinned!.id)).toBe(false);
      expect(session.reroll()).toBe(true);
      expect(session.pins).toEqual([]);
      expect(session.draft).toHaveLength(3);
      if (session.draft.some((def) => def.id === unpinned!.id)) kept++;
    }
    expect(kept).toBeLessThan(30);
  });

  it('brings a table that bans had taken narrow back to its full width, bans and all', () => {
    const session = funded();
    const [, second, third] = session.draft;
    session.pin(second!.id);
    expect(session.ban(third!.id)).toBe(true);
    expect(session.draft).toHaveLength(2);
    expect(session.reroll()).toBe(true);
    const ids = session.draft.map((def) => def.id);
    expect(ids).toHaveLength(3);
    expect(ids[1]).toBe(second!.id);
    // The banned card stays out of the open slots too.
    expect(ids).not.toContain(third!.id);
    expect(new Set(ids).size).toBe(3);
  });

  it('refuses, charging nothing, when every card left on the table is pinned', () => {
    const session = funded();
    const [first, second, third] = session.draft;
    session.pin(first!.id);
    session.pin(second!.id);
    expect(session.ban(third!.id)).toBe(true);
    const before = session.run.crystals;
    expect(session.reroll()).toBe(false);
    expect(session.run.crystals).toBe(before);
    expect(session.draft.map((def) => def.id)).toEqual([first!.id, second!.id]);
  });

  it('keeps an opening draft on its protocol\u2019s rarity band', () => {
    const session = new Session('campaign', 4, { starter: PROTOCOL_MAP.wildcard! });
    session.start();
    session.run.crystals = 10_000;
    expect(session.draft).toHaveLength(4);
    const [pinned] = session.draft;
    session.pin(pinned!.id);
    expect(session.reroll()).toBe(true);
    expect(session.draft).toHaveLength(4);
    expect(session.draft[0]?.id).toBe(pinned!.id);
    expect(session.draft.every((def) => def.rarity === 'common' || def.rarity === 'rare')).toBe(true);
  });

  it('does not call back a pin whose card left with the last table', () => {
    // The pick went to another card: that table closed without the pinned one, and the pin now
    // waits for the card to come round again on its own weight — a reroll deals without it.
    let session!: Session;
    let lingering = '';
    for (let seed = 1; seed < 60 && !lingering; seed++) {
      const candidate = new Session('campaign', seed, { starter: PROTOCOL_MAP.wildcard! });
      candidate.start();
      const [pinned, other] = candidate.draft;
      candidate.pin(pinned!.id);
      candidate.choose(other!.id);
      if (candidate.phase === 'draft' && !candidate.draft.some((def) => def.id === pinned!.id)) {
        session = candidate;
        lingering = pinned!.id;
      }
    }
    expect(lingering).not.toBe('');
    session.run.crystals = 1e6;
    let without = 0;
    for (let i = 0; i < 30; i++) {
      expect(session.reroll()).toBe(true);
      if (!session.draft.some((def) => def.id === lingering)) without++;
    }
    expect(without).toBeGreaterThan(0);
    expect(session.pins).toEqual([lingering]);
  });

  it('rerolls alike on like runs', () => {
    const play = (): string[][] => {
      const session = funded(11);
      session.pin(session.draft[1]!.id);
      session.reroll();
      const first = session.draft.map((def) => def.id);
      session.reroll();
      return [first, session.draft.map((def) => def.id)];
    };
    expect(play()).toEqual(play());
  });
});

describe('pin boost in the deal', () => {
  it('deals a pinned card measurably more often, within the rarity roll it always had', () => {
    const levels = {};
    const deal = (pins?: string[]): Map<string, number> => {
      const rng = new RNG(0x5eed);
      const counts = new Map<string, number>();
      for (let i = 0; i < 4000; i++) {
        for (const def of rollDraft({ levels, level: 4, rng, pins })) {
          counts.set(def.id, (counts.get(def.id) ?? 0) + 1);
        }
      }
      return counts;
    };
    const pinned = 'multiball';
    const withPin = deal([pinned]);
    const plain = deal();
    const boost = (withPin.get(pinned) ?? 0) / Math.max(1, plain.get(pinned) ?? 1);
    // The 1.4× lives inside the rarity draw: more than plain, far less than a reroll of rarity.
    expect(plain.get(pinned) ?? 0).toBeGreaterThan(0);
    expect(boost).toBeGreaterThan(1.15);
    expect(boost).toBeLessThan(PIN_BOOST + 0.35);
  });
});

describe('pins ride a checkpoint', () => {
  it('restores the same pins the run was carrying', () => {
    const session = draftSession();
    const [first, second] = session.draft;
    session.pin(first!.id);
    session.pin(second!.id);
    const data = session.toCheckpoint(true);
    expect(data).not.toBeNull();
    const parsed = parseCheckpoint(data);
    expect(parsed?.pins).toEqual([first!.id, second!.id]);
    const restored = new Session('campaign', session.run.seed, { restore: parsed! });
    expect(restored.pins).toEqual(session.pins);
  });

  it('a snapshot older than pins restores with none', () => {
    const session = draftSession();
    session.pin(session.draft[0]!.id);
    const data = session.toCheckpoint(true)!;
    const aged = parseCheckpoint({ ...JSON.parse(JSON.stringify(data)), pins: undefined });
    expect(aged?.pins ?? []).toEqual([]);
  });

  it('announces every granted toggle, the cue the checkpoint write hangs on', () => {
    // The app snapshots on this event; without it a refresh at the table resumes from the
    // snapshot the table opened with and the pins never left the page.
    const session = draftSession();
    const seen: { id: string; pinned: boolean }[] = [];
    session.events.on('pin', (e) => seen.push({ ...e }));
    const [first] = session.draft;
    expect(session.pin(first!.id)).toBe(true);
    expect(session.pin(first!.id)).toBe(false);
    expect(session.pin(first!.id)).toBe(true);
    // A refused ask (off the table, past the cap, out of the draft) says nothing.
    expect(session.pin('nope')).toBeNull();
    expect(seen).toEqual([
      { id: first!.id, pinned: true },
      { id: first!.id, pinned: false },
      { id: first!.id, pinned: true },
    ]);
  });
});
