/**
 * The tutorial's illustrations for the WeChat shell. The DOM deck inlines hand-authored SVG
 * (`ui/tutorialArt.ts`); a mini-game canvas has no SVG loader, so the same markup is read back
 * here — the scenes are drawn from a handful of primitives — and painted once onto an offscreen
 * canvas, which the widget tree draws the way it draws a portrait. The markup stays the single
 * source: a scene changed on the web changes here with it.
 *
 * Where no canvas can be made (a test run without the runtime) the result is null and the deck
 * simply goes without its picture.
 */

import { TUTORIAL_ART } from '../ui/tutorialArt';
import type { Portrait } from './portrait';

/** Oversampling: the scene is drawn three times its CSS size and scaled down by the draw. */
const SCALE = 3;
const cache = new Map<string, Portrait | null>();

/** The illustration `name` of the tutorial deck, or null when it cannot be painted here. */
export function tutorialArt(name: string): Portrait | null {
  const done = cache.get(name);
  if (done !== undefined) return done;
  const made = paint(name);
  cache.set(name, made);
  return made;
}

/** Forgets painted scenes — for tests. */
export function clearTutorialArtCache(): void {
  cache.clear();
}

type Attrs = Record<string, string>;

const NUMBER = /-?\d+(?:\.\d+)?/g;

function numbers(text: string | undefined): number[] {
  return (text ?? '').match(NUMBER)?.map(Number) ?? [];
}

/** A fill or stroke value as canvas takes it: `rgba(...)`, `#rgb`, `#rrggbb` — or `none`. */
function paintOf(text: string | undefined, fallback: string): string {
  return text === undefined ? fallback : text === 'none' ? '' : text;
}

function paint(name: string): Portrait | null {
  const svg = TUTORIAL_ART[name];
  const api = (globalThis as { wx?: { createCanvas(): HTMLCanvasElement } }).wx;
  if (svg === undefined || api === undefined) return null;
  const canvas = api.createCanvas();
  const ctx = canvas.getContext('2d');
  if (ctx === null) return null;

  const box = numbers(/viewBox="([^"]*)"/.exec(svg)?.[1]);
  const width = (box[2] as number) || 360;
  const height = (box[3] as number) || 112;
  canvas.width = Math.round(width * SCALE);
  canvas.height = Math.round(height * SCALE);
  ctx.scale(SCALE, SCALE);

  const rounded = (x: number, y: number, w: number, h: number, r: number): void => {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arc(x + w - radius, y + radius, radius, -Math.PI / 2, 0);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arc(x + w - radius, y + h - radius, radius, 0, Math.PI / 2);
    ctx.lineTo(x + radius, y + h);
    ctx.arc(x + radius, y + h - radius, radius, Math.PI / 2, Math.PI);
    ctx.lineTo(x, y + radius);
    ctx.arc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5);
    ctx.closePath();
  };

  const elements = /<(rect|circle|ellipse|line|path|polygon|text)\b([^>]*)\/?>/g;
  for (let hit = elements.exec(svg); hit !== null; hit = elements.exec(svg)) {
    const kind = hit[1] as string;
    const attrs: Attrs = {};
    for (const pair of (hit[2] as string).matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g))
      attrs[pair[1] as string] = pair[2] as string;
    ctx.save();
    if (attrs.opacity !== undefined) ctx.globalAlpha = Number(attrs.opacity);
    const turn = /rotate\(([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\)/.exec(attrs.transform ?? '');
    if (turn !== null) {
      const angle = Number(turn[1]);
      ctx.translate(Number(turn[2]), Number(turn[3]));
      ctx.rotate((angle * Math.PI) / 180);
      ctx.translate(-Number(turn[2]), -Number(turn[3]));
    }
    const fill = paintOf(attrs.fill, '#000000');
    const stroke = paintOf(attrs.stroke, '');
    if (fill !== '') ctx.fillStyle = fill;
    if (stroke !== '') ctx.strokeStyle = stroke;
    ctx.lineWidth = Number(attrs['stroke-width'] ?? 1);
    if (attrs['stroke-linecap'] !== undefined) ctx.lineCap = attrs['stroke-linecap'] as CanvasLineCap;
    const dash = numbers(attrs['stroke-dasharray']);
    if (dash.length > 0 && typeof ctx.setLineDash === 'function') ctx.setLineDash(dash);
    const trace = (): void => {
      if (fill !== '') ctx.fill();
      if (stroke !== '') ctx.stroke();
    };
    switch (kind) {
      case 'rect': {
        const [x, y, w, h] = numbers(attrs.x ? `${attrs.x} ${attrs.y} ${attrs.width} ${attrs.height}` : '');
        rounded(x ?? 0, y ?? 0, w ?? 0, h ?? 0, Number(attrs.rx ?? 0));
        trace();
        break;
      }
      case 'circle': {
        ctx.beginPath();
        ctx.arc(Number(attrs.cx), Number(attrs.cy), Number(attrs.r), 0, Math.PI * 2);
        trace();
        break;
      }
      case 'ellipse': {
        const rx = Number(attrs.rx);
        const ry = Number(attrs.ry);
        // Concentric scaling keeps a runtime without `ellipse()` in the picture.
        ctx.save();
        ctx.translate(Number(attrs.cx), Number(attrs.cy));
        ctx.scale(1, ry / rx);
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.restore();
        trace();
        break;
      }
      case 'line': {
        ctx.beginPath();
        ctx.moveTo(Number(attrs.x1), Number(attrs.y1));
        ctx.lineTo(Number(attrs.x2), Number(attrs.y2));
        if (stroke !== '') ctx.stroke();
        break;
      }
      case 'path': {
        // Absolute M/L/H/V/Q only — every path the scenes write.
        const tokens = (attrs.d ?? '').match(/[MLHVQ]|-?\d+(?:\.\d+)?/g) ?? [];
        ctx.beginPath();
        let i = 0;
        let x = 0;
        let y = 0;
        const next = (): number => Number(tokens[i++] ?? 0);
        while (i < tokens.length) {
          const command = tokens[i++] as string;
          if (command === 'M') {
            x = next();
            y = next();
            ctx.moveTo(x, y);
          } else if (command === 'L') {
            x = next();
            y = next();
            ctx.lineTo(x, y);
          } else if (command === 'H') {
            x = next();
            ctx.lineTo(x, y);
          } else if (command === 'V') {
            y = next();
            ctx.lineTo(x, y);
          } else if (command === 'Q') {
            const cx = next();
            const cy = next();
            x = next();
            y = next();
            ctx.quadraticCurveTo(cx, cy, x, y);
          }
        }
        trace();
        break;
      }
      case 'polygon': {
        const points = numbers(attrs.points);
        ctx.beginPath();
        for (let k = 0; k + 1 < points.length; k += 2) {
          if (k === 0) ctx.moveTo(points[k] as number, points[k + 1] as number);
          else ctx.lineTo(points[k] as number, points[k + 1] as number);
        }
        ctx.closePath();
        trace();
        break;
      }
      default: {
        // `<text>`: the one label the shield scene carries — its characters run to the closing tag.
        ctx.fillStyle = fill || '#ffffff';
        ctx.font = `${attrs['font-weight'] ?? '400'} ${attrs['font-size'] ?? '12'}px sans-serif`;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(
          svg.slice(hit.index + hit[0].length).split('<')[0] ?? '',
          Number(attrs.x),
          Number(attrs.y),
        );
      }
    }
    ctx.restore();
  }
  return { source: canvas, width, height };
}
