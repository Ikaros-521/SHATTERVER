import { laserCount } from '../game/upgrades/stats';
import { TAU, clamp, easeInCubic, easeOutCubic } from '../core/math';
import { drawTricks } from './tricks';
import { drawDrive } from './drives';
import { drawRally } from './bossRally';
import {
  AEGIS_Y,
  ARENA_H,
  ARENA_WALLS,
  ARENA_W,
  DANGER_BAND,
  DANGER_Y,
  GRID,
  PADDLE_H,
  SINGULARITY_CLEAR_RADIUS,
  WALL,
} from '../game/config';
import { chargeOf, flightLanding, isLive } from '../game/bulletFlight';
import { INFERNO_RADIUS } from '../game/bossShots';
import { wingTipsOf, type WardState } from '../game/character';
import type { CharacterBoss } from '../game/characterBoss';
import {
  BEAM_TICK,
  BEAM_WIDTH,
  BOLT_SKY,
  CHIMERA_COLOR,
  HACK_COLOR,
  HACK_HALF,
  HACK_Y,
} from '../game/companionSkills';
import type { Brick, Bullet } from '../game/entities';
import { BUFF_MAP, type BuffId } from '../game/buffs/defs';
import type { ChapterDef } from '../game/levels/definitions';
import type { World } from '../game/world';
import type { Color, Pen } from './batch';
import {
  FLAG_BURN,
  FLAG_BOSS,
  FLAG_CLOAK,
  FLAG_CORE,
  FLAG_ELITE,
  FLAG_FROST,
  FLAG_METAL,
} from './shaders/instances';
import {
  SHAPE_BLOSSOM,
  SHAPE_BUBBLE,
  SHAPE_FEATHER,
  SHAPE_LEAF,
  SHAPE_PETAL,
  SHAPE_PUFF,
} from './shaders/sprites';

import type { Fx } from './fx';
import {
  PK_BLOSSOM,
  PK_BUBBLE,
  PK_DUST,
  PK_FEATHER,
  PK_FIRE,
  PK_LEAF,
  PK_PETAL,
  PK_RING,
  PK_SHARD,
  PK_STREAK,
  type Particle,
} from './particles';
import { ballCoreColor } from './skins';
import type { ThemeOverlay } from './themes/types';

export interface SceneInfo {
  /** 0..1: how close the brick field is to the danger line. */
  danger: number;
  /** 0..1: intensity of the "crowd is going wild" state, driven by combo and overdrive. */
  energy: number;
}

/**
 * Draw-time colour override for the equipped ball skin (see `render/skins`). Purely cosmetic: the
 * simulation's ball colours are untouched, only what these draw calls read. The per-ball states
 * that carry gameplay information (a Split twin, a phasing ball, an empowered ball) keep their
 * own colours, as do the movement buffs; everything else — the default ball, its comet tail and
 * its hot core — wears the skin.
 */
export interface BallSkinOverride {
  /** Halo, bloom and launch fan. */
  glow: number;
  /** The comet-tail ribbon. */
  trail: number;
  /** The hot centre, 0xRRGGBB; scaled into the stock HDR tones at draw time. */
  core: number;
  /**
   * Scale of the stock wide halo and saturated bloom. A recolouring skin leaves it at 1; a
   * theme whose ball is a crystal dials the glow down so its facets stay visible.
   */
  halo?: readonly [number, number];
  /**
   * Scale of the two hot-centre lights drawn over the ball's body. A recolouring skin leaves it
   * at 1: its ball is that light. A theme whose ball is a body with a face of its own, like a
   * melon, dials it down so the body is what is seen, with a glow left at its heart.
   */
  coreLight?: number;
}

/**
 * Draw-time colour override for the equipped paddle skin (see `render/skins`). Same contract as
 * the ball's: cosmetic only. The overdrive body flash, the ready-meter light and the buff tints
 * (wide's ring, magnet's arc) keep their stock colours — they are feedback, not fashion.
 */
export interface PaddleSkinOverride {
  /** The paddle's own surface. */
  body: number;
  /** The thruster wash underneath and its flash colour. */
  glow: number;
}

function hash(n: number): number {
  let x = Math.floor(n * 374761393) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** A slow sweep around the wheel. Every ball shares the colour of the frame, so the swarm reads as one thing. */
function rainbow(time: number): number {
  const h = (time * 0.22) % 1;
  const x = 1 - Math.abs(((h * 6) % 2) - 1);
  const [r, g, b] =
    h < 1 / 6
      ? [1, x, 0]
      : h < 2 / 6
        ? [x, 1, 0]
        : h < 3 / 6
          ? [0, 1, x]
          : h < 4 / 6
            ? [0, x, 1]
            : h < 5 / 6
              ? [x, 0, 1]
              : [1, 0, x];
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
}

/** Temporary buffs that move the ball, most telling first. */
const BALL_TINTS: readonly BuffId[] = ['storm', 'ghost', 'giant', 'rage', 'homing', 'turbo', 'deadeye'];

/** The stock hot-core HDR tones; a ball skin's own core replaces them, scaled to the same levels. */
const CORE_SOFT: readonly [number, number, number] = [1.9, 1.9, 2.1];
const CORE_HOT: readonly [number, number, number] = [3.4, 3.4, 3.6];

/**
 * Colour of the temporary movement buff carrying the ball, if any — most telling first. These
 * outrank a skin, because they are gameplay feedback.
 */
function buffTint(world: World, time: number): number | null {
  for (const id of BALL_TINTS) {
    if (world.hasBuff(id)) return id === 'storm' ? rainbow(time) : BUFF_MAP[id].color;
  }
  return null;
}

/** Colour of the flashiest element the build owns, or null when the build has none showing. */
function elementTint(world: World): number | null {
  const s = world.live;
  if (s.voidChance > 0 || s.singularity) return 0xb06bff;
  if (s.fire > 0 || s.solarDps > 0) return 0xff8a3d;
  if (s.frost > 0) return 0x9be8ff;
  if (s.shock > 0) return 0xffe14d;
  return null;
}

function brickFlags(brick: Brick): number {
  let flags = 0;
  if (brick.frostT > 0) flags |= FLAG_FROST;
  if (brick.burnT > 0) flags |= FLAG_BURN;
  if (brick.cloaked) flags |= FLAG_CLOAK;
  if (brick.boss) flags |= FLAG_BOSS;
  if (brick.bossRole === 'core') flags |= FLAG_CORE;
  if (brick.type === 'gold' || brick.type === 'armored' || brick.type === 'elite') flags |= FLAG_METAL;
  if (brick.type === 'elite') flags |= FLAG_ELITE;
  return flags;
}

function drawArena(pen: Pen, accent: number, info: SceneInfo, time: number, active: boolean): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
  const cx = ARENA_W / 2;
  const cy = ARENA_H / 2;

  // Frame: a wide haze, a crisp line, and corner brackets.
  pen.stroke(
    cx,
    cy,
    cx + 11,
    cy + 11,
    accent,
    8,
    (active ? 0.2 : 0.12) + 0.1 * info.energy + 0.05 * pulse,
    28,
  );
  pen.stroke(cx, cy, cx + 11, cy + 11, accent, 1.8, 0.95, 28);
  const arm = 52;
  const inset = 22;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = cx + sx * (cx - inset);
      const y = cy + sy * (cy - inset);
      pen.stroke(x + (sx * arm) / 2, y, arm / 2, 1.2, 0xffffff, 1.4, 0.85, 1.2);
      pen.stroke(x, y + (sy * arm) / 2, 1.2, arm / 2, 0xffffff, 1.4, 0.85, 1.2);
    }
  }

  // Danger line: brightens and starts blinking as the field closes in.
  const blink = info.danger > 0.6 ? 0.6 + 0.4 * Math.sin(time * 16) : 1;
  const alpha = (0.3 + 0.6 * info.danger) * blink;
  pen.light(cx, DANGER_Y, cx - WALL, 7, 0xff3d5a, 0.2 + 0.45 * info.danger, 0.25);
  pen.stroke(cx, DANGER_Y, cx - WALL, 1, 0xff3d5a, 1.4, alpha, 0);
}

function drawBricks(pen: Pen, world: World, time: number, glow: boolean): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);
  for (const brick of world.bricks) {
    if (brick.dead) continue;
    const scale = brick.scale;
    const turret = brick.type === 'turret' || brick.bossRole === 'turret';
    const eraser = brick.type === 'eraser';
    const halo =
      (brick.type === 'explosive'
        ? 0.4 + 0.35 * pulse
        : eraser
          ? 0.45 + 0.3 * pulse
          : turret
            ? 0.3
            : brick.type === 'elite'
              ? 0.4
              : brick.type === 'portal' || brick.type === 'generator'
                ? 0.35 + 0.3 * pulse
                : brick.type === 'splitter'
                  ? 0.3
                  : brick.type === 'clockwork'
                    ? 0.2 + 0.15 * pulse
                    : 0) * (glow ? 1 : 0);
    pen.surface(
      brick.x + brick.kx,
      brick.y + brick.ky,
      (brick.w / 2) * scale,
      (brick.h / 2) * scale,
      brick.color,
      {
        hp: brick.hp / brick.maxHp,
        flash: brick.flash,
        flags: brickFlags(brick),
        radius: brick.boss ? 9 : 5,
        halo,
      },
    );
    // A turret's muzzle: a dark port that lights up just before it fires.
    if (turret && !brick.cloaked) {
      const charge = clamp(1 - brick.shootCd / 0.5, 0, 1);
      pen.surface(brick.x, brick.y + 3, 9, 3.2, 0x05060f, { radius: 1.6, halo: 0 });
      pen.disc(brick.x, brick.y + 3, 5, 0xff4df0, 0.35 + 0.65 * charge, 0.6);
    }
    // An eraser's maw: a dark void eye that warns the player what this brick does.
    if (eraser) {
      pen.surface(brick.x, brick.y, 11, 5, 0x05060f, { radius: 2.4, halo: 0 });
      pen.disc(brick.x, brick.y, 3.4 + 0.9 * pulse, 0xd9b0ff, 0.5 + 0.4 * pulse, 0.7);
    }
    // Mechanism bricks (「机关砖」): each carries its own tell, the way a turret carries its muzzle.
    if (brick.type === 'portal' && !brick.cloaked) {
      // A dark slit with two motes orbiting it: the mouth the ball vanishes into.
      const spin = time * 2.4 + brick.seed * Math.PI * 2;
      pen.surface(brick.x, brick.y, 9, 3.6, 0x05060f, { radius: 1.8, halo: 0 });
      for (const side of [-1, 1]) {
        pen.disc(
          brick.x + Math.cos(spin) * 10 * side,
          brick.y + Math.sin(spin) * 5,
          2.2,
          0xcdbaff,
          0.5 + 0.35 * pulse,
          0.6,
        );
      }
    }
    if (brick.type === 'generator' && !brick.cloaked) {
      // A pulsing jade core inside a soft ring: the aura's source.
      pen.disc(brick.x, brick.y, 4 + 1.4 * pulse, 0xbfffe4, 0.4 + 0.45 * pulse, 0.6);
      pen.stroke(brick.x, brick.y, 15, 9, 0x6dffa8, 1.2, 0.3 + 0.3 * pulse, 3);
    }
    if (brick.type === 'splitter' && !brick.cloaked) {
      // A dark seam down the middle: the two halves it comes apart into.
      pen.surface(brick.x, brick.y, 1.6, (brick.h / 2) * scale - 3, 0x05060f, { radius: 0.8, halo: 0 });
    }
    // A live shield: a jade rim just off the brick's face, wherever a generator still stands.
    if (brick.shield > 0 && !brick.cloaked) {
      pen.stroke(
        brick.x + brick.kx,
        brick.y + brick.ky,
        (brick.w / 2) * scale + 3,
        (brick.h / 2) * scale + 3,
        0x6dffa8,
        1.3,
        0.4 + 0.25 * pulse,
        4,
      );
    }
  }
}

/**
 * 「弱点标线」: the marked row, as a band of light behind the bricks with an edge line above and
 * below. It follows the field down, taken from a brick of the row itself. Where there is no wall
 * to read — her own level — the line closes into a ring around the part it marks.
 */
function drawMark(pen: Pen, world: World, time: number): void {
  if (world.markT <= 0) return;
  const fade = Math.min(1, world.markT / 0.5);
  const pulse = 0.75 + 0.25 * Math.sin(time * 7);
  if (world.markedRow < 0) {
    const part = world.markedPart;
    const disc = part ? world.characterDiscs().find((each) => each.id === part) : null;
    if (!disc) return;
    pen.ring(disc.x, disc.y, disc.radius + 9 + 3 * pulse, 2, 0xffe14d, 0.6 * fade * pulse);
    pen.ring(disc.x, disc.y, disc.radius + 18 + 5 * pulse, 1, 0xffe14d, 0.3 * fade * pulse);
    return;
  }
  const brick = world.bricks.find((each) => !each.dead && !each.boss && each.row === world.markedRow);
  if (!brick) return;
  const w = ARENA_W - WALL * 2;
  pen.light(ARENA_W / 2, brick.y, w, GRID.brickH + 10, 0xffe14d, 0.16 * fade * pulse, 0.3);
  const edge = GRID.brickH / 2 + 5;
  pen.stroke(ARENA_W / 2, brick.y - edge, w, 1, 0xffe14d, 1.2, 0.5 * fade * pulse, 8);
  pen.stroke(ARENA_W / 2, brick.y + edge, w, 1, 0xffe14d, 1.2, 0.5 * fade * pulse, 8);
}

function drawPaddle(
  pen: Pen,
  world: World,
  accent: number,
  time: number,
  glow: boolean,
  paddleFx: boolean,
  skin?: PaddleSkinOverride | null,
  theme?: ThemeOverlay | null,
): void {
  const p = world.paddle;
  // The live block, so the paddle draws its buffs too: the emitters of a laser capsule, its magnet.
  const s = world.live;
  // The catch's squash and flash are its own reaction: off when the catch effects are.
  const squash = paddleFx ? p.squash : 0;
  const flash = paddleFx ? p.flash : 0;
  const hw = p.halfW * (1 + 0.1 * squash);
  const hh = (PADDLE_H / 2) * (1 - 0.3 * squash);
  const ready = world.energy >= 100 && !world.odActive;
  const flicker = 0.5 + 0.5 * Math.sin(time * 22);

  if (theme) {
    // A theme draws the collision box and its own ornament around it. Everything after this
    // (the meter, the emitters, the buff tints) is feedback and stays the scene's to draw.
    theme.paddle(pen, world);
  } else {
    // Thruster wash underneath; a paddle skin recolours it and the body, nothing else here.
    if (glow)
      pen.light(p.x, p.y + 8, hw * 1.3, 22 + 6 * flicker, skin ? skin.glow : accent, 0.5 + flash * 0.6, 0.3);
    // Overdrive keeps its own body flash: it is feedback, the skin only owns the resting look.
    pen.surface(p.x, p.y, hw, hh, world.odActive ? 0xc8fbff : skin ? skin.body : 0xe6faff, {
      radius: hh,
      flash,
      halo: glow ? 0.4 + (ready ? 0.5 * flicker : 0) : 0,
    });
  }
  // A capsule that stretched the paddle leaves its colour running along the edges.
  if (world.hasBuff('wide'))
    pen.stroke(p.x, p.y, hw + 3, hh + 3, BUFF_MAP.wide.color, 2, 0.55 + 0.3 * flicker, hh + 3);

  // The overdrive meter lives inside the paddle: it fills left to right with hot light. It is read
  // against the window's full length, so a Critical Mass extension moves the goalposts with it.
  const charge = world.odActive ? clamp(1 - world.odT / world.odMax, 0, 1) : world.energy / 100;
  if (charge > 0.01) {
    const width = hw * charge;
    const color = world.odActive ? 0xffffff : ready ? 0x9ff3ff : accent;
    pen.light(p.x - hw + width, p.y, Math.max(width, 2), 2.6, color, 0.95, 0.9, 0, 1);
  }

  // Laser emitters ride on top of the paddle.
  const lanes = laserCount(s);
  for (let i = 0; i < lanes; i++) {
    const x = lanes === 1 ? p.x : p.x + ((i / (lanes - 1)) * 2 - 1) * hw * 0.7;
    pen.surface(x, p.y - hh - 3, 3.2, 5, 0xffe14d, { radius: 1.6, halo: 0.5 });
  }

  if (s.magnetRadius > 0) {
    const r = s.magnetRadius / 2 + 30;
    pen.stroke(p.x, p.y - r * 0.55 - hh, hw + 34, r * 0.55, 0x9ff3ff, 1.2, 0.1 + 0.05 * flicker, r * 0.7);
  }
}

