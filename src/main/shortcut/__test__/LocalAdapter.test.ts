import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ShortcutPlatform } from 'shared/shortcut/types';
import { ShortcutResolver } from '../ShortcutResolver';

type ElectronEvent = { preventDefault: ReturnType<typeof vi.fn> };

type InputEvent = {
  type: 'keyDown' | 'keyUp' | 'char';
  key: string;
  code: string;
  modifiers: string[];
  isComposing?: boolean;
};

const resolverMock = {
  platform: 'darwin',
  resolve: vi.fn((acc: string) => {
    const parts = acc.split('+');
    const key = parts[parts.length - 1];
    const modifiers = parts.slice(0, -1);
    return { accelerator: acc, modifiers, key };
  }),
  validate: vi.fn<(accelerator: string) => { valid: boolean; error?: string }>(),
  parse: vi.fn(),
};

let beforeInputCallback: (event: ElectronEvent, input: InputEvent) => void;

const webContentsMock = {
  on: vi.fn((event: string, cb: (event: ElectronEvent, input: InputEvent) => void) => {
    if (event === 'before-input-event') {
      beforeInputCallback = cb;
    }
  }),
  removeAllListeners: vi.fn(),
};

vi.mock('lib/logger', () => ({
  createAppLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

const { LocalAdapter } = await import('../LocalAdapter');

describe('LocalAdapter', () => {
  it('中文标点使用基础按键，与录制组合一致', () => {
    const adapter = new LocalAdapter(webContentsMock as unknown as import('electron').WebContents, new ShortcutResolver('darwin'), 'darwin');
    const handler = vi.fn(() => true);
    adapter.attach(handler);
    beforeInputCallback({ preventDefault: vi.fn() }, { type: 'keyDown', key: '！', code: 'Digit1', modifiers: ['control', 'shift'] });
    expect(handler).toHaveBeenCalledWith({ accelerator: 'Ctrl+Shift+1', key: '1', modifiers: ['Ctrl', 'Shift'], scope: 'local' });
  });
  it('输入法组合中不触发操作，也不阻止正常输入', () => {
    const adapter = new LocalAdapter(webContentsMock as unknown as import('electron').WebContents, new ShortcutResolver('darwin'), 'darwin');
    const handler = vi.fn(() => true);
    const event = { preventDefault: vi.fn() };
    adapter.attach(handler);
    beforeInputCallback(event, { type: 'keyDown', key: 'Process', code: 'KeyK', modifiers: ['cmd'], isComposing: true });
    expect(handler).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
  let adapter: InstanceType<typeof LocalAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    beforeInputCallback = () => {};
    adapter = new LocalAdapter(
      webContentsMock as unknown as import('electron').WebContents,
      resolverMock as unknown as import('../ShortcutResolver').ShortcutResolver,
      'darwin' as ShortcutPlatform,
    );
  });

  it('attaches before-input-event listener', () => {
    adapter.attach(vi.fn());
    expect(webContentsMock.on).toHaveBeenCalledWith('before-input-event', expect.any(Function));
  });

  it('calls handler with normalized combo on keyDown and prevents default when handler returns true', () => {
    const handler = vi.fn(() => true);
    resolverMock.validate.mockReturnValue({ valid: true });
    resolverMock.resolve.mockReturnValue({ accelerator: 'Cmd+K', modifiers: ['Cmd'], key: 'K' });

    adapter.attach(handler);
    const event = { preventDefault: vi.fn() };
    beforeInputCallback(event, { type: 'keyDown', key: 'K', code: 'KeyK', modifiers: ['cmd'] });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({
      accelerator: 'Cmd+K',
      key: 'K',
      modifiers: ['Cmd'],
      scope: 'local',
    });
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('does not prevent default when handler returns false', () => {
    const handler = vi.fn(() => false);
    resolverMock.validate.mockReturnValue({ valid: true });
    resolverMock.resolve.mockReturnValue({ accelerator: 'Cmd+K', modifiers: ['Cmd'], key: 'K' });

    adapter.attach(handler);
    const event = { preventDefault: vi.fn() };
    beforeInputCallback(event, { type: 'keyDown', key: 'K', code: 'KeyK', modifiers: ['cmd'] });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({
      accelerator: 'Cmd+K',
      key: 'K',
      modifiers: ['Cmd'],
      scope: 'local',
    });
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('ignores non-keyDown events without preventDefault', () => {
    const handler = vi.fn();

    adapter.attach(handler);
    const event = { preventDefault: vi.fn() };
    beforeInputCallback(event, { type: 'keyUp', key: 'K', code: 'KeyK', modifiers: [] });

    expect(handler).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('ignores invalid accelerator without preventDefault', () => {
    const handler = vi.fn();
    resolverMock.validate.mockReturnValue({ valid: false, error: 'Invalid' });

    adapter.attach(handler);
    const event = { preventDefault: vi.fn() };
    beforeInputCallback(event, { type: 'keyDown', key: '', code: 'KeyK', modifiers: [] });

    expect(handler).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('maps modifiers correctly and prevents default when handler returns true', () => {
    const handler = vi.fn(() => true);
    resolverMock.validate.mockReturnValue({ valid: true });
    resolverMock.resolve.mockReturnValue({ accelerator: 'Cmd+Ctrl+Alt+Shift+S', modifiers: ['Cmd', 'Ctrl', 'Alt', 'Shift'], key: 'S' });

    adapter.attach(handler);
    const event = { preventDefault: vi.fn() };
    beforeInputCallback(event, { type: 'keyDown', key: 'S', code: 'KeyS', modifiers: ['cmd', 'ctrl', 'alt', 'shift'] });

    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        modifiers: ['Cmd', 'Ctrl', 'Alt', 'Shift'],
      }),
    );
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('detach removes listeners and prevents re-attach', () => {
    const handler = vi.fn();

    adapter.attach(handler);
    adapter.detach();

    expect(webContentsMock.removeAllListeners).toHaveBeenCalledWith('before-input-event');
  });

  describe('reload shortcut blocking', () => {
    it('calls preventDefault for Cmd+R (reload) regardless of whether matched', () => {
      const handler = vi.fn(() => false);
      adapter.attach(handler);
      const event = { preventDefault: vi.fn() };
      beforeInputCallback(event, { type: 'keyDown', key: 'r', code: 'KeyR', modifiers: ['cmd'] });
      expect(event.preventDefault).toHaveBeenCalled();
    });

    it('calls preventDefault for Cmd+Shift+R (hard reload) regardless of whether matched', () => {
      const handler = vi.fn(() => false);
      adapter.attach(handler);
      const event = { preventDefault: vi.fn() };
      beforeInputCallback(event, { type: 'keyDown', key: 'r', code: 'KeyR', modifiers: ['cmd', 'shift'] });
      expect(event.preventDefault).toHaveBeenCalled();
    });

    it('calls preventDefault for Ctrl+R', () => {
      const handler = vi.fn(() => false);
      adapter.attach(handler);
      const event = { preventDefault: vi.fn() };
      beforeInputCallback(event, { type: 'keyDown', key: 'r', code: 'KeyR', modifiers: ['ctrl'] });
      expect(event.preventDefault).toHaveBeenCalled();
    });

    it('calls preventDefault for F5', () => {
      const handler = vi.fn(() => false);
      adapter.attach(handler);
      const event = { preventDefault: vi.fn() };
      beforeInputCallback(event, { type: 'keyDown', key: 'F5', code: 'F5', modifiers: [] });
      expect(event.preventDefault).toHaveBeenCalled();
    });

    it('still allows the reload combo to flow through to handler for shortcut matching', () => {
      resolverMock.validate.mockReturnValue({ valid: true });
      resolverMock.resolve.mockReturnValue({ accelerator: 'Cmd+R', modifiers: ['Cmd'], key: 'R' });

      const handler = vi.fn(() => true);
      adapter.attach(handler);
      const event = { preventDefault: vi.fn() };
      beforeInputCallback(event, { type: 'keyDown', key: 'R', code: 'KeyR', modifiers: ['cmd'] });

      expect(event.preventDefault).toHaveBeenCalled();
      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith({
        accelerator: 'Cmd+R',
        key: 'R',
        modifiers: ['Cmd'],
        scope: 'local',
      });
    });
  });
});
