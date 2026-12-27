import { describe, expect, it } from 'vitest';
import { RNG } from '../src/core/rng';
import { explode } from '../src/game/combat';
import { hasFlight, startFlight } from '../src/game/bulletFlight';
import { PATTERN_LEVELS } from '../src/game/bossShots';
import { WALL } from '../src/game/config';
import { makeBall, type Bullet } from '../src/game/entities';
import { attackLevel, hasAtLevel, latticeAttack } from '../src/game/latticeBoss';
import { BOSSES } from '../src/game/levels/definitions';
import { bossRank, buildLevel } from '../src/game/levels/generator';
import { createRun } from '../src/game/run';
import { HIYOU } from '../src/game/hiyou';
import { VESPER } from '../src/game/vesper';
import { World } from '../src/game/world';
import { TrickPlay } from '../src/game/tricks';
import { coverable, lands, REACH, type Landing } from './landings';

/**
 * The barrage as the game plays it: what a boss has on a level, what it throws turn by turn, what
 * the world does with a shot that flies — and with one that ricochets — and that all of it falls
 * out the same way twice.
 *
 * The patterns on their own are `boss-patterns.test.ts`; how a shot flies on its own is
 * `bullet-flight.test.ts`. Here they meet the world.
 */

const DT = 1 / 60;
const WARDEN = BOSSES.find((boss) => boss.id === 'warden')!;

/** A level stood on. `character`: whether the build shows a character boss where one stands. */
function stand(level: number, character: boolean, bot = true, seed = 11): World {
  const rng = new RNG(seed);
  return new World(createRun('campaign', seed), buildLevel(level, rng), rng.fork(), { bot, character });
}

function play(world: World): void {
  for (let t = 0; world.state !== 'playing' && t < 3; t += DT) world.update(DT);
  expect(world.state).toBe('playing');
}

function step(world: World, seconds: number): void {
  for (let t = 0; t < seconds - 1e-9; t += DT) world.update(DT);
}

/** Hands back the shots new to the field since it was last asked. */
function tally(world: World): () => Bullet[] {
  let top = 0;
  for (const bullet of world.bullets) top = Math.max(top, bullet.id);
  return () => {
    const fresh = world.bullets.filter((bullet) => bullet.id > top);
    for (const bullet of fresh) top = Math.max(top, bullet.id);
    return fresh;
  };
}

/** A lattice fight that will not end: the player too tough to lose and the boss too tough to wear down, `share` of it left for its phase. */
function enduring(world: World, share = 1): void {
  // How much shield a player has and a brick had to begin with are the run's and the plan's to
  // say, and read-only after; a fight that will not end is the test's to set.
  (world as { maxHp: number }).maxHp = 99;
  world.hp = 99;
  const body = world.bricks.filter((brick) => brick.boss);
  (world.boss as { maxHp: number }).maxHp = body.length * 1e9;
  for (const brick of body) {
    const tuned = brick as { maxHp: number; hp: number };
    tuned.maxHp = 1e9;
    tuned.hp = 1e9 * share;
  }
}

/** What a fight threw, by how each sort of shot is drawn — `plain` for the standard diamond — counted. */
function barrage(world: World, seconds: number): Map<string, number> {
  const seen = new Map<string, number>();
  const fresh = tally(world);
  for (let t = 0; t < seconds - 1e-9 && world.state === 'playing'; t += DT) {
    world.update(DT);
    for (const bullet of fresh()) {
      const kind = bullet.big ? 'orb' : (bullet.visual ?? 'plain');
      seen.set(kind, (seen.get(kind) ?? 0) + 1);
    }
  }
  return seen;
}

/** An empty court and no ball in flight: only what a test lets loose itself is on the field. */
function court(bot = false): World {
  const world = stand(1, false, bot);
  play(world);
  for (const brick of world.bricks) {
    brick.baseY = -5000;
    brick.y = -5000;
  }
  for (const ball of world.balls) ball.docked = true;
  return world;
}

let nextId = 900_000;
/** Puts one shot on the field by hand, with a flight where one is named. */
function inject(
  world: World,
  over: Partial<Bullet> = {},
  flight: Parameters<typeof startFlight>[1] = {},
): Bullet {
  const bullet: Bullet = { id: nextId++, x: 360, y: 200, vx: 0, vy: 200, r: 8, dead: false, ...over };
  // A flight only where one is named: the plain shot is given no age, as the patterns give it none.
  if (hasFlight(flight)) startFlight(bullet, flight);
  world.bullets.push(bullet);
  return bullet;
}

