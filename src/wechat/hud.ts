/**
 * The in-run HUD for the WeChat shell, painted straight onto the 2D UI canvas.
 *
 * The DOM build has a widget per value; here one function redraws the whole overlay when — and
 * only when — its content changed: {@link hudSignature} hashes every displayed value, the shell
 * compares it per frame and repaints-plus-uploads only on a difference. Score ticks on brick
 * hits (~10 Hz), not on frames, so the texture upload stays far below the continuous rate and
 * the CJK labels ride the 2D canvas for free.
 *
 * Visible content: the top glass strip (shield pips, the sector code and its clear/boss
 * progress, the crystal count, the big score, the stats pill, the combo readout) and the
 * portrait layout's reserved bottom band (the build strip's sigil tiles, the buff chips, the
 * companions' cast badges) — the same band discipline as the DOM phone layout, so neither
 * covers the play field. The overdrive prompt floats just above the band. The build strip and
 * buff chips fall back to the old placement under the score on a wide (unbanded) shape.
 *
 * Two more, off the newer systems: a Boss 光环 attack's strip under the top glass (the current
 * ring's move and count, with what catching it does — the DOM `.hud-rally`), and a preset run's
 * goal in the level slot — a trial's star line or a 融合场 stage's charge, in the gold, in place
 * of the level's name (the DOM `.trial-goal`). The strip comes off the world; the goal arrives
 * as a ready label from the shell, which reads the run's own trial or stage.
 */

import { t } from '../core/i18n';
import { cssHex, formatNumber, formatScore } from '../core/math';
import { COMBO_TIME } from '../game/config';
import { COMBO_TIERS } from '../game/levels/definitions';
import { BUFF_MAP } from '../game/buffs/defs';
import { COMPANION_MAP } from '../game/companions';
import { groupHits } from '../game/damageLog';
import { hitColor } from '../game/damageColors';
import { UPGRADE_MAP } from '../game/upgrades/defs';
import { RARITY_INFO, upgradeColor } from '../game/upgrades/present';
import { bossName, comboTierLabel, levelName } from '../i18n/content';
import { hitLabel } from '../ui/causeText';
import { rgba } from '../ui/canvas/theme';
import { sigilCanvas } from '../ui/sigil';
import type { Session } from '../game/session';
import type { Run } from '../game/run';
import type { World } from '../game/world';

/** The arena's CSS-px rect, so overlay art can anchor to the field (the cast cut-in does). */
export interface HudArena {
  ax: number;
  ay: number;
  aw: number;
  ah: number;
}

/** The cast ceremony's cut-in: her portrait at the arena's right edge, in and out over 0.85s. */
export interface HudFlash {
  /** Her art, when it has landed; the cut-in waits for it mid-flash otherwise. */
  portrait: { source: CanvasImageSource; width: number; height: number } | null;
  /** Her colour: the radial glow behind the picture (the DOM cut-in's `--c`). */
  color: number;
  /** 0..1 through the ceremony; the signature buckets it so the slide repaints ~10 times. */
  phase: number;
}

/** Run-state the shell owns but the HUD draws: the attribute card, the cast banner, the cut-in. */
export interface HudExtras {
  /** True while the attribute card stands open under its pill. */
  statsOpen: boolean;
  /** The companion cast's banner line, or null; the shell times it out on real time. */
  banner: { title: string; sub: string; color: number } | null;
  /** The portrait cut-in, or null when no cast is in flight. */
  flash: HudFlash | null;
  /** The arena's rect; null off a run (the cut-in has nowhere to stand). */
  arena: HudArena | null;
}

const NO_EXTRAS: HudExtras = { statsOpen: false, banner: null, flash: null, arena: null };

/**
 * Everything the overlay draws, hashed into one comparable string. `goal` is the preset run's
 * label in the level slot (null on an ordinary run).
 */
