import { existsSync } from 'node:fs';
// 解析、加载并校验 macOS Speech 原生模块的稳定 ABI。
import { createRequire } from 'node:module';
import { join } from 'node:path';

import type { AppError } from 'shared/appError';
import type { MacSpeechNativeBinding } from './nativeTypes';

const requireFromHere = createRequire(import.meta.url);
const REQUIRED_METHODS = [
  'getAuthorizationStatus',
  'requestAuthorization',
  'listInputDevices',
  'start',
  /** 中文：外部统一音频进入原生 Speech 的桥接方法。 */
  'sendAudio',
  'updateConfig',
  /** 中文：没有边界导出就不能隔离发送前后的原生迟到事件。 */
  'rotateTranscriptSegmentAtSend',
  /** 中文：macOS 保存音频必须使用原生 URL 文件识别协议。 */
  'transcribeFile',
  /** 中文：保存音频取消必须按稳定请求 ID 精确下传。 */
  'cancelFileTranscription',
  'stop',
  'cancel',
  'shutdown',
] as const;

/** Loader 依赖集合；测试可注入文件系统和模块加载器。 */
export interface MacSpeechNativeLoaderInput {
  platform: NodeJS.Platform;
  runtime: 'node' | 'electron';
  projectRoot: string;
  exists?: (path: string) => boolean;
  requireModule?: (path: string) => unknown;
}

const unavailable = (): AppError => ({
  code: 'provider_not_configured',
  reason: 'mac_speech_native_unavailable',
});

/** 加载当前运行时缓存，并在返回前校验 ABI 版本和完整导出面。 */
export const loadMacSpeechNativeBinding = (
  input: MacSpeechNativeLoaderInput
): MacSpeechNativeBinding => {
  if (input.platform !== 'darwin') {
    throw unavailable();
  }
  const modulePath = join(
    input.projectRoot,
    'native-build',
    input.runtime,
    'mac-speech',
    'macSpeechNative.node'
  );
  const exists = input.exists ?? existsSync;
  if (!exists(modulePath)) {
    throw unavailable();
  }

  const loaded = (input.requireModule ?? requireFromHere)(modulePath);
  if (!loaded || typeof loaded !== 'object') {
    throw unavailable();
  }
  const record = loaded as Record<string, unknown>;
  if (record.nativeApiVersion !== '6') {
    throw unavailable();
  }
  for (const method of REQUIRED_METHODS) {
    if (typeof record[method] !== 'function') {
      throw unavailable();
    }
  }
  return record as unknown as MacSpeechNativeBinding;
};