function drawBalls(
  pen: Pen,
  world: World,
  fx: Fx,
  tint: number,
  time: number,
  skin?: BallSkinOverride | null,
  theme?: ThemeOverlay | null,
): void {
  const s = world.live;
  const intro = world.state === 'intro';
  const phasing = world.hasBuff('ghost');

  for (const ball of world.balls) {
    if (!ball.alive) continue;
    const r = ball.radius;
    const alpha = (ball.ghost ? 0.42 : 1) * (ball.child ? clamp(ball.ttl / 0.6, 0, 1) : 1);
    // Twins of a Split keep the buff's cyan; everything else is tinted by what is carrying it.
    const special = ball.clone || ball.child || ball.ghost || ball.emp > 0;
    const color = ball.clone
      ? 0x4dd8ff
      : ball.child
        ? 0x7dffe0
        : ball.ghost
          ? 0xb06bff
          : ball.emp > 0
            ? 0xffd24a
            : tint;
    // A normal ball wearing a skin trails in the skin's own colour; everything else follows the tint.
    const trailColor = special || !skin ? color : skin.trail;
    // The hot centre: the skin's core scaled to the stock HDR tones, stock white otherwise.
    const coreSoft = special || !skin ? CORE_SOFT : ballCoreColor(skin.core, 1.9);
    const coreHot = special || !skin ? CORE_HOT : ballCoreColor(skin.core, 3.5);
    if (alpha <= 0.01) continue;

    if (ball.docked) {
      pen.light(ball.x, ball.y, r * 2.3, r * 2.3, color, 0.45 * alpha + 0.2 * Math.sin(time * 10), 0.6);
      pen.disc(ball.x, ball.y, r * 1.05, 0xffffff, 0.95 * alpha, 0.9);
      continue;
    }

    // Comet tail: a continuous, tapering ribbon. One soft ellipse is stretched between every pair of
    // trail samples, so the tail stays smooth however far the ball travels in a frame.
    const trail = fx.trailOf(ball.id);
    if (trail) {
      const samples = trail.length / 2;
      for (let i = samples - 1; i > 0; i--) {
        const ax = trail[i * 2] ?? 0;
        const ay = trail[i * 2 + 1] ?? 0;
        const bx = trail[(i - 1) * 2] ?? ax;
        const by = trail[(i - 1) * 2 + 1] ?? ay;
        const k = (i - 0.5) / samples; // 0 at the ball, 1 at the tail's end
        const size = r * (1.0 + 1.5 * k);
        const dx = bx - ax;
        const dy = by - ay;
        const length = Math.hypot(dx, dy);
        pen.light(
          (ax + bx) / 2,
          (ay + by) / 2,
          length / 2 + size,
          size,
          trailColor,
          alpha * (1 - k) * (1 - k),
          0.3,
          Math.atan2(dy, dx),
        );
      }
    }

    const speed = Math.hypot(ball.vx, ball.vy);
    const rot = Math.atan2(ball.vy, ball.vx);

    // A theme's ball body and accents go in first: the glow layers below are additive, so they
    // light it from on top whatever order the batches go out in.
    if (theme && !special) theme.ball(pen, ball);
    // A theme may ask for less of the stock glow, so a crystal keeps its facets. The wide halo
    // and the saturated bloom are the glow effects; the hot core is the ball's own light and stays.
    const haloWide = (special ? 1 : (skin?.halo?.[0] ?? 1)) * (fx.glowOn ? 1 : 0);
    const haloBloom = (special ? 1 : (skin?.halo?.[1] ?? 1)) * (fx.glowOn ? 1 : 0);
    const coreLight = special ? 1 : (skin?.coreLight ?? 1);

    // Speed stretch along the motion, and a flatten against whatever was just bounced off.
    const motion = clamp((speed - 700) / 3200, 0, 0.4);
    const squash = ball.squash;
    const rx = r * (1 + motion) * (1 - 0.3 * squash);
    const ry = (r * (1 + 0.5 * squash)) / (1 + 0.15 * motion);
    const banked = 1 + 0.6 * clamp(ball.momentum / 3, 0, 1);

    // A ring marks what is temporary: a Split twin, or a real ball while it is phasing.
    if (ball.clone)
      pen.ring(ball.x, ball.y, r * 1.7 + 1.2 * Math.sin(time * 13 + ball.id), 1.6, color, 0.75 * alpha);
    else if (phasing && !ball.child) pen.ring(ball.x, ball.y, r * 1.45, 1.8, 0xe6d0ff, 0.7 * alpha);

    // Balls are the protagonists: a wide halo, a saturated bloom and a hot white core.
    pen.light(ball.x, ball.y, rx * 5.4 * banked, ry * 5.4 * banked, color, 0.3 * alpha * haloWide, 0.12, rot);
    pen.light(
      ball.x,
      ball.y,
      rx * 2.8 * banked,
      ry * 2.8 * banked,
      color,
      0.95 * alpha * haloBloom,
      0.45,
      rot,
    );
    pen.light(ball.x, ball.y, rx * 1.75, ry * 1.75, coreSoft, alpha * coreLight, 0.8, rot);
    pen.light(ball.x, ball.y, rx * 1.3, ry * 1.3, coreHot, alpha * coreLight, 0.96, rot);

    if (s.solarDps > 0 && !ball.ghost) {
      pen.disc(ball.x, ball.y, s.solarRadius, 0xff6b1a, 0.16, 0.1);
      pen.ring(ball.x, ball.y, s.solarRadius, 3, 0xff8a3d, 0.07 + 0.04 * Math.sin(time * 13));
    }

    // A ball she has marked for her own: a glitching ring in her blue that closes as the rewrite
    // nears — the mark is a promise of a shot to come, and of the ball to be taken back.
    if (ball.mark > 0) {
      const urgency = clamp(1 - ball.mark / 0.8, 0, 1);
      const glitch = 0.75 + 0.25 * Math.sin(time * 30 + ball.id * 2.1);
      pen.ring(ball.x, ball.y, r + 6 + 3 * (1 - urgency), 1.6, 0x7ec8ff, (0.35 + 0.55 * urgency) * glitch);
      pen.ring(ball.x, ball.y, r + 11, 1, 0xeaf7ff, 0.2 * glitch);
    }
  }

  // Launch fan: shows where the volley will go during the countdown.
  if (intro) {
    const p = world.paddle;
    const count = Math.max(1, world.balls.length);
    const shown = Math.min(count, 9);
    const alpha = 0.2 + 0.2 * Math.sin(time * 9);
    for (let i = 0; i < shown; i++) {
      const angle = shown === 1 ? -Math.PI / 2 : -Math.PI / 2 + ((i / (shown - 1)) * 2 - 1) * 0.95;
      const reach = 150 + 30 * Math.sin(time * 5 + i);
      pen.beam(p.x, p.y, p.x + Math.cos(angle) * reach, p.y + Math.sin(angle) * reach, 1.6, tint, alpha, 0);
    }
  }
}

/**
 * A lane of lightning told of (`bolt`): a thin lane with the wheel turning at the head of it —
 * told the way a laser's lane is, haze gathering toward a lit thread — and a glow where it meets
 * the paddle's line. `bracket` adds the red mark any lane's, for the hold that meets it is the
 * same hold; a lane thrown for the player (`companionSkills.ts`) has none, there being nothing
 * there to hold.
 */
function tellBoltLane(
  pen: Pen,
  x: number,
  width: number,
  color: number,
  far: number,
  time: number,
  pulse: number,
  ground: number,
  bracket: boolean,
): void {
  const top = BOLT_SKY;
  const middle = (top + ground) / 2;
  const half = (ground - top) / 2;
  pen.light(x, middle, width * (0.9 + 0.4 * far), half, color, 0.06 + 0.15 * far, 0.2);
  pen.beam(x, top, x, ground, 1.4 + 1.1 * far, color, 0.22 + 0.5 * far, 0.9);
  // The wheel at the head of the lane: a ring turning, spokes within it.
  const wheelY = top + 34;
  pen.light(x, wheelY, 26 + 12 * far, 26 + 12 * far, color, 0.18 + 0.4 * far, 0.4);
  pen.ring(x, wheelY, 16, 1.6, color, (0.35 + 0.55 * far) * (0.7 + 0.3 * pulse));
  pen.ring(x, wheelY, 10.5, 1.1, 0xfff6d8, 0.22 + 0.4 * far);
  const spin = time * 2.6;
  for (let spoke = 0; spoke < 4; spoke++) {
    const at = spin + (spoke / 4) * TAU;
    pen.beam(
      x + Math.cos(at) * 5,
      wheelY + Math.sin(at) * 5,
      x + Math.cos(at) * 15,
      wheelY + Math.sin(at) * 15,
      1.2,
      color,
      0.28 + 0.5 * far,
      0.8,
    );
  }
  pen.light(x, ground, width * (0.55 + 0.45 * far), 3.5, color, 0.3 + 0.55 * far, 0.6);
  if (bracket) {
    pen.stroke(x, ground, width * 0.62 + 6, 3.2, 0xff3d5a, 1.6, 0.12 + 0.62 * far * (0.6 + 0.4 * pulse), 3);
  }
}

