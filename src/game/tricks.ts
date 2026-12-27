import { clamp } from '../core/math';
import { ARENA_W, BALL_RADIUS, MAX_BALLS, WALL } from './config';
import { basePower, explode, hitShard, spawnHole } from './combat';
import { makeBall, type Ball, type Brick, type Hole } from './entities';
import { turnToward } from './guidance';
import { FAN_STEP, matchingFusions, trickKind, trickAngle, type TrickKind, type FusionId } from './fusion';
import type { PathId } from './research';
import type { World } from './world';

interface Flight {
  kind: TrickKind;
  direction: number;
  first: boolean;
  stored: number;
  until: number;
}

type Burst = Parameters<typeof explode>;
type Point = { x: number; y: number };
const CHARGE_GAP = 0.75;
export const ARM_DELAY = 0.4;

/** Each world owns its meter and short-lived effects. Charging and aiming use no gameplay RNG. */
export class TrickPlay {
  charge = 0;
  casts = 0;
  private lastCharge = -Infinity;
  private firstCatchX?: number;
  readonly moves = new Set<TrickKind>();
  private readonly flights = new WeakMap<Ball, Flight>();
  private readonly skills: Set<PathId>;
  reflectUntil = 0;
  extension = 0;
  private extendedAt = -Infinity;
  focus?: Point;
  focusUntil = 0;
  readonly active = new Set<FusionId>();
  readonly triggered = new Set<FusionId>();
  readonly pending: Burst[] = [];
  private nextChain = 0;
  private nextSpark = 0;
  private nextTwin = 0;
  private nextPrism = 0;
  readonly satellites: Point[] = [];
  private readonly links: Ball[] = [];
  private readonly arcs = new Set<number>();

  constructor(
    private readonly w: World,
    skills: readonly PathId[] = [],
  ) {
    this.skills = new Set(skills);
    this.refresh();
  }

  refresh(): void {
    this.active.clear();
    for (const f of matchingFusions(this.w.run.upgrades)) this.active.add(f.id);
  }

  get armed(): boolean {
    return this.charge === 2 && this.w.time >= this.lastCharge + ARM_DELAY;
  }

  /** A completed boss pattern replaces any partial charge, including its movement check. */
  ready(x: number, y: number): void {
    if (this.charge === 2) return;
    this.charge = 2;
    this.firstCatchX = undefined;
    this.lastCharge = this.w.time;
    this.w.events.emit('trickReady', { x, y });
  }

  /** Keyboard movement is frame-damped. A held direction is the equivalent of a swipe. */
  get swipeSpeed(): number {
    const { input, paddle } = this.w;
    if (input.x === null && input.left !== input.right && Math.abs(paddle.vx) > 1)
      return input.right ? 1500 : -1500;
    return paddle.vx;
  }

  eligible(ball: Ball): boolean {
    return ball.alive && !ball.child && !ball.ghost && !ball.docked;
  }

  flight(ball: Ball): TrickKind | undefined {
    return this.flights.get(ball)?.kind;
  }
  clear(ball: Ball): void {
    this.flights.delete(ball);
  }

  catch(ball: Ball, offset: number, perfect: boolean): void {
    const w = this.w;
    this.clear(ball);
    if (!this.eligible(ball) || w.state !== 'playing') return;
    if (
      this.skills.has('perpetuum') &&
      w.odActive &&
      this.extension < 3 &&
      w.time - this.extendedAt >= 0.45
    ) {
      w.odT += 0.5;
      this.extension += 0.5;
      this.extendedAt = w.time;
    }
    if (!this.armed) {
      if (
        !perfect ||
        this.charge === 2 ||
        this.firstCatchX !== undefined ||
        w.time - this.lastCharge < CHARGE_GAP
      )
        return;
      if (this.charge === 0) {
        this.lastCharge = w.time;
        this.charge = 1;
        this.firstCatchX = w.paddle.x;
        w.events.emit('trickCharge', {});
      } else this.ready(ball.x, ball.y);
      return;
    }
    const kind = trickKind(offset, this.swipeSpeed);
    const angle = trickAngle(kind, offset, this.swipeSpeed);
    this.casts++;
    this.moves.add(kind);
    this.charge = 0;
    this.lastCharge = w.time;
    this.flights.set(ball, {
      kind,
      direction: Math.sign(angle),
      first: true,
      stored: 0,
      until: w.time + 2.2,
    });
    ball.vx = Math.sin(angle) * ball.speed;
    ball.vy = -Math.cos(angle) * ball.speed;
    ball.guided = 0;
    if (kind === 'fan') this.scatter(ball, 5, angle, FAN_STEP);
    if (this.skills.has('rebound')) this.reflectUntil = w.time + 2.5;
    if (this.skills.has('pinpoint')) {
      const aim = clamp(ball.x + Math.tan(angle) * 440, WALL, ARENA_W - WALL);
      let best = Infinity;
      this.focus = undefined;
      for (const brick of w.bricks) {
        if (brick.dead || brick.shield > 0) continue;
        const cost = Math.abs(aim - brick.x) - brick.y * 0.2;
        if (cost < best) {
          this.focus = brick;
          best = cost;
        }
      }
      this.focusUntil = w.time + 1.8;
    }
    w.events.emit('trick', { kind, x: ball.x, y: ball.y });
  }

