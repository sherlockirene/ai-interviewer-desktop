import { describe, expect, it, vi } from 'vitest';
import { buildMainQuickControlHandlers } from '../mainQuickControls';

describe('mainQuickControls', () => {
  it('does not expose legacy commit handler', () => {
    const handlers = buildMainQuickControlHandlers({
      app: undefined,
      alwaysOnTop: false,
      setOverlayOpacity: vi.fn(),
      toggleAlwaysOnTop: vi.fn(),
      handleUserAction: vi.fn(),
      isSttListening: true,
    });

    expect('onCommitStt' in handlers).toBe(false);
  });
});

