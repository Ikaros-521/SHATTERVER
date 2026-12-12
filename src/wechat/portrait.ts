/**
 * The Boss portraits for the WeChat shell — the canvas answer to the DOM's `ui/bossPortrait.ts`.
 *
 * The premise that module was written under — WebP art never reaching the WeChat package — is
 * gone since the character bosses joined this package with their pictures (77ab76c), so the
 * 图鉴 Boss rows and the companions' cast cut-in draw the same art here. What comes back is a
 * drawable (an `Image` or an offscreen canvas) with its pixel dims; the DOM module returns URLs
 * for `<img>`, and no `toDataURL` bridge is built — everything stays a drawable end to end.
 *
 * Same sources as the DOM module: a drawn boss lends her first stage picture; 绯樱 is laid out
 * intact onto an offscreen canvas and cropped to herself; the lattice bosses are drawn as their
 * own brick bodies. Everything renders once and is cached, so re-opening the 图鉴 costs nothing.
 */

import { BOSSES } from '../game/levels/definitions';
import { HIYOU } from '../game/hiyou';
import { drawHiyou } from '../render/boss/hiyou/draw/figure';
import { restingLook } from '../render/boss/types';
import foxStage0 from '../render/boss/fox/art/stage-0.webp';
import vesperStage0 from '../render/boss/vesper/art/stage-0.webp';
import knightStage0 from '../render/boss/knight/art/stage-0.webp';
import floreStage0 from '../render/boss/flore/art/stage-0.webp';
import ikarosStage0 from '../render/boss/ikaros/art/stage-0.webp';
import nymphStage0 from '../render/boss/nymph/art/stage-0.webp';
import astraeaStage0 from '../render/boss/astraea/art/stage-0.webp';
import chaosStage0 from '../render/boss/chaos/art/stage-0.webp';
import hiyoriStage0 from '../render/boss/hiyori/art/stage-0.webp';

/** A drawn portrait: what a 2D context can `drawImage`, and how big it natively is. */
export interface Portrait {
  source: CanvasImageSource;
  width: number;
  height: number;
}

const STAGE0: Record<string, string> = {
  fox: foxStage0,
  vesper: vesperStage0,
  knight: knightStage0,
  flore: floreStage0,
  ikaros: ikarosStage0,
  nymph: nymphStage0,
  astraea: astraeaStage0,
  chaos: chaosStage0,
  hiyori: hiyoriStage0,
};

const cache = new Map<string, Promise<Portrait | null>>();

/** The portrait for a Boss of the 图鉴 roster, by its id. Null when nothing could be drawn. */
export function loadBossPortrait(id: string): Promise<Portrait | null> {
  let pending = cache.get(id);
  if (!pending) {
    pending = render(id);
    cache.set(id, pending);
  }
  return pending;
}

/** Forgets rendered portraits — for tests; the shell keeps its cache for the session. */
export function clearPortraitCache(): void {
  cache.clear();
}

async function render(id: string): Promise<Portrait | null> {
  const stage0 = STAGE0[id];
  if (stage0) {
    try {
      const img = new Image();
      img.src = stage0;
      await img.decode();
      return { source: img, width: img.width, height: img.height };
    } catch {
      return null; // art never landed: the codex falls back to its sigil, the fight still draws
    }
  }
  if (id === 'hiyou') return renderHiyou();
  const def = BOSSES.find((one) => one.id === id);
  return def ? renderLattice(def.rows, def.color, def.coreColor) : null;
}

/** An offscreen canvas works on the browser (`document`) and the minigame runtime (`wx`). */
function makeCanvas(w: number, h: number): HTMLCanvasElement {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  const api = (globalThis as { wx?: { createCanvas(): HTMLCanvasElement } }).wx;
  const canvas = api!.createCanvas();
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** 绯樱, laid out whole on an offscreen canvas and cropped to her outline — the DOM module's
 * same recipe (its generous 2400-unit sheet exists so her wings never clip). */
function renderHiyou(): Portrait {
  const canvas = makeCanvas(2400, 2400);
  const ctx = canvas.getContext('2d')!;
  drawHiyou(ctx, {
    x: 1200,
    y: 1000,
    time: 0,
    face: 'idle',
    look: restingLook(HIYOU.parts.map((part) => part.id)),
    stage: null,
    stageMix: 1,
  });
  return cropToContent(canvas, 300, 90);
}

/** A lattice boss's own body: the arena rows as coloured bricks, on transparent ground. */
function renderLattice(rows: readonly string[], color: number, coreColor: number): Portrait {
  const cellW = 18;
  const cellH = 13;
  const gap = 3;
  const cols = rows[0]?.length ?? 12;
  const canvas = makeCanvas(cols * (cellW + gap) + gap, rows.length * (cellH + gap) + gap);
  const ctx = canvas.getContext('2d')!;
  const css = `#${color.toString(16).padStart(6, '0')}`;
  const core = `#${coreColor.toString(16).padStart(6, '0')}`;
  const round = (x: number, y: number, w: number, h: number, r: number, fill: string): void => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  rows.forEach((line, row) => {
    [...line].forEach((cell, col) => {
      if (cell === '.') return;
      // The turret wears its service green; a core its own hot colour; armour the boss's own.
      round(
        gap + col * (cellW + gap),
        gap + row * (cellH + gap),
        cellW,
        cellH,
        3,
        cell === 't' ? '#c8ff3d' : cell === '@' ? core : css,
      );
    });
  });
  return { source: canvas, width: canvas.width, height: canvas.height };
}

/** Trims fully transparent margins and, if what is left is bigger than `maxSide`, scales it down. */
function cropToContent(canvas: HTMLCanvasElement, maxSide: number, threshold = 8): Portrait {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let x0 = width;
  let y0 = height;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 <= x0 || y1 <= y0) return { source: canvas, width, height };
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const out = makeCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  out.getContext('2d')!.drawImage(canvas, x0, y0, w, h, 0, 0, out.width, out.height);
  return { source: out, width: out.width, height: out.height };
}
