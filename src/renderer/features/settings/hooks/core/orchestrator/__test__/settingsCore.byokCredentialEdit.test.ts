// 中文：验证通用凭据编辑只读取卡片绑定的安全档案。
import { describe, expect, it, vi } from 'vitest';
import { readSavedByokCredentialForEdit } from '../settingsCore.byokCredentialEdit';

describe('readSavedByokCredentialForEdit', () => {
  it('LLM 按卡片选中的精确凭据 ID 读取已声明字段', async () => {
    const api = {
      listCredentialSummaries: vi.fn().mockResolvedValue([
        { credentialId: 'credential-a' },
        { credentialId: 'credential-b' },
      ]),
      revealCredentialField: vi.fn(async (
        _providerId: string,
        credentialId: string,
        field: string,
        _profileId?: string
      ) => ({ value: `${credentialId}-${field}` })),
    };

    const credential = await readSavedByokCredentialForEdit({
      /** 中文：当前编辑的是文本生成能力卡片。 */
      domain: 'ai',
      /** 中文：用户点击的 LLM BYOK 凭据所属 Provider。 */
      providerId: 'openai',
      /** 中文：卡片当前选中的安全存储凭据 ID。 */
      credentialId: 'credential-b',
      /** 中文：读取卡片绑定的档案，不随全局活动档案变化。 */
      secretsProfileId: 'profile-frozen-on-card',
      api,
    });

    expect(credential).toEqual({
      credentialId: 'credential-b',
      secretsProfileId: 'profile-frozen-on-card',
      credentialValues: {
        apiKey: 'credential-b-apiKey',
        baseUrl: 'credential-b-baseUrl',
      },
    });
    expect(api.revealCredentialField).toHaveBeenCalledWith(
      'openai',
      'credential-b',
      'apiKey',
      'profile-frozen-on-card'
    );
    expect(api.revealCredentialField).not.toHaveBeenCalledWith(
      'openai',
      'credential-a',
      expect.any(String),
      expect.any(String)
    );
  });

  it('STT 按相同的冻结档案和凭据 ID 读取 Tencent 全部字段', async () => {
    const api = {
      listCredentialSummaries: vi.fn().mockResolvedValue([
        { credentialId: 'account-a' },
      ]),
      revealCredentialField: vi.fn(async (
        _providerId: string,
        credentialId: string,
        field: string
      ) => ({ value: `${credentialId}-${field}` })),
    };

    const credential = await readSavedByokCredentialForEdit({
      /** 中文：当前编辑的是 STT 能力卡片。 */
      domain: 'stt',
      /** 中文：用户点击的 STT BYOK Provider。 */
      providerId: 'tencent-asr',
      /** 中文：Binding 冻结的具体凭据 ID。 */
      credentialId: 'account-a',
      /** 中文：Binding 冻结的安全存储档案 ID。 */
      secretsProfileId: 'profile-stt',
      api,
    });

    expect(credential).toEqual({
      credentialId: 'account-a',
      secretsProfileId: 'profile-stt',
      credentialValues: {
        appId: 'account-a-appId',
        secretId: 'account-a-secretId',
        secretKey: 'account-a-secretKey',
      },
    });
    expect(api.revealCredentialField).toHaveBeenCalledTimes(3);
  });

  it('找不到精确凭据时不回退读取默认凭据', async () => {
    const api = {
      listCredentialSummaries: vi.fn().mockResolvedValue([
        { credentialId: 'default' },
      ]),
      revealCredentialField: vi.fn(),
    };

    await expect(
      readSavedByokCredentialForEdit({
        /** 中文：当前编辑的是文本生成能力卡片。 */
        domain: 'ai',
        /** 中文：当前卡片所属 Provider。 */
        providerId: 'openai',
        /** 中文：当前选中的凭据已消失，禁止替换为默认记录。 */
        credentialId: 'missing-account',
        secretsProfileId: 'profile-a',
        api,
      })
    ).resolves.toBeNull();
    expect(api.revealCredentialField).not.toHaveBeenCalled();
  });

  it('字段确实不存在时显示为空，允许用户补齐新增字段', async () => {
    const api = {
      listCredentialSummaries: vi.fn().mockResolvedValue([
        { credentialId: 'account-a' },
      ]),
      revealCredentialField: vi.fn(async (
        _providerId: string,
        _credentialId: string,
        field: string
      ) => {
        if (field === 'appId') {
          throw { code: 'not_found' };
        }
        return { value: `saved-${field}` };
      }),
    };

    const credential = await readSavedByokCredentialForEdit({
      /** 中文：当前编辑的是 STT 能力卡片。 */
      domain: 'stt',
      /** 中文：允许用户在原有凭据档案中补填新增加的字段。 */
      providerId: 'tencent-asr',
      credentialId: 'account-a',
      secretsProfileId: 'profile-tencent',
      api,
    });

    expect(credential?.credentialValues).toEqual({
      appId: '',
      secretId: 'saved-secretId',
      secretKey: 'saved-secretKey',
    });
  });

  it('安全凭据字段读取发生存储错误时拒绝打开部分草稿', async () => {
    const api = {
      listCredentialSummaries: vi.fn().mockResolvedValue([
        { credentialId: 'credential-a' },
      ]),
      revealCredentialField: vi.fn(async (
        _providerId: string,
        _credentialId: string,
        field: string
      ) => {
        if (field === 'apiKey') {
          throw { code: 'io_error' };
        }
        return { value: `saved-${field}` };
      }),
    };

    await expect(
      readSavedByokCredentialForEdit({
        /** 中文：任何实际读取错误都不得伪装为可安全更新的空字段。 */
        domain: 'ai',
        providerId: 'openai',
        credentialId: 'credential-a',
        secretsProfileId: 'profile-a',
        api,
      })
    ).resolves.toBeNull();
  });

  it('凭据摘要读取失败时记录安全错误码，但不记录错误原文', async () => {
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
    };
    const api = {
      listCredentialSummaries: vi.fn().mockRejectedValue({
        code: 'io_error',
        message: 'secret-value-must-not-appear-in-logs',
      }),
      revealCredentialField: vi.fn(),
    };

    const input = {
      /** 中文：诊断日志只标注能力域，不携带凭据内容。 */
      domain: 'ai',
      /** 中文：诊断日志允许记录 Provider 标识。 */
      providerId: 'openai',
      /** 中文：测试中的凭据 ID 仅用于触发精确读取流程。 */
      credentialId: 'credential-a',
      secretsProfileId: 'profile-a',
      api,
      logger,
    } as Parameters<typeof readSavedByokCredentialForEdit>[0];

    await expect(readSavedByokCredentialForEdit(input)).resolves.toBeNull();

    expect(logger.warn).toHaveBeenCalledWith(
      'settings.byok_credential_edit.read_failed',
      {
        domain: 'ai',
        providerId: 'openai',
        stage: 'credential_list',
        errorCode: 'io_error',
      }
    );
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(
      'secret-value-must-not-appear-in-logs'
    );
  });

  it('成功读取时记录开始与完成阶段，但不记录凭据 ID 或字段值', async () => {
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
    };
    const api = {
      listCredentialSummaries: vi.fn().mockResolvedValue([
        { credentialId: 'private-credential-id' },
      ]),
      revealCredentialField: vi.fn(async (
        _providerId: string,
        _credentialId: string,
        field: string
      ) => ({ value: `private-${field}-value` })),
    };

    const credential = await readSavedByokCredentialForEdit({
      /** 中文：当前编辑的是 Embedding 能力卡片。 */
      domain: 'embedding',
      /** 中文：日志仅记录这个非秘密的 Provider 标识。 */
      providerId: 'openai',
      /** 中文：该私有凭据身份不应进入日志。 */
      credentialId: 'private-credential-id',
      secretsProfileId: 'private-profile-id',
      api,
      logger,
    });

    expect(credential?.credentialValues.apiKey).toBe('private-apiKey-value');
    expect(logger.info).toHaveBeenCalledWith(
      'settings.byok_credential_edit.read_started',
      { domain: 'embedding', providerId: 'openai' }
    );
    expect(logger.info).toHaveBeenCalledWith(
      'settings.byok_credential_edit.read_succeeded',
      { domain: 'embedding', providerId: 'openai', fieldCount: 2 }
    );
    const logOutput = JSON.stringify({ info: logger.info.mock.calls, warn: logger.warn.mock.calls });
    expect(logOutput).not.toContain('private-profile-id');
    expect(logOutput).not.toContain('private-credential-id');
    expect(logOutput).not.toContain('private-apiKey-value');
    expect(logOutput).not.toContain('private-secret-value');
  });

  it('缺少冻结档案引用时拒绝读取，不能退回活动档案', async () => {
    const api = {
      listCredentialSummaries: vi.fn(),
      revealCredentialField: vi.fn(),
    };

    await expect(
      readSavedByokCredentialForEdit({
        domain: 'ai',
        providerId: 'openai',
        credentialId: 'credential-a',
        api,
      })
    ).resolves.toBeNull();

    expect(api.listCredentialSummaries).not.toHaveBeenCalled();
  });
});
