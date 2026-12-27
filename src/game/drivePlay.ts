import { clamp } from '../core/math';
import { applyDamage, applyStatus, basePower, explode, hitShard, strikeLightning } from './combat';
import { ARENA_W, BALL_RADIUS, MAX_BALL_RADIUS, MAX_BALLS, PADDLE_Y, WALL } from './config';
import type { Drive } from './drives';
import { makeBall, paddleAlone, type Ball, type Brick, type Bullet } from './entities';
import type { World } from './world';

export const JET_DURATION = 1.65;
export const JET_WIDTH = 35;
export const DRIVE_Y = PADDLE_Y - 22;
export const ARC_WIDTH = 100;
export const arcDrop = (u: number) => 43 * u * u;

export interface Wave {
  x: number;
  y: number;
  vx: number;
  radius: number;
  power: number;
  struck: Set<number>;
  hitBoss: boolean;
  triggered: boolean;
}

interface Merge {
  host: Ball;
  guests: Ball[];
  until: number;
  hits: number;
}

const main = (b: Ball) => b.alive && !b.child && !b.ghost && !b.docked && !b.voided;

function ordinary(b: Bullet): boolean {
  return !b.dead && !b.stolen && !b.big && !paddleAlone(b) && b.y < DRIVE_Y;
}

function areaHit(w: World, b: Brick, power: number): void {
  applyDamage(w, b, power, {
    x: b.x,
    y: b.y,
    power,
    ball: null,
    source: 'area',
    crit: false,
    explosion: false,
  });
}

/** One selected protocol per run. All transient state belongs to the current field. */
export class DrivePlay {
  readonly waves: Wave[] = [];
  charge = 0.48;
  jet = 0;
  merge?: Merge;
  private nextReady = 0.28;
  private lastSwipe = -1;
  private nextTick = 0;
  private nextShock = 0;
  private nextDisc = 0;
  private readonly lifted = new WeakMap<Ball, number>();
  private jetStart = 0;
  private clearedPoint = false;

  constructor(
    private readonly w: World,
    readonly def: Drive,
  ) {
    if (def.id === 'starcore')
      w.events.on('kill', () => {
        this.charge = Math.min(1, this.charge + 0.023);
      });
  }

  get width(): number {
    if (this.def.id === 'tidejet') return JET_WIDTH;
    return this.w.run.upgrades.wide ? 196 : 129;
  }

  get starRadius(): number {
    return this.w.run.upgrades.bigball ? 78 : 55;
  }

  get ready(): boolean {
    return this.w.time >= this.nextReady;
  }

  catch(ball: Ball, perfect: boolean): void {
    const w = this.w;
    if (!main(ball) || w.state !== 'playing') return;
    if (this.def.id === 'flarejet' && this.jet <= 0) {
      this.charge = Math.min(1, this.charge + (perfect ? 0.18 : 0.095));
    }
    if (this.def.id !== 'crescent' || !this.ready) return;
    const cross = w.time - this.lastSwipe < 0.18 || (perfect && w.run.upgrades.calibration > 0);
    this.nextReady = w.time + 1.08;
    if (cross) {
      for (const sign of [-1, 1]) this.wave(ball.x, sign * 200, ARC_WIDTH, 0.56);
    } else this.wave(ball.x, 0, ARC_WIDTH, 0.72);
  }

  update(dt: number): void {
    const w = this.w;
    if (w.state !== 'playing') return;
    switch (this.def.id) {
      case 'starcore':
        this.charge = Math.min(1, this.charge + dt / 4.8);
        if (this.charge >= 1) {
          this.charge = 0;
          this.wave(w.paddle.x, 0, this.starRadius, 1.15);
          if (w.run.upgrades.split) for (const side of [-1, 1]) this.wave(w.paddle.x, side * 195, 27, 0.55);
        }
        this.fly(dt);
        break;
      case 'crescent':
        if (Math.abs(w.tricks?.swipeSpeed ?? w.paddle.vx) >= 530) this.lastSwipe = w.time;
        this.fly(dt);
        break;
      case 'flarejet':
      case 'tidejet':
        this.spray(dt);
        break;
      case 'coalesce':
        this.combine();
        break;
    }
  }

  private wave(x: number, vx: number, radius: number, power: number): void {
    const y = DRIVE_Y - (this.def.id === 'starcore' ? radius : 0);
    this.waves.push({ x, y, vx, radius, power, struck: new Set(), hitBoss: false, triggered: false });
    this.w.events.emit('driveCast', { x, y, color: this.def.color });
  }

