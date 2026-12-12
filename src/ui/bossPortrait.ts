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

/**
 * The Boss 图鉴's portraits: a picture per boss, as a URL an `<img>` can wear.
 *
 * The drawn bosses lend their own art — 灼华 and 薇斯珀 hand over their first stage picture, and
 * 绯樱, drawn part by part on a canvas anyway, is laid out intact onto one of these and cropped
 * to herself. The lattice bosses are drawn as their own brick bodies: the same ASCII rows the
 * arena builds, coloured by their palette. Everything is rendered once and kept, so opening the
 * 图鉴 costs nothing the second time.
 *
 * Only the DOM codex imports this — it names WebP files, which must never reach the WeChat
 * package (that codex draws its procedural sigils instead).
 */

const cache = new Map<string, string>();

/** The picture for a boss of the 图鉴 roster, by its id. */
export function bossPortraitSrc(id: string): string {
  let url = cache.get(id);
  if (url === undefined) {
    url = renderPortrait(id);
    cache.set(id, url);
  }
  return url;
}

function renderPortrait(id: string): string {
  if (id === 'fox') return foxStage0;
  if (id === 'vesper') return vesperStage0;
  if (id === 'knight') return knightStage0;
  if (id === 'flore') return floreStage0;
  if (id === 'ikaros') return ikarosStage0;
  if (id === 'nymph') return nymphStage0;
  if (id === 'astraea') return astraeaStage0;
  if (id === 'chaos') return chaosStage0;
  if (id === 'hiyori') return hiyoriStage0;
  if (id === 'hiyou') return renderHiyou();
  const def = BOSSES.find((one) => one.id === id);
  return def ? renderLattice(def.rows, def.color, def.coreColor) : '';
}

/** 绯樱, laid out whole on an offscreen canvas and cropped to her outline.
 *
 * She is drawn at the sheet's own pixel scale, which runs past two thousand units across once
 * her wings are out — so the canvas is generous and the anchor sits well inside it, and the crop
 * finds her afterwards. Whatever sticks out past the canvas would be lost, which is exactly the
 * "incomplete" portrait this generous size exists to avoid.
 */
function renderHiyou(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 2400;
  canvas.height = 2400;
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
  return cropToContent(canvas, 220, 90);
}

/** A lattice boss's own body: the arena rows as coloured bricks, on transparent ground. */
function renderLattice(rows: readonly string[], color: number, coreColor: number): string {
  const cellW = 18;
  const cellH = 13;
  const gap = 3;
  const cols = rows[0]?.length ?? 12;
  const canvas = document.createElement('canvas');
  canvas.width = cols * (cellW + gap) + gap;
  canvas.height = rows.length * (cellH + gap) + gap;
  const ctx = canvas.getContext('2d')!;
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
      const fill =
        cell === 't'
          ? '#c8ff3d'
          : cell === '@'
            ? `#${coreColor.toString(16).padStart(6, '0')}`
            : `#${color.toString(16).padStart(6, '0')}`;
      round(gap + col * (cellW + gap), gap + row * (cellH + gap), cellW, cellH, 3, fill);
    });
  });
  return canvas.toDataURL('image/png');
}

/** Trims fully transparent margins and, if what is left is bigger than `maxSide`, scales it down. */
function cropToContent(canvas: HTMLCanvasElement, maxSide: number, threshold = 8): string {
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
  if (x1 <= x0 || y1 <= y0) return canvas.toDataURL('image/png');
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(w * scale));
  out.height = Math.max(1, Math.round(h * scale));
  out.getContext('2d')!.drawImage(canvas, x0, y0, w, h, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}
