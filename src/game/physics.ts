import { ARENA_H, ARENA_W, BALL_DRY_NUDGE, PADDLE_H, PARRY_HOMING, WALL } from './config';
import { onBallHitBrick } from './combat';
import type { Ball, Brick } from './entities';
import { guide, turnToward, type BossAim } from './guidance';
import type { World } from './world';

interface Sweep {
  /** Fraction of the segment at which contact happens. */
  t: number;
  nx: number;
  ny: number;
  /** The ball already overlaps the brick at the start of the segment. */
  inside: boolean;
}

const sweep: Sweep = { t: 0, nx: 0, ny: 0, inside: false };

/**
 * Sweeps a point segment against a brick inflated by the ball radius (its Minkowski sum).
 *
 * The slab test gives the exact contact fraction and the face normal, so a ball never tunnels
 * through a brick no matter how fast the build has made it.
 */
function sweepBrick(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  brick: Brick,
  out: Sweep,
): boolean {
  const hx = brick.w / 2 + r;
  const hy = brick.h / 2 + r;
  const sx = x0 - brick.x;
  const sy = y0 - brick.y;
  const dx = x1 - x0;
  const dy = y1 - y0;

  if (Math.abs(sx) <= hx && Math.abs(sy) <= hy) {
    // Overlapping at the start: push out along the axis of least penetration.
    const px = hx - Math.abs(sx);
    const py = hy - Math.abs(sy);
    out.inside = true;
    out.t = 0;
    if (px < py) {
      out.nx = sx < 0 ? -1 : 1;
      out.ny = 0;
    } else {
      out.nx = 0;
      out.ny = sy < 0 ? -1 : 1;
    }
    return true;
  }

  out.inside = false;
  let tmin = 0;
  let tmax = 1;
  let nx = 0;
  let ny = 0;

  if (Math.abs(dx) < 1e-9) {
    if (sx < -hx || sx > hx) return false;
  } else {
    let t1 = (-hx - sx) / dx;
    let t2 = (hx - sx) / dx;
    let n = -1;
    if (t1 > t2) {
      const swap = t1;
      t1 = t2;
      t2 = swap;
      n = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = n;
      ny = 0;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return false;
  }

  if (Math.abs(dy) < 1e-9) {
    if (sy < -hy || sy > hy) return false;
  } else {
    let t1 = (-hy - sy) / dy;
    let t2 = (hy - sy) / dy;
    let n = -1;
    if (t1 > t2) {
      const swap = t1;
      t1 = t2;
      t2 = swap;
      n = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = n;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return false;
  }

  if (nx === 0 && ny === 0) return false;
  out.t = tmin;
  out.nx = nx;
  out.ny = ny;
  return true;
}

/**
 * Sweeps a point segment against a disc inflated by the ball radius — a part of a character boss.
 * The same contract as `sweepBrick`, over a circle of her own.
 */
function sweepDisc(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  cx: number,
  cy: number,
  radius: number,
  out: Sweep,
): boolean {
  const reach = radius + r;
  const dx = x1 - x0;
  const dy = y1 - y0;
  // The place along the segment nearest the disc's middle.
  const px = cx - x0;
  const py = cy - y0;
  const lenSq = dx * dx + dy * dy;
  const tNear = lenSq > 0 ? (px * dx + py * dy) / lenSq : 0;
  const t = Math.max(0, Math.min(1, tNear));
  const nx0 = x0 + dx * t - cx;
  const ny0 = y0 + dy * t - cy;
  const distSq = nx0 * nx0 + ny0 * ny0;
  if (distSq > reach * reach) return false;
  // Overlapping at the start pushes out along the line between the middles.
  out.inside = tNear <= 0;
  out.t = out.inside ? 0 : t;
  const dist = Math.sqrt(distSq) || 1;
  out.nx = nx0 / dist;
  out.ny = ny0 / dist;
  return true;
}

function renormalize(ball: Ball): void {
  const len = Math.hypot(ball.vx, ball.vy) || 1;
  ball.vx *= ball.speed / len;
  ball.vy *= ball.speed / len;
}

/** Keeps the ball from getting trapped in a near-horizontal or near-vertical loop. */
function enforceAngle(ball: Ball): void {
  const sp = ball.speed;
  if (Math.abs(ball.vy) < 0.2 * sp) {
    ball.vy = (ball.vy < 0 ? -1 : 1) * 0.2 * sp;
    renormalize(ball);
  }
  if (Math.abs(ball.vx) < 0.06 * sp) {
    ball.vx = (ball.vx < 0 ? -1 : 1) * 0.06 * sp;
    renormalize(ball);
  }
}

function collideWalls(world: World, ball: Ball): void {
  const left = WALL + ball.radius;
  const right = ARENA_W - WALL - ball.radius;
  if (ball.x <= left) {
    ball.x = left;
    if (ball.vx < 0) {
      ball.vx = -ball.vx;
      world.tricks?.wall(ball);
      spendOnWall(ball);
      world.events.emit('bounce', { x: left - ball.radius, y: ball.y, nx: 1, ny: 0 });
      enforceAngle(ball);
    }
  } else if (ball.x >= right) {
    ball.x = right;
    if (ball.vx > 0) {
      ball.vx = -ball.vx;
      world.tricks?.wall(ball);
      spendOnWall(ball);
      world.events.emit('bounce', { x: right + ball.radius, y: ball.y, nx: -1, ny: 0 });
      enforceAngle(ball);
    }
  }
  const top = WALL + ball.radius;
  if (ball.y <= top) {
    ball.y = top;
    if (ball.vy < 0) {
      ball.vy = -ball.vy;
      world.tricks?.wall(ball);
      spendOnWall(ball);
      world.events.emit('bounce', { x: ball.x, y: top - ball.radius, nx: 0, ny: 1 });
      enforceAngle(ball);
    }
  }
}

/**
 * A wall rebound pays like a contact — but only from a ball that has gone without a touch for
 * BALL_DRY_NUDGE seconds. The banks of a steered route fly early in a trip, while the ball is
 * still fresh, and cost nothing; a ball riding the walls with nothing to touch is the stuck one,
 * and its charges drain until it falls back to its plain flight.
 */
function spendOnWall(ball: Ball): void {
  if (ball.guided > 0 && ball.dryT > BALL_DRY_NUDGE) ball.guided--;
}

function collidePaddle(world: World, ball: Ball): void {
  if (ball.vy <= 0) return;
  const paddle = world.paddle;
  const top = paddle.y - PADDLE_H / 2;
  if (
    ball.y + ball.radius >= top &&
    ball.y - ball.radius < paddle.y + PADDLE_H &&
    Math.abs(ball.x - paddle.x) <= paddle.halfW + ball.radius
  ) {
    world.paddleBounce(ball);
  }
}

export interface BrickBounds {
  live: readonly Brick[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const nearBricks: Brick[] = [];

/**
 * Advances one ball by `dt` with continuous collision detection.
 *
 * The move is split into sub-steps of a few pixels each; per sub-step the whole brick list is swept
 * and the earliest contact wins. A ball either bounces off that brick or (pierce) phases through it.
 * A character boss on the field adds her discs to the same sweep: the earliest of brick and part
 * wins, and a part hit goes to her, not to the lattice. `aims` is where guidance may aim on her
 * (`guidance.ts`): the world reads it once a step, before the balls fly.
 */
export function stepBall(
  world: World,
  ball: Ball,
  dt: number,
  aims: readonly BossAim[],
  bounds?: BrickBounds,
): void {
  const stats = world.live;
  // One aimed turn while guidance is armed — at the boss first, where there is one; otherwise a
  // ball that has found nothing to hit for a while drifts towards a brick on its own. A parried
  // ball carries its own turn rate: its steering is the Riposte protocol's, not the build's.
  const homing = ball.parry ? Math.max(stats.homing, PARRY_HOMING) : stats.homing;
  guide(ball, bounds ? bounds.live : world.bricks, homing, dt, aims);
  if (world.level.modifier?.id === 'gravity') {
    ball.vy += 620 * dt;
    renormalize(ball);
  }
  if (stats.magnetRadius > 0 && ball.vy > 0) {
    const paddle = world.paddle;
    const dy = paddle.y - ball.y;
    if (dy > 0 && dy < stats.magnetRadius + 160 && Math.abs(paddle.x - ball.x) < stats.magnetRadius * 1.6) {
      turnToward(ball, paddle.x, paddle.y, (3 + stats.magnetRadius / 40) * dt);
    }
  }

  // Collect bricks within the ball's maximum reach over this frame so sub-steps only sweep nearby
  // bricks while preserving exact `world.bricks` iteration order.
  nearBricks.length = 0;
  let useNear = false;
  if (bounds) {
    const live = bounds.live;
    const reach = ball.radius + ball.speed * dt + 4;
    if (stats.floorBounces <= 0 || ball.y + reach <= ARENA_H) {
      useNear = true;
      if (
        live.length > 0 &&
        ball.x + reach >= bounds.minX &&
        ball.x - reach <= bounds.maxX &&
        ball.y + reach >= bounds.minY &&
        ball.y - reach <= bounds.maxY
      ) {
        for (let i = 0; i < live.length; i++) {
          const brick = live[i]!;
          if (brick.dead) continue;
          if (
            Math.abs(brick.x - ball.x) <= brick.w * 0.5 + reach &&
            Math.abs(brick.y - ball.y) <= brick.h * 0.5 + reach
          ) {
            const until = ball.ignore.get(brick.id);
            if (until === undefined || until <= world.time) nearBricks.push(brick);
          }
        }
      }
    }
  }

  let remaining = dt;
  let hitNx = 0;
  let hitNy = 0;
  let hitInside = false;
  const sweepList = useNear ? nearBricks : world.bricks;

  // The sub-step budget scales with the frame it serves: sixteen sweeps carry a 60 Hz frame whole,
  // and a long frame gets its share — a fast ball on a slow frame arrives late, never short.
  const guardMax = Math.ceil(960 * dt);
  for (let guard = 0; guard < guardMax && remaining > 1e-6; guard++) {
    const stepT = Math.min(remaining, Math.max(5, ball.radius * 0.7) / ball.speed);
    const x1 = ball.x + ball.vx * stepT;
    const y1 = ball.y + ball.vy * stepT;

    let target: Brick | null = null;
    let partId: number | null = null;
    let bestT = 1;
    if (useNear) {
      for (let i = 0; i < nearBricks.length; i++) {
        const brick = nearBricks[i]!;
        if (brick.dead) continue;
        const until = ball.ignore.get(brick.id);
        if (until !== undefined && until > world.time) continue;
        if (sweepBrick(ball.x, ball.y, x1, y1, ball.radius, brick, sweep) && sweep.t <= bestT) {
          bestT = sweep.t;
          target = brick;
          partId = null;
          hitNx = sweep.nx;
          hitNy = sweep.ny;
          hitInside = sweep.inside;
        }
      }
    } else {
      for (const brick of sweepList) {
        if (brick.dead) continue;
        const until = ball.ignore.get(brick.id);
        if (until !== undefined && until > world.time) continue;
        if (sweepBrick(ball.x, ball.y, x1, y1, ball.radius, brick, sweep) && sweep.t <= bestT) {
          bestT = sweep.t;
          target = brick;
          partId = null;
          hitNx = sweep.nx;
          hitNy = sweep.ny;
          hitInside = sweep.inside;
        }
      }
    }
    // Her discs are swept like the bricks, at a `t` of their own; the earliest contact wins either
    // way. A part that is gone is not swept, and one the ball has just left is left alone a moment.
    for (const disc of world.characterDiscs()) {
      const until = ball.ignore.get(disc.key);
      if (until !== undefined && until > world.time) continue;
      if (
        sweepDisc(ball.x, ball.y, x1, y1, ball.radius, disc.x, disc.y, disc.radius, sweep) &&
        sweep.t <= bestT
      ) {
        bestT = sweep.t;
        target = null;
        partId = disc.key;
        hitNx = sweep.nx;
        hitNy = sweep.ny;
        hitInside = sweep.inside;
      }
    }

    if (partId) {
      const used = stepT * bestT;
      ball.x += ball.vx * used;
      ball.y += ball.vy * used;
      if (hitInside) {
        ball.x += hitNx * 0.6;
        ball.y += hitNy * 0.6;
      }
      const cx = ball.x - hitNx * ball.radius;
      const cy = ball.y - hitNy * ball.radius;
      world.onCharacterPartHit(ball, partId, hitNx, hitNy, cx, cy);
      world.drive?.hit(ball);
      world.tricks?.hit(ball, cx, cy);
      remaining -= Math.max(used, 1e-4);
      // Parts are never pierced through: she is few, and a ball through her reads as a miss.
      const into = ball.vx * hitNx + ball.vy * hitNy;
      if (into < 0) {
        ball.vx -= 2 * into * hitNx;
        ball.vy -= 2 * into * hitNy;
      }
      ball.x += hitNx * 0.05;
      ball.y += hitNy * 0.05;
      ball.squash = 1;
      ball.ignore.set(partId, world.time + 0.05);
      world.events.emit('bounce', { x: cx, y: cy, nx: hitNx, ny: hitNy });
      enforceAngle(ball);
      continue;
    }

    if (target) {
      const used = stepT * bestT;
      ball.x += ball.vx * used;
      ball.y += ball.vy * used;
      if (hitInside) {
        ball.x += hitNx * 0.6;
        ball.y += hitNy * 0.6;
      }
      const cx = ball.x - hitNx * ball.radius;
      const cy = ball.y - hitNy * ball.radius;
      const pierce = onBallHitBrick(world, ball, target, hitNx, hitNy, cx, cy);
      world.drive?.hit(ball);
      world.tricks?.hit(ball, cx, cy);
      remaining -= Math.max(used, 1e-4);

      if (!pierce) {
        const into = ball.vx * hitNx + ball.vy * hitNy;
        if (into < 0) {
          ball.vx -= 2 * into * hitNx;
          ball.vy -= 2 * into * hitNy;
        }
        ball.x += hitNx * 0.05;
        ball.y += hitNy * 0.05;
        ball.squash = 1;
        world.events.emit('bounce', { x: cx, y: cy, nx: hitNx, ny: hitNy });
        enforceAngle(ball);
      }
      continue;
    }

    ball.x = x1;
    ball.y = y1;
    remaining -= stepT;

    collideWalls(world, ball);
    collidePaddle(world, ball);
    if (ball.y - ball.radius > ARENA_H) {
      // Trampoline: the floor hands the ball back a set number of times before it counts as lost.
      if (ball.floor < stats.floorBounces) {
        ball.floor++;
        ball.y = ARENA_H - ball.radius;
        ball.vy = -Math.abs(ball.vy);
        world.events.emit('floorBounce', { x: ball.x });
      } else {
        world.loseBall(ball);
        return;
      }
    }
  }
}