  private overlaps(shot: Wave, x: number, y: number, hw: number, hh: number): boolean {
    const dx = Math.max(0, Math.abs(x - shot.x) - hw);
    if (dx > shot.radius) return false;
    if (this.def.id === 'crescent') {
      const arcY = shot.y + arcDrop(clamp(Math.abs(x - shot.x) / shot.radius, 0, 1));
      return Math.abs(y - arcY) <= hh + 13;
    }
    return Math.hypot(dx, Math.max(0, Math.abs(y - shot.y) - hh)) <= shot.radius;
  }

  private fly(dt: number): void {
    const w = this.w;
    const arc = this.def.id === 'crescent';
    // Keep the thin leading edge continuous even at triple game speed.
    if (dt > 0.021) {
      const steps = Math.ceil(dt / 0.021);
      for (let i = 0; i < steps; i++) this.fly(dt / steps);
      return;
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const shot = this.waves[i];
      shot.y -= dt * (arc ? 1030 : 710);
      shot.x += shot.vx * dt;
      if (shot.y < -shot.radius) {
        this.waves.splice(i, 1);
        continue;
      }
      const power = shot.power * basePower(w);
      // Only the boosted centre star absorbs a light. Split stars share no extra blocks.
      if (!arc && shot.vx === 0 && w.run.upgrades.bigball && !shot.triggered) {
        for (const b of w.bullets) {
          if (!ordinary(b) || (b.x - shot.x) ** 2 + (b.y - shot.y) ** 2 > (shot.radius + b.r) ** 2) continue;
          shot.triggered = true;
          this.clearPoint(b);
          break;
        }
      }
      for (const b of w.bricks) {
        if (b.dead || shot.struck.has(b.id) || !this.overlaps(shot, b.x, b.y, b.w / 2, b.h / 2)) continue;
        shot.struck.add(b.id);
        if (arc && !shot.triggered && w.run.upgrades.shock && b.shield <= 0) {
          shot.triggered = true;
          strikeLightning(w, b, power, power);
        } else if (shot.struck.size <= 3) hitShard(w, b, b.x, b.y, power);
        else areaHit(w, b, power);
      }
      if (shot.hitBoss) continue;
      for (const d of w.strikableDiscs()) {
        if (!this.overlaps(shot, d.x, d.y, d.radius, d.radius)) continue;
        w.strikeCharacterDisc(d, power, 0, 1, d.x, d.y);
        shot.hitBoss = true;
        break;
      }
    }
  }

  private clearPoint(point: Bullet): void {
    point.dead = true;
    this.w.events.emit('bulletPop', { x: point.x, y: point.y, blocked: false });
  }

  private spray(dt: number): void {
    const w = this.w;
    const water = this.def.id === 'tidejet';
    if (this.jet <= 0) {
      this.charge = Math.min(1, this.charge + dt / (water ? 2.1 : 2.7));
      if (this.charge < 1) return;
      this.charge = 0;
      this.jet = JET_DURATION;
      this.clearedPoint = false;
      this.jetStart = w.time;
      this.nextTick = w.time;
      w.events.emit('driveCast', { x: w.paddle.x, y: DRIVE_Y, color: this.def.color });
    }
    this.jet -= dt;
    if (water) this.lift();
    if (w.time < this.nextTick) return;
    this.nextTick += 0.27;
    if (!this.clearedPoint) {
      const point = w.bullets.find((b) => {
        if (!ordinary(b)) return false;
        const spread = water ? JET_WIDTH : this.width * (1 - b.y / DRIVE_Y);
        return Math.abs(b.x - w.paddle.x) < spread + b.r;
      });
      if (point) {
        this.clearedPoint = true;
        this.clearPoint(point);
      }
    }
    const power = basePower(w) * (water ? 0.51 : 0.33);
    // Each side of the fan reaches its own lowest brick. A narrow stream concentrates on one.
    const targets: (Brick | undefined)[] = [];
    for (const b of w.bricks) {
      if (b.dead || b.y >= DRIVE_Y) continue;
      const dx = b.x - w.paddle.x;
      const spread = water ? JET_WIDTH : this.width * (1 - b.y / DRIVE_Y);
      if (Math.abs(dx) > spread + b.w / 2) continue;
      const lane = water ? 0 : dx < -spread / 3 ? 0 : dx > spread / 3 ? 2 : 1;
      if (!targets[lane] || b.y > targets[lane]!.y) targets[lane] = b;
    }
    let first = true;
    for (const b of targets) {
      if (!b || b.dead) continue;
      const exposed = b.shield <= 0;
      if (water && exposed && w.run.upgrades.shock && w.time >= this.nextShock) {
        this.nextShock = w.time + 0.8;
        strikeLightning(w, b, power, power);
      } else if (first && !water) {
        // The leading flame counts once towards combo, even across a wide sweep.
        hitShard(w, b, b.x, b.y, power);
      } else {
        areaHit(w, b, power);
      }
      first = false;
      if (!exposed || b.dead) continue;
      if (water && w.run.upgrades.frost) applyStatus(w, b, 'frost', power);
      if (!water && w.run.upgrades.fire) applyStatus(w, b, 'burn', power * 2);
    }
    // Multi-part bosses count contacts. Limit the entire plume to one contact per second.
    if (w.time < this.nextDisc) return;
    for (const d of w.strikableDiscs()) {
      const reach = water ? JET_WIDTH : this.width * (1 - d.y / DRIVE_Y);
      if (Math.abs(d.x - w.paddle.x) > reach + d.radius) continue;
      this.nextDisc = w.time + 1;
      w.sprayCharacterDisc(d, power, !water);
      break;
    }
  }