describe('the ladder', () => {
  it('counts boss levels from the fifth', () => {
    expect([1, 5, 9, 10, 15, 20, 34, 35].map(bossRank)).toEqual([0, 0, 0, 1, 2, 3, 5, 6]);
  });

  it('keeps each pattern for the rung it stands on, and lets an entry name a level of its own', () => {
    const blank = { from: [] as string[] };
    for (const [kind, rung] of Object.entries(PATTERN_LEVELS)) {
      expect(attackLevel({ ...blank, kind }), kind).toBe(rung);
      expect(hasAtLevel({ ...blank, kind }, rung), `${kind} at ${rung}`).toBe(true);
      expect(hasAtLevel({ ...blank, kind }, rung - 1), `${kind} at ${rung - 1}`).toBe(false);
    }
    expect(attackLevel({ ...blank, kind: 'stream', level: 40 })).toBe(40);
    // A kind nobody has written yet belongs to the first rung: it is not held back for a level.
    expect(attackLevel({ ...blank, kind: 'nonsense' })).toBe(1);
  });

  it('gives a lattice boss its patterns one turn in two and its plain shot between, going round among the ones it has', () => {
    const table = [
      { kind: 'sweep', from: [] as string[] },
      { kind: 'ring', phase: 2, from: [] as string[] },
      { kind: 'stream', level: 30, from: [] as string[] },
    ];
    const round = (level: number, phase: number): string[] => {
      const seen: string[] = [];
      for (let turn = 0; turn < 12; turn++)
        seen.push(latticeAttack({ attackAt: turn, phase }, table, level)?.kind ?? '-');
      return seen;
    };
    // The fifth level: none of it has come to it, and its clock is the plain shot's alone.
    expect(round(5, 4)).toEqual(Array<string>(12).fill('-'));
    // The tenth: the sweep, on its own.
    expect(round(10, 1)).toEqual([
      '-',
      'sweep',
      '-',
      'sweep',
      '-',
      'sweep',
      '-',
      'sweep',
      '-',
      'sweep',
      '-',
      'sweep',
    ]);
    // Its second phase: the ring joins the round.
    expect(round(10, 3)).toEqual([
      '-',
      'sweep',
      '-',
      'ring',
      '-',
      'sweep',
      '-',
      'ring',
      '-',
      'sweep',
      '-',
      'ring',
    ]);
    // The thirtieth: the stream too, and still every other turn.
    expect(round(30, 1)).toEqual([
      '-',
      'sweep',
      '-',
      'stream',
      '-',
      'sweep',
      '-',
      'stream',
      '-',
      'sweep',
      '-',
      'stream',
    ]);
  });
});

describe('boss ring sequences', () => {
  function open(level: number, character: boolean) {
    const world = stand(level, character, false);
    world.tricks = new TrickPlay(world);
    play(world);
    for (const ball of world.balls) ball.docked = true;
    for (let i = 0; i < 240 && !world.rally; i++) world.update(DT);
    expect(world.rally).toBeTruthy();
    return world;
  }

  it.each([5, 10, 15, 20])('offers a counter in the normal level %i wheel', (level) => {
    const world = open(level, true);
    const rally = world.rally!;
    expect(rally.kind).toBe(['bank', 'crossing', 'orbit', 'fork'][level / 5 - 1]);
    const hp = world.hp;
    let blocks = 0;
    world.events.on('rallyBlock', () => blocks++);
    for (let i = 0; i < 300 && world.rally; i++) {
      world.input.x = rally.beats[rally.index].x;
      world.update(DT);
    }
    expect(blocks).toBe(rally.beats.length);
    expect(world.rally).toBeNull();
    expect(world.hp).toBe(hp);
    expect(world.tricks!.charge).toBe(2);
    expect(world.parries).toBe(blocks);
  });

  it.each([10, 15])(
    'lets the paddle leave after the first ring at level %i without charging a trick',
    (level) => {
      const world = open(level, true);
      const hp = world.hp;
      const rally = world.rally!;
      world.input.x = rally.beats[0].x;
      step(world, rally.beats[1].at + 0.1);
      expect(world.rally).toBeNull();
      expect(world.hp).toBe(hp);
      expect(world.blocks).toBe(1);
      expect(world.parries).toBe(1);
      expect(world.tricks!.charge).toBe(0);
    },
  );

  it('keeps an already charged trick usable through the last gold ring', () => {
    const world = open(5, false);
    world.tricks!.charge = 2;
    world.input.x = world.rally!.beats[0].x;
    step(world, 2.2);
    expect(world.parries).toBe(1);
    expect(world.tricks!.armed).toBe(true);
  });

  it('resolves the blue branch alone, with three returns in place of the trick', () => {
    const world = open(20, false);
    const hp = world.hp;
    world.input.x = world.rally!.beats[0].alternate!;
    step(world, 2.3);
    expect(world.hp).toBe(hp);
    expect(world.blocks).toBe(1);
    expect(world.parries).toBe(3);
    expect(world.tricks!.charge).toBe(0);
    expect(world.rally).toBeNull();
  });

  it('freezes the markers with the boss and ends the whole sequence on a single miss', () => {
    const world = open(15, true);
    const rally = world.rally!;
    const hp = world.hp;
    world.timeStop = 1;
    step(world, 0.8);
    expect(rally.age).toBe(0);
    world.input.x = 90;
    step(world, 3.7);
    expect(world.rally).toBeNull();
    expect(world.hp).toBe(hp - 1);
    expect(world.run.hits.at(-1)?.origin).toEqual({ boss: 'vesper', move: 'orbit' });
    expect(world.parries).toBe(0);
  });
});

