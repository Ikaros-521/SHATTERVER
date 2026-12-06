import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { RNG } from '../src/core/rng';
import { discsOf, hitsPerState, stageOf } from '../src/game/character';
import {
  characterAttack,
  characterDiscsOf,
  characterFor,
  characterPhase,
  hitCharacterPart,
  startCharacterBoss,
  stepCharacterBoss,
} from '../src/game/characterBoss';
import { DANGER_Y, GRID } from '../src/game/config';
import { makeBall } from '../src/game/entities';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { computeStats } from '../src/game/upgrades/stats';
import { FOX } from '../src/game/fox';
import { World } from '../src/game/world';

/**
 * 灼华 as a fight and through the world. She is shown in pictures — one whole drawing a stage of
 * the fight — like 薇斯珀, so what is checked here above all is that her cut stands up to the
 * same tests: every region drawable, every picture leaving something to strike, and whatever is
 * left of her always finishable. Her own: every shot of hers is a wandering foxfire, and the
 * lanterns hang before they dash.
 */

const DT = 1 / 60;

type Fight = ReturnType<typeof startCharacterBoss>;

function wearOut(boss: Fight, id: string, blows = 2000): void {
  for (let i = 0; i < blows && boss.state.look[id]?.state !== 'destroyed'; i++)
    hitCharacterPart(boss, id, 100, 0, 1);
}

function makeStand(level = 10): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  return new World(run, buildLevel(level, rng), rng.fork(), { bot: true, character: true });
}

function play(world: World): void {
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  expect(world.state).toBe('playing');
}

