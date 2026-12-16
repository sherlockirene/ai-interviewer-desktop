// macOS Speech 原生模块加载路径与 ABI 契约测试。
import { describe, expect, it, vi } from 'vitest';

import { loadMacSpeechNativeBinding } from '../nativeLoader';

const createValidModule = () => ({
  nativeApiVersion: '6',
  getAuthorizationStatus: vi.fn(),
  requestAuthorization: vi.fn(),
  listInputDevices: vi.fn(),
  start: vi.fn(),
  /** 中文：新 ABI 的统一音频发送导出。 */
  sendAudio: vi.fn(),
  updateConfig: vi.fn(),
  /** 中文：新原生 ABI 必须提供发送边界水位，才能隔离跨问题事件。 */
  rotateTranscriptSegmentAtSend: vi.fn(),
  /** 中文：macOS 保存音频使用原生 URL 请求，不能退回实时流式输入。 */
  transcribeFile: vi.fn(),
  /** 中文：保存音频取消必须按稳定请求 ID 精确下传。 */
  cancelFileTranscription: vi.fn(),
  stop: vi.fn(),
  cancel: vi.fn(),
  shutdown: vi.fn(),
});

const expectUnavailable = (operation: () => unknown) => {
  try {
    operation();
  } catch (error) {
    expect(error).toMatchObject({ code: 'provider_not_configured' });
    return;
  }
  throw new Error('expected native loader to reject the module');
};

describe('loadMacSpeechNativeBinding', () => {
  it('rejects unsupported platforms without loading a file', () => {
    const requireModule = vi.fn();

    expectUnavailable(() =>
      loadMacSpeechNativeBinding({
        platform: 'win32',
        runtime: 'node',
        projectRoot: '/repo',
        exists: () => true,
        requireModule,
      })
    );
    expect(requireModule).not.toHaveBeenCalled();
  });

  it.each(['node', 'electron'] as const)(
    'loads the %s runtime cache',
    runtime => {
      const requireModule = vi.fn(() => createValidModule());

      loadMacSpeechNativeBinding({
        platform: 'darwin',
        runtime,
        projectRoot: '/repo',
        exists: () => true,
        requireModule,
      });

      expect(requireModule).toHaveBeenCalledWith(
        `/repo/native-build/${runtime}/mac-speech/macSpeechNative.node`
      );
    }
  );

  it('rejects a missing native artifact', () => {
    expectUnavailable(() =>
      loadMacSpeechNativeBinding({
        platform: 'darwin',
        runtime: 'electron',
        projectRoot: '/repo',
        exists: () => false,
        requireModule: vi.fn(),
      })
    );
  });

  it('rejects an incompatible API version', () => {
    expectUnavailable(() =>
      loadMacSpeechNativeBinding({
        platform: 'darwin',
        runtime: 'electron',
        projectRoot: '/repo',
        exists: () => true,
        requireModule: () => ({
          ...createValidModule(),
          nativeApiVersion: '2',
        }),
      })
    );
  });

  it('rejects an incomplete native export surface', () => {
    const incomplete = createValidModule() as Record<string, unknown>;
    delete incomplete.shutdown;

    expectUnavailable(() =>
      loadMacSpeechNativeBinding({
        platform: 'darwin',
        runtime: 'node',
        projectRoot: '/repo',
        exists: () => true,
        requireModule: () => incomplete,
      })
    );
  });

  it('rejects a native module without send-boundary rotation export', () => {
    const incomplete = createValidModule() as Record<string, unknown>;
    delete incomplete.rotateTranscriptSegmentAtSend;

    expectUnavailable(() =>
      loadMacSpeechNativeBinding({
        platform: 'darwin',
        runtime: 'node',
        projectRoot: '/repo',
        exists: () => true,
        requireModule: () => incomplete,
      })
    );
  });

  it('rejects a native module without saved-audio file exports', () => {
    const incomplete = createValidModule() as Record<string, unknown>;
    delete incomplete.transcribeFile;

    expectUnavailable(() =>
      loadMacSpeechNativeBinding({
        platform: 'darwin',
        runtime: 'node',
        projectRoot: '/repo',
        exists: () => true,
        requireModule: () => incomplete,
      })
    );
  });
});
