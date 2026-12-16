import { describe, expect, it } from 'vitest';

import {
  createLocalSttCapabilityBindingsToUpsert,
} from '../localCapabilityBindings';

describe('createLocalSttCapabilityBindingsToUpsert', () => {
  it('为运行时已注册的本地 STT Service 生成正式 Binding', () => {
    const bindings = createLocalSttCapabilityBindingsToUpsert({
      /** 中文：设置层当前可见的本地和云端 STT Provider。 */
      providerIds: ['macos', 'local-sherpa-onnx'],
      /** 中文：Preload Registry 实际注册的 Provider:Service 复合键。 */
      runtimeServiceKeys: [
        'macos:macos-native',
        'local-sherpa-onnx:streaming-zipformer-zh-int8',
      ],
      /** 中文：默认设置已经存在 macOS Binding，不能被重复写入。 */
      existingBindings: {
        'stt:macos:macos-native:local::': {
          bindingId: 'stt:macos:macos-native:local::',
          domain: 'stt',
          providerId: 'macos',
          serviceId: 'macos-native',
          source: 'local',
          validation: 'valid',
        },
      },
    });

    expect(bindings).toEqual([
      expect.objectContaining({
        bindingId: 'stt:local-sherpa-onnx:streaming-zipformer-zh-int8:local::',
        domain: 'stt',
        providerId: 'local-sherpa-onnx',
        serviceId: 'streaming-zipformer-zh-int8',
        source: 'local',
        validation: 'valid',
      }),
    ]);
  });

  it('运行时未注册时不创建不可执行的本地 Binding', () => {
    expect(
      createLocalSttCapabilityBindingsToUpsert({
        /** 中文：声明存在不代表当前应用实例已经装配该运行时。 */
        providerIds: ['local-sherpa-onnx'],
        /** 中文：空目录表示当前 Preload 没有可执行的 Sherpa Service。 */
        runtimeServiceKeys: [],
        existingBindings: {},
      })
    ).toEqual([]);
  });

  it('已有有效 Binding 时不重复写入', () => {
    const binding = {
      bindingId:
        'stt:local-sherpa-onnx:streaming-zipformer-zh-int8:local::',
      domain: 'stt' as const,
      providerId: 'local-sherpa-onnx',
      serviceId: 'streaming-zipformer-zh-int8',
      source: 'local' as const,
      validation: 'valid' as const,
    };

    expect(
      createLocalSttCapabilityBindingsToUpsert({
        /** 中文：Provider/Service 身份由能力声明统一提供。 */
        providerIds: ['local-sherpa-onnx'],
        /** 中文：只有已注册的 Service 才允许生成可执行 Binding。 */
        runtimeServiceKeys: [
          'local-sherpa-onnx:streaming-zipformer-zh-int8',
        ],
        /** 中文：重复初始化必须保留已有验证事实且不产生重复写入。 */
        existingBindings: { [binding.bindingId]: binding },
      })
    ).toEqual([]);
  });
});
