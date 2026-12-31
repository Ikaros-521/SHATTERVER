import { expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { sensible } from './sim';
import { supplyMenu } from '../src/ui/supplyMenu';
import { Session } from '../src/game/session';
import { parseCheckpoint } from '../src/game/checkpoint';
import { basePower } from '../src/game/combat';
import { blowsLeft, characterPartStands } from '../src/game/characterBoss';

function play(level = 1, characterBoss = false, swarm = false) {
  const session = new Session(swarm ? 'swarm' : 'campaign', 42, { level, characterBoss });
  session.world.state = 'playing';
  session.run.crystals = 100000;
  return session;
}

it('charges only for a useful repair and locks all options together', () => {
  const s = play();
  expect(s.supplyPrices).toEqual({ repair: 30, boost: 24, stop: 36, pulse: 48 });
  expect(s.exchangeSupply('repair')).toBe(false);
  s.world.hp--;
  s.run.crystals = 29;
  expect(s.exchangeSupply('repair')).toBe(false);
  expect(s.run.crystals).toBe(29);
  s.run.crystals = 60;
  expect(s.exchangeSupply('repair')).toBe(true);
  expect(s.world.hp).toBe(s.world.maxHp);
  expect(s.exchangeSupply('boost')).toBe(false);
  expect(s.run.crystals).toBe(30);
  expect(s.supplyWait).toBe(2);
  expect(parseCheckpoint(s.toCheckpoint(true))?.run.nextSupply).toBe(3);
});

it('charges exactly 50 crystals for one shield at level five', () => {
  const s = play(5);
  s.world.hp--;
  s.run.crystals = 50;
  expect(s.supplyPrices).toEqual({ repair: 50, boost: 40, stop: 60, pulse: 80 });
  expect(s.exchangeSupply('repair')).toBe(true);
  expect(s.run.crystals).toBe(0);
});

it('can fund a boost and retain a reroll from ordinary drops by the first boss', () => {
  const s = new Session('campaign', 1, { bot: true, characterBoss: true });
  const rng = new RNG(1 ^ 0x5eed);
  s.events.on('draft', () => {
    const pick = sensible(s.draft, s.run.upgrades, rng);
    if (pick) s.choose(pick.id);
    else s.skip();
  });
  s.start();
  for (let i = 0; i < 60 * 300 && s.run.level <= 5 && s.phase === 'playing'; i++) {
    s.update(1 / 60);
    if (s.run.crystals >= s.supplyPrices.boost + s.rerollCost && s.exchangeSupply('boost')) {
      expect(s.run.crystals).toBeGreaterThanOrEqual(s.rerollCost);
      expect(s.world.supplyBoost).toBe(6);
      return;
    }
  }
  throw new Error('The opening levels never financed one boost plus a reroll');
});

it('uses wave spacing in a continuous feed', () => {
  const s = play(1, false, true);
  expect(s.supplyPrices).toEqual({ repair: 40, boost: 32, stop: 48, pulse: 64 });
  expect(s.exchangeSupply('stop')).toBe(true);
  expect(s.supplyWait).toBe(5);
  s.world.streamWave += 5;
  expect(s.supplyWait).toBe(0);
});

it('boost expires without changing permanent stats', () => {
  const s = play();
  const w = s.world;
  const power = basePower(w);
  expect(s.exchangeSupply('boost')).toBe(true);
  expect(basePower(w)).toBeCloseTo(power * 1.25);
  for (let i = 0; i < 361; i++) w.update(1 / 60);
  expect(basePower(w)).toBe(power);
});

it('stops descent without granting double power', () => {
  const s = play();
  const w = s.world;
  const power = basePower(w);
  const offset = w.fieldOffset;
  expect(s.exchangeSupply('stop')).toBe(true);
  expect(basePower(w)).toBe(power);
  for (let i = 0; i < 119; i++) w.update(1 / 60);
  expect(w.fieldOffset).toBe(offset);
  for (let i = 0; i < 5; i++) w.update(1 / 60);
  expect(w.fieldOffset).toBeGreaterThan(offset);
});

it('clears without drops, score or break triggers', () => {
  const s = play();
  expect(s.exchangeSupply('pulse')).toBe(true);
  s.world.update(1 / 60);
  expect(s.world.state).toBe('clearing');
  expect(s.world.killed).toBe(0);
  expect(s.world.pickups.length).toBe(0);
  expect(s.run.score).toBe(0);
});

it('scales lattice durability instead of clearing the boss', () => {
  const s = play(5);
  const hp = s.world.boss!.hp;
  expect(s.exchangeSupply('pulse')).toBe(true);
  expect(s.world.boss!.hp).toBeCloseTo(hp * 0.88);
});

it('respects protected parts and scales remaining wear', () => {
  const s = play(10, true);
  expect(s.supplyPrices.pulse).toBe(160);
  const boss = s.world.character!;
  const expected = boss.def.parts.map(
    ({ id }) => blowsLeft(boss, id) * (characterPartStands(boss, id) ? 0.88 : 1),
  );
  expect(s.exchangeSupply('pulse')).toBe(true);
  boss.def.parts.forEach(({ id }, i) => expect(blowsLeft(boss, id)).toBeCloseTo(expected[i]!));
});

it.each([
  [100, { repair: 1450, boost: 1160, stop: 1740, pulse: 2320 }],
  [200, { repair: 3450, boost: 2760, stop: 4140, pulse: 5520 }],
  [500, { repair: 9450, boost: 7560, stop: 11340, pulse: 15120 }],
] as const)('quotes and charges the full endless price at level %i', (level, prices) => {
  const s = new Session('endless', 42, { level, characterBoss: true });
  s.world.state = 'playing';
  s.world.hp--;
  expect(s.supplyPrices).toEqual(prices);
  s.run.crystals = prices.repair - 1;
  const short = supplyMenu(s).items[0]!;
  expect(short.disabled).toBe(true);
  expect(short.detail).toContain('1');
  expect(short.exchange()).toBe(false);
  s.run.crystals += 124;
  const ready = supplyMenu(s).items[0]!;
  expect(ready.cost).toBe('◆ ' + prices.repair);
  expect(ready.detail).toContain('123');
  expect(ready.exchange()).toBe(true);
  expect(s.run.crystals).toBe(123);
  expect(ready.exchange()).toBe(false);
  expect(s.run.nextSupply).toBe(level + 2);
  expect(supplyMenu(s).items[0]!.detail).toBeUndefined();
});

function clearedDraft(level: number) {
  const s = new Session('endless', 8, { level, characterBoss: true });
  s.run.crystals = 500000;
  s.world.hp--;
  s.world.state = 'cleared';
  s.update(0);
  expect(s.phase).toBe('draft');
  return s;
}

function launch(s: Session) {
  for (let i = 0; i < 65; i++) s.update(1 / 60);
}

it('reserves a boss pulse through multiple picks and a restored draft', () => {
  const s = clearedDraft(99);
  const cards = s.draft.map((card) => card.id);
  const balance = s.run.crystals;
  const offer = supplyMenu(s).items[3]!;
  expect(s.supplyBoss).toBe(true);
  expect(offer.exchange()).toBe(true);
  expect(s.run.crystals).toBe(balance - 2320);
  expect(s.draft.map((card) => card.id)).toEqual(cards);
  expect(s.skip()).toBe(true);
  expect(s.phase).toBe('draft');
  expect(s.exchangeSupply('boost')).toBe(false);
  const cp = parseCheckpoint(s.toCheckpoint(true))!;
  const resumed = new Session('endless', 8, { restore: cp, characterBoss: true });
  resumed.start();
  expect(resumed.run.queuedSupply).toBe('pulse');
  expect(resumed.skip()).toBe(true);
  expect(resumed.run.level).toBe(100);
  expect(resumed.supplyWait).toBe(2);
  const integrity = () => resumed.world.character?.state.integrity ?? resumed.world.boss!.hp;
  const before = integrity();
  launch(resumed);
  expect(integrity()).toBeLessThan(before);
  expect(integrity()).toBeGreaterThan(0);
  expect(resumed.run.queuedSupply).toBeNull();
});

it('repairs the run on the table and carries the shield into play', () => {
  const s = clearedDraft(1);
  expect(s.exchangeSupply('repair')).toBe(true);
  expect(s.run.hp).toBe(s.run.maxHp);
  expect(s.choose(s.draft[0]!.id)).toBe(true);
  expect(s.world.hp).toBe(s.world.maxHp);
});

it.each(['boost', 'stop', 'pulse'] as const)('activates a reserved %s only after launch', (item) => {
  const s = clearedDraft(1);
  expect(s.exchangeSupply(item)).toBe(true);
  expect(s.skip()).toBe(true);
  expect(s.world.supplyStop + s.world.supplyBoost).toBe(0);
  expect(s.world.brickCount()).toBeGreaterThan(0);
  launch(s);
  if (item === 'pulse') expect(s.world.state).toBe('clearing');
  if (item === 'boost') expect(s.world.supplyBoost).toBeGreaterThan(5.8);
  if (item === 'stop') expect(s.world.supplyStop).toBeGreaterThan(1.8);
  expect(s.run.queuedSupply).toBeNull();
});

it('uses the opening level for a head start and resumes the current wave for swarm', () => {
  for (const mode of ['campaign', 'swarm'] as const) {
    const s = new Session(mode, 8, { supplies: ['headstart'] });
    s.run.crystals = 10000;
    s.start();
    expect(s.phase).toBe('draft');
    expect(s.supplyLevel).toBe(1);
    expect(s.exchangeSupply('stop')).toBe(true);
    s.skip();
    launch(s);
    expect(s.world.supplyStop).toBeGreaterThan(1.8);
    expect(s.supplyWait).toBe(mode === 'swarm' ? 5 : 2);
  }
});