describe('the lattice bosses through the world', () => {
  it('on the fifth level throws nothing but its plain shot: none of its patterns has come to it', () => {
    const world = stand(5, false);
    play(world);
    enduring(world);
    // It lists five patterns, and has the sweep, the lowest of them, only from the tenth.
    expect(WARDEN.attacks!.length).toBe(5);
    expect(PATTERN_LEVELS.sweep).toBe(10);
    const thrown = barrage(world, 60);
    expect([...thrown.keys()]).toEqual(['plain']);
    expect(thrown.get('plain')).toBeGreaterThan(15);
  });

  it('on the tenth, standing in for a character a build cannot show, has its ring from its second phase and nothing that moves', () => {
    const world = stand(10, false);
    play(world);
    expect(world.boss!.def.id).toBe('solar');
    enduring(world);
    expect([...barrage(world, 25).keys()]).toEqual(['plain']);
    // Two-thirds worn: its second phase, and with it the ring.
    enduring(world, 0.4);
    const thrown = barrage(world, 30);
    expect(thrown.get('mote'), 'the ring').toBeGreaterThanOrEqual(8);
    // Its arcs and its spiral wait for the fifteenth level.
    expect(thrown.has('shard')).toBe(false);
  });

  it('on the fifteenth has what closes as well, and nothing that steers or dashes', () => {
    const world = stand(15, false);
    play(world);
    expect(world.boss!.def.id).toBe('sovereign');
    enduring(world);
    const thrown = barrage(world, 60);
    expect((thrown.get('mote') ?? 0) + (thrown.get('shard') ?? 0)).toBeGreaterThan(20);
    expect(thrown.has('dart')).toBe(false);
    expect(thrown.has('seeker')).toBe(false);
  });

  it('deep in the endless mode has the last rung too: the stream that dashes and the pair that steer', () => {
    // The throne's endless lap: past the campaign the lattice counts its own rungs, and the
    // second of them is its — deep enough for the rung the stream and the pair stand on.
    const world = stand(80, false);
    play(world);
    expect(world.boss!.def.id).toBe('sovereign');
    enduring(world);
    const thrown = barrage(world, 80);
    expect(thrown.get('dart') ?? 0).toBeGreaterThanOrEqual(4);
    expect(thrown.get('seeker') ?? 0).toBeGreaterThanOrEqual(2);
  });

  it('throws a pattern one turn in two, and after one waits at least as long as after its plain shot', () => {
    const world = stand(20, false);
    play(world);
    enduring(world, 0.4);
    const boss = world.boss!;
    const fresh = tally(world);
    const turns: { kind: string; gap: number }[] = [];
    let atTurn = 0;
    for (let frame = 0; frame < 60 * 45 && world.state === 'playing'; frame++) {
      const at = boss.attackAt;
      const phase = boss.phase;
      const room = world.bullets.length < 36;
      world.update(DT);
      // Only what this very frame put on the field.
      const shots = fresh();
      if (boss.attackAt === at) continue;
      const plain = shots.filter((bullet) => !bullet.visual && !bullet.big).length;
      const pattern = shots.filter((bullet) => bullet.visual).length;
      const due = latticeAttack({ attackAt: at, phase }, boss.def.attacks, 20)?.kind ?? '-';
      // A pattern's turn throws no plain shot, and what it throws then is its own first shot —
      // and nothing of the pattern before it: that one has run its whole length by then.
      if (room) {
        expect(plain, `turn ${turns.length}: ${due}, plain shots`).toBe(due === '-' ? 1 : 0);
        expect(pattern > 0, `turn ${turns.length}: ${due}, a pattern's shots`).toBe(due !== '-');
      }
      turns.push({ kind: due, gap: (frame - atTurn) * DT });
      atTurn = frame;
    }
    // Its second phase from the first turn: the lanterns, the sweep and the fan, round and round.
    expect(turns.slice(0, 10).map((turn) => turn.kind)).toEqual([
      '-',
      'lanterns',
      '-',
      'sweep',
      '-',
      'fan',
      '-',
      'lanterns',
      '-',
      'sweep',
    ]);
    // Its clock runs a fifth fast in its second phase, so the plain shot comes round in 2.2 ÷ 1.2
    // seconds. A pattern is not cut short by it: after a sweep — twelve columns at this depth,
    // 0.28 apart — the next turn waits for the whole curtain and half a second more, in real time.
    expect(boss.speed).toBeCloseTo(1.2, 6);
    const plain = boss.def.shootInterval / boss.speed;
    const curtain = 11 * 0.28 + 0.5;
    for (const [at, turn] of turns.slice(1).entries()) {
      expect(turn.gap, `turn ${at + 1}, after ${turns[at]!.kind}`).toBeGreaterThanOrEqual(plain - 2 * DT);
      if (turns[at]!.kind === 'sweep')
        expect(turn.gap, 'after the sweep').toBeGreaterThanOrEqual(curtain - 2 * DT);
    }
  });

  it('keeps throwing its patterns from its middle once every turret of its has been shot away', () => {
    const world = stand(20, false);
    play(world);
    enduring(world, 0.4);
    for (const brick of world.bricks) if (brick.bossRole === 'turret') brick.dead = true;
    const thrown = barrage(world, 30);
    expect((thrown.get('mote') ?? 0) + (thrown.get('dart') ?? 0)).toBeGreaterThan(0);
  });

  it('rings eight from wherever its turret stands, and a paddle can meet everything of it that comes down', () => {
    // 熔阳之心's ring, kept for its second phase, at the tenth where the ladder first gives a
    // lattice the ring: thrown through the world at eight places in the lattice's sway, from
    // whichever of its turrets leads that turn. Eight at that rung as at every other — a ninth
    // would lay its mirrored pair 300 apart.
    for (let phase = 0; phase < 8; phase++) {
      const world = stand(10, false);
      play(world);
      const boss = world.boss!;
      expect(boss.def.id).toBe('solar');
      enduring(world, 0.4);
      boss.phase = 2;
      boss.attackAt = 1;
      boss.shootCd = 0;
      boss.t = (phase / 8) * ((Math.PI * 2) / boss.def.sway);
      const fresh = tally(world);
      let rung: Bullet[] = [];
      for (let t = 0; t < 1 && rung.length === 0; t += DT) {
        world.update(DT);
        // A shot laid all round is the one on a clock.
        rung = fresh().filter((bullet) => bullet.ttl !== undefined);
      }
      const where = `sway ${phase}`;
      expect(rung.length, where).toBe(8);
      // The arc under it and the one back off the ceiling; the pair too unless the turret stands
      // beside a wall, in which case one of them breaks on the far wall.
      const landings = rung.map(lands).filter((landing): landing is Landing => landing !== null);
      expect(landings.length, `${where}: what comes down`).toBeGreaterThanOrEqual(3);
      expect(landings.length, `${where}: what comes down`).toBeLessThanOrEqual(4);
      expect(coverable(landings), where).toBeNull();
    }
  });
});

