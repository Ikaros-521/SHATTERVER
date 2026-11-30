import { clamp } from '../core/math';
import { ARENA_WALLS, ARENA_W, PADDLE_BOUNCE_SPREAD, PADDLE_H, WALL } from './config';
import { flightLanding, isLive } from './bulletFlight';
import type { Ball, Bullet, Pickup } from './entities';
import type { World } from './world';

/** Where a descending ball will cross the paddle line, with wall bounces folded in. */
function landingOf(ball: Ball, world: World): { x: number; t: number } {
  const paddle = world.paddle;
  const t = (paddle.y - PADDLE_H / 2 - ball.radius - ball.y) / Math.max(1, ball.vy);
  const lo = WALL + ball.radius;
  const span = ARENA_W - WALL * 2 - ball.radius * 2;
  let pos = (ball.x - lo + ball.vx * t) % (span * 2);
  if (pos < 0) pos += span * 2;
  return { x: pos <= span ? lo + pos : lo + span * 2 - pos, t };
}

/** Where a plain shot crosses the paddle's line, straight along its velocity: nothing bends it. */
function plainLanding(bullet: Bullet, paddle: { x: number; y: number }): { t: number; x: number } | null {
  const t = (paddle.y - bullet.y) / bullet.vy;
  return { t, x: bullet.x + bullet.vx * t };
}

/**
 * How close together two landings must be to count as one beat: the paddle is eased to wherever
 * it is put, and in this long closes nearly all of any gap — but not all of it.
 */
const TOGETHER = 0.08;

/** The shots on their way down this frame, with where each lands and how far the paddle reaches to it. Reused: the bot runs every frame. */
const DUE: { t: number; x: number; reach: number }[] = [];

/**
 * Where along the paddle to catch so the return flight points at the most threatened brick.
 *
 * The paddle converts catch offset into return angle, so "aiming" means arriving early and
 * offset from the landing spot. The bot goes for the brick closest to the danger line, breaking
 * ties by proximity to the landing spot — with one preference on top: a 「弱点标线」 mark is where
 * a player who owns it aims, so bricks of the marked row rank a little above their position,
 * enough to win a near tie and never enough to pass a row that sinks visibly deeper.
 */
const MARK_RANK_BONUS = 22;

function aimOffset(world: World, landingX: number): number {
  let target: { x: number; y: number } | null = null;
  let best = -Infinity;
  for (const brick of world.bricks) {
    if (brick.dead) continue;
    let rank = brick.y - Math.abs(brick.x - landingX) * 0.05;
    if (world.markedRow >= 0 && brick.row === world.markedRow) rank += MARK_RANK_BONUS;
    if (rank > best) {
      best = rank;
      target = brick;
    }
  }
  if (!target) return 0;
  const angle = Math.atan2(target.x - landingX, world.paddle.y - target.y);
  return clamp(angle / PADDLE_BOUNCE_SPREAD, -0.92, 0.92);
}

/**
 * paddle x for the automated player. Used by the attract-mode demo behind the title screen
 * and by the headless balance simulations in `tests/`.
 *
 * Two jobs, one axis: catch the ball that arrives soonest (aimed), and block any bullet that
 * is about to reach the floor. When one position covers both it takes it; when two things
 * land at once on opposite sides it blocks the bullet, since a dropped ball costs only tempo.
 * Bullets that come down together, near enough for one paddle to straddle, it straddles.
 */
/**
 * The sloppy bot's attention rhythm (`world.botSloppy`): it re-thinks every so often, and some
 * of those thoughts are spent anywhere but on the bullets — a mediocre player's shield drops
 * because they look away, not because they cannot reach. The wobble is how far off the line a
 * watchful block stands; both slips are seeded off the world's own bot stream, so a sloppy run
 * replays exactly.
 */
const BOT_THINK_MIN = 0.35;
const BOT_THINK_MAX = 0.9;
const BOT_BLIND_CHANCE = 0.45;
const BOT_BLOCK_WOBBLE = 0.7;

function thinkSloppy(world: World): void {
  const mind = world.botMind;
  if (world.time < mind.due) return;
  mind.due = world.time + world.botRng.range(BOT_THINK_MIN, BOT_THINK_MAX);
  mind.blind = world.botRng.chance(BOT_BLIND_CHANCE);
  mind.wobble = mind.blind ? 0 : world.botRng.range(-1, 1) * BOT_BLOCK_WOBBLE;
}

