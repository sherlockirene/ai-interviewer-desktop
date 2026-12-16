/** 中文：验证运行凭据仅由 Preload 通过专用安全 IPC 读取并结构化校验。 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('electron', () => ({ ipcRenderer: { invoke } }));

describe('BYOK runtime credential payload', () => {
  beforeEach(() => invoke.mockReset());

  it('按冻结凭据引用解析 Provider 声明的多字段材料', async () => {
    const { resolveByokProviderRuntimeCredentialPayload } = await import(
      '../aiByokRuntimeCredentials'
    );
    invoke.mockResolvedValueOnce({
      credentialFields: { keyId: 'fixture-id', signingSecret: 'fixture-secret' },
      baseUrl: 'https://fixture.example/v1',
    });

    await expect(
      resolveByokProviderRuntimeCredentialPayload(
        'fixture-provider',
        'profile-a',
        'credential-a',
        'https://legacy.example/v1'
      )
    ).resolves.toEqual({
      credentialFields: { keyId: 'fixture-id', signingSecret: 'fixture-secret' },
      baseUrl: 'https://fixture.example/v1',
    });
    expect(invoke).toHaveBeenCalledWith(
      'byok-secrets:resolve-provider-runtime-credential',
      'fixture-provider',
      'credential-a',
      'https://legacy.example/v1',
      'profile-a'
    );
  });

  it('拒绝缺失地址、空字段或非字符串字段的 IPC 结果', async () => {
    const { resolveByokProviderRuntimeCredentialPayload } = await import(
      '../aiByokRuntimeCredentials'
    );
    invoke
      .mockResolvedValueOnce({ credentialFields: { keyId: 'id' } })
      .mockResolvedValueOnce({
        credentialFields: { keyId: '  ' },
        baseUrl: 'https://fixture.example/v1',
      })
      .mockResolvedValueOnce({
        credentialFields: { keyId: 42 },
        baseUrl: 'https://fixture.example/v1',
      });

    await expect(
      resolveByokProviderRuntimeCredentialPayload(
        'fixture-provider',
        'profile-a',
        'credential-a',
        'https://legacy.example/v1'
      )
    ).resolves.toBeNull();
    await expect(
      resolveByokProviderRuntimeCredentialPayload(
        'fixture-provider',
        'profile-a',
        'credential-a',
        'https://legacy.example/v1'
      )
    ).resolves.toBeNull();
    await expect(
      resolveByokProviderRuntimeCredentialPayload(
        'fixture-provider',
        'profile-a',
        'credential-a',
        'https://legacy.example/v1'
      )
    ).resolves.toBeNull();
  });
});