describe('the told-of and the beams, through the world', () => {
  /** Winds this world's boss to the beams' turn, whichever of the roster stands here: count its place among what this level's phase has opened, and set the wheel to that turn. */
  function itsBeams(world: World): void {
    const boss = world.boss!;
    const open = (boss.def.attacks ?? []).filter(
      (attack) => hasAtLevel(attack, world.level.index) && (attack.phase ?? 1) <= boss.phase,
    );
    const at = open.findIndex((attack) => attack.kind === 'laser');
    expect(at, 'the beams are among what this depth has opened').toBeGreaterThanOrEqual(0);
    boss.attackAt = at * 2 + 1;
    boss.shootCd = 0;
    for (let t = 0; t < 2 && world.beams().length === 0; t += DT) world.update(DT);
    expect(world.beams().length, 'lanes lit').toBe(3);
  }

  it('strikes its told-of beams where they were lit, met like any strike: the held lane blocks, an unheld lane pays', () => {
    const under = stand(30, false, false);
    play(under);
    enduring(under);
    const aside = stand(30, false, false);
    play(aside);
    enduring(aside);
    itsBeams(under);
    itsBeams(aside);
    const [left, middle] = under.beams();
    // Holding the first lane to strike blocks it outright: no shield, and the event says so. The
    // later lanes strike unheld ground — but they fall inside the grace window that first tell
    // opened, so a held soonest lane is a whole volley met.
    const told: { blocked?: boolean }[] = [];
    under.events.on('beam', (e) => told.push(e));
    under.input.x = left!.x;
    for (let t = 0; t < 2 && under.beams().length > 0; t += DT) under.update(DT);
    expect(under.hp).toBe(99);
    expect(told.map((e) => e.blocked)).toEqual([true, false, false]);
    // Holding a later lane instead: the first lane to strike lands where no paddle holds it and
    // costs once — the held lane blocks, the last rides the grace window.
    const seen: { blocked?: boolean }[] = [];
    aside.events.on('beam', (e) => seen.push(e));
    aside.input.x = middle!.x;
    for (let t = 0; t < 2 && aside.beams().length > 0; t += DT) aside.update(DT);
    expect(aside.hp).toBe(98);
    expect(seen.map((e) => e.blocked)).toEqual([false, true, false]);
  });

  it('is met by holding, not by leaving: a paddle clear of every lane pays for the ground none of them held', () => {
    const world = stand(30, false, false);
    play(world);
    enduring(world);
    itsBeams(world);
    // Between the lanes, as a player who read the lanes as something to step out of would be.
    const [left, middle] = world.beams();
    const spot = (left!.x + middle!.x) / 2;
    world.paddle.x = spot;
    world.paddle.targetX = spot;
    for (let t = 0; t < 2 && world.beams().length > 0; t += DT) world.update(DT);
    expect(world.hp).toBe(98);
  });

  it('the marks hang low over the paddle’s ground and burst into showers, five petals to a mark', () => {
    // The furnace's own endless lap: the second lattice rung past the campaign is its, deep
    // enough that its marks have long come to it.
    const world = stand(70, false);
    play(world);
    enduring(world);
    expect(world.boss!.def.id).toBe('solar');
    // The furnace's second pattern turn at this depth is its marks.
    const boss = world.boss!;
    boss.attackAt = 3;
    boss.shootCd = 0;
    for (let t = 0; t < 2 && world.charges().length === 0; t += DT) world.update(DT);
    const tells = world.charges();
    expect(tells.length, 'every mark told of').toBe(6);
    for (const tell of tells) expect(tell.y, 'low over the field').toBeLessThan(600);
    // Six marks at this depth, five petals each — and nothing but the marks until they burst.
    const fresh = tally(world);
    expect(fresh()).toHaveLength(0);
    let motes = 0;
    for (let t = 0; t < 3 && motes < 30; t += DT) {
      world.update(DT);
      motes += fresh().filter((bullet) => bullet.visual === 'mote').length;
    }
    expect(motes).toBe(30);
  });
});