describe('灼华 as a fight', () => {
  it('is four regions of one drawing that are all of her, each laid over with hitboxes', () => {
    expect(FOX.parts.map((part) => part.id)).toEqual(['head', 'body', 'skirt', 'tails']);
    expect(FOX.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 5);
    for (const part of FOX.parts) {
      expect(part.discs.length, part.id).toBeGreaterThan(0);
      expect(part.defense, part.id).toBeGreaterThanOrEqual(0);
      expect(part.defense, part.id).toBeLessThan(1);
      for (const disc of part.discs) expect(disc.radius, part.id).toBeGreaterThan(0);
    }
    // Whole, in her first picture, every hitbox that picture draws is swept, each under its own
    // negative key — the tails by way of their one region, whichever side of her they hang on.
    const discs = characterDiscsOf(startCharacterBoss(FOX));
    expect(discs).toHaveLength(
      FOX.parts.reduce((sum, part) => sum + part.discs.filter((disc) => disc.live!.includes(0)).length, 0),
    );
    expect(discs.length).toBeGreaterThan(60);
    expect(discs.every((disc) => disc.id !== 'side.L' && disc.id !== 'side.R')).toBe(true);
    expect(new Set(discs.map((disc) => disc.key)).size).toBe(discs.length);
    expect(discs.every((disc) => disc.key < 0)).toBe(true);
    // No shield and no core: she is worn all over.
    expect(FOX.shield).toBeNull();
    expect(FOX.core).toBeNull();
    expect(startCharacterBoss(FOX).state.shielded).toBe(false);
  });

  it('is shown in three pictures, each giving way at a share of how much of her is standing', () => {
    const until = FOX.stages!.until;
    expect(until).toHaveLength(2);
    expect(stageOf(FOX, 1)).toBe(0);
    // Each threshold is crossed from above: at exactly the share the picture has given way.
    expect(stageOf(FOX, until[0]! + 0.001)).toBe(0);
    expect(stageOf(FOX, until[0]!)).toBe(1);
    expect(stageOf(FOX, until[1]!)).toBe(2);
    expect(stageOf(FOX, 0)).toBe(2);
    // Thresholds fall, and none of them is past the first.
    expect([...until].sort((a, b) => b - a)).toEqual([...until]);
    // 绯樱 is drawn part by part: no picture of her is picked.
    expect(stageOf(FOX, 0.5)).toBe(1);
    expect(startCharacterBoss(FOX).state.stage).toBe(0);
  });

  it('changes picture as she is worn down, and the change takes time to settle', () => {
    const boss = startCharacterBoss(FOX);
    expect(boss.state.stage).toBe(0);
    expect(boss.stageMix).toBe(1);
    // Her head is 0.12 of her, her tails under a tenth and her skirt a hair over a quarter: all
    // worn off, she has come down to 0.5 — past the first picture's 0.7, and not past the
    // second's 0.4.
    wearOut(boss, 'head');
    wearOut(boss, 'tails');
    wearOut(boss, 'skirt');
    expect(boss.state.integrity).toBeCloseTo(0.5, 5);
    expect(boss.state.stage).toBe(1);
    // The new picture has only begun to come: the one before is still up.
    expect(boss.stageMix).toBe(0);
    stepCharacterBoss(boss, 0.2);
    expect(boss.stageMix).toBeCloseTo(0.2 / boss.stageFade, 5);
    for (let i = 0; i < 40; i++) stepCharacterBoss(boss, 0.05);
    expect(boss.stageMix).toBe(1);
    // A part half worn has not cost her its whole weight, and no picture changes for it.
    const next = startCharacterBoss(FOX);
    const head = FOX.parts.find((part) => part.id === 'head')!;
    for (let i = 0; i < hitsPerState(head); i++) hitCharacterPart(next, 'head', 100, 0, 1);
    expect(next.state.look.head.state).toBe('damaged_1');
    expect(next.state.stage).toBe(0);
    expect(next.stageMix).toBe(1);
  });

  it('is solid only where the picture showing draws her: a hitbox is swept in the pictures that draw it, and in no other', () => {
    const boss = startCharacterBoss(FOX);
    const swept = (stage: number, id: string): number =>
      discsOf(FOX, boss.state.look, { x: 0, y: 0 }, 0, stage).filter((disc) => disc.id === id).length;
    const drawn = (id: string, stage: number): number =>
      FOX.parts.find((part) => part.id === id)!.discs.filter((disc) => disc.live!.includes(stage)).length;
    // The cut found places that are drawn in some pictures and not in others — her left tails
    // hang out in the first picture only, her right ones in the last two.
    const pictures = FOX.parts.flatMap((part) => part.discs.map((disc) => disc.live!.length));
    expect(Math.min(...pictures)).toBeLessThan(3);
    // Every region, every picture: hit exactly as often as it is drawn there.
    for (let stage = 0; stage <= 2; stage++)
      for (const part of FOX.parts)
        expect(swept(stage, part.id), `${part.id} in picture ${stage}`).toBe(drawn(part.id, stage));
    // And every region in every picture: whatever is still standing can be struck.
    for (const part of FOX.parts)
      for (let stage = 0; stage <= 2; stage++)
        expect(drawn(part.id, stage), `${part.id} in picture ${stage}`).toBeGreaterThan(0);
  });

  it('can always be finished: whatever regions are left standing, the picture they add up to draws one of them', () => {
    // A region standing and whole that no picture showing draws would be a fight with no way on:
    // nothing left to strike, and no blow to change the picture. Her left tails are the trap this
    // guards — the cut draws them in her first picture only — and one region, the tails, covers
    // both sides of her so that they cannot be the last thing standing with nothing drawn.
    const parts = FOX.parts;
    for (let mask = 1; mask < 1 << parts.length; mask++) {
      const left = parts.filter((_, at) => mask & (1 << at));
      const stage = stageOf(
        FOX,
        left.reduce((sum, part) => sum + part.weight, 0),
      )!;
      const hittable = left.filter((part) => part.discs.some((disc) => disc.live!.includes(stage)));
      expect(hittable.length, left.map((part) => part.id).join(' + ')).toBeGreaterThan(0);
    }
  });

  it('makes her four attacks in a circle: tail volley, lanterns, tail volley, sheaf', () => {
    const boss = startCharacterBoss(FOX);
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      boss.attackCd = 0;
      seen.push(`${characterAttack(boss).kind}:${boss.attackCd}`);
    }
    expect(seen).toEqual([
      'volley:3',
      'lanterns:3',
      'volley:3',
      'fan:3',
      'volley:3',
      'lanterns:3',
      'volley:3',
      'fan:3',
    ]);
    boss.state.phase = 4;
    boss.attackAt = 0;
    boss.attackCd = 0;
    expect(characterAttack(boss)).toMatchObject({ kind: 'volley', from: ['tails'], shots: 2 });
    expect(boss.attackCd).toBe(2.4);
  });

  it('keeps her lanterns for the phases that ask for them, and her one burst for the last', () => {
    const boss = startCharacterBoss(FOX);
    // The two-wave lanterns are kept for the second phase: before it they pass her by, and the
    // round carries on — attackAt always names the one after what was thrown.
    boss.attackAt = 4;
    boss.attackCd = 0;
    expect(characterAttack(boss)).toMatchObject({ kind: 'volley', from: ['tails'] });
    expect(boss.attackAt).toBe(1);
    // From the second phase on they are due like any other.
    boss.state.phase = 2;
    boss.attackAt = 4;
    boss.attackCd = 0;
    expect(characterAttack(boss)).toMatchObject({ kind: 'lanterns', waves: 2, shots: 4 });
    // The burst is hers to throw once, the moment her last phase opens — and once spent, its
    // turn passes her by like a held one for the rest of the fight.
    boss.state.phase = 4;
    boss.attackAt = 5;
    boss.attackCd = 0;
    expect(characterAttack(boss)).toMatchObject({ kind: 'lanterns', shots: 9, phase: 4, once: true });
    boss.attackAt = 5;
    expect(characterAttack(boss)).toMatchObject({ kind: 'volley', from: ['tails'] });
    expect(boss.attackAt).toBe(1);
    // And the clock wound the same throughout: she attacked no sooner for holding back.
    expect(boss.attackCd).toBe(2.4);
  });

  it('is cut into four phases on her gauge, where her pictures change and her body still stands at the last', () => {
    const boss = startCharacterBoss(FOX);
    // Her tails are under a tenth of her, her head 0.12: both worn off she stands at 0.785 —
    // past her first phase's 0.7? No: her phases open at 0.7, 0.5 and 0.35, and 0.785 is short
    // of none of them. Her first phase still.
    wearOut(boss, 'tails');
    wearOut(boss, 'head');
    expect(boss.state.integrity).toBeCloseTo(0.785, 5);
    expect(characterPhase(boss)).toMatchObject({ phase: 1, changed: false });
    // Her skirt worn a little crosses the first: her second phase.
    while (boss.state.integrity > 0.7) hitCharacterPart(boss, 'skirt', 100, 0, 1);
    expect(characterPhase(boss)).toMatchObject({ phase: 2, changed: true });
    expect(boss.pendingLine).toBe('phase2');
    // Her skirt worn off: 0.5 standing — her third phase, where the mask comes on.
    wearOut(boss, 'skirt');
    expect(characterPhase(boss)).toMatchObject({ phase: 3, changed: true });
    expect(boss.pendingLine).toBe('phase3');
    // Her last phase opens at 0.35, while her body — half of her — is still standing: what is
    // left is a broad band the balls find without being aimed.
    while (boss.state.integrity > 0.35 && !boss.state.defeated) hitCharacterPart(boss, 'body', 100, 0, 1);
    expect(characterPhase(boss).phase).toBe(4);
    expect(boss.state.look.body.state).not.toBe('destroyed');
  });
});

