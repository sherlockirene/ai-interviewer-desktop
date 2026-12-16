// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSttValidationEffects } from './useSttValidation.effects';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

describe('useSttValidationEffects', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('clears selected provider instead of silently switching on non-mac when macos provider is unavailable', async () => {
    const setSttValidationProvider = vi.fn();
    const setAvailableProviders = vi.fn();
    const clearCapabilitySelection = vi.fn();
    const setSttLastValidatedAt = vi.fn();
    const setSttValidationState = vi.fn();
    const upsertCapabilityBinding = vi.fn();

    const HookHost = () => {
      useSttValidationEffects({
        isMacPlatform: false,
        sttProvider: 'macos',
        sttAvailableProviders: ['macos', 'openai'],
        capabilityBindingsById: {},
        runtimeSttServiceKeys: [
          'local-sherpa-onnx:streaming-zipformer-zh-int8',
        ],
        sttLastValidatedAt: {
          macos: null,
          openai: null,
          'tencent-asr': null,
          'local-sherpa-onnx': null,
          'aliyun-stt-mock': null,
        },
        setSttValidationProvider,
        setAvailableProviders,
        clearCapabilitySelection,
        setSttLastValidatedAt,
        setSttValidationState,
        upsertCapabilityBinding,
      });
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    expect(setAvailableProviders).toHaveBeenCalledWith([
      'openai',
      'local-sherpa-onnx',
    ]);
    expect(upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'stt',
        providerId: 'local-sherpa-onnx',
        serviceId: 'streaming-zipformer-zh-int8',
        source: 'local',
        validation: 'valid',
      })
    );
    expect(clearCapabilitySelection).toHaveBeenCalledOnce();
  });
});