describe('the small bosses’ guns', () => {
  it('a turret brick throws the bosses’ patterns on its own third turn, once the ladder gives it them', () => {
    const world = stand(21, false);
    play(world);
    const turret = world.bricks.find((brick) => brick.type === 'turret' && !brick.boss);
    expect(turret, 'the twenty-first level fields a turret').toBeTruthy();
    // It will live to its pattern turn: the fight is the clock's, not the paddle's — and the
    // other guns hold their fire, so what the tally catches is this one gun's own throw.
    const tough = turret! as { maxHp: number; hp: number };
    tough.maxHp = 1e9;
    tough.hp = 1e9;
    for (const other of world.bricks)
      if (other !== turret && other.type === 'turret' && !other.boss) other.shootCd = 9999;
    const fresh = tally(world);
    // Its pattern turn is offset by its id: the first of its turns where the two sum to three.
    const patternTurn = 3 - (turret!.id % 3);
    for (let t = 0; t < 25 && turret!.shots < patternTurn && world.state === 'playing'; t += DT)
      world.update(DT);
    expect(turret!.shots, 'its pattern turn came round').toBe(patternTurn);
    // The sprinkle: three stars of its own colour, from where it stands — and its plain shot
    // keeps the turns between, as the bosses' plain shot does.
    expect(fresh().filter((bullet) => bullet.visual === 'mote')).toHaveLength(3);
  });
});

