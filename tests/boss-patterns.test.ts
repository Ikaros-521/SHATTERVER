import { describe, expect, it } from 'vitest';
import { MAX_REBOUNDS, stepFlight, type FlightDrift } from '../src/game/bulletFlight';
import { ARENA_W, WALL } from '../src/game/config';
import { RALLY_LEVELS, RALLY_Y, ringPosition, type BossRally } from '../src/game/bossRally';
import {
  fireAttack,
  INFERNO_BURST,
  INFERNO_RADIUS,
  PATTERNS,
  PATTERN_LEVELS,
  type BeamSpec,
  type ChargeTell,
  type PlungeSpec,
  type FieldSpec,
  type GaleSpec,
  type ShotContext,
  type StealSpec,
  type WaveSpec,
} from '../src/game/bossShots';
import type { BossDisc } from '../src/game/character';
import { HIYOU } from '../src/game/hiyou';
import { VESPER } from '../src/game/vesper';
import { FOX } from '../src/game/fox';
import { BOSSES } from '../src/game/levels/definitions';
import type { Bullet } from '../src/game/entities';
import { SHOT_PAINTERS } from '../src/render/scene';
import { coverable, lands, landsAt, REACH, type Landing } from './landings';

/**
 * The patterns the ladder brings beyond the aimed three — the fan, the arc, the ring, the sweep,
 * the spiral, the stream — thrown against a recording field and then flown out by the world's own
 * stepping, to land where they land.
 *
 * One property runs through all of them: a pattern is fair here iff a paddle can meet every shot
 * that comes down. For what is aimed, that is a paddle standing where the attack was aimed; for
 * what is laid all round — the ring and the spiral, whose shots ricochet off the walls — it is
 * that every landing is reached from the one before it, and no two land at once out of one
 * paddle's reach (`coverable`, `landings.ts`). What touches the player's own shots instead of
 * throwing against them — the song's row of tells, the jamming dome, the theft — is held to its
 * own tells: the field is told of before it stands, and the marks are seen before they fall.
 */

const DT = 1 / 60;
const PADDLE_Y = 890;

/** One wave an attack has queued: when it is due, what it was told of before it, and — where her wings fold in on it — that they do. */
interface Due {
  in: number;
  fire: (ctx: ShotContext, parts: readonly BossDisc[]) => void;
  windup?: ChargeTell;
}

interface Record {
  ctx: ShotContext;
  spawned: Bullet[];
  standard: { n: number };
  queued: Due[];
  beams: BeamSpec[];
  fields: FieldSpec[];
  steals: StealSpec[];
  waves: WaveSpec[];
  cleaves: PlungeSpec[];
  gales: GaleSpec[];
}

/** A field that records what is spawned, where the standard shots would go, what is thrown later, what beams, fields, waves and cleaves are told of, and what balls are asked for. */
function field(paddleX = 360, rank = 1, pace = 1): Record {
  const spawned: Bullet[] = [];
  const standard = { n: 0 };
  const queued: Due[] = [];
  const beams: BeamSpec[] = [];
  const fields: FieldSpec[] = [];
  const steals: StealSpec[] = [];
  const waves: WaveSpec[] = [];
  const cleaves: PlungeSpec[] = [];
  const gales: GaleSpec[] = [];
  const ctx: ShotContext = {
    paddle: { x: paddleX, y: PADDLE_Y },
    // Her mouth, as the world hands it down: a fixed stand-in for the tests that sing.
    mouthY: 240,
    level: 5 * (rank + 1),
    rank,
    pace,
    rng: { range: (min, max) => (min + max) / 2 },
    capacity: () => true,
    spawn: (bullet) => spawned.push(bullet),
    shootStandard: () => {
      standard.n++;
    },
    announce: () => {},
    later: (seconds, fire, windup) => {
      queued.push({ in: seconds, fire, windup });
    },
    beam: (spec) => beams.push(spec),
    field: (spec) => fields.push(spec),
    steal: (spec) => steals.push(spec),
    wave: (spec) => waves.push(spec),
    plunge: (spec) => cleaves.push(spec),
    gale: (spec) => gales.push(spec),
  };
  return { ctx, spawned, standard, queued, beams, fields, steals, waves, cleaves, gales };
}

const part = (id: string, x: number, y: number, radius = 30): BossDisc => ({
  id,
  key: -1,
  x,
  y,
  radius,
  state: 'intact',
  defense: 0.2,
});

/** The cauldron on her left, the lamp on her right, and her hat. */
const parts = (): BossDisc[] => [
  part('side.L', 240, 250),
  part('side.R', 480, 250),
  part('head', 360, 130, 24),
];

/** Runs what an attack queued, in the order it comes due, with the parts it is given — as the world does each step. */
function runQueue(record: Record, standing: readonly BossDisc[] = parts()): void {
  while (record.queued.length > 0) record.queued.shift()!.fire(record.ctx, standing);
}

/** Throws an attack whole — now and in its waves — and hands back every shot it put on the field. */
function thrown(attack: Parameters<typeof fireAttack>[2], record = field(), standing = parts()): Bullet[] {
  fireAttack(record.ctx, standing, attack);
  runQueue(record, standing);
  return record.spawned;
}

/** How far a shot swings off the straight line from where it was thrown to where it lands: how much it bows. */
function bowsBy(thrown: Bullet): number {
  const shot = { ...thrown };
  const drift: FlightDrift = { dx: 0, dy: 0 };
  const slope = ((landsAt(thrown) ?? 360) - shot.x) / (PADDLE_Y - shot.y);
  let widest = 0;
  for (let i = 0; i < 900 && shot.y < PADDLE_Y; i++) {
    stepFlight(shot, DT, { x: 360, y: PADDLE_Y }, drift);
    shot.x += shot.vx * DT + drift.dx;
    shot.y += shot.vy * DT + drift.dy;
    widest = Math.max(widest, Math.abs(shot.x - (thrown.x + (shot.y - thrown.y) * slope)));
  }
  return widest;
}

