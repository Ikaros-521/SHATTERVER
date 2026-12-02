import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { ja } from '../src/i18n/ja';
import { ko } from '../src/i18n/ko';
import { zh } from '../src/i18n/zh';
import { RNG } from '../src/core/rng';
import { bossDurabilityAt, stageOf } from '../src/game/character';
import { ANY_PART } from '../src/game/bossShots';
import {
  characterDiscsOf,
  characterFor,
  characterPhase,
  startCharacterBoss,
} from '../src/game/characterBoss';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { NYMPH, PROTOCOL_BLOWS } from '../src/game/nymph';
import { World } from '../src/game/world';

/**
 * 妮姆芙 as a fight and through the world. She is shown in pictures — one whole drawing a stage
 * of the fight — like the rest of the fallen cast, so what is checked here above all is that her
 * cut stands up to the same tests: every region drawable, every picture leaving something to
 * strike, and whatever is left of her always finishable. Her own: every shot of hers is a bit
 * that weaves and none of them pursues (the pursuit is 伊卡洛斯's), her song is one sweep with
 * no rest in it, her last stand is thrown once, and her copy keeps the platform's vocabulary
 * (AGENTS.md §2.7) — hers are the sharpest-tongued lines in the cast, and nothing in them reads
 * as anything but a sulk.
 */

const DT = 1 / 60;