describe("a character's barrage through the world", () => {
  const ringOf = (def: typeof VESPER): number => def.attacks.findIndex((attack) => attack.kind === 'ring');

  it('tells of her ring before it leaves — a gathering where it will come from, in her colour — and rings it out as the gathering closes', () => {
    const world = stand(15, true);
    play(world);
    const her = world.character!;
    her.state.phase = 3;
    her.attackAt = ringOf(VESPER);
    her.attackCd = 0;
    const told: number[] = [];
    world.events.on('charge', (event) => told.push(event.seconds));
    const fresh = tally(world);
    // A shot laid all round is the one on a clock: it may yet come back off the ceiling.
    const laid = (bullet: Bullet): boolean => bullet.ttl !== undefined;
    world.update(DT);
    expect(told).toEqual([0.45]);
    const gathering = world.charges();
    expect(gathering).toHaveLength(1);
    expect(gathering[0]!.whole).toBe(0.45);
    expect(gathering[0]!.left).toBeLessThanOrEqual(0.45);
    expect(gathering[0]!.left).toBeGreaterThan(0.4);
    expect(gathering[0]!.color).toBe(VESPER.color);
    // Nothing of it has left her yet.
    expect(fresh().filter(laid)).toHaveLength(0);
    step(world, 0.46);
    const rung = fresh().filter(laid);
    expect(rung).toHaveLength(8);
    expect(world.charges()).toHaveLength(0);
    for (const shot of rung) expect(shot.visual).toBe('star');
  });

  it('rings her ring from wherever she stands, and a paddle can meet everything of it that comes down', () => {
    // Both of hers that the campaign throws — 薇斯珀's at the fifteenth, 绯樱's at the twentieth —
    // each through her own world, at eight places in her sway. The arc under her, the pair off the
    // two side walls together, and the one back off the ceiling: reached one after another, never
    // two at once out of reach. The rest breaks on its second wall.
    for (const [level, def] of [
      [15, VESPER],
      [20, HIYOU],
    ] as const) {
      const at = def.attacks.findIndex((attack) => attack.kind === 'ring');
      for (let phase = 0; phase < 8; phase++) {
        const world = stand(level, true, false);
        play(world);
        const her = world.character!;
        her.state.phase = 3;
        her.attackAt = at;
        her.attackCd = 0;
        her.swayT = (phase / 8) * ((Math.PI * 2) / her.def.swayRate);
        const fresh = tally(world);
        // The gathering first (0.45 seconds), then the ring: one step past it, and nothing else has
        // left her in between.
        step(world, 0.46);
        const rung = fresh().filter((bullet) => bullet.ttl !== undefined);
        expect(rung.length, `${def.id}, sway ${phase}`).toBe(8);
        // Her column: where the one thrown straight down is, and stays.
        // By how each was thrown: the two straight up and down, the two out and down at 45°, and
        // the four that break on their second wall — the two along the side walls and the two
        // thrown up and out.
        const vertical = rung.filter((bullet) => Math.abs(bullet.vx) < 1e-6);
        const outward = rung.filter(
          (bullet) =>
            bullet.vx !== 0 && Math.abs(Math.abs(bullet.vx) - Math.abs(bullet.vy)) < 1e-9 && bullet.vy > 0,
        );
        expect(vertical).toHaveLength(2);
        expect(outward).toHaveLength(2);
        const column = vertical.find((bullet) => bullet.vy > 0)!.x;
        const down = (shots: Bullet[]): Landing[] =>
          shots.map(lands).filter((landing): landing is Landing => landing !== null);
        // The arc under her, and the one back off the ceiling, land on her column...
        const straight = down(vertical);
        expect(straight.length, `${def.id}, sway ${phase}: what comes down`).toBe(2);
        for (const landing of straight) expect(landing.x).toBeCloseTo(column, 0);
        expect(straight[0]!.t).not.toBeCloseTo(straight[1]!.t, 2);
        // ...and the pair off the two side walls lands together, inside one paddle's reach.
        const pair = down(outward);
        expect(pair.length, `${def.id}, sway ${phase}: the pair`).toBe(2);
        expect(pair[0]!.t).toBeCloseTo(pair[1]!.t, 4);
        expect(Math.abs(pair[0]!.x - pair[1]!.x)).toBeLessThan(2 * REACH);
        // All of it, one after another.
        expect(coverable([...straight, ...pair]), `${def.id}, sway ${phase}`).toBeNull();
      }
    }
  });

  it('waits out an attack thrown in waves: her next is due no sooner than a breath after its last shot leaves', () => {
    const world = stand(20, true);
    play(world);
    const her = world.character!;
    her.state.phase = 3;
    her.attackAt = HIYOU.attacks.findIndex((attack) => attack.kind === 'spiral');
    her.attackCd = 0;
    world.update(DT);
    // Six waves 0.28 apart behind a 0.45 gathering: the last leaves at 1.85, and she waits half a
    // second more — though her phase would otherwise have her throw again at 1.8.
    expect(her.attackCd).toBeGreaterThanOrEqual(0.45 + 5 * 0.28 + 0.5 - DT);
    expect(her.attackCd).toBeLessThan(0.45 + 5 * 0.28 + 0.5 + DT);
  });

  it('drops the waves she had thrown when she falls: nothing leaves her after', () => {
    const world = stand(15, true);
    play(world);
    const her = world.character!;
    her.state.phase = 3;
    her.attackAt = ringOf(VESPER);
    her.attackCd = 0;
    world.update(DT);
    expect(world.charges()).toHaveLength(1);
    const fresh = tally(world);
    // Every blow she takes, until nothing of her is standing.
    const ball = makeBall({ x: 360, y: 400, angle: 0, speed: 300, radius: 8, mult: 1 });
    for (let i = 0; i < 4000 && !her.state.defeated; i++) {
      for (const disc of world.characterDiscs())
        world.onCharacterPartHit(ball, disc.key, 0, 1, disc.x, disc.y);
    }
    expect(her.state.defeated).toBe(true);
    expect(world.charges()).toHaveLength(0);
    step(world, 2);
    expect(fresh()).toHaveLength(0);
  });

  it('falls out the same way twice: the same seed plays the same barrage, shot for shot', () => {
    // 灼华's: the gentlest barrage on the ladder, so a starter-less bot lives out the whole window.
    const a = stand(10, true, true, 7);
    const b = stand(10, true, true, 7);
    play(a);
    play(b);
    const digest = (world: World): string =>
      world.bullets
        .map((shot) =>
          [
            shot.x,
            shot.y,
            shot.vx,
            shot.vy,
            shot.visual ?? '',
            shot.age ?? '',
            shot.turn ?? '',
            shot.ttl ?? '',
          ].join(','),
        )
        .join(';') +
      '|' +
      world.character!.attackAt +
      '|' +
      world.paddle.x;
    let compared = 0;
    // Eighteen seconds: a no-build bot does not survive her much longer than that, and it is
    // long enough to have covered her opener and a full round of her round.
    for (let frame = 0; frame < 60 * 18 && a.state === 'playing'; frame++) {
      a.update(DT);
      b.update(DT);
      expect(digest(a), `frame ${frame}`).toBe(digest(b));
      compared++;
    }
    expect(compared).toBe(60 * 18);
  });
});

