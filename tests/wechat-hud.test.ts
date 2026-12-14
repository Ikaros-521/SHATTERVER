/**
 * The gain systems the WeChat shell was reported to lack, pinned at the shared-core level:
 * carried supplies touch the run at construction, a draft pick moves the live stats, and the
 * HUD's content hash tracks both the build strip and the buff chips (per countdown second), so
 * the overlay repaints when a capsule lands or a card is picked. The shell's start-run
 * bookkeeping (trial merge + spend, run count) needs a GL context and is verified in the
 * browser harness instead.
 */
import { describe, expect, it } from 'vitest';
import { MAX_HP_BASE } from '../src/game/config';
import { partyPicks } from '../src/game/companions';
import { addTaken, recordHit, type HitRecord } from '../src/game/damageLog';
import { SUPPLY_CRYSTALS } from '../src/game/economy/catalog';
import { Session } from '../src/game/session';
import { companionDockRects, hudSignature, shieldLogLine, statsPillRect } from '../src/wechat/hud';

/** Writes one shield loss straight into the run's log (the world's own record shape). */
function lose(
  session: Session,
  at: number,
  kind: HitRecord['kind'],
  amount: number,
  boss: string,
  move: string,
): void {
  recordHit(session.run.hits, {
    t: at,
    level: 1,
    kind,
    amount,
    hp: Math.max(0, session.run.hp - amount),
  });
  session.run.hp = Math.max(0, session.run.hp - amount);
  addTaken(session.run.takenBy, kind, amount);
  void boss;
  void move;
}

describe('gain systems (shared core, WeChat parity)', () => {
  it('carried supplies touch the run at construction: cache crystals, spare shield', () => {
    const session = new Session('endless', 12345, { supplies: ['cache', 'spare'] });
    expect(session.run.crystals).toBe(SUPPLY_CRYSTALS);
    expect(session.run.bonusHp).toBe(1);
    expect(session.run.maxHp).toBe(MAX_HP_BASE + 1);
  });

  it('a draft pick lands in the build and moves the stats (persistent upgrades are live)', () => {
    // The head-start supply holds the run in an opening draft, no level clearing needed.
    const session = new Session('endless', 777, { supplies: ['headstart'] });
    session.start();
    expect(session.phase).toBe('draft');
    const id = session.draft[0]!.id;
    const damageBefore = session.run.stats.damageMult;
    expect(session.choose(id)).toBe(true);
    expect(session.run.upgrades[id]).toBe(1);
    expect(session.phase).toBe('playing'); // the pick closed the draft; sector one is live
    // The chosen card is a real modifier: the stat block moved (whichever stat it touches).
    const sig = JSON.stringify(session.run.stats);
    const plain = new Session('endless', 777, { supplies: ['headstart'] });
    plain.start();
    plain.skip(); // a skipped opening pick also closes the draft, with no upgrade gained
    expect(sig).not.toBe(JSON.stringify(plain.run.stats));
    expect(plain.run.upgrades[id]).toBeUndefined();
    expect(session.run.stats.damageMult).toBeGreaterThanOrEqual(damageBefore);
  });

  it('hudSignature tracks the build strip and the buff chips', () => {
    const session = new Session('endless', 777, { supplies: ['headstart'] });
    session.start();
    const empty = hudSignature(session, 0);
    session.choose(session.draft[0]!.id); // closes the draft, sector one opens in intro
    expect(hudSignature(session, 0)).not.toBe(empty); // the build segment moved

    // The intro beat must pass before the level is 'playing' and buffs can land.
    session.update(1.5);
    const noBuffs = hudSignature(session, 0);
    expect(session.world.activateBuff('wide')).toBe(true);
    const withBuff = hudSignature(session, 0);
    expect(withBuff).not.toBe(noBuffs);
    // The chip's countdown ticks per whole second, so the hash follows the drain.
    const secs = Math.ceil(session.world.buffs[0]!.t);
    session.update(1.1);
    expect(Math.ceil(session.world.buffs[0]!.t)).toBeLessThan(secs);
    expect(hudSignature(session, 0)).not.toBe(withBuff);
  });

  it('hudSignature follows a wave sector from wave to wave', () => {
    const session = new Session('endless', 9, { level: 56, bot: true });
    const first = hudSignature(session, 0);
    session.update(1.5); // the launch countdown
    // Shatter the whole wall at once; the next wave opens once the clear has played out.
    for (const brick of session.world.bricks) {
      if (!brick.dead) session.world.killBrick(brick, HIT);
    }
    for (let i = 0; i < 180 && session.world.level.wave === 1; i++) session.update(1 / 60);
    expect(session.world.level.wave, 'the next wave opened').toBe(2);
    expect(hudSignature(session, 0)).not.toBe(first);
  });
});

