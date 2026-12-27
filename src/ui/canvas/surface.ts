/**
 * The drawing surface the canvas UI paints on.
 *
 * A tiny immediate-mode interface (boxes, clipped groups, positioned text) so the widget tree
 * stays independent of where it renders. Production renders into an offscreen 2D canvas — on
 * WeChat that canvas is later uploaded into the WebGL frame as a texture; tests pass any object
 * with the same methods.
 *
 * All coordinates are CSS px of the surface's logical space; the implementation owns device
 * scaling (`ctx.scale(dpr, dpr)` in production).
 */

export interface BoxStyle {
  /** Fill colour (`rgba()` string); omitted for no fill. */
  fill?: string;
  /** Stroke colour; omitted for no stroke. */
  stroke?: string;
  strokeW?: number;
  radius?: number;
  /** Cuts the top-right corner by this many px (the menu's chamfered entries); beats `radius`. */
  chamfer?: number;
  /**
   * The DOM `.btn`'s clip-path: the top-left and bottom-right corners cut by this many px. Takes
   * precedence over `chamfer` and `radius`.
   */
  bevel?: number;
  /**
   * Which corner pair {@link bevel} cuts: the `.btn`'s top-left and bottom-right (the default), or
   * the `.dialog` clip-path's top-right and bottom-left.
   */
  cuts?: 'tl-br' | 'tr-bl';
  /** Gradient stops [from, to] that replace the flat fill; the direction and split come from the next two. */
  gradient?: [string, string];
  /** The gradient's CSS angle in degrees (0 = upwards, clockwise); the default is the `.card`'s 165deg. */
  gradientDeg?: number;
  /** Where along its line the `to` stop lands (0..1); the default is the `.card`'s 56%. */
  gradientStop?: number;
  /**
   * Soft outer glow in this colour around the box (the cards' rarity light, a primary button's
   * accent). The DOM writes these as `blur spread`; {@link glowBlur} and {@link glowInset} carry
   * the same two numbers.
   */
  glow?: string;
  /** The glow's blur radius in px (a CSS blur radius reads the same here); the default suits a chip. */
  glowBlur?: number;
  /** The glow shape shrinks by this many px before it blurs (the CSS spread, as a negative number). */
  glowInset?: number;
  /** A 3px bar in this colour down the left edge, past the corner (the shop's tinted rows). */
  bar?: string;
  /** A 3px bar in this colour along the top edge, past the corner (a draft card's tracked mark). */
  topBar?: string;
  /**
   * A full rounding — the DOM `border-radius: 999px` pill (the menu badge, the version link).
   * Drawn with arcs rather than `roundRect`, which several mini-game runtimes lack.
   */
  pill?: boolean;
  /**
   * A dashed stroke in this on/off length (the DOM `border: 1px dashed`); unset draws it solid.
   */
  dash?: number;
}

export interface TextStyle {
  size: number;
  color: string;
  /** 'left' x is the left edge, 'center' the middle, 'right' the right edge. */
  align?: 'left' | 'center' | 'right';
  alpha?: number;
  /** CSS font-weight digits as a string, e.g. '700'. */
  weight?: string;
  /** Extra px between characters (the logo's wide tracking); drawn char by char. */
  spacing?: number;
  /** Soft glow behind the glyphs (colour); the logo hero's neon look. */
  glow?: string;
  /** Radius of that glow in px; the default suits a caption, the hero wants a wide halo. */
  glowBlur?: number;
  /** Vertical gradient [top, mid, bottom] that replaces the flat colour (the logo hero). */
  gradient?: [string, string, string];
  /**
   * Height of the gradient's span in px (the DOM clips a `background-clip: text` gradient to the
   * line box, which for the hero is shorter than the glyphs' em); defaults to `size * 1.05`.
   */
  gradientSpan?: number;
}

/** A polyline (a check mark, a chevron): round caps and joins. */
export interface StrokeStyle {
  color: string;
  /** Line width in CSS px. */
  width: number;
}

