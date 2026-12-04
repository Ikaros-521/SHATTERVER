import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { RNG } from '../src/core/rng';
import { bossDurabilityAt, integrityOf, stageOf } from '../src/game/character';
import {
  characterDiscsOf,
  characterFor,
  characterPhase,
  startCharacterBoss,
} from '../src/game/characterBoss';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { ASTRAEA, PROTOCOL_BLOWS } from '../src/game/astraea';
import { World } from '../src/game/world';

/**
 * 阿斯特蕾亚 as a fight and through the world. She is shown in pictures like 薇斯珀 and 苏棠,
 * so what is checked here above all is that her cut stands up to the same tests — and to hers:
 * her shield is a part of her, laid over the body it covers, live only while the first three
 * pictures show it, and torn off her by the fight itself the moment her third phase opens,
 * whether anybody broke it or not. Where it hung, the body behind it stays strikeable: no hole
 * where the shield was. Her copy keeps the platform's vocabulary (AGENTS.md §2.7) — hers are a
 * found-order half-remembered and a meal at the end, and nothing in them reads as anything else.
 */

const DT = 1 / 60;

function makeStand(level = 45): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  return new World(run, buildLevel(level, rng), rng.fork(), { bot: true, character: true });
}

function play(world: World): void {
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  expect(world.state).toBe('playing');
}

/** Every line the four locales hold for her: persona dialogue only — the skill cries are proper nouns, checked apart below. */
const LINES = (): string[] => {
  const tables = [zh, en, ja, ko].map((table) => table.characterBoss.astraea);
  return tables.flatMap((plate) => [
    plate.name,
    plate.title,
    plate.armor,
    plate.shieldUp,
    ...Object.entries(plate.lines)
      .filter(([moment]) => !moment.startsWith('skill'))
      .map(([, line]) => line),
  ]);
};

/** The name she calls her great move, as each locale says it: commissioned word for word (2026-12-02). */
const CRIES = (): string[] =>
  [zh, en, ja, ko].map((table) => table.characterBoss.astraea.lines.skillPlunge ?? '');