describe('a shot that flies, through the world', () => {
  it('leaves the plain shot exactly as it was: no age, no field, a straight line', () => {
    const world = court();
    const shot = inject(world, { y: 200, vy: 200 });
    step(world, 0.5);
    expect(shot.dead).toBe(false);
    expect('age' in shot).toBe(false);
    expect(Object.keys(shot).sort()).toEqual(['dead', 'id', 'r', 'vx', 'vy', 'x', 'y']);
    expect(shot.x).toBe(360);
    expect(shot.y).toBeCloseTo(300, 6);
  });

  it('comes back off the ceiling — a shot thrown upwards is on its way to the paddle line again', () => {
    const world = court();
    const bounces: number[] = [];
    world.events.on('bounce', (event) => bounces.push(event.ny));
    const shot = inject(world, { y: 300, vy: -300 });
    step(world, 1.1);
    // Up 286 to the ceiling — met on its 58th frame of the 66, five a frame — and eight frames
    // back down: 40 under it, and falling.
    expect(shot.dead).toBe(false);
    expect(shot.y).toBeCloseTo(14 + 8 * 5, 6);
    expect(shot.vy).toBe(300);
    expect(shot.rebounds).toBe(1);
    // The wall said so, the way the side walls do.
    expect(bounces).toEqual([1]);
    // And it goes on to the paddle, which is standing in its column.
    let blocked = 0;
    world.events.on('bulletPop', (event) => {
      if (event.blocked) blocked++;
    });
    step(world, 3);
    expect(shot.dead).toBe(true);
    expect(blocked).toBe(1);
  });

  it('leaves no shot running along a side wall: turned off it, a flat one is on its way down', () => {
    const world = court();
    const shot = inject(world, { x: WALL + 8 + 4, y: 300, vx: -400, vy: 0 });
    step(world, DT);
    expect(shot.dead).toBe(false);
    expect(shot.vx).toBeGreaterThan(0);
    // Its pace kept, and half of it downwards now.
    expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(400, 6);
    expect(shot.vy).toBeCloseTo(200, 6);
  });

  it('comes apart where it is when its time is up', () => {
    const world = court();
    const pops: boolean[] = [];
    world.events.on('bulletPop', (event) => pops.push(event.blocked));
    const shot = inject(world, { y: 300, vy: 100 }, { ttl: 1 });
    step(world, 0.9);
    expect(shot.dead).toBe(false);
    step(world, 0.2);
    expect(shot.dead).toBe(true);
    expect(pops).toEqual([false]);
  });

  it('bounces off the first wall it meets, and breaks on the next — a pop where it stands, and no third chance', () => {
    const world = court();
    const pops: boolean[] = [];
    world.events.on('bulletPop', (event) => pops.push(event.blocked));
    const tough = inject(world, { x: WALL + 8 + 4, y: 300, vx: -400, vy: 60 });
    const spent = inject(world, { x: WALL + 8 + 4, y: 500, vx: -400, vy: 60, rebounds: 1 });
    step(world, DT);
    expect(tough.dead).toBe(false);
    expect(tough.vx).toBeGreaterThan(0);
    expect(tough.rebounds).toBe(1);
    expect(spent.dead).toBe(true);
    expect(pops).toEqual([false]);
    // The one that bounced is now spent too: the next wall it meets is the end of it. Thrown
    // steeply across, it reaches the other side long before the floor.
    const across = inject(world, { x: 100, y: 150, vx: 400, vy: 60, rebounds: 1 });
    for (let t = 0; t < 2 && !across.dead; t += DT) world.update(DT);
    expect(across.dead).toBe(true);
    expect(across.x).toBeLessThanOrEqual(714 - 8 + 1e-9);
    expect(pops).toEqual([false, false]);
  });

  it('never outstays its welcome, however tight the circle it was thrown into', () => {
    const world = court();
    const shot = inject(world, { y: 400, vy: 240 }, { turn: 6 });
    step(world, 9.9);
    expect(shot.dead).toBe(false);
    step(world, 0.2);
    expect(shot.dead).toBe(true);
  });

  it('weaves on its way down: as far along as a plain shot, and off to the side of it', () => {
    const world = court();
    const straight = inject(world, { x: 300, y: 200, vy: 200 });
    const woven = inject(world, { x: 300, y: 200, vy: 200 }, { sway: 40, swayRate: 4 });
    step(world, 0.4);
    expect(woven.y).toBeCloseTo(straight.y, 6);
    expect(Math.abs(woven.x - straight.x)).toBeCloseTo(40 * Math.sin(1.6), 5);
  });

  it('is blocked by the bot where it lands — a curl, a dart and a seeker alike — though none lands under where it points', () => {
    const shots: [string, Partial<Bullet>, Parameters<typeof startFlight>[1]][] = [
      // Thrown straight down well left of where it comes down: it curls to the right as it falls.
      ['a curl', { x: 450, y: 150, vy: 240 }, { turn: -0.15, ttl: 9 }],
      ['a dart', { x: 300, y: 150, vx: 60, vy: 110 }, { accel: 900, top: 560, hold: 0.8, ttl: 9 }],
      ['a seeker', { x: 150, y: 150, vy: 240 }, { seek: 1.2, turn: 1.6, ttl: 9 }],
    ];
    for (const [name, over, flight] of shots) {
      const world = stand(1, false, true);
      play(world);
      for (const brick of world.bricks) {
        brick.baseY = -5000;
        brick.y = -5000;
      }
      for (const ball of world.balls) ball.docked = true;
      world.bullets.length = 0;
      const hp = world.hp;
      let passed = 0;
      let blocked = 0;
      world.events.on('bulletPass', () => passed++);
      world.events.on('bulletPop', (event) => {
        if (event.blocked) blocked++;
      });
      const shot = inject(world, over, flight);
      for (let t = 0; t < 8 && !shot.dead; t += DT) world.update(DT);
      expect(shot.dead, `${name}: it came down`).toBe(true);
      expect(passed, `${name}: got past the paddle`).toBe(0);
      expect(blocked, `${name}: met by the paddle`).toBe(1);
      expect(world.hp, `${name}: shields`).toBe(hp);
    }
  });

  it('lands where the bot went to meet it, not under where it was thrown: a paddle left standing there is hit', () => {
    // The same curl with nobody at the paddle, left under where it was thrown: it comes down
    // nigh on 180 to the right of there, well outside a paddle's reach.
    const world = court();
    world.paddle.x = 450;
    world.paddle.targetX = 450;
    const hp = world.hp;
    let passed = 0;
    world.events.on('bulletPass', () => passed++);
    const shot = inject(world, { x: 450, y: 150, vy: 240 }, { turn: -0.15, ttl: 9 });
    for (let t = 0; t < 8 && !shot.dead; t += DT) world.update(DT);
    expect(passed).toBe(1);
    expect(world.hp).toBe(hp - 1);
  });

  it('the singularity eats shots only inside the small circle at its core — its wandering reach grinds bricks, not bullets', () => {
    const world = court();
    world.live.singularity = true;
    world.singularity = { t: 0, tick: 0 };
    const pos = world.singularityPos();
    const pops: boolean[] = [];
    world.events.on('bulletPop', (event) => pops.push(event.blocked));
    // One shot parked in the core circle, one parked just outside it but inside the grinding
    // radius: the first dies this frame, the second lives on. Neither one is moving — the
    // singularity comes to them, and its drift over a frame is a hair of the clearing radius.
    const inCore = inject(world, { x: pos.x, y: pos.y, vx: 0, vy: 0 });
    const inGrind = inject(world, { x: pos.x + 80, y: pos.y, vx: 0, vy: 0 });
    step(world, DT);
    expect(inCore.dead).toBe(true);
    expect(pops).toEqual([false]);
    expect(inGrind.dead).toBe(false);
  });
});

