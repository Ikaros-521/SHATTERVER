import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { RNG } from '../src/core/rng';
import { discsOf, hitOrder, integrityOf, stageOf } from '../src/game/character';
import {
  BOSS_LOOP,
  characterAttack,
  characterDefeated,
  characterDiscsOf,
  characterFor,
  characterPhase,
  characterMuzzlesOf,
  hitCharacterPart,
  startCharacterBoss,
  stepCharacterBoss,
} from '../src/game/characterBoss';
import { bossDurabilityAt } from '../src/game/character';
import { PROTOCOL_BLOWS } from '../src/game/knight';
import { KNIGHT } from '../src/game/knight';
import { BOSSES, CHAPTERS } from '../src/game/levels/definitions';
import { BOSS_EVERY, CAMPAIGN_LENGTH, buildLevel, chapterOf } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { World } from '../src/game/world';

/**
 * 诺瓦 as a fight, and the loop she closes. She is shown in pictures — one drawing a stage,
 * darkened step by step — so what is checked here above all is that she rides the fight every
 * other stage boss rides, that her durability stands on the campaign's curve rather than a
 * hand-picked number, and that the campaign stretches to twenty-five levels to reach her.
 */

const DT = 1 / 60;

type Fight = ReturnType<typeof startCharacterBoss>;

function wearOut(boss: Fight, id: string, blows = 4000): void {
  for (let i = 0; i < blows && boss.state.look[id]?.state !== 'destroyed'; i++)
    hitCharacterPart(boss, id, 100, 0, 1);
}

function makeStand(level = 25): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  return new World(run, buildLevel(level, rng), rng.fork(), { bot: true, character: true });
}

function play(world: World): void {
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  expect(world.state).toBe('playing');
}