/** A rotated square (the DOM `.crystal::before`): its diagonal spans `size` px before the turn. */
export interface DiamondStyle {
  fill: string;
  stroke?: string;
  strokeW?: number;
  /** Glow colour around the stone. */
  glow?: string;
  glowBlur?: number;
}

export interface Surface {
  /** Logical size of the surface in CSS px. */
  readonly width: number;
  readonly height: number;
  /** Fills the whole surface (call once per frame before drawing). */
  clear(color: string): void;
  /**
   * Clears to fully transparent, for a surface composited over a rendered scene (the menu's
   * veil and widgets over the attract-mode demo). Optional: a double without it simply keeps
   * whatever it had, which no tree inspection can tell.
   */
  erase?(): void;
  /** One rounded rectangle. */
  box(x: number, y: number, w: number, h: number, style: BoxStyle): void;
  /**
   * Draws a cached image (an offscreen sigil canvas) into the rectangle, with a drop light of
   * `blur` px around it when `glow` is given. Optional: a test double or a bare surface may skip
   * it, and a `sigil` widget then draws nothing.
   */
  image?(
    source: CanvasImageSource,
    x: number,
    y: number,
    w: number,
    h: number,
    glow?: string,
    blur?: number,
  ): void;
  /** A diamond centred at (cx, cy). Optional: a double without it draws no stone. */
  diamond?(cx: number, cy: number, size: number, style: DiamondStyle): void;
  /** A polyline through the points. Optional: a double without it draws no mark. */
  stroke?(points: [number, number][], style: StrokeStyle): void;
  /** Runs `draw` with clipping to the rectangle; state is restored afterwards. */
  clip(x: number, y: number, w: number, h: number, draw: () => void): void;
  /** Draws one line of text with its top edge at `y`. */
  text(str: string, x: number, y: number, style: TextStyle): void;
  /** Width of `str` at `size` (and `weight`, where the measurer tells them apart), in CSS px. */
  measure(str: string, size: number, weight?: string): number;
  /**
   * Multiplies everything drawn afterwards by this opacity (the DOM `opacity` on a whole
   * element); 1 restores full strength. Optional: a double without it draws solid, and the
   * callers that need it fall back to dimming the text alone.
   */
  alpha?(value: number): void;
}