describe('the sparse body starves the splash', () => {
  /** Bricks one blast of the campaign's reach takes off a boss, fired where its first body cell sits. */
  function blastTally(level: number): number {
    const world = stand(level, false, false);
    play(world);
    const brick = world.bricks.filter((one) => !one.dead && one.boss)[0]!;
    const before = world.bricks.filter((one) => !one.dead).length;
    explode(world, brick.x, brick.y, 150, 999999, 0xff5c2b, 'normal');
    return before - world.bricks.filter((one) => !one.dead).length;
  }

  it('one blast of the campaign reach takes a pillar off the isles and a wall off the warden', () => {
    // The isles' pillars sit two empty columns apart — 177 world units, more than the spread
    // family's 140–150 and the blast's campaign reach can cross — so its splash lands inside
    // one pillar (measured 11) where the warden's dense wall hands it a whole stretch (22).
    // The chain still jumps the gap; that cost is the design's, not a dilution.
    expect(blastTally(30), 'the isles lose a pillar, not a wall').toBeLessThanOrEqual(14);
    expect(blastTally(5), 'the warden loses a wall').toBeGreaterThanOrEqual(18);
  });

  it('the rhythm window: on its clock the isles stand whole again, until the fillers are knocked out', () => {
    const world = stand(30, false, false);
    play(world);
    const body = world.bricks.filter((one) => !one.dead).length;
    let peak = body;
    for (let t = 0; t < 30; t += DT) {
      world.update(DT);
      peak = Math.max(peak, world.bricks.filter((one) => !one.dead).length);
    }
    // The fillers land inside the body's own empty cells — the corridors included — so the
    // dense window is worth a blast's reach again, and closes as they break.
    expect(peak, 'the fill window stood').toBeGreaterThan(body + 10);
  });
});