const heading = (shot: Bullet): number => Math.atan2(shot.vy, shot.vx);

describe('what the ladder brings', () => {
  it.each(Object.keys(RALLY_LEVELS))(
    '%s shows reachable marks and lands on them even in a slow field',
    (kind) => {
      for (const pace of [1, 0.65]) {
        for (const paddleX of [68, 215, 360, 535, 652]) {
          const { ctx } = field(paddleX, 3, pace);
          const casts: BossRally[] = [];
          ctx.rally = (move, from, beats) =>
            casts.push({
              kind: move,
              from,
              beats,
              age: 0,
              index: 0,
              origin: { boss: 'warden', move },
            });
          const span = fireAttack(ctx, parts(), { kind });
          expect(casts).toHaveLength(1);
          const rally = casts[0];
          expect(span).toBe(rally.beats[rally.beats.length - 1].at);
          expect(coverable(rally.beats.map(({ at, x }) => ({ t: at, x })))).toBeNull();
          for (const [i, beat] of rally.beats.entries()) {
            const choices = beat.alternate === undefined ? [beat.x] : [beat.x, beat.alternate];
            for (const x of choices) {
              expect(x).toBeGreaterThanOrEqual(WALL + 62);
              expect(x).toBeLessThanOrEqual(ARENA_W - WALL - 62);
              const point = ringPosition(rally, i, x, beat.at);
              expect(point.x).toBeCloseTo(x);
              expect(point.y).toBeCloseTo(RALLY_Y);
              for (let t = 0; t < beat.at; t += 0.05) {
                const pos = ringPosition(rally, i, x, t);
                expect(pos.x).toBeGreaterThanOrEqual(WALL + 16);
                expect(pos.x).toBeLessThanOrEqual(ARENA_W - WALL - 16);
                expect(pos.y).toBeLessThan(RALLY_Y);
              }
            }
          }
        }
      }
    },
  );

  it('has a pattern behind every kind the bosses name, a rung for every pattern, and a painter for every shot', () => {
    const tables = [HIYOU.attacks, VESPER.attacks, FOX.attacks, ...BOSSES.map((boss) => boss.attacks ?? [])];
    expect(tables.flat().length).toBeGreaterThan(10);
    for (const attack of tables.flat()) {
      expect(PATTERNS[attack.kind], attack.kind).toBeTypeOf('function');
      expect(PATTERN_LEVELS[attack.kind], `${attack.kind}'s rung`).toBeTypeOf('number');
      if (attack.shot?.visual)
        expect(SHOT_PAINTERS[attack.shot.visual], attack.shot.visual).toBeTypeOf('function');
    }
    for (const kind of Object.keys(PATTERNS)) expect(PATTERN_LEVELS[kind], kind).toBeTypeOf('number');
  });

  it('a fan closes on the paddle: however many its shots and however deep the level, every one lands within its reach', () => {
    for (const rank of [1, 2, 4, 9]) {
      for (const shots of [3, 5, 7]) {
        const out = thrown({ kind: 'fan', from: ['head'], shots }, field(150, rank));
        expect(out).toHaveLength(shots);
        // Laid symmetrically about the line to the paddle, off to one side of the field...
        const off = out.map((shot) => landsAt(shot)! - 150).sort((a, b) => a - b);
        expect(off[0]).toBeLessThan(0);
        expect(off[off.length - 1]).toBeGreaterThan(0);
        // ...and every one of them inside the paddle's reach where it lands.
        for (const x of off) expect(Math.abs(x), `rank ${rank}, ${shots} shots`).toBeLessThanOrEqual(REACH);
      }
    }
    // Aimed at where the paddle was, as every aimed shot is.
    const [only] = thrown({ kind: 'fan', from: ['head'], shots: 1 });
    expect(landsAt(only!)).toBeCloseTo(360, 0);
  });

  it('an arc throws wide and closes back into a cross: each petal lands within reach, on the far side of the course', () => {
    for (const rank of [1, 3, 6]) {
      const out = thrown({ kind: 'arc', from: ['head'], shots: 4 }, field(500, rank));
      expect(out).toHaveLength(4);
      // Two thrown to either side, mirrored — and each curling back towards the course it was
      // thrown off: towards the side it was not thrown to.
      expect(out.filter((shot) => shot.vx < 0)).toHaveLength(2);
      expect(out.filter((shot) => shot.vx > 0)).toHaveLength(2);
      for (const shot of out) expect(Math.sign(shot.turn!)).toBe(Math.sign(shot.vx));
      // Every one of them comes down inside the paddle's reach, and across the course: what left
      // on the left arrives on the right.
      for (const shot of out) {
        const landing = landsAt(shot);
        expect(landing, `rank ${rank}`).not.toBeNull();
        expect(Math.abs(landing! - 500)).toBeLessThanOrEqual(REACH);
        expect(Math.sign(landing! - 500)).toBe(-Math.sign(shot.vx));
      }
    }
    // It opens before it closes: the petals stand well off the straight way down.
    const [outer] = thrown({ kind: 'arc', from: ['head'], shots: 2 });
    expect(bowsBy(outer!)).toBeGreaterThan(70);
    // And it closes just the same under a Slow Field: the same path, only slower — to within the
    // polygon a step draws, which is twice as fine at half the pace.
    const quick = thrown({ kind: 'arc', from: ['head'], shots: 2 }, field(500, 2));
    const slow = thrown({ kind: 'arc', from: ['head'], shots: 2 }, field(500, 2, 0.5));
    expect(landsAt(slow[0]!)).toBeCloseTo(landsAt(quick[0]!)!, -1);
    expect(Math.hypot(slow[0]!.vx, slow[0]!.vy)).toBeCloseTo(Math.hypot(quick[0]!.vx, quick[0]!.vy) * 0.5, 6);
  });

  it('a ring: its shots laid evenly all round, each on a clock, and every one that comes down is met by standing under her', () => {
    expect(MAX_REBOUNDS).toBe(1);
    const out = thrown({ kind: 'ring', from: ['head'], shots: 8, shot: { radius: 8, visual: 'star' } });
    expect(out).toHaveLength(8);
    const angles = out.map(heading).sort((a, b) => a - b);
    for (let i = 1; i < angles.length; i++) expect(angles[i]! - angles[i - 1]!).toBeCloseTo(Math.PI / 4, 6);
    expect(angles[0]! + Math.PI * 2 - angles[angles.length - 1]!).toBeCloseTo(Math.PI / 4, 6);
    // The muzzle: just under her head, 24 across, at the top of the field.
    const muzzle = 130 + 24 * 0.4;
    for (const shot of out) {
      expect(shot.visual).toBe('star');
      expect('rebounds' in shot, 'not off a wall yet').toBe(false);
      expect(shot.age).toBe(0);
      // On a clock: out past the time the one thrown straight up takes to come back off the
      // ceiling and down, so it is never cut out of the air on its way.
      const pace = Math.hypot(shot.vx, shot.vy);
      expect(shot.ttl).toBeGreaterThan((2 * (muzzle - 6 - 8) + (PADDLE_Y - 6 - 8)) / pace);
    }
    // What comes down, comes down on her column — so the paddle standing under her meets all of
    // it. First the arc under her, the one thrown straight down; then the one thrown straight up,
    // back off the ceiling to where it left; and the pair laid at 45°, each off its side wall and
    // inside one paddle's reach of the other. The other four break on their second wall: the pair
    // thrown along the walls, and the pair thrown up and out.
    const down = out
      .map((shot, at) => ({ at, landing: lands(shot) }))
      .filter((each): each is { at: number; landing: Landing } => each.landing !== null);
    expect(down.map((each) => each.at)).toEqual([0, 1, 4, 7]);
    for (const { at, landing } of down) {
      expect(Math.abs(landing.x - 360), `shot ${at}`).toBeLessThan(REACH);
      expect(landing.t, `shot ${at}: on its clock`).toBeLessThan(out[at]!.ttl!);
    }
    const straightUp = down.find((each) => Math.abs(heading(out[each.at]!) + Math.PI / 2) < 1e-9)!;
    expect(straightUp.landing.x).toBeCloseTo(360, 0);
    const steepest = out.find((shot) => Math.abs(heading(shot) - Math.PI / 2) < 1e-9)!;
    expect(landsAt(steepest)).toBeCloseTo(360, 0);
    // The 45° pair comes off the two side walls together, a paddle's stride apart.
    const pair = down.filter((each) => each.at === 1 || each.at === 7);
    expect(pair[0]!.landing.t).toBeCloseTo(pair[1]!.landing.t, 5);
    expect(Math.abs(pair[0]!.landing.x - pair[1]!.landing.x)).toBeLessThan(2 * REACH - 8);
    expect(coverable(down.map((each) => each.landing))).toBeNull();
    // Not aimed: thrown the same with the paddle off under the other wall.
    const offside = thrown({ kind: 'ring', from: ['head'], shots: 8 }, field(600));
    expect(offside.map(heading)).toEqual(out.map(heading));
    expect(landsAt(offside[0]!)).toBeCloseTo(360, 0);
    // Eight at every rung — the one pattern that does not grow with the rank. A ninth shot is laid
    // at 40°, and its pair comes down 300 apart, one of them through whatever the paddle does.
    for (const rank of [1, 2, 3, 6, 12]) {
      const deep = thrown({ kind: 'ring', from: ['head'] }, field(360, rank));
      expect(deep, `rank ${rank}`).toHaveLength(8);
    }
  });

  it('a ring from wherever a lattice throws it: eight, and what comes down a paddle can meet', () => {
    // The lattice's turrets: a gun's throw under the brick it sits on, at the top of the field and
    // anywhere across it — the body sways from wall to wall. From the middle of the field the pair
    // out and down comes off the two side walls and lands a paddle's stride apart; from beside a
    // wall one of them has the whole field to cross, and breaks on the far wall instead.
    for (const rank of [1, 2, 4, 9]) {
      for (const x of [50, 153, 300, 420, 566, 670]) {
        for (const y of [127, 187]) {
          const where = `rank ${rank}, from (${x}, ${y})`;
          const out = thrown({ kind: 'ring', from: ['turret'] }, field(360, rank), [
            part('turret', x, y, 14),
          ]);
          expect(out, where).toHaveLength(8);
          const down = out
            .map((shot) => lands(shot))
            .filter((landing): landing is Landing => landing !== null);
          expect(down.length, `${where}: what comes down`).toBeGreaterThanOrEqual(3);
          expect(coverable(down), where).toBeNull();
          if (x < 100 || x > 620) continue;
          // From the middle of the field all four come down, the pair together.
          expect(down.length, `${where}: what comes down`).toBe(4);
          const pair = out
            .filter(
              (shot) =>
                shot.vx !== 0 && shot.vy > 0 && Math.abs(Math.abs(shot.vx) - Math.abs(shot.vy)) < 1e-9,
            )
            .map((shot) => lands(shot))
            .filter((landing): landing is Landing => landing !== null);
          expect(pair, `${where}: the pair`).toHaveLength(2);
          expect(pair[0]!.t).toBeCloseTo(pair[1]!.t, 5);
          expect(Math.abs(pair[0]!.x - pair[1]!.x), `${where}: the pair's stride`).toBeLessThan(2 * REACH);
        }
      }
    }
  });

  it('a lanterns: thrown slow to hang, dashing one beat after another, and landing inside the paddle’s reach', () => {
    const shot = { radius: 8, visual: 'foxfire', speed: 110, accel: 800, top: 540, hold: 0.6 };
    for (const rank of [1, 3, 6]) {
      for (const shots of [3, 5, 7]) {
        const out = thrown({ kind: 'lanterns', from: ['head'], shots, shot }, field(150, rank));
        expect(out).toHaveLength(shots);
        for (const lamp of out) {
          // Thrown at a drift, whatever the rank says: it is the dash, not the throw, that
          // carries it down.
          expect(Math.hypot(lamp.vx, lamp.vy)).toBeLessThanOrEqual(126);
          expect(lamp.hold, `rank ${rank}: hung before it dashes`).toBeGreaterThan(0);
          // Aimed, so it lands where the paddle stood.
          expect(Math.abs(landsAt(lamp)! - 150), `rank ${rank}, ${shots} lamps`).toBeLessThanOrEqual(REACH);
        }
        // The dashes come one beat after another: each lamp's hold a step above the one before,
        // so the paddle meets them in order, never all at once.
        const holds = out.map((lamp) => lamp.hold!).sort((a, b) => a - b);
        for (let i = 1; i < holds.length; i++) expect(holds[i]! - holds[i - 1]!).toBeCloseTo(0.16, 6);
      }
    }
    // Grown by the ladder like a fan: one more shot a boss level, seven at most.
    expect(thrown({ kind: 'lanterns', from: ['head'], shot }, field(360, 4))).toHaveLength(6);
  });

  it('a sweep: one column a wave, straight down across the width of the field, a rest column left out', () => {
    const record = field();
    const span = fireAttack(record.ctx, parts(), { kind: 'sweep', from: ['body'] });
    // The curtain is dropped, not thrown: its first column now, the rest one at a time.
    expect(record.spawned).toHaveLength(1);
    expect(record.queued).toHaveLength(9);
    // Its length is its width — nine gaps between ten columns — and nothing gathers before it:
    // the first column falling is its own tell.
    expect(span).toBeCloseTo(9 * 0.34, 6);
    expect(record.queued.every((due) => due.windup === undefined)).toBe(true);
    runQueue(record);
    expect(record.spawned).toHaveLength(9);
    const xs = record.spawned.map((shot) => shot.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);
    expect(xs[0]).toBeGreaterThan(54);
    expect(xs[xs.length - 1]).toBeLessThan(720 - 54);
    for (const shot of record.spawned) {
      expect(shot.vx).toBeCloseTo(0, 6);
      expect(shot.vy).toBeGreaterThan(0);
      expect(shot.age).toBeUndefined();
    }
    // Every column lands where it was dropped, and in the order it was dropped.
    expect(record.spawned.map(landsAt)).toEqual(xs);
    // Two rests leave two more columns out.
    const rested = field();
    thrown({ kind: 'sweep', from: ['body'], gaps: 2 }, rested);
    expect(rested.spawned).toHaveLength(8);
  });

  it('a spiral: three arms wound a wave at a time, each wave turned from the one before, told of first', () => {
    const record = field();
    const span = fireAttack(record.ctx, parts(), { kind: 'spiral', from: ['head'] });
    expect(record.spawned).toHaveLength(0);
    // Four waves where it is first had, 0.34 apart, the first told of by a gathering 0.45 long.
    expect(record.queued.map((due) => due.in)).toEqual([0.45, 0.79, 1.13, 1.47]);
    expect(record.queued[0]!.windup).toEqual({ x: 360, y: 130 + 24 * 0.4 });
    expect(record.queued.slice(1).every((due) => due.windup === undefined)).toBe(true);
    expect(span).toBeCloseTo(0.45 + 3 * 0.34, 6);
    runQueue(record);
    expect(record.spawned).toHaveLength(12);
    for (let wave = 0; wave < 4; wave++) {
      const arms = record.spawned
        .slice(wave * 3, wave * 3 + 3)
        .map(heading)
        .sort((a, b) => a - b);
      // Three arms a third of a turn apart...
      for (let i = 1; i < 3; i++) expect(arms[i]! - arms[i - 1]!).toBeCloseTo((Math.PI * 2) / 3, 6);
      // ...and wound 0.55 from the wave before.
      if (wave > 0) {
        const by =
          ((heading(record.spawned[wave * 3]!) - heading(record.spawned[(wave - 1) * 3]!) + Math.PI * 7) %
            (Math.PI * 2)) -
          Math.PI;
        expect(Math.abs(by)).toBeCloseTo(0.55, 6);
      }
    }
    // Every shot of it is on the ring's clock — laid all round, it may come back off the ceiling —
    // and has not met a wall yet.
    for (const shot of record.spawned) {
      expect('rebounds' in shot).toBe(false);
      expect(shot.ttl).toBeCloseTo(thrown({ kind: 'ring', from: ['head'], shots: 8 })[0]!.ttl!, 6);
    }
    // What comes down of it a paddle can meet: the arms wind, so their landings are one after
    // another — each thrown as long after the one before as its wave was — never two at once out
    // of reach. (The rest breaks on its second wall.)
    const landings: Landing[] = [];
    for (let wave = 0; wave < 4; wave++) {
      for (const shot of record.spawned.slice(wave * 3, wave * 3 + 3)) {
        const landing = lands(shot);
        if (landing) landings.push({ t: landing.t + 0.45 + wave * 0.34, x: landing.x });
      }
    }
    expect(landings.length).toBeGreaterThan(3);
    expect(coverable(landings)).toBeNull();
  });

  it('a stream: one shot a wave, each wave aimed afresh at wherever the paddle has got to', () => {
    const record = field(200);
    const span = fireAttack(record.ctx, parts(), { kind: 'stream', from: ['head'] });
    expect(record.spawned).toHaveLength(1);
    expect(record.queued).toHaveLength(4);
    expect(span).toBeCloseTo(4 * 0.28, 6);
    // The paddle moves between waves, as it does.
    record.ctx.paddle.x = 520;
    runQueue(record);
    expect(record.spawned).toHaveLength(5);
    for (const shot of record.spawned.slice(0, 1)) expect(landsAt(shot)).toBeCloseTo(200, 0);
    for (const shot of record.spawned.slice(1)) expect(landsAt(shot)).toBeCloseTo(520, 0);
  });

  it('a laser: beams told of where they will fall, about where the paddle stood, struck one after another', () => {
    const record = field(300);
    const span = fireAttack(record.ctx, parts(), { kind: 'laser', from: ['head'] });
    // Nothing of a laser flies: the lane lit is the whole of the attack.
    expect(record.spawned).toHaveLength(0);
    expect(record.beams).toHaveLength(1);
    expect(record.beams[0]!.x).toBe(300);
    expect(record.beams[0]!.width).toBeGreaterThan(0);
    expect(record.beams[0]!.damage).toBe(1);
    // How long the attack runs is how long its one lane hangs.
    expect(span).toBeCloseTo(record.beams[0]!.seconds, 6);
    // Deeper, there are three: laid about where the paddle stood, a lane's stride apart, struck
    // one after another, and told of together.
    const deep = field(360, 3);
    fireAttack(deep.ctx, parts(), { kind: 'laser', from: ['head'] });
    expect(deep.beams.map((beam) => beam.x)).toEqual([130, 360, 590]);
    expect(deep.beams.map((beam) => beam.seconds)).toEqual([0.6, 0.82, 1.04]);
    expect(deep.beams.every((beam) => beam.damage === 1)).toBe(true);
    // Told straight down instead, they are laid about her own column, not the paddle's.
    const down = field(600, 1);
    fireAttack(down.ctx, [part('head', 200, 130, 24)], { kind: 'laser', from: ['head'], aim: 'down' });
    expect(down.beams[0]!.x).toBe(200);
    // And where the lanes would crowd a wall they are one.
    const cornered = field(40, 3);
    fireAttack(cornered.ctx, parts(), { kind: 'laser', from: ['head'] });
    const xs = cornered.beams.map((beam) => beam.x);
    expect(xs.length).toBeLessThan(3);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(200);
  });

  it('a wing thrust: one lane told of where the paddle stood and struck once — a lane to every `shots`, and never one more for the rank', () => {
    // On the deepest rank there is: one stroke is one stroke, where the laser's would be three.
    const record = field(300, 9);
    const span = fireAttack(record.ctx, parts(), { kind: 'lance', from: ['skirt', '*'], shot: { tint: 0xd8ccf2 } });
    // Nothing of it flies: the lane lit is the whole of the attack, and a beam's to judge.
    expect(record.spawned).toHaveLength(0);
    expect(record.beams).toHaveLength(1);
    expect(record.beams[0]!.form).toBe('lance');
    expect(record.beams[0]!.x).toBe(300);
    expect(record.beams[0]!.width).toBe(30);
    expect(record.beams[0]!.damage).toBe(1);
    expect(record.beams[0]!.tint).toBe(0xd8ccf2);
    // Told of for most of a second, and running for exactly as long as it hangs.
    expect(record.beams[0]!.seconds).toBeCloseTo(0.8, 6);
    expect(span).toBeCloseTo(0.8, 6);
    // With `shots`, a fan of them: laid about where the paddle stood, a lane's stride apart,
    // struck one after another and told of together.
    const fan = field(360, 1);
    fireAttack(fan.ctx, parts(), { kind: 'lance', from: ['skirt', '*'], shots: 3 });
    expect(fan.beams.map((beam) => beam.x)).toEqual([130, 360, 590]);
    for (const [at, beam] of fan.beams.entries()) expect(beam.seconds).toBeCloseTo(0.8 + at * 0.18, 6);
    expect(fan.beams.every((beam) => beam.form === 'lance')).toBe(true);
    // Nothing is read off its shot but the colour: no shot of it is ever thrown.
    expect(fan.spawned).toHaveLength(0);
  });

  it('a bloom: spots told of low over the paddle’s ground, bursting one after another into showers that fall where they stood', () => {
    const record = field(360, 2);
    const span = fireAttack(record.ctx, parts(), {
      kind: 'bloom',
      from: ['head'],
      shot: { radius: 6, visual: 'mote' },
    });
    // Nothing flies yet: the marks are told of first, low over the middle of the field, about
    // where the paddle stood.
    expect(record.spawned).toHaveLength(0);
    expect(record.queued).toHaveLength(4);
    expect(span).toBeCloseTo(0.6 + 3 * 0.14, 6);
    const delays = record.queued.map((due) => due.in);
    const marks = record.queued.map((due) => due.windup!);
    for (const mark of marks) {
      expect(mark.y, 'low over the field').toBeGreaterThan(300);
      expect(mark.y, 'low over the field').toBeLessThan(600);
      expect(Math.abs(mark.x - 360), 'about the paddle').toBeLessThanOrEqual(320);
    }
    // Each burst is its own spot's shower: five petals that share where it was lit.
    runQueue(record);
    expect(record.spawned).toHaveLength(4 * 5);
    const spots = [...new Set(record.spawned.map((petal) => petal.x))];
    expect(spots).toEqual(marks.map((mark) => mark.x));
    for (const spot of spots)
      expect(record.spawned.filter((petal) => petal.x === spot)).toHaveLength(5);
    // What comes down of it a paddle can meet: the showers arrive in their marks' order, a beat
    // apart, and the petals of one shower land close enough to straddle.
    const landings: Landing[] = [];
    for (const [at, spot] of spots.entries())
      for (const petal of record.spawned.filter((each) => each.x === spot)) {
        const landing = lands(petal);
        if (landing) landings.push({ t: landing.t + delays[at]!, x: landing.x });
      }
    expect(landings.length).toBeGreaterThan(15);
    expect(coverable(landings)).toBeNull();
    // Grown by the ladder like a fan: one more spot a boss level, six at most.
    const early = field(360, 1);
    fireAttack(early.ctx, parts(), { kind: 'bloom', from: ['head'] });
    expect(early.queued).toHaveLength(3);
    const deep = field(360, 9);
    fireAttack(deep.ctx, parts(), { kind: 'bloom', from: ['head'] });
    expect(deep.queued).toHaveLength(6);
  });

  it('a song: poured from her mouth to a patch one paddle wide plus a little, standing there and striking it — and no shot thrown', () => {
    const record = field(240, 2);
    const span = fireAttack(record.ctx, parts(), { kind: 'song', from: ['head'] });
    // Nothing flies: the song is the world's to pour, told of first at her mouth.
    expect(record.spawned).toHaveLength(0);
    expect(record.waves).toHaveLength(0);
    expect(record.queued).toHaveLength(1);
    // Told of where it leaves her: her mouth, fixed to her anchor — not to whichever part of
    // her is standing, which the fight tears off and the stages redraw higher and lower.
    expect(record.queued[0]!.windup!.y).toBeCloseTo(240, 6);
    expect(span).toBeGreaterThan(2);
    runQueue(record);
    expect(record.waves).toHaveLength(1);
    const song = record.waves[0]!;
    // From her mouth to a patch one paddle's width plus a little room to step: never the whole
    // field, never a slit.
    expect(song.fromY).toBeCloseTo(240, 6);
    expect(song.width).toBeGreaterThanOrEqual(100);
    expect(song.width).toBeLessThanOrEqual(180);
    // The patch is a stretch of the paddle's ground, told of before it strikes, and it strikes
    // slow enough to count — each beat costing what a shot past the paddle costs.
    expect(song.y).toBeGreaterThan(500);
    expect(song.depth).toBeGreaterThanOrEqual(80);
    expect(song.travel).toBeGreaterThan(0.3);
    expect(song.span).toBeGreaterThanOrEqual(1.5);
    expect(song.every).toBeGreaterThanOrEqual(0.28);
    expect(song.damage).toBe(1);
    // Clamped inside the walls where the paddle stood near one.
    const cornered = field(30, 1);
    fireAttack(cornered.ctx, parts(), { kind: 'song', from: ['head'] });
    runQueue(cornered);
    expect(cornered.waves[0]!.x).toBeGreaterThan(cornered.waves[0]!.width / 2 - 1);
  });

  it('a plunge: the lane told of at once where the paddle stood, a blade to fall it and stand — and no shot thrown', () => {
    const record = field(240, 2);
    const span = fireAttack(record.ctx, parts(), { kind: 'plunge', from: ['head'] });
    // Nothing flies, and nothing is queued: the lane is the world's to light, now — the telling
    // is part of the strike itself, so the patch is on the ground before the blade moves.
    expect(record.spawned).toHaveLength(0);
    expect(record.beams).toHaveLength(0);
    expect(record.queued).toHaveLength(0);
    expect(record.cleaves).toHaveLength(1);
    const plunge = record.cleaves[0]!;
    // Where the paddle stood, a patch one paddle's width — the song's own — about the paddle's line.
    expect(plunge.x).toBe(240);
    expect(plunge.width).toBeGreaterThanOrEqual(100);
    expect(plunge.width).toBeLessThanOrEqual(180);
    expect(plunge.y + plunge.depth / 2).toBeCloseTo(PADDLE_Y, 6);
    // The blade is a sword's breadth inside it: narrower than the ground it comes down on.
    expect(plunge.blade).toBeLessThan(plunge.width);
    expect(plunge.blade).toBeGreaterThanOrEqual(40);
    // Told of first, for longer than a lane of light hangs: the patch is lit before anything
    // moves, and the fall itself is quick. Then it stands and strikes, slow enough to count.
    expect(plunge.tell).toBeGreaterThanOrEqual(0.9);
    expect(plunge.travel).toBeLessThan(plunge.tell);
    expect(plunge.span).toBeGreaterThanOrEqual(1.5);
    expect(plunge.every).toBeGreaterThanOrEqual(0.28);
    expect(plunge.damage).toBe(1);
    expect(span).toBeCloseTo(plunge.tell + plunge.travel + plunge.span, 6);
    // The light gathers at the lowest point of the part she raises it from.
    expect(plunge.handX).toBeCloseTo(360, 6);
    expect(plunge.handY).toBeCloseTo(130 + 24, 6);
    // Clamped inside the walls where the paddle stood near one.
    const cornered = field(30, 1);
    fireAttack(cornered.ctx, parts(), { kind: 'plunge', from: ['head'] });
    expect(cornered.cleaves[0]!.x).toBeGreaterThan(cornered.cleaves[0]!.width / 2 - 1);
  });

  it('an arrow: the bow drawn in the open — one violet shot at a landing of its own, told of on the ground', () => {
    // The landing is drawn fresh, and it is what the attack is read by: the ground is lit for
    // the whole of the wind-up, at the place the arrow will strike — never at the bow it leaves
    // from, and never on the paddle by right.
    const record = field(360, 2);
    // A fixed landing, so the test reads the whole of the promise: far off the paddle's column.
    record.ctx.rng = { range: () => 120 };
    const span = fireAttack(record.ctx, parts(), { kind: 'arrow', from: ['head'] });
    // Nothing flies yet: the bow is drawn first, and the ground it will strike is lit.
    expect(record.spawned).toHaveLength(0);
    expect(record.queued).toHaveLength(1);
    expect(record.queued[0]!.windup).toEqual({ x: 120, y: PADDLE_Y });
    expect(span).toBeCloseTo(record.queued[0]!.in, 6);
    // Loosed: one arrow, down the line to the place it was promised, carrying its blast with it.
    runQueue(record);
    expect(record.spawned).toHaveLength(1);
    const [shot] = record.spawned;
    expect(shot!.visual).toBe('arrow');
    expect(shot!.detonate).toBe(240);
    expect(shot!.r).toBe(11);
    expect(shot!.damage).toBe(1);
    // No seeking on it: the landing was fixed when the bow came up, and it goes there.
    expect(shot!.seek).toBeUndefined();
    expect(shot!.turn).toBeUndefined();
    // And where it lands is the mark, not the paddle's ground — a place the paddle has to reach.
    const at = landsAt(shot!)!;
    expect(Math.abs(at - 120)).toBeLessThanOrEqual(5);
    expect(Math.abs(at - 360)).toBeGreaterThan(REACH);
  });

  it('an arrow draws its landing across the field, and never onto the paddle it would be free on', () => {
    // The landing comes of the pattern's own dice, so two casts of it need not fall in the same
    // place — and each is told of at its own mark.
    const seen = new Set<number>();
    for (const pick of [0, 0.25, 0.5, 0.75, 1]) {
      const record = field(360, 2);
      record.ctx.rng = { range: (min, max) => min + (max - min) * pick };
      fireAttack(record.ctx, parts(), { kind: 'arrow', from: ['head'] });
      const mark = record.queued[0]!.windup!;
      expect(mark.y).toBe(PADDLE_Y);
      // Inside the walls, and off the paddle's own column for every pick but the one that
      // happens to land on it: the mark is a place to cross to.
      expect(mark.x).toBeGreaterThanOrEqual(WALL + 70);
      expect(mark.x).toBeLessThanOrEqual(ARENA_W - WALL - 70);
      seen.add(mark.x);
    }
    expect(seen.size).toBe(5);
  });

  it('a great fireball: her wings folding in on one shot for over a second — then one enormous ball, at where the paddle stands, with the attack running as long as it is coming', () => {
    const record = field(300, 9);
    const span = fireAttack(record.ctx, parts(), { kind: 'inferno', from: ['body', '*'] });
    // Nothing leaves her while her wings gather it: one shot is told of first, for over a second.
    expect(record.spawned).toHaveLength(0);
    expect(record.queued).toHaveLength(1);
    expect(record.queued[0]!.in).toBeCloseTo(1.1, 6);
    // With no middle of her own handed down, the light gathers at the first part standing for
    // the one she names — and the wings run in to it.
    expect(record.queued[0]!.windup).toEqual({ x: 240, y: 250 + 30 * 0.4, form: 'converge' });
    // Let go: one ball, a little wider than a paddle across, carrying its burst with it.
    runQueue(record);
    expect(record.spawned).toHaveLength(1);
    const [ball] = record.spawned;
    expect(ball!.visual).toBe('inferno');
    expect(ball!.big).toBe(true);
    expect(ball!.r).toBe(INFERNO_RADIUS);
    expect(ball!.burst).toBe(INFERNO_BURST);
    expect(ball!.detonate).toBeUndefined();
    // It answers a place and never re-aims: where the paddle stood as it left her, to the unit.
    expect(Math.abs(landsAt(ball!)! - 300)).toBeLessThan(2);
    // And the attack is as long as its ball is coming — the wind-up and the fall both, the fall
    // reckoned to the frame the world's own stepping brings it to the paddle's line — so that
    // nothing else of hers is told of while it is on its way.
    const fall = lands(ball!)!.t;
    expect(fall).toBeGreaterThan(2.4);
    expect(fall).toBeLessThan(3);
    expect(span).toBeCloseTo(1.1 + fall, 1);
    // Where the world hands down the middle of her, it is there — the gathering and the ball both.
    const heart = field(500, 9);
    heart.ctx.heart = { x: 420, y: 236 };
    fireAttack(heart.ctx, parts(), { kind: 'inferno', from: ['body', '*'] });
    expect(heart.queued[0]!.windup).toEqual({ x: 420, y: 236, form: 'converge' });
    runQueue(heart);
    expect(heart.spawned[0]!.x).toBe(420);
    expect(heart.spawned[0]!.y).toBe(236);
    expect(Math.abs(landsAt(heart.spawned[0]!)! - 500)).toBeLessThan(2);
  });

  it('a jam: a dome of interference told of over her own body, standing a while, throwing nothing', () => {
    const record = field(240);
    const span = fireAttack(record.ctx, parts(), { kind: 'jam', from: ['head'] });
    // Nothing flies, and nothing stands yet: the dome is told of first — over her head's column,
    // not over the paddle's.
    expect(record.spawned).toHaveLength(0);
    expect(record.fields).toHaveLength(0);
    expect(record.queued).toHaveLength(1);
    expect(record.queued[0]!.windup).toEqual({ x: 360, y: 409 });
    expect(span).toBeCloseTo(0.7, 6);
    // Cast, it stands: a bounded dome holding her whole figure, a while, one way round.
    runQueue(record);
    expect(record.fields).toHaveLength(1);
    const dome = record.fields[0]!;
    expect(dome.x).toBe(360);
    expect(dome.y).toBe(409);
    expect(dome.r).toBeGreaterThan(100);
    expect(dome.seconds).toBeGreaterThan(2);
    expect(Math.abs(dome.spin)).toBe(1);
    // Clamped inside the walls where she stands near one.
    const cornered = field(30);
    fireAttack(cornered.ctx, [part('head', 30, 130, 24)], { kind: 'jam', from: ['head'] });
    runQueue(cornered, [part('head', 30, 130, 24)]);
    expect(cornered.fields[0]!.x).toBeGreaterThan(cornered.fields[0]!.r / 2);
  });

  it('a steal: the balls asked for by count, told of a breath, and no shot thrown by the pattern itself', () => {
    const record = field(360, 1);
    const span = fireAttack(record.ctx, parts(), {
      kind: 'steal',
      from: ['head'],
      steals: 3,
      windup: 0.6,
    });
    expect(record.spawned).toHaveLength(0);
    expect(record.queued).toHaveLength(0);
    expect(span).toBeCloseTo(0.6, 6);
    // The world is asked for three balls, told of for the breath the entry names; which balls,
    // and whether there are that many to take, are the world's to keep.
    expect(record.steals).toHaveLength(1);
    expect(record.steals[0]!.count).toBe(3);
    expect(record.steals[0]!.seconds).toBeCloseTo(0.6, 6);
    // Left to its own count, two: what she rewrites, she never rewrites whole.
    const own = field(360, 1);
    fireAttack(own.ctx, parts(), { kind: 'steal', from: ['head'] });
    expect(own.steals[0]!.count).toBe(2);
  });

  it('lets any attack be thrown in waves, with a wind-up told of before the first of them', () => {
    const record = field();
    const span = fireAttack(record.ctx, parts(), {
      kind: 'volley',
      from: ['side.R'],
      shots: 2,
      waves: 3,
      every: 0.4,
      windup: 0.5,
    });
    expect(record.standard.n).toBe(0);
    expect(record.queued.map((due) => due.in)).toEqual([0.5, 0.9, 1.3]);
    expect(record.queued[0]!.windup).toEqual({ x: 480, y: 250 + 30 * 0.4 });
    expect(span).toBeCloseTo(1.3, 6);
    // The later waves leave from the parts the entry names, wherever they stand then: the next
    // one handed the cauldron alone fires nothing, and the two behind it the lamp again.
    record.queued.shift()!.fire(record.ctx, parts().slice(0, 1));
    expect(record.standard.n).toBe(0);
    runQueue(record, parts().slice(1));
    expect(record.standard.n).toBe(4);
  });

  it('grows with the level: more shots, more waves, a tighter rhythm — and never tighter than a paddle can keep up', () => {
    expect(thrown({ kind: 'fan', from: ['head'] }, field(360, 1))).toHaveLength(3);
    expect(thrown({ kind: 'fan', from: ['head'] }, field(360, 6))).toHaveLength(7);
    expect(thrown({ kind: 'arc', from: ['head'] }, field(360, 1))).toHaveLength(4);
    expect(thrown({ kind: 'arc', from: ['head'] }, field(360, 6))).toHaveLength(6);
    const early = field(360, 1);
    const late = field(360, 6);
    fireAttack(early.ctx, parts(), { kind: 'sweep', from: ['body'] });
    fireAttack(late.ctx, parts(), { kind: 'sweep', from: ['body'] });
    // One column has left each of them already.
    expect(early.queued).toHaveLength(9);
    expect(late.queued).toHaveLength(13);
    const last = (record: Record): number => Math.max(...record.queued.map((due) => due.in));
    // The same ten columns at the deeper rung, in the tighter rhythm.
    const ten = field(360, 6);
    fireAttack(ten.ctx, parts(), { kind: 'sweep', from: ['body'], shots: 10 });
    expect(last(ten)).toBeLessThan(last(early));
    const deep = field(360, 99);
    fireAttack(deep.ctx, parts(), { kind: 'stream', from: ['head'] });
    const gaps = deep.queued.map((due) => due.in);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]! - gaps[i - 1]!).toBeGreaterThanOrEqual(0.2 - 1e-9);
  });

  it('fires from the parts it is handed where the entry names none — as a lattice boss leaves it', () => {
    const record = field();
    // From the first of them.
    const [shot] = thrown({ kind: 'fan', shots: 1 }, record);
    expect(shot!.x).toBe(240);
    // A volley: from every one of them.
    thrown({ kind: 'volley', shots: 1 }, record);
    expect(record.standard.n).toBe(3);
    // And from nowhere, with nothing handed over.
    const bare = field();
    thrown({ kind: 'fan', shots: 3 }, bare, []);
    expect(bare.spawned).toHaveLength(0);
  });

  it('stops at the field’s capacity, shot by shot and wave by wave, and never runs past it', () => {
    let room = 5;
    const record = field();
    record.ctx.capacity = () => room-- > 0;
    thrown({ kind: 'spiral', from: ['head'] }, record);
    expect(record.spawned).toHaveLength(5);
    const full = field();
    full.ctx.capacity = () => false;
    expect(thrown({ kind: 'ring', from: ['head'], shots: 8 }, full)).toHaveLength(0);
    expect(thrown({ kind: 'arc', from: ['head'], shots: 4 }, full)).toHaveLength(0);
  });
});