/** The production surface: a Canvas 2D context with the game's font stack. */
export class CanvasSurface implements Surface {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    readonly width: number,
    readonly height: number,
    private readonly font: string,
  ) {}

  /** The opacity in force (see {@link alpha}); text styles multiply it, nothing else resets it. */
  private baseAlpha = 1;

  alpha(value: number): void {
    this.baseAlpha = value;
    this.ctx.globalAlpha = value;
  }

  clear(color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  erase(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  box(x: number, y: number, w: number, h: number, style: BoxStyle): void {
    const { ctx } = this;
    // The path at an inset: the glow traces the box shrunk by the CSS spread (a negative spread).
    const trace = (inset = 0): void => {
      ctx.beginPath();
      const bx = x + inset;
      const by = y + inset;
      const bw = Math.max(0.01, w - inset * 2);
      const bh = Math.max(0.01, h - inset * 2);
      const cut = style.chamfer ?? 0;
      if (style.pill) {
        // A stadium: two semicircles joined by straight edges (the DOM 999px radius).
        const r = Math.min(bw, bh) / 2;
        ctx.moveTo(bx + r, by);
        ctx.lineTo(bx + bw - r, by);
        ctx.arc(bx + bw - r, by + r, r, -Math.PI / 2, 0);
        ctx.lineTo(bx + bw, by + bh - r);
        ctx.arc(bx + bw - r, by + bh - r, r, 0, Math.PI / 2);
        ctx.lineTo(bx + r, by + bh);
        ctx.arc(bx + r, by + bh - r, r, Math.PI / 2, Math.PI);
        ctx.lineTo(bx, by + r);
        ctx.arc(bx + r, by + r, r, Math.PI, Math.PI * 1.5);
        ctx.closePath();
      } else if (style.bevel !== undefined && style.bevel > 0) {
        // The `.btn` clip-path: top-left and bottom-right corners cut off.
        const c = Math.min(style.bevel, bw, bh);
        if (style.cuts === 'tr-bl') {
          // The `.dialog` clip-path: top-right and bottom-left.
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + bw - c, by);
          ctx.lineTo(bx + bw, by + c);
          ctx.lineTo(bx + bw, by + bh);
          ctx.lineTo(bx + c, by + bh);
          ctx.lineTo(bx, by + bh - c);
          ctx.closePath();
        } else {
          ctx.moveTo(bx + c, by);
          ctx.lineTo(bx + bw, by);
          ctx.lineTo(bx + bw, by + bh - c);
          ctx.lineTo(bx + bw - c, by + bh);
          ctx.lineTo(bx, by + bh);
          ctx.lineTo(bx, by + c);
          ctx.closePath();
        }
      } else if (cut > 0) {
        // Chamfered top-right corner (the DOM menu's clip-path look).
        const c = Math.min(cut, bw, bh);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + bw - c, by);
        ctx.lineTo(bx + bw, by + c);
        ctx.lineTo(bx + bw, by + bh);
        ctx.lineTo(bx, by + bh);
        ctx.closePath();
      } else {
        const r = Math.max(0, Math.min(style.radius ?? 0, bw / 2, bh / 2) - inset * 0.5);
        if (r > 0 && typeof ctx.roundRect === 'function') {
          ctx.roundRect(bx, by, bw, bh, r);
        } else {
          ctx.rect(bx, by, bw, bh);
        }
      }
    };
    // The outer glow goes down first, behind the fill: a soft halo cast by the filled shape
    // (the shape itself is covered by the opaque card fill drawn after it).
    if (style.glow) {
      ctx.save();
      trace(style.glowInset ?? 0);
      ctx.shadowColor = style.glow;
      ctx.shadowBlur = style.glowBlur ?? 18;
      ctx.fillStyle = style.glow;
      ctx.globalAlpha = this.baseAlpha * 0.85;
      ctx.fill();
      ctx.restore();
    }
    trace();
    if (style.gradient) {
      // A CSS linear-gradient(angle, from, to): the line runs through the centre at the angle
      // (0 = up, clockwise) and spans |w·sin| + |h·cos|. The `.card`'s 165deg pools its tint in
      // the top-left and fades to near-black by 56% down; a `.btn`'s 100deg runs left to right.
      const angle = ((style.gradientDeg ?? 165) * Math.PI) / 180;
      const dx = Math.sin(angle);
      const dy = -Math.cos(angle);
      const reach = Math.abs(w * dx) + Math.abs(h * dy);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const grad = ctx.createLinearGradient(
        cx - (dx * reach) / 2,
        cy - (dy * reach) / 2,
        cx + (dx * reach) / 2,
        cy + (dy * reach) / 2,
      );
      grad.addColorStop(0, style.gradient[0]);
      grad.addColorStop(Math.min(1, style.gradientStop ?? 0.56), style.gradient[1]);
      ctx.fillStyle = grad;
      ctx.fill();
    } else if (style.fill) {
      ctx.fillStyle = style.fill;
      ctx.fill();
    }
    if (style.stroke) {
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = style.strokeW ?? 1;
      // A dashed border: equal on/off runs along the path (the DOM `border-style: dashed`).
      if (style.dash && typeof ctx.setLineDash === 'function') ctx.setLineDash([style.dash, style.dash]);
      ctx.stroke();
      if (style.dash && typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
    }
    if (style.bar || style.topBar) {
      // The tinted edge, clipped to the box so it follows the rounded corners.
      ctx.save();
      trace();
      ctx.clip();
      if (style.bar) {
        ctx.fillStyle = style.bar;
        ctx.fillRect(x, y, 3, h);
      }
      if (style.topBar) {
        ctx.fillStyle = style.topBar;
        ctx.fillRect(x, y, w, 3);
      }
      ctx.restore();
    }
  }

  diamond(cx: number, cy: number, size: number, style: DiamondStyle): void {
    const { ctx } = this;
    // A square of side size/√2, turned 45°: its corners sit `size/2` out from the centre.
    const r = size / 2;
    const path = (): void => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
    };
    if (style.glow) {
      ctx.save();
      path();
      ctx.shadowColor = style.glow;
      ctx.shadowBlur = style.glowBlur ?? 8;
      ctx.fillStyle = style.fill;
      ctx.fill();
      ctx.restore();
    }
    path();
    ctx.fillStyle = style.fill;
    ctx.fill();
    if (style.stroke) {
      // The stroke runs inside the stone (an inset ring in the DOM reads the same at this size).
      ctx.save();
      path();
      ctx.clip();
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = (style.strokeW ?? 1.5) * 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  stroke(points: [number, number][], style: StrokeStyle): void {
    const { ctx } = this;
    if (points.length < 2) return;
    ctx.save();
    ctx.beginPath();
    const [x0, y0] = points[0] as [number, number];
    ctx.moveTo(x0, y0);
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i] as [number, number];
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width;
    ctx.globalAlpha = this.baseAlpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  image(
    source: CanvasImageSource,
    x: number,
    y: number,
    w: number,
    h: number,
    glow?: string,
    blur = 16,
  ): void {
    const { ctx } = this;
    ctx.globalAlpha = this.baseAlpha;
    if (glow) {
      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = blur;
      ctx.drawImage(source, x, y, w, h);
      ctx.restore();
    }
    ctx.drawImage(source, x, y, w, h);
  }

  clip(x: number, y: number, w: number, h: number, draw: () => void): void {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    draw();
    ctx.restore();
  }

  text(str: string, x: number, y: number, style: TextStyle): void {
    const { ctx } = this;
    ctx.font = `${style.weight ?? '400'} ${style.size}px ${this.font}`;
    ctx.textAlign = style.align ?? 'left';
    ctx.textBaseline = 'top';
    ctx.globalAlpha = this.baseAlpha * (style.alpha ?? 1);
    let fillStyle: string | CanvasGradient = style.color;
    if (style.gradient) {
      // Vertical gradient across the line box; the stops ride the text's own line height.
      const grad = ctx.createLinearGradient(x, y, x, y + (style.gradientSpan ?? style.size * 1.05));
      grad.addColorStop(0, style.gradient[0]);
      grad.addColorStop(0.72, style.gradient[1]);
      grad.addColorStop(1, style.gradient[2]);
      fillStyle = grad;
    }
    const spacing = style.spacing ?? 0;
    if (spacing > 0) {
      // Per-character tracking (the ctx font above already carries the weight). A centered run
      // is laid out from its total advance so the anchor stays the block's centre.
      const chars = Array.from(str);
      const width =
        chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) +
        spacing * Math.max(0, chars.length - 1);
      let cursor = style.align === 'center' ? x - width / 2 : style.align === 'right' ? x - width : x;
      const savedAlign = ctx.textAlign;
      ctx.textAlign = 'left';
      for (const ch of chars) {
        this.glowText(ch, cursor, y, fillStyle, style.glow, style.glowBlur);
        cursor += ctx.measureText(ch).width + spacing;
      }
      ctx.textAlign = savedAlign;
    } else {
      this.glowText(str, x, y, fillStyle, style.glow, style.glowBlur);
    }
    ctx.globalAlpha = this.baseAlpha;
  }

  measure(str: string, size: number, weight = '400'): number {
    // Most callers leave the weight at 400: one font per size keeps the context's cache small.
    // Rich text asks with its run's weight, since a bold run really is wider.
    this.ctx.font = `${weight} ${size}px ${this.font}`;
    return this.ctx.measureText(str).width;
  }

  /** Fills one glyph/run with the style's colour — or its gradient, prepared by {@link text}. */
  private glowText(
    ch: string,
    x: number,
    y: number,
    fill: string | CanvasGradient,
    glow?: string,
    blur = 12,
  ): void {
    const { ctx } = this;
    if (glow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = blur;
    }
    ctx.fillStyle = fill;
    ctx.fillText(ch, x, y);
    ctx.shadowBlur = 0;
  }
}