  private lift(): void {
    const w = this.w;
    for (const b of w.balls) {
      if (!main(b) || b.y > DRIVE_Y || b.y < 100 || Math.abs(b.x - w.paddle.x) > JET_WIDTH + b.radius)
        continue;
      if ((this.lifted.get(b) ?? -1) >= this.jetStart) continue;
      this.lifted.set(b, w.time);
      b.vx = clamp(b.vx * 0.5 + (b.x - w.paddle.x) * 5, -b.speed * 0.75, b.speed * 0.75);
      b.vy = -Math.sqrt(b.speed * b.speed - b.vx * b.vx);
      w.events.emit('bounce', { x: b.x, y: b.y, nx: 0, ny: -1 });
    }
  }

  boosted(ball: Ball): boolean {
    return this.def.id === 'tidejet' && this.w.time - (this.lifted.get(ball) ?? -1) < 0.64;
  }

  radius(ball: Ball, base: number): number {
    return this.merge?.host === ball
      ? Math.min(MAX_BALL_RADIUS, base + 15 + this.merge.guests.length * 4)
      : base;
  }

  hit(ball: Ball): void {
    if (this.merge?.host === ball) this.merge.hits++;
    if (this.def.id === 'starcore' && main(ball) && this.w.run.upgrades.bigball) {
      this.charge = Math.min(1, this.charge + 0.028);
    }
  }

  private combine(): void {
    const w = this.w;
    const m = this.merge;
    if (m) {
      if (!m.host.alive || m.hits >= 3 || w.time >= m.until) this.release(m);
      return;
    }
    if (!this.ready) return;
    // Only real, unmarked balls may merge. A stolen ball, a ghost or a temporary copy cannot be duplicated.
    const balls = w.balls.filter((b) => main(b) && !b.mark && b.y < DRIVE_Y - 70 && b.y > 55);
    const limit = w.run.upgrades.multiball ? 2 : 1;
    const guests: Ball[] = [];
    for (let i = 0; i < balls.length - 1; i++) {
      const host = balls[i];
      for (let j = i + 1; j < balls.length && guests.length < limit; j++) {
        const b = balls[j];
        if ((b.x - host.x) ** 2 + (b.y - host.y) ** 2 <= 68 ** 2) guests.push(b);
      }
      if (!guests.length) continue;
      this.merge = { host, guests, hits: 0, until: w.time + 2.65 };
      for (const b of guests) {
        b.alive = false;
        b.respawnT = 3;
        w.tricks?.clear(b);
      }
      w.events.emit('driveCast', { x: host.x, y: host.y, color: this.def.color });
      return;
    }
  }

  private release(m: Merge): void {
    const w = this.w;
    this.merge = undefined;
    this.nextReady = w.time + 2.75;
    const { host, guests } = m;
    const x = clamp(host.x, WALL + host.radius, ARENA_W - WALL - host.radius);
    const y = clamp(host.y, WALL + host.radius, DRIVE_Y);
    for (const [i, b] of guests.entries()) {
      b.respawnT = 0;
      if (!host.alive) continue;
      b.alive = true;
      b.x = x;
      b.y = y;
      b.ignore.clear();
      b.lock = 0;
      b.stallT = b.dryT = 0;
      b.vx = (i ? 1 : -1) * b.speed * 0.57;
      b.vy = -b.speed * Math.sqrt(1 - 0.57 ** 2);
    }
    if (!host.alive) return;
    const count = 2 + guests.length;
    for (let i = 0; i < count && w.balls.length < MAX_BALLS; i++) {
      w.balls.push(
        makeBall({
          x,
          y,
          angle: -Math.PI / 2 + (i - (count - 1) / 2) * 0.66,
          speed: w.ballSpeed(),
          radius: BALL_RADIUS,
          mult: 0.36,
          child: true,
          ttl: 1.25,
        }),
      );
    }
    w.events.emit('split', { x, y });
    if (w.run.upgrades.explosive) explode(w, x, y, 92, basePower(w) * 0.8, this.def.color, 'normal');
  }
}