  private scatter(origin: Ball, count: number, center: number, step: number): void {
    const w = this.w;
    for (let i = 0; i < count && w.balls.length < MAX_BALLS; i++) {
      const child = makeBall({
        x: origin.x,
        y: origin.y,
        angle: -Math.PI / 2 + center + (i - (count - 1) / 2) * step,
        speed: origin.speed,
        radius: origin.radius * 0.72,
        child: true,
        mult: 0.42,
        ttl: 2.1,
      });
      w.balls.push(child);
    }
    w.events.emit('split', { x: origin.x, y: origin.y });
  }

  steer(ball: Ball, dt: number): void {
    const w = this.w;
    const f = this.flights.get(ball);
    if (f && w.time > f.until) this.clear(ball);
    else if (f?.kind === 'spin') {
      const angle = Math.atan2(ball.vy, ball.vx) + f.direction * 1.18 * dt;
      ball.vx = Math.cos(angle) * ball.speed;
      ball.vy = Math.sin(angle) * ball.speed;
    }
    if (f?.first && w.time <= f.until && this.skills.has('eventhorizon') && f.stored < 8) {
      for (const part of w.shards) {
        if (part.dead) continue;
        const dx = ball.x - part.x,
          dy = ball.y - part.y;
        const d = Math.hypot(dx, dy);
        if (d > 235) continue;
        if (d < 38) {
          part.dead = true;
          if (++f.stored === 8) break;
        } else {
          part.vx = (dx / d) * 1100;
          part.vy = (dy / d) * 1100;
        }
      }
    }
    if (this.focus && !f && ball.vy < 0) turnToward(ball, this.focus.x, this.focus.y, dt * 5.5);
  }

  hit(ball: Ball, x: number, y: number): void {
    const f = this.flights.get(ball);
    if (!f?.first || this.w.state !== 'playing') return;
    f.first = false;
    const w = this.w;
    const power = basePower(w);
    if (this.skills.has('recursion')) this.scatter(ball, 10, 0, Math.PI / 5);
    if (this.skills.has('eventhorizon')) {
      spawnHole(w, x, y, power);
      explode(w, x, y, 105 + f.stored * 8, power * (1.25 + 0.3 * f.stored), 0xb895ff, 'hole');
    }
    if (this.skills.has('supernova')) {
      explode(w, x, y, 128, power * 2.4, 0xff8656, 'nova');
      for (const side of [-1, 1]) explode(w, x + side * 125, y, 76, power, 0xffbd47, 'normal');
    }
  }

  wall(ball: Ball): void {
    const kind = this.flight(ball);
    if (!kind) return;
    this.clear(ball);
    if (kind === 'spin' && this.w.state === 'playing')
      explode(this.w, ball.x, ball.y, 164, basePower(this.w) * 1.65, 0xff88db, 'nova');
  }

  private announce(id: FusionId): void {
    if (this.triggered.has(id)) return;
    this.triggered.add(id);
    this.w.events.emit('fusion', { id });
  }

  /** Only normal blast events are held. Overflow plays immediately. */
  hold(burst: Burst): boolean {
    if (this.pending.length >= 18) return false;
    this.announce('delay');
    this.pending.push(burst);
    return true;
  }

  release(): void {
    const bursts = this.pending.splice(0);
    for (const burst of bursts) explode(...burst);
  }

