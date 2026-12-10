import { describe, expect, it } from 'vitest';
import { parseCheckpoint } from '../src/game/checkpoint';
import { PIN_COST, PIN_MAX } from '../src/game/config';
import { PROTOCOL_MAP } from '../src/game/economy/catalog';
import { Session } from '../src/game/session';
import { UPGRADES, UPGRADE_MAP } from '../src/game/upgrades/defs';
import { dependentsBrokenBy } from '../src/game/upgrades/draft';

/**
 * 「钉选」— a card pinned to its table: it stays where it is through the table's rerolls, for
 * PIN_COST crystals, at most PIN_MAX at a time. A pin lives and dies with its table, and is
 * refunded unless a reroll has kept its card.
 *
 * The rules pinned here: the toggle is draft-time only, and asks from a card on the table and
 * the crystals to pay for it; the cap binds; a reroll leaves the pinned cards where they are;
 * an unused pin is refunded and a kept one is not; the pick spent, every pin is released, so
 * the next table always starts clean; and the pins ride a checkpoint whole.
 */

/** A session standing in its opening draft (the headstart supply grants one). */
function draftSession(seed = 3): Session {
  const session = new Session('campaign', seed, { supplies: ['headstart'] });
  session.start();
  expect(session.phase).toBe('draft');
  return session;
}

/** A draft session with crystals enough for as many pins and rerolls as a test needs. */
function funded(seed = 3): Session {
  const session = draftSession(seed);
  session.run.crystals = 10_000;
  return session;
}

describe('pin rules', () => {
  it('pins a card on the table for its price, and unpins it for the money back', () => {
    const session = funded();
    const id = session.draft[0]!.id;
    const before = session.run.crystals;
    expect(session.pinCost).toBe(PIN_COST);
    expect(session.pin(id)).toBe(true);
    expect(session.pins).toEqual([id]);
    expect(session.run.crystals).toBe(before - PIN_COST);
    expect(session.pin(id)).toBe(false);
    expect(session.pins).toEqual([]);
    expect(session.run.crystals).toBe(before);
  });

  it('binds at the cap and refuses cards off the table', () => {
    const session = funded();
    for (const def of session.draft.slice(0, PIN_MAX)) {
      expect(session.pin(def.id)).toBe(true);
    }
    // The table's next card (or, with a short table, any unoffered card) meets the cap.
    const next = session.draft[PIN_MAX]?.id ?? 'multiball';
    expect(session.pin(next)).toBeNull();
    // An id from the pool that the table never dealt: refused even with slots free.
    const other = funded(7);
    const offTable = Object.keys(UPGRADE_MAP).find((id) => !other.draft.some((option) => option.id === id))!;
    expect(other.pin(offTable)).toBeNull();
  });

  it('a freed slot pins again, and the cap counts live pins only', () => {
    const session = funded();
    const [first, second, third] = session.draft;
    expect(session.pin(first!.id)).toBe(true);
    expect(session.pin(second!.id)).toBe(true);
    expect(session.pin(third?.id ?? 'multiball')).toBeNull();
    expect(session.pin(first!.id)).toBe(false);
    expect(session.pin(third?.id ?? 'multiball')).toBe(true);
  });

  it('refuses, charging nothing, when the crystals cannot cover the price', () => {
    const session = draftSession();
    session.run.crystals = PIN_COST - 1;
    const id = session.draft[0]!.id;
    expect(session.pin(id)).toBeNull();
    expect(session.pins).toEqual([]);
    expect(session.run.crystals).toBe(PIN_COST - 1);
    // Exactly the price is enough: it buys the pin and leaves nothing.
    session.run.crystals = PIN_COST;
    expect(session.pin(id)).toBe(true);
    expect(session.run.crystals).toBe(0);
  });

  it('pins are refused once the run leaves the draft', () => {
    const session = funded();
    session.choose(session.draft[0]!.id);
    expect(session.phase).toBe('playing');
    expect(session.pin(session.draft[0]?.id ?? 'multiball')).toBeNull();
  });

  it('a banned card takes its pin with it — and a card that was never pinned refunds nothing', () => {
    const pinned = funded(7);
    const [a] = pinned.draft;
    const banPrice = pinned.banCost(a!);
    const start = pinned.run.crystals;
    pinned.pin(a!.id);
    expect(pinned.ban(a!.id)).toBe(true);
    expect(pinned.pins).toEqual([]);
    // The pin is handed back (it never kept its card); the ban is paid for.
    expect(pinned.run.crystals).toBe(start - banPrice);

    // A ban on an unpinned card is the ban's price alone: no phantom refund.
    const plain = funded(9);
    const price = plain.banCost(plain.draft[0]!);
    const before = plain.run.crystals;
    expect(plain.ban(plain.draft[0]!.id)).toBe(true);
    expect(plain.run.crystals).toBe(before - price);
  });
});