export function botTarget(world: World): number {
  const paddle = world.paddle;
  const sloppy = world.botSloppy;
  if (sloppy) thinkSloppy(world);
  const minX = WALL + paddle.halfW;
  const maxX = ARENA_W - WALL - paddle.halfW;

  let ball: Ball | null = null;
  let ballT = Infinity;
  for (const candidate of world.balls) {
    if (!candidate.alive || candidate.docked || candidate.vy <= 0) continue;
    const t = (paddle.y - PADDLE_H / 2 - candidate.radius - candidate.y) / candidate.vy;
    if (t < ballT) {
      ballT = t;
      ball = candidate;
    }
  }

  let bullet: Bullet | null = null;
  let bulletT = Infinity;
  let bulletX = 0;
  // Every shot on its way down, and where it lands: the soonest is the one to block, and the
  // others are read against it just below. A distracted slice sees none of them.
  DUE.length = 0;
  for (const candidate of world.bullets) {
    if (candidate.dead || candidate.vy <= 0 || (sloppy && world.botMind.blind)) continue;
    // A shot that flies — curling, weaving, dashing, seeking, ricocheting — is landed by flying a
    // copy of it forward just as the world would step it, walls included; a plain one, as ever,
    // straight along its velocity. Null: it breaks on a wall or spends itself first.
    const landing = isLive(candidate)
      ? flightLanding(candidate, paddle, ARENA_WALLS)
      : plainLanding(candidate, paddle);
    if (!landing) continue;
    const reach = paddle.halfW + candidate.r + 8;
    DUE.push({ t: landing.t, x: landing.x, reach });
    if (landing.t >= bulletT) continue;
    bulletT = landing.t;
    bulletX = landing.x;
    bullet = candidate;
  }
  // Shots that come down together a paddle's stride apart — a ring's pair, off the two side walls
  // at once — are both met by standing between them; at the nearer one, only it.
  if (bullet) {
    let from = bulletX;
    let to = bulletX;
    let reach = Infinity;
    for (const due of DUE) {
      if (Math.abs(due.t - bulletT) > TOGETHER) continue;
      from = Math.min(from, due.x);
      to = Math.max(to, due.x);
      reach = Math.min(reach, due.reach);
    }
    if (to - from <= 2 * reach - 4) bulletX = (from + to) / 2;
  }

  // A falling capsule is the one prize that can be missed, so the soonest one stands in for the
  // catch whenever it would arrive first. Barrages still outrank it: a buff is never worth a life.
  let capsule: Pickup | null = null;
  let capsuleT = Infinity;
  for (const candidate of world.pickups) {
    if (candidate.dead || candidate.kind !== 'buff' || candidate.vy <= 0) continue;
    const t = (paddle.y - 10 - candidate.y) / candidate.vy;
    if (t < capsuleT) {
      capsuleT = t;
      capsule = candidate;
    }
  }

  const capsuleFirst = capsule !== null && capsuleT <= ballT;
  const catchT = capsuleFirst ? capsuleT : ballT;
  const landing = !capsuleFirst && ball ? landingOf(ball, world).x : null;
  const blockX = bullet
    ? clamp(bulletX + (sloppy ? world.botMind.wobble * paddle.halfW : 0), minX, maxX)
    : null;
  // A capsule only asks for the paddle to be under it; a ball is caught off-centre on purpose,
  // to aim its return.
  const catchX =
    capsuleFirst && capsule
      ? clamp(capsule.x, minX, maxX)
      : ball && landing !== null
        ? clamp(landing - aimOffset(world, landing) * paddle.halfW, minX, maxX)
        : null;
  const catchDue = capsuleFirst ? capsuleT < 1.4 : ball !== null && ballT < 1.4;
  const bulletDue = bullet !== null && bulletT < 1.6;
  // One paddle position can cover both when their landing spots are close enough to straddle.
  const coverBoth = catchX !== null && blockX !== null && Math.abs(catchX - blockX) <= paddle.halfW * 2 - 24;

  // Handle whatever reaches the paddle line first. The paddle closes ~95% of any gap in 0.1s,
  // so a bullet that lands clearly before the catch can be blocked and the catch still made.
  if (bulletDue && (!catchDue || bulletT < catchT - 0.15)) {
    return catchDue && coverBoth ? ((catchX as number) + (blockX as number)) / 2 : (blockX as number);
  }
  if (catchDue) {
    // Simultaneous and out of reach of each other: protect the life, sacrifice the catch.
    if (bulletDue && !coverBoth && Math.abs(bulletT - catchT) < 0.3) return blockX as number;
    return catchX as number;
  }
  if (bulletDue) return blockX as number;
  if (catchX !== null) return catchX;
  return ARENA_W / 2;
}