function drawHazards(pen: Pen, world: World, time: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 14);

  // Shrapnel: white needles.
  for (const shard of world.shards) {
    if (shard.dead) continue;
    const angle = Math.atan2(shard.vy, shard.vx);
    pen.light(shard.x, shard.y, 10, 2.2, [2.4, 2.4, 2.6], 0.9, 0.8, angle);
  }

  for (const pickup of world.pickups) {
    if (pickup.dead) continue;
    if (pickup.kind === 'crystal') {
      pen.light(pickup.x, pickup.y, 18, 18, 0xffd23c, 0.45, 0.5);
      pen.surface(pickup.x, pickup.y, 6, 6, 0xffd23c, { rot: time * 4, radius: 1.5, halo: 0.5 });
    } else if (pickup.kind === 'heart') {
      pen.light(pickup.x, pickup.y, 22, 22, 0xff5c8a, 0.5, 0.5);
      pen.surface(pickup.x, pickup.y, 7.5, 7.5, 0xff5c8a, { radius: 7.5, halo: 0.5 });
      pen.disc(pickup.x - 2.4, pickup.y - 2.6, 2.2, 0xffffff, 0.9, 0.9);
    } else {
      // A capsule: a bright pill in its buff's colour, turning over inside a ring that breathes.
      const color = BUFF_MAP[pickup.buff ?? 'overcharge'].color;
      const spin = time * 2.6 + pickup.id;
      pen.light(pickup.x, pickup.y, 34, 34, color, 0.5, 0.5);
      pen.surface(pickup.x, pickup.y, 10.5, 6.5, color, { rot: spin, radius: 6.5, halo: 0.7 });
      pen.surface(pickup.x, pickup.y, 4.2, 4.2, 0xffffff, { rot: -spin * 0.7, radius: 1.5 });
      pen.ring(pickup.x, pickup.y, 17 + 3 * Math.sin(time * 5 + pickup.id), 1.6, color, 0.8);
    }
  }

  // An attack gathering to be thrown: a ring in her colour closing on the place it will come
  // from, and a light brightening as it closes — read as "something is coming here" before it
  // has left, which is the whole of what makes a heavy attack fair.
  for (const charge of world.charges()) {
    const far = clamp(1 - charge.left / charge.whole, 0, 1);
    const color = charge.color;
    // Her wings folding in on a shot (`ChargeTell`): the light of them runs in from both their ends
    // to the place it gathers, and what it gathers into is drawn growing there — the ball itself,
    // assembling a size at a time, so that what leaves her is something the eye watched being made.
    // A wind told of at her staff (`ChargeTell`): the light gathers there with the streaks of
    // what is coming already running off it, the whole field told which way the weather is about
    // to bend everything that flies through it.
    if (charge.form === 'gust') {
      const dir = charge.dir ?? 1;
      pen.light(charge.x, charge.y, 26 + 26 * far, 26 + 26 * far, color, 0.2 + 0.5 * far, 0.5);
      pen.ring(charge.x, charge.y, 12 + 44 * (1 - easeOutCubic(far)), 2, color, 0.25 + 0.7 * far);
      for (let streak = 0; streak < 3; streak++) {
        const y = charge.y + (streak - 1) * 16;
        const run = easeInCubic(far) * (50 + streak * 26);
        pen.beam(
          charge.x + dir * 8,
          y,
          charge.x + dir * (26 + run),
          y + 4,
          1.6,
          color,
          0.12 + 0.5 * far,
          0.7,
        );
      }
    }
    const ends = charge.form === 'converge' && world.character ? wingTipsOf(world.characterDiscs()) : null;
    if (ends) {
      const run = easeInCubic(far);
      for (const end of [ends.left, ends.right]) {
        pen.beam(
          end.x + (charge.x - end.x) * run,
          end.y + (charge.y - end.y) * run,
          charge.x,
          charge.y,
          2.5 + 6 * far,
          color,
          0.1 + 0.6 * far,
          0.9,
        );
        pen.light(end.x, end.y, 9 + 18 * far, 9 + 18 * far, color, 0.22 + 0.55 * far, 0.5);
      }
      const born = clamp((far - 0.2) / 0.8, 0, 1);
      infernoBall(
        pen,
        charge.x,
        charge.y,
        INFERNO_RADIUS * (0.25 + 0.75 * easeOutCubic(born)),
        time,
        7,
        0.45 + 0.55 * born,
      );
    }
    pen.light(charge.x, charge.y, 30 + 30 * far, 30 + 30 * far, color, 0.2 + 0.55 * far, 0.5);
    pen.ring(charge.x, charge.y, 12 + 50 * (1 - easeOutCubic(far)), 2.2, color, 0.25 + 0.75 * far);
    pen.ring(charge.x, charge.y, 7 + 2 * pulse, 1.4, 0xffffff, 0.3 + 0.6 * far);
  }
  // The lanes an attack has told of: a column that gathers from haze toward a bright hair the
  // longer it hangs, and a tick on the paddle's line where it will strike. What is lit is the
  // whole of the attack, so the lane reads plain and grows only brighter, never wider than the
  // lane it will strike down.
  for (const beam of world.beams()) {
    const far = clamp(1 - beam.left / beam.whole, 0, 1);
    if (beam.form === 'bolt') {
      // The clock's lightning (`bolt`): a thin gold lane with the wheel turning at the head of
      // it — told the way a laser's lane is, haze gathering toward a lit thread — and the red
      // bracket any lane's, for the hold that meets it is the same hold.
      tellBoltLane(pen, beam.x, beam.width, beam.color, far, time, pulse, world.paddle.y, true);
      continue;
    }
    if (beam.form === 'lance') {
      // A wing thrust's telling (`lance`): a cold column of steel the width of the stroke, told
      // the way a laser's lane is — haze gathering toward a lit edge the longer it hangs — with a
      // line run in from each end of her wings to the point it strikes, so the eye reads both
      // where the edge will come from and where it will close. The red bracket is any lane's, for
      // the hold that meets it is the same hold.
      const ends = world.character ? wingTipsOf(world.characterDiscs()) : null;
      const ground = world.paddle.y;
      const top = ends ? Math.max(WALL, Math.min(ends.left.y, ends.right.y)) : ground - 420;
      const middle = (top + ground) / 2;
      const half = (ground - top) / 2;
      pen.light(beam.x, middle, beam.width * (1.1 + 0.5 * far), half, beam.color, 0.1 + 0.26 * far, 0.25);
      pen.light(beam.x, middle, beam.width * 0.45, half, 0xf4f0ff, 0.06 + 0.3 * far, 0.6);
      pen.beam(beam.x, top, beam.x, ground, 1.8 + 1.2 * far, 0xf4f0ff, 0.3 + 0.55 * far, 0.9);
      if (ends)
        for (const end of [ends.left, ends.right]) {
          pen.beam(end.x, end.y, beam.x, ground, 1.4, beam.color, 0.1 + 0.55 * far, 0.8);
          pen.light(end.x, end.y, 7 + 15 * far, 7 + 15 * far, beam.color, 0.22 + 0.55 * far, 0.5);
        }
      pen.light(beam.x, ground, beam.width * (0.55 + 0.45 * far), 3.5, beam.color, 0.3 + 0.55 * far, 0.6);
      pen.stroke(
        beam.x,
        ground,
        beam.width * 0.62 + 6,
        3.2,
        0xff3d5a,
        1.6,
        0.12 + 0.62 * far * (0.6 + 0.4 * pulse),
        3,
      );
      continue;
    }
    pen.light(
      beam.x,
      ARENA_H * 0.52,
      beam.width * (0.9 + 0.6 * far),
      ARENA_H * 0.58,
      beam.color,
      0.07 + 0.13 * far,
      0.2,
    );
    pen.light(beam.x, ARENA_H * 0.52, 1.6, ARENA_H * 0.55, beam.color, 0.1 + 0.45 * far, 0.55);
    pen.light(
      beam.x,
      world.paddle.y,
      beam.width * (0.55 + 0.45 * far),
      3.5,
      beam.color,
      0.3 + 0.55 * far,
      0.6,
    );
    // The landing, told in the same red every flying shot's fall is told in: a bracket on the
    // strike line as wide as the lane, brightening and quickening as the hanging runs out. The
    // haze above says a lane is lit; this says exactly where not to be when it comes down.
    pen.stroke(
      beam.x,
      world.paddle.y,
      beam.width * 0.62 + 6,
      3.2,
      0xff3d5a,
      1.6,
      0.12 + 0.62 * far * (0.6 + 0.4 * pulse),
      3,
    );
  }

  // The interference fields she has cast: a dome of her light standing on the open field, drawn
  // the whole while it rewrites what flies inside it. The rim breathes, a faint inner ring marks
  // the reach, and a sweep-hand turns inside at the dome's own rate — the spin it puts on every
  // ball's course, told in the dome itself.
  for (const zone of world.jamZones()) {
    const age = zone.whole - zone.left;
    const alpha = clamp(Math.min(age, zone.left) / 0.35, 0, 1);
    const r = zone.r * (1 + 0.03 * Math.sin(time * 5 + zone.x));
    pen.light(zone.x, zone.y, r * 1.3, r * 1.3, zone.color, 0.05 + 0.06 * alpha, 0.5);
    pen.disc(zone.x, zone.y, r, zone.color, 0.12 * alpha, 0.5);
    pen.ring(zone.x, zone.y, r, 1.8, zone.color, 0.5 * alpha + 0.12);
    pen.ring(zone.x, zone.y, r * 0.62, 1.1, 0xeaf7ff, 0.14 * alpha);
    pen.light(zone.x, zone.y, r * 0.8, 1.2, zone.color, 0.28 * alpha, 0.4, time * zone.spin * 2.2);
  }

  // The songs she has sung — one cone of light between two points, and the patch it strikes.
  //
  // Two points fix it: her mouth, which moves as she does, and the centre of the patch on the
  // ground, which stands still. Between them is one solid face — a trumpet, narrow at her lips
  // and the patch's full width where it lands — with a white stripe down its middle that widens
  // with the cone. Being one shape it has no seams, and its sides are straight. The patch is
  // told first, while the light gathers at her mouth; the cone grows from her lips down to it as
  // the song travels; it stands whole while the patch strikes, flaring on each beat; and it goes
  // out all at once when the song is spent. Nothing of it is a thing to be hit: it is light.
  // A beat is met like any attack: the paddle holding the column catches it, and the flare lands
  // on the paddle instead of the ground — the patch dims, the light breaking on her.
  for (const field of world.strikes()) {
    // Her great sword stands on the same ground; it is drawn just below, as a blade and not a cone.
    if (field.form !== 'song') continue;
    const song = field;
    const green = 0x7fe05a;
    const pale = 0xeaffd0;
    const centreY = song.y + song.depth / 2;
    const half = song.width / 2;
    const mouth = song.fromY;
    const landed = song.age >= song.travel;
    const spent = song.age - song.travel;
    // How far down the cone has grown: nothing at her lips, the whole way once it has landed.
    const grown = clamp(song.age / song.travel, 0, 1);
    const reach = mouth + (song.y - mouth) * grown;
    // Out all at once at the end: a short fade, so it reads as one thing leaving.
    const fade = clamp((song.span - spent) / 0.25, 0, 1);
    const beat = landed ? clamp(1 - song.next / song.every, 0, 1) : 0;
    const strike = Math.pow(beat, 3);
    // Whether the paddle holds the light: the same overlap the world judges its beats by.
    const paddle = world.paddle;
    const blocked = Math.abs(paddle.x - song.x) <= half + paddle.halfW;

    // ── The patch, told first: the ground the cone will strike, lit ahead of it. ──
    const told = landed ? 1 : 0.35 + 0.65 * grown;
    // One patch, one frame: a lit band of the paddle's own ground, its width the paddle's width —
    // quieter while the paddle holds the light, since the ground is not what is being struck.
    const hold = blocked ? 0 : 1;
    pen.surface(song.x, centreY, half, song.depth / 2, green, {
      radius: 14,
      alpha: (0.07 + 0.07 * hold) * told * fade,
    });
    pen.stroke(
      song.x,
      centreY,
      half,
      song.depth / 2,
      green,
      2.2,
      (0.35 + 0.45 * told + 0.2 * strike * hold) * fade,
      14,
    );

    if (!landed || spent < song.span) {
      // ── The cone: the mouth to the patch's top edge, one face. ──
      // Where it has got to on its way down, and how wide it is there: a thread at her lips,
      // the patch's full width at the ground, opening early (a trumpet, not a needle).
      const tipW = 7 + (song.width - 7) * Math.pow(grown, 0.42);
      // The green face, with its bright edges; a pale inner cone; the white stripe, hot.
      pen.cone(song.x, mouth, 8, song.x, reach, tipW, green, 0.72 * fade, 0.45, strike * 0.7);
      pen.cone(song.x, mouth, 5, song.x, reach, tipW * 0.62, pale, 0.62 * fade, 0.6, strike * 0.6);
      pen.cone(song.x, mouth, 3, song.x, reach, tipW * 0.26, 0xffffff, 0.7 * fade, 0.9, strike * 0.8);
      // The bloom shed around it: one broad soft glow the length of the cone, and the lips it
      // leaves from.
      pen.light(song.x, (mouth + reach) / 2, tipW * 0.75, (reach - mouth) / 2, green, 0.2 * fade, 0.12);
      pen.light(song.x, mouth, 36, 24, pale, 0.7 * fade, 0.35);
      pen.light(song.x, mouth, 12, 9, 0xffffff, 0.9 * fade, 0.5);
      // Where it meets whatever holds it: the ground's bright lip, flaring on the beat — or,
      // while the paddle holds the light, the beat breaking on the paddle itself.
      if (grown > 0.85) {
        if (blocked) {
          pen.light(paddle.x, paddle.y - 6, half, 13, green, (0.5 + 0.5 * strike) * fade, 0.28);
          pen.light(paddle.x, paddle.y - 6, half * 0.45, 8, 0xffffff, (0.4 + 0.55 * strike) * fade, 0.4);
        } else {
          pen.light(song.x, song.y + 6, half * 1.05, 16, green, (0.45 + 0.45 * strike) * fade, 0.25);
          pen.light(song.x, song.y + 6, half * 0.5, 10, 0xffffff, (0.4 + 0.5 * strike) * fade, 0.4);
        }
      }
    }
  }

  // Her great sword, come down and standing — the plunge.
  //
  // Told first, for the whole of its telling: the patch of the paddle's ground lit where it will
  // fall, a hair of light down the lane it will come down in, and the light gathering at her
  // sword hand. Then the blade falls the lane — a sword's breadth of blue-white light, a thread
  // at the top of the field and its point foremost, trailed by its own wake — and is planted in
  // the patch with a flash. It stands there while the patch strikes, flaring on each beat, and
  // goes out all at once when it is spent. Nothing of it is a thing to be hit: it is light, and
  // a ball that crosses it is lost to it.
  for (const strike of world.strikes()) {
    if (strike.form !== 'plunge') continue;
    const blue = strike.color;
    const pale = 0xdff1ff;
    const centreY = strike.y + strike.depth / 2;
    const half = strike.width / 2;
    const floor = strike.y + strike.depth;
    const arrived = strike.tell + strike.travel;
    const spent = strike.age - arrived;
    const landed = spent >= 0;
    // How far into the telling, and how far the blade has fallen: nothing moves while it is told.
    const told = clamp(strike.age / Math.max(0.001, strike.tell), 0, 1);
    const down = landed
      ? 1
      : strike.age < strike.tell
        ? 0
        : easeInCubic(clamp((strike.age - strike.tell) / strike.travel, 0, 1));
    // Out all at once at the end: a short fade, so it reads as one thing leaving.
    const fade = clamp((strike.span - spent) / 0.25, 0, 1);
    const beat = landed ? clamp(1 - strike.next / strike.every, 0, 1) : 0;
    const flare = Math.pow(beat, 3);
    // Whether the paddle holds the blade: the same overlap the world judges its beats by.
    const blocked = Math.abs(world.paddle.x - strike.x) <= half + world.paddle.halfW;
    // The landing: the whole blade white for a breath, where it came down.
    const slam = landed ? clamp(1 - spent / 0.16, 0, 1) : 0;
    const flash = Math.max(slam, flare * 0.7);

    // ── The patch, told first: the ground the blade will come down on, lit ahead of it. ──
    const lit = landed ? 1 : 0.3 + 0.7 * told;
    // Quieter while the paddle holds the blade, since the ground is not what is being struck.
    const hold = blocked ? 0 : 1;
    pen.surface(strike.x, centreY, half, strike.depth / 2, blue, {
      radius: 14,
      alpha: (0.07 + 0.07 * hold) * lit * fade,
    });
    // While it is told the frame tightens towards the fall: a blink in its last breath.
    const urgent = !landed && strike.age > strike.tell - 0.3 ? 0.25 * pulse : 0;
    pen.stroke(
      strike.x,
      centreY,
      half,
      strike.depth / 2,
      blue,
      2.2,
      (0.35 + 0.45 * lit + 0.2 * flare + urgent) * fade,
      14,
    );

    if (!landed && strike.age < strike.tell) {
      // ── The telling: the lane it will come down in, and the light gathering at her hand. ──
      pen.light(
        strike.x,
        ARENA_H * 0.52,
        strike.blade * (0.9 + 0.6 * told),
        ARENA_H * 0.56,
        blue,
        0.07 + 0.13 * told,
        0.2,
      );
      // A hair of light down the middle of the lane, brightening as the telling runs out: the
      // line the blade will come down, read as a line and not a fog.
      pen.beam(strike.x, 0, strike.x, floor, 2, blue, 0.08 + 0.42 * told, 1.6);
      pen.light(strike.x, floor, half * (0.55 + 0.45 * told), 3.5, blue, 0.3 + 0.55 * told, 0.6);
      pen.light(strike.handX, strike.handY, 30 + 30 * told, 30 + 30 * told, blue, 0.2 + 0.55 * told, 0.5);
      pen.ring(strike.handX, strike.handY, 12 + 50 * (1 - easeOutCubic(told)), 2.2, blue, 0.25 + 0.75 * told);
      pen.ring(strike.handX, strike.handY, 7 + 2 * pulse, 1.4, 0xffffff, 0.3 + 0.6 * told);
    } else {
      // ── The blade: a sword's breadth down the middle of the lane, its point in the patch. ──
      // How long the point is, and where it has got to: off the top of the field when nothing has
      // fallen, in the floor of the patch once it has landed. The body runs up from the point
      // past the top of the field, so the blade is a whole lane of light and never a floating thing.
      const point = 110;
      const tip = -point + (floor + point) * down;
      const shoulder = tip - point;
      const top = shoulder - ARENA_H;
      // One blade, three lights: the blue body with its lit edges; a paler inner blade; the white
      // stripe, hot — the body a box, the point a wedge with its apex at the tip.
      const blade = (share: number, color: number, alpha: number, core: number, lift = 0): void => {
        const w = strike.blade * share;
        const at = tip - lift;
        const to = shoulder - lift;
        pen.cone(strike.x, top - lift, w, strike.x, to, w, color, alpha, core, flash);
        pen.cone(strike.x, at, 0, strike.x, to, w, color, alpha, core, flash);
      };
      // Its wake while it falls: the blade it was a breath ago, twice, going fainter upwards.
      if (!landed) {
        blade(1, blue, 0.16 * fade, 0, 150 * down);
        blade(1, blue, 0.3 * fade, 0, 70 * down);
      }
      blade(1, blue, 0.78 * fade, 0.45);
      blade(0.62, pale, 0.62 * fade, 0.6);
      blade(0.3, 0xffffff, 0.8 * fade, 0.9);
      // The bloom shed around it, the length of the lane, and where it meets the ground: a bright
      // lip, flaring on the beat and white at the landing.
      pen.light(strike.x, tip / 2, strike.blade * 1.5, tip / 2, blue, 0.2 * fade, 0.12);
      if (landed) {
        // On the beat: a bright lip at the ground — or, while the paddle holds the blade, the
        // beat breaking on the paddle itself, the way the song's does.
        if (blocked) {
          pen.light(world.paddle.x, world.paddle.y - 6, half, 13, blue, (0.5 + 0.5 * flare) * fade, 0.28);
          pen.light(
            world.paddle.x,
            world.paddle.y - 6,
            half * 0.45,
            8,
            0xffffff,
            (0.4 + 0.55 * flare) * fade,
            0.4,
          );
        } else {
          pen.light(strike.x, strike.y + 6, half * 1.05, 16, blue, (0.45 + 0.45 * flare) * fade, 0.25);
        }
        pen.light(
          strike.x,
          strike.y + 6,
          half * (0.5 + 0.5 * slam),
          10 + 8 * slam,
          0xffffff,
          (0.4 + 0.6 * slam) * fade,
          0.4,
        );
      }
    }
  }

  for (const bullet of world.bullets) {
    if (bullet.dead) continue;
    // Landing marker on the floor line: tells the player exactly where to be. A shot that flies —
    // curling, weaving, dashing, steering — is marked where it will come down, found by flying it
    // forward as the world steps it: where it stands now is the one place a curling shot is not
    // going, and one that never reaches the floor is not marked at all.
    let landing: { x: number; urgency: number } | null = null;
    if (bullet.vy > 0 && bullet.y > ARENA_H * 0.45) {
      const byHeight = clamp((bullet.y - ARENA_H * 0.45) / (ARENA_H * 0.4), 0, 1);
      if (isLive(bullet)) {
        const found = flightLanding(bullet, world.paddle, ARENA_WALLS);
        if (found) landing = { x: found.x, urgency: Math.max(byHeight, clamp(1 - found.t / 2.5, 0, 1)) };
      } else landing = { x: bullet.x, urgency: byHeight };
    }
    if (landing) {
      pen.stroke(
        landing.x,
        ARENA_H - 9,
        16,
        2.5,
        0xff3d5a,
        1.5,
        0.25 + 0.6 * landing.urgency * (0.6 + 0.4 * pulse),
        2.5,
      );
    }
    // A shot that goes off where it lands tells the whole of its reach on the floor line, in the
    // same red: the bracket is as wide as the burst, so that standing beside the mark reads for
    // what it is — inside it. Wide enough to read across the field, with a tick up at each end,
    // and it is hers alone: nothing else she throws is marked further than a paddle's width.
    if (bullet.burst !== undefined && bullet.vy > 0 && bullet.y > ARENA_H * 0.45) {
      const near = clamp((bullet.y - ARENA_H * 0.45) / (ARENA_H * 0.4), 0, 1);
      const lit = 0.16 + 0.6 * near * (0.6 + 0.4 * pulse);
      const floor = ARENA_H - 9;
      pen.stroke(bullet.x, floor, bullet.burst, 4.5, 0xff3d5a, 2, lit, 4.5);
      for (const side of [-1, 1])
        pen.stroke(bullet.x + side * bullet.burst, floor - 7, 2.4, 9, 0xff3d5a, 2, lit, 2.4);
    }
    // What a projectile looks like is a painter's key on the bullet (`game/bossShots.ts` names
    // it); a key with no painter falls back to the standard diamond, so an unknown shot is a
    // known shot rather than nothing.
    const painter =
      SHOT_PAINTERS[bullet.visual ?? (bullet.big ? 'orb' : 'standard')] ?? SHOT_PAINTERS.standard!;
    painter(pen, bullet, time);
  }

  // A companion's lights: on their way up the field in her colour, by the same painters as the
  // shots they answer — ringed in white, so that what is hers among what is coming down is never
  // read as what is coming down.
  for (const shot of world.companionShots) {
    const painter = SHOT_PAINTERS[shot.visual ?? 'standard'] ?? SHOT_PAINTERS.standard!;
    if (shot.cast.kind === 'hack') {
      // One her domain turned: the chip it was, in the green it has become — a halo of that
      // green under it, wide enough to sort from what is still coming down in white.
      pen.light(shot.x, shot.y, 28, 28, HACK_COLOR, 0.75, 0.45);
    }
    painter(pen, shot, time);
    pen.ring(shot.x, shot.y, shot.r + 4, 0.8, 0xffffff, 0.3);
  }
  // 诺瓦's column while it runs: a lane of her cold light standing on the paddle and following
  // it, brightest just before it strikes down itself.
  const column = world.companionBeam;
  if (column) {
    const far = clamp(1 - column.tick / BEAM_TICK, 0, 1);
    const height = world.paddle.y - WALL;
    pen.light(
      world.paddle.x,
      WALL + height / 2,
      BEAM_WIDTH * (0.8 + 0.5 * far),
      height,
      column.cast.color,
      0.14 + 0.3 * far,
      0.35,
    );
    pen.light(world.paddle.x, WALL + height / 2, 1.8, height * 0.98, 0xffffff, 0.2 + 0.4 * far, 0.6);
  }
  // 妮姆芙's Paradise Song: a green cone of light poured up from where the paddle stood to the
  // field, pulsing on each beat and fading cleanly when spent.
  for (const song of world.companionSongs) {
    const green = 0x7fe05a;
    const pale = 0xeaffd0;
    const landed = song.age >= song.travel;
    const spent = song.age - song.travel;
    const grown = clamp(song.age / song.travel, 0, 1);
    const reachX = song.fromX + (song.toX - song.fromX) * grown;
    const reachY = song.fromY + (song.toY - song.fromY) * grown;
    const fade = spent <= 0 ? 1 : clamp((song.span - spent) / 0.22, 0, 1);
    const beat = landed && song.beats < song.cast.cap ? clamp(1 - song.next / song.every, 0, 1) : 0;
    const strike = Math.pow(beat, 3);
    const half = song.width / 2;
    const tipW = 7 + (song.width - 7) * Math.pow(grown, 0.42);
    pen.cone(song.fromX, song.fromY, 8, reachX, reachY, tipW, green, 0.68 * fade, 0.45, strike * 0.7);
    pen.cone(song.fromX, song.fromY, 5, reachX, reachY, tipW * 0.62, pale, 0.58 * fade, 0.6, strike * 0.6);
    pen.cone(
      song.fromX,
      song.fromY,
      3,
      reachX,
      reachY,
      tipW * 0.26,
      0xffffff,
      0.68 * fade,
      0.9,
      strike * 0.8,
    );
    pen.light(
      (song.fromX + reachX) / 2,
      (song.fromY + reachY) / 2,
      tipW * 0.75,
      Math.abs(reachY - song.fromY) / 2,
      green,
      0.18 * fade,
      0.12,
    );
    pen.light(song.fromX, song.fromY, 32, 22, pale, 0.68 * fade, 0.35);
    pen.light(song.fromX, song.fromY, 11, 8, 0xffffff, 0.88 * fade, 0.5);
    if (grown > 0.85) {
      pen.light(song.toX, song.toY, half * 1.05, 18, green, (0.42 + 0.45 * strike) * fade, 0.25);
      pen.light(song.toX, song.toY, half * 0.5, 11, 0xffffff, (0.38 + 0.52 * strike) * fade, 0.4);
    }
  }
  // 阿斯特蕾亚's Super-Vibrating Photon Sword: a blue-white great sword thrusting up from below
  // into the field, trailed by its wake, flashing white at impact, and pulsing on each beat.
  for (const plunge of world.companionPlunges) {
    const blue = plunge.color;
    const pale = 0xdff1ff;
    const spent = plunge.age - plunge.travel;
    const landed = spent >= 0;
    const up = landed ? 1 : easeInCubic(clamp(plunge.age / plunge.travel, 0, 1));
    const fade = spent <= 0 ? 1 : clamp((plunge.span - spent) / 0.22, 0, 1);
    const beat = landed && plunge.beats < plunge.cast.cap ? clamp(1 - plunge.next / plunge.every, 0, 1) : 0;
    const flare = Math.pow(beat, 3);
    const slam = landed ? clamp(1 - spent / 0.16, 0, 1) : 0;
    const flash = Math.max(slam, flare * 0.7);
    const point = 110;
    const tip = ARENA_H + point - (ARENA_H + point - WALL) * up;
    const shoulder = tip + point;
    const base = shoulder + ARENA_H;
    const blade = (share: number, color: number, alpha: number, core: number, drop = 0): void => {
      const w = plunge.blade * share;
      const at = tip + drop;
      const to = shoulder + drop;
      pen.cone(plunge.x, base + drop, w, plunge.x, to, w, color, alpha, core, flash);
      pen.cone(plunge.x, at, 0, plunge.x, to, w, color, alpha, core, flash);
    };
    if (!landed) {
      blade(1, blue, 0.16 * fade, 0, 150 * up);
      blade(1, blue, 0.3 * fade, 0, 70 * up);
    }
    blade(1, blue, 0.78 * fade, 0.45);
    blade(0.62, pale, 0.62 * fade, 0.6);
    blade(0.3, 0xffffff, 0.8 * fade, 0.9);
    pen.light(plunge.x, (tip + ARENA_H) / 2, plunge.blade * 1.4, (ARENA_H - tip) / 2, blue, 0.2 * fade, 0.12);
    if (landed) {
      const half = plunge.width / 2;
      pen.light(plunge.x, WALL + 8, half * 0.9, 18, blue, (0.45 + 0.45 * flare) * fade, 0.25);
      pen.light(
        plunge.x,
        WALL + 8,
        half * (0.45 + 0.45 * slam),
        11 + 8 * slam,
        0xffffff,
        (0.4 + 0.6 * slam) * fade,
        0.4,
      );
    }
  }
  // 日和's lightning for the player (`companionSkills.ts`): each lane told of the way her own
  // volley's is — haze gathering toward a lit thread, the wheel turning at its head — in the
  // colour of her cast, and told again between two bolts down one lane. No bracket on the
  // paddle's line: the lane is hers for the player, and nothing in it is to be held.
  for (const bolt of world.companionBolts) {
    const far = clamp(1 - bolt.left / bolt.whole, 0, 1);
    tellBoltLane(pen, bolt.x, bolt.width, bolt.cast.color, far, time, pulse, world.paddle.y, false);
  }

  // 妮姆芙's hack field for the player (`companionSkills.ts`): a band laid across the middle of
  // the field for as long as her domain holds, in the green it turns a shot to — a frame about a
  // glow, and pale threads running along it as if lines were being read. It brightens as it
  // opens and thins as it closes; what it has already turned quiets it a little.
  const hack = world.companionHack;
  if (hack) {
    const fade = clamp(Math.min(hack.dur - hack.t, hack.t) / 0.25, 0, 1);
    const strength = fade * (1 - 0.4 * (hack.taken / hack.max));
    const left = WALL + 5;
    const right = ARENA_W - WALL - 5;
    const run = right - left;
    pen.light(ARENA_W / 2, HACK_Y, run / 2, 70, HACK_COLOR, 0.2 * strength, 0.3);
    pen.stroke(
      ARENA_W / 2,
      HACK_Y,
      run / 2,
      HACK_HALF,
      HACK_COLOR,
      2,
      (0.45 + 0.35 * pulse) * fade,
      HACK_HALF,
    );
    for (let thread = 0; thread < 7; thread++) {
      const speed = 130 + 30 * (thread % 4);
      const at = left + ((((time * speed * (thread % 2 ? -1 : 1)) % run) + run) % run);
      const y = HACK_Y + ((thread - 3) / 3) * HACK_HALF * 0.58;
      pen.beam(at - 20, y, at + 20, y, 1.2, 0xd6ffe2, 0.3 * strength, 0.9);
    }
  }

  // 卡奥斯's chimera for the player (`companionSkills.ts`): the fireball hangs drawn by its own
  // painter among the shots; where it bloomed, a patch of burning embers — a breathing wash of
  // burning about its reach, sparks drifting up through it, and the rim a ring that holds it.
  for (const patch of world.companionChimeras) {
    const born = clamp((patch.dur - patch.t) / 0.3, 0, 1);
    const fade = patch.t < 0.4 ? Math.max(0, patch.t / 0.4) : 1;
    const flicker = 0.85 + 0.15 * Math.sin(time * 11 + patch.x);
    pen.haze(patch.x, patch.y, patch.r, patch.r * 0.8, CHIMERA_COLOR, 0.17 * born * fade * flicker, 0.4);
    pen.ring(
      patch.x,
      patch.y,
      patch.r,
      1.6,
      CHIMERA_COLOR,
      (0.3 + 0.12 * Math.sin(time * 5 + patch.y)) * born * fade,
    );
    for (let ember = 0; ember < 7; ember++) {
      const drift = (time * (46 + (ember % 3) * 24) + ember * 89) % (patch.r * 1.3);
      const x = patch.x + Math.sin(drift * 0.05 + ember * 2.1) * patch.r * 0.55;
      const y = patch.y + patch.r * 0.55 - drift;
      pen.light(x, y, 5, 9, 0xffd9a8, 0.65 * born * fade, 0.5);
    }
  }
}

