import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { RNG } from '../src/core/rng';
import { bossDurabilityAt, stageOf } from '../src/game/character';
import {
  characterDiscsOf,
  characterFor,
  characterPhase,
  startCharacterBoss,
} from '../src/game/characterBoss';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { ARENA_W } from '../src/game/config';
import { IKAROS, PROTOCOL_BLOWS } from '../src/game/ikaros';
import { IKAROS_STAGES } from '../src/render/boss/ikaros/layout';
import { World } from '../src/game/world';

/**
 * 伊卡洛斯 as a fight and through the world. She is shown in pictures — one whole drawing a
 * stage of the fight — like 薇斯珀 and 苏棠, so what is checked here above all is that her cut
 * stands up to the same tests: every region drawable, every picture leaving something to
 * strike, and whatever is left of her always finishable. Her own: every shot of hers is a
 * feather, her rings stay the eight every ring is, her last stand is thrown once, and her copy
 * keeps the platform's vocabulary (AGENTS.md §2.7) — hers are the stillest lines in the cast,
 * a machine learning to say what it sees, and nothing in them reads as anything but that.
 */

const DT = 1 / 60;

function makeStand(level = 35): World {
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
  const tables = [zh, en, ja, ko].map((table) => table.characterBoss.ikaros);
  return tables.flatMap((plate) => [
    plate.name,
    plate.title,
    plate.armor,
    plate.shieldUp,
    // Persona dialogue only — the skill cries are proper nouns, checked apart below.
    ...Object.entries(plate.lines)
      .filter(([moment]) => !moment.startsWith('skill'))
      .map(([, line]) => line),
  ]);
};