export function hudSignature(
  session: Session,
  dps: number,
  extras: HudExtras = NO_EXTRAS,
  goal: string | null = null,
): string {
  const world = session.world;
  const run = session.run;
  const boss = world.boss && !world.boss.dead ? world.boss : null;
  const char = world.character ?? null;
  const tier = world.comboTier >= 0 ? COMBO_TIERS[world.comboTier] : null;
  // A character boss's gauge: her standing integrity by parts' weights, plus the shield flag —
  // the bar the lattice branch below cannot represent.
  const gauge = char
    ? `C${char.def.id}${Math.round(char.state.integrity * 60)}${char.state.shielded ? 'S' : ''}`
    : null;
  // The dock: per carried companion her charge percent (a repaint ~1/s while she charges), her
  // ready flag and the momentum window that lights a cast gold. A cast held back — nothing
  // for it to do yet — reads as not ready, and lights with the hit it was waiting for.
  const dock = world.party
    .map((pick, at) => {
      const charge = Math.round(world.companionChargeAt(at) * 50);
      const ready =
        world.companionReadyAt(at) && world.state === 'playing' && !world.companionWaitingAt(at) ? 1 : 0;
      const boost = ready && world.companionMomentum > 0 ? 1 : 0;
      const self = world.companionFactor(pick.id) < 1 ? 1 : 0;
      return `${pick.id}:${charge}:${ready}:${boost}:${self}`;
    })
    .join(',');
  return [
    world.hp,
    run.maxHp,
    hudCode(world),
    gauge ??
      (boss
        ? `B${boss.def.id}${boss.phase}${Math.round((boss.hp / boss.maxHp) * 60)}`
        : Math.round(hudProgress(world) * 100)),
    formatNumber(run.crystals),
    Math.ceil(world.supplyBoost),
    formatScore(run.score),
    world.combo,
    tier?.cn ?? '-',
    Math.round((world.comboTimer / COMBO_TIME) * 20),
    world.energy >= 100 && !world.odActive && world.state === 'playing' ? 'ready' : '-',
    Math.round(dps),
    // The build strip (per owned upgrade) and the buff chips (per second of countdown).
    Object.entries(run.upgrades)
      .filter(([, lv]) => (lv ?? 0) > 0)
      .map(([id, lv]) => `${id}${lv}`)
      .join(','),
    world.buffs.map((buff) => `${buff.id}${Math.ceil(buff.t)}`).join(','),
    // The shield log's head line: a new hit (or a folded run growing) is a repaint.
    shieldLogLine(run) ? 'log' + run.hits.length : '-',
    // The riposte charges: the school's resource, spent and refilled — the pip row repaints on each.
    run.stats.riposte > 0 ? `p${world.parryCharges}` : '-',
    // The shell-owned extras: the attribute card's fold state, the cast banner's text, and the
    // cut-in's animation bucket (ten repaints across its 0.85s slide).
    extras.statsOpen ? 'stats' : '-',
    extras.banner ? `${extras.banner.title}|${extras.banner.sub}` : '-',
    extras.flash ? `F${Math.floor(extras.flash.phase * 10)}` : '-',
    dock,
    // A Boss 光环 attack's strip: its move, and how far into the ring sequence it stands.
    world.rally ? `R${world.rally.kind}${world.rally.index}/${world.rally.beats.length}` : '-',
    goal ?? '-',
  ].join('|');
}

/** The one-line shield log's content, as the band draws it: the newest source plus the total. */
export interface ShieldLogLine {
  /** What took the shield, in words, with the folded run's `×n` when several landed together. */
  label: string;
  /** The source's colour (`damageColors.ts`) — the dot and the left bar's kin. */
  color: number;
  /** Shields this folded run cost. */
  cost: number;
  /** Shields lost over the whole run so far. */
  taken: number;
}

/**
 * The band's shield-log line (the DOM phone `.panel-log`, folded to its one phone line): the
 * newest hit — who threw it, how many landed together, what they cost — and the run's running
 * total. Null until the first loss; a hitless run draws nothing.
 */
export function shieldLogLine(run: Run): ShieldLogLine | null {
  if (run.hits.length === 0) return null;
  const groups = groupHits(run.hits);
  const last = groups[groups.length - 1];
  if (!last) return null;
  const taken = Object.values(run.takenBy).reduce((sum, n) => sum + (n ?? 0), 0);
  return {
    label: hitLabel(last.rec) + (last.count > 1 ? ` ×${last.count}` : ''),
    color: hitColor(last.rec.kind),
    cost: last.rec.amount * last.count,
    taken: Math.round(taken),
  };
}

/** The pause button's hit rectangle, in the overlay's CSS px space. */
export function pauseButtonRect(width: number, safeTop = 0): { x: number; y: number; w: number; h: number } {
  return { x: width - 56, y: 10 + safeTop, w: 46, h: 46 };
}

/** The stats pill's hit rectangle (the attribute card hangs below it when open). */
export function statsPillRect(safeTop = 0): { x: number; y: number; w: number; h: number } {
  return { x: 16, y: 142 + safeTop, w: 118, h: 28 };
}

/**
 * The companions' dock: one hit rectangle per carried companion, bottom-right of the field. A
 * press inside one is her cast and nothing else — never paddle steering, never overdrive. The
 * row runs in party order left to right — the DOM dock's same order — so the badge numbered 1
 * sits on the left on both builds and the last companion is the one nearest the corner.
 */
export function companionDockRects(
  world: World,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number }[] {
  const size = 44;
  const gap = 8;
  const whole = world.party.length * size + (world.party.length - 1) * gap;
  return world.party.map((_pick, at) => ({
    x: width - 16 - whole + at * (size + gap),
    y: height - 60,
    w: size,
    h: size,
  }));
}

/**
 * The Boss 光环 strip (the DOM phone `.hud-rally`): the ring's move with its count in the gold,
 * then what catching it does, on one amber-edged line centred over the arena. It sits a breath
 * under the top glass — or just above the arena's own top edge where that stands lower.
 */