/** How far a shot's dark rim stands out from it, in world units. */
const SHOT_RIM = 2.2;
/**
 * Artemis's colours, read off the picture. They are what the frame is to hold once the tone map
 * has had it, worked back through it: a plain red out of a hex comes out of ACES a soft pink, and
 * hers is a crimson. The red of her blade; the dark of the groove it cools in; the maroon it
 * cools to in there, and the pink it has taken by the groove's far end.
 */
const ARTEMIS_RED: Color = [1.12, 0.19, 0.23];
const ARTEMIS_GROOVE = 0x3a262e;
const ARTEMIS_CORE = 0x7d4a56;
const ARTEMIS_CORE_MID = 0xb9647a;
const ARTEMIS_CORE_PINK = 0xff7f93;
/**
 * Artemis's plume, the white-hot flare of the frame that caught her in flight: a cone that leaves
 * her at the flanks of her rear half and is nearly three of her heights across by her tail. In
 * pixels of her picture (the painter says what one is worth). Per station: how far back of the
 * nose it sits, how far out from her middle its two lobes are centred, and how far the fire
 * reaches to either side of her course. Two fires in one another — the skirt in her own pink, and
 * the white heart inside it, which only picks up behind the blade's point.
 */
type ArtemisFire = readonly (readonly [back: number, flank: number, reach: number])[];
const ARTEMIS_SKIRT: ArtemisFire = [
  [236, 38, 12],
  [412, 0, 130],
  [515, 0, 150],
  [824, 0, 0],
];
const ARTEMIS_HEART: ArtemisFire = [
  [362, 34, 14],
  [412, 6, 100],
  [515, 0, 118],
  [740, 0, 0],
];

/**
 * Apollo's plume: the fires trailing off the arrow's end — a broad violet one at its root, a
 * deeper lobe behind it, a last faint wisp, and the white-hot heart where it leaves the shaft.
 * Per fire: how far back of the plume's root it sits (before the flicker), its two radii, its
 * tint (null: the shot's own colour), its alpha and how soft it is.
 */
const ARROW_PLUME: {
  back: number;
  rx: number;
  ry: number;
  tint: number | null;
  alpha: number;
  sharp: number;
}[] = [
  { back: 0, rx: 40, ry: 65, tint: null, alpha: 0.6, sharp: 0.04 },
  { back: 28, rx: 34, ry: 50, tint: 0x7a3fd6, alpha: 0.5, sharp: 0.05 },
  { back: 60, rx: 26, ry: 30, tint: null, alpha: 0.32, sharp: 0.03 },
  { back: 8, rx: 20, ry: 25, tint: 0xf6efff, alpha: 0.6, sharp: 0.1 },
];

/**
 * A dark rim under a shot, a little larger than the shot is: whatever it crosses — her own bright
 * picture most of all, where every pattern of hers is born — it stays legible on top of it. The
 * way a curtain of shots has always been drawn: a saturated fill, a white heart, a dark edge.
 */
function rimmed(pen: Pen, x: number, y: number, hw: number, hh: number, rot: number, radius: number): void {
  pen.surface(x, y, hw + SHOT_RIM, hh + SHOT_RIM, 0x180a22, { rot, radius: radius + SHOT_RIM });
}

/**
 * 卡奥斯's great fireball, drawn off the picture it was designed from. From the rim in: a charred
 * crust cracked apart, the deep violet of the body showing through every crack; lightning crawling
 * the inside of the shell; a blue-white core with dark cracks about its rim. Off the top of the
 * ball, black-purple fire — wisps trailing the way fire reads on anything that burns.
 *
 * Everything dark here is a surface, and there are only three kinds of light — the core, the
 * lightning, a breath of aura. The scene lays every light over every surface, so a ball built of
 * light came out a white ball: what has to read black-purple has to be painted black-purple. And
 * nothing of the fire may be a stub sticking straight out, nor the shell a neat ring of tiles:
 * either read, and the ball is a virus under a lens, not a thing that burns.
 *
 * `r` is the ball's hit radius — the crust's own — and everything else keeps its share of it, so
 * the ball may be drawn small while it is still being made, and `alpha` fades it in. Given its
 * `heading`, the fire streams behind its fall; without one it stands up off it, as fire does. The
 * whole drawing breathes, the lightning is redrawn eight times a second and holds still between:
 * it steps, as lightning does, instead of shimmering.
 */