describe('伊卡洛斯 as a fight', () => {
  it('is three regions of one drawing that are all of her, each laid over with hitboxes', () => {
    expect(IKAROS.parts.map((part) => part.id)).toEqual(['head', 'body', 'skirt']);
    expect(IKAROS.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 5);
    for (const part of IKAROS.parts) {
      expect(part.discs.length, part.id).toBeGreaterThan(0);
      expect(part.defense, part.id).toBeGreaterThanOrEqual(0);
      expect(part.defense, part.id).toBeLessThan(1);
      for (const disc of part.discs) expect(disc.radius, part.id).toBeGreaterThan(0);
    }
    // The cut's side zones are her wings where a picture spreads them, worn down as part of the
    // skirt: both map to it.
    const skirt = IKAROS.parts.find((part) => part.id === 'skirt')!;
    expect(skirt.discs.some((disc) => disc.fx < 0)).toBe(true);
    expect(skirt.discs.some((disc) => disc.fx > 0)).toBe(true);
    // Whole, in her first picture, every hitbox that picture draws is swept, each under its own
    // negative key.
    const discs = characterDiscsOf(startCharacterBoss(IKAROS));
    expect(discs).toHaveLength(
      IKAROS.parts.reduce((sum, part) => sum + part.discs.filter((disc) => disc.live!.includes(0)).length, 0),
    );
    expect(discs.length).toBeGreaterThan(20);
    expect(new Set(discs.map((disc) => disc.key)).size).toBe(discs.length);
    expect(discs.every((disc) => disc.key < 0)).toBe(true);
    // No shield and no core: she is worn all over.
    expect(IKAROS.shield).toBeNull();
    expect(IKAROS.core).toBeNull();
    expect(startCharacterBoss(IKAROS).state.shielded).toBe(false);
  });

  it('stands on the loop\u2019s durability curve, one step past the garden', () => {
    const total = IKAROS.parts.reduce((sum, part) => sum + part.hp, 0);
    // One curve for the whole cast (`bossDurabilityAt`), cut into shares that add back up to
    // it, and asked of the protocols as every cast since the fox is — marked up as the cast is
    // since the knockback cap, and under the garden's mark-up: her barrage is the denser, and a
    // paddle under it lands fewer blows a second.
    const curve = bossDurabilityAt(35);
    expect(curve).toBe(740);
    const marked = Math.round(curve * PROTOCOL_BLOWS);
    expect(total).toBeGreaterThanOrEqual(marked - 3);
    expect(total).toBeLessThanOrEqual(marked);
    expect(PROTOCOL_BLOWS).toBeGreaterThanOrEqual(1.7);
    expect(PROTOCOL_BLOWS).toBeLessThan(3.3);
  });

  it('is shown in six pictures, each giving way at a share of how much of her is standing', () => {
    const until = IKAROS.stages!.until;
    expect(until).toHaveLength(5);
    expect(stageOf(IKAROS, 1)).toBe(0);
    for (const [at, share] of until.entries()) {
      expect(stageOf(IKAROS, share + 1e-3), `stage past ${share}`).toBe(at);
      expect(stageOf(IKAROS, share - 1e-3), `stage at ${share}`).toBe(at + 1);
    }
    expect(stageOf(IKAROS, 0)).toBe(5);
    // Her second and third phases open as the pictures they belong to come — the wings at their
    // fullest, the wings broken — and her last stand just after they gutter, before the smile:
    // it plays while she is still on her feet.
    const [second, third, last] = IKAROS.phases!;
    expect(second).toBe(until[1]);
    expect(third).toBe(until[2]);
    expect(last).toBeGreaterThan(until[4]!);
    expect(last).toBeLessThan(until[3]!);
    expect(characterPhase(startCharacterBoss(IKAROS)).phase).toBe(1);
  });

  it('hangs where the garden does: her ahoge clear of the HUD, her boots fading out above the field', () => {
    // One scale for all six pictures (`figure`), the middle between her eyes the origin (`y`):
    // read every picture's box off the cut and place it in the field.
    const top = Math.min(...Object.values(IKAROS_STAGES).map(([box]) => box[1]));
    const bottom = Math.max(...Object.values(IKAROS_STAGES).map(([box]) => box[3]));
    const left = Math.min(...Object.values(IKAROS_STAGES).map(([box]) => box[0]));
    const right = Math.max(...Object.values(IKAROS_STAGES).map(([box]) => box[2]));
    const { figure, x, y } = IKAROS;
    // Nothing of her above the fox's ears (the highest any cast hangs) or below the garden's
    // hem (the lowest), and her widest wings inside the walls.
    expect(y + top * figure, 'her ahoge').toBeGreaterThan(58);
    expect(y + bottom * figure, 'her boots').toBeLessThan(725);
    expect(x + left * figure, 'her left wing').toBeGreaterThan(20);
    expect(x + right * figure, 'her right wing').toBeLessThan(ARENA_W - 20);
    // And she is drawn life-size against the garden: as tall, near enough, as 苏棠 is.
    expect((bottom - top) * figure).toBeGreaterThan(450);
    expect((bottom - top) * figure).toBeLessThan(650);
  });

  it('keeps every standing region strikeable on every picture: the fight is always finishable', () => {
    // Walk every subset of her regions — what stands when the rest has been torn off — and the
    // picture her remaining integrity calls for: every standing region must own a hitbox that
    // picture draws, or a ball could never finish what is left of her.
    const regions = IKAROS.parts.map((part) => part.id);
    for (let mask = 1; mask < 1 << regions.length; mask++) {
      const standing = regions.filter((_, at) => (mask >> at) & 1);
      const integrity = IKAROS.parts
        .filter((part) => standing.includes(part.id))
        .reduce((sum, part) => sum + part.weight, 0);
      const stage = stageOf(IKAROS, integrity)!;
      for (const id of standing) {
        const part = IKAROS.parts.find((one) => one.id === id)!;
        const live = part.discs.filter((disc) => disc.live!.includes(stage));
        expect(live.length > 0, `${id} strikeable on picture ${stage} with ${standing.join(',')}`).toBe(true);
      }
    }
  });

  it('stands where the loop put her, one sector before the cloud course', () => {
    expect(characterFor(35)).toBe(IKAROS);
    expect(characterFor(34)).toBeNull();
    const world = makeStand(35);
    play(world);
    expect(world.character?.def.id).toBe('ikaros');
    expect(world.boss).toBeNull();
    // The plan still names the lattice boss the Toy fallback would have met.
    expect(world.level.boss!.id).toBe('solar');
  });

  it('throws feathers, missiles and Artemis bolts, and nothing plain: the plumes of her wings, the bolts of her pod, her scatter', () => {
    // The laser names no shot — it is the world's lane, not a projectile. Everything else is
    // one of her three looks: the feathers her wings shake loose, the missiles of the pod —
    // Herakles throws them from her third phase on, as the bursting orb and the salvo fans —
    // and Artemis, the two-diamond scatter blade of her fan and her last hose.
    for (const attack of IKAROS.attacks) {
      if (attack.kind === 'laser') continue;
      // Apollo names no shot either — the bow's violet arrow is the pattern's own
      // (`bossShots.ts`, and its look is pinned in `boss-patterns.test.ts`).
      if (attack.kind === 'arrow') {
        expect(attack.shot, 'the bow carries its own shot').toBeUndefined();
        continue;
      }
      // The salvo fan is the pod's (it comes in waves); the fan without waves is Artemis, and
      // so is the hose of her last stand.
      const pod = attack.kind === 'orb' || (attack.kind === 'fan' && attack.waves !== undefined);
      const artemis = attack.kind === 'stream' || (attack.kind === 'fan' && attack.waves === undefined);
      expect(attack.shot?.visual, `${attack.kind} of hers`).toBe(
        pod ? 'missile' : artemis ? 'artemis' : 'feather',
      );
    }
    // The pod itself bursts: a salvo breaking open over the field, not a plain heavy ball.
    const heavy = IKAROS.attacks.find((attack) => attack.kind === 'orb')!;
    expect(heavy.scatter ?? 0).toBeGreaterThan(0);
    // The salvo arrives as a swarm, not a wall: three fans of three, one after another.
    const salvo = IKAROS.attacks.find((attack) => attack.kind === 'fan' && attack.waves)!;
    expect(salvo.waves).toBeGreaterThanOrEqual(2);
    expect(salvo.shots ?? 0).toBeLessThanOrEqual(4);
  });

  it('keeps Artemis straight once thrown — hers scatter, only the pod swarm steers — and her rings at eight', () => {
    // A blade that steers after the paddle converges onto the one place a paddle blocks for
    // free, so Artemis flies straight: the fan and the hose land as rhythm, not pursuit. The
    // pod's swarm is the only steering she keeps, and it steers only a breath.
    for (const attack of IKAROS.attacks) {
      const artemis = attack.kind === 'stream' || (attack.kind === 'fan' && attack.waves === undefined);
      if (!artemis) continue;
      expect(attack.shot?.seek, `${attack.kind} of hers steers`).toBeUndefined();
      expect(attack.shot?.turn, `${attack.kind} of hers curls`).toBeUndefined();
    }
    const salvo = IKAROS.attacks.find((attack) => attack.kind === 'fan' && attack.waves)!;
    expect(salvo.shot?.seek ?? 0).toBeGreaterThan(0);
    expect(salvo.shot?.seek ?? 0).toBeLessThanOrEqual(2);
    // A ring is eight shots at every rung (`RING_SHOTS`): hers name no count of their own.
    for (const attack of IKAROS.attacks) {
      if (attack.kind !== 'ring') continue;
      expect(attack.shots, `her ring`).toBeUndefined();
      expect(attack.spread, `her ring`).toBeUndefined();
    }
  });

  it('throws a ring twice a fight and never in the rounds: the Aegis pulse at her third, the Uranus rings at her last', () => {
    // A ring in every round was a fight the paddle never got a blow in edgewise. Hers open
    // phases with one and are spent: a single pulse as her third comes, three in a row — never
    // again — as her fourth does; the hose after them comes round every round of her last.
    const once = IKAROS.attacks.filter((attack) => attack.once);
    expect(once.map((attack) => [attack.kind, attack.phase])).toEqual([
      ['ring', 3],
      ['ring', 4],
    ]);
    expect(once[0]!.waves).toBeUndefined();
    expect(once[1]!.waves).toBeGreaterThan(1);
    for (const attack of IKAROS.attacks) {
      if (attack.kind !== 'ring') expect(attack.once, `${attack.kind} of hers is not spent`).toBeUndefined();
    }
    // Everything else she keeps for a phase comes round again, phase by phase.
    const held = IKAROS.attacks.filter((attack) => (attack.phase ?? 1) > 1 && !attack.once);
    expect([...new Set(held.map((attack) => attack.phase))].sort()).toEqual([2, 3, 4]);
  });
});