export function drawRallyStrip(
  ctx: CanvasRenderingContext2D,
  world: World,
  width: number,
  font: string,
  safeTop: number,
  arena: HudArena | null,
): void {
  const rally = world.rally!;
  const step = rally.beats.length > 1 ? ` ${rally.index + 1}/${rally.beats.length}` : '';
  const name = t(`log.moves.${rally.kind}`) + step;
  const action = t(rally.index > 0 ? 'rally.bonus' : `rally.${rally.kind}`);
  // `--aw`: the arena's width, the overlay's on a wide shape.
  const aw = arena?.aw ?? width;
  const cx = arena ? arena.ax + arena.aw / 2 : width / 2;
  const top = Math.max(96 + safeTop + 3, (arena?.ay ?? 0) - 38);
  const maxW = aw - 44;
  const padX = 8;
  const gap = 7;
  const h = 27;
  ctx.font = `700 12px ${font}`;
  const nameW = ctx.measureText(name).width;
  ctx.font = `600 12px ${font}`;
  // The name is never shrunk; the action line takes what is left and is cut with an ellipsis.
  const actionW = Math.max(0, Math.min(ctx.measureText(action).width, maxW - padX * 2 - gap - nameW));
  const w = Math.min(maxW, padX * 2 + nameW + gap + actionW);
  const x = cx - w / 2;
  // `linear-gradient(100deg, #261f16f5, #0b1024f5)`: two fills, the cooler over the right end.
  ctx.fillStyle = 'rgba(38, 31, 22, 0.96)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, top, w, h, 5);
  else ctx.rect(x, top, w, h);
  ctx.fill();
  ctx.fillStyle = 'rgba(11, 16, 36, 0.78)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x + w * 0.45, top, w * 0.55, h, 5);
  else ctx.rect(x + w * 0.45, top, w * 0.55, h);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 210, 106, 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = `700 12px ${font}`;
  ctx.fillStyle = '#ffcf61';
  ctx.fillText(name, x + padX, top + 6);
  ctx.font = `600 12px ${font}`;
  ctx.fillStyle = '#fff6df';
  ctx.fillText(fitText(ctx, action, actionW), x + padX + nameW + gap, top + 6);
}

/** The text as is while it fits `room`, else cut with an ellipsis (never a bare glyph). */
function fitText(ctx: CanvasRenderingContext2D, text: string, room: number): string {
  if (ctx.measureText(text).width <= room || text.length <= 1) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + '…').width > room) out = out.slice(0, -1);
  return out + '…';
}

/** The sector's code, counting its waves off on a wave sector (`4-1 · 2/3`). */
function hudCode(world: World): string {
  const { code, wave, waves } = world.level;
  return waves > 1 ? `${code} · ${wave}/${waves}` : code;
}

/** How far the sector is cleared. On a wave sector the bar spans all its waves, not the one on screen. */
function hudProgress(world: World): number {
  const cleared = 1 - world.brickCount() / Math.max(1, world.brickTotal);
  const { wave, waves } = world.level;
  return waves > 1 ? (wave - 1 + cleared) / waves : cleared;
}

