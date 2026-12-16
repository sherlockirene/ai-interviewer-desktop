// 中文：凭据摘要在当前验收会话独占，仅使用虚构数据。
import type { ByokProfileProviderSnapshot } from 'shared/secrets/types';
import { ACCEPTANCE_EXTERNAL_INPUTS } from './acceptanceEnvironment';
const FIXTURE_NOW = ACCEPTANCE_EXTERNAL_INPUTS.now;
const DAY_MS = 24 * 60 * 60 * 1000;
export const createMemoryByokSecrets = () => {
  const credentialId = 'storybook-dashscope';
  const tencentCredentialId = 'storybook-tencent-asr';
  const profileId = 'default';
  const summary = {
    credentialId,
    label: '验收用 DashScope',
    displayMask: '•••• Storybook',
    createdAt: FIXTURE_NOW - DAY_MS,
    updatedAt: FIXTURE_NOW - DAY_MS,
    lastVerifiedAt: FIXTURE_NOW - 5 * 60_000,
  };
  let snapshots: ByokProfileProviderSnapshot[] = [
    {
      providerId: 'aliyun',
      lastUsedCredentialId: credentialId,
      credentialSummaries: [summary],
    },
    {
      providerId: 'tencent-asr',
      lastUsedCredentialId: tencentCredentialId,
      credentialSummaries: [
        {
          credentialId: tencentCredentialId,
          label: '验收用 Tencent ASR',
          displayMask: '•••• Storybook',
          createdAt: FIXTURE_NOW - DAY_MS,
          updatedAt: FIXTURE_NOW - DAY_MS,
          lastVerifiedAt: FIXTURE_NOW - 5 * 60_000,
        },
      ],
    },
  ];

  return {
    /** 中文：只暴露虚构凭据档案，不读取主机密钥串或真实账户数据。 */
    listProfiles: async () => [profileId],
    /** 中文：完整应用验收仅返回 DashScope 的脱敏摘要，不含凭据值。 */
    listProfileProviderSnapshots: async (requestedProfileId: string) =>
      requestedProfileId === profileId ? structuredClone(snapshots) : [],
    /** 中文：按服务商读取的仍是脱敏摘要，供设置卡片和管理弹窗复用。 */
    listCredentialSummaries: async (providerId: string) =>
      structuredClone(
        snapshots.find(item => item.providerId === providerId)
          ?.credentialSummaries ?? []
      ),
    /** 中文：Story 中允许更新最近选择，但仅修改当前内存快照。 */
    setLastUsedCredentialId: async (
      providerId: string,
      selectedCredentialId: string
    ) => {
      snapshots = snapshots.map(item =>
        item.providerId === providerId
          ? { ...item, lastUsedCredentialId: selectedCredentialId }
          : item
      );
    },
    /** 中文：只读回内存中的最近选择，不调用安全存储。 */
    getLastUsedCredentialId: async (providerId: string) =>
      snapshots.find(item => item.providerId === providerId)
        ?.lastUsedCredentialId ?? null,
    /** 中文：示例凭据没有密钥明文，禁止触发验证或 Provider 网络请求。 */
    resolveAiRuntimeCredential: async () => {
      throw Object.assign(new Error('storybook_secret_unavailable'), {
        code: 'provider_not_configured',
      });
    },
    /** 中文：示例摘要没有可复制的秘密字段，避免伪造凭据内容。 */
    readDefaultCredentialValue: async () => {
      throw new Error('storybook_secret_unavailable');
    },
    /** 中文：句窗 STT 路由只恢复显式登记的内存假凭据，不触碰宿主密钥串。 */
    revealCredentialField: async (
      providerId: string,
      requestedCredentialId: string,
      field: string,
      requestedProfileId: string
    ) => {
      const fakeValues: Record<string, string> = {
        secretId: 'storybook-secret-id',
        secretKey: 'storybook-secret-key',
      };
      const value = fakeValues[field];
      if (
        providerId === 'tencent-asr' &&
        requestedCredentialId === tencentCredentialId &&
        requestedProfileId === profileId &&
        value !== undefined
      ) {
        return { value };
      }
      throw new Error('storybook_secret_unavailable');
    },
    /** 中文：删除动作仅从当前 Story 内存中移除脱敏摘要。 */
    removeCredential: async (
      providerId: string,
      selectedCredentialId: string
    ) => {
      snapshots = snapshots
        .map(item =>
          item.providerId === providerId
            ? {
                ...item,
                credentialSummaries: item.credentialSummaries.filter(
                  itemSummary =>
                    itemSummary.credentialId !== selectedCredentialId
                ),
                lastUsedCredentialId:
                  item.lastUsedCredentialId === selectedCredentialId
                    ? null
                    : item.lastUsedCredentialId,
              }
            : item
        )
        .filter(item => item.credentialSummaries.length > 0);
    },
  };
};