describe('灼华 through the world', () => {
  it("takes the lattice boss's place on the tenth level, whole", () => {
    const world = makeStand();
    expect(world.character?.def.id).toBe('fox');
    expect(world.boss).toBeNull();
    expect(world.bricks.filter((brick) => brick.boss)).toHaveLength(0);
    expect(world.characterDiscs().length).toBeGreaterThan(40);
    expect(world.level.boss).not.toBeNull();
    // A build that cannot show her gets the lattice instead.
    const rng = new RNG(11);
    const plain = new World(createRun('campaign', 11), buildLevel(10, rng), rng.fork(), { bot: true });
    expect(plain.character).toBeNull();
    expect(plain.boss).not.toBeNull();
  });

  it('pours bricks into a row of the field, as the other bosses do', () => {
    const world = makeStand();
    play(world);
    expect(world.bricks).toHaveLength(0);
    let poured = 0;
    world.events.on('summon', (e) => (poured += e.count));
    const forge = FOX.reforge!;
    world.character!.reforgeCd = 0;
    world.update(DT);
    expect(world.bricks).toHaveLength(forge.count);
    expect(poured).toBe(forge.count);
  });

  it('pours a block that keeps four lanes of room above the danger line, however deep the field has sunk', () => {
    const world = makeStand();
    play(world);
    // A swarm boss wave holds no rebase of its own: the field sinks under her whole fight, and
    // a pour that ignores the sink lands flush with the line — an instant breach, nothing to
    // block. Her block's footing keeps a full band of field above the line, drawn at random
    // within the band above that, and the block grows upward from its footing — the more rows
    // it takes, the higher it stands, never nearer the line.
    world.fieldOffset = 400;
    world.character!.reforgeCd = 0;
    world.update(DT);
    expect(world.bricks.length).toBeGreaterThan(0);
    // The deepest the footing reaches at this sink: row 4, four lanes clear of the line.
    const deep = Math.floor(
      (DANGER_Y - 4 * GRID.pitchY - GRID.brickH - GRID.y0 - world.fieldOffset) / GRID.pitchY,
    );
    for (const brick of world.bricks) {
      expect(brick.poured).toBe(true);
      expect(brick.row).toBeGreaterThanOrEqual(deep - 2 - 2);
      expect(brick.row).toBeLessThanOrEqual(deep);
      expect(brick.y + brick.h / 2 + 4 * GRID.pitchY).toBeLessThanOrEqual(DANGER_Y);
    }
    // The step after keeps every one of them standing: no pour ever arrives as a breach.
    world.update(DT);
    expect(world.bricks.every((brick) => !brick.dead)).toBe(true);
    // And where not even the top row keeps that room, she simply pours nothing at all.
    const sunk = makeStand();
    play(sunk);
    sunk.fieldOffset = DANGER_Y - GRID.y0 + 1;
    sunk.character!.reforgeCd = 0;
    sunk.update(DT);
    expect(sunk.bricks).toHaveLength(0);
    // A field that holds — the campaign's does — pours at her own row, as she always did.
    const held = makeStand();
    play(held);
    held.character!.reforgeCd = 0;
    held.update(DT);
    expect(held.bricks.length).toBeGreaterThan(0);
    expect(held.bricks.every((brick) => brick.row === FOX.reforge!.row)).toBe(true);
  });

  it('hangs her tails out with her pictures: the left pair in her first, the right ones after', () => {
    const world = makeStand();
    play(world);
    // Her first picture draws the tails on the left of her.
    const left = world.characterDiscs().filter((each) => each.id === 'tails');
    expect(left.length).toBeGreaterThan(0);
    expect(Math.max(...left.map((each) => each.x))).toBeLessThan(360);
    // Her last picture leans away from them; what hangs out then is on the right.
    world.character!.state.stage = 2;
    const right = world.characterDiscs().filter((each) => each.id === 'tails');
    expect(right.length).toBeGreaterThan(0);
    expect(Math.min(...right.map((each) => each.x))).toBeGreaterThan(360);
    expect(right.every((each) => each.x > 360)).toBe(true);
  });

  it('opens her last stand with the burst of lanterns, and throws it once', () => {
    const world = makeStand();
    play(world);
    const boss = world.character!;
    // Steps the world `seconds` and reports the widest volley thrown meanwhile: every shot of
    // hers is a foxfire, so the count is of the frames her shots put on the field at once.
    let top = Math.max(0, ...world.bullets.map((bullet) => bullet.id));
    const widestVolley = (seconds: number): number => {
      let widest = 0;
      for (let t = 0; t < seconds * 60; t++) {
        world.update(DT);
        const fresh = world.bullets.filter((bullet) => bullet.id > top);
        for (const bullet of fresh) top = Math.max(top, bullet.id);
        widest = Math.max(widest, fresh.filter((bullet) => bullet.visual === 'foxfire').length);
      }
      return widest;
    };
    // Whole, her clock has room for her opening volley alone: two embers at a time. The sheaf
    // comes round on later turns.
    expect(widestVolley(4)).toBe(2);
    // Worn to her last phase — her body still standing — and within a second every lantern she
    // has is hung overhead at once.
    for (const id of ['skirt', 'head', 'body']) {
      while (boss.state.phase < 4 && boss.state.look[id].state !== 'destroyed') {
        hitCharacterPart(boss, id, 100, 0, 1);
        characterPhase(boss);
      }
    }
    expect(boss.state.phase).toBe(4);
    expect(boss.state.look.body.state).not.toBe('destroyed');
    expect(widestVolley(1.2)).toBe(9);
    // Spent: the rounds that follow hold at most the sheaf, and never wider than it.
    expect(widestVolley(8)).toBeLessThanOrEqual(4);
    expect(widestVolley(8)).toBeGreaterThanOrEqual(2);
    // Every shot she threw in the meanwhile was a foxfire.
    for (const bullet of world.bullets) expect(bullet.visual).toBe('foxfire');
  });

  it('is struck by a ball only where a disc is, and a struck part wears by the blow', () => {
    const world = makeStand();
    play(world);
    const boss = world.character!;
    const before = boss.state.integrity;
    // A ball through her skirt: one blow, wherever the damage of it was.
    const ball = makeBall({ x: 360, y: 500, angle: -Math.PI / 2, speed: 300, radius: 8, mult: 1 });
    const disc = world
      .characterDiscs()
      .find((each) => each.id === 'skirt' && Math.abs(each.x - 360) < 60 && Math.abs(each.y - 500) < 40);
    expect(disc).toBeTruthy();
    world.onCharacterPartHit(ball, disc!.key, 0, 5, disc!.x, disc!.y);
    expect(boss.state.integrity).toBeLessThan(before);
    // One blow, not five: her parts wear by the hits taken, not by the damage dealt.
    const skirt = FOX.parts.find((part) => part.id === 'skirt')!;
    expect(boss.wear.skirt).toBe(1);
    expect(hitsPerState(skirt)).toBeGreaterThan(0);
  });
});