describe('a reroll keeps the pinned cards', () => {
  it('holds a pinned card in its slot, still pinned, and re-deals the open slots', () => {
    const session = funded();
    const [, pinned] = session.draft;
    expect(session.pin(pinned!.id)).toBe(true);
    const cost = session.rerollCost;
    const before = session.run.crystals;
    expect(session.reroll()).toBe(true);
    // The reroll is priced as it always was; the pin was paid when it was asked for.
    expect(session.run.crystals).toBe(before - cost);
    expect(session.rerollCost).toBe(cost + 12);
    const ids = session.draft.map((def) => def.id);
    expect(ids).toHaveLength(3);
    expect(ids[1]).toBe(pinned!.id);
    expect(new Set(ids).size).toBe(3);
    expect(session.pins).toEqual([pinned!.id]);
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

  it('keeps an opening draft on its protocol’s rarity band', () => {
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

describe('a pin is paid for once it has kept its card', () => {
  it('unpinning before a reroll refunds the pin; unpinning after one does not', () => {
    const session = funded();
    const [, pinned] = session.draft;
    const start = session.run.crystals;
    session.pin(pinned!.id);
    const rerollPrice = session.rerollCost;
    expect(session.reroll()).toBe(true);
    expect(session.run.crystals).toBe(start - PIN_COST - rerollPrice);
    expect(session.pinKept).toEqual([pinned!.id]);
    expect(session.pin(pinned!.id)).toBe(false);
    // It did its work: the stay is what was paid for.
    expect(session.run.crystals).toBe(start - PIN_COST - rerollPrice);
    expect(session.pinKept).toEqual([]);
  });

  it('a pin asked for again is a new pin: it keeps nothing until a reroll keeps it', () => {
    const session = funded();
    const id = session.draft[1]!.id;
    const start = session.run.crystals;
    session.pin(id);
    const first = session.rerollCost;
    session.reroll();
    expect(session.pin(id)).toBe(false); // kept once: no refund
    expect(session.pin(id)).toBe(true); // asked for again: paid for again
    expect(session.pinKept).toEqual([]);
    const second = session.rerollCost;
    session.reroll();
    expect(session.pinKept).toEqual([id]);
    // Two stays, two pins: toggling around a reroll never gives a stay away.
    expect(session.run.crystals).toBe(start - 2 * PIN_COST - first - second);
  });

  it('the table closing refunds the pin that kept nothing, and not the one that did', () => {
    const session = funded();
    const [kept] = session.draft;
    const start = session.run.crystals;
    session.pin(kept!.id);
    const rerollPrice = session.rerollCost;
    session.reroll();
    expect(session.pin(kept!.id)).toBe(false); // kept: not refunded
    // A card the reroll dealt is pinned and then picked outright: that pin kept nothing.
    const fresh = session.draft[1]!.id;
    expect(session.pin(fresh)).toBe(true);
    expect(session.choose(fresh)).toBe(true);
    expect(session.pins).toEqual([]);
    expect(session.pinKept).toEqual([]);
    expect(session.run.crystals).toBe(start - PIN_COST - rerollPrice);
  });

  it('a skipped pick releases them the same way', () => {
    const session = funded();
    const start = session.run.crystals;
    session.pin(session.draft[0]!.id);
    expect(session.skip()).toBe(true);
    expect(session.pins).toEqual([]);
    // The opening pick was forfeited, not traded, so the only movement is the refund.
    expect(session.run.crystals).toBe(start);
  });
});

describe('a pin lives and dies with its table', () => {
  it('the pick spent, every pin is released: the next table always starts clean', () => {
    // The report this stands for: a player who pins one card per draft and each time picks
    // another. Pins used to outlive their tables and hold their slots unseen, so by the third
    // draft nothing could be pinned any more.
    for (let seed = 1; seed <= 30; seed++) {
      const session = new Session('campaign', seed, {
        starter: PROTOCOL_MAP.wildcard!,
        supplies: ['headstart'],
      });
      session.start();
      session.run.crystals = 10_000;
      // Three drafts in a row (the protocol's two opening picks and the head start's).
      for (let table = 1; table <= 3 && session.phase === 'draft'; table++) {
        expect(session.pins).toEqual([]);
        expect(session.pinKept).toEqual([]);
        const ids = session.draft.map((def) => def.id);
        expect(session.pin(ids[0]!)).toBe(true);
        expect(session.choose(ids[1]!)).toBe(true);
        expect(session.pins).toEqual([]);
        expect(session.pinKept).toEqual([]);
      }
      expect(session.phase).toBe('playing');
    }
  });

  it('a discarded level takes the pins of the cards that left the table with it', () => {
    // A card standing on exactly one prerequisite, one level of it: the level goes, the card
    // can no longer be taken, and it leaves the table.
    const pair = UPGRADES.flatMap((dep) =>
      Object.entries(dep.requires ?? {})
        .filter(
          ([pre, min]) => min === 1 && dependentsBrokenBy(pre, { [pre]: 1, [dep.id]: 1 }, 0).length === 1,
        )
        .map(([pre]) => ({ pre, dep })),
    )[0];
    expect(pair).toBeDefined();
    const { pre, dep } = pair!;
    const session = funded();
    session.run.upgrades[pre] = 1;
    session.draft = [dep, ...session.draft.filter((option) => option.id !== pre).slice(0, 2)];
    const start = session.run.crystals;
    expect(session.pin(dep.id)).toBe(true);
    expect(session.discard(pre)).toBe(true);
    expect(session.draft.some((option) => option.id === dep.id)).toBe(false);
    expect(session.pins).toEqual([]);
    expect(session.run.crystals).toBe(start);
  });
});

describe('pins ride a checkpoint', () => {
  it('restores the pins the run was carrying, kept marks and all', () => {
    const session = funded();
    const [first, second] = session.draft;
    session.pin(first!.id);
    session.pin(second!.id);
    session.reroll();
    const parsed = parseCheckpoint(session.toCheckpoint(true));
    expect(parsed?.pins).toEqual([first!.id, second!.id]);
    expect(parsed?.pinKept).toEqual([first!.id, second!.id]);
    const restored = new Session('campaign', session.run.seed, { restore: parsed! });
    expect(restored.pins).toEqual(session.pins);
    expect(restored.pinKept).toEqual(session.pinKept);
    // `start()` is what puts a resumed run back on its table, as the app's resume does.
    restored.start();
    expect(restored.phase).toBe('draft');
    // A kept pin comes back kept: dropping it refunds nothing.
    const before = restored.run.crystals;
    expect(restored.pin(first!.id)).toBe(false);
    expect(restored.run.crystals).toBe(before);
  });

  it('an unkept pin still refunds after a round trip, the paid price riding the crystals', () => {
    const session = funded();
    const paid = session.run.crystals;
    session.pin(session.draft[0]!.id);
    const parsed = parseCheckpoint(session.toCheckpoint(true));
    expect(parsed?.pinKept).toBeUndefined();
    const restored = new Session('campaign', session.run.seed, { restore: parsed! });
    restored.start();
    expect(restored.run.crystals).toBe(paid - PIN_COST);
    expect(restored.pin(session.draft[0]!.id)).toBe(false);
    expect(restored.run.crystals).toBe(paid);
  });

  it('a snapshot older than pins restores with none', () => {
    const session = funded();
    session.pin(session.draft[0]!.id);
    const data = JSON.parse(JSON.stringify(session.toCheckpoint(true)));
    const aged = parseCheckpoint({ ...data, pins: undefined });
    expect(aged?.pins).toBeUndefined();
    expect(new Session('campaign', session.run.seed, { restore: aged! }).pins).toEqual([]);
  });

  it('a pin whose card is not on the restored table is dropped, not carried', () => {
    // Snapshots from when a pin outlived its table, or one taken at a level's boundary.
    const session = funded();
    const data = JSON.parse(JSON.stringify(session.toCheckpoint(true)));
    const gone = Object.keys(UPGRADE_MAP).find((id) => !session.draft.some((option) => option.id === id))!;
    const alongside = parseCheckpoint({ ...data, pins: [...session.draft.map((def) => def.id), gone] });
    expect(new Session('campaign', session.run.seed, { restore: alongside! }).pins).toEqual(
      session.draft.map((def) => def.id),
    );
    const boundary = parseCheckpoint({ ...data, phase: 'playing', draft: [] });
    expect(new Session('campaign', session.run.seed, { restore: boundary! }).pins).toEqual([]);
  });

  it('a kept mark without its pin is not kept', () => {
    const session = funded();
    session.pin(session.draft[0]!.id);
    const data = JSON.parse(JSON.stringify(session.toCheckpoint(true)));
    const stray = parseCheckpoint({ ...data, pinKept: ['multiball', session.draft[0]!.id] });
    expect(stray?.pinKept).toEqual([session.draft[0]!.id]);
    expect(parseCheckpoint({ ...data, pinKept: ['multiball'], pins: [] })?.pinKept).toBeUndefined();
  });

  it('announces every granted toggle, the cue the checkpoint write hangs on', () => {
    // The app snapshots on this event; without it a refresh at the table resumes from the
    // snapshot the table opened with and the pins never left the page.
    const session = funded();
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
