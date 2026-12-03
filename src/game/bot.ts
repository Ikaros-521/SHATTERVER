import { clamp } from '../core/math';
import {
  ARENA_WALLS,
  ARENA_W,
  DANGER_BAND,
  DANGER_Y,
  PADDLE_BOUNCE_SPREAD,
  PADDLE_H,
  WALL,
} from './config';
import { flightLanding, isLive } from './bulletFlight';
import type { Ball, Brick, Bullet, Pickup } from './entities';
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

/**
 * Where to wait when nothing needs the paddle: under the live brick nearest the danger line,
 * but only on the abyss tier, where the field always presses. A launch goes straight up from
 * wherever the paddle rests — the level's opening volley and every relaunch after a lost ball —
 * so parking there aims it at the wall's lowest row, the way a waiting player does.
 *
 * The tier gate is the instrument, not a judgement: every other tier's campaigns, floors and
 * companion clocks were calibrated against the bot that idles at centre, and this paddle read
 * moves whole runs (a launch into the wall's low row reshapes every draft after it). Boss
 * fights never qualify either: a lattice wall holds its line, and a character's discs hang
 * near the line by design (`bricks` carries them too) — both keep the old centre.
 */
function idleSpot(world: World): number {
  if (world.diff.id !== 'abyss' || world.level.descent <= 0) return ARENA_W / 2;
  let threat: Brick | null = null;
  for (const brick of world.bricks) {
    if (!brick.dead && (!threat || brick.y > threat.y)) threat = brick;
  }
  // Half the band: the row has to be a real emergency, not merely near, before the paddle
  // gives up its centre for it.
  if (!threat || threat.y + threat.h / 2 < DANGER_Y - DANGER_BAND / 2) return ARENA_W / 2;
  return threat.x;
}

export function botTarget(world: World): number {
  const paddle = world.paddle;
  const sloppy = world.botSloppy;
  if (sloppy) thinkSloppy(world);
  const minX = WALL + paddle.halfW;
  const maxX = ARENA_W - WALL - paddle.halfW;

  // A beam told of is dodged, not blocked: standing in a lit lane when it strikes costs what any
  // shot past the paddle costs, and the tell gives the time to be somewhere else. The soonest
  // lane that will strike under the paddle sends it out of the lane now — before any catch or
  // block — and a distracted slice sees none of them, as it sees none of the bullets. The side
  // it leaves by is the lane's own, not the paddle's: a side chosen afresh every frame flips as
  // the paddle crosses the lane's middle, and a paddle that flips never leaves.
  if (!sloppy || !world.botMind.blind) {
    for (const beam of world.beams()) {
      const margin = beam.width / 2 + 12;
      if (beam.left > 0.35) continue;
      if (Math.abs(paddle.x - beam.x) > paddle.halfW + margin) continue;
      const toward = beam.x < ARENA_W / 2 ? 1 : -1;
      const target = clamp(beam.x + toward * (paddle.halfW + margin + 8), minX, maxX);
      // A lane beside this one still to strike: out the other way instead.
      if (
        world
          .beams()
          .some((other) => other.left <= 0.35 && Math.abs(target - other.x) <= other.width / 2 + 12)
      )
        return clamp(beam.x - toward * (paddle.halfW + margin + 8), minX, maxX);
      return target;
    }
  }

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
  // at once — are both met by standing between them; at the nearer one, only it. The reach kept
  // from this is the block box the paddle really has, read again below where a catch and a block
  // are straddled: judging that straddle by anything wider lets shots through that were promised
  // a cover.
  let blockReach = paddle.halfW + 8;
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
    if (Number.isFinite(reach)) blockReach = reach;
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
  // One paddle position can cover both when a single spot between them is inside the catch's
  // half-width and the block's reach alike — the narrower of the two decides, and no wider.
  const coverBoth =
    catchX !== null &&
    blockX !== null &&
    Math.abs(catchX - blockX) <= 2 * Math.min(paddle.halfW, blockReach) - 8;

  // Handle whatever reaches the paddle line first. The paddle closes ~95% of any gap in 0.1s,
  // so a bullet that lands clearly before the catch can be blocked and the catch still made.
  let chosen: number;
  if (bulletDue && (!catchDue || bulletT < catchT - 0.15))
    chosen =
      catchDue && coverBoth ? ((catchX as number) + (blockX as number)) / 2 : (blockX as number);
  else if (catchDue)
    chosen =
      bulletDue && Math.abs(bulletT - catchT) < 0.3
        ? coverBoth
          ? ((catchX as number) + (blockX as number)) / 2
          : (blockX as number)
        : (catchX as number);
  else if (bulletDue) chosen = blockX as number;
  else if (catchX !== null) chosen = catchX;
  else chosen = idleSpot(world);
  // A lane told of and about to strike is no place to be: whatever the paddle chose, it chooses
  // just outside it — the one already standing in a lane is leaving (above), and one drawn
  // towards a lane by a catch or a block never arrives. Out by the lane's own side, as above.
  for (const beam of world.beams()) {
    if (beam.left > 0.3) continue;
    const reach = paddle.halfW + beam.width / 2 + 4;
    if (Math.abs(chosen - beam.x) <= reach)
      chosen = beam.x + (beam.x < ARENA_W / 2 ? 1 : -1) * (reach + 10);
  }
  // A standing strike, met the way each form asks. The song is met like any attack: the paddle
  // under its column blocks the beat, so whatever was chosen, the paddle goes and holds the
  // song's centre — it is told of before it lands, and there is time to be there. The plunge is
  // the ground itself lit, and the paddle standing on it pays on the beat: that patch is chosen
  // off, out by the patch's own side, as with a lane.
  for (const strike of world.strikes()) {
    if (strike.form === 'song') {
      chosen = strike.x;
      continue;
    }
    const reach = paddle.halfW * 0.4 + strike.width / 2;
    if (Math.abs(chosen - strike.x) <= reach)
      chosen = strike.x + (strike.x < ARENA_W / 2 ? 1 : -1) * (reach + 14);
  }
  return clamp(chosen, minX, maxX);
}
