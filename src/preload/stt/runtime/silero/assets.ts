// Resolves stable Silero/ORT asset URLs for both dev server and packaged app.
import { existsSync } from 'node:fs';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const VAD_PUBLIC_DIR = 'vad';
const LEGACY_MODEL_FILE = 'silero_vad_legacy.onnx';
const ORT_WASM_FILE = 'ort-wasm-simd-threaded.wasm';
const ORT_MJS_FILE = 'ort-wasm-simd-threaded.mjs';

export type SileroVadAssetPaths = {
  baseAssetPath: string;
  modelUrl: string;
  onnxWASMBasePath: string;
  onnxWasmUrl: string;
  onnxMjsUrl: string;
  source:
    | 'location-http'
    | 'location-file'
    | 'dirname-fallback'
    | 'preload-file';
};

type ResolveSileroVadAssetOptions = {
  preferFileProtocol?: boolean;
};

const ensureTrailingSlash = (value: string): string =>
  value.endsWith('/') ? value : `${value}/`;

const resolveExistingBasePath = (): string => {
  const cwd =
    typeof process !== 'undefined' && typeof process.cwd === 'function'
      ? process.cwd()
      : null;
  const candidates = [
    cwd
      ? path.resolve(cwd, 'src', 'resources', 'public', VAD_PUBLIC_DIR)
      : null,
    cwd ? path.resolve(cwd, 'dist', 'renderer', VAD_PUBLIC_DIR) : null,
    path.resolve(__dirname, '..', 'renderer', VAD_PUBLIC_DIR),
  ].filter((value): value is string => Boolean(value));

  const existing = candidates.find(candidate => existsSync(candidate));
  return existing ?? candidates[candidates.length - 1];
};

const resolveBaseFromLocation = (): {
  baseAssetPath: string;
  source: 'location-http' | 'location-file';
} | null => {
  if (typeof location === 'undefined') {
    return null;
  }
  const href = location.href;
  if (href.startsWith('http://') || href.startsWith('https://')) {
    return {
      baseAssetPath: new URL(`/${VAD_PUBLIC_DIR}/`, href).toString(),
      source: 'location-http',
    };
  }
  if (href.startsWith('file://')) {
    return {
      baseAssetPath: new URL(`./${VAD_PUBLIC_DIR}/`, href).toString(),
      source: 'location-file',
    };
  }
  return null;
};

const resolveBaseFromDirname = (): {
  baseAssetPath: string;
  source: 'dirname-fallback' | 'preload-file';
} => {
  const fallbackPath = resolveExistingBasePath();
  const isPreloadContext =
    typeof process !== 'undefined' &&
    Boolean(process.versions?.node) &&
    process.type === 'renderer';
  return {
    baseAssetPath: ensureTrailingSlash(pathToFileURL(fallbackPath).toString()),
    source: isPreloadContext ? 'preload-file' : 'dirname-fallback',
  };
};

export const resolveSileroVadAssetPaths = (
  options: ResolveSileroVadAssetOptions = {}
): SileroVadAssetPaths => {
  const resolved = options.preferFileProtocol
    ? resolveBaseFromDirname()
    : (resolveBaseFromLocation() ?? resolveBaseFromDirname());
  const baseAssetPath = ensureTrailingSlash(resolved.baseAssetPath);
  const onnxWASMBasePath = ensureTrailingSlash(
    new URL('./ort/', baseAssetPath).toString()
  );

  return {
    baseAssetPath,
    modelUrl: new URL(`./${LEGACY_MODEL_FILE}`, baseAssetPath).toString(),
    onnxWASMBasePath,
    onnxWasmUrl: new URL(`./${ORT_WASM_FILE}`, onnxWASMBasePath).toString(),
    onnxMjsUrl: new URL(`./${ORT_MJS_FILE}`, onnxWASMBasePath).toString(),
    source: resolved.source,
  };
};

export const selfCheckSileroVadAssets = async (
  paths: SileroVadAssetPaths,
  timeoutMs: number
): Promise<{
  ok: boolean;
  details: {
    modelReachable: boolean;
    wasmReachable: boolean;
    mjsReachable: boolean;
    elapsedMs: number;
  };
}> => {
  const startedAt = Date.now();
  const probeFile = async (url: string): Promise<boolean> => {
    try {
      const asUrl = new URL(url);
      if (asUrl.protocol !== 'file:') {
        return false;
      }
      await access(asUrl);
      return true;
    } catch {
      return false;
    }
  };

  const probe = async (url: string): Promise<boolean> => {
    if (url.startsWith('file://')) {
      return probeFile(url);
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

  const [modelReachable, wasmReachable, mjsReachable] = await Promise.all([
    probe(paths.modelUrl),
    probe(paths.onnxWasmUrl),
    probe(paths.onnxMjsUrl),
  ]);

  return {
    ok: modelReachable && wasmReachable && mjsReachable,
    details: {
      modelReachable,
      wasmReachable,
      mjsReachable,
      elapsedMs: Date.now() - startedAt,
    },
  };
};