describe('what 灼华 says', () => {
  it('has her name and her lines in every language, filed under the name her fight knows her by', () => {
    for (const dict of [zh, en, ja, ko]) {
      const hers = dict.characterBoss.fox;
      const hiyou = dict.characterBoss.hiyou;
      expect(Object.keys(hers).sort(), 'same kinds of thing as 绯樱').toEqual(Object.keys(hiyou).sort());
      expect(Object.keys(hers.lines).sort()).toEqual(Object.keys(hiyou.lines).sort());
      expect(hers.code).toBe('EMBER');
      for (const line of ['intro', 'phase2', 'phase3', 'phase4', 'partDown', 'defeated']) {
        expect(hers.lines[line as keyof typeof hers.lines]!.length, line).toBeGreaterThan(0);
      }
    }
  });

  it('is who the cast says stands on the tenth level', () => {
    expect(characterFor(10)).toBe(FOX);
    expect(FOX.id).toBe('fox');
  });
});

describe('灼华 fallen', () => {
  it('fights no further once every part is gone: her poured bricks go with her, her fall a boss felled', () => {
    const world = makeStand();
    play(world);
    world.hp = 20;
    const boss = world.character!;
    // She pours once while she stands, so the fallen field has something left on it.
    boss.reforgeCd = 0.01;
    for (let t = 0; t < 0.1; t += DT) world.update(DT);
    expect(world.bricks.filter((brick) => !brick.dead).length).toBeGreaterThan(0);
    // Every part torn off through the world's own strikes, as a ball or a blast would take them.
    for (let guard = 0; !boss.state.defeated && guard < 4000; guard++) {
      const discs = world.characterDiscs();
      if (discs.length === 0) break;
      world.strikeCharacterDisc(discs[0], 100, 0, 1, discs[0].x, discs[0].y);
    }
    expect(boss.state.defeated).toBe(true);
    expect(world.bosses).toBe(1);
    // What she poured goes with her — none of it is left to fall on a field she has lost.
    expect(world.bricks.filter((brick) => !brick.dead).length).toBe(0);
    // Her clocks forced due on the settling frame: nothing more is poured or thrown, and no
    // breach charges a shield for bricks already swept.
    boss.reforgeCd = 0;
    boss.attackCd = 0;
    for (let t = 0; t < 3 && world.state === 'playing'; t += DT) world.update(DT);
    expect(world.state).not.toBe('playing');
    expect(world.hp).toBe(20);
    expect(world.bullets.length).toBe(0);
  });
});

describe('灼华 slowed', () => {
  it('slows every shot of hers by the field’s share — a hard-named speed included', () => {
    const plain = makeStand();
    const rng = new RNG(11);
    const run = createRun('campaign', 11);
    Object.assign(run.upgrades, { slowfield: 2 });
    run.stats = computeStats(run.upgrades, 0);
    const slowed = new World(run, buildLevel(10, new RNG(11)), rng.fork(), {
      bot: true,
      character: true,
    });
    for (const world of [plain, slowed]) {
      play(world);
      world.character!.attackCd = 0;
      for (let t = 0; t < 1.0 && world.bullets.length === 0; t += DT) world.update(DT);
      expect(world.bullets.length).toBeGreaterThan(0);
    }
    const speed = (world: World): number =>
      Math.hypot(world.bullets[0]!.vx, world.bullets[0]!.vy);
    // Lanterns name their own pace; the field takes its share of it the same as any other shot.
    expect(slowed.live.slowField).toBeCloseTo(0.3, 5);
    expect(speed(slowed) / speed(plain)).toBeCloseTo(0.7, 2);
  });
});