/**
 * Repaints the whole overlay (transparent background — the world shows through). Call when
 * {@link hudSignature} changed. `goal` is the preset run's label for the level slot.
 */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  session: Session,
  dps: number,
  font: string,
  safeTop = 0,
  extras: HudExtras = NO_EXTRAS,
  goal: string | null = null,
): void {
  const world = session.world;
  const run = session.run;
  ctx.clearRect(0, 0, width, height);
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';

  // ── top glass strip ──
  ctx.fillStyle = 'rgba(9, 13, 30, 0.82)';
  ctx.fillRect(0, 0, width, 96 + safeTop);

  // Shield pips.
  const pipW = 16;
  const pipGap = 5;
  for (let i = 0; i < run.maxHp; i++) {
    ctx.beginPath();
    ctx.arc(16 + pipW / 2 + i * (pipW + pipGap), 22 + safeTop, pipW / 2, 0, Math.PI * 2);
    if (i < world.hp) {
      ctx.fillStyle = world.hp <= 1 ? '#ff3d5a' : '#27e0ff';
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(39, 224, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Crystals on the right of row one.
  ctx.font = `700 15px ${font}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd24a';
  ctx.fillText(`◆ ${formatNumber(run.crystals)}${world.supplyBoost > 0 ? ' ↑' + Math.ceil(world.supplyBoost) : ''}`, width - 62, 14 + safeTop);
  drawPauseButton(ctx, width, font, safeTop);

  // Row two: sector code + name, and the clear/boss progress line under them. A character
  // boss owns the slot too — her code and name, her shield/phase tag, and the gauge reading
  // how much of her is standing (the DOM HUD's same three-way slot). A preset run's goal takes
  // the name's place in the gold, the code gone and the tag pushed to the row's right end
  // (the DOM `.trial-goal`).
  const boss = world.boss && !world.boss.dead ? world.boss : null;
  const char = world.character ?? null;
  ctx.textAlign = 'left';
  ctx.font = `700 14px ${font}`;
  ctx.fillStyle = '#eaf2ff';
  if (goal !== null) {
    const tag = char
      ? char.state.shielded
        ? t(`characterBoss.${char.def.id}.shieldUp`)
        : t('hud.phase', { n: char.state.phase })
      : boss
        ? boss.enraged
          ? t('hud.enraged')
          : t('hud.phase', { n: boss.phase })
        : null;
    ctx.font = `400 12px ${font}`;
    let room = width - 32;
    if (tag !== null) {
      ctx.fillStyle = char ? (char.state.shielded ? '#27e0ff' : '#ffd24a') : boss!.enraged ? '#ff3d5a' : '#ffd24a';
      ctx.textAlign = 'right';
      ctx.fillText(tag, width - 16, 62 + safeTop);
      room -= ctx.measureText(tag).width + 12;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd24a';
    ctx.fillText(fitText(ctx, goal, room), 16, 62 + safeTop);
  } else if (boss) {
    ctx.fillText(boss.def.id.toUpperCase(), 16, 44 + safeTop);
    ctx.font = `400 12px ${font}`;
    ctx.fillStyle = '#9fb0cf';
    ctx.fillText(bossName(boss.def), 16, 62 + safeTop);
    ctx.fillStyle = boss.enraged ? '#ff3d5a' : '#ffd24a';
    ctx.fillText(boss.enraged ? t('hud.enraged') : t('hud.phase', { n: boss.phase }), 110, 62 + safeTop);
  } else if (char) {
    const who = `characterBoss.${char.def.id}`;
    ctx.fillText(t(`${who}.code`), 16, 44 + safeTop);
    ctx.font = `400 12px ${font}`;
    ctx.fillStyle = '#9fb0cf';
    ctx.fillText(t(`${who}.name`), 16, 62 + safeTop);
    ctx.fillStyle = char.state.shielded ? '#27e0ff' : '#ffd24a';
    ctx.fillText(
      char.state.shielded ? t(`${who}.shieldUp`) : t('hud.phase', { n: char.state.phase }),
      110,
      62 + safeTop,
    );
  } else {
    const code = hudCode(world);
    ctx.fillText(code, 16, 44);
    ctx.font = `400 12px ${font}`;
    ctx.fillStyle = '#9fb0cf';
    // The name clears the code; on a wave sector the code runs longer to count the waves.
    const after = world.level.waves > 1 ? 16 + ctx.measureText(code).width + 8 : 50;
    ctx.fillText(levelName(world.level.chapter, world.level.name), after, 46);
  }
  // Progress: brick clearance (of the whole sector), or the boss's remaining health / a
  // character boss's standing integrity in the same slot.
  const progress = char ? char.state.integrity : boss ? boss.hp / boss.maxHp : hudProgress(world);
  ctx.fillStyle = 'rgba(39, 224, 255, 0.18)';
  ctx.fillRect(16, 78 + safeTop, width - 32, 6);
  ctx.fillStyle = boss || char ? '#ff9f2e' : '#27e0ff';
  ctx.fillRect(16, 78 + safeTop, (width - 32) * Math.max(0, Math.min(1, progress)), 6);

  // ── score + combo band ──
  ctx.font = `900 34px ${font}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#eaf2ff';
  ctx.fillText(formatScore(run.score), 16, 108 + safeTop);
  // The stats pill folds the attribute card away; its headline number stays readable either way.
  drawStatsPill(ctx, width, height, session, dps, font, safeTop, extras);

  const tier = world.comboTier >= 0 ? COMBO_TIERS[world.comboTier] : null;
  if (world.combo > 0) {
    const tierColor = tier ? `#${tier.color.toString(16).padStart(6, '0')}` : '#eaf2ff';
    ctx.textAlign = 'right';
    ctx.font = `900 26px ${font}`;
    ctx.fillStyle = tierColor;
    ctx.fillText(`×${world.combo}`, width - 16, 106 + safeTop);
    if (tier) {
      ctx.font = `700 12px ${font}`;
      ctx.fillText(`${tier.cn} · ${comboTierLabel(world.comboTier)}`, width - 16, 140 + safeTop);
    }
    // Combo decay bar, draining towards the next-tier window closing.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(width - 136, 158 + safeTop, 120, 4);
    ctx.fillStyle = tierColor;
    ctx.fillRect(width - 136, 158, 120 * Math.max(0, Math.min(1, world.comboTimer / COMBO_TIME)), 4);
  }

  // ── companions' dock: one badge per carried companion, tap to cast ──
  drawCompanionDock(ctx, world, width, height, font);

  // ── a Boss 光环 attack's strip, under the top glass over the arena (the DOM `.hud-rally`) ──
  if (world.rally) drawRallyStrip(ctx, world, width, font, safeTop, extras.arena);

  // ── 「弹反协议」的充能 pips ──
  // The riposte school's resource, in the top glass strip's free middle — the span between the
  // shield pips (left) and the crystal count (right), the one band nothing else claims. Off the
  // play field entirely; invisible until the card is owned, so builds without it never see it.
  if (run.stats.riposte > 0) {
    const cap = run.stats.riposte;
    const pipW = 12;
    const pipGap = 7;
    const padH = 10;
    const pillH = 15;
    const rowW = cap * pipW + (cap - 1) * pipGap + padH * 2;
    // The free span: after six shield pips (~150px), before the right-aligned crystals (~180px).
    const spanFrom = 150;
    const spanTo = Math.max(spanFrom + rowW, width - 180);
    const x0 = spanFrom + (spanTo - spanFrom - rowW) / 2;
    const y0 = 14;
    ctx.fillStyle = 'rgba(5, 6, 15, 0.55)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x0, y0, rowW, pillH, pillH / 2);
    else ctx.rect(x0, y0, rowW, pillH);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 255, 224, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let i = 0; i < cap; i++) {
      const px = x0 + padH + i * (pipW + pipGap);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(px, y0 + 5, pipW, 5, 2.5);
      else ctx.rect(px, y0 + 5, pipW, 5);
      if (i < world.parryCharges) {
        ctx.fillStyle = '#7dffe0';
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(125, 255, 224, 0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  // ── build strip + buff chips, in the portrait layout's reserved bottom band ──
  // computeLayout insets the arena above `height - 122` when the shape is portrait (96px band
  // + margin), mirroring the DOM phone bands — the strip lives there and never covers the
  // field. On a wide shape (no band) it falls back to the old top placement under the score.
  const banded = extras.arena !== null && extras.arena.ay + extras.arena.ah <= height - 90;
  if (banded) drawBottomStrips(ctx, width, height, world, run, font);
  else {
    const chipsY = drawBuildStripTop(ctx, width, run, font, safeTop, extras.statsOpen);
    drawBuffChips(ctx, width, world, chipsY, font);
  }

  // ── overdrive prompt ──
  const ready = world.energy >= 100 && !world.odActive && world.state === 'playing';
  if (ready) {
    ctx.font = `700 15px ${font}`;
    ctx.textAlign = 'center';
    const text = t('hud.odReady');
    const w = ctx.measureText(text).width + 36;
    const x = width / 2 - w / 2;
    // In the banded shape the prompt floats just above the strip band (a transient callout
    // over the field's bottom edge, like the DOM's), clear of the tiles and the dock.
    const y = banded ? height - BAND_H - 54 : height - 96;
    ctx.fillStyle = 'rgba(39, 224, 255, 0.2)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, 44, 22);
    else ctx.rect(x, y, w, 44);
    ctx.fill();
    ctx.strokeStyle = 'rgba(39, 224, 255, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#eaf2ff';
    ctx.fillText(text, width / 2, y + 13);
  }

  // ── the cast cut-in: her portrait at the arena's right edge, in, held, gone ──
  if (extras.flash && extras.flash.portrait && extras.arena) {
    drawCompanionFlash(ctx, extras.flash, extras.arena);
  }

  // ── the cast banner: one tinted band, gone when the shell times it out ──
  if (extras.banner) {
    const { title, sub, color } = extras.banner;
    ctx.textAlign = 'left';
    ctx.font = `800 15px ${font}`;
    const titleW = ctx.measureText(title).width;
    ctx.font = `400 12px ${font}`;
    const subW = ctx.measureText(sub).width;
    const w = Math.max(titleW, subW) + 40;
    const x = width / 2 - w / 2;
    const y = 196 + safeTop;
    ctx.fillStyle = 'rgba(9, 13, 30, 0.82)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, 42, 10);
    else ctx.rect(x, y, w, 42);
    ctx.fill();
    ctx.fillStyle = cssHex(color);
    ctx.fillRect(x, y, 3, 42);
    ctx.font = `800 15px ${font}`;
    ctx.fillStyle = '#eaf2ff';
    ctx.fillText(title, x + 20, y + 7);
    ctx.font = `400 12px ${font}`;
    ctx.fillStyle = 'rgba(234, 242, 255, 0.72)';
    ctx.fillText(sub, x + 20, y + 25);
  }
}

/**
 * The stats pill and, when open, the attribute card under it — the canvas answer to the DOM's
 * `#panel-stats` fold. Two columns of translucent rows over the field; opening it is the
 * player's own trade of field view for numbers.
 */
function drawStatsPill(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  session: Session,
  dps: number,
  font: string,
  safeTop: number,
  extras: HudExtras,
): void {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(9, 13, 30, 0.82)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(16, 142 + safeTop, 118, 28, 8);
  else ctx.rect(16, 142 + safeTop, 118, 28);
  ctx.fill();
  ctx.strokeStyle = extras.statsOpen ? 'rgba(39, 224, 255, 0.9)' : 'rgba(39, 224, 255, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.font = `700 12px ${font}`;
  ctx.fillStyle = '#eaf2ff';
  ctx.fillText(t('hud.statsToggle'), 26, 148 + safeTop);
  ctx.fillStyle = '#9fb0cf';
  ctx.fillText(`DPS ${formatNumber(dps)}`, 66, 148 + safeTop);
  if (!extras.statsOpen) return;

  const world = session.world;
  const s = session.run.stats;
  const mult = (value: number) => `×${value >= 100 ? Math.round(value) : value.toFixed(2)}`;
  const rows: [string, string][] = [
    ['DPS', formatNumber(dps)],
    [t('hud.statAttack'), mult(s.damageMult)],
    [t('hud.statCrit'), `${Math.round(Math.min(1, s.critChance) * 100)}%`],
    [t('hud.statCritMult'), mult(s.critMult)],
    [t('hud.statLuck'), s.luck > 0 ? `+${formatNumber(s.luck)}` : '0'],
    [t('hud.statCrystal'), mult(s.crystalMult)],
    [t('hud.statBalls'), String(world.balls.filter((ball) => ball.alive && !ball.child).length)],
    [
      t('hud.statComboBonus'),
      s.comboDamagePer10 > 0 ? `+${Math.round(world.comboDamageBonus * 100)}%` : '—',
    ],
    [t('hud.statDamage'), formatNumber(session.run.totalDamage + world.totalDamage)],
  ];
  const colW = 128;
  const cardW = colW * 2 + 32;
  const rowH = 24;
  const cardH = Math.ceil(rows.length / 2) * rowH + 16;
  const x = 16;
  const y = 174 + safeTop;
  ctx.fillStyle = 'rgba(9, 13, 30, 0.72)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, cardW, cardH, 10);
  else ctx.rect(x, y, cardW, cardH);
  ctx.fill();
  ctx.font = `400 11px ${font}`;
  rows.forEach(([label, value], i) => {
    const cx = x + 16 + (i % 2) * colW;
    const cy = y + 12 + Math.floor(i / 2) * rowH;
    ctx.fillStyle = 'rgba(159, 176, 207, 0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(label, cx, cy);
    ctx.fillStyle = '#eaf2ff';
    ctx.textAlign = 'right';
    ctx.fillText(value, cx + colW - 14, cy);
  });
  ctx.textAlign = 'left';
  void height;
  void width;
}

function drawPauseButton(ctx: CanvasRenderingContext2D, width: number, font: string, safeTop: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(9, 13, 30, 0.82)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(width - 56, 10 + safeTop, 46, 46, 12);
  else ctx.rect(width - 56, 10 + safeTop, 46, 46);
  ctx.fill();
  ctx.strokeStyle = 'rgba(39, 224, 255, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#eaf2ff';
  ctx.fillRect(width - 40, 24 + safeTop, 5, 18);
  ctx.fillRect(width - 30, 24 + safeTop, 5, 18);
  ctx.restore();
  void font;
}

const CHIP_H = 22;
const CHIP_STEP = 28;
const STRIP_X = 16;
/** The portrait layout's reserved bottom region: computeLayout's 96px band + its margin. */
const BAND_H = 122;

/**
 * The strips' home on a banded (portrait) shape: buff chips on the band's first line, then up
 * to three rows of build tiles, all inside the region the arena stays clear of — the same
 * arrangement as the DOM phone layout's bottom build strip. The wrap width ends before the
 * companions' dock, which lives in the band's right corner.
 */
function drawBottomStrips(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  world: World,
  run: Run,
  font: string,
): void {
  const bandTop = height - BAND_H;
  const dockCount = world.party.length;
  const dockW = dockCount > 0 ? dockCount * 44 + (dockCount - 1) * 8 : 0;
  const rightLimit = width - 16 - (dockW > 0 ? dockW + 10 : 0);
  // The shield log owns the band's first line from the first loss on (the DOM phone's one
  // `.panel-log` line under the arena); the buff chips continue to its right until then.
  const logW = drawShieldLog(ctx, run, bandTop + 2, font, rightLimit);
  drawBuffChips(ctx, rightLimit, world, bandTop + 2, font, logW > 0 ? STRIP_X + logW + 10 : STRIP_X);
  drawBuildTiles(ctx, run, bandTop + 30, font, rightLimit, 3);
}

/**
 * The shield log's one band line (see {@link shieldLogLine}): the danger-edged glass box the
 * DOM phone pins under the arena, drawn here as the band's first line — source dot in the
 * hit's colour, what took the shield, its cost, the run's running total. Answers the width it
 * consumed (0 when there was nothing to draw), so the buff chips know where to begin.
 */
function drawShieldLog(
  ctx: CanvasRenderingContext2D,
  run: Run,
  y: number,
  font: string,
  rightLimit: number,
): number {
  const line = shieldLogLine(run);
  if (line === null) return 0;
  ctx.font = `600 12px ${font}`;
  const labelW = ctx.measureText(line.label).width;
  const costText = `-${formatNumber(line.cost)}`;
  ctx.font = `700 12px ${font}`;
  const costW = ctx.measureText(costText).width;
  const takenText = t('log.taken', { n: line.taken });
  ctx.font = `400 11px ${font}`;
  const takenW = ctx.measureText(takenText).width;
  const w = Math.min(rightLimit - STRIP_X, 4 + 8 + 6 + 7 + labelW + 8 + costW + 10 + takenW + 10);
  // The glass box with its danger edge (the DOM `.panel-log` phone style).
  ctx.fillStyle = 'rgba(5, 6, 15, 0.55)';
  ctx.fillRect(STRIP_X, y, w, CHIP_H);
  ctx.fillStyle = 'rgba(255, 61, 90, 0.55)';
  ctx.fillRect(STRIP_X, y, 2, CHIP_H);
  // The source dot, the label, and the cost.
  const dotY = y + CHIP_H / 2;
  ctx.fillStyle = cssHex(line.color);
  ctx.beginPath();
  ctx.arc(STRIP_X + 4 + 2 + 1, dotY, 3, 0, Math.PI * 2);
  ctx.fill();
  let x = STRIP_X + 4 + 8 + 6 + 7;
  ctx.font = `600 12px ${font}`;
  ctx.fillStyle = '#eaf2ff';
  ctx.textAlign = 'left';
  ctx.fillText(line.label, x, y + 5);
  x += labelW + 8;
  ctx.font = `700 12px ${font}`;
  ctx.fillText(costText, x, y + 5);
  x += costW + 10;
  // The running total rides along while there is room for it (the head line's half of the DOM
  // panel); it drops first on a narrow band.
  if (x + takenW <= STRIP_X + w - 6) {
    ctx.font = `400 11px ${font}`;
    ctx.fillStyle = 'rgba(159, 176, 207, 0.9)';
    ctx.fillText(takenText, x, y + 6);
  }
  return w;
}

/** One owned upgrade as a compact chip: her sigil, its level at the right, rarity tint. */
function drawBuildTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  def: (typeof UPGRADE_MAP)[string],
  lv: number,
  font: string,
): number {
  const tint = rgba(RARITY_INFO[def.rarity].color, 1);
  const levelText = String(lv);
  ctx.font = `700 10px ${font}`;
  const levelW = ctx.measureText(levelText).width;
  const w = 4 + 18 + 3 + levelW + 8;
  drawChip(ctx, x, y, w, tint);
  // The same procedural sigil the DOM build panel shows, drawn from an offscreen canvas.
  const sig = sigilCanvas(def.id, upgradeColor(def.tags, def.rarity));
  const size = sig.size * (18 / sig.size);
  ctx.drawImage(sig.canvas, x + 4, y + 2, size, size);
  ctx.fillStyle = '#ffd24a';
  ctx.fillText(levelText, x + 4 + 18 + 3, y + 6);
  return w;
}

/**
 * The build tiles wrapped left to right from `y`, capped at `maxLines`; whatever does not fit
 * folds into a trailing 「+N」 chip. Display only — the draft screen carries the interactive one.
 */
function drawBuildTiles(
  ctx: CanvasRenderingContext2D,
  run: Run,
  y: number,
  font: string,
  rightLimit: number,
  maxLines: number,
): void {
  const owned = Object.entries(run.upgrades).filter(([, lv]) => (lv ?? 0) > 0);
  if (owned.length === 0) {
    ctx.font = `400 11px ${font}`;
    ctx.fillStyle = 'rgba(102, 119, 156, 0.6)';
    ctx.fillText(t('hud.buildEmpty'), STRIP_X, y + 5);
    return;
  }
  let x = STRIP_X;
  let line = 0;
  let shown = 0;
  for (const [id, lv] of owned) {
    const def = UPGRADE_MAP[id];
    if (!def) continue;
    const levelText = String(lv ?? 1);
    ctx.font = `700 10px ${font}`;
    const w = 4 + 18 + 3 + ctx.measureText(levelText).width + 8;
    if (x + w > rightLimit) {
      if (line + 1 >= maxLines) break;
      line++;
      x = STRIP_X;
    }
    drawBuildTile(ctx, x, y + line * CHIP_STEP, def, lv ?? 1, font);
    x += w + 6;
    shown++;
  }
  const rest = owned.length - shown;
  if (rest > 0) {
    const text = `+${rest}`;
    ctx.font = `700 10px ${font}`;
    const w = ctx.measureText(text).width + 16;
    if (x + w <= rightLimit) {
      drawChip(ctx, x, y + line * CHIP_STEP, w, 'rgba(159, 176, 207, 0.6)');
      ctx.fillStyle = '#eaf2ff';
      ctx.fillText(text, x + 8, y + line * CHIP_STEP + 6);
    }
  }
}

/**
 * The wide-shape fallback: the strip under the score as before, wrapping downward — the arena
 * there has no reserved band, so this is the historical placement.
 */
function drawBuildStripTop(
  ctx: CanvasRenderingContext2D,
  width: number,
  run: Run,
  font: string,
  safeTop: number,
  statsOpen = false,
): number {
  const owned = Object.entries(run.upgrades).filter(([, lv]) => (lv ?? 0) > 0);
  let x = STRIP_X;
  let y = (statsOpen ? 318 : 168) + safeTop;
  ctx.textAlign = 'left';
  if (owned.length === 0) {
    ctx.font = `400 11px ${font}`;
    ctx.fillStyle = 'rgba(102, 119, 156, 0.6)';
    ctx.fillText(t('hud.buildEmpty'), x, y + 5);
    return y + CHIP_STEP;
  }
  for (const [id, lv] of owned) {
    const def = UPGRADE_MAP[id];
    if (!def) continue;
    const levelText = String(lv ?? 1);
    ctx.font = `700 10px ${font}`;
    const w = 4 + 18 + 3 + ctx.measureText(levelText).width + 8;
    if (x + w > width - STRIP_X) {
      x = STRIP_X;
      y += CHIP_STEP;
    }
    drawBuildTile(ctx, x, y, def, lv ?? 1, font);
    x += w + 6;
  }
  return y + CHIP_STEP;
}

/** One chip per running temporary buff: codename, countdown in seconds, and a drain bar. */
function drawBuffChips(
  ctx: CanvasRenderingContext2D,
  rightLimit: number,
  world: World,
  y: number,
  font: string,
  /** Where the first chip starts; the shield log's line owns everything left of it. */
  startX = STRIP_X,
): void {
  let x = startX;
  const lineStart = startX;
  ctx.textAlign = 'left';
  for (const buff of world.buffs) {
    const def = BUFF_MAP[buff.id];
    if (!def) continue;
    const tint = rgba(def.color, 1);
    const text = `${Math.ceil(buff.t)}`;
    ctx.font = `700 10px ${font}`;
    const textW = ctx.measureText(text).width;
    const w = 3 + 16 + 3 + textW + 7;
    if (x + w > rightLimit) {
      x = lineStart;
      y += CHIP_STEP;
    }
    drawChip(ctx, x, y, w, tint);
    const sig = sigilCanvas(`buff:${buff.id}`, def.color);
    const size = sig.size * (16 / sig.size);
    ctx.drawImage(sig.canvas, x + 3, y + 3, size, size);
    ctx.fillStyle = '#eaf2ff';
    ctx.fillText(text, x + 3 + 16 + 3, y + 6);
    const frac = Math.max(0, Math.min(1, buff.t / Math.max(0.001, buff.max)));
    ctx.fillStyle = tint;
    ctx.fillRect(x + 1, y + CHIP_H - 3, (w - 2) * frac, 2);
    x += w + 6;
  }
}

const DOCK_SIZE = 44;

/**
 * The companions' badges, bottom-right: her sigil in a dark glass circle, her charge as a ring
 * filling clockwise (the DOM dock's `--charge`), her place in the turn order at the corner. The
 * ring lights up ready and turns gold while a momentum window is open; a carried companion
 * facing herself wears the ½ mark (half of what she throws is turned away).
 */
function drawCompanionDock(
  ctx: CanvasRenderingContext2D,
  world: World,
  width: number,
  height: number,
  font: string,
): void {
  if (world.party.length === 0) return;
  const playing = world.state === 'playing';
  const momentum = playing && world.companionMomentum > 0;
  const rects = companionDockRects(world, width, height);
  world.party.forEach((pick, at) => {
    const rect = rects[at]!;
    const color = COMPANION_MAP[pick.id]?.def.color ?? 0xffffff;
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    const r = DOCK_SIZE / 2;
    const charge = Math.max(0, Math.min(1, world.companionChargeAt(at)));
    // Held back with nothing to do yet, her ring is full and her sigil stays dim.
    const ready = playing && world.companionReadyAt(at) && !world.companionWaitingAt(at);
    const boost = ready && momentum;

    // Glass circle + the ring: track under, charge over, brighter when her cast is in hand.
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(9, 13, 30, 0.78)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(charge, 0.02));
    ctx.strokeStyle = boost
      ? 'rgba(255, 210, 74, 0.95)'
      : ready
        ? 'rgba(39, 224, 255, 0.95)'
        : rgba(color, 0.7);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Her sigil, dimmed while she charges and full-strength once ready.
    const sig = sigilCanvas(`companion:${pick.id}`, color);
    const size = sig.size * (26 / sig.size);
    ctx.globalAlpha = ready ? 1 : 0.62;
    ctx.drawImage(sig.canvas, cx - size / 2, cy - size / 2, size, size);
    ctx.globalAlpha = 1;
    // Turn order at the top-right corner; the ½ mark at the bottom-right when she faces herself.
    ctx.font = `800 10px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd24a';
    ctx.fillText(String(at + 1), rect.x + rect.w - 8, rect.y + 2);
    if (world.companionFactor(pick.id) < 1) {
      ctx.fillStyle = 'rgba(234, 242, 255, 0.8)';
      ctx.fillText('½', rect.x + rect.w - 8, rect.y + rect.h - 14);
    }
    if (!pick.auto) {
      // A manual companion waits for the word: a small dot marks her badge.
      ctx.beginPath();
      ctx.arc(rect.x + 8, rect.y + rect.h - 8, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#eaf2ff';
      ctx.fill();
    }
  });
}

/** Shared chip backing: dark glass with a tinted stroke, so tiles read over the world. */
function drawChip(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, tint: string): void {
  ctx.fillStyle = 'rgba(9, 13, 30, 0.72)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, CHIP_H, 7);
  else ctx.rect(x, y, w, CHIP_H);
  ctx.fill();
  ctx.strokeStyle = tint;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** How long a cut-in runs, in ms — the shell times it, the HUD animates it (the DOM's 0.85s). */
export const FLASH_MS = 850;

/**
 * The DOM `.companion-flash` at canvas fidelity: a radial glow in her colour behind her
 * picture, contain-fitted anchored top-right in a box half the arena tall at its right edge,
 * sliding in from +46px, holding a breath, drifting out to -18px as it fades.
 */
function drawCompanionFlash(ctx: CanvasRenderingContext2D, flash: HudFlash, arena: HudArena): void {
  const p = flash.portrait!;
  const boxH = arena.ah * 0.5;
  const boxW = arena.ah * 0.38;
  // The keyframes' shape: in over the first fifth, hold to almost two thirds, then out.
  const phase = Math.max(0, Math.min(1, flash.phase));
  const alpha =
    phase < 0.2
      ? (phase / 0.2) * 0.92
      : phase < 0.64
        ? 0.85
        : Math.max(0, 0.85 * (1 - (phase - 0.64) / 0.36));
  const drift = phase < 0.2 ? 46 * (1 - phase / 0.2) : phase < 0.64 ? 0 : -18 * ((phase - 0.64) / 0.36);
  const right = arena.ax + arena.aw - 18 + drift;
  const top = arena.ay + arena.ah * 0.14;
  const scale = Math.min(boxW / p.width, boxH / p.height);
  const dw = p.width * scale;
  const dh = p.height * scale;
  const css = cssHex(flash.color);
  ctx.save();
  ctx.globalAlpha = alpha;
  // The glow: a radial wash in her colour behind the whole box (`color-mix 38%` on the DOM).
  const gx = right - boxW / 2;
  const gy = top + boxH / 2;
  const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, boxW * 0.95);
  const r = (flash.color >> 16) & 255;
  const g = (flash.color >> 8) & 255;
  const b = flash.color & 255;
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.38)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(gx - boxW, gy - boxH, boxW * 2, boxH * 2);
  // Her picture, rim-lit so it stays legible over the field (the DOM's drop-shadow pair).
  ctx.shadowColor = css;
  ctx.shadowBlur = 18;
  ctx.drawImage(p.source, right - dw, top, dw, dh);
  ctx.restore();
}
