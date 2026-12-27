import { describe, expect, it } from 'vitest';
import { Session } from '../src/game/session';
import { MAX_BALLS } from '../src/game/config';
import { FUSIONS, completesFusion, matchingFusions, trickKind, type FusionId } from '../src/game/fusion';
import { TrickPlay } from '../src/game/tricks';
import { arcadeConfig, arcadeOpen, ArcadeRun } from '../src/game/arcade';
import {
  freshResearch,
  PATHS,
  restoreResearch,
  skillSlots,
  validSkills,
  type PathId,
} from '../src/game/research';
import { trainingSessionOptions } from '../src/game/training';
import { explode, onBallHitBrick } from '../src/game/combat';
import { UPGRADE_MAP } from '../src/game/upgrades/defs';
import { meetsRequires } from '../src/game/upgrades/draft';
import { worldIsFinite } from './sim';

function field(...skills: PathId[]) {
  const s = new Session('campaign', 42, { tricks: true });
  s.start();
  const w = s.world;
  while (w.state === 'intro') s.update(1 / 60);
  if (skills.length) w.tricks = new TrickPlay(w, skills);
  const play = w.tricks!;
  const ball = w.balls[0]!;
  const land = (offset = 0, speed = 0) => {
    w.paddle.vx = speed;
    ball.x = w.paddle.x + w.paddle.halfW * offset;
    w.paddleBounce(ball);
  };
  return { s, w, play, ball, land };
}

describe('special returns', () => {
  it('separates simultaneous hits, ignores children, and reserves the charge for the next live return', () => {
    const { w, play, ball, land } = field();
    land();
    land();
    expect(play.charge).toBe(1);
    w.time += 1;
    land(0.85);
    expect(play.charge).toBe(1);
    land();
    expect(play.charge).toBe(1);
    w.paddle.x += 14;
    play.update();
    w.paddle.x -= 14;
    land();
    land();
    expect(play.armed).toBe(false);
    expect(play.charge).toBe(2);
    w.time += 0.5;
    expect(play.armed).toBe(true);
    for (const ignored of [
      { ...ball, child: true },
      { ...ball, ghost: true },
    ])
      play.catch(ignored, 0, true);
    expect(play.casts).toBe(0);
    land();
    expect(play.flight(ball)).toBe('pierce');
    expect(ball.vx).toBe(0);
    expect(ball.vy).toBe(-ball.speed);
    expect(onBallHitBrick(w, ball, w.bricks[0], 0, 1, ball.x, ball.y)).toBe(true);
    play.wall(ball);
    expect(play.flight(ball)).toBeUndefined();
    land();
    expect(play.charge).toBe(0);
  });
  it.each([-1, 1])('a direction key can spin toward %s at the damped keyboard speed', (side) => {
    const { w, play, ball, land } = field();
    w.input.right = side > 0;
    w.input.left = side < 0;
    w.update(1 / 120);
    expect(Math.abs(w.paddle.vx)).toBeLessThan(900);
    play.charge = 2;
    land(0.5, w.paddle.vx);
    expect(play.flight(ball)).toBe('spin');
    expect(Math.sign(ball.vx)).toBe(side);
  });
  it.each([-1, 1])('fans five children to side %s without exceeding the pool cap', (side) => {
    const { w, play, land } = field();
    play.charge = 2;
    land(0.8 * side);
    const children = w.balls.filter((b) => b.child);
    expect(children.length).toBe(5);
    expect(children.every((b) => b.vy < 0 && b.vx * side > 0 && Number.isFinite(b.ttl))).toBe(true);
    while (w.balls.length < MAX_BALLS - 2) w.balls.push({ ...children[0] });
    w.time += 1;
    play.charge = 2;
    land(0.8 * side);
    expect(w.balls.length).toBe(MAX_BALLS);
  });
  it('a swipe arcs, preserving speed, and bursts once at the first wall', () => {
    const { w, play, ball, land } = field();
    play.charge = 2;
    land(0, 1100);
    expect(trickKind(0, 1100)).toBe('spin');
    const initial = ball.vx;
    play.steer(ball, 0.1);
    expect(ball.vx).toBeGreaterThan(initial);
    expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(ball.speed);
    let n = 0;
    w.events.on('explode', () => n++);
    play.wall(ball);
    play.wall(ball);
    expect(n).toBe(1);
  });
  it('natural fusions use real upgrade pairs and refresh in a live swarm', () => {
    const s = new Session('swarm', 2, { tricks: true });
    s.grant('shock');
    expect(s.world.tricks?.active.size).toBe(0);
    expect(completesFusion(s.run.upgrades, 'split')?.id).toBe('network');
    s.grant('split');
    expect(s.world.tricks?.active.has('network')).toBe(true);
    expect(completesFusion(s.run.upgrades, 'split')).toBeUndefined();
    const normal = new Session('campaign', 21, { tricks: true });
    expect(normal.world.tricks?.charge).toBe(0);
    expect(normal.world.tricks?.active.size).toBe(0);
    expect(
      new Session('campaign', 21, trainingSessionOptions(arcadeConfig('network'))).world.tricks,
    ).toBeUndefined();
  });
  it('holds only normal blasts, drains once and does not lose overflow', () => {
    const { w, play } = field();
    play.active.add('delay');
    let count = 0;
    w.events.on('explode', () => count++);
    w.timeStop = 0.01;
    for (let i = 0; i < 21; i++) explode(w, 120, 850, 1, 1, 0xffffff, 'normal');
    explode(w, 120, 850, 1, 1, 0xffffff, 'nova');
    expect(count).toBe(4);
    expect(play.pending).toHaveLength(18);
    w.update(1 / 60);
    expect(play.pending).toHaveLength(0);
    expect(count).toBe(22);
  });
});

