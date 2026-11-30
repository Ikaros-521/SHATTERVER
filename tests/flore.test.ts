import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { RNG } from '../src/core/rng';
import { stageOf } from '../src/game/character';
import {
  characterDiscsOf,
  characterFor,
  characterPhase,
  startCharacterBoss,
} from '../src/game/characterBoss';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { FLORE } from '../src/game/flore';
import { World } from '../src/game/world';

/**
 * 苏棠 as a fight and through the world. She is shown in pictures — one whole drawing a stage of
 * the fight — like 薇斯珀 and 灼华, so what is checked here above all is that her cut stands up
 * to the same tests: every region drawable, every picture leaving something to strike, and
 * whatever is left of her always finishable. Her own: every shot of hers is a drifting petal,
 * and her copy keeps the platform's vocabulary (AGENTS.md §2.7) — hers are the gentlest lines
 * in the cast, and nothing in them reads as anything but flowers.
 */

const DT = 1 / 60;

function makeStand(level = 30): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  return new World(run, buildLevel(level, rng), rng.fork(), { bot: true, character: true });
}

function play(world: World): void {
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  expect(world.state).toBe('playing');
}

/** Every line the four locales hold for her. */
const LINES = (): string[] => {
  const tables = [zh, en, ja, ko].map((table) => table.characterBoss.flore);
  return tables.flatMap((plate) => [plate.name, plate.title, plate.armor, plate.shieldUp, ...Object.values(plate.lines)]);
};

describe('苏棠 as a fight', () => {
  it('is three regions of one drawing that are all of her, each laid over with hitboxes', () => {
    expect(FLORE.parts.map((part) => part.id)).toEqual(['head', 'body', 'skirt']);
    expect(FLORE.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 5);
    for (const part of FLORE.parts) {
      expect(part.discs.length, part.id).toBeGreaterThan(0);
      expect(part.defense, part.id).toBeGreaterThanOrEqual(0);
      expect(part.defense, part.id).toBeLessThan(1);
      for (const disc of part.discs) expect(disc.radius, part.id).toBeGreaterThan(0);
    }
    // The cut's side zones are her hair, worn down as part of the skirt: both map to it.
    const skirt = FLORE.parts.find((part) => part.id === 'skirt')!;
    expect(skirt.discs.some((disc) => disc.fx < 0)).toBe(true);
    expect(skirt.discs.some((disc) => disc.fx > 0)).toBe(true);
    // Whole, in her first picture, every hitbox that picture draws is swept, each under its own
    // negative key.
    const discs = characterDiscsOf(startCharacterBoss(FLORE));
    expect(discs).toHaveLength(
      FLORE.parts.reduce((sum, part) => sum + part.discs.filter((disc) => disc.live!.includes(0)).length, 0),
    );
    expect(discs.length).toBeGreaterThan(20);
    expect(new Set(discs.map((disc) => disc.key)).size).toBe(discs.length);
    expect(discs.every((disc) => disc.key < 0)).toBe(true);
    // No shield and no core: she is worn all over.
    expect(FLORE.shield).toBeNull();
    expect(FLORE.core).toBeNull();
    expect(startCharacterBoss(FLORE).state.shielded).toBe(false);
  });

  it('is shown in five pictures, each giving way at a share of how much of her is standing', () => {
    const until = FLORE.stages!.until;
    expect(until).toHaveLength(4);
    expect(stageOf(FLORE, 1)).toBe(0);
    for (const [at, share] of until.entries()) {
      expect(stageOf(FLORE, share + 1e-3), `stage past ${share}`).toBe(at);
      expect(stageOf(FLORE, share - 1e-3), `stage at ${share}`).toBe(at + 1);
    }
    expect(stageOf(FLORE, 0)).toBe(4);
    // Her phases fall on picture changes, her last a shade before the darkest picture: the last
    // stand opens while she is still on her feet.
    expect(FLORE.phases![2]).toBeGreaterThan(until[3]!);
    expect(characterPhase(startCharacterBoss(FLORE)).phase).toBe(1);
  });

  it('keeps every standing region strikeable on every picture: the fight is always finishable', () => {
    // Walk every subset of her regions — what stands when the rest has been torn off — and the
    // picture her remaining integrity calls for: every standing region must own a hitbox that
    // picture draws, or a ball could never finish what is left of her.
    const regions = FLORE.parts.map((part) => part.id);
    for (let mask = 1; mask < 1 << regions.length; mask++) {
      const standing = regions.filter((_, at) => mask >> at & 1);
      const integrity = FLORE.parts
        .filter((part) => standing.includes(part.id))
        .reduce((sum, part) => sum + part.weight, 0);
      const stage = stageOf(FLORE, integrity)!;
      for (const id of standing) {
        const part = FLORE.parts.find((one) => one.id === id)!;
        const live = part.discs.filter((disc) => disc.live!.includes(stage));
        expect(live.length > 0, `${id} strikeable on picture ${stage} with ${standing.join(',')}`).toBe(true);
      }
    }
  });

  it('stands where the loop put her, on the campaign\u2019s last sector', () => {
    expect(characterFor(30)).toBe(FLORE);
    expect(characterFor(29)).toBeNull();
    const world = makeStand(30);
    play(world);
    expect(world.character?.def.id).toBe('flore');
    expect(world.boss).toBeNull();
    // The plan still names the lattice boss the Toy fallback would have met.
    expect(world.level.boss!.id).toBe('warden');
  });

  it('throws nothing but petals: every bullet of hers drifts, and nothing is plain', () => {
    // The laser names no shot — it is the world's lane, not a projectile. Everything else
    // carries her petal look, whichever pattern throws it.
    for (const attack of FLORE.attacks) {
      if (attack.kind === 'laser') continue;
      expect(attack.shot?.visual, `${attack.kind} of hers`).toBe('petal');
    }
    // And her burst — the bud — carries a scatter: a bud bursts, a plain orb would not.
    const bud = FLORE.attacks.find((attack) => attack.kind === 'orb')!;
    expect(bud.scatter ?? 0).toBeGreaterThan(0);
  });
});

describe('苏棠 in words', () => {
  it('has her plate in every language, every line filled', () => {
    for (const table of [zh, en, ja, ko]) {
      const plate = table.characterBoss.flore;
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

  it('keeps the platform review vocabulary (AGENTS.md §2.7): flowers, and nothing else', () => {
    // Read every line of hers out of context, the way a reviewer would: none of the flagged
    // families may appear — harm and its kin, fantasy entities, the banned doubles, and the
    // military/fortress words the fourteenth round caught hiding in other languages.
    const banned = [
      // harm and its kin
      '死', '杀', '殺', '血', '毒', '尸体', '武器', '弹药', '弹药', '爆头', '击杀',
      // fantasy entities and sealing
      '妖', '魔', '精灵', '精霊', '魔法', '海神', '神殿', '封禁', '封印', '巫女', '狐火', '九尾',
      '要塞', '戍守', '戍卫', '甲胄', '追尾',
      // the doubles the fox's rewrites taught us
      '再深', '更浅', '全貌', '独处', '今晚',
      // english
      'kill', 'death', 'blood', 'weapon', 'enchanted', 'elven', 'neptune',
    ];
    for (const line of LINES()) {
      const lower = line.toLowerCase();
      for (const word of banned) {
        expect(lower.includes(word.toLowerCase()), `"${word}" in "${line}"`).toBe(false);
      }
    }
    // And the fight's own name stays out of the flagged families too.
    for (const table of [zh, en, ja, ko]) {
      expect(table.characterBoss.flore.name.includes('妖')).toBe(false);
    }
  });
});