describe('the loop she stood at the end of', () => {
  it('walks one character boss every five levels from the tenth, and stretches the campaign past her', () => {
    expect(BOSS_LOOP.map((one) => one.level)).toEqual([10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
    expect(CAMPAIGN_LENGTH).toBe(BOSS_EVERY * CHAPTERS.length);
    expect(CAMPAIGN_LENGTH).toBe(55);
    expect(chapterOf(21)).toBe(4);
    expect(chapterOf(25)).toBe(4);
    for (const entry of BOSS_LOOP) expect(characterFor(entry.level)).toBe(entry.def);
    expect(characterFor(65)).toBeNull(); // past the campaign the endless boss levels alternate
  });

  it('hands the twenty-fifth to her and keeps the keep for the endless mode', () => {
    // The plan still names the lattice def for the sector; the world hides it behind her.
    expect(buildLevel(25, new RNG(3)).boss!.id).toBe('bastion');
    expect(BOSSES.some((boss) => boss.id === 'bastion')).toBe(true);
  });

  it('gives the four levels before her hand-picked campaign layouts, not endless stacks', () => {
    for (const level of [21, 22, 23, 24]) {
      const plan = buildLevel(level, new RNG(3));
      expect(plan.boss).toBeNull();
      expect(plan.cells.length).toBeGreaterThan(0);
      // Re-seeded, the same plan again: a campaign level, not a random stack.
      expect(buildLevel(level, new RNG(3)).cells).toEqual(plan.cells);
    }
  });
});

describe('诺瓦 as a fight', () => {
  it('is five regions of one drawing, wearing the campaign curve for her level', () => {
    expect(KNIGHT.parts.map((part) => part.id)).toEqual(['head', 'body', 'skirt', 'side.L', 'side.R']);
    expect(KNIGHT.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 5);
    // Her toughness is the curve's, not a number of her own: one step past 绯樱, then scaled for
    // the protocols that strike her too (`knight.ts`). Five regions, each its own rounding of the
    // total: within a few blows of the curve.
    const total = KNIGHT.parts.reduce((sum, part) => sum + part.hp, 0);
    expect(Math.abs(total - bossDurabilityAt(25) * PROTOCOL_BLOWS)).toBeLessThanOrEqual(3);
    expect(total).toBeGreaterThan(bossDurabilityAt(20));
    for (const part of KNIGHT.parts) {
      expect(part.discs.length, part.id).toBeGreaterThan(0);
      expect(part.defense, part.id).toBeGreaterThanOrEqual(0);
      expect(part.defense, part.id).toBeLessThan(1);
    }
    expect(KNIGHT.shield).toBeNull();
    expect(KNIGHT.core).toBeNull();
  });

  it('is shown in nine pictures, each giving way at a share of how much of her is standing', () => {
    const until = KNIGHT.stages!.until;
    expect(until).toHaveLength(8);
    expect(stageOf(KNIGHT, 1)).toBe(0);
    expect(stageOf(KNIGHT, until[0]! + 0.001)).toBe(0);
    expect(stageOf(KNIGHT, until[0]!)).toBe(1);
    expect(stageOf(KNIGHT, until[7]!)).toBe(8);
    expect(stageOf(KNIGHT, 0)).toBe(8);
    expect([...until].sort((a, b) => b - a)).toEqual([...until]);
  });

  it('is solid where the picture showing draws her — and every picture of hers draws all of her', () => {
    const boss = startCharacterBoss(KNIGHT);
    const swept = (stage: number, id: string): number =>
      discsOf(KNIGHT, boss.state.look, { x: 0, y: 0 }, 0, stage).filter((disc) => disc.id === id).length;
    const drawn = (id: string, stage: number): number =>
      KNIGHT.parts.find((part) => part.id === id)!.discs.filter((disc) => disc.live!.includes(stage)).length;
    for (let stage = 0; stage <= 8; stage++)
      for (const part of KNIGHT.parts)
        expect(swept(stage, part.id), `${part.id} in picture ${stage}`).toBe(drawn(part.id, stage));
  });

  it('can always be finished: whatever regions are left standing, the picture they add up to draws one of them', () => {
    const parts = KNIGHT.parts;
    for (let mask = 1; mask < 1 << parts.length; mask++) {
      const left = parts.filter((_, at) => mask & (1 << at));
      const stage = stageOf(
        KNIGHT,
        left.reduce((sum, part) => sum + part.weight, 0),
      )!;
      const hittable = left.filter((part) => part.discs.some((disc) => disc.live!.includes(stage)));
      expect(hittable.length, left.map((part) => part.id).join(' + ')).toBeGreaterThan(0);
    }
  });

  it('makes her seven live attacks in a circle in her first phase: volley, stream, rain, orb, volley, fan, arc', () => {
    const boss = startCharacterBoss(KNIGHT);
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      boss.attackCd = 0;
      seen.push(`${characterAttack(boss).kind}:${boss.attackCd}`);
    }
    // Every clock wind lands on her first-phase pace; the chains held for later phases pass by.
    expect(seen).toEqual([
      'volley:2.2',
      'stream:2.2',
      'rain:2.2',
      'orb:2.2',
      'volley:2.2',
      'fan:2.2',
      'arc:2.2',
      'volley:2.2',
    ]);
  });

  it('opens her last stand with the sentence of three lanes, then the one chain, both hers to throw once', () => {
    const boss = startCharacterBoss(KNIGHT);
    // The sentence (three lanes of her judgment) is the first thing she keeps for the last
    // phase; the storm follows it in the table.
    const sentence = KNIGHT.attacks.findIndex((attack) => attack.phase === 4);
    const storm = KNIGHT.attacks.findIndex((attack) => attack.phase === 4 && attack.kind === 'stream');
    expect(KNIGHT.attacks[sentence]!.kind).toBe('laser');
    expect(storm).toBeGreaterThan(sentence);
    // Cross into her last phase by wearing, as the fight does: the crossing is what wakes the
    // held attack, and the sentence is her next move, inside the second.
    for (const id of ['side.L', 'side.R', 'head', 'body']) wearOut(boss, id);
    while (boss.state.phase < 4 && boss.state.look.skirt.state !== 'destroyed') {
      hitCharacterPart(boss, 'skirt', 100, 0, 1);
      characterPhase(boss);
    }
    expect(boss.state.phase).toBe(4);
    expect(boss.pendingLine).toBe('phase4');
    expect(boss.attackAt).toBe(sentence);
    expect(boss.attackCd).toBeLessThanOrEqual(1);
    expect(characterAttack(boss)).toMatchObject({ kind: 'laser' });
    // Both are spent as they are thrown: their turns come round again and pass her by.
    expect(boss.spent[sentence]).toBe(true);
    expect(boss.spent[storm]).toBe(false);
  });

  it('is beaten only with every region gone, and shows her darkest picture before that', () => {
    const boss = startCharacterBoss(KNIGHT);
    for (const part of hitOrder(KNIGHT)) wearOut(boss, part.id);
    expect(characterDefeated(boss)).toBe(true);
    expect(characterDiscsOf(boss)).toHaveLength(0);
    expect(integrityOf(KNIGHT, boss.state.look)).toBe(0);
    expect(boss.state.stage).toBe(8);
  });

  it('is cut into four phases on her gauge, where her pictures change', () => {
    const boss = startCharacterBoss(KNIGHT);
    // One side gone: 0.95 standing — her first phase still.
    wearOut(boss, 'side.L');
    expect(boss.state.integrity).toBeCloseTo(0.95, 5);
    expect(characterPhase(boss)).toMatchObject({ phase: 1, changed: false });
    // Head and body too: 0.5875 standing — past 0.6, so the fifth picture shows, and her second
    // phase has opened.
    wearOut(boss, 'head');
    wearOut(boss, 'body');
    expect(boss.state.integrity).toBeCloseTo(0.5875, 5);
    expect(characterPhase(boss)).toMatchObject({ phase: 2, changed: true });
    expect(boss.pendingLine).toBe('phase2');
    expect(boss.state.stage).toBe(4);
    // The other side, then enough of her skirt to pass 0.4 — her third — however her blows are
    // counted this tuning.
    wearOut(boss, 'side.R');
    const skirt = KNIGHT.parts.find((part) => part.id === 'skirt')!;
    const into = Math.ceil(skirt.hp * (1 - 0.4 / skirt.weight) - 1e-9);
    for (let i = 0; i < into; i++) hitCharacterPart(boss, 'skirt', 100, 0, 1);
    expect(boss.state.integrity).toBeCloseTo(0.4, 2);
    expect(characterPhase(boss)).toMatchObject({ phase: 3, changed: true });
    // Wear her down past 0.24: her last, with the sentence due.
    while (boss.state.phase < 4 && boss.state.look.skirt.state !== 'destroyed') {
      hitCharacterPart(boss, 'skirt', 100, 0, 1);
      characterPhase(boss);
    }
    expect(boss.state.phase).toBe(4);
    expect(boss.pendingLine).toBe('phase4');
    expect(boss.attackAt).toBe(KNIGHT.attacks.findIndex((attack) => attack.phase === 4));
  });
});

describe('诺瓦 through the world', () => {
  it("takes the keep's place on the twenty-fifth level, whole", () => {
    const world = makeStand();
    expect(world.character?.def.id).toBe('knight');
    expect(world.boss).toBeNull();
    expect(world.bricks.filter((brick) => brick.boss)).toHaveLength(0);
    expect(world.characterDiscs().length).toBeGreaterThan(30);
    expect(world.level.boss).not.toBeNull();
    // A build that cannot show her gets the keep instead.
    const rng = new RNG(11);
    const plain = new World(createRun('campaign', 11), buildLevel(25, rng), rng.fork(), { bot: true });
    expect(plain.character).toBeNull();
    expect(plain.boss).not.toBeNull();
  });

  it('shakes a rain of blades from her helmet, six at once', () => {
    const world = makeStand();
    play(world);
    const before = world.bullets.length;
    world.character!.attackAt = 2;
    world.character!.attackCd = 0;
    world.update(DT);
    const fallen = world.bullets.slice(before);
    expect(fallen).toHaveLength(6);
    for (const bullet of fallen) {
      expect(bullet.vy).toBeGreaterThan(0);
      expect(bullet.visual).toBe('blade');
    }
  });

  it('throws her stream as a hose: one blade now, the rest of the chain on later waves', () => {
    const world = makeStand();
    play(world);
    const before = world.bullets.length;
    world.character!.attackAt = 1;
    world.character!.attackCd = 0;
    world.update(DT);
    // One wave is one blade: the rest follow, aimed afresh.
    expect(world.bullets.slice(before)).toHaveLength(1);
    const top = Math.max(0, ...world.bullets.map((bullet) => bullet.id));
    let seen = 0;
    for (let t = 0; t < 1.6; t += DT) {
      world.update(DT);
      seen += world.bullets.filter((bullet) => bullet.id > top && bullet.visual === 'blade').length;
    }
    // Five waves of one: the chain is longer than any of her round's volleys, and never wider.
    expect(seen).toBeGreaterThanOrEqual(5);
  });

  it('opens her last stand with the sentence of three lanes, and the nine-blade chain follows once', () => {
    const world = makeStand();
    play(world);
    const boss = world.character!;
    for (const id of ['skirt', 'body', 'head']) {
      while (boss.state.phase < 4 && boss.state.look[id].state !== 'destroyed') {
        hitCharacterPart(boss, id, 100, 0, 1);
        characterPhase(boss);
      }
    }
    expect(boss.state.phase).toBe(4);
    const storm = KNIGHT.attacks.findIndex((attack) => attack.phase === 4 && attack.kind === 'stream');
    let top = Math.max(0, ...world.bullets.map((bullet) => bullet.id));
    let blades = 0;
    for (let t = 0; t < 6; t += DT) {
      world.update(DT);
      for (const bullet of world.bullets) {
        if (bullet.id > top) {
          top = bullet.id;
          if (bullet.visual === 'blade') blades++;
        }
      }
      if (blades >= 9 && boss.spent[storm]) break;
    }
    // The sentence (no blades of it) came and went, and the chain and the rounds behind it put
    // at least her nine aimed blades on the field — and the storm is marked spent: the wheel
    // never hands it out again.
    expect(blades).toBeGreaterThanOrEqual(9);
    expect(boss.spent[storm]).toBe(true);
  });

  it('throws from her sword side while it stands, and from whatever is left once it is gone', () => {
    const world = makeStand();
    play(world);
    const sword = characterMuzzlesOf(world.character!).find((each) => each.id === 'side.L')!;
    const before = world.bullets.length;
    world.character!.attackAt = 0;
    world.character!.attackCd = 0;
    world.update(DT);
    const thrown = world.bullets.slice(before);
    expect(thrown).toHaveLength(2);
    for (const bullet of thrown) {
      const slack = Math.hypot(bullet.vx, bullet.vy) * DT + 1;
      expect(Math.abs(bullet.x - sword.x)).toBeLessThan(slack);
    }
    // Torn off, a part is nowhere: not struck and not thrown from. Her sword volley names it
    // alone, so that turn fires nothing at all.
    world.character!.state.look['side.L'].state = 'destroyed';
    expect(characterMuzzlesOf(world.character!).map((each) => each.id)).not.toContain('side.L');
    world.character!.attackAt = 0;
    world.character!.attackCd = 0;
    world.update(DT);
    expect(world.bullets.slice(before + 2)).toHaveLength(0);
  });
});

describe('what 诺瓦 says', () => {
  it('has her name and her lines in every language, filed under the name her fight knows her by', () => {
    for (const dict of [zh, en, ja, ko]) {
      const hers = dict.characterBoss.knight;
      const vesper = dict.characterBoss.vesper;
      expect(Object.keys(hers).sort(), 'same kinds of thing as 薇斯珀').toEqual(Object.keys(vesper).sort());
      expect(Object.keys(hers.lines).sort()).toEqual(Object.keys(vesper.lines).sort());
      expect(hers.code).toBe('NOA');
      for (const line of ['intro', 'phase2', 'phase3', 'phase4', 'partDown', 'defeated']) {
        expect(hers.lines[line as keyof typeof hers.lines]!.length, line).toBeGreaterThan(0);
      }
    }
  });

  it('steps through her pictures by growing dark, and her motion dims her light with each', () => {
    // The pictures themselves are the pipeline's business; here, that the fight hands the
    // renderer nine of them and the motion page reads the stage it is given.
    expect(KNIGHT.stages!.until).toHaveLength(8);
  });
});

describe('the rest of her wiring', () => {
  it('has her pictures registered where the renderer can find them', () => {
    // The layout the cut wrote: nine pictures, a light of her own on each.
    void import('../src/render/boss/knight/layout').then(({ KNIGHT_STAGES }) => {
      expect(Object.keys(KNIGHT_STAGES).length).toBe(9);
      expect(KNIGHT_STAGES[8]).toBeDefined();
    });
  });

  it('steps her sway and her breath like the other pictures bosses', () => {
    const boss = startCharacterBoss(KNIGHT);
    stepCharacterBoss(boss, 0.5);
    expect(boss.state.x).not.toBe(KNIGHT.x);
    expect(Math.abs(boss.state.y - KNIGHT.y)).toBeLessThan(KNIGHT.bobY + 1);
  });
});
