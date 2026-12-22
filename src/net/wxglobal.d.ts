/**
 * The WeChat mini-game runtime, as this game touches it.
 *
 * `__WECHAT__` is the compile-time switch injected by Vite's `define` (false in the web and Toy
 * builds, true only in the WeChat package build). Everything that talks to `wx` lives behind it,
 * so no other build ever evaluates these declarations at runtime — they exist so the WeChat slice
 * typechecks with the rest of the project.
 *
 * The `wx` global below is the minimal slice used by the game (cloud calls, sync storage, the
 * screen canvas and the touch bridge); it is declared unconditionally because ambient
 * declarations cost nothing at runtime, but nothing outside a `__WECHAT__` branch or the
 * `src/wechat/` entry may reference it.
 */

declare const __WECHAT__: boolean;

/** `wx.cloud.callFunction` result envelope. */
interface WxCloudCallResult {
  result?: unknown;
}

interface WxCloud {
  init(config?: { env?: string; traceUser?: boolean }): void;
  callFunction(request: { name: string; data?: Record<string, unknown> }): Promise<WxCloudCallResult>;
}

/** One finger in a touch event; coordinates are logical px (CSS px), same as the canvas UI's space. */
interface WxTouch {
  clientX: number;
  clientY: number;
}

interface WxTouchEvent {
  touches: WxTouch[];
  /** Fingers involved in the ending of a gesture (`onTouchEnd`'s `touches` is empty). */
  changedTouches: WxTouch[];
}

interface WxSystemInfo {
  windowWidth: number;
  windowHeight: number;
  pixelRatio: number;
  /** 刘海/状态栏高度（px，无刘海为 0）— the shell's top inset reads it. */
  safeArea?: { top?: number };
}

/** The system keyboard's input events; the rename flow reads the value on confirm. */
interface WxKeyboardInput {
  value: string;
  cursor?: number;
}

/**
 * `wx.createPageManager`'s page handle: loads a built-in page by its `openlink`, then shows it
 * over the game. The links come from the MP console — the game club's, from 游戏圈-基础设置.
 */
interface WxPageManager {
  load(options: { openlink?: string }): Promise<unknown>;
  show(options?: Record<string, unknown>): Promise<unknown>;
  /** Fires when the user closes the page; the manager should be destroyed after it. */
  onClose?(callback: () => void): void;
  destroy(): void;
}

interface WxMinGame {
  /** Absent when the base library or the project has no cloud support. */
  cloud?: WxCloud;
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: string): void;
  removeStorageSync(key: string): void;
  /**
   * Creates a canvas. The **first** call returns the on-screen canvas; every later call returns an
   * offscreen one. Typed as HTMLCanvasElement because the mini-game canvas mirrors that API
   * surface (getContext, width, height) — it is not a DOM node.
   */
  createCanvas(): HTMLCanvasElement;
  getSystemInfoSync(): WxSystemInfo;
  onTouchStart(callback: (event: WxTouchEvent) => void): void;
  onTouchMove(callback: (event: WxTouchEvent) => void): void;
  onTouchEnd(callback: (event: WxTouchEvent) => void): void;
  /** The system keyboard (the minigame's only text input); the leaderboard rename rides it. */
  showKeyboard(options?: { defaultValue?: string; maxLength?: number; multiple?: boolean }): void;
  hideKeyboard(): void;
  onKeyboardInput(callback: (res: WxKeyboardInput) => void): void;
  offKeyboardInput(callback?: (res: WxKeyboardInput) => void): void;
  /** 按下确认键 — the rename submits here, then hides the keyboard. */
  onKeyboardConfirm(callback: (res: WxKeyboardInput) => void): void;
  offKeyboardConfirm(callback?: (res: WxKeyboardInput) => void): void;
  /** The keyboard closed for any reason; the rename listener detaches here. */
  onKeyboardComplete(callback: (res: WxKeyboardInput) => void): void;
  offKeyboardComplete(callback?: (res: WxKeyboardInput) => void): void;
  /** The minigame's WebAudio shim (base library 2.19+); the audio engine probes for it. */
  createWebAudioContext?(): AudioContext;
  /** Copies text to the system clipboard (base library 6.7.3+); the results diagnostics use it. */
  setClipboardData?(options: { data: string; success?: () => void; fail?: (res: unknown) => void }): void;
  /** App foreground/background transitions — the minigame's visibilitychange. */
  onShow?(callback: () => void): void;
  onHide?(callback: () => void): void;
  /**
   * Opens WeChat's built-in pages (the game club) by an MP-console `openlink`; passing one needs
   * base library 2.30.3+. Absent on older clients and the browser harness — probe before use.
   */
  createPageManager?(options?: Record<string, unknown>): WxPageManager;
}

declare const wx: WxMinGame;
