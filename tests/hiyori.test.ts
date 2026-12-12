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
  rewindCharacter,
  startCharacterBoss,
} from '../src/game/characterBoss';
import { buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { makeBall } from '../src/game/entities';
import { HIYORI, PROTOCOL_BLOWS } from '../src/game/hiyori';
import { World } from '../src/game/world';
import type { WardState } from '../src/game/character';

/**
 * 日和 as a fight and through the world. Her pictures are whole drawings like her sisters', and
 * what is checked first is that her cut stands up to the same tests — every standing region
 * strikeable on every picture, her phases cut on her changes — and then to hers: the clock's
 * defence is a solid of six faces, its time turns back once, and her weather bends the balls
 * without being a thing anyone can block. Her copy keeps the platform's vocabulary (AGENTS.md
 * §2.7) — hers is a gentle dreamer who asked to be made what she is, and nothing in her words
 * reads as anything else.
 */

const DT = 1 / 60;

function makeStand(level = 55): World {
  const rng = new RNG(11);
  const run = createRun('campaign', 11);
  return new World(run, buildLevel(level, rng), rng.fork(), { bot: true, character: true });
}

/**
 * Her fight in the test's hand: no bot driving the paddle, the player too tough to lose, and no
 * ball in flight — the weather and the lanes tried on their own, as `chaos-skills.test.ts` tries
 * the wings' own attacks.
 */
function herWheel(phase = 1): World {
  const world = makeStand();
  world.update(DT);
  const her = world.character!;
  her.state.phase = phase;
  (world as { maxHp: number }).maxHp = 99;
  world.hp = 99;
  for (const ball of world.balls) ball.docked = true;
  return world;
}

/** Winds her wheel to her attack of a kind in a phase, and makes it due now. */
function windTo(world: World, kind: string, phase = 1): void {
  const her = world.character!;
  const at = HIYORI.attacks.findIndex((attack) => attack.kind === kind && (attack.phase ?? 1) === phase);
  expect(at, `${kind} is hers in phase ${phase}`).toBeGreaterThanOrEqual(0);
  her.attackAt = at;
  her.attackCd = 0;
}

/** The paddle stands at `x`, and wants to stay there. */
function park(world: World, x: number): void {
  world.input.x = x;
  world.paddle.x = x;
}

function play(world: World): void {
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  expect(world.state).toBe('playing');
}

/** Every line the four locales hold for her: persona dialogue only — the skill cries are proper nouns, checked apart below. */
const LINES = (): string[] => {
  const tables = [zh, en, ja, ko].map((table) => table.characterBoss.hiyori);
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

/** Wears her down, blow by blow, until the picture asked for is the one showing. */
function wearTo(world: World, stage: number): void {
  // Her clock must not turn while the wearing is going on: the test wears her past every
  // picture, and the rewind it arms would hand a share of her back mid-way.
  const clock = world.character!;
  const wasRewound = clock.rewound;
  clock.rewound = true;
  clock.rewindCd = null;
  for (let guard = 0; guard < 9000 && (world.character?.state.stage ?? -1) < stage; guard++) {
    const discs = world.characterDiscs();
    expect(discs.length, 'something standing to wear').toBeGreaterThan(0);
    world.strikeCharacterDisc(discs[0]!, 24, 0, -1, discs[0]!.x, discs[0]!.y);
  }
  expect(world.character?.state.stage, `worn to picture ${stage}`).toBe(stage);
  clock.rewound = wasRewound;
}

describe('日和 as a fight', () => {
  it('is three regions of one drawing — the broad band the ball meets first is most of her', () => {
    expect(HIYORI.parts.map((part) => part.id)).toEqual(['head', 'body', 'skirt']);
    expect(HIYORI.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 5);
    for (const part of HIYORI.parts) {
      expect(part.discs.length, part.id).toBeGreaterThan(0);
      expect(part.defense, part.id).toBeGreaterThanOrEqual(0);
      expect(part.defense, part.id).toBeLessThan(1);
      for (const disc of part.discs) expect(disc.radius, part.id).toBeGreaterThan(0);
    }
    // No shield and no core: she is one drawing, worn all over.
    expect(HIYORI.core).toBeNull();
    expect(HIYORI.shield).toBeNull();
    // Whole, in her first picture, every hitbox that picture draws is swept, each under its own
    // negative key.
    const discs = characterDiscsOf(startCharacterBoss(HIYORI));
    expect(discs).toHaveLength(
      HIYORI.parts.reduce((sum, part) => sum + part.discs.filter((disc) => disc.live!.includes(0)).length, 0),
    );
    expect(discs.length).toBeGreaterThan(20);
    expect(new Set(discs.map((disc) => disc.key)).size).toBe(discs.length);
    expect(discs.every((disc) => disc.key < 0)).toBe(true);
  });

  it('stands on the loop\u2019s durability curve, one step past the deep black sea', () => {
    const total = HIYORI.parts.reduce((sum, part) => sum + part.hp, 0);
    const curve = bossDurabilityAt(55);
    const marked = Math.round(curve * PROTOCOL_BLOWS);
    expect(total).toBeGreaterThanOrEqual(marked - 4);
    expect(total).toBeLessThanOrEqual(marked);
    // Her weight follows her durability: every blow drops the gauge by the same whichever region
    // it lands on.
    for (const part of HIYORI.parts) {
      expect(part.hp / total, part.id).toBeCloseTo(part.weight, 1);
    }
    // Her clock gives a quarter of her back once, so what a fight spends on her is this and then
    // a little of it again — she stands under her sisters' mark for that share.
    expect(PROTOCOL_BLOWS).toBeLessThan(3.5);
  });

  it('is shown in six pictures, and her phases are cut exactly on the first three changes', () => {
    const until = HIYORI.stages!.until;
    expect(until).toHaveLength(5);
    expect(stageOf(HIYORI, 1)).toBe(0);
    for (const [at, share] of until.entries()) {
      expect(stageOf(HIYORI, share + 1e-3), `stage past ${share}`).toBe(at);
      expect(stageOf(HIYORI, share - 1e-3), `stage at ${share}`).toBe(at + 1);
    }
    expect(stageOf(HIYORI, 0)).toBe(5);
    expect(HIYORI.phases![0]).toBe(until[0]!);
    expect(HIYORI.phases![1]).toBe(until[1]!);
    expect(HIYORI.phases![2]).toBe(until[2]!);
    expect(characterPhase(startCharacterBoss(HIYORI)).phase).toBe(1);
  });

  it('keeps every standing region strikeable on every picture: the fight is always finishable', () => {
    const regions = HIYORI.parts.map((part) => part.id);
    for (let mask = 1; mask < 1 << regions.length; mask++) {
      const standing = regions.filter((_, at) => (mask >> at) & 1);
      if (standing.length === 0) continue;
      const integrity = HIYORI.parts
        .filter((part) => standing.includes(part.id))
        .reduce((sum, part) => sum + part.weight, 0);
      const stage = stageOf(HIYORI, integrity)!;
      for (const id of standing) {
        const part = HIYORI.parts.find((one) => one.id === id)!;
        const live = part.discs.filter((disc) => disc.live!.includes(stage));
        expect(live.length > 0, `${id} strikeable on picture ${stage} with ${standing.join(',')}`).toBe(true);
      }
    }
  });

  it('stands where the loop put her, on the campaign\u2019s last sector', () => {
    expect(characterFor(55)).toBe(HIYORI);
    expect(characterFor(54)).toBeNull();
    const world = makeStand(55);
    play(world);
    expect(world.character?.def.id).toBe('hiyori');
    expect(world.boss).toBeNull();
    // The plan still names the lattice boss the Toy fallback would have met.
    expect(world.level.boss!.id).toBe('bastion');
  });

  it('throws nothing but her lights — the wind and the lightning throw nothing — and everything that flies of hers weaves, or hangs', () => {
    const hers = ['plume', 'gust', 'bell'];
    for (const attack of HIYORI.attacks) {
      // The wind, the bolt and the storm are weather and lanes: nothing of them is thrown, so
      // they throw no light of hers.
      if (attack.kind === 'gale' || attack.kind === 'bolt' || attack.kind === 'tempest') {
        expect(attack.shot?.visual, `${attack.kind} of hers throws nothing`).toBeUndefined();
        continue;
      }
      expect(hers, `${attack.kind} of hers is one of her lights`).toContain(attack.shot?.visual);
    }
    // The wind and the storm read only a colour off their shot; the bolt's lanes carry the gold.
    for (const attack of HIYORI.attacks) {
      if (attack.kind === 'gale') expect(Object.keys(attack.shot ?? {})).toEqual(['tint']);
      if (attack.kind === 'tempest') expect(Object.keys(attack.shot ?? {})).toEqual(['tint']);
    }
    // Her weather carries nothing straight: everything she throws that is not the hanging bell
    // has a sway to it. The bell is the pod's family — thrown slow, hung a beat, dropped fast —
    // and no sister's pod weaves either.
    for (const attack of HIYORI.attacks) {
      if (
        attack.kind === 'orb' ||
        attack.kind === 'gale' ||
        attack.kind === 'bolt' ||
        attack.kind === 'tempest'
      )
        continue;
      expect((attack.shot?.sway ?? 0) > 0, `${attack.kind} of hers weaves`).toBe(true);
    }
    // Her bells burst, as her sisters' pods and packets do.
    const thrown = HIYORI.attacks.find((attack) => attack.kind === 'orb')!;
    expect(thrown.scatter ?? 0).toBeGreaterThan(0);
  });

  it('keeps for a phase only what falls back to whatever stands — and says the name of each device it opens on', () => {
    // Nothing of hers is once-only: her devices open their phases and come round again. The one
    // thing she keeps for the end is not an attack at all — it is the clock turning back.
    expect(HIYORI.attacks.some((attack) => attack.once)).toBe(false);
    // The first bolt is held for her second phase and announced, and so is the storm for her
    // third.
    const bolt = HIYORI.attacks.find((attack) => attack.cry === 'skillBolt')!;
    expect(bolt.kind).toBe('bolt');
    expect(bolt.phase).toBe(2);
    const tempest = HIYORI.attacks.find((attack) => attack.cry === 'skillTempest')!;
    expect(tempest.kind).toBe('tempest');
    expect(tempest.phase).toBe(3);
    // The weather itself is hers from the start, and announced the first time round.
    const gale = HIYORI.attacks.find((attack) => attack.cry === 'skillGale')!;
    expect(gale.kind).toBe('gale');
    expect(gale.phase).toBeUndefined();
    // Everything she keeps for a phase falls back to whatever stands — save the volley of her
    // fourth's whole self, whose three places are all of her: there is nothing to fall back to.
    const whole = HIYORI.attacks.find((attack) => attack.kind === 'volley' && attack.from?.length === 3)!;
    for (const attack of HIYORI.attacks) {
      if ((attack.phase ?? 1) > 1 && attack !== whole)
        expect(attack.from!.at(-1), `${attack.kind} of hers`).toBe('*');
    }
    // Each cry the fight can say is one the plates carry, and the other way about.
    const cried = new Set(HIYORI.attacks.map((attack) => attack.cry).filter(Boolean));
    expect([...cried].sort()).toEqual(['skillBolt', 'skillGale', 'skillTempest']);
    // The clock's two devices of its own are cried where they are kept, not thrown.
    expect(HIYORI.ward!.cry).toBe('skillCube');
    expect(HIYORI.rewind!.cry).toBe('skillRewind');
  });

  it('raises a wind that bends the balls and costs nothing — and it is not an attack, so nothing blocks it', () => {
    const world = herWheel();
    park(world, 200);
    windTo(world, 'gale');
    for (let t = 0; t < 3 && !world.gale(); t += DT) {
      park(world, 200);
      world.update(DT);
    }
    const gale = world.gale();
    expect(gale, 'the wind rose').not.toBeNull();
    // It runs towards the side the paddle stands on: the paddle at the left wall has the wind
    // coming to it, right to left.
    expect(gale!.dir).toBe(-1);
    // A ball thrown down-left of straight, on a course no wall is near: bent steadily towards
    // the wind's own course, and never turned past it.
    const ball = makeBall({ x: 560, y: 560, angle: (Math.PI * 3) / 4, speed: 240, radius: 8, mult: 1 });
    world.balls.push(ball);
    for (let t = 0; t < 0.9 && world.gale(); t += DT) {
      const before = Math.atan2(ball.vy, ball.vx);
      world.update(DT);
      const after = Math.atan2(ball.vy, ball.vx);
      const want = Math.PI;
      const toWind = Math.abs(Math.atan2(Math.sin(want - after), Math.cos(want - after)));
      const toBefore = Math.abs(Math.atan2(Math.sin(want - before), Math.cos(want - before)));
      expect(toWind, 'the wind bends towards its own course').toBeLessThanOrEqual(toBefore + 1e-6);
      expect(ball.alive, 'the wind is not a thing that takes balls').toBe(true);
    }
    expect(Math.atan2(ball.vy, ball.vx), 'the ball was bent towards the wind').toBeGreaterThan(
      (Math.PI * 3) / 4 + 0.3,
    );
    // And the wind ends, as weather does.
    for (let t = 0; t < 8 && world.gale(); t += DT) world.update(DT);
    expect(world.gale()).toBeNull();
    // The paddle never paid for any of it, and no shield was ever in question.
    expect(world.hp).toBe(99);
  });

  it('strikes a lane where the paddle stood — met by holding it, paid by leaving it', () => {
    const world = herWheel(2);
    const strikes: { x: number; blocked?: boolean }[] = [];
    world.events.on('beam', (event) => {
      if (event.form === 'bolt') strikes.push({ x: event.x, blocked: event.blocked });
    });
    // The first bolt: the paddle holds the lane it lit, and the strike costs nothing.
    windTo(world, 'bolt', 2);
    for (let t = 0; t < 4 && strikes.length === 0; t += DT) {
      const lane = world.beams().find((beam) => beam.form === 'bolt');
      if (lane) park(world, lane.x);
      world.update(DT);
    }
    expect(strikes, 'the bolt came down').toHaveLength(1);
    expect(strikes[0]!.blocked, 'the paddle held the lane').toBe(true);
    expect(world.hp, 'a held bolt was paid for').toBe(99);
    // A held strike buys the grace window any wound would: the second waits it out, as the
    // volley it stands in would. (The window is the world's own; the wait outlasts it.)
    for (let t = 0; t < 1.2; t += DT) world.update(DT);
    // The second: the paddle leaves the lane the moment it is lit, and stands clear.
    windTo(world, 'bolt', 2);
    for (let t = 0; t < 4 && strikes.length === 1; t += DT) {
      const lane = world.beams().find((beam) => beam.form === 'bolt');
      if (lane) park(world, lane.x > 360 ? 60 : 660);
      world.update(DT);
    }
    expect(strikes).toHaveLength(2);
    expect(strikes[1]!.blocked, 'the paddle left the lane').toBe(false);
    expect(world.hp, 'a bolt nobody held was paid for').toBe(98);
  });

  it('keeps a cube of six faces about her, one gone for every blow it takes — and it comes again', () => {
    const ward = HIYORI.ward!;
    expect(ward.shape).toBe('cube');
    expect(ward.faces).toBe(6);
    // Six blows it takes whole; the seventh of its faces is none, and it is gone.
    const world = makeStand(55);
    play(world);
    const her = world.character!;
    // Formed whole: a blow while the weave is still forming spends no face, so the test waits
    // out the forming before it strikes.
    her.state.ward = { t: 2, dur: ward.dur, faces: ward.faces, max: ward.faces, gone: [] };
    const raised: number[] = [];
    world.events.on('ward', (event) => {
      if (event.kind === 'raise') raised.push(event.faces);
    });
    her.attackCd = 999;
    const broke: number[] = [];
    world.events.on('ward', (event) => {
      if (event.kind === 'break') broke.push(event.faces);
    });
    for (let blow = 0; blow < 6; blow++) {
      const standing = world.characterDiscs();
      expect(standing.length, 'something standing to strike').toBeGreaterThan(0);
      const before = her.state.integrity;
      world.strikeCharacterDisc(standing[0]!, 24, 0, -1, standing[0]!.x, standing[0]!.y);
      // Every blow the cube takes whole costs her nothing: no wear, no gauge.
      expect(her.state.integrity, `blow ${blow + 1} cost her nothing`).toBe(before);
      if (blow < 5) expect(her.state.ward?.faces, `blow ${blow + 1} took a face`).toBe(5 - blow);
    }
    // The sixth spends the last face and the cube breaks with it — six blows, six faces.
    expect(her.state.ward).toBeNull();
    expect(broke).toEqual([0]);
    // And it is raised again on its own clock.
    for (let t = 0; t < ward.every + ward.dur + 2 && raised.length === 0; t += DT) world.update(DT);
    expect(raised, 'the cube was raised again').toHaveLength(1);
    // The renderer's shape reads it off her def, whole.
    expect(her.def.ward?.shape).toBe('cube');
  });

  it('turns her clock back once, at the last picture — and never twice', () => {
    const world = makeStand(55);
    play(world);
    const her = world.character!;
    const rewound: { from: number | null; to: number | null; gained: number }[] = [];
    world.events.on('rewind', (event) =>
      rewound.push({ from: event.from, to: event.to, gained: event.gained }),
    );
    wearTo(world, 5);
    // The clock hangs a breath before it turns: told of, for a turn of the wheel is a thing to
    // watch for.
    expect(rewound).toHaveLength(0);
    her.attackCd = 999;
    for (let t = 0; t < HIYORI.rewind!.delay + 1 && rewound.length === 0; t += DT) world.update(DT);
    expect(rewound, 'the clock turned back').toHaveLength(1);
    expect(rewound[0]!.from).toBe(5);
    expect(rewound[0]!.gained, 'a quarter of her came back').toBeGreaterThan(0.15);
    expect(rewound[0]!.gained).toBeLessThan(0.35);
    // The pictures ease back with the gauge — one or two of them — and her phase is not given
    // back: what the fight taught her stays learned.
    expect(her.state.stage).toBeLessThan(5);
    expect(her.state.stage).toBeGreaterThanOrEqual(2);
    expect(her.state.phase).toBe(4);
    expect(her.rewound).toBe(true);
    // Wear her to the last picture again: the clock has turned once, and never turns twice.
    wearTo(world, 5);
    for (let t = 0; t < HIYORI.rewind!.delay + 1; t += DT) world.update(DT);
    expect(rewound, 'the clock turns once only').toHaveLength(1);
  });

  it('gives back the least standing first, a state at a time — the picture going back with her', () => {
    const boss = startCharacterBoss(HIYORI);
    // Wear her below the mark the clock turns back to, whole states at a time.
    boss.state.look.skirt!.state = 'destroyed';
    boss.state.look.body!.state = 'damaged_2';
    boss.state.look.head!.state = 'damaged_1';
    settleForTest(boss);
    expect(boss.state.integrity).toBeLessThan(0.25);
    const before = boss.state.integrity;
    const gained = rewindCharacter(boss, 0.25);
    expect(gained).toBeGreaterThan(0.01);
    // The least standing first: the skirt, gone entirely, is the one that comes back — worn,
    // never whole.
    expect(boss.state.look.skirt!.state).not.toBe('intact');
    expect(boss.state.integrity).toBeGreaterThan(before);
    expect(boss.state.integrity).toBeGreaterThanOrEqual(0.25 - 1e-9);
    // With nothing of her left at all, the clock still brings her back to the mark — and what it
    // brings back is worn, every piece of it.
    boss.state.look.head!.state = 'destroyed';
    boss.state.look.skirt!.state = 'destroyed';
    boss.state.look.body!.state = 'destroyed';
    settleForTest(boss);
    expect(boss.state.integrity).toBe(0);
    rewindCharacter(boss, 0.25);
    expect(boss.state.look.head!.state).not.toBe('intact');
    expect(boss.state.integrity).toBeGreaterThanOrEqual(0.25 - 1e-9);
  });

  it('mends the wall as her sisters hold it over the field, a little sooner once her third phase has come', () => {
    const forge = HIYORI.reforge!;
    expect(forge).not.toBeNull();
    expect(forge.late).toBeLessThan(forge.every);
  });
});

describe('日和 in words', () => {
  it('has her plate in every language, every line filled', () => {
    for (const table of [zh, en, ja, ko]) {
      const plate = table.characterBoss.hiyori;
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

  it('names her devices as the sisters name their arms, in every language', () => {
    expect(zh.characterBoss.hiyori.lines.skillGale).toContain('得墨忒耳');
    expect(zh.characterBoss.hiyori.lines.skillBolt).toContain('古钟');
    expect(zh.characterBoss.hiyori.lines.skillTempest).toContain('风暴');
    expect(en.characterBoss.hiyori.lines.skillGale).toContain('Demeter');
    expect(en.characterBoss.hiyori.lines.skillBolt).toContain('Clockbolt');
    expect(en.characterBoss.hiyori.lines.skillTempest).toContain('Tempest');
    for (const table of [ja, ko]) {
      const cries = table.characterBoss.hiyori.lines;
      expect((cries.skillGale ?? '').length).toBeGreaterThan(0);
      expect((cries.skillBolt ?? '').length).toBeGreaterThan(0);
      expect((cries.skillTempest ?? '').length).toBeGreaterThan(0);
      expect((cries.skillCube ?? '').length).toBeGreaterThan(0);
      expect((cries.skillRewind ?? '').length).toBeGreaterThan(0);
    }
  });

  it('keeps the platform review vocabulary (AGENTS.md §2.7): a gentle dreamer who asked to be what she is, and nothing else', () => {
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
      // the doubles the rewrites taught us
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

/** Recomputes the gauge and the picture after a test has set the parts by hand. */
function settleForTest(boss: ReturnType<typeof startCharacterBoss>): void {
  boss.state.integrity =
    boss.def.parts.reduce((sum, part) => {
      const look = boss.state.look[part.id]!;
      if (look.state === 'destroyed') return sum;
      const step = look.state === 'intact' ? 0 : look.state === 'damaged_1' ? 1 : 2;
      return sum + part.weight * (1 - step / 3);
    }, 0) + 0;
  boss.state.stage = stageOf(boss.def, boss.state.integrity);
}

// The ward's state type, for the renderer's sake: one import, one assertion of its shape.
const _wardShape: WardState['gone'] = [];
void _wardShape;