describe('阿斯特蕾亚 as a fight', () => {
  it('is four regions of one drawing — the shield laid over the body, not carved out of it', () => {
    expect(ASTRAEA.parts.map((part) => part.id)).toEqual(['aegis', 'head', 'body', 'skirt']);
    expect(ASTRAEA.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 5);
    for (const part of ASTRAEA.parts) {
      expect(part.discs.length, part.id).toBeGreaterThan(0);
      expect(part.defense, part.id).toBeGreaterThanOrEqual(0);
      expect(part.defense, part.id).toBeLessThan(1);
      for (const disc of part.discs) expect(disc.radius, part.id).toBeGreaterThan(0);
    }
    // The shield's discs sit out to her right and only the first three pictures draw them;
    // they reach further than the discs under them, so the shield meets the ball first.
    const aegis = ASTRAEA.parts.find((part) => part.id === 'aegis')!;
    expect(aegis.discs.length).toBeGreaterThanOrEqual(4);
    expect(aegis.discs.every((disc) => disc.fx > 0)).toBe(true);
    expect(aegis.discs.every((disc) => disc.live!.every((stage) => stage < 3))).toBe(true);
    const under = [
      ...ASTRAEA.parts.find((part) => part.id === 'head')!.discs,
      ...ASTRAEA.parts.find((part) => part.id === 'body')!.discs,
    ];
    for (const disc of aegis.discs) {
      const behind = under.find((one) => one.fx === disc.fx && one.fy === disc.fy);
      expect(behind, `the body behind the shield at ${disc.fx},${disc.fy}`).toBeTruthy();
      expect(disc.radius).toBeGreaterThan(behind!.radius);
    }
    // No core for the shield to guard: a blow anywhere on her counts.
    expect(ASTRAEA.core).toBeNull();
    expect(ASTRAEA.shield).toBe('aegis');
    expect(startCharacterBoss(ASTRAEA).state.shielded).toBe(true);
    // Whole, in her first picture, every hitbox that picture draws is swept, each under its own
    // negative key.
    const discs = characterDiscsOf(startCharacterBoss(ASTRAEA));
    expect(discs).toHaveLength(
      ASTRAEA.parts.reduce(
        (sum, part) => sum + part.discs.filter((disc) => disc.live!.includes(0)).length,
        0,
      ),
    );
    expect(discs.length).toBeGreaterThan(20);
    expect(new Set(discs.map((disc) => disc.key)).size).toBe(discs.length);
    expect(discs.every((disc) => disc.key < 0)).toBe(true);
  });

  it('stands on the loop\u2019s durability curve, one step past the cloud course', () => {
    const total = ASTRAEA.parts.reduce((sum, part) => sum + part.hp, 0);
    const curve = bossDurabilityAt(45);
    expect(curve).toBe(1368);
    const marked = Math.round(curve * PROTOCOL_BLOWS);
    expect(total).toBeGreaterThanOrEqual(marked - 4);
    expect(total).toBeLessThanOrEqual(marked);
    // The shield asks for more than twice the blows its share of the gauge is worth: breaking it
    // by hand is the long way round her third phase.
    const aegis = ASTRAEA.parts.find((part) => part.id === 'aegis')!;
    expect(aegis.hp / total).toBeGreaterThan(2 * aegis.weight);
  });

  it('is shown in six pictures, the shield gone from the fourth — the one her third phase opens on', () => {
    const until = ASTRAEA.stages!.until;
    expect(until).toHaveLength(5);
    expect(stageOf(ASTRAEA, 1)).toBe(0);
    for (const [at, share] of until.entries()) {
      expect(stageOf(ASTRAEA, share + 1e-3), `stage past ${share}`).toBe(at);
      expect(stageOf(ASTRAEA, share - 1e-3), `stage at ${share}`).toBe(at + 1);
    }
    expect(stageOf(ASTRAEA, 0)).toBe(5);
    // Her phases fall on picture changes — the third on the shield leaving the frame — and her
    // last opens while she is still on the kneel, before the rice ball.
    expect(ASTRAEA.phases![1]).toBe(until[2]!);
    expect(ASTRAEA.phases![2]).toBeGreaterThan(until[4]!);
    expect(characterPhase(startCharacterBoss(ASTRAEA)).phase).toBe(1);
  });

  it('keeps every standing region strikeable on every picture: the fight is always finishable', () => {
    const regions = ASTRAEA.parts.map((part) => part.id);
    for (let mask = 1; mask < 1 << regions.length; mask++) {
      let standing = regions.filter((_, at) => (mask >> at) & 1);
      // The shield cannot be what is left standing below her third phase's cut: the fight tears
      // it off the moment she comes down to it, so a subset that says otherwise is not one the
      // fight can be in. Drop it, as the fight would, and read the picture the rest calls for.
      const gross = ASTRAEA.parts
        .filter((part) => standing.includes(part.id))
        .reduce((sum, part) => sum + part.weight, 0);
      if (standing.includes('aegis') && gross <= ASTRAEA.phases![1])
        standing = standing.filter((id) => id !== 'aegis');
      if (standing.length === 0) continue;
      const integrity = ASTRAEA.parts
        .filter((part) => standing.includes(part.id))
        .reduce((sum, part) => sum + part.weight, 0);
      const stage = stageOf(ASTRAEA, integrity)!;
      for (const id of standing) {
        const part = ASTRAEA.parts.find((one) => one.id === id)!;
        const live = part.discs.filter((disc) => disc.live!.includes(stage));
        expect(live.length > 0, `${id} strikeable on picture ${stage} with ${standing.join(',')}`).toBe(true);
      }
    }
  });

  it('tears the shield off her when her third phase opens, nobody lifting a hand to break it', () => {
    const boss = startCharacterBoss(ASTRAEA);
    // Wear her skirt and her face down — the long way a player who left the shield alone would
    // go — and what is left of her (the shield, her body) is three eighths: her third phase.
    boss.state.look.skirt!.state = 'destroyed';
    boss.state.look.head!.state = 'destroyed';
    // The world keeps her gauge in step with her parts as the blows land (`settle`); by hand the
    // same read is taken the same way.
    boss.state.integrity = integrityOf(ASTRAEA, boss.state.look);
    const { changed, fell } = characterPhase(boss);
    expect(changed).toBe(true);
    expect(fell).toBe('aegis');
    expect(boss.state.look.aegis!.state).toBe('destroyed');
    expect(boss.state.shielded).toBe(false);
    expect(boss.state.phase).toBe(3);
  });

  it('stands where the loop put her, on the campaign\u2019s last sector', () => {
    expect(characterFor(45)).toBe(ASTRAEA);
    expect(characterFor(44)).toBeNull();
    const world = makeStand(45);
    play(world);
    expect(world.character?.def.id).toBe('astraea');
    expect(world.boss).toBeNull();
    // The plan still names the lattice boss the Toy fallback would have met.
    expect(world.level.boss!.id).toBe('sovereign');
  });

  it('throws nothing but her four lights, and nothing is plain or aimed true', () => {
    const hers = ['blade', 'dart', 'mote', 'shard'];
    // The great sword is the one exception, and it is no projectile: the ground where the paddle
    // stood, lit for a long breath and then fallen on — a blade standing there and striking, the
    // leaving the defence, and no ball crossing it while it stands.
    const slam = ASTRAEA.attacks.find((attack) => attack.kind === 'plunge')!;
    expect(slam.windup ?? 0).toBeGreaterThanOrEqual(1);
    expect(slam.shot?.visual).toBeUndefined();
    expect(slam.phase).toBe(3);
    // Her one big thing, on a clock of its own: slower than any lane of light she ever threw,
    // and the blade standing longer than the telling.
    expect(slam.cd ?? 0).toBeGreaterThanOrEqual(4);
    // Her shield's blue and not her gold: the one light of hers that is not thrown true.
    expect(slam.shot?.tint).toBe(0x6cbcff);
    for (const attack of ASTRAEA.attacks) {
      if (attack === slam) continue;
      expect(hers, `${attack.kind} of hers is one of her lights`).toContain(attack.shot?.visual);
    }
    // The shield throw bursts, as the packet and the bud do.
    const thrown = ASTRAEA.attacks.find((attack) => attack.kind === 'orb')!;
    expect(thrown.scatter ?? 0).toBeGreaterThan(0);
    // Nobody's aim: no stream, and no lane of light — the sword is told of as ground and not
    // as a beam, committed to a place, never a chain of them.
    expect(ASTRAEA.attacks.some((attack) => attack.kind === 'stream')).toBe(false);
    expect(ASTRAEA.attacks.some((attack) => attack.kind === 'laser')).toBe(false);
    expect(ASTRAEA.attacks.filter((attack) => attack.kind === 'plunge')).toHaveLength(1);
  });

  it('throws her shield arm\u2019s two from the shield alone: gone from her rounds once it is off', () => {
    const fromTheShield = ASTRAEA.attacks.filter((attack) => attack.from?.includes('aegis'));
    // The two her shield arm throws, and only it: when the third phase tears it off her, both
    // pass her by for good. The shards are thrown the same moment, from wherever she still
    // stands — the shield itself is gone by then, so they say so in their `from`.
    const alone = fromTheShield.filter((attack) => attack.from!.length === 1);
    expect(alone.map((attack) => attack.kind)).toEqual(['orb', 'sweep']);
    const shards = fromTheShield.find((attack) => attack.once)!;
    expect(shards.kind).toBe('ring');
    expect(shards.from).toEqual(['aegis', '*']);
    // Everything else she keeps for a phase falls back to whatever stands.
    for (const attack of ASTRAEA.attacks) {
      if (alone.includes(attack) || attack === shards) continue;
      if ((attack.phase ?? 1) > 1) expect(attack.from!.at(-1), `${attack.kind} of hers`).toBe('*');
    }
    // Her last stand is thrown once: seven lunges, and never again.
    const once = ASTRAEA.attacks.filter((attack) => attack.once);
    expect(once.map((attack) => [attack.kind, attack.phase])).toEqual([
      ['ring', 3],
      ['lanterns', 4],
    ]);
  });

  it('calls her great move by its name, in every language', () => {
    // 超振动光子剑, named as commissioned (2026-12-02): the four locales carry the one name in
    // their own dress — kanji as given, and the sword said whole in the other three.
    const cries = CRIES();
    for (const cry of cries) expect(cry.length, cry).toBeGreaterThan(0);
    expect(zh.characterBoss.astraea.lines.skillPlunge).toContain('超振动光子剑');
    expect(en.characterBoss.astraea.lines.skillPlunge).toContain('Photon Sword');
    expect(ja.characterBoss.astraea.lines.skillPlunge).toContain('フォトンソード');
    expect(ko.characterBoss.astraea.lines.skillPlunge).toContain('포톤소드');
    // And every plate announces it through the same cry key the fight reads.
    for (const attack of ASTRAEA.attacks) {
      if (attack.kind !== 'plunge') continue;
      expect(attack.cry).toBe('skillPlunge');
    }
  });
});

