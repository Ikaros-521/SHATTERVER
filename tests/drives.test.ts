import { describe, expect, it } from 'vitest';
import { arcadeConfig, arcadeOpen, ArcadeRun } from '../src/game/arcade';
import { parseCheckpoint } from '../src/game/checkpoint';
import { ballPower } from '../src/game/combat';
import { MAX_BALLS } from '../src/game/config';
import { DRIVES, driveById, type DriveId } from '../src/game/drives';
import { freshResearch, restoreResearch } from '../src/game/research';
import { Session } from '../src/game/session';
import { trainingSessionOptions } from '../src/game/training';
import { worldIsFinite } from './sim';

const dt = 1 / 60;
function field(id: DriveId, grants: Record<string, number> = {}) {
  const s = new Session('campaign', 17, { starter: { ...driveById(id)!, grants }, tricks: true });
  s.start();
  const w = s.world;
  for (let f = 0; f < 240 && w.state === 'intro'; f++) s.update(dt);
  expect(w.state).toBe('playing');
  w.time = 1;
  return { w, d: w.drive!, ball: w.balls[0]! };
}

function deal(s: Session) {
  for (let frame = 0; frame < 90 * 60 && s.phase === 'playing'; frame++) s.update(dt);
  expect(s.phase).toBe('draft');
  const ids = s.draft.map((card) => card.id);
  expect(new Set(ids).size).toBe(ids.length);
  return ids;
}