function infernoBall(
  pen: Pen,
  x: number,
  y: number,
  r: number,
  time: number,
  seed: number,
  alpha = 1,
  heading?: number,
): void {
  // A cheap deterministic hash: the same arc is the same arc until the lightning steps.
  const hash = (n: number): number => {
    const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const tick = Math.floor(time * 8);
  const blink = 0.55 + 0.45 * Math.sin(time * 31 + seed);
  const spin = time * 0.3;
  // A burning thing breathes: the whole drawing swells and ebbs a shade, a beat of its own.
  r *= 1 + 0.035 * Math.sin(time * 8 + seed * 1.7);
  const plate = 0x514b7c;
  const plateDark = 0x3c375e;
  const deep = 0x1a0b42;

  // The black fire: long wisps streaming off the ball, bunched about the direction fire goes —
  // behind its fall while it comes down, straight up while it gathers. Each is a tapering tongue
  // with a violet heart, flickering on its own; drawn as cones, thin at the tip and wide where
  // they leave the shell, so they read as flame and never as spikes.
  const up = heading === undefined ? -Math.PI / 2 : heading + Math.PI;
  const wisps = 7;
  for (let at = 0; at < wisps; at++) {
    const spread = (at / (wisps - 1) - 0.5) * 2.4;
    const angle = up + spread + Math.sin(time * 3.1 + at * 2.2) * 0.16;
    const length = r * (0.65 + 0.7 * hash(at * 7 + 1)) * (0.72 + 0.36 * Math.sin(time * 12 + at * 2.7));
    const thick = r * (0.19 + 0.08 * hash(at * 11 + 5));
    const base = r * 0.86;
    const baseX = x + Math.cos(angle) * base;
    const baseY = y + Math.sin(angle) * base;
    const tipX = x + Math.cos(angle) * (base + length);
    const tipY = y + Math.sin(angle) * (base + length);
    pen.cone(tipX, tipY, 0, baseX, baseY, thick, 0x2a1255, alpha * 0.94);
    pen.beam(
      baseX,
      baseY,
      x + Math.cos(angle) * (base + length * 0.6),
      y + Math.sin(angle) * (base + length * 0.6),
      2,
      0x8a4cff,
      0.3 * alpha,
      0.5,
    );
  }

  // A breath of aura, and the dark rim that keeps it legible over her own bright picture.
  pen.light(x, y, r * 1.7, r * 1.7, 0x5a2fd6, 0.1 * alpha, 0.3);
  rimmed(pen, x, y, r, r, 0, r);
  // The body: deep violet — the cracks read off it, so it stays dark; the lightning is what
  // lights it.
  pen.surface(x, y, r * 0.99, r * 0.99, deep, { radius: r * 0.99, alpha });
  // The lightning first: six arcs crawling the inside of the crust, each a different arc every
  // step — bright violet in the cracks, and what the shell is made of.
  for (let arc = 0; arc < 6; arc++) {
    const from = spin + (arc / 6) * TAU + hash(tick * 6 + arc) * 1.2;
    const span = 0.3 + hash(tick * 6 + arc + 40) * 0.4;
    let px = x + Math.cos(from) * r * 0.8;
    let py = y + Math.sin(from) * r * 0.8;
    for (let k = 1; k <= 3; k++) {
      const at = from + span * (k / 3);
      const reach = r * (0.52 + 0.24 * hash(tick * 31 + arc * 7 + k));
      const qx = x + Math.cos(at) * reach;
      const qy = y + Math.sin(at) * reach;
      pen.beam(px, py, qx, qy, 2, 0xdd5cff, 0.55 * blink * alpha, 1);
      px = qx;
      py = qy;
    }
  }
  // The crust: seven plates laid over the violet — wide enough that the neon rim every surface
  // carries reads as the fire bleeding through the cracks between them, and not as a row of lit
  // tiles. None alike: width, depth, angle and tilt all their own, one in seven left out
  // altogether — charred shell, not a wheel.
  const plates = 7;
  for (let at = 0; at < plates; at++) {
    if (at === 3 && hash(at * 4 + 8) < 0.6) continue;
    const angle = spin + (at / plates) * TAU + (hash(at * 3 + 2) - 0.5) * 0.22;
    const width = (TAU / plates) * (0.68 + 0.22 * hash(at * 9 + 4)) * r * 0.8;
    const outer = r * (0.9 + 0.08 * hash(at * 6));
    const inner = r * (0.3 + 0.16 * hash(at * 13 + 7));
    const across = (outer + inner) / 2;
    pen.surface(
      x + Math.cos(angle) * across,
      y + Math.sin(angle) * across,
      (outer - inner) / 2,
      width / 2,
      hash(at * 17 + 1) < 0.4 ? plateDark : plate,
      {
        rot: angle + (hash(at * 23 + 3) - 0.5) * 0.3,
        radius: Math.min((outer - inner) / 2, width / 2) * 0.35,
        alpha,
        halo: -0.2,
      },
    );
  }
  // The heart: a blue-white core off the ball's centre, a ragged ring of dark cracks about its
  // rim, and three dark cracks branching into it. One light makes it glow; more washed the
  // plates out.
  const cx = x + r * 0.06;
  const cy = y + r * 0.04;
  pen.light(cx, cy, r * 0.34, r * 0.32, 0xa8ccff, 0.26 * alpha, 0.5);
  pen.surface(cx, cy, r * 0.29, r * 0.28, 0xd6ecff, { radius: r * 0.27, alpha });
  pen.surface(cx + r * 0.02, cy, r * 0.14, r * 0.14, 0xffffff, { radius: r * 0.13, alpha });
  for (let at = 0; at < 7; at++) {
    const angle = spin * 0.3 + (at / 7) * TAU + (hash(at * 13 + 5) - 0.5) * 0.5;
    const reach = r * (0.29 + 0.06 * hash(at * 17 + 2));
    pen.surface(cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach, r * 0.1, 1.6, 0x201228, {
      rot: angle + (hash(at + 9) - 0.5) * 1.4,
      radius: 1.4,
      alpha: 0.9 * alpha,
    });
  }
  for (let at = 0; at < 3; at++) {
    pen.surface(
      cx + (hash(at + 71) - 0.5) * r * 0.22,
      cy + (hash(at + 81) - 0.5) * r * 0.18,
      r * 0.12,
      1.5,
      0x341532,
      { rot: hash(at * 23 + 61) * TAU + spin * 0.2, radius: 1.3, alpha: 0.7 * alpha },
    );
  }
}

/** The shot painters a character boss's attacks may name. Adding a projectile is an entry here. */
export const SHOT_PAINTERS: Record<string, (pen: Pen, bullet: Bullet, time: number) => void> = {
  // The standard pink diamond, trailing a little of itself.
  standard(pen, bullet) {
    pen.surface(bullet.x, bullet.y, 7, 7, 0xff2fb0, { rot: Math.PI / 4, radius: 1.6, halo: 0.6 });
    pen.light(bullet.x, bullet.y, 12, 12, [2.4, 0.5, 2.8], 0.85, 0.6);
    const angle = Math.atan2(bullet.vy, bullet.vx);
    pen.light(bullet.x - bullet.vx * 0.035, bullet.y - bullet.vy * 0.035, 18, 4, 0xff2fb0, 0.4, 0.3, angle);
  },
  // Her heavy orb: a breathing pink sphere whose shell blinks faster the closer the burst is. The
  // ring sits exactly where it is hit — a hitbox wider or narrower than the drawing reads as the
  // ball missing, or the orb vanishing unstruck.
  orb(pen, bullet, time) {
    const fuse = bullet.splitT;
    const blink =
      fuse !== undefined && fuse < 0.45 ? (Math.sin(time * 40) + 1) / 2 : (Math.sin(time * 8) + 1) / 2;
    const pulse = 1 + 0.08 * Math.sin(time * 9);
    pen.light(bullet.x, bullet.y, bullet.r * 2.6, bullet.r * 2.6, [2.2, 0.5, 2.5], 0.5, 0.55);
    pen.surface(bullet.x, bullet.y, bullet.r * pulse, bullet.r * pulse, 0xff5fd8, {
      rot: time * 2.2,
      radius: 0.55,
      halo: 0.7,
    });
    pen.surface(bullet.x, bullet.y, bullet.r * 0.62, bullet.r * 0.62, 0xffd0f4, {
      rot: -time * 1.6,
      radius: 0.5,
      halo: 0.4,
    });
    pen.stroke(bullet.x, bullet.y, bullet.r, 1.6, 0xff5fd8, 1.2, 0.25 + 0.55 * blink, 0);
  },
  // A star: a small burning core with two crossed rays, the rays creeping round as it falls.
  star(pen, bullet, time) {
    const color = bullet.tint ?? 0xffd27a;
    pen.light(bullet.x, bullet.y, 22, 22, [2.4, 1.6, 0.6], 0.6, 0.5);
    pen.surface(bullet.x, bullet.y, 4.5, 4.5, color, { rot: time * 1.4, radius: 0.2, halo: 0.55 });
    const turn = Math.sin(time * 2.1) * 0.5;
    pen.stroke(bullet.x, bullet.y, 12, 1.8, color, 1.1, 0.75, turn);
    pen.stroke(bullet.x, bullet.y, 12, 1.8, color, 1.1, 0.6, turn + Math.PI / 2);
  },
  // A shard: an elongated lozenge laid along its own velocity — fast, and read as an edge. A
  // shape's long side is its local x, which the pen turns by `rot` to lie along the course.
  shard(pen, bullet) {
    const color = bullet.tint ?? 0xff7ad9;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    pen.light(bullet.x, bullet.y, 17, 7, color, 0.5, 0.45, angle);
    rimmed(pen, bullet.x, bullet.y, 11, 3.2, angle, 3.1);
    pen.surface(bullet.x, bullet.y, 11, 3.2, color, { rot: angle, radius: 3.1 });
    pen.light(bullet.x, bullet.y, 9, 1.5, 0xffd0f4, 0.75, 0.85, angle, 0.6);
  },
  // A mote: a plain round shot in her own colour — what a pattern throws on a course of its own.
  // Small, calm and nothing like the aimed magenta, so the eye can tell at a glance what is
  // coming for the paddle and what is only filling the field.
  mote(pen, bullet, time) {
    const color = bullet.tint ?? 0xffd27a;
    const breathe = 1 + 0.08 * Math.sin(time * 7 + bullet.id);
    const r = bullet.r * breathe;
    pen.light(bullet.x, bullet.y, r * 2.6, r * 2.6, color, 0.3, 0.5);
    rimmed(pen, bullet.x, bullet.y, r, r, 0, r);
    pen.surface(bullet.x, bullet.y, r, r, color, { rot: time * 1.5, radius: r * 0.95 });
    pen.surface(bullet.x, bullet.y, r * 0.42, r * 0.42, 0xffffff, { radius: r * 0.42 });
  },
  // A dart: a shot that hangs in the air, then dashes. While it waits it is a round ember with a
  // white ring closing on it — the tell — and as it gathers speed it is laid out into a streak,
  // as long as it is fast.
  dart(pen, bullet) {
    const color = bullet.tint ?? 0xff6a1e;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const charge = chargeOf(bullet);
    // Nothing while it waits — it was thrown at a fifth of its top speed — and all the way once
    // it is there: how far along its dash it is.
    const dash = clamp((Math.hypot(bullet.vx, bullet.vy) / (bullet.top ?? 1) - 0.2) / 0.8, 0, 1);
    const round = bullet.r * 0.8;
    const hw = round + 11 * dash;
    const hh = round - (round - 3.2) * dash;
    pen.light(bullet.x, bullet.y, 10 + 26 * dash, 6 + 4 * dash, color, 0.3 + 0.4 * dash, 0.5, angle);
    rimmed(pen, bullet.x, bullet.y, hw, hh, angle, hh);
    pen.surface(bullet.x, bullet.y, hw, hh, color, { rot: angle, radius: hh });
    pen.surface(bullet.x, bullet.y, hw * 0.55, hh * 0.45, 0xfff1d6, { rot: angle, radius: hh * 0.45 });
    if (charge > 0 && charge < 1)
      pen.ring(bullet.x, bullet.y, bullet.r + 20 - 18 * charge, 1.4, 0xffffff, 0.9 * charge);
  },
  // A seeker: a shot that steers towards the paddle for its first moments. While it still seeks
  // it wears a spinning white ring and drags a tail — the mark of what is coming for the paddle
  // — and once it has straightened, it is only a heavy round shot like any other.
  seeker(pen, bullet, time) {
    const color = bullet.tint ?? 0xff4030;
    const chasing = bullet.seek !== undefined && (bullet.age ?? 0) < bullet.seek;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const r = bullet.r;
    pen.light(bullet.x, bullet.y, r * 2.4, r * 2.4, color, chasing ? 0.6 : 0.3, 0.5);
    rimmed(pen, bullet.x, bullet.y, r, r, 0, r);
    pen.surface(bullet.x, bullet.y, r, r, color, { radius: r * 0.95 });
    pen.surface(bullet.x, bullet.y, r * 0.38, r * 0.38, 0xffffff, { radius: r * 0.38 });
    if (chasing) {
      pen.ring(bullet.x, bullet.y, r + 7, 1.5, 0xffffff, 0.55 + 0.4 * Math.sin(time * 18));
      pen.light(bullet.x - bullet.vx * 0.07, bullet.y - bullet.vy * 0.07, 22, 5, color, 0.5, 0.4, angle);
    }
  },
  // A foxfire: a flame that drifts where it was aimed, then dashes. While it waits it is a
  // round ember, flickering the way a flame does; on the dash it stretches into a teardrop
  // with its bright heart at the head. Cold azure where the other bosses throw warm light —
  // the eye should sort hers from theirs at a glance.
  foxfire(pen, bullet, time) {
    const color = bullet.tint ?? 0x9adcff;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const dash = clamp((Math.hypot(bullet.vx, bullet.vy) / (bullet.top ?? 1) - 0.2) / 0.8, 0, 1);
    // The flicker: two out-of-step wobbles, so no two flames shake together.
    const flicker = 1 + 0.14 * Math.sin(time * 13 + bullet.id * 1.7) + 0.06 * Math.sin(time * 29 + bullet.id);
    const round = bullet.r * 0.8;
    const hw = (round + 10 * dash) * flicker;
    const hh = (round - (round - 3.2) * dash) / flicker;
    pen.light(bullet.x, bullet.y, 14 + 22 * dash, 10 + 4 * dash, color, 0.35 + 0.3 * dash, 0.5, angle);
    rimmed(pen, bullet.x, bullet.y, hw, hh, angle, hh);
    pen.surface(bullet.x, bullet.y, hw, hh, color, { rot: angle, radius: hh });
    pen.surface(bullet.x, bullet.y, hw * 0.5, hh * 0.42, 0xeaffff, { rot: angle, radius: hh * 0.42 });
    if (dash < 0.35) pen.ring(bullet.x, bullet.y, bullet.r + 7, 1.2, 0xffffff, 0.5 - 0.3 * dash);
  },
  // A flame: 卡奥斯's fire, the deep-sea cast's one warm shot — a gold-orange teardrop that
  // flickers as it waits and stretches as it dashes, a pale heart at the head. Where the
  // foxfire is cold azure, this is hearth-warm: the two never share a field, and never could.
  flame(pen, bullet, time) {
    const color = bullet.tint ?? 0xffa63c;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const dash = clamp((Math.hypot(bullet.vx, bullet.vy) / (bullet.top ?? 1) - 0.2) / 0.8, 0, 1);
    // The flicker: two out-of-step wobbles, quicker than the foxfire's — fire is the more restless.
    const flicker =
      1 + 0.16 * Math.sin(time * 15 + bullet.id * 1.3) + 0.07 * Math.sin(time * 31 + bullet.id * 2.1);
    const round = bullet.r * 0.8;
    const hw = (round + 11 * dash) * flicker;
    const hh = (round - (round - 3.4) * dash) / flicker;
    pen.light(
      bullet.x,
      bullet.y,
      16 + 24 * dash,
      12 + 4 * dash,
      [2.6, 1.5, 0.5],
      0.4 + 0.3 * dash,
      0.45,
      angle,
    );
    rimmed(pen, bullet.x, bullet.y, hw, hh, angle, hh);
    pen.surface(bullet.x, bullet.y, hw, hh, color, { rot: angle, radius: hh });
    pen.surface(bullet.x, bullet.y, hw * 0.5, hh * 0.45, 0xfff3d6, { rot: angle, radius: hh * 0.45 });
    if (dash < 0.35) pen.ring(bullet.x, bullet.y, bullet.r + 7, 1.2, 0xffe9b0, 0.5 - 0.3 * dash);
  },
  // The great fireball: 卡奥斯's one enormous shot, the one on the field meant to be met — see
  // `infernoBall`. What is drawn is what is hit, as the orb's is: a hitbox wider or narrower than
  // the drawing would read as the ball missing, or as the ball vanishing unstruck. On the wing
  // its flame leans back off its course.
  inferno(pen, bullet, time) {
    const speed = Math.hypot(bullet.vx, bullet.vy);
    infernoBall(
      pen,
      bullet.x,
      bullet.y,
      bullet.r,
      time,
      bullet.id,
      1,
      speed > 40 ? Math.atan2(bullet.vy, bullet.vx) : undefined,
    );
  },
  // Apollo's arrow: an arrow, drawn as one — a kite-shaped head at the point, a slim shaft
  // behind it, two swept feathers at its tail and a plume of violet fire guttering off the end. Near a
  // paddle's own length, and the one huge, named thing on the field: the eye reads it as the
  // shot meant to be met, and the one whose meeting is worth something. The shot's own point —
  // what the world judges the paddle against — is the arrow's TIP: the whole of it trails
  // behind, so the head is stopped by the paddle exactly where the head is seen to meet it.
  arrow(pen, bullet, time) {
    const color = bullet.tint ?? 0xb06bff;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    // Along its course: `ux, uy` forward (towards the head), `nx, ny` across.
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const nx = -uy;
    const ny = ux;
    // The flicker: two out-of-step wobbles, so no two arrows shake together.
    const flicker = 1 + 0.1 * Math.sin(time * 15 + bullet.id * 1.3) + 0.05 * Math.sin(time * 31 + bullet.id);
    const at = (along: number, across: number): [number, number] => [
      bullet.x + ux * along + nx * across,
      bullet.y + uy * along + ny * across,
    ];
    // One band of the arrow: `w0` wide at `a0` and `w1` at `a1`. The pen's cone only ever widens
    // towards its second point, so the narrow end of every band is named first.
    const band = (
      a0: number,
      c0: number,
      w0: number,
      a1: number,
      c1: number,
      w1: number,
      tint: number,
      alpha = 1,
    ): void => {
      const [x0, y0] = at(a0, c0);
      const [x1, y1] = at(a1, c1);
      pen.cone(x0, y0, w0, x1, y1, w1, tint, alpha);
    };
    // The stations of it, all behind the tip: where the head is widest, where it closes again
    // behind, where the shaft runs out, and where the feathers and the plume begin.
    // Real-arrow proportions: a short slim head and small fletching on a long shaft. The head is
    // half its old length and width, the feathers and plume wear half their old spread, and the
    // shaft keeps the arrow's full length — only the fat ends slimmed down.
    const waist = 18;
    const head = 45;
    const shaft = 236;
    const feather = 187;
    const plume = 244;
    // The haze it drags, laid down before any of its own surfaces: a long wake under the shaft
    // and a bloom about the head, both alpha-blended so the arrow paints over them. Light added
    // on top would wash the arrow out where it crosses her own bright picture.
    const [wx, wy] = at(-(waist + shaft) / 2, 0);
    pen.haze(wx, wy, (shaft - waist) / 2 + 44, 8, color, 0.14, 0.1, angle);
    const [ax, ay] = at(-waist, 0);
    pen.haze(ax, ay, waist * 1.5, 17, color, 0.2, 0.28, angle);
    // The plume: fires in one another, guttering off the shaft's end — the flame that trails an
    // arrow rather than the fork a tail would split into.
    for (const fire of ARROW_PLUME) {
      const [fx, fy] = at(-(plume + fire.back * flicker), 0);
      pen.haze(fx, fy, fire.rx * flicker, fire.ry, fire.tint ?? color, fire.alpha, fire.sharp, angle);
    }
    // The dark rim under everything, the way every shot of hers is edged: it is what keeps the
    // arrow legible where it crosses her own bright picture.
    band(1.5, 0, 0, -waist, 0, 32, 0x180a22);
    band(-(head + 3), 0, 0, -waist, 0, 32, 0x180a22);
    for (const side of [-1, 1]) {
      band(-feather + 2, side * 1.5, 5, -(feather + 37), side * 19, 9, 0x180a22);
    }
    band(-waist, 0, 9, -(shaft + 5), 0, 9, 0x180a22);
    // The head: a kite — a long point forward, the widest part a third of the way back, and two
    // swept points closing behind it. Three tones in one another, deep violet at the rim through
    // the shot's own colour to a pale heart, so the shape reads as a burning point rather than a
    // flat wedge; the very tip is white-hot.
    band(0, 0, 0, -waist, 0, 26, 0x7a3fd6);
    band(-head, 0, 0, -waist, 0, 26, 0x7a3fd6);
    band(-2, 0, 0, -waist, 0, 20, color);
    band(-(head - 2), 0, 0, -waist, 0, 20, color);
    band(-5, 0, 0, -(waist - 2), 0, 12, 0xd9b8ff, 0.75);
    band(-(head - 5), 0, 0, -(waist - 2), 0, 12, 0xd9b8ff, 0.75);
    band(0, 0, 0, -10, 0, 6, 0xf6efff, 0.95);
    // A lit edge down each of the head's leading sides: the line the eye follows to the point.
    for (const side of [-1, 1]) {
      band(0, 0, 0, -waist, side * 13, 1.4, 0xe9d8ff, 0.8);
      band(-head, 0, 0, -waist, side * 13, 1.4, 0xe9d8ff, 0.5);
    }
    // The shaft: a slim rod, violet with a lit line down its middle, running back out of the
    // head's own rear point — never through the head, which the eye reads as a hole in it.
    band(-(head - 8), 0, 7, -shaft, 0, 7, color);
    band(-(head - 16), 0, 3, -(shaft - 8), 0, 3, 0xd9b8ff, 0.55);
    // The feathers: two long vanes sweeping back from the shaft — each laid in two lengths, so
    // it bends the way a feather does — dark-rimmed and lit inside, so the tail reads as a
    // fletched end and never as a crossbar.
    for (const side of [-1, 1]) {
      band(-feather, side * 1, 1.8, -(feather + 19), side * 10.5, 5, color);
      band(-(feather + 19), side * 10.5, 5, -(feather + 35), side * 17.5, 6.5, color);
      band(-(feather + 8), side * 1.5, 1, -(feather + 20), side * 7.5, 3, 0xd9b8ff, 0.75);
      band(-(feather + 20), side * 7.5, 3, -(feather + 31), side * 13.5, 4, 0xd9b8ff, 0.75);
    }
    // A breath of additive light, kept faint on purpose: the plume's glow and a spark at the
    // point, so the arrow sits in its own fire without being washed out by it.
    const [gx, gy] = at(-(plume + 6), 0);
    pen.light(gx, gy, 56, 44, color, 0.22, 0.35, angle);
    const [lx, ly] = at(-waist, 0);
    pen.light(lx, ly, 36, 15, color, 0.2, 0.4, angle);
    pen.light(bullet.x, bullet.y, 22, 12, 0xf6efff, 0.3, 0.5, angle, 0.5);
  },
  // A blade: the knight's steel. Longer and narrower than a shard, a cold pale edge with a white
  // line laid down its middle, trailing a little of its own light — hers should read as steel
  // against the warm casts, and as a sword's edge rather than a splinter.
  blade(pen, bullet) {
    const color = bullet.tint ?? 0xcfe0ff;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    pen.light(bullet.x, bullet.y, 26, 9, color, 0.4, 0.45, angle);
    rimmed(pen, bullet.x, bullet.y, 14, 2.4, angle, 2.4);
    pen.surface(bullet.x, bullet.y, 14, 2.4, color, { rot: angle, radius: 2.4 });
    pen.light(bullet.x, bullet.y, 13, 1, 0xf4f9ff, 0.85, 0.9, angle, 0.5);
    pen.light(bullet.x - bullet.vx * 0.04, bullet.y - bullet.vy * 0.04, 14, 3, color, 0.35, 0.35, angle);
  },
  // A petal: the garden's own shot. A soft rose leaf that flutters as it goes — the wobble is
  // the tell that it drifts rather than darts — with a pale vein down its middle. Rounder and
  // gentler than the aimed diamond, so the eye sorts her drift from anyone's aim at a glance.
  petal(pen, bullet, time) {
    const color = bullet.tint ?? 0xffb7d5;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const flutter = 0.18 * Math.sin(time * 6 + bullet.id * 1.3);
    pen.light(bullet.x, bullet.y, 16, 10, color, 0.35, 0.5, angle);
    rimmed(pen, bullet.x, bullet.y, 8.5, 5, angle + flutter, 5);
    pen.surface(bullet.x, bullet.y, 8.5, 5, color, { rot: angle + flutter, radius: 5, halo: 0.35 });
    pen.surface(bullet.x, bullet.y, 4, 2, 0xfff0f6, { rot: angle + flutter, radius: 2 });
  },
  // A feather: wing-light, the cast that fell from the sky. A slim pink plume laid along its
  // course with a pale quill down its middle, rocking a little as it goes — longer and sharper
  // than the garden's petal, so the eye sorts her storm from anyone's drift at a glance. While
  // it still turns after the paddle it wears the seeker's spinning ring, and a core that hangs
  // and dashes stretches with its speed as a dart does.
  feather(pen, bullet, time) {
    const color = bullet.tint ?? 0xff9ad5;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const dash =
      bullet.top === undefined ? 0 : clamp((Math.hypot(bullet.vx, bullet.vy) / bullet.top - 0.2) / 0.8, 0, 1);
    const rock = 0.12 * Math.sin(time * 7 + bullet.id * 1.1);
    const hw = 9 + 6 * dash;
    const hh = 3.4 - 0.8 * dash;
    pen.light(bullet.x, bullet.y, 18 + 14 * dash, 8, color, 0.35 + 0.3 * dash, 0.5, angle);
    rimmed(pen, bullet.x, bullet.y, hw, hh, angle + rock, hh);
    pen.surface(bullet.x, bullet.y, hw, hh, color, { rot: angle + rock, radius: hh, halo: 0.35 });
    pen.surface(bullet.x, bullet.y, hw * 0.7, 0.9, 0xfff0f8, { rot: angle, radius: 0.9 });
    const chasing = bullet.seek !== undefined && (bullet.age ?? 0) < bullet.seek;
    if (chasing) pen.ring(bullet.x, bullet.y, bullet.r + 6, 1.4, 0xffffff, 0.5 + 0.4 * Math.sin(time * 18));
  },
  // A bit: a chip of blue signal, the cast that jams the field. A small squared-off pellet of
  // light with a paler core, rocking a quarter-turn this way and that as it weaves — square
  // where every other shot is round or long, so the eye sorts her packets from anyone's light at
  // a glance. A packet or a drone that hangs and dashes stretches with its speed as a dart does.
  bit(pen, bullet, time) {
    const color = bullet.tint ?? 0x7ec8ff;
    const turn = Math.sin(time * 5 + bullet.id * 0.9) * 0.5;
    const dash =
      bullet.top === undefined ? 0 : clamp((Math.hypot(bullet.vx, bullet.vy) / bullet.top - 0.2) / 0.8, 0, 1);
    const hw = bullet.r * 0.95 + 5 * dash;
    const hh = bullet.r * 0.95 - 1.2 * dash;
    pen.light(bullet.x, bullet.y, 18 + 10 * dash, 10, color, 0.35 + 0.25 * dash, 0.5);
    rimmed(pen, bullet.x, bullet.y, hw, hh, turn, 2.2);
    pen.surface(bullet.x, bullet.y, hw, hh, color, { rot: turn, radius: 2.2, halo: 0.35 });
    pen.surface(bullet.x, bullet.y, hw * 0.45, hh * 0.45, 0xeaf7ff, { rot: turn, radius: 1 });
  },
  // A missile: the salvo the sky-queen's pod breaks into. A slim body laid hard along its course
  // with a bright tip at the head and an exhaust of her own light dragged behind — longer and
  // straighter than a feather, so the eye sorts her storm's arrows from its plumes at a glance.
  // While it still turns after the paddle it wears the seeker's spinning ring.
  missile(pen, bullet, time) {
    const color = bullet.tint ?? 0xff9ad5;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const speed = Math.hypot(bullet.vx, bullet.vy);
    const hw = 10 + clamp(speed / 60, 0, 5);
    const hh = 2.6;
    pen.light(bullet.x, bullet.y, 20, 8, color, 0.4, 0.5, angle);
    pen.light(bullet.x - bullet.vx * 0.06, bullet.y - bullet.vy * 0.06, 26, 4.5, color, 0.4, 0.35, angle);
    rimmed(pen, bullet.x, bullet.y, hw, hh, angle, hh);
    pen.surface(bullet.x, bullet.y, hw, hh, color, { rot: angle, radius: hh, halo: 0.3 });
    pen.surface(bullet.x, bullet.y, hw * 0.42, hh * 0.62, 0xfff0f8, { rot: angle, radius: hh * 0.5 });
    const chasing = bullet.seek !== undefined && (bullet.age ?? 0) < bullet.seek;
    if (chasing) pen.ring(bullet.x, bullet.y, bullet.r + 6, 1.4, 0xffffff, 0.5 + 0.4 * Math.sin(time * 18));
  },
  // Artemis: her scatter shot, traced off the side-view picture of her, station by station — five
  // times as long as she is tall, the missile the picture draws and not a dart of the field's own
  // shapes. A slim red leaf of a blade leads, widest a little behind its middle and drooping to
  // its point. The white of her starts as two wedges flanking the blade's rear third — the upper
  // one first — and runs on behind its point as one long body, full about its middle and drawn
  // out to a point. Down that body, set a touch below its middle, lies a long dark groove in
  // which the blade shows once more: cooled to maroon where it reappears, pink by the groove's
  // far end. Behind it all, the plume (ARTEMIS_SKIRT), guttering as a flame does. The shot's own
  // point is the nose and the whole of it trails behind, the way Apollo's arrow does, so the blade
  // is stopped by the paddle exactly where the blade is seen to meet it. While it still turns
  // after the paddle it wears the seeker's spinning ring.
  artemis(pen, bullet, time) {
    const color = bullet.tint ?? 0xff9ad5;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    // Every measure below is in pixels of the picture she was traced from — 94 of them tall,
    // about 410 long. One is 17.6 / 94 world units at the game's r of 8: there she stands 17.6
    // tall, a shade over her own hit circle, and at any other size keeps her proportions.
    const k = (bullet.r / 8) * (17.6 / 94);
    // Along its course: `ux, uy` forward (towards the nose). `dx, dy` is the picture's own down,
    // carried round with her — the side her groove is set towards.
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    // `aft(behind, across)`: so far back of the nose, so far towards the picture's down.
    // Everything of her but the nose point sits BEHIND the shot's point.
    const aft = (behind: number, across: number): [number, number] => [
      bullet.x + (dx * across - ux * behind) * k,
      bullet.y + (dy * across - uy * behind) * k,
    ];
    // One straight stretch of her: `w0` wide, `d0` across her course, `b0` behind the nose, and
    // `w1` wide at `d1` at `b1`. The pen's cone is only ever the wider at its second end, so the
    // helper names the narrow end first itself.
    const rib = (
      b0: number,
      d0: number,
      w0: number,
      b1: number,
      d1: number,
      w1: number,
      tint: Color,
      alpha = 1,
    ): void => {
      if (w1 < w0) {
        [b0, b1] = [b1, b0];
        [d0, d1] = [d1, d0];
        [w0, w1] = [w1, w0];
      }
      const [x0, y0] = aft(b0, d0);
      const [x1, y1] = aft(b1, d1);
      pen.cone(x0, y0, w0 * k, x1, y1, w1 * k, tint, alpha);
    };
    // Her as one band from a run of stations — `[behind, top edge, bottom edge]`, the edges
    // across her course — a trapezoid between each pair. Every stretch runs a little way into the
    // ones beside it: two shapes that merely abut leave a hairline of what lies under them where
    // their antialiased edges meet. `grow` fattens her at every station and `lead` carries her two
    // ends out to fresh points: the dark outline under a shape is the same run drawn so.
    const loft = (
      run: readonly (readonly [number, number, number])[],
      tint: Color,
      grow = 0,
      lead = 0,
    ): void => {
      const lap = 3;
      // Where her middle and her width stand so far back of the nose, read on straight past the
      // run's first and last stations.
      const at = (b: number): [number, number, number] => {
        let i = 0;
        while (i + 2 < run.length && b > run[i + 1]![0]) i++;
        const [b0, t0, f0] = run[i]!;
        const [b1, t1, f1] = run[i + 1]!;
        const t = (b - b0) / (b1 - b0);
        const top = t0 + (t1 - t0) * t;
        const foot = f0 + (f1 - f0) * t;
        return [b, (top + foot) / 2, Math.max(foot - top, 0)];
      };
      for (let i = 0; i + 1 < run.length; i++) {
        const first = i === 0;
        const last = i + 2 === run.length;
        const [b0, c0, w0] = at(run[i]![0] - (first ? 0 : lap));
        const [b1, c1, w1] = at(run[i + 1]![0] + (last ? 0 : lap));
        rib(
          b0 - (first ? lead : 0),
          c0,
          first && lead > 0 ? 0 : w0 + grow,
          b1 + (last ? lead : 0),
          c1,
          last && lead > 0 ? 0 : w1 + grow,
          tint,
        );
      }
    };
    // The stations of her, measured off the picture: how far back of the nose each stands, and
    // where her top and bottom edges lie across her course there.
    // The white of her: the two wedges at the blade's flanks, met behind its point and run on.
    const body: readonly (readonly [number, number, number])[] = [
      [96, -27, 30],
      [110, -30.5, 33],
      [134, -34, 40],
      [152, -37.5, 44.5],
      [176, -40.5, 48.5],
      [212, -39.5, 45.5],
      [254, -43.5, 48.5],
      [278, -38, 51],
      [302, -31, 40.5],
      [338, -22, 30],
      [380, -13.5, 27],
      [412, 2, 2],
    ];
    // The blade: a leaf, widest a little behind its middle, its rear half drooping to the point.
    const blade: readonly (readonly [number, number, number])[] = [
      [0, 0, 0],
      [20, -9.5, 8.5],
      [50, -18, 18],
      [92, -26.5, 29.5],
      [110, -18, 33],
      [134, -8, 23.5],
      [152, 1, 12.5],
      [160, 9, 9],
    ];
    // The groove — a long lens set low in her body, opening from the blade's point — and the
    // blade as it shows again inside it.
    const groove: readonly (readonly [number, number, number])[] = [
      [160, 9, 9],
      [198, 6, 12],
      [230, -6, 22],
      [254, -9, 29],
      [266, -6, 31],
      [290, 2, 22],
      [302, 5, 19],
      [338, 5, 17],
      [349, 11, 11],
    ];
    const core: readonly (readonly [number, number, number])[] = [
      [245, 20, 20],
      [256, -3, 27],
      [272, -1, 26],
      [302, 6, 18],
      [338, 6, 17],
      [349, 11, 11],
    ];
    const ivory = 0xf2eff6;
    // The flicker: two out-of-step wobbles, so no two plumes shake together.
    const flicker = 1 + 0.12 * Math.sin(time * 15 + bullet.id * 1.3) + 0.06 * Math.sin(time * 31 + bullet.id);
    // The plume, first of all: its light is ordered beneath every surface drawn after it. Where a
    // station of one of its fires has got to — the offset of its lobes and its reach — is read
    // straight on from the fire's own table. Each fire is a run of hazy glows down its length,
    // two to a station while its lobes are still apart at her flanks and one once they have met,
    // every glow broader than the gap between stations: the run is one body of light and never a
    // string of beads. It gutters with the flicker.
    const along = (fire: ArtemisFire, back: number): [number, number] => {
      let i = 0;
      while (i + 2 < fire.length && back > fire[i + 1]![0]) i++;
      const [b0, f0, r0] = fire[i]!;
      const [b1, f1, r1] = fire[i + 1]!;
      const t = clamp((back - b0) / (b1 - b0), 0, 1);
      return [f0 + (f1 - f0) * t, r0 + (r1 - r0) * t];
    };
    const blaze = (fire: ArtemisFire, tint: Color, alpha: number, sharp: number, step: number): void => {
      const last = fire[fire.length - 1]![0];
      for (let back = fire[0]![0]; back < last; back += step) {
        const [flank, reach] = along(fire, back);
        for (const sign of flank > 0.5 ? [-1, 1] : [1]) {
          const [x, y] = aft(back * flicker, sign * flank);
          // A glow reaches only so far in sight as it is named: the run is sized so it shows.
          pen.haze(x, y, step * 0.95 * flicker * k, reach * 1.25 * flicker * k, tint, alpha, sharp, angle);
        }
      }
    };
    blaze(ARTEMIS_SKIRT, color, 1.3, 0.03, 40);
    blaze(ARTEMIS_HEART, 0xfff3f8, 2.2, 0.06, 40);
    // The dark outlines under the body, thinner than the shared one: the picture draws hers in a
    // fine line, and the shared breadth would eat the blade and the groove.
    const rim = 1.1 / k;
    loft(body, 0x180a22, 2 * rim, rim);
    loft(body, ivory);
    // The blade over the body's white, its own outline with it: that outline is the line the
    // wings are seen to end at. A white point at the very nose.
    loft(blade, 0x180a22, 2 * rim, rim);
    loft(blade, ARTEMIS_RED);
    rib(0, 0, 0, 12, -0.3, 11.4, ivory);
    // The groove in the body, and in it the blade again: maroon where it reappears, warming
    // through to pink by the groove's far end.
    loft(groove, ARTEMIS_GROOVE);
    loft(core.slice(0, 3), ARTEMIS_CORE);
    loft(core.slice(2, 4), ARTEMIS_CORE_MID);
    loft(core.slice(3), ARTEMIS_CORE_PINK);
    const chasing = bullet.seek !== undefined && (bullet.age ?? 0) < bullet.seek;
    if (chasing) pen.ring(bullet.x, bullet.y, bullet.r + 6, 1.4, 0xffffff, 0.5 + 0.4 * Math.sin(time * 18));
  },
  // A plume: a white feather off her wings, the weather cast's softest shot. The garden's petal
  // is round and rose; this is long and white, with a grey quill down its middle, rocking a
  // little as it drifts — the eye sorts her weather from anyone's garden at a glance.
  plume(pen, bullet, time) {
    const color = bullet.tint ?? 0xfff2f6;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const rock = 0.14 * Math.sin(time * 6 + bullet.id * 1.2);
    pen.light(bullet.x, bullet.y, 15, 8, color, 0.3, 0.5, angle);
    rimmed(pen, bullet.x, bullet.y, 8.5, 3.2, angle + rock, 3.2);
    pen.surface(bullet.x, bullet.y, 8.5, 3.2, color, { rot: angle + rock, radius: 3.2, halo: 0.3 });
    pen.surface(bullet.x, bullet.y, 7, 0.9, 0xcdd6e2, { rot: angle, radius: 0.9 });
  },
  // A gust: a crescent of wind off her staff — the air itself, thrown. A curved wedge that reads
  // as a breath rather than a thing: a pale band bent along its run, a brighter edge inside it,
  // and nothing at all at its heart. Cool daylight-blue where every warm cast throws gold.
  gust(pen, bullet, time) {
    const color = bullet.tint ?? 0xbfefff;
    const angle = Math.atan2(bullet.vy, bullet.vx);
    const rock = 0.2 * Math.sin(time * 8 + bullet.id * 0.9);
    const a = angle + rock;
    pen.light(bullet.x, bullet.y, 16, 9, color, 0.3, 0.45, a);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const at = (along: number, across: number): [number, number] => [
      bullet.x + (cos * along - sin * across),
      bullet.y + (sin * along + cos * across),
    ];
    // The crescent: a band arced by three stations, thin at its points and full at its belly.
    for (const [b0, w0, b1, w1] of [
      [-9, 0.5, -1, 2.6],
      [-1, 2.6, 6, 3.4],
      [6, 3.4, 13, 0.5],
    ] as const) {
      const [x0, y0] = at(b0, -4);
      const [x1, y1] = at(b1, 4);
      pen.cone(x0, y0, w0, x1, y1, w1, color, 0.8);
    }
    const [ex, ey] = at(2, -0.5);
    pen.light(ex, ey, 5, 2, 0xeaf9ff, 0.7, 0.7, a);
  },
  // A bell: one of the bells off her hair, thrown to hang a beat and drop. A small gold dome
  // with a lip, a dark mouth under it and a clapper of light inside, swaying as it hangs and
  // stretching as it drops — and ringing, once it breaks, into chimes of the same drawing.
  bell(pen, bullet, time) {
    const color = bullet.tint ?? 0xffd76a;
    const speed = Math.hypot(bullet.vx, bullet.vy);
    const dash = clamp((speed / (bullet.top ?? 420) - 0.2) / 0.8, 0, 1);
    const sway = Math.sin(time * 5 + bullet.id * 1.4) * 0.16 * (1 - dash);
    const angle = Math.atan2(bullet.vy, bullet.vx) - Math.PI / 2;
    const rot = angle * dash + sway;
    const r = bullet.r * 1.05;
    const ring = 1 + 0.1 * Math.sin(time * 22 + bullet.id);
    pen.light(bullet.x, bullet.y, 20 + 12 * dash, 20 + 12 * dash, color, 0.32 + 0.2 * dash, 0.45);
    // The dome: a band arced from shoulder to shoulder, thin at its top and full at its lip.
    for (const [a0, w0, a1, w1] of [
      [-1.5, 0.6, -0.55, r * 0.62],
      [-0.55, r * 0.62, 0.55, r * 0.62],
      [0.55, r * 0.62, 1.5, 0.6],
    ] as const) {
      const cos0 = Math.cos(rot + a0);
      const sin0 = Math.sin(rot + a0);
      const cos1 = Math.cos(rot + a1);
      const sin1 = Math.sin(rot + a1);
      pen.cone(
        bullet.x + cos0 * r * 1.35 * ring,
        bullet.y + sin0 * r * 1.35 * ring,
        w0,
        bullet.x + cos1 * r * 1.35 * ring,
        bullet.y + sin1 * r * 1.35 * ring,
        w1,
        color,
        0.95,
      );
    }
    rimmed(pen, bullet.x, bullet.y, r * 0.9, r * 0.82, rot, r * 0.4);
    pen.surface(bullet.x, bullet.y, r * 0.66, r * 0.5, 0x4c3a12, { rot, radius: r * 0.32, alpha: 0.85 });
    pen.surface(bullet.x, bullet.y + r * 0.12, r * 0.2, r * 0.22, 0xffe9b0, { rot, radius: r * 0.2 });
    if (dash < 0.3) pen.ring(bullet.x, bullet.y, r + 7, 1.2, 0xffe9b0, 0.5 - 0.3 * dash);
  },
};

/** The Aegis: a live wire under the paddle that bullets die on, for as long as the buff stands. */
function drawAegis(pen: Pen, time: number): void {
  const color = BUFF_MAP.aegis.color;
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);
  const span = ARENA_W - WALL * 2;
  pen.light(ARENA_W / 2, AEGIS_Y, span / 2, 18, color, 0.2 + 0.08 * pulse, 0.35);
  pen.stroke(ARENA_W / 2, AEGIS_Y, span / 2, 1, color, 2.2, 0.7 + 0.25 * pulse, 0);
  for (let i = 0; i <= 12; i++)
    pen.light(WALL + (i * span) / 12, AEGIS_Y, 2.4, 7 + 3 * pulse, color, 0.8, 0.6);
}

