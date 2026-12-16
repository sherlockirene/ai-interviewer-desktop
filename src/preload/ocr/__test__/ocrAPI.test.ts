// Unit tests for the preload OCR API permission behavior.
import { describe, expect, it, vi } from 'vitest';

import { createOcrAPI } from '../ocrAPI';
import { createAiCapabilityRuntime } from 'preload/ai/aiCapabilityRuntime';
import type { OcrRecognitionRequest } from 'shared/ocr/types';

type OcrAPIOptions = Parameters<typeof createOcrAPI>[1];

/** 中文：测试默认从运行时装配根取得 Registry，模拟真实 preload 注入关系。 */
const createTestOcrAPI = (
  /** 中文：测试使用的全局授权能力替身。 */
  authorization: Parameters<typeof createOcrAPI>[0],
  /** 中文：测试可覆盖的 OCR API 依赖，但不能绕过 Registry 注入。 */
  dependencies: Partial<OcrAPIOptions> = {}
) =>
  createOcrAPI(authorization, {
    /** 中文：每个测试 API 实例使用独立的完整 OCR Registry。 */
    registry: createAiCapabilityRuntime().ocrProviderRegistry,
    ...dependencies,
  });

const captureScreenshot = vi.fn().mockResolvedValue({
  buffer: new Uint8Array([1, 2, 3]),
  width: 10,
  height: 10,
  format: 'image/png' as const,
});

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: vi.fn(),
  },
}));

vi.mock('../captureScreenshot', () => ({
  captureScreenshot: (...args: unknown[]) => captureScreenshot(...args),
}));

