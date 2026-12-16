// Runtime lifecycle for Silero VAD engine instance resolution.
import { withTimeout } from './sileroVadTimeout';
import type {
  SileroVadAnalyzeInput,
  SileroVadFallbackReason,
} from './sileroVadTypes';

type SileroInstance = {
  run: (inputAudio: Float32Array, sampleRate: number) => AsyncGenerator<{
    audio: Float32Array;
    start: number;
    end: number;
  }>;
};

type SileroVadModule = {
  NonRealTimeVAD: {
    new: (options?: {
      modelURL?: string;
      modelFetcher?: (path: string) => Promise<ArrayBuffer>;
      ortConfig?: (ort: {
        env: {
          wasm: {
            wasmPaths?: string | { wasm?: string; mjs?: string };
            numThreads?: number;
            proxy?: boolean;
          };
          logLevel?: 'verbose' | 'info' | 'warning' | 'error' | 'fatal';
        };
      }) => void;
    }) => Promise<SileroInstance>;
  };
};

export type ResolveSileroInstanceResult =
  | {
      ok: true;
      instance: SileroInstance;
      initMs: number;
      assetCheckMs: number;
    }
  | {
      ok: false;
      reason: SileroVadFallbackReason;
      assetCheckMs: number;
      errorMessage: string | null;
    };

let cachedEngineKey: string | null = null;
let cachedEnginePromise: Promise<{ instance: SileroInstance; initMs: number }> | null =
  null;

export const resolveSileroInstance = async (
  input: SileroVadAnalyzeInput
): Promise<ResolveSileroInstanceResult> => {
  const assetCheck = await input.validateAssets();
  if (!assetCheck.ok) {
    return {
      ok: false,
      reason: 'asset_check_failed',
      assetCheckMs: assetCheck.elapsedMs,
      errorMessage: assetCheck.errorMessage ?? null,
    };
  }

  const key = `${input.modelUrl}|${input.onnxWASMBasePath}`;
  if (!cachedEnginePromise || cachedEngineKey !== key) {
    cachedEngineKey = key;
    cachedEnginePromise = (async () => {
      const startedAt = Date.now();
      const module = (await import('@ricky0123/vad-web')) as SileroVadModule;
      const instance = await module.NonRealTimeVAD.new({
        modelURL: input.modelUrl,
        modelFetcher: async modelPath => {
          const response = await fetch(modelPath);
          if (!response.ok) {
            throw new Error(`silero_model_fetch_failed:${response.status}`);
          }
          return response.arrayBuffer();
        },
        ortConfig: ort => {
          ort.env.logLevel = 'warning';
          ort.env.wasm.proxy = false;
          ort.env.wasm.numThreads = 1;
          ort.env.wasm.wasmPaths = {
            wasm: input.onnxWasmUrl,
            mjs: input.onnxMjsUrl,
          };
        },
      });
      return {
        instance,
        initMs: Date.now() - startedAt,
      };
    })();
  }

  const initResult = await withTimeout(
    cachedEnginePromise,
    input.initTimeoutMs,
    'init_timeout'
  );

  if (!initResult.ok) {
    cachedEnginePromise = null;
    cachedEngineKey = null;
    return {
      ok: false,
      reason: initResult.timedOut ? initResult.reason : 'init_failed',
      assetCheckMs: assetCheck.elapsedMs,
      errorMessage: initResult.errorMessage,
    };
  }

  return {
    ok: true,
    instance: initResult.value.instance,
    initMs: initResult.value.initMs,
    assetCheckMs: assetCheck.elapsedMs,
  };
};