function makeStand(level = 40): World {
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
  const tables = [zh, en, ja, ko].map((table) => table.characterBoss.nymph);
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

describe('妮姆芙 as a fight', () => {
  it('is three regions of one drawing that are all of her, each laid over with hitboxes', () => {
    expect(NYMPH.parts.map((part) => part.id)).toEqual(['head', 'body', 'skirt']);
    expect(NYMPH.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 5);
    for (const part of NYMPH.parts) {
      expect(part.discs.length, part.id).toBeGreaterThan(0);
      expect(part.defense, part.id).toBeGreaterThanOrEqual(0);
      expect(part.defense, part.id).toBeLessThan(1);
      for (const disc of part.discs) expect(disc.radius, part.id).toBeGreaterThan(0);
    }
    // The cut's side zones are her wings, worn down as part of the skirt: both map to it.
    const skirt = NYMPH.parts.find((part) => part.id === 'skirt')!;
    expect(skirt.discs.some((disc) => disc.fx < 0)).toBe(true);
    expect(skirt.discs.some((disc) => disc.fx > 0)).toBe(true);
    // Whole, in her first picture, every hitbox that picture draws is swept, each under its own
    // negative key.
    const discs = characterDiscsOf(startCharacterBoss(NYMPH));
    expect(discs).toHaveLength(
      NYMPH.parts.reduce((sum, part) => sum + part.discs.filter((disc) => disc.live!.includes(0)).length, 0),
    );
    expect(discs.length).toBeGreaterThan(20);
    expect(new Set(discs.map((disc) => disc.key)).size).toBe(discs.length);
    expect(discs.every((disc) => disc.key < 0)).toBe(true);
    // No shield and no core: she is worn all over.
    expect(NYMPH.shield).toBeNull();
    expect(NYMPH.core).toBeNull();
    expect(startCharacterBoss(NYMPH).state.shielded).toBe(false);
  });

  it('stands on the loop\u2019s durability curve, one step past the sky queen', () => {
    const total = NYMPH.parts.reduce((sum, part) => sum + part.hp, 0);
    // One curve for the whole cast (`bossDurabilityAt`), cut into shares that add back up to
    // it, and marked up as the cast is since the knockback cap.
    const curve = bossDurabilityAt(40);
    expect(curve).toBe(1006);
    const marked = Math.round(curve * PROTOCOL_BLOWS);
    expect(total).toBeGreaterThanOrEqual(marked - 3);
    expect(total).toBeLessThanOrEqual(marked);
    expect(PROTOCOL_BLOWS).toBeGreaterThan(1);
  });

  it('is shown in six pictures, each giving way at a share of how much of her is standing', () => {
    const until = NYMPH.stages!.until;
    expect(until).toHaveLength(5);
    expect(stageOf(NYMPH, 1)).toBe(0);
    for (const [at, share] of until.entries()) {
      expect(stageOf(NYMPH, share + 1e-3), `stage past ${share}`).toBe(at);
      expect(stageOf(NYMPH, share - 1e-3), `stage at ${share}`).toBe(at + 1);
    }
    expect(stageOf(NYMPH, 0)).toBe(5);
    // Her phase lines are said over the picture each is about: she gets serious as the song
    // begins, her third opens on the wings gone, her last on the first one grown back — every
    // phase sits exactly on a picture change.
    expect(NYMPH.phases).toEqual([until[1], until[2], until[3]]);
    expect(characterPhase(startCharacterBoss(NYMPH)).phase).toBe(1);
  });

  it('keeps every standing region strikeable on every picture: the fight is always finishable', () => {
    // Walk every subset of her regions — what stands when the rest has been torn off — and the
    // picture her remaining integrity calls for: every standing region must own a hitbox that
    // picture draws, or a ball could never finish what is left of her.
    const regions = NYMPH.parts.map((part) => part.id);
    for (let mask = 1; mask < 1 << regions.length; mask++) {
      const standing = regions.filter((_, at) => (mask >> at) & 1);
      const integrity = NYMPH.parts
        .filter((part) => standing.includes(part.id))
        .reduce((sum, part) => sum + part.weight, 0);
      const stage = stageOf(NYMPH, integrity)!;
      for (const id of standing) {
        const part = NYMPH.parts.find((one) => one.id === id)!;
        const live = part.discs.filter((disc) => disc.live!.includes(stage));
        expect(live.length > 0, `${id} strikeable on picture ${stage} with ${standing.join(',')}`).toBe(true);
      }
    }
  });

  it('stands where the loop put her, one sector past the sky queen', () => {
    expect(characterFor(40)).toBe(NYMPH);
    expect(characterFor(39)).toBeNull();
    const world = makeStand(40);
    play(world);
    expect(world.character?.def.id).toBe('nymph');
    expect(world.boss).toBeNull();
    // The plan still names the lattice boss the Toy fallback would have met.
    expect(world.level.boss!.id).toBe('sovereign');
  });

  it('throws nothing but bits: every bullet of hers weaves, none of them pursues, and nothing is plain', () => {
    // The laser, the jamming dome, the theft and the song name no shot — they are the world's
    // lane, field, marks and lit ground, not projectiles. Everything else carries her bit look,
    // whichever pattern throws it, and every one of them weaves: nothing of hers flies straight.
    // The pursuit is 伊卡洛斯's and not hers — she interferes.
    const worldJudged = new Set(['laser', 'jam', 'steal', 'song']);
    for (const attack of NYMPH.attacks) {
      const shot = attack.shot;
      if (!worldJudged.has(attack.kind)) {
        expect(shot?.visual, `${attack.kind} of hers`).toBe('bit');
        expect(shot?.sway, `${attack.kind} of hers weaves`).toBeGreaterThan(0);
      }
      expect(shot?.seek, `${attack.kind} of hers does not pursue`).toBeUndefined();
    }
    // Her packet bursts: a data packet breaking into its bits, not a plain heavy ball.
    const packet = NYMPH.attacks.find((attack) => attack.kind === 'orb')!;
    expect(packet.scatter ?? 0).toBeGreaterThan(0);
    // Her interference is bounded: the dome stands its while, the theft never takes more than it
    // leaves her — a core of balls stays beyond her reach.
    const jam = NYMPH.attacks.find((attack) => attack.kind === 'jam')!;
    expect(jam.dur ?? 0).toBeGreaterThan(1);
    expect(jam.dur ?? 0).toBeLessThanOrEqual(4);
    const steal = NYMPH.attacks.find((attack) => attack.kind === 'steal')!;
    expect(steal.steals ?? 0).toBeGreaterThanOrEqual(1);
    expect(steal.steals ?? 0).toBeLessThanOrEqual(3);
    expect(steal.windup ?? 0).toBeGreaterThanOrEqual(0.5);
  });

  it('sings one song from her mouth: a patch one paddle wide plus a little, told of, standing and striking, from her third phase', () => {
    const songs = NYMPH.attacks.filter((attack) => attack.kind === 'song');
    expect(songs).toHaveLength(1);
    expect(songs[0]!.phase).toBe(3);
    // It leaves her mouth: the head is the part she sings from — with a fallback, since a head
    // torn off early must not take the song with it.
    expect(songs[0]!.from?.[0]).toBe('head');
    expect(songs[0]!.from?.at(-1)).toBe(ANY_PART);
    // No shot of its own: nothing of it flies to be blocked or shredded, so no build unmakes it.
    expect(songs[0]!.shot).toBeUndefined();
    // The song is told of before it pours: a breath to read the patch by.
    expect(songs[0]!.windup ?? 0).toBeGreaterThanOrEqual(0.8);
    // Its beats come slow enough to count: standing on the patch is a rhythm, not a drain.
    expect(songs[0]!.every ?? 0.4).toBeGreaterThanOrEqual(0.28);
  });

  it('throws her last stand once: the full intrusion, and nothing else she has is spent', () => {
    const once = NYMPH.attacks.filter((attack) => attack.once);
    expect(once.map((attack) => [attack.kind, attack.phase])).toEqual([['bloom', 4]]);
    expect(once[0]!.shots).toBeGreaterThan(3);
    // Everything else she keeps for a phase comes round again, phase by phase — the theft of her
    // last stand included.
    const held = NYMPH.attacks.filter((attack) => (attack.phase ?? 1) > 1 && !attack.once);
    expect([...new Set(held.map((attack) => attack.phase))].sort()).toEqual([2, 3, 4]);
  });
});

describe('妮姆芙 in words', () => {
  it('has her plate in every language, every line filled', () => {
    for (const table of [zh, en, ja, ko]) {
      const plate = table.characterBoss.nymph;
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

  it('sings her song by its name, in every language', () => {
    // Paradise Song, named as each codex already says it — the latin, all four locales.
    for (const table of [zh, en, ja, ko]) {
      const cry = table.characterBoss.nymph.lines.skillSong ?? '';
      expect(cry, table.meta.htmlLang).toContain('Paradise Song');
    }
    // And the fight announces it through the cry key the world reads.
    const song = NYMPH.attacks.find((attack) => attack.kind === 'song')!;
    expect(song.cry).toBe('skillSong');
  });

  it('keeps the platform review vocabulary (AGENTS.md §2.7): a sulk and a song, and nothing else', () => {
    // Read every line of hers out of context, the way a reviewer would: none of the flagged
    // families may appear — harm and its kin, fantasy entities, the banned doubles, and the
    // military/fortress words the fourteenth round caught hiding in other languages. Hers is the
    // cast's sorest mouth, and the lines that make her a sulk are the ones to read twice.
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
      '痛',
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
      expect(table.characterBoss.nymph.name.includes('妖')).toBe(false);
    }
  });
});
