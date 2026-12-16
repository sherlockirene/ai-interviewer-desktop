import {
  analyzeSileroVadSnapshot,
  type SileroVadAnalyzeInput,
} from 'lib/audio-core/vad/providers/silero/sileroVadEngine';
import {
  SILERO_BRIDGE_REQUEST_EVENT,
  SILERO_BRIDGE_RESPONSE_EVENT,
  type SileroBridgeRequest,
  type SileroBridgeResponse,
} from 'shared/stt/sileroBridge';

let initialized = false;

const probeUrl = async (url: string, timeoutMs: number): Promise<boolean> => {
  if (!(url.startsWith('http://') || url.startsWith('https://'))) {
    return false;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};

const createValidateAssets = (
  input: SileroBridgeRequest
): SileroVadAnalyzeInput['validateAssets'] => {
  return async () => {
    const startedAt = Date.now();
    const [modelReachable, wasmReachable, mjsReachable] = await Promise.all([
      probeUrl(input.payload.modelUrl, input.assetCheckTimeoutMs),
      probeUrl(input.payload.onnxWasmUrl, input.assetCheckTimeoutMs),
      probeUrl(input.payload.onnxMjsUrl, input.assetCheckTimeoutMs),
    ]);
    const ok = modelReachable && wasmReachable && mjsReachable;
    return {
      ok,
      elapsedMs: Date.now() - startedAt,
      errorMessage: ok
        ? null
        : `asset_reachability model=${modelReachable} wasm=${wasmReachable} mjs=${mjsReachable}`,
    };
  };
};

export const initializeSileroVadRendererBridge = (): void => {
  if (initialized || typeof window === 'undefined') {
    return;
  }
  initialized = true;

  window.addEventListener(SILERO_BRIDGE_REQUEST_EVENT, event => {
    const request = (event as CustomEvent<SileroBridgeRequest>).detail;
    void (async () => {
      const result = await analyzeSileroVadSnapshot({
        ...request.payload,
        validateAssets: createValidateAssets(request),
      });
      const response: SileroBridgeResponse = {
        requestId: request.requestId,
        result,
      };
      window.dispatchEvent(
        new CustomEvent<SileroBridgeResponse>(SILERO_BRIDGE_RESPONSE_EVENT, {
          detail: response,
        })
      );
    })();
  });
};