  expired(ball: Ball): void {
    const w = this.w;
    if (
      !this.active.has('fireworks') ||
      ball.clone ||
      ball.parry ||
      w.state !== 'playing' ||
      w.time < this.nextSpark
    )
      return;
    this.nextSpark = w.time + 0.1;
    this.announce('fireworks');
    explode(w, ball.x, ball.y, 55, basePower(w) * 0.65, 0xff9552, 'normal');
  }

  collapse(hole: Hole): void {
    if (!this.active.has('collapse')) return;
    this.announce('collapse');
    explode(this.w, hole.x, hole.y, 148, hole.power * 2.7, 0xc89eff, 'nova');
  }

  refract(target: Brick, power: number): void {
    const w = this.w;
    if (!this.active.has('crystal') || target.frostT <= 0 || w.time < this.nextPrism) return;
    this.nextPrism = w.time + 0.3;
    this.announce('crystal');
    // One ray per quadrant, aimed at the nearest other brick in that sector.
    const rays: (Brick | undefined)[] = [];
    const distances = [Infinity, Infinity, Infinity, Infinity];
    for (const b of w.bricks) {
      if (b.dead || b === target) continue;
      const dx = b.x - target.x,
        dy = b.y - target.y;
      const slot = (dx > 0 ? 1 : 0) + (dy > 0 ? 2 : 0);
      const d = dx * dx + dy * dy;
      if (d < distances[slot]) {
        distances[slot] = d;
        rays[slot] = b;
      }
    }
    for (const b of rays) {
      if (!b) continue;
      w.events.emit('laser', { x0: target.x, y0: target.y, x1: b.x, y1: b.y, color: 0x81fff1 });
      hitShard(w, b, b.x, b.y, power * 0.8);
    }
  }

  update(): void {
    const w = this.w;
    if (this.focus && (w.time >= this.focusUntil || ('dead' in this.focus && this.focus.dead)))
      this.focus = undefined;
    if (!w.odActive) this.extension = 0;
    if (w.state !== 'playing') return;
    // A short move and return counts. Parking under a vertical bounce never fills both pips.
    if (this.firstCatchX !== undefined && Math.abs(w.paddle.x - this.firstCatchX) >= BALL_RADIUS)
      this.firstCatchX = undefined;
    if (this.active.has('network') && w.time >= this.nextChain) this.network();
    if (this.active.has('twins')) this.twins();
    else this.satellites.length = 0;
  }

  private network(): void {
    const w = this.w;
    this.nextChain = w.time + 0.36;
    const links = this.links;
    links.length = 0;
    for (const b of w.balls) {
      if (b.alive && !b.docked && !b.ghost) links.push(b);
      if (links.length >= 5) break;
    }
    this.arcs.clear();
    const power = basePower(w) * 0.42;
    for (let i = 1; i < links.length; i++) {
      const a = links[i - 1],
        b = links[i];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const d = dx * dx + dy * dy;
      if (d < 32 * 32) continue;
      this.announce('network');
      w.events.emit('bolt', { x0: a.x, y0: a.y, x1: b.x, y1: b.y, color: 0x65ddff });
      for (const brick of w.bricks) {
        if (brick.dead || this.arcs.has(brick.id)) continue;
        const t = clamp(((brick.x - a.x) * dx + (brick.y - a.y) * dy) / d, 0, 1);
        if (
          Math.abs(a.x + dx * t - brick.x) > brick.w / 2 + 3 ||
          Math.abs(a.y + dy * t - brick.y) > brick.h / 2 + 3
        )
          continue;
        this.arcs.add(brick.id);
        hitShard(w, brick, brick.x, brick.y, power);
      }
    }
  }

  private twins(): void {
    const w = this.w;
    const leader = w.balls.find((b) => this.eligible(b));
    if (!leader) {
      this.satellites.length = 0;
      return;
    }
    this.announce('twins');
    const r = leader.radius + 34;
    const dx = r * Math.cos(w.time * 8),
      dy = r * Math.sin(w.time * 8);
    const power = basePower(w);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const p = (this.satellites[i] ??= { x: 0, y: 0 });
      p.x = leader.x + side * dx;
      p.y = leader.y + side * dy;
      if (w.time >= this.nextTwin) w.areaDamage(p.x, p.y, 39, power * 0.42, power);
    }
    if (w.time >= this.nextTwin) this.nextTwin = w.time + 0.14;
  }
}
