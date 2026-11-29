/**
 * The runtime's `Image`, for code written against the DOM one.
 *
 * The character bosses' art loaders (`render/boss` over `art.ts`, through `loadStagePictures`)
 * fetch their pictures with `new Image()`, `image.src = url` and `image.decode()`. The mini-game
 * runtime has no `Image` constructor — `wx.createImage()` hands back an image with
 * `src`/`onload`/`onerror` but no `decode()` — so this shim wraps one and answers the same calls.
 * It is installed once at boot, before any run can start (art is only fetched when a boss is
 * registered for a fight).
 *
 * The URL a picture carries is the bundler's relative `assets/<file>.webp` (see
 * `vite.wechat.config.ts`); the runtime resolves it against the package root. In the browser
 * harness `Image` already exists, so the shim stands down.
 */

interface WxImage {
  src: string;
  width: number;
  height: number;
  onload: (() => void) | null;
  onerror: (() => void) | null;
}

/** True once the shim has been installed (or the native Image was found sufficient). */
let installed = false;

export function ensureImageShim(): void {
  if (installed) return;
  installed = true;
  const globalScope = globalThis as { Image?: unknown; wx?: { createImage?: () => WxImage } };
  if (typeof globalScope.Image === 'function') return; // the harness / a future runtime: native is fine
  const wxScope = (globalScope as { wx?: { createImage?: () => WxImage } }).wx;
  const createImage = wxScope?.createImage;
  if (typeof createImage !== 'function') return; // nothing to wrap: art fails to load, bosses degrade silently
  // A typed alias: the shim's constructor calls it from another closure, where the narrowing above is lost.
  const makeImage: () => WxImage = createImage;
  class ShimImage {
    src = '';
    readonly inner: WxImage;
    constructor() {
      this.inner = makeImage();
    }
    get width(): number {
      return this.inner.width;
    }
    get height(): number {
      return this.inner.height;
    }
    /** `decode()` the DOM way: resolved once the pixels are in, rejected if they never come. */
    decode(): Promise<void> {
      return new Promise((resolve, reject) => {
        this.inner.onload = () => resolve();
        this.inner.onerror = () => reject(new Error(`image failed: ${this.src}`));
        this.inner.src = this.src;
      });
    }
  }
  globalScope.Image = ShimImage as unknown;
}
