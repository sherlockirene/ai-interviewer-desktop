// Unit tests for Silero VAD asset path resolution and startup self-check.
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  resolveSileroVadAssetPaths,
  selfCheckSileroVadAssets,
} from '../assets';

describe('assets', () => {
  const originalLocation = globalThis.location;

  afterEach(() => {
    if (originalLocation) {
      Object.defineProperty(globalThis, 'location', {
        configurable: true,
        value: originalLocation,
      });
      return;
    }
    Reflect.deleteProperty(globalThis, 'location');
  });

  it('resolves http-based asset URLs from renderer location', () => {
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: {
        href: 'http://localhost:4927/',
      },
    });

    const result = resolveSileroVadAssetPaths();

    expect(result.source).toBe('location-http');
    expect(result.baseAssetPath).toBe('http://localhost:4927/vad/');
    expect(result.modelUrl).toBe(
      'http://localhost:4927/vad/silero_vad_legacy.onnx'
    );
    expect(result.onnxWASMBasePath).toBe('http://localhost:4927/vad/ort/');
  });

  it('self-check marks assets as reachable when fetch succeeds', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true } as Response);

    const result = await selfCheckSileroVadAssets(
      {
        baseAssetPath: 'http://localhost:4927/vad/',
        modelUrl: 'http://localhost:4927/vad/silero_vad_legacy.onnx',
        onnxWASMBasePath: 'http://localhost:4927/vad/ort/',
        onnxWasmUrl: 'http://localhost:4927/vad/ort/ort-wasm-simd-threaded.wasm',
        onnxMjsUrl: 'http://localhost:4927/vad/ort/ort-wasm-simd-threaded.mjs',
        source: 'location-http',
      },
      400
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.ok).toBe(true);
    expect(result.details.modelReachable).toBe(true);
    expect(result.details.wasmReachable).toBe(true);
    expect(result.details.mjsReachable).toBe(true);

    fetchMock.mockRestore();
  });

  it('resolves file-based asset URLs when preferFileProtocol is enabled', () => {
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: {
        href: 'http://localhost:4927/',
      },
    });

    const result = resolveSileroVadAssetPaths({
      preferFileProtocol: true,
    });

    expect(result.baseAssetPath.startsWith('file://')).toBe(true);
    expect(result.baseAssetPath.includes('/src/resources/public/vad/')).toBe(true);
    expect(result.onnxWASMBasePath.startsWith('file://')).toBe(true);
  });
});
