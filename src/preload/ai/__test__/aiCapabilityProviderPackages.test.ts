// 中文：验证内置 ProviderPackage 的唯一装配来源和能力投影边界。

import { describe, expect, it } from 'vitest';

import {
  createAiCapabilityRuntime,
  createBuiltinAiCapabilityProviderPackages,
} from '../aiCapabilityRuntime';

describe('内置 ProviderPackage 统一装配', () => {
  it('所有内置 Provider 都从唯一 package 来源生成', () => {
    const packages = createBuiltinAiCapabilityProviderPackages();

    /** 中文：内置 Provider 身份只能由统一能力包声明一次。 */
    expect(packages.map(providerPackage => providerPackage.providerId)).toEqual([
      'openai',
      'deepseek',
      'claude',
      'ollama',
      'volcengine',
      'aliyun',
      'aliyun-mock',
      'openai-mock',
      'volcengine-mock',
      'claude-mock',
      'tencent-asr',
      'macos',
      'local-sherpa-onnx',
      'local-tesseract',
      'local-ppocr',
      'local-kokoro',
    ]);
  });

  it('同一个 ProviderPackage 可以同时承载多个能力入口', () => {
    const aliyunPackage = createBuiltinAiCapabilityProviderPackages().find(
      providerPackage => providerPackage.providerId === 'aliyun'
    );

    expect(aliyunPackage).toBeDefined();
    /** 中文：阿里云同时声明 LLM 和 Embedding，但不改变领域 Registry 类型。 */
    expect(aliyunPackage?.llm).toBeDefined();
    expect(aliyunPackage?.embedding).toBeDefined();
  });

  it('能力缺失只影响对应 package 字段，不制造隐式实现', () => {
    const packages = createBuiltinAiCapabilityProviderPackages();
    const claudePackage = packages.find(
      providerPackage => providerPackage.providerId === 'claude'
    );

    expect(claudePackage).toBeDefined();
    expect(claudePackage?.llm).toBeDefined();
    expect(claudePackage?.embedding).toBeUndefined();
    expect(claudePackage?.stt).toBeUndefined();
    expect(claudePackage?.ocr).toBeUndefined();
  });

  it('运行时从同一 package 列表组装四个类型化 Registry', () => {
    const runtime = createAiCapabilityRuntime();

    /** 中文：每个能力 Registry 都必须消费同一批内置 ProviderPackage。 */
    expect(runtime.llmProviderRegistry.list()).toContain('aliyun');
    expect(runtime.embeddingProviderRegistry.list()).toContain('aliyun');
    expect(runtime.sttProviderRegistry.list()).toContain(
      'openai:openai-window'
    );
    expect(runtime.sttProviderRegistry.list()).toContain(
      'local-sherpa-onnx:streaming-zipformer-zh-int8'
    );
    expect(runtime.sttProviderRegistry.list()).toContain(
      'tencent-asr:tencent-realtime'
    );
    const tencentRealtimeService = runtime.sttProviderRegistry.resolve({
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
    });
    /** 中文：Tencent 长连接必须同时绑定协议 Adapter 和 Server 会话计费工厂。 */
    expect(tencentRealtimeService.streamingAdapter).toBeDefined();
    expect(tencentRealtimeService.serverSessionFactory).toMatchObject({
      providerId: 'tencent-asr',
    });
    const macosService = runtime.sttProviderRegistry.resolve({
      providerId: 'macos',
      serviceId: 'macos-native',
    });
    /** 中文：macOS 保存音频必须从统一 Registry 找到原生文件协议适配器。 */
    expect(macosService.storedAudioAdapter).toMatchObject({
      providerId: 'macos',
    });
    expect(runtime.ocrProviderRegistry.list()).toEqual(['local-tesseract','local-ppocr']);
  });
});
