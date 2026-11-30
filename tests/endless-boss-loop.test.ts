import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { bossDurabilityAt, stretchedHits } from '../src/game/character';
import { characterFor, hitCharacterPart, startCharacterBoss } from '../src/game/characterBoss';
import { FLORE } from '../src/game/flore';
import { FOX } from '../src/game/fox';
import { HIYOU } from '../src/game/hiyou';
import { IKAROS } from '../src/game/ikaros';
import { KNIGHT } from '../src/game/knight';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { VESPER } from '../src/game/vesper';
import { World } from '../src/game/world';

/**
 * The boss loop past the campaign: the endless boss levels alternate, hers and the lattice's,
 * and the six of them cycle through hers in the order a first run meets them — met taller by
 * the durability curve every fifth level, never redrawn.
 */

type Fight = ReturnType<typeof startCharacterBoss>;

/** Blows it takes to tear the part off, by the fight's own accounting. */
function blowsToTear(boss: Fight, id: Fight['def']['parts'][number]['id']): number {
  let n = 0;
  while (boss.state.look[id]?.state !== 'destroyed' && n < 100000) {
    hitCharacterPart(boss, id, 100, 0, 1);
    n++;
  }
  return n;
}

describe('the loop past the campaign', () => {
  it('hands every other endless boss level to the six in turn and keeps the lattice between', () => {
    expect(characterFor(35)).toBe(IKAROS); // her own level: the campaign's last
    expect(characterFor(40)).toBe(FOX);
    expect(characterFor(45)).toBeNull(); // the lattice's rung
    expect(characterFor(50)).toBe(VESPER);
    expect(characterFor(55)).toBeNull();
    expect(characterFor(60)).toBe(HIYOU);
    expect(characterFor(65)).toBeNull();
    expect(characterFor(70)).toBe(KNIGHT);
    expect(characterFor(75)).toBeNull();
    expect(characterFor(80)).toBe(FLORE);
    expect(characterFor(85)).toBeNull();
    expect(characterFor(90)).toBe(IKAROS);
    expect(characterFor(95)).toBeNull();
    // And the cycle comes round, one of hers every twelve levels.
    expect(characterFor(100)).toBe(FOX);
    expect(characterFor(110)).toBe(VESPER);
    expect(characterFor(120)).toBe(HIYOU);
    expect(characterFor(130)).toBe(KNIGHT);
    expect(characterFor(140)).toBe(FLORE);
    expect(characterFor(150)).toBe(IKAROS);
  });

  it('leaves the campaign as it was: her own level, the first sector to the lattice, nothing between bosses', () => {
    expect(characterFor(5)).toBeNull();
    expect(characterFor(10)).toBe(FOX);
    expect(characterFor(15)).toBe(VESPER);
    expect(characterFor(20)).toBe(HIYOU);
    expect(characterFor(25)).toBe(KNIGHT);
    expect(characterFor(30)).toBe(FLORE);
    expect(characterFor(35)).toBe(IKAROS);
    expect(characterFor(7)).toBeNull();
    expect(characterFor(27)).toBeNull();
  });

  it('keeps the lattice def on her endless level all the same: the plan still names it', () => {
    expect(buildLevel(35, new RNG(3)).boss).not.toBeNull();
    expect(buildLevel(40, new RNG(3)).boss).not.toBeNull();
  });

  it('stands taller in the endless mode by the durability curve, and exactly as tall at home', () => {
    expect(startCharacterBoss(FOX, 10).stretch).toBe(1);
    expect(startCharacterBoss(VESPER, 15).stretch).toBe(1);
    expect(startCharacterBoss(KNIGHT, 25).stretch).toBe(1);
    expect(startCharacterBoss(FLORE, 30).stretch).toBe(1);
    expect(startCharacterBoss(IKAROS, 35).stretch).toBe(1);
    expect(startCharacterBoss(FOX, 40).stretch).toBe(bossDurabilityAt(40) / bossDurabilityAt(10));
    expect(startCharacterBoss(KNIGHT, 70).stretch).toBe(bossDurabilityAt(70) / bossDurabilityAt(25));
  });

  it('asks the stretched blows of her, not new shares: the same three states, more blows a state', () => {
    const head = FOX.parts.find((part) => part.id === 'head')!;
    const home = startCharacterBoss(FOX, 10);
    const deep = startCharacterBoss(FOX, 30);
    expect(stretchedHits(head, deep.stretch)).toBeGreaterThan(stretchedHits(head, home.stretch));
    expect(blowsToTear(home, 'head')).toBe(stretchedHits(head, home.stretch) * 3);
    expect(blowsToTear(deep, 'head')).toBe(stretchedHits(head, deep.stretch) * 3);
    // The gauge drains with the wear, stretched the same way — never below zero, never past the parts.
    expect(deep.state.integrity).toBeGreaterThan(0);
    expect(deep.state.integrity).toBeLessThan(1);
  });

  it('takes her place through the world on her home level, the lattice hidden behind her', () => {
    const rng = new RNG(11);
    const world = new World(createRun('endless', 11), buildLevel(30, rng), rng.fork(), {
      bot: true,
      character: true,
    });
    expect(world.character?.def.id).toBe('flore');
    expect(world.boss).toBeNull();
    expect(world.bricks.filter((brick) => brick.boss)).toHaveLength(0);
    expect(world.level.boss).not.toBeNull();
    // Her rung between: the forty-fifth stays the lattice's.
    const rng2 = new RNG(11);
    const lattice = new World(createRun('endless', 11), buildLevel(45, rng2), rng2.fork(), {
      bot: true,
      character: true,
    });
    expect(lattice.character).toBeNull();
    expect(lattice.boss).not.toBeNull();
    expect(lattice.bricks.filter((brick) => brick.boss)).not.toHaveLength(0);
  });
});