// Aegis, her ward: a dome of joined hexagons in pale cyan — the protocol/ice family on purpose,
// so it never reads as her pink, the player's aegis green, or the log's teal. Faint fills and
// thin edges only: the tonemapper plus bloom wash any brighter base to white, and hot light is
// kept to the moments the FX layer spends on its own.
const WARD_HEX = 0x4dd8ff;
const WARD_EDGE = 0x9be8ff;
const WARD_DEEP = 0x1b6a8f;

/**
 * Her ward while it stands: a dome about her, woven of hexagons joined edge to edge — one
 * honeycomb over a breath of cyan, bounded by a bright rim. The weave is a true honeycomb, drawn
 * so no seam can drift: each interior edge belongs to two cells and is drawn exactly once (the
 * cell's north-east, south-east and west sides), from vertices the neighbouring cell shares.
 * The pseudo-3D of a sphere is a fish-eye on top of that same weave — every vertex is pushed
 * radially out from the dome's centre by a power curve — so cells about the crown read large and
 * cells at the rim read squeezed, while the joining stays exact: a shared vertex warps the same
 * way for both of its cells. The pen has no polygon, so each edge is a band off the cone, the
 * way the arrow's bands are. The whole weave turns slowly about the dome's centre — a rigid
 * turn, vertices and all, so the joining still holds — and is assembled in a sweep from the
 * crown. A face the fight has lost is a patch of cells not drawn: the fight tells where the
 * blows landed (`WardState.gone`) and the cells about each landing are the ones gone. Running
 * out of seconds loosens the dome away rather than cutting it dead; running out of faces is the
 * FX layer's shatter.
 */
