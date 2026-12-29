import { decodeSave } from '../core/savecodec';
import { XhsChannel, type RankApi } from './channel';

type Launch = { miniToolEnv?: { buildVersion?: unknown } };
type Rect = { width: number; height: number; bottom: number };
type WindowInfo = {
  safeArea?: { top: number; bottom: number; left: number; right: number };
  windowHeight: number;
  windowWidth: number;
  menuButtons?: Partial<Record<'capsule' | 'share' | 'back' | 'me', Rect | null>>;
};
type Result = { errMsg: string };
interface MiniTool extends RankApi {
  getLaunchOptions(): Promise<Launch>;
  getStorage(options: { key: string }): Promise<{ data: string | null }>;
  setStorage(options: { key: string; data: string }): Promise<Result>;
  removeStorage(options: { key: string }): Promise<Result>;
  getWindowInfo(): Promise<WindowInfo>;
}

export function clientVersion(launch?: Launch): number {
  const build = launch?.miniToolEnv?.buildVersion;
  if (typeof build !== 'string' && typeof build !== 'number') return 0;
  return /^[1-9]\d{6,}$/.test(String(build)) && Number.isSafeInteger(Number(build))
    ? Math.floor(Number(build) / 1000)
    : 0;
}

async function timed<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('MiniTool timeout')), 2000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// Keep the game's synchronous storage contract. Only enable persistence after a complete,
// validated read. A late response after a timeout cannot overwrite an in-progress session.
export class MiniToolStorage {
  private values = new Map<string, string>();
  private api?: Partial<MiniTool>;
  private queue = Promise.resolve();
  private failed = false;
  onFailure?: () => void;

  async open(api: Partial<MiniTool> | undefined, keys: string[]): Promise<boolean> {
    if (
      typeof api?.getStorage !== 'function' ||
      typeof api.setStorage !== 'function' ||
      typeof api.removeStorage !== 'function'
    )
      return false;
    try {
      const initial = new Map<string, string>();
      await timed(
        Promise.all(
          keys.map(async (key) => {
            const { data } = await api.getStorage!({ key });
            if (data === null || data === '') return;
            const blob: unknown = JSON.parse(data);
            if (typeof blob !== 'string') throw new Error('Invalid storage value');
            const decoded = decodeSave(blob);
            if (!decoded || !JSON.parse(decoded)?.version) throw new Error('Invalid game data');
            initial.set(key, blob);
          }),
        ),
      );
      this.values = initial;
      this.api = api;
      return true;
    } catch {
      return false;
    }
  }

  read(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  write(key: string, value: string | null): Promise<void> {
    if (value === null && !this.values.has(key)) return this.queue;
    if (value === null) this.values.delete(key);
    else this.values.set(key, value);
    const api = this.api;
    if (!api) return this.queue;
    this.queue = this.queue
      .then(async () => {
        if (this.failed) return;
        const result =
          value === null
            ? await timed(api.removeStorage!({ key }))
            : await timed(api.setStorage!({ key, data: JSON.stringify(value) }));
        if (result.errMsg !== (value === null ? 'removeStorage:ok' : 'setStorage:ok')) {
          throw new Error('Storage not confirmed');
        }
      })
      .catch(() => {
        // A timed-out operation may still complete. Do not race it with another write.
        this.failed = true;
        this.onFailure?.();
      });
    return this.queue;
  }
}

export const xhsStorage = /* @__PURE__ */ new MiniToolStorage();
let api: Partial<MiniTool> | undefined;
let version = 0;

export function insets(info: WindowInfo, version: number) {
  const { safeArea, windowHeight, windowWidth, menuButtons: buttons } = info;
  const visible = (rect?: Rect | null) => (rect && rect.width > 0 && rect.height > 0 ? rect.bottom : 0);
  const capsule = version >= 9550 ? visible(buttons?.capsule) : 0;
  const controls = capsule || Math.max(visible(buttons?.back), visible(buttons?.me), visible(buttons?.share));
  return {
    top: Math.max(controls, safeArea?.top ?? 0) + 4,
    bottom: safeArea ? windowHeight - safeArea.bottom : 0,
    left: safeArea?.left ?? 0,
    right: safeArea ? windowWidth - safeArea.right : 0,
  };
}

function watchWindow(): void {
  let revision = 0;
  const refresh = async () => {
    const id = ++revision;
    try {
      const info = await timed(api!.getWindowInfo!());
      if (id !== revision || !(info.windowHeight > 0 && info.windowWidth > 0)) return;
      for (const [side, value] of Object.entries(insets(info, version))) {
        if (Number.isFinite(value) && value >= 0)
          document.documentElement.style.setProperty('--host-' + side, Math.ceil(value) + 'px');
      }
    } catch {
      // CSS keeps a safe margin when the host cannot measure its buttons.
    }
  };
  void refresh();
  window.addEventListener('resize', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refresh();
  });
}

export async function prepareMiniTool(keys: string[]): Promise<boolean> {
  const xhs = (window as Window & { xhs?: { launchOptions?: Launch; miniTool?: Partial<MiniTool> } }).xhs;
  api = xhs?.miniTool;
  version = clientVersion(xhs?.launchOptions);
  if (!version && typeof api?.getLaunchOptions === 'function') {
    try {
      version = clientVersion(await timed(api.getLaunchOptions()));
    } catch {
      return false;
    }
  }
  if (version >= 9490 && typeof api?.getWindowInfo === 'function') watchWindow();
  return version >= 9460 && xhsStorage.open(api, keys);
}

export function createXhsChannel(): XhsChannel | null {
  if (
    version < 9510 ||
    typeof api?.submitScore !== 'function' ||
    typeof api.getRankList !== 'function' ||
    typeof api.getMyRank !== 'function'
  )
    return null;
  return new XhsChannel(api as RankApi);
}
