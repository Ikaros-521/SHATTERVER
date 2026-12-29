import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeSave } from '../src/core/savecodec';
import { clientVersion, insets, MiniToolStorage, prepareMiniTool } from '../src/xhs/platform';

function storage() {
  return {
    getStorage: vi.fn(async (_input: { key: string }): Promise<{ data: string | null }> => ({ data: '' })),
    setStorage: vi.fn(async (_input: { key: string; data: string }) => ({ errMsg: 'setStorage:ok' })),
    removeStorage: vi.fn(async (_input: { key: string }) => ({ errMsg: 'removeStorage:ok' })),
  };
}

const launch = (buildVersion: unknown) => ({ miniToolEnv: { buildVersion } });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Xiaohongshu MiniTool', () => {
  it('discards build sequence digits and rejects unknown versions', () => {
    expect(clientVersion(launch('9462004'))).toBe(9462);
    expect(clientVersion(launch(10000001))).toBe(10000);
    for (const bad of [null, '9.46', '9462004x', -1, {}, 9460, Number.MAX_SAFE_INTEGER + 1]) {
      expect(clientVersion(launch(bad))).toBe(0);
    }
  });

  it('checks the async launch version before opening storage', async () => {
    const miniTool = {
      ...storage(),
      getLaunchOptions: vi.fn(async () => launch(9459999)),
    };
    vi.stubGlobal('window', { xhs: { miniTool } });
    expect(await prepareMiniTool(['game'])).toBe(false);
    expect(miniTool.getStorage).not.toHaveBeenCalled();
    miniTool.getLaunchOptions.mockRejectedValueOnce(new Error('unknown'));
    expect(await prepareMiniTool(['game'])).toBe(false);
    expect(miniTool.getStorage).not.toHaveBeenCalled();
  });

  it('restores both keys before startup and serializes writes and removal', async () => {
    const sdk = storage();
    const save = encodeSave(JSON.stringify({ version: 2 }));
    sdk.getStorage
      .mockResolvedValueOnce({ data: JSON.stringify(save) })
      .mockResolvedValueOnce({ data: null });
    const cache = new MiniToolStorage();
    expect(await cache.open(sdk, ['save', 'checkpoint'])).toBe(true);
    expect(cache.read('save')).toBe(save);
    expect(cache.read('checkpoint')).toBeNull();
    let acknowledge!: () => void;
    sdk.setStorage.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          acknowledge = () => resolve({ errMsg: 'setStorage:ok' });
        }),
    );
    void cache.write('checkpoint', save);
    await Promise.resolve();
    const removed = cache.write('checkpoint', null);
    expect(cache.read('checkpoint')).toBeNull();
    expect(sdk.removeStorage).not.toHaveBeenCalled();
    acknowledge();
    await removed;
    expect(sdk.setStorage).toHaveBeenCalledWith({ key: 'checkpoint', data: JSON.stringify(save) });
    expect(sdk.removeStorage).toHaveBeenCalledWith({ key: 'checkpoint' });
  });

  it('never replaces unreadable data with fresh progress', async () => {
    for (const data of ['broken', '"invalid blob"', JSON.stringify(encodeSave('invalid'))]) {
      const sdk = storage();
      const cache = new MiniToolStorage();
      sdk.getStorage.mockResolvedValueOnce({ data });
      expect(await cache.open(sdk, ['save'])).toBe(false);
      await cache.write('save', 'session');
      expect(cache.read('save')).toBe('session');
      expect(sdk.setStorage).not.toHaveBeenCalled();
    }
  });

  it('stays playable after a timeout and ignores late responses', async () => {
    vi.useFakeTimers();
    const sdk = storage();
    sdk.getStorage.mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve({ data: '' }), 3000)),
    );
    const cache = new MiniToolStorage();
    const opened = cache.open(sdk, ['save']);
    await vi.advanceTimersByTimeAsync(2100);
    expect(await opened).toBe(false);
    await cache.write('save', 'session');
    await vi.runAllTimersAsync();
    expect(cache.read('save')).toBe('session');
    expect(sdk.setStorage).not.toHaveBeenCalled();
  });

  it('reports unconfirmed writes once and keeps subsequent progress in memory', async () => {
    const sdk = storage();
    const cache = new MiniToolStorage();
    expect(await cache.open(sdk, ['save'])).toBe(true);
    cache.onFailure = vi.fn();
    sdk.setStorage.mockResolvedValueOnce({ errMsg: 'setStorage:fail' });
    await cache.write('save', 'a');
    await cache.write('save', 'b');
    expect(sdk.setStorage).toHaveBeenCalledTimes(1);
    expect(cache.onFailure).toHaveBeenCalledTimes(1);
    expect(cache.read('save')).toBe('b');
  });

  it('uses the visible capsule or independent buttons without adding the status bar twice', () => {
    const info = {
      windowWidth: 390,
      windowHeight: 844,
      safeArea: { top: 44, bottom: 810, left: 3, right: 385 },
      menuButtons: {
        capsule: { width: 80, height: 32, bottom: 92 },
        share: { width: 32, height: 32, bottom: 80 },
      },
    };
    expect(insets(info, 9550)).toEqual({ top: 96, bottom: 34, left: 3, right: 5 });
    expect(insets(info, 9549).top).toBe(84);
    info.menuButtons.capsule.width = 0;
    expect(insets(info, 9550).top).toBe(84);
  });
});