/** The cube ward's colours: the clock's own blue, the deep of it under the pale edges. */
const CUBE_BLUE = 0x384bdf;
const CUBE_EDGE = 0x93a5ff;
const CUBE_DEEP = 0x141b52;

/** The two axes that span each of the six faces, in the order the faces are named below. */
const CUBE_SPANS: readonly (readonly [
  readonly [number, number, number],
  readonly [number, number, number],
])[] = [
  [
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [1, 0, 0],
    [0, 1, 0],
  ],
];

/**
 * The solid of six square faces, drawn for whoever's ward it is: eight corners carried through
 * one turn and one tilt and a breath of perspective, the edges of each face drawn between its
 * corners exactly as the dome's cells are drawn between their shared vertices; a face the fight
 * has spent is a side not drawn, the box opening where the blow went in — `lands` is where each
 * blow landed. The box turns slowly and steadily — a clock's hand, not a thing alive. `size` is
 * its half-extent on each axis, `haze` the breath of deep colour under it.
 */
function drawWardBox(
  pen: Pen,
  cx: number,
  cy: number,
  size: readonly [number, number, number],
  haze: readonly [number, number],
  ward: WardState,
  time: number,
  lands: readonly (readonly [number, number])[],
): void {
  const age = ward.dur - ward.t;
  const fade = ward.t < 0.5 ? Math.max(0, ward.t / 0.5) : 1;
  const yaw = time * 0.5;
  const pitch = 0.42;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const project = (x: number, y: number, z: number): [number, number] => {
    const px = x * size[0];
    const py = y * size[1];
    const pz = z * size[2];
    const rx = px * cosY - pz * sinY;
    const rz = px * sinY + pz * cosY;
    const ry = py * cosP - rz * sinP;
    const rz2 = py * sinP + rz * cosP;
    const persp = 1 / (1 + Math.max(-0.9, Math.min(0.9, rz2 / 860)));
    return [cx + rx * persp, cy + ry * persp];
  };
  // Her six faces, by the axis each one faces.
  const normals: readonly (readonly [number, number, number])[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  // A face the fight has spent: the blow that broke it landed nearest that face's centre.
  const spent = new Set<number>();
  for (const [sx, sy] of lands) {
    let best = 0;
    let bestD = Infinity;
    for (const [at, n] of normals.entries()) {
      const [px, py] = project(n[0], n[1], n[2]);
      const d = Math.hypot(sx - px, sy - py);
      if (d < bestD) {
        bestD = d;
        best = at;
      }
    }
    spent.add(best);
  }
  pen.haze(cx, cy, haze[0], haze[1], CUBE_DEEP, 0.24 * fade);
  for (const [at, n] of normals.entries()) {
    if (spent.has(at)) continue;
    const [u, v] = CUBE_SPANS[at]!;
    const corner = (su: number, sv: number): [number, number] =>
      project(n[0] + u[0] * su + v[0] * sv, n[1] + u[1] * su + v[1] * sv, n[2] + u[2] * su + v[2] * sv);
    const c0 = corner(-1, -1);
    const c1 = corner(1, -1);
    const c2 = corner(1, 1);
    const c3 = corner(-1, 1);
    // The box assembles face by face, the top first.
    const born = clamp((age * 2.4 - at * 0.18) / 0.5, 0, 1);
    if (born <= 0) continue;
    const ease = 1 - (1 - born) * (1 - born);
    // The panel: two triangles of the faintest blue, so it reads a face and not a wire only.
    const m01: [number, number] = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2];
    const m23: [number, number] = [(c2[0] + c3[0]) / 2, (c2[1] + c3[1]) / 2];
    const diag = Math.hypot(c2[0] - c0[0], c2[1] - c0[1]);
    pen.cone(c0[0], c0[1], 0, m23[0], m23[1], diag, CUBE_BLUE, 0.085 * ease * fade);
    pen.cone(c2[0], c2[1], 0, m01[0], m01[1], diag, CUBE_BLUE, 0.085 * ease * fade);
    // The edges: each face draws its own four, shared corners projected alike for both.
    const edge = (a: [number, number], b: [number, number]): void => {
      pen.beam(a[0], a[1], b[0], b[1], 2.2, CUBE_EDGE, (0.4 + 0.1 * Math.sin(time * 2 + at)) * ease * fade);
    };
    edge(c0, c1);
    edge(c1, c2);
    edge(c2, c3);
    edge(c3, c0);
  }
}

/** The clock's cube about her: its half-side. */
const CUBE_SIDE = 116;

/**
 * Her ward where hers is a solid of six square faces (`ward.shape`): the clock's own defence, a
 * turning box of gold about her — the same ward by every rule the fight knows, drawn as what it
 * is.
 */
function drawWardCube(pen: Pen, boss: CharacterBoss, ward: WardState, time: number): void {
  drawWardBox(
    pen,
    boss.state.x,
    boss.state.y + 92,
    [CUBE_SIDE, CUBE_SIDE, CUBE_SIDE],
    [CUBE_SIDE * 1.95, CUBE_SIDE * 1.95],
    ward,
    time,
    ward.gone.map((spot) => [spot.x, spot.y] as const),
  );
}

/** The player's wall, laid across the paddle's whole line: its half-height about the line. */
const PLAYER_WALL_HY = 24;

/**
 * The wall thrown for the player (`companionSkills.ts`'s `ward`/`aegis`): no box about the
 * paddle — the paddle blocks what meets it already — a barrier across the paddle's whole line,
 * taking whatever of hers comes down. 日和's is her clockwork cube laid flat into one long face,
 * its seams still running its length; 伊卡洛斯's is her Aegis, a strip of pale-cyan panels.
 * A face the fight has spent is a break in the wall where the blow landed.
 */
function drawPlayerWard(pen: Pen, world: World, time: number): void {
  const ward = world.playerWard;
  if (!ward || world.state === 'dead') return;
  const hexa = ward.look === 'hexa';
  const deep = hexa ? WARD_DEEP : CUBE_DEEP;
  const main = hexa ? WARD_HEX : CUBE_BLUE;
  const edge = hexa ? WARD_EDGE : CUBE_EDGE;
  const left = WALL + 4;
  const right = ARENA_W - WALL - 4;
  const span = right - left;
  const cx = ARENA_W / 2;
  const cy = AEGIS_Y;
  const fade = ward.t < 0.5 ? Math.max(0, ward.t / 0.5) : 1;
  const rise = easeOutCubic(clamp((ward.dur - ward.t) / 0.3, 0, 1));
  const h = PLAYER_WALL_HY * rise;
  // The wall's own breath: a deep wash about it, the lit band of the barrier, and the line
  // itself — the same line the fight's own aegis takes its shots on.
  pen.haze(cx, cy, span / 2, h * 2.4, deep, 0.22 * fade);
  pen.surface(cx, cy, span / 2, h, main, { alpha: 0.13 * fade, radius: 4 });
  pen.stroke(cx, cy, span / 2, h, edge, 2, (0.42 + 0.1 * Math.sin(time * 2.4)) * fade, 4);
  pen.beam(left, cy, right, cy, 2.4, hexa ? 0xd6f4ff : 0xdde4ff, 0.5 * fade, 0.8);
  if (hexa) {
    // The Aegis's panels: a weave of angled pairs of beams along the wall, so the hexagon
    // lattice reads without a mesh drawn.
    const cell = span / 14;
    for (let i = 0; i <= 14; i++) {
      const x = left + cell * i;
      const lean = i % 2 ? 1 : -1;
      pen.beam(
        x - cell * 0.5,
        cy + lean * h * 0.55,
        x + cell * 0.5,
        cy - lean * h * 0.55,
        1.4,
        main,
        0.32 * fade,
      );
    }
  } else {
    // The cube laid flat: its faces' edges keep running the wall's length, a seam every so often.
    for (let i = 1; i < 8; i++) {
      const x = left + (span / 8) * i;
      pen.beam(x, cy - h, x, cy + h, 1.2, edge, 0.2 * fade);
    }
  }
  // A face the fight has spent: a break in the wall where the blow landed, the deep of it
  // showing through and the face's own rim about the gap.
  for (const spot of ward.gone) {
    const x = clamp(spot.x, left + 12, right - 12);
    pen.haze(x, cy, 13, h * 1.3, deep, 0.9 * fade, 0.3);
    pen.ring(x, cy, 10, 1.4, edge, 0.4 * fade);
  }
}

function drawBossWard(pen: Pen, world: World, time: number): void {
  const boss = world.character;
  const ward = boss?.state.ward;
  if (!boss || !ward || boss.state.defeated) return;
  // Hers may be the dome of hexagons or the solid of six square faces: the same ward by every
  // rule, and two drawings.
  if (boss.def.ward?.shape === 'cube') {
    drawWardCube(pen, boss, ward, time);
    return;
  }
  const cx = boss.state.x;
  const cy = boss.state.y + 120;
  const R = 260;
  const cell = 34;
  const age = ward.dur - ward.t;
  const fade = ward.t < 0.5 ? Math.max(0, ward.t / 0.5) : 1;
  const spin = time * 0.05;
  const cosS = Math.cos(spin);
  const sinS = Math.sin(spin);
  // The dome itself: a breath of cyan for the lattice to hang in, and the bright rim about it.
  pen.haze(cx, cy, R, R * 0.96, WARD_DEEP, 0.26 * fade);
  pen.ring(cx, cy, R, 2.6, WARD_HEX, 0.55 * fade);
  pen.ring(cx, cy, R - 6, 1, WARD_EDGE, 0.32 * fade);
  // The fish-eye: a radius on the weave comes out pushed towards the rim, hardest held back at
  // the very edge — cells about the centre swell, cells about the rim squeeze shut.
  const warp = (r: number): number => R * Math.pow(Math.min(1, r / R), 0.78);
  // One vertex of the weave, from its grid-space place: the rigid turn about the dome's centre,
  // then the fish-eye on the turned radius. A vertex both cells share goes through this once.
  const vertex = (vx: number, vy: number): [number, number] => {
    const dx = vx - cx;
    const dy = vy - cy;
    const rx = dx * cosS - dy * sinS;
    const ry = dx * sinS + dy * cosS;
    const r = Math.hypot(rx, ry);
    const scale = r > 0.001 ? warp(r) / r : 0;
    return [cx + rx * scale, cy + ry * scale];
  };
  // The honeycomb: pointy-top cells stepped half a width on every other row.
  const w = Math.sqrt(3) * cell;
  const span = Math.ceil((R * 2) / (1.5 * cell)) + 1;
  for (let j = -span; j <= span; j++) {
    for (let i = -span; i <= span; i++) {
      const x0 = i * w + (j & 1 ? w / 2 : 0);
      const y0 = j * 1.5 * cell;
      const gx = cx + x0;
      const gy = cy + y0;
      if (Math.hypot(gx - cx, gy - cy) > R - cell * 0.5) continue;
      // The cell's six corners, pointy-top, carried through the shared vertex transform.
      const corner = (k: number): [number, number] =>
        vertex(gx + Math.sin((k * Math.PI) / 3) * cell, gy - Math.cos((k * Math.PI) / 3) * cell);
      const v0 = corner(0);
      const v1 = corner(1);
      const v2 = corner(2);
      const v3 = corner(3);
      const v4 = corner(4);
      const v5 = corner(5);
      // Where the warped cell sits: the mean of its corners — the holes and the sweep read there.
      const mx = (v0[0] + v1[0] + v2[0] + v3[0] + v4[0] + v5[0]) / 6;
      const my = (v0[1] + v1[1] + v2[1] + v3[1] + v4[1] + v5[1]) / 6;
      // A face the ward lost: the cells about where the blow landed are the ones gone.
      let gone = false;
      for (const spot of ward.gone) {
        if (Math.hypot(spot.x - mx, spot.y - my) < cell * 1.2) {
          gone = true;
          break;
        }
      }
      if (gone) continue;
      // The weave sweeps down from the dome's crown as it is raised.
      const born = Math.max(0, Math.min(1, (age * 2.4 - Math.hypot(mx - cx, my - cy + R) * 0.0045) / 0.45));
      if (born <= 0) continue;
      const ease = 1 - (1 - born) * (1 - born);
      // Rim cells sit edge-on to the pseudo-sphere: they read a little quieter.
      const shrink = 1 - 0.3 * Math.pow(Math.min(1, Math.hypot(mx - cx, my - cy) / R), 2);
      const alpha = (0.44 + 0.08 * Math.sin(time * 2.2 + x0 * 0.05 + y0 * 0.05)) * ease * fade * shrink;
      // Each interior edge exactly once: this cell's north-east, south-east and west sides.
      const band = (a: [number, number], b: [number, number]): void => {
        pen.cone(a[0], a[1], 2.2, b[0], b[1], 2.2, WARD_EDGE, alpha);
      };
      band(v0, v1);
      band(v2, v3);
      band(v4, v5);
    }
  }
}

