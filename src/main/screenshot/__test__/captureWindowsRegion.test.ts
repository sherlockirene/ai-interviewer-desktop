// Windows 必须先在实时桌面框选，隐藏覆盖层后才采集一次屏幕。
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  handlers: new Map<string, Function>(),
  windows: [] as Array<{
    options: Record<string, unknown>;
    frame: object;
    hide: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  }>,
  order: [] as string[],
  getSources: vi.fn(),
  crop: vi.fn(),
}));
vi.mock('node:fs/promises', () => ({
  readFile: vi.fn().mockRejectedValue(new Error('no settings')),
}));
vi.mock('electron', () => ({
  app: { getLocale: () => 'en', getPath: () => '/not-used' },
  ipcMain: {
    handle: (key: string, handler: Function) =>
      state.handlers.set(key, handler),
  },
  desktopCapturer: {
    getSources: (...args: unknown[]) => state.getSources(...args),
  },
  screen: {
    getAllDisplays: () => [
      {
        id: 3,
        bounds: { x: 0, y: 0, width: 1280, height: 720 },
        size: { width: 1280, height: 720 },
        scaleFactor: 1.5,
      },
    ],
    getDisplayNearestPoint: () => ({ id: 3 }),
    getCursorScreenPoint: () => ({ x: 10, y: 10 }),
  },
  BrowserWindow: class {
    static getFocusedWindow = () => undefined;
    webContents = {
      id: 7,
      mainFrame: {},
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
    };
    constructor(options: Record<string, unknown>) {
      state.windows.push({
        options,
        frame: this.webContents.mainFrame,
        hide: this.hide,
        close: this.close,
      });
    }
    setAlwaysOnTop = vi.fn();
    setContentProtection = vi.fn();
    loadFile = vi.fn().mockResolvedValue(undefined);
    loadURL = vi.fn().mockResolvedValue(undefined);
    showInactive = vi.fn();
    focus = vi.fn();
    once = vi.fn();
    isDestroyed = () => false;
    hide = vi.fn(() => {
      state.order.push('hide');
    });
    close = vi.fn();
  },
}));

import { createWindowsRegionCapture } from '../captureWindowsRegion';

describe('Windows live desktop region capture', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.handlers.clear();
    state.windows.length = 0;
    state.order.length = 0;
    state.crop.mockReturnValue({
      toPNG: () => new Uint8Array([1, 2]),
      getSize: () => ({ width: 150, height: 75 }),
    });
    state.getSources.mockImplementation(async () => {
      state.order.push('capture');
      return [
        {
          display_id: '3',
          thumbnail: {
            isEmpty: () => false,
            toDataURL: () => 'data:image/png;base64,old',
            getSize: () => ({ width: 1920, height: 1080 }),
            crop: state.crop,
          },
        },
      ];
    });
  });

  it('opens a transparent selector without reading the desktop, then hides it before one capture', async () => {
    const capture = createWindowsRegionCapture();
    const result = capture();
    await vi.waitFor(() => expect(state.windows).toHaveLength(1));
    expect(state.getSources).not.toHaveBeenCalled();
    expect(state.windows[0].options).toMatchObject({
      transparent: true,
      backgroundColor: '#00000000',
    });
    const event = { sender: { id: 7 }, senderFrame: state.windows[0].frame };
    expect(
      state.handlers.get('region-capture:snapshot')!(event)
    ).not.toHaveProperty('imageDataUrl');
    await state.handlers.get('region-capture:select')!(event, {
      x: 10,
      y: 20,
      width: 100,
      height: 50,
    });
    await expect(result).resolves.toMatchObject({
      width: 150,
      height: 75,
      source: 'region',
    });
    expect(state.order).toEqual(['hide', 'capture']);
    expect(state.getSources).toHaveBeenCalledOnce();
    expect(state.crop).toHaveBeenCalledWith({
      x: 15,
      y: 30,
      width: 150,
      height: 75,
    });
    expect(state.windows[0].close).toHaveBeenCalledOnce();
  });

  it('cancels without acquiring any desktop image', async () => {
    const result = createWindowsRegionCapture()();
    const rejected = expect(result).rejects.toThrow('capture_cancelled');
    await vi.waitFor(() => expect(state.windows).toHaveLength(1));
    state.handlers.get('region-capture:cancel')!({
      sender: { id: 7 },
      senderFrame: state.windows[0].frame,
    });
    await rejected;
    expect(state.getSources).not.toHaveBeenCalled();
    expect(state.crop).not.toHaveBeenCalled();
  });

  it('closes hidden overlays after a real acquisition failure and permits another selection', async () => {
    const capture = createWindowsRegionCapture();
    state.getSources.mockRejectedValueOnce(
      new Error('capture_display_unavailable')
    );
    const result = capture();
    const rejected = expect(result).rejects.toThrow(
      'capture_display_unavailable'
    );
    await vi.waitFor(() => expect(state.windows).toHaveLength(1));
    await state.handlers.get('region-capture:select')!(
      { sender: { id: 7 }, senderFrame: state.windows[0].frame },
      { x: 10, y: 20, width: 100, height: 50 }
    );
    await rejected;
    expect(state.windows[0].close).toHaveBeenCalledOnce();
    const next = capture();
    const nextRejected = expect(next).rejects.toThrow('capture_cancelled');
    await vi.waitFor(() => expect(state.windows).toHaveLength(2));
    state.handlers.get('region-capture:cancel')!({
      sender: { id: 7 },
      senderFrame: state.windows[1].frame,
    });
    await nextRejected;
  });
});
