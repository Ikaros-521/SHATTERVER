import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { RNG } from '../src/core/rng';
import { bossDurabilityAt, stageOf } from '../src/game/character';
import { characterDiscsOf, characterFor, characterPhase, startCharacterBoss } from '../src/game/characterBoss';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { CHAOS, PROTOCOL_BLOWS } from '../src/game/chaos';
import { World } from '../src/game/world';

/**
 * 卡奥斯 as a fight and through the world. She is shown in pictures like her three sisters, so
 * what is checked here above all is that her cut stands up to the same tests — and to hers: her
 * phases are cut exactly on her pictures, the self-evolving program, so that every break of her
 * is a change she comes back from other, and what she kept for the phase she has come to is the
 * first thing she throws in it. Her copy keeps the platform's vocabulary (AGENTS.md §2.7) — hers
 * are a child of the deep water learning what playing together is, and nothing in them reads as
 * anything else.
 *
 * How her two attacks of the wings themselves play out is `chaos-skills.test.ts`.
 */

const DT = 1 / 60;

function makeStand(level = 50): World {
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
  const tables = [zh, en, ja, ko].map((table) => table.characterBoss.chaos);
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

describe('卡奥斯 as a fight', () => {
  it('is three regions of one drawing — the broad band the ball meets first is most of her', () => {
    expect(CHAOS.parts.map((part) => part.id)).toEqual(['head', 'body', 'skirt']);
    expect(CHAOS.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 5);
    for (const part of CHAOS.parts) {
      expect(part.discs.length, part.id).toBeGreaterThan(0);
      expect(part.defense, part.id).toBeGreaterThanOrEqual(0);
      expect(part.defense, part.id).toBeLessThan(1);
      for (const disc of part.discs) expect(disc.radius, part.id).toBeGreaterThan(0);
    }
    // No shield and no core: she is one drawing, worn all over.
    expect(CHAOS.core).toBeNull();
    expect(CHAOS.shield).toBeNull();
    // The cut's side zones are her wing tips and wear the broad band down as one: no side region
    // exists for the balls to have to finish alone.
    expect(CHAOS.parts.some((part) => part.id.startsWith('side'))).toBe(false);
    // Whole, in her first picture, every hitbox that picture draws is swept, each under its own
    // negative key.
    const discs = characterDiscsOf(startCharacterBoss(CHAOS));
    expect(discs).toHaveLength(
      CHAOS.parts.reduce((sum, part) => sum + part.discs.filter((disc) => disc.live!.includes(0)).length, 0),
    );
    expect(discs.length).toBeGreaterThan(20);
    expect(new Set(discs.map((disc) => disc.key)).size).toBe(discs.length);
    expect(discs.every((disc) => disc.key < 0)).toBe(true);
  });

  it('stands on the loop\u2019s durability curve, one step past the sky gate', () => {
    const total = CHAOS.parts.reduce((sum, part) => sum + part.hp, 0);
    const curve = bossDurabilityAt(50);
    expect(curve).toBe(1860);
    const marked = Math.round(curve * PROTOCOL_BLOWS);
    expect(total).toBeGreaterThanOrEqual(marked - 4);
    expect(total).toBeLessThanOrEqual(marked);
    // Her weight follows her durability: every blow drops the gauge by the same whichever region
    // it lands on.
    for (const part of CHAOS.parts) {
      expect(part.hp / total, part.id).toBeCloseTo(part.weight, 1);
    }
  });

  it('is shown in six pictures, and her phases are cut exactly on the first three changes: the self-evolving program', () => {
    const until = CHAOS.stages!.until;
    expect(until).toHaveLength(5);
    expect(stageOf(CHAOS, 1)).toBe(0);
    for (const [at, share] of until.entries()) {
      expect(stageOf(CHAOS, share + 1e-3), `stage past ${share}`).toBe(at);
      expect(stageOf(CHAOS, share - 1e-3), `stage at ${share}`).toBe(at + 1);
    }
    expect(stageOf(CHAOS, 0)).toBe(5);
    // Every phase opens on the picture it is about: the stance is her second, the shattering her
    // third, the wings grown back her last.
    expect(CHAOS.phases![0]).toBe(until[0]!);
    expect(CHAOS.phases![1]).toBe(until[1]!);
    expect(CHAOS.phases![2]).toBe(until[2]!);
    expect(characterPhase(startCharacterBoss(CHAOS)).phase).toBe(1);
  });

  it('keeps every standing region strikeable on every picture: the fight is always finishable', () => {
    const regions = CHAOS.parts.map((part) => part.id);
    for (let mask = 1; mask < 1 << regions.length; mask++) {
      const standing = regions.filter((_, at) => (mask >> at) & 1);
      if (standing.length === 0) continue;
      const integrity = CHAOS.parts
        .filter((part) => standing.includes(part.id))
        .reduce((sum, part) => sum + part.weight, 0);
      const stage = stageOf(CHAOS, integrity)!;
      for (const id of standing) {
        const part = CHAOS.parts.find((one) => one.id === id)!;
        const live = part.discs.filter((disc) => disc.live!.includes(stage));
        expect(live.length > 0, `${id} strikeable on picture ${stage} with ${standing.join(',')}`).toBe(true);
      }
    }
  });

  it('stands where the loop put her, on the campaign\u2019s last sector', () => {
    expect(characterFor(50)).toBe(CHAOS);
    expect(characterFor(49)).toBeNull();
    const world = makeStand(50);
    play(world);
    expect(world.character?.def.id).toBe('chaos');
    expect(world.boss).toBeNull();
    // The plan still names the lattice boss the Toy fallback would have met.
    expect(world.level.boss!.id).toBe('moon');
  });

  it('throws nothing but her lights — her wings\u2019 own stroke throws nothing — and everything that flies of hers weaves, or hangs', () => {
    const hers = ['mote', 'shard', 'flame', 'inferno'];
    for (const attack of CHAOS.attacks) {
      // A lane told of, then struck once: nothing of it is thrown, so it throws no light of hers.
      if (attack.kind === 'lance') {
        expect(attack.shot?.visual, `${attack.kind} of hers throws nothing`).toBeUndefined();
        continue;
      }
      // The great fireball carries no shot of its own in the table: the ball the pattern throws
      // is its one shape (`bossShots.ts`).
      if (attack.kind === 'inferno') {
        expect(attack.shot, 'the great fireball is its pattern\u2019s own shot').toBeUndefined();
        continue;
      }
      expect(hers, `${attack.kind} of hers is one of her lights`).toContain(attack.shot?.visual);
    }
    // The deep sea carries nothing straight: everything she throws that is not the hanging pod
    // has a sway to it. The fireball is the pod's family — thrown slow, hung a beat, dropped fast —
    // and no sister's pod weaves either; the great fireball answers a place, and comes down on
    // the line to it.
    for (const attack of CHAOS.attacks) {
      if (attack.kind === 'orb' || attack.kind === 'inferno' || attack.kind === 'lance') continue;
      expect((attack.shot?.sway ?? 0) > 0, `${attack.kind} of hers weaves`).toBe(true);
    }
    // Her fireball bursts, as her sisters' pods and packets do.
    const thrown = CHAOS.attacks.find((attack) => attack.kind === 'orb')!;
    expect(thrown.scatter ?? 0).toBeGreaterThan(0);
  });

  it('keeps for a phase only what falls back to whatever stands — and says the name of each system it opens on', () => {
    // The self-evolving program's last word: three pulses of the whole of her wings, one after
    // another, and never again. Hers alone is once: her other openings — Medusa, and the arc her
    // third opens on — come round again every round of their phase.
    const once = CHAOS.attacks.filter((attack) => attack.once);
    expect(once.map((attack) => [attack.kind, attack.phase])).toEqual([['ring', 4]]);
    // Medusa — the counter-perception volley — is held for her second phase and announced.
    const medusa = CHAOS.attacks.find((attack) => attack.cry === 'skillMedusa')!;
    expect(medusa.kind).toBe('volley');
    expect(medusa.phase).toBe(2);
    expect(medusa.from).toEqual(['head', 'body', 'skirt']);
    // Chimera — the fireball — carries its own cry, from her second phase on.
    const chimera = CHAOS.attacks.find((attack) => attack.cry === 'skillChimera')!;
    expect(chimera.kind).toBe('orb');
    expect(chimera.shot?.visual).toBe('flame');
    // Everything she keeps for a phase falls back to whatever stands — save Medusa, whose
    // three places are the whole of her: there is nothing left to fall back to.
    for (const attack of CHAOS.attacks) {
      if ((attack.phase ?? 1) > 1 && attack !== medusa)
        expect(attack.from!.at(-1), `${attack.kind} of hers`).toBe('*');
    }
    // The great fireball is kept for her third phase and announced like her systems, and throws
    // nothing before its gathering: what it carries is the pattern's own, and nothing of the table.
    const inferno = CHAOS.attacks.find((attack) => attack.cry === 'skillInferno')!;
    expect(inferno.kind).toBe('inferno');
    expect(inferno.phase).toBe(3);
    // Each cry the fight can say is one the plates carry, and the other way about.
    const cried = new Set(CHAOS.attacks.map((attack) => attack.cry).filter(Boolean));
    expect([...cried].sort()).toEqual(['skillChimera', 'skillInferno', 'skillMedusa', 'skillPandora']);
  });

  it('strikes a lane where the paddle stood all through the fight — twice a round from her first picture, from three lanes once her third has come — and never cries it', () => {
    const thrusts = CHAOS.attacks.filter((attack) => attack.kind === 'lance');
    expect(thrusts.map((attack) => [attack.phase ?? 1, attack.shots ?? 1])).toEqual([
      [1, 1],
      [1, 1],
      [3, 3],
    ]);
    for (const thrust of thrusts) {
      // Hers to make all through the fight: a wing's own stroke is no system of hers to cry.
      expect(thrust.cry, 'the stroke of her wings is not cried').toBeUndefined();
      // Only the colour of the lane and of the edges is read off its shot — nothing of it flies.
      expect(Object.keys(thrust.shot ?? {})).toEqual(['tint']);
      // A lane is fair by its telling: told of for most of a second before the stroke.
      expect(thrust.windup ?? 0.8).toBeGreaterThanOrEqual(0.7);
    }
    // Her first picture's round of five, the stroke in it twice and never two turns running —
    // and in her third it opens out to a fan of three. (The aimed pair after her second picture's
    // five is every phase's, and comes after them all.)
    const first = CHAOS.attacks.filter((attack) => (attack.phase ?? 1) === 1).map((attack) => attack.kind);
    expect(first.slice(0, 5)).toEqual(['volley', 'lance', 'rain', 'orb', 'lance']);
  });

  it('mends the wall as her sisters hold it over the field, a little sooner once her third phase has come', () => {
    const forge = CHAOS.reforge!;
    expect(forge).not.toBeNull();
    expect(forge.late).toBeLessThan(forge.every);
  });
});

describe('卡奥斯 in words', () => {
  it('has her plate in every language, every line filled', () => {
    for (const table of [zh, en, ja, ko]) {
      const plate = table.characterBoss.chaos;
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

  it('names her three systems as the sisters name their arms, in every language', () => {
    expect(zh.characterBoss.chaos.lines.skillMedusa).toContain('美杜莎');
    expect(zh.characterBoss.chaos.lines.skillChimera).toContain('奇美拉');
    expect(zh.characterBoss.chaos.lines.skillPandora).toContain('潘多拉');
    expect(en.characterBoss.chaos.lines.skillMedusa).toContain('Medusa');
    expect(en.characterBoss.chaos.lines.skillChimera).toContain('Chimera');
    expect(en.characterBoss.chaos.lines.skillPandora).toContain('Pandora');
    for (const table of [ja, ko]) {
      const cries = table.characterBoss.chaos.lines;
      expect((cries.skillMedusa ?? '').length).toBeGreaterThan(0);
      expect((cries.skillChimera ?? '').length).toBeGreaterThan(0);
      expect((cries.skillPandora ?? '').length).toBeGreaterThan(0);
    }
  });

  it('keeps the platform review vocabulary (AGENTS.md §2.7): a child of the deep water learning to play, and nothing else', () => {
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
      // the hurting-words her lore would reach for and must not
      '疼',
      '痛',
      '受伤',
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
      // the sword family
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
      'hurt',
      'pain',
    ];
    for (const line of LINES()) {
      const lower = line.toLowerCase();
      for (const word of banned) {
        expect(lower.includes(word.toLowerCase()), `"${word}" in "${line}"`).toBe(false);
      }
    }
  });
});
