import { describe, expect, it } from 'vitest';
import { basePower, fireLasers, fireOrbital, LASER_DAMAGE } from '../src/game/combat';
import { COMBO_TIME, GRID } from '../src/game/config';
import { Session } from '../src/game/session';
import { AMPLIFIER_BUILD } from '../src/game/training';
import { AMPLIFIERS } from '../src/game/upgrades/defs';
import { dependentsBrokenBy, meetsRequires } from '../src/game/upgrades/draft';
import { laserCount } from '../src/game/upgrades/stats';
import { comboTierOf } from '../src/game/world';

function game(grants: Record<string, number>) {
  return new Session('campaign', 19, {
    starter: { id: 'test', name: '', en: '', desc: '', color: 0, crystals: 0, grants },
  });
}

function draft(grants: Record<string, number>) {
  const session = game(grants);
  session.world.state = 'cleared';
  session.update(1 / 60);
  expect(session.phase).toBe('draft');
  return session;
}

describe('amplifier research', () => {
  it('uses one regular pick, keeps the original three options and respects caps', () => {
    const s = draft({ combo: 1, laser: 1, parallel: 1 });
    expect(s.draft).toHaveLength(3);
    expect(s.draft.some((d) => AMPLIFIERS.includes(d))).toBe(false);
    expect(s.amplifiers.map((d) => d.id)).toEqual(['relay', 'widebeam', 'pulseclock']);
    expect(s.choose('parallel')).toBe(false);
    expect(s.choose('relay')).toBe(true);
    expect(s.phase).toBe('playing');
    expect(s.world.live.comboKeepPercent).toBe(40);
    expect(s.choose('widebeam')).toBe(false);
    expect(s.amplifiers).toEqual([]);
  });

  it('re-evaluates prerequisites on discard and protects only the last compatible protocol', () => {
    const s = draft({ laser: 1, orbital: 1, widebeam: 1 });
    expect(s.discard('laser')).toBe(true);
    expect(s.discard('orbital')).toBe(false);
    expect(s.discard('widebeam')).toBe(true);
    expect(s.discard('orbital')).toBe(true);
    expect(s.amplifiers).toEqual([]);
    expect(s.choose('parallel')).toBe(false);
    expect(dependentsBrokenBy('laser', { laser: 2, parallel: 1 }, 1)).toEqual([]);
    expect(draft({ thunderhead: 1 }).amplifiers.map((d) => d.id)).toEqual(['pulseclock']);
  });

  it('keeps research on reroll and resume and never bypasses an opening pick', () => {
    const intro = new Session('campaign', 19, { supplies: ['headstart'] });
    intro.grant('laser');
    intro.start();
    expect(intro.phase).toBe('draft');
    expect(intro.amplifiers).toEqual([]);
    expect(intro.choose('parallel')).toBe(false);

    const s = draft({ laser: 1 });
    const ids = s.amplifiers.map((d) => d.id);
    s.run.crystals = 1000;
    expect(s.reroll()).toBe(true);
    expect(s.amplifiers.map((d) => d.id)).toEqual(ids);
    const restored = new Session('campaign', 19, { restore: s.toCheckpoint(true)! });
    restored.start();
    expect(restored.amplifiers.map((d) => d.id)).toEqual(ids);
    expect(restored.choose('parallel')).toBe(true);
    expect(laserCount(restored.world.live)).toBe(2);
  });

  it('the training preset enables all four paths with nine picks', () => {
    expect(Object.values(AMPLIFIER_BUILD).reduce((a: number, n) => a + n, 0)).toBe(9);
    for (const def of AMPLIFIERS) expect(meetsRequires(def, AMPLIFIER_BUILD)).toBe(true);
  });
});

describe('combo relay', () => {
  it.each([
    [0, 0],
    [1, 40],
    [2, 55],
    [3, 70],
  ])('rank %i handles timeouts and shield hits', (relay, kept) => {
    const w = game({ combo: 1, relay }).world;
    w.state = 'playing';
    for (let i = 0; i < 101; i++) w.addCombo();
    w.comboTimer = 0.001;
    w.update(1 / 60);
    expect(w.combo).toBe(kept);
    expect(w.comboTimer).toBe(kept ? COMBO_TIME : 0);
    expect(w.comboTier).toBe(comboTierOf(kept));
    expect(w.comboDamageBonus).toBeCloseTo(Math.floor(kept / 10) * 0.05);
    w.damagePlayer(1);
    expect(w.combo).toBe(Math.floor((kept * kept) / 100));
    expect(w.maxCombo).toBe(101);
    w.combo = 1;
    w.comboTimer = 0.001;
    w.update(1 / 60);
    expect(w.combo).toBe(0);
    expect(w.comboTimer).toBe(0);
  });
});

describe('automatic protocols', () => {
  it('widens actual contact and light clearance, retaining a single target per laser', () => {
    const w = game({ laser: 1 }).world;
    const brick = w.bricks[0]!;
    w.bricks.splice(1);
    brick.x = w.paddle.x + brick.w / 2 + 15;
    brick.hp = 10000;
    const point = { id: 1, x: w.paddle.x + 26, y: w.paddle.y - 60, r: 5, vx: 0, vy: 0, dead: false };
    w.bullets.push(point);
    fireLasers(w);
    expect(point.dead).toBe(false);
    expect(brick.hp).toBe(10000);
    w.live.prism = true;
    w.live.beamPadding = 16;
    fireLasers(w);
    expect(point.dead).toBe(true);
    expect(10000 - brick.hp).toBeCloseTo(basePower(w) * LASER_DAMAGE);
  });

  it('the first width rank reaches the next brick column from either origin', () => {
    const w = game({ orbital: 1, widebeam: 1 }).world;
    w.bricks.splice(2);
    w.bricks.forEach((brick, i) => {
      brick.hp = 10000;
      brick.x = GRID.x0 + GRID.pitchX * i;
      brick.w = GRID.brickW;
    });
    fireOrbital(w);
    for (const brick of w.bricks) expect(brick.hp).toBeLessThan(10000);
  });

  it('adds lanes without changing damage rank or activating an absent protocol', () => {
    const w = game({ laser: 1, orbital: 1, parallel: 1, widebeam: 2 }).world;
    const brick = w.bricks[0]!;
    w.bricks.splice(1);
    brick.x = w.paddle.x;
    brick.w = 400;
    brick.hp = 10000;
    const laser: number[] = [];
    const orbital: number[] = [];
    w.events.on('laser', (e) => laser.push(e.width!));
    w.events.on('beam', (e) => orbital.push(e.width));
    const power = basePower(w);
    fireLasers(w);
    expect(laser).toEqual([37, 37]);
    expect(10000 - brick.hp).toBeCloseTo(2 * LASER_DAMAGE * power);
    fireOrbital(w);
    expect(orbital).toEqual([94, 94]);
    expect(laserCount(game({ orbital: 1, parallel: 1 }).world.live)).toBe(0);
  });

  it('accelerates all three clocks from the first activation', () => {
    function counts(rank: number) {
      const w = game({ laser: 1, orbital: 1, thunderhead: 1, pulseclock: rank }).world;
      let lasers = 0,
        beams = 0,
        strikes = 0;
      w.events.on('laser', () => lasers++);
      w.events.on('beam', () => beams++);
      w.events.on('strike', () => strikes++);
      while (w.state === 'intro') w.update(1 / 60);
      for (let i = 0; i < 120; i++) w.update(1 / 60);
      return [lasers, beams, strikes];
    }
    expect(counts(0)).toEqual([2, 0, 0]);
    expect(counts(3)).toEqual([3, 1, 1]);
  });
});