describe('star abilities', () => {
  it('deduplicates skills, retains the one- and three-star gates, and migrates older trial wins', () => {
    const state = restoreResearch(
      { stars: ['supernova', 'rebound', 'rebound'], bestMs: { supernova: 9, rebound: 40 } },
      [],
      {},
    );
    expect(state.equipped).toHaveLength(1);
    expect(skillSlots(state)).toBe(1);
    expect(arcadeOpen(state, 'master')).toBe(false);
    state.stars.push('perpetuum');
    expect(skillSlots(state)).toBe(2);
    expect(validSkills(state, ['pinpoint', 'supernova', 'supernova', 'rebound', 'perpetuum'])).toEqual([
      'supernova',
      'rebound',
    ]);
    expect(arcadeOpen(state, 'master')).toBe(false);
    state.stars = PATHS.map((p) => p.id);
    expect(arcadeOpen(state, 'master')).toBe(true);
    state.fusionBest.network = 3003;
    expect(restoreResearch(state, [], {}).fusionBest.network).toBe(3003);
  });
  it('two equipped hit effects work once on the same ball', () => {
    const { w, play, ball, land } = field('recursion', 'supernova');
    let blasts = 0;
    w.events.on('explode', () => blasts++);
    play.charge = 2;
    land();
    play.hit(ball, 360, 600);
    play.hit(ball, 360, 600);
    expect(w.balls.filter((b) => b.child)).toHaveLength(10);
    expect(blasts).toBe(3);
  });
  it('absorbs shards and marks a target for the other balls', () => {
    const { w, play, ball, land } = field('eventhorizon', 'pinpoint');
    play.charge = 2;
    land();
    expect(play.focus).toBeDefined();
    w.shards.push({ x: ball.x, y: ball.y, vx: 1, vy: 1, life: 1, power: 1, color: 1, dead: false });
    play.steer(ball, 1 / 60);
    expect(w.shards[0].dead).toBe(true);
    play.hit(ball, 360, 600);
    expect(w.holes).toHaveLength(1);
    w.time += 2;
    play.update();
    expect(play.focus).toBeUndefined();
  });
  it('caps energy extensions and reflects blocked lights without using parry charges', () => {
    const { w, play, land } = field('perpetuum', 'rebound');
    w.energy = 100;
    w.tryOverdrive();
    const t = w.odT;
    for (let n = 0; n < 9; n++) {
      w.time += 0.6;
      land(0.5);
    }
    expect(w.odT).toBe(t + 3);
    expect(w.odMax).toBe(t + 3);
    play.charge = 2;
    land();
    w.bullets.push({ id: 991, x: w.paddle.x, y: w.paddle.y - 16, vx: 0, vy: 360, r: 7, dead: false });
    w.update(1 / 60);
    expect(w.parries).toBe(1);
    expect(w.parryCharges).toBe(0);
    expect(w.balls.some((b) => b.parry && b.mult > 0)).toBe(true);
  });
});

describe('fusion arena encounters', () => {
  it.each<FusionId | 'master'>([...FUSIONS.map((f) => f.id), 'master'])(
    '%s triggers during actual play and a clear only saves the local time',
    (id) => {
      const state = freshResearch();
      if (id === 'master') state.stars = PATHS.map((p) => p.id);
      expect(arcadeOpen(state, id)).toBe(true);
      const before = structuredClone(state);
      const cfg = arcadeConfig(id);
      const run = new ArcadeRun(id, state);
      for (const [card, level] of Object.entries(cfg.upgrades)) {
        expect(level).toBeLessThanOrEqual(UPGRADE_MAP[card].maxLevel);
        expect(meetsRequires(UPGRADE_MAP[card], cfg.upgrades)).toBe(true);
      }
      const s = new Session('campaign', run.seed, {
        ...trainingSessionOptions(cfg),
        bot: true,
        botSloppy: true,
      });
      run.attach(s);
      const play = s.world.tricks!;
      expect(play.armed).toBe(true);
      s.start();
      for (let frame = 0; frame < 60 * 90 && s.phase === 'playing'; frame++) s.update(1 / 60);
      expect(worldIsFinite(s.world)).toBe(true);
      expect(play.casts).toBeGreaterThan(0);
      if (id === 'master') expect(play.moves.size).toBe(3);
      else {
        expect(matchingFusions(s.run.upgrades).map((f) => f.id)).toEqual([id]);
        expect(play.triggered.has(id)).toBe(true);
      }
      const result = run.finish(state, s);
      expect(result).toMatchObject({ won: true, record: true });
      expect(state).toEqual({ ...before, fusionBest: { [id]: result.timeMs } });
      expect(run.finish(state, s).record).toBe(false);
    },
  );
  it('no personal best on a lost round or incomplete master challenge', () => {
    const state = freshResearch();
    const run = new ArcadeRun('master', state);
    const { s } = field();
    run.attach(s);
    s.phase = 'draft';
    expect(run.finish(state, s).won).toBe(false);
    for (const kind of ['pierce', 'spin', 'fan'] as const) s.world.tricks!.moves.add(kind);
    s.phase = 'over';
    expect(run.finish(state, s).won).toBe(false);
    expect(state.fusionBest).toEqual({});
  });
});