describe('primary drives', () => {
  it.each(DRIVES)('$id previews its pair, including after restoring a draft', (drive) => {
    const s = new Session('campaign', 17, { starter: drive, bot: true, tricks: true });
    s.start();
    expect(s.run.upgrades).toEqual({});
    const [first, second] = drive.upgrades;
    expect(deal(s)).toContain(first);
    const cp = parseCheckpoint(JSON.parse(JSON.stringify(s.toCheckpoint(true))))!;
    const resumed = new Session('campaign', 17, { restore: cp, bot: true, tricks: true });
    resumed.start();
    resumed.choose(first);
    expect(resumed.world.drive?.def.id).toBe(drive.id);
    expect(resumed.run.upgrades[first]).toBe(1);
    for (let hand = 2; hand < 4; hand++) resumed.choose(deal(resumed).find((id) => id !== second)!);
    expect(deal(resumed)).toContain(second);
  });

  it('respects choices excluded earlier in the run', () => {
    const s = new Session('campaign', 17, { starter: driveById('starcore'), bot: true });
    s.bans.push('bigball', 'split');
    s.start();
    for (let hand = 1; hand <= 4; hand++) {
      const cards = deal(s);
      expect(cards.some((id) => s.bans.includes(id))).toBe(false);
      s.choose(cards[0]);
    }
  });

  it.each(DRIVES)('$id activates and clears its preset with no stars, saving only a local best', (drive) => {
    const state = freshResearch();
    const run = new ArcadeRun(drive.id, state);
    expect(arcadeOpen(state, drive.id)).toBe(true);
    const s = new Session('campaign', run.seed, {
      ...trainingSessionOptions(arcadeConfig(drive.id)),
      bot: true,
      botSloppy: true,
    });
    run.attach(s);
    let casts = 0;
    s.world.events.on('driveCast', () => casts++);
    s.start();
    for (const card of drive.upgrades) expect(s.run.upgrades[card]).toBeGreaterThan(0);
    deal(s);
    expect(worldIsFinite(s.world)).toBe(true);
    expect(casts).toBeGreaterThan(0);
    const result = run.finish(state, s);
    expect(result).toMatchObject({ won: true, record: true });
    expect(restoreResearch(state, [], {})).toEqual({
      ...freshResearch(),
      fusionBest: { [drive.id]: result.timeMs },
    });
  });

  it('charges a larger star and two independent side stars', () => {
    const { w, d, ball } = field('starcore', { bigball: 1, split: 1 });
    const charge = d.charge;
    d.hit({ ...ball, child: true });
    expect(d.charge).toBe(charge);
    d.hit(ball);
    expect(d.charge).toBeGreaterThan(charge);
    w.paddle.x = 219;
    d.charge = 1;
    d.update(dt);
    expect(d.waves).toHaveLength(3);
    expect(d.waves[0]).toMatchObject({ x: 219, vx: 0, radius: d.starRadius });
    expect(d.waves[1].vx).toBe(-d.waves[2].vx);
    expect(d.waves[0].radius).toBeGreaterThan(field('starcore').d.starRadius);
    expect(d.charge).toBe(0);
  });

  it('limits one wave to one hit per brick and three combo hits even at triple speed', () => {
    const { w, d } = field('starcore');
    w.bricks.splice(6);
    for (const [i, b] of w.bricks.entries())
      Object.assign(b, { x: w.paddle.x, y: 600 - i * 39, hp: 1000, maxHp: 1000, shield: 0 });
    d.charge = 1;
    for (let i = 0; i < 30; i++) d.update(dt * 3);
    expect(w.combo).toBe(3);
    const losses = w.bricks.map((b) => 1000 - b.hp);
    expect(losses[0]).toBeGreaterThan(0);
    expect(new Set(losses).size).toBe(1);
    expect(d.waves).toHaveLength(0);
  });

  it('only a large centre star blocks a light, once during the entire flight', () => {
    for (const bigball of [0, 1]) {
      const { w, d } = field('starcore', { bigball, split: 1 });
      const point = { x: w.paddle.x, y: 670, r: 6, vx: 0, vy: 100, dead: false };
      w.bullets.push(
        { ...point, id: 1, burst: 45 },
        { ...point, id: 2, x: w.paddle.x + 121, y: 430 },
        { ...point, id: 3 },
        { ...point, id: 4, y: 570 },
      );
      d.charge = 1;
      for (let frame = 0; frame < 47; frame++) d.update(dt);
      expect(w.bullets.filter((b) => b.dead).map((b) => b.id)).toEqual(bigball ? [3] : []);
    }
  });

  it('an upgraded flame fan applies burn to an exposed Boss part', () => {
    const s = new Session('campaign', 3, {
      starter: { ...driveById('flarejet')!, grants: { fire: 1 } },
      characterBoss: true,
      level: 10,
    });
    s.start();
    const w = s.world;
    for (let frame = 0; frame < 360 && w.state === 'intro'; frame++) s.update(dt);
    w.paddle.x = w.strikableDiscs()[0].x;
    w.drive!.charge = 1;
    w.drive!.update(dt);
    expect(Object.keys(w.character!.burn)).toHaveLength(1);
  });

  it('only a real catch can launch arcs, with a short swipe window and one shared cooldown', () => {
    const { w, d, ball } = field('crescent');
    d.catch({ ...ball, child: true }, true);
    expect(d.waves).toHaveLength(0);
    w.paddle.vx = 740;
    d.update(dt);
    w.paddle.vx = 0;
    w.time += 0.1;
    w.paddleBounce(ball);
    w.paddleBounce(w.balls[1]);
    expect(d.waves).toHaveLength(2);
    expect(d.waves[0].vx * d.waves[1].vx).toBeLessThan(0);
    w.time += 1.2;
    d.catch(ball, true);
    expect(d.waves).toHaveLength(3);
    const enhanced = field('crescent', { calibration: 1 });
    enhanced.d.catch(enhanced.ball, true);
    expect(enhanced.d.waves).toHaveLength(2);
  });

  it.each(['flarejet', 'tidejet'] as const)('%s clears at most one ordinary light per spray', (id) => {
    const { w, d } = field(id);
    const point = { x: w.paddle.x, y: 720, r: 6, vx: 0, vy: 100, dead: false };
    w.bullets.push(
      { ...point, id: 1, detonate: 40 },
      { ...point, id: 2, burst: 40 },
      { ...point, id: 3, stolen: true },
      { ...point, id: 4, big: true },
      { ...point, id: 5 },
      { ...point, id: 6 },
    );
    d.charge = 1;
    for (let i = 0; i < 96; i++) {
      w.time += dt;
      d.update(dt);
    }
    expect(w.bullets.filter((b) => b.dead).map((b) => b.id)).toEqual([5]);
  });

  it('a stream lifts each main ball once and the speed bonus expires', () => {
    const { w, d, ball } = field('tidejet');
    Object.assign(ball, { x: w.paddle.x, y: 690, vx: 0, vy: ball.speed });
    const speed = w.ballSpeed();
    d.charge = 1;
    w.update(dt);
    expect(ball.vy).toBeLessThan(0);
    expect(ball.speed).toBeGreaterThan(speed);
    ball.vy = ball.speed;
    w.time += 0.7;
    w.update(dt);
    expect(ball.vy).toBeGreaterThan(0);
    expect(ball.speed).toBeCloseTo(speed);
  });

  it('fire catches recharge between sprays and wide expands the fan', () => {
    const { d, ball } = field('flarejet', { wide: 1 });
    expect(d.width).toBeGreaterThan(field('flarejet').d.width);
    const start = d.charge;
    d.catch(ball, true);
    expect(d.charge).toBeGreaterThan(start);
    d.charge = 1;
    d.update(dt);
    d.catch(ball, true);
    expect(d.charge).toBe(0);
  });

  it('a three-ball merge keeps the real pool intact through build refresh and releases after three hits', () => {
    const { w, d, ball } = field('coalesce', { multiball: 1 });
    const count = w.freeBallCount();
    const power = ballPower(w, ball);
    w.balls.forEach((b, i) => Object.assign(b, { x: 352 + i * 6, y: 660 }));
    d.update(dt);
    expect(d.merge?.guests).toHaveLength(2);
    expect(ballPower(w, ball)).toBeGreaterThan(power);
    w.refreshBuild();
    expect(w.balls).toHaveLength(count);
    expect(w.freeBallCount()).toBe(count - 2);
    for (let i = 0; i < 3; i++) d.hit(ball);
    d.update(dt);
    expect(d.merge).toBeUndefined();
    expect(w.freeBallCount()).toBe(count);
    expect(ballPower(w, ball)).toBe(power);
    expect(w.balls.filter((b) => b.child)).toHaveLength(4);
    d.update(dt);
    expect(d.merge).toBeUndefined();
  });

  it('honours the ball cap on timeout and ignores marked balls', () => {
    const { w, d, ball } = field('coalesce');
    w.balls.forEach((b) => Object.assign(b, { x: 352, y: 660 }));
    ball.mark = 2;
    d.update(dt);
    expect(d.merge?.host).not.toBe(ball);
    expect(d.merge?.guests).not.toContain(ball);
    while (w.balls.length < MAX_BALLS - 1) w.balls.push({ ...ball, child: true });
    w.time += 3;
    d.update(dt);
    expect(d.merge).toBeUndefined();
    expect(w.balls).toHaveLength(MAX_BALLS);
  });

  it('losing the host returns its guest without producing extra balls', () => {
    const { w, d, ball } = field('coalesce');
    const count = w.balls.length;
    w.balls.forEach((b) => Object.assign(b, { x: 352, y: 660 }));
    d.update(dt);
    const guest = d.merge!.guests[0];
    w.loseBall(ball);
    w.update(dt);
    expect(guest.alive).toBe(true);
    expect(d.merge).toBeUndefined();
    expect(w.balls).toHaveLength(count);
  });
});
