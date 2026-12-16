import type { SttProviderRegistry } from '../../stt/sttProviderRegistry';
import { createAiCapabilityRuntime } from '../../../aiCapabilityRuntime';

/** 中文：测试专用 Registry；模拟运行时根显式创建并注入内置能力。 */
export const testSttProviderRegistry: SttProviderRegistry =
  createAiCapabilityRuntime().sttProviderRegistry;