function drawZones(pen: Pen, world: World, time: number): void {
  // Fire pools left by Meltdown.
  for (const pool of world.pools) {
    if (pool.dead) continue;
    const fade = clamp(pool.life / 0.5, 0, 1);
    const flicker = 0.85 + 0.15 * Math.sin(time * 31 + pool.x);
    pen.light(pool.x, pool.y, pool.r * flicker, pool.r * 0.82 * flicker, 0xff5a1a, 0.3 * fade, 0.2);
    pen.ring(pool.x, pool.y, pool.r * 0.8, 5, 0xffc93c, 0.5 * fade);
  }

  // Black holes: a photon ring, a violet haze, and a disc that subtracts light from everything behind it.
  for (const hole of world.holes) {
    if (hole.dead) continue;
    const grow = Math.min(1, (1 - hole.life / hole.maxLife) * 5);
    const visR = Math.min(hole.r, 96) * (0.25 + 0.48 * grow);
    pen.light(hole.x, hole.y, visR * 1.65, visR * 1.65, 0xb06bff, 0.26, 0.2);
    pen.light(hole.x, hole.y, visR * 0.65, visR * 0.65, [-1.3, -1.3, -1.3], 1, 0.92);
    pen.ring(hole.x, hole.y, visR * (0.92 + 0.08 * Math.sin(time * 9)), 5, 0xe6d0ff, 0.9);
    pen.ring(hole.x, hole.y, visR * (1.2 + 0.12 * Math.sin(time * 9 + 2)), 2.5, 0xb06bff, 0.65);
  }

  if (world.singularity && world.state === 'playing') {
    const pos = world.singularityPos();
    pen.light(pos.x, pos.y, 78, 78, 0xd9a6ff, 0.35, 0.2);
    pen.light(pos.x, pos.y, 24, 24, [-1.2, -1.2, -1.2], 1, 0.95);
    pen.ring(pos.x, pos.y, 40 + 5 * Math.sin(time * 7), 3.5, 0xffffff, 0.9);
    // The clearing circle: shots die inside this ring, and nowhere else along the wandering path.
    pen.ring(pos.x, pos.y, SINGULARITY_CLEAR_RADIUS + 2 * Math.sin(time * 7 + 2.5), 2, 0xe6d0ff, 0.6);
    pen.ring(pos.x, pos.y, 62 + 8 * Math.sin(time * 7 + 1.5), 2.5, 0xb06bff, 0.7);
    pen.light(pos.x, pos.y, 9, 9, [3.4, 2.6, 3.6], 1, 0.9);
  }
}

/**
 * The wind she raised (`gale`): streaks running across the field the whole while it blows,
 * quick and pale and reading as weather rather than attack — nothing to hold, nothing to fear,
 * only the knowledge that every ball in the air is being bent the way the streaks run.
 */
function drawGale(pen: Pen, world: World, time: number): void {
  const gale = world.gale();
  if (!gale) return;
  const age = gale.whole - gale.left;
  const alpha = clamp(Math.min(age, gale.left) / 0.3, 0, 1);
  const span = ARENA_W + 260;
  for (let i = 0; i < 12; i++) {
    const y = 84 + i * 68 + Math.sin(time * 0.8 + i * 1.7) * 16;
    const speed = 300 + (i % 4) * 60;
    const at = (((time * speed + i * 211) % span) + span) % span;
    const x = gale.dir > 0 ? at - 130 : ARENA_W + 130 - at;
    const len = 80 + (i % 3) * 38;
    const lean = Math.sin(time * 1.3 + i * 2.1) * 10;
    pen.beam(
      x,
      y,
      x + gale.dir * len,
      y + lean,
      2.4,
      0xd8f4ff,
      (0.18 + (0.2 * ((i * 37) % 10)) / 10) * alpha,
      0.7,
    );
    pen.light(x + (gale.dir * len) / 2, y + lean / 2, 34, 9, 0xbfefff, 0.11 * alpha, 0.3);
  }
}

/** Electricity: a polyline that re-jitters 25 times a second, so it crackles. */
function drawBolt(
  pen: Pen,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
  alpha: number,
  seed: number,
  time: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const segments = clamp(Math.floor(len / 36), 3, 12);
  const nx = -dy / len;
  const ny = dx / len;
  const phase = seed + Math.floor(time * 25) * 13.7;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const taper = Math.sin(t * Math.PI);
    const offset = i === segments ? 0 : (hash(phase + i * 7.31) * 2 - 1) * 28 * taper;
    const qx = x0 + dx * t + nx * offset;
    const qy = y0 + dy * t + ny * offset;
    pen.beam(px, py, qx, qy, 2.2, [2.3, 2.2, 1.5], alpha, 2.2);
    pen.beam(px, py, qx, qy, 7, color, alpha * 0.32, 0);
    px = qx;
    py = qy;
  }
}

function drawTransients(pen: Pen, fx: Fx, time: number): void {
  for (const beam of fx.beams) {
    const t = clamp(beam.life / beam.maxLife, 0, 1);
    const width = beam.width * (0.55 + 0.45 * t);
    if (beam.column) {
      // Orbital lance: a column of light spanning the arena.
      pen.light(beam.x0, ARENA_H / 2, width, ARENA_H / 2, beam.color, 0.5 * t, 0.15);
      pen.beam(beam.x0, 0, beam.x0, ARENA_H, 7, [3.2, 2.9, 1.7], t, 2.2);
    } else {
      pen.beam(beam.x0, beam.y0, beam.x1, beam.y1, width, beam.color, t, 1.6);
    }
  }
  for (const bolt of fx.bolts) {
    drawBolt(
      pen,
      bolt.x0,
      bolt.y0,
      bolt.x1,
      bolt.y1,
      bolt.color,
      clamp(bolt.life / 0.17, 0, 1),
      bolt.seed,
      time,
    );
  }
}

/** 0xRRGGBB of a particle's colour, darkened to `shade` of itself. */
function particleColor(p: Particle, shade = 1): number {
  const r = Math.round(clamp(p.r * shade, 0, 1) * 255);
  const g = Math.round(clamp(p.g * shade, 0, 1) * 255);
  const b = Math.round(clamp(p.b * shade, 0, 1) * 255);
  return (r << 16) | (g << 8) | b;
}

/** A particle's size at this point of its life. */
function particleSize(p: Particle, t: number): number {
  return p.size + (p.sizeEnd - p.size) * (1 - t);
}

/**
 * Draws every live particle of one pool. Shared by the gameplay FX and the theme layer, so a
 * particle kind is drawn in exactly one place whichever pool it came from.
 */
export function drawParticlePool(pen: Pen, pool: readonly Particle[], time: number): void {
  for (const p of pool) {
    if (!p.alive) continue;
    const t = p.life / p.maxLife;
    switch (p.kind) {
      case PK_SHARD: {
        // Fragments shrink and darken as they expire.
        const size = p.size * (0.45 + 0.55 * t);
        pen.surface(p.x, p.y, size * 0.5, size * 0.22, particleColor(p, 0.45 + 0.55 * t), {
          rot: p.rot,
          radius: 1.2,
          alpha: Math.min(1, t * 4),
          halo: 0,
        });
        break;
      }
      case PK_RING: {
        const radius = Math.max(particleSize(p, t), 0.5);
        // Big rings cover far more pixels than small ones, so they are dimmer per pixel: same energy, same screen.
        const glow = clamp(2.4 - radius / 260, 0.8, 2.4);
        pen.ring(
          p.x,
          p.y,
          radius,
          2.5 + 4 * t,
          [p.r * glow, p.g * glow, p.b * glow],
          p.alpha * Math.pow(t, 0.6),
        );
        break;
      }
      case PK_STREAK: {
        const speed = Math.hypot(p.vx, p.vy);
        const length = clamp(speed * 0.035, p.size, 30);
        pen.light(
          p.x,
          p.y,
          length,
          p.size * (0.4 + 0.6 * t),
          [p.r * p.intensity, p.g * p.intensity, p.b * p.intensity],
          p.alpha * t,
          0.55,
          Math.atan2(p.vy, p.vx),
        );
        break;
      }
      // ── theme kinds: sprites, so they shrink and tumble rather than merely fade ──
      case PK_PETAL: {
        // A petal narrows as it turns edge-on, on its own rhythm.
        const size = particleSize(p, t);
        const flip = 0.35 + 0.65 * Math.abs(Math.cos(time * 4.2 + p.rot * 3));
        pen.sprite(
          SHAPE_PETAL,
          p.x,
          p.y,
          size,
          size * 0.58 * flip,
          p.rot,
          particleColor(p),
          p.alpha * Math.min(1, (1 - t) * 6) * t,
          {
            p0: 0.6,
            p1: 0.22,
          },
        );
        break;
      }
      case PK_LEAF:
        pen.sprite(
          SHAPE_LEAF,
          p.x,
          p.y,
          particleSize(p, t),
          particleSize(p, t) * 0.44,
          p.rot,
          particleColor(p),
          p.alpha * Math.min(1, (1 - t) * 6) * t,
          {
            p0: 0.5,
            p1: 0.8,
          },
        );
        break;
      case PK_BUBBLE: {
        const size = particleSize(p, t);
        // A bubble does not fade so much as thin: its rim stays, its light goes.
        pen.sprite(
          SHAPE_BUBBLE,
          p.x,
          p.y,
          size,
          size,
          0,
          particleColor(p),
          p.alpha * Math.min(1, (1 - t) * 5),
          { p0: 0.09, p1: 0.9 * t },
        );
        break;
      }
      case PK_BLOSSOM: {
        const size = particleSize(p, t);
        pen.sprite(
          SHAPE_BLOSSOM,
          p.x,
          p.y,
          size,
          size,
          p.rot,
          particleColor(p),
          p.alpha * Math.min(1, (1 - t) * 6) * t,
          { p0: 5, p1: 1 },
        );
        break;
      }
      case PK_FIRE: {
        // A firefly blinks on its own rhythm; `rot` is its phase.
        const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 9 + p.rot * 5), 2);
        const size = particleSize(p, t);
        pen.haze(
          p.x,
          p.y,
          size,
          size,
          [p.r * p.intensity, p.g * p.intensity, p.b * p.intensity],
          p.alpha * blink * Math.min(1, (1 - t) * 5),
          0.6,
        );
        break;
      }
      case PK_DUST: {
        // Dust does not glow: a dull cloud that is up at once and thins over the last of its life.
        const size = particleSize(p, t);
        pen.sprite(
          SHAPE_PUFF,
          p.x,
          p.y,
          size,
          size * 0.8,
          0,
          particleColor(p),
          p.alpha * Math.min(1, t * 2.5),
          {
            p0: 0.25,
            p1: 0.45,
            p2: p.rot * 0.8,
          },
        );
        break;
      }
      case PK_FEATHER: {
        // A feather rocks as it falls, on its own rhythm, and narrows as it turns edge-on.
        const size = particleSize(p, t);
        const flip = 0.4 + 0.6 * Math.abs(Math.cos(time * 2.6 + p.rot * 3));
        pen.sprite(
          SHAPE_FEATHER,
          p.x,
          p.y,
          size,
          size * 0.3 * flip,
          p.rot + Math.sin(time * 2.2 + p.rot * 5) * 0.22,
          particleColor(p, 0.5 + 0.5 * t),
          p.alpha * Math.min(1, (1 - t) * 5) * t,
          { p0: 0.7, p1: 0.75, p2: 1 },
        );
        break;
      }
      default: {
        const size = particleSize(p, t);
        pen.light(
          p.x,
          p.y,
          size,
          size,
          [p.r * p.intensity, p.g * p.intensity, p.b * p.intensity],
          p.alpha * t * t,
          0.3 + 0.5 * (1 - t),
        );
      }
    }
  }
}

function drawParticles(pen: Pen, fx: Fx, time: number): void {
  drawParticlePool(pen, fx.particles.pool, time);

  for (const flare of fx.flares) {
    const t = clamp(flare.life / flare.maxLife, 0, 1);
    const radius = flare.r1 + (flare.r0 - flare.r1) * t;
    const [r, g, b] = flare.color;
    pen.light(
      flare.x,
      flare.y,
      radius,
      radius,
      [r * flare.intensity, g * flare.intensity, b * flare.intensity],
      0.6 * t,
      0.25,
    );
  }
}

function drawPopups(pen: Pen, fx: Fx): void {
  for (const p of fx.popups) {
    const t = p.life / p.maxLife;
    const pop = Math.min(1, p.age / 0.09);
    const scale = p.crit ? 1.9 - 0.9 * easeOutCubic(pop) : 1.4 - 0.4 * pop;
    const alpha = t < 0.3 ? t / 0.3 : 1;
    if (p.crit) pen.light(p.x, p.y, 58, 30, [1, 0.8, 0.3], 0.26 * alpha, 0.2);
    // Crits read gold, attribute-coloured numbers (corrosion's green, burn's ember, an execute's
    // violet) read in their own hue, and every ordinary number stays the near-white it always was.
    const tint: [number, number, number] = p.crit
      ? [1.7, 1.36, 0.42]
      : p.tint
        ? [p.color[0] * 1.15, p.color[1] * 1.15, p.color[2] * 1.15]
        : [1.05, 1.05, 1.1];
    pen.label(p.text, p.x, p.y, p.size * scale, tint, alpha, p.crit ? -0.06 : 0);
  }
}

/** An icy halo and a pair of orbiting "hands" while time is stopped. */
function drawTimeStop(pen: Pen, time: number): void {
  const cx = ARENA_W / 2;
  const cy = ARENA_H / 2 - 40;
  pen.stroke(cx, ARENA_H / 2, cx + 14, ARENA_H / 2 + 14, 0x9be8ff, 5, 0.5, 30);
  pen.ring(cx, cy, 300, 1.6, 0xcfe6ff, 0.5);
  pen.ring(cx, cy, 190, 1.2, 0xcfe6ff, 0.35);
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * TAU + time * 0.15;
    const radius = i % 3 === 0 ? 6 : 3.5;
    pen.light(cx + Math.cos(angle) * 300, cy + Math.sin(angle) * 300, radius, radius, 0xffffff, 0.8, 0.6);
  }
}

/**
 * Turns a world's state plus the FX layer's transients into draw instances.
 *
 * Order matters within each blend mode: surfaces first (painted over by later ones), then all
 * the additive light in back-to-front layers, then text on top of everything.
 *
 * `theme` is the cosmetic theme layer, when any part of one is worn. The scene hands it three
 * moments — before the bricks, at the paddle, at each ordinary ball — and it draws into the
 * same batches as everything else.
 *
 * `frameAccent` replaces the chapter's accent while a theme's background is worn: the arena's
 * frame, and the feedback that has no colour of its own (a bounce's ring and sparks), take the
 * scene's colour instead of the chapter's. Gameplay feedback that carries meaning keeps its own.
 */
export function drawScene(
  pen: Pen,
  world: World | null,
  fx: Fx,
  chapter: ChapterDef,
  time: number,
  out: SceneInfo,
  ballSkin?: BallSkinOverride | null,
  paddleSkin?: PaddleSkinOverride | null,
  theme?: ThemeOverlay | null,
  frameAccent?: number | null,
): void {
  const accent = frameAccent ?? chapter.accent;
  fx.accent = accent;

  if (!world) {
    drawParticles(pen, fx, time);
    return;
  }

  let lowest = 0;
  for (const brick of world.bricks) {
    if (!brick.dead && brick.y + brick.h / 2 > lowest) lowest = brick.y + brick.h / 2;
  }
  out.danger = world.boss ? 0 : clamp(1 - (DANGER_Y - lowest) / DANGER_BAND, 0, 1);
  out.energy = clamp(world.combo / 400, 0, 1) * 0.7 + (world.odActive ? 0.6 : 0);

  const playing = world.state === 'playing' || world.state === 'intro' || world.state === 'clearing';
  // Movement buffs outrank the skin (they are feedback), the skin outranks the build's elements.
  const buff = buffTint(world, time);
  const tint = buff ?? (ballSkin ? ballSkin.glow : (elementTint(world) ?? accent));

  drawArena(pen, accent, out, time, playing);

  // ── surfaces (alpha blended) ──
  // A theme's drifting layer and its particles go down first, beneath everything: the sprites
  // of them into the batch under the surfaces, their lights into the surface batch ahead of the
  // bricks. Whatever follows paints over them.
  if (theme) theme.under(pen.under, world);
  drawBricks(pen, world, time, fx.glowOn);
  if (world.state !== 'dead')
    drawPaddle(pen, world, accent, time, fx.glowOn, fx.paddleFxOn, paddleSkin, theme);

  // ── light (additive) ──
  drawZones(pen, world, time);
  drawMark(pen, world, time);
  drawTransients(pen, fx, time);
  if (world.live.aegis && world.state !== 'dead') drawAegis(pen, time);
  drawBossWard(pen, world, time);
  drawPlayerWard(pen, world, time);
  drawGale(pen, world, time);
  if (world.drive && world.state === 'playing') drawDrive(pen, world, world.drive);
  drawBalls(pen, world, fx, tint, time, ballSkin, theme);
  if (world.tricks && world.state === 'playing') drawTricks(pen, world, world.tricks, time);
  drawHazards(pen, world, time);
  if (world.rally) drawRally(pen, world.rally, world.paddle);
  drawParticles(pen, fx, time);
  if (world.timeStop > 0 || world.supplyStop > 0) drawTimeStop(pen, time);

  // ── text ──
  drawPopups(pen, fx);
}