describe('伊卡洛斯 in words', () => {
  it('has her plate in every language, every line filled', () => {
    for (const table of [zh, en, ja, ko]) {
      const plate = table.characterBoss.ikaros;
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

  it('calls her last stand by its name, in every language', () => {
    // The Uranus System, named as each codex already says it — the en locale says Sky Queen.
    const names = new Map([
      ['zh-CN', '乌拉诺斯系统'],
      ['en', 'Sky Queen System'],
      ['ja', 'ウラノスシステム'],
      ['ko', '우라노스 시스템'],
    ]);
    for (const table of [zh, en, ja, ko]) {
      const cry = table.characterBoss.ikaros.lines.skillUranus ?? '';
      expect(cry, table.meta.htmlLang).toContain(names.get(table.meta.htmlLang));
    }
    // And the fight announces it through the cry key the world reads.
    const uranus = IKAROS.attacks.find((attack) => attack.phase === 4 && attack.once)!;
    expect(uranus.kind).toBe('ring');
    expect(uranus.cry).toBe('skillUranus');
  });

  it('calls Apollo by its name, in every language, and the bow answers through the same cry key', () => {
    // Apollo, her black bow — named as the codex of her weapons says it, in every locale.
    const names = new Map([
      ['zh-CN', '阿波罗'],
      ['en', 'Apollon'],
      ['ja', 'アポロン'],
      ['ko', '아폴론'],
    ]);
    for (const table of [zh, en, ja, ko]) {
      const cry = table.characterBoss.ikaros.lines.skillApollo ?? '';
      expect(cry, table.meta.htmlLang).toContain(names.get(table.meta.htmlLang));
    }
    // And the fight announces it through the cry key the world reads, from her second phase on.
    // The blast itself is the pattern's own shape (`boss-patterns.test.ts`); the entry only
    // names the kind.
    const apollo = IKAROS.attacks.find((attack) => attack.kind === 'arrow')!;
    expect(apollo.cry).toBe('skillApollo');
    expect(apollo.phase).toBe(2);
  });

  it('calls her ward by its name, in every language, and the clock answers through the same cry key', () => {
    // Aegis, the hexagon ward — a proper noun like her other skills, in every locale.
    const names = new Map([
      ['zh-CN', '六角穹盾'],
      ['en', 'Aegis'],
      ['ja', 'イージス'],
      ['ko', '이지스'],
    ]);
    for (const table of [zh, en, ja, ko]) {
      const cry = table.characterBoss.ikaros.lines.skillWard ?? '';
      expect(cry, table.meta.htmlLang).toContain(names.get(table.meta.htmlLang));
    }
    // The ward is not one of her attacks: it is a clock of her own, beside the arsenal — its
    // wiring is `ikaros-ward.test.ts`'s. Four faces, so the counting player knows the price.
    expect(IKAROS.ward).not.toBeNull();
    expect(IKAROS.ward!.cry).toBe('skillWard');
    expect(IKAROS.ward!.faces).toBe(6);
    expect(IKAROS.ward!.dur).toBeGreaterThan(0);
    expect(IKAROS.ward!.every).toBeGreaterThan(IKAROS.ward!.dur);
  });

  it('keeps the platform review vocabulary (AGENTS.md §2.7): a descent and a duel, and nothing else', () => {
    // Read every line of hers out of context, the way a reviewer would: none of the flagged
    // families may appear — harm and its kin, fantasy entities, the banned doubles, and the
    // military/fortress words the fourteenth round caught hiding in other languages.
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
      // english
      'kill',
      'death',
      'blood',
      'weapon',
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
    // And the fight's own name stays out of the flagged families too.
    for (const table of [zh, en, ja, ko]) {
      expect(table.characterBoss.ikaros.name.includes('妖')).toBe(false);
    }
  });
});
