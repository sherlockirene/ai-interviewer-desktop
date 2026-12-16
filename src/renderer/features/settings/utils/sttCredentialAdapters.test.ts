import { describe, expect, it } from 'vitest';

import {
  createSttCredentialAdapterRegistry,
  resolveSttCredentialAdapter,
} from './sttCredentialAdapters';

describe('STT 凭据适配器注册表', () => {
  it('按 Service 声明生成 Tencent 共用凭据适配器', () => {
    const adapter = resolveSttCredentialAdapter(
      'tencent-asr',
      createSttCredentialAdapterRegistry()
    );

    expect(adapter).toMatchObject({
      providerId: 'tencent-asr',
      storage: 'secure',
      restoreFields: ['secretId', 'secretKey'],
    });
    expect(
      adapter?.resolveCredentials({
        'tencent-asr': {
          appId: 'app-1',
          secretId: 'AKID-1',
          secretKey: 'key-1',
          ignored: 'must-not-leak',
        },
      })
    ).toEqual({
      appId: 'app-1',
      secretId: 'AKID-1',
      secretKey: 'key-1',
    });
  });

  it('不为没有 BYOK Service 的本地模型创建凭据适配器', () => {
    expect(
      resolveSttCredentialAdapter(
        'local-sherpa-onnx',
        createSttCredentialAdapterRegistry()
      )
    ).toBeNull();
  });
});