describe('阿斯特蕾亚 in words', () => {
  it('has her plate in every language, every line filled', () => {
    for (const table of [zh, en, ja, ko]) {
      const plate = table.characterBoss.astraea;
      expect(plate.name.trim().length, `${table.meta.htmlLang}: name`).toBeGreaterThan(0);
      expect(plate.title.trim().length).toBeGreaterThan(0);
      expect(plate.code.trim().length).toBeGreaterThan(0);
      expect(plate.armor.trim().length).toBeGreaterThan(0);
      expect(plate.shieldUp.trim().length).toBeGreaterThan(0);
      for (const [moment, line] of Object.entries(plate.lines)) {
        expect(line.trim().length, `${table.meta.htmlLang}: ${moment}`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the platform review vocabulary (AGENTS.md §2.7): an order half-remembered, and nothing else', () => {
    const banned = [
      // harm and its kin
      '死',
      '杀',
      '殺',
      '血',
      '毒',
      '尸体',
      '武器',
      '弹药',
      '爆头',
      '击杀',
      // fantasy entities and sealing
      '妖',
      '魔',
      '精灵',
      '精霊',
      '魔法',
      '海神',
      '神殿',
      '封禁',
      '封印',
      '巫女',
      '狐火',
      '九尾',
      '要塞',
      '戍守',
      '戍卫',
      '甲胄',
      '追尾',
      // the doubles the fox's rewrites taught us
      '再深',
      '更浅',
      '全貌',
      '独处',
      '今晚',
      // the sword family the knight's round cleaned out of the other three locales
      '刀',
      '剑',
      '剣',
      '刃',
      '칼',
      '단칼',
      // english
      'kill',
      'death',
      'blood',
      'weapon',
      'sword',
      'blade',
      'enchanted',
      'elven',
      'neptune',
      'master',
      'slave',
    ];
    for (const line of LINES()) {
      const lower = line.toLowerCase();
      for (const word of banned) {
        expect(lower.includes(word.toLowerCase()), `"${word}" in "${line}"`).toBe(false);
      }
    }
  });
});