describe('companion dock and shell extras', () => {
  it('lays one dock rect per carried companion, left to right along the bottom edge', () => {
    const session = new Session('endless', 777, {
      companions: partyPicks(['fox', 'vesper'], []),
    });
    const rects = companionDockRects(session.world, 400, 800);
    expect(rects).toHaveLength(2);
    expect(rects[0]!.x).toBeLessThan(rects[1]!.x); // party order left to right, the DOM dock's order
    for (const rect of rects) expect(rect.y).toBe(800 - 60);
    // No party, no dock.
    const plain = new Session('endless', 777, {});
    expect(companionDockRects(plain.world, 400, 800)).toHaveLength(0);
  });

  it('hudSignature folds the party, the banner and the stats card into the hash', () => {
    const carried = new Session('endless', 777, {
      companions: partyPicks(['fox'], []),
    });
    const plain = new Session('endless', 777, {});
    expect(hudSignature(carried, 0)).not.toBe(hudSignature(plain, 0));

    // The shell-owned extras move the hash without touching the world.
    const bare = hudSignature(carried, 0);
    expect(hudSignature(carried, 0, { statsOpen: true, banner: null, flash: null, arena: null })).not.toBe(
      bare,
    );
    expect(
      hudSignature(carried, 0, {
        statsOpen: false,
        banner: { title: 'T', sub: 'S', color: 1 },
        flash: null,
        arena: null,
      }),
    ).not.toBe(bare);
    // And the same extras hash the same, so the repaint stays quiet between frames.
    expect(hudSignature(carried, 0, { statsOpen: true, banner: null, flash: null, arena: null })).toBe(
      hudSignature(carried, 0, { statsOpen: true, banner: null, flash: null, arena: null }),
    );
  });

  it('buckets the cut-in phase so the slide repaints, then settles', () => {
    const carried = new Session('endless', 777, {
      companions: partyPicks(['fox'], []),
    });
    const art = { source: {} as CanvasImageSource, width: 600, height: 800 };
    const flash = (phase: number): Parameters<typeof hudSignature>[2] => ({
      statsOpen: false,
      banner: null,
      flash: { portrait: art, color: 0xff9f2e, phase },
      arena: { ax: 0, ay: 0, aw: 390, ah: 500 },
    });
    const at = (phase: number): string => hudSignature(carried, 0, flash(phase));
    expect(at(0)).not.toBe(at(0.12)); // early slide moves the bucket
    expect(at(0.05)).toBe(at(0.09)); // within one bucket the HUD stays quiet
    expect(at(0.95)).not.toBe(at(0.5)); // the fade-out moves it again
  });

  it('keeps the stats pill clear of the top glass strip', () => {
    const pill = statsPillRect(40);
    expect(pill.y).toBe(142 + 40);
    expect(pill.x).toBe(16);
  });
});

/** A plain ball hit, for tests that only need a brick to fall. */
const HIT = {
  x: 0,
  y: 0,
  power: 1,
  source: 'ball',
  ball: null,
  crit: false,
  explosion: false,
} as const;

describe('the band shield-log line', () => {
  it('draws nothing before the first loss, then the newest source plus the running total', () => {
    const session = new Session('endless', 777, { supplies: ['headstart'] });
    session.start();
    session.update(1.5); // past the intro beat
    expect(shieldLogLine(session.run)).toBeNull();
    lose(session, 1, 'bullet', 2, 'fox', 'aimed');
    const line = shieldLogLine(session.run);
    expect(line).not.toBeNull();
    expect(line!.cost).toBe(2);
    expect(line!.taken).toBe(2);
    expect(line!.label).not.toBe(''); // the loss names its source in words
  });

  it('folds same-source hits into one xN line while a different source opens a new line', () => {
    const session = new Session('endless', 777, { supplies: ['headstart'] });
    session.start();
    lose(session, 1, 'strike', 1, 'nymph', 'song');
    lose(session, 2, 'strike', 1, 'nymph', 'song'); // within the merge window: one x2 line
    const folded = shieldLogLine(session.run)!;
    expect(folded.cost).toBe(2);
    expect(folded.label).toContain('×2');
    lose(session, 10, 'breach', 3, '', '');
    const split = shieldLogLine(session.run)!;
    expect(split.cost).toBe(3); // the newest line is the breach alone
    expect(split.taken).toBe(5); // the total keeps counting across lines
  });

  it('repaints the overlay when a hit lands (the signature tracks the band line)', () => {
    const session = new Session('endless', 777, { supplies: ['headstart'] });
    session.start();
    session.update(1.5);
    const quiet = hudSignature(session, 0);
    lose(session, 1, 'bullet', 2, 'fox', 'aimed');
    expect(hudSignature(session, 0)).not.toBe(quiet);
  });
});