describe('createOcrAPI', () => {
  it('未注入 Provider Registry 时拒绝创建 OCR API', () => {
    expect(() =>
      createOcrAPI(
        {
          detect: vi.fn(),
          authorize: vi.fn(),
          probe: vi.fn(),
          reset: vi.fn(),
        },
        {} as never
      )
    ).toThrow('ocr_provider_registry_required');
  });

  it('通过 OCR 公共执行桥接返回领域结果，并透传冻结路由', async () => {
    const recognizeScreenshot = vi.fn().mockResolvedValue({
      text: 'recognized',
      blocks: [],
      createdAt: 1,
      source: 'region',
    });
    const request: OcrRecognitionRequest = {
      /** 中文：测试使用设置层已经冻结的本地 OCR 路由。 */
      route: {
        domain: 'ocr',
        providerId: 'local-tesseract',
        source: 'local',
        model: null,
        selectionKey: 'ocr:local-tesseract:local:',
        fallbackReason: null,
      },
      /** 中文：测试用最小截图输入。 */
      input: {
        image: new Uint8Array([1]),
        format: 'image/png',
        width: 1,
        height: 1,
        source: 'region',
      },
      /** 中文：公共请求关联键。 */
      requestKey: 'ocr-api-request-1',
    };
    const api = createTestOcrAPI(
      {
        detect: vi.fn(),
        authorize: vi.fn(),
        probe: vi.fn(),
        reset: vi.fn(),
      },
      { recognizeScreenshot }
    );

    await expect(api.recognizeScreenshot(request)).resolves.toEqual({
      text: 'recognized',
      blocks: [],
      createdAt: 1,
      source: 'region',
    });
    expect(recognizeScreenshot).toHaveBeenCalledWith({ ...request, signal: expect.any(AbortSignal) });
  });

  it('keeps local OCR capture independent from server control-plane', async () => {
    const mockAuthorization = {
      detect: vi.fn(),
      authorize: vi.fn(),
      probe: vi.fn(),
      reset: vi.fn(),
    };
    const api = createTestOcrAPI(mockAuthorization);

    expect(api).toEqual(
      expect.objectContaining({
        captureScreenshot: expect.any(Function),
      })
    );
    expect(mockAuthorization.detect).not.toHaveBeenCalled();
    expect(mockAuthorization.authorize).not.toHaveBeenCalled();
  });

  it('不再暴露没有生产调用者的独立屏幕权限查询入口', () => {
    const mockAuthorization = {
      detect: vi.fn(),
      authorize: vi.fn(),
      probe: vi.fn(),
      reset: vi.fn(),
    };
    const api = createTestOcrAPI(mockAuthorization);

    expect(api).not.toHaveProperty('getScreenPermissionStatus');
  });

  it('真实截图成功时不等待屏幕来源探针', async () => {
    const mockProbe = vi.fn().mockResolvedValue({
      screenCapture: {
        status: 'granted',
        observation: { effectiveStatus: 'available' },
      },
      resultCode: 'ok',
    });
    const mockAuthorize = vi.fn();

    const mockAuthorization = {
      detect: vi.fn(),
      authorize: mockAuthorize,
      probe: mockProbe,
      reset: vi.fn(),
    };

    const api = createTestOcrAPI(mockAuthorization);
    const result = await api.captureScreenshot();

    expect(mockProbe).not.toHaveBeenCalled();
    expect(result).toEqual({
      buffer: new Uint8Array([1, 2, 3]),
      width: 10,
      height: 10,
      format: 'image/png',
    });
  });

  it('用户点击截图时不应先等待异步来源探针', async () => {
    const mockProbe = vi
      .fn()
      .mockRejectedValue(new Error('source_capability_probe_timeout'));
    const mockAuthorization = {
      detect: vi.fn(),
      authorize: vi.fn(),
      /** 中文：模拟会抢占用户手势的旧屏幕来源探针。 */
      probe: mockProbe,
      reset: vi.fn(),
    };

    const api = createTestOcrAPI(mockAuthorization);

    await expect(api.captureScreenshot()).resolves.toEqual({
      buffer: new Uint8Array([1, 2, 3]),
      width: 10,
      height: 10,
      format: 'image/png',
    });
    expect(mockProbe).not.toHaveBeenCalled();
  });

  it('真实截图成功时不受过时的系统权限状态影响', async () => {
    // macOS may return a stale permission status even when actual capture succeeds.
    const mockProbe = vi.fn().mockResolvedValue({
      screenCapture: {
        status: 'denied',
        observation: { effectiveStatus: 'available' },
      },
      resultCode: 'needs_attention',
    });
    const mockAuthorize = vi.fn();

    // Capture succeeds despite permission status
    captureScreenshot.mockResolvedValueOnce({
      buffer: new Uint8Array([4, 5, 6]),
      width: 20,
      height: 20,
      format: 'image/png' as const,
    });

    const mockAuthorization = {
      detect: vi.fn(),
      authorize: mockAuthorize,
      probe: mockProbe,
      reset: vi.fn(),
    };

    const api = createTestOcrAPI(mockAuthorization);
    const result = await api.captureScreenshot();

    expect(mockProbe).not.toHaveBeenCalled();
    expect(captureScreenshot).toHaveBeenCalled();
    expect(mockAuthorize).not.toHaveBeenCalled(); // Should not open settings if capture succeeds
    expect(result).toEqual({
      buffer: new Uint8Array([4, 5, 6]),
      width: 20,
      height: 20,
      format: 'image/png',
    });
  });

  it('OCR 真实截图成功时不消费旧的屏幕权限快照', async () => {
    const mockProbe = vi.fn().mockResolvedValue({
      /** 中文：系统原始权限状态可能仍滞后或被 macOS 缓存影响。 */
      screenCapture: {
        status: 'denied',
        /** 中文：权限中心记录当前应用实际已经具备屏幕采集权限。 */
        permissionGranted: true,
        /** 中文：主动探针已证明 OCR 的屏幕来源实际可用。 */
        capabilityAvailable: true,
        /** 中文：能力结论对应 OCR 的屏幕来源。 */
        source: 'screen_capture',
      },
      /** 中文：兼容外层结果码不能决定实际来源能力。 */
      resultCode: 'needs_attention',
      ok: false,
    });
    const mockAuthorization = {
      detect: vi.fn(),
      authorize: vi.fn(),
      probe: mockProbe,
      reset: vi.fn(),
    };

    const api = createTestOcrAPI(mockAuthorization);

    await expect(api.captureScreenshot()).resolves.toEqual({
      buffer: new Uint8Array([1, 2, 3]),
      width: 10,
      height: 10,
      format: 'image/png',
    });
    expect(mockProbe).not.toHaveBeenCalled();
    expect(mockAuthorization.authorize).not.toHaveBeenCalled();
  });

  it('用户取消框选时返回静默结果，不探测权限或打开授权流程', async () => {
    captureScreenshot.mockRejectedValueOnce(new Error('capture_cancelled'));
    const mockAuthorization = {
      detect: vi
        .fn()
        .mockResolvedValue({ screenCapture: { status: 'denied' } }),
      authorize: vi.fn().mockResolvedValue(undefined),
      probe: vi.fn(),
      reset: vi.fn(),
    };
    const api = createTestOcrAPI(mockAuthorization);

    await expect(api.captureScreenshot()).resolves.toBeUndefined();
    expect(mockAuthorization.detect).not.toHaveBeenCalled();
    expect(mockAuthorization.authorize).not.toHaveBeenCalled();
  });

  it('OCR 不消费属于系统音频 STT 的探针结论', async () => {
    const mockProbe = vi.fn().mockResolvedValue({
      screenCapture: {
        status: 'granted',
        /** 中文：系统屏幕权限已授予，但来源身份属于另一个执行意图。 */
        permissionGranted: true,
        /** 中文：系统音频探针成功不能代表 OCR 屏幕来源可用。 */
        capabilityAvailable: true,
        /** 中文：刻意返回 STT 来源，验证 OCR 不串用能力结论。 */
        source: 'system_audio',
        recommendedAction: 'retry',
      },
      resultCode: 'ok',
      ok: true,
    });
    const mockAuthorization = {
      detect: vi.fn(),
      authorize: vi.fn(),
      probe: mockProbe,
      reset: vi.fn(),
    };

    const api = createTestOcrAPI(mockAuthorization);
    await expect(api.captureScreenshot()).resolves.toEqual({
      buffer: new Uint8Array([1, 2, 3]),
      width: 10,
      height: 10,
      format: 'image/png',
    });
    expect(mockProbe).not.toHaveBeenCalled();
    expect(mockAuthorization.authorize).not.toHaveBeenCalled();
  });

  it('throws permission_requesting when screen permission is not determined and capture fails', async () => {
    captureScreenshot.mockRejectedValueOnce(new Error('capture_failed'));
    const mockProbe = vi.fn().mockResolvedValue({
      screenCapture: {
        status: 'not_determined',
        observation: {
          effectiveStatus: 'needs_user_action',
          action: 'open_settings',
          rawStatus: 'not_determined',
          evidence: 'active_probe',
        },
      },
      resultCode: 'needs_attention',
    });
    const mockAuthorize = vi.fn().mockResolvedValue({
      screenCapture: { status: 'not_determined' },
      resultCode: 'authorization_incomplete',
    });

    const mockAuthorization = {
      detect: vi.fn().mockResolvedValue({
        screenCapture: { status: 'not_determined' },
      }),
      authorize: mockAuthorize,
      probe: mockProbe,
      reset: vi.fn(),
    };

    const api = createTestOcrAPI(mockAuthorization);

    await expect(api.captureScreenshot()).rejects.toThrow(
      'permission_requesting'
    );
    expect(mockAuthorize).toHaveBeenCalledWith({ lane: 'screen_capture' });
  });

  it('throws permission_requesting when permission is denied and capture fails', async () => {
    captureScreenshot.mockRejectedValueOnce(new Error('capture_failed'));
    const mockProbe = vi.fn().mockResolvedValue({
      screenCapture: {
        status: 'denied',
        observation: {
          effectiveStatus: 'needs_user_action',
          action: 'open_settings',
          rawStatus: 'denied',
          evidence: 'active_probe',
        },
      },
      resultCode: 'needs_attention',
    });
    const mockAuthorize = vi.fn().mockResolvedValue({
      screenCapture: { status: 'denied' },
      resultCode: 'authorization_incomplete',
    });

    const mockAuthorization = {
      detect: vi.fn().mockResolvedValue({
        screenCapture: { status: 'denied' },
      }),
      authorize: mockAuthorize,
      probe: mockProbe,
      reset: vi.fn(),
    };

    const api = createTestOcrAPI(mockAuthorization);

    await expect(api.captureScreenshot()).rejects.toThrow(
      'permission_requesting'
    );
    expect(mockAuthorize).toHaveBeenCalledWith({ lane: 'screen_capture' });
  });

  it('throws permission_unavailable when authorization API is unavailable', async () => {
    // @ts-expect-error - testing undefined authorization handling
    const api = createTestOcrAPI(undefined);

    await expect(api.captureScreenshot()).rejects.toThrow(
      'authorization_unavailable'
    );
  });
});
it('重新检测已授权时保留真实截图失败，不再报权限未开启',async()=>{
 captureScreenshot.mockRejectedValueOnce(new Error('capture_failed'));
 const authorize=vi.fn().mockResolvedValue({screenCapture:{status:'granted'}});
 const api=createTestOcrAPI({detect:vi.fn().mockResolvedValue({screenCapture:{status:'denied'}}),authorize,probe:vi.fn(),reset:vi.fn()} as never);
 await expect(api.captureScreenshot()).rejects.toThrow('capture_failed');
});
