import { describe, expect, it } from 'vitest';

import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  hasTencentByokCredentials,
  resolveSttByokServiceRemovalPlan,
} from './sttValidationDerived';

describe('Tencent BYOK 凭据状态', () => {
  it('只有 SecretId 和 SecretKey 都存在时才认为 BYOK 已配置', () => {
    expect(
      hasTencentByokCredentials({
        secretId: ' sid ',
        secretKey: ' skey ',
      })
    ).toBe(true);
    expect(
      hasTencentByokCredentials({ secretId: 'sid', secretKey: '' })
    ).toBe(false);
  });
});

describe('STT Service BYOK 移除计划', () => {
  it('只移除目标 Service 的 BYOK，并保留 Server 与被其他 Service 共用的凭据', () => {
    const sentenceByokA = createCapabilityBinding({
      /** 中文：目标一句话识别 Service 的第一套用户凭据。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-shared',
      validation: 'valid',
    });
    const sentenceByokB = createCapabilityBinding({
      /** 中文：目标 Service 的第二套凭据也必须一并纳入移除计划。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-unused',
      validation: 'valid',
    });
    const sentenceServer = createCapabilityBinding({
      /** 中文：同 Service 的 Server 来源必须留存且不可删除。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'server',
      validation: 'valid',
    });
    const realtimeByok = createCapabilityBinding({
      /** 中文：另一个 Service 仍引用第一套凭据，因此不能删密钥。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-shared',
      validation: 'valid',
    });

    const plan = resolveSttByokServiceRemovalPlan({
      /** 中文：计划针对全局设置单例中的全部 Binding。 */
      bindings: [sentenceByokA, sentenceByokB, sentenceServer, realtimeByok],
      /** 中文：移除范围限定为 Tencent Provider。 */
      providerId: 'tencent-asr',
      /** 中文：移除范围限定为一句话识别能力。 */
      serviceId: 'tencent-sentence',
    });

    expect(plan.bindingIdsToRemove).toEqual([
      sentenceByokA.bindingId,
      sentenceByokB.bindingId,
    ]);
    expect(plan.credentialsToDelete).toEqual([
      {
        providerId: 'tencent-asr',
        secretsProfileId: 'profile-a',
        credentialId: 'credential-unused',
      },
    ]);
    expect(plan.remainingBindings.map(binding => binding.bindingId)).toEqual([
      sentenceServer.bindingId,
      realtimeByok.bindingId,
    ]);
  });

  it('目标 Service 只有 BYOK 时，移除计划不保留该 Service 的卡片绑定', () => {
    const byokBinding = createCapabilityBinding({
      /** 中文：该服务的唯一绑定是 BYOK。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-default',
      validation: 'valid',
    });

    const plan = resolveSttByokServiceRemovalPlan({
      /** 中文：没有 Server 或其他 Service Binding 需要保留。 */
      bindings: [byokBinding],
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
    });

    expect(plan.bindingIdsToRemove).toEqual([byokBinding.bindingId]);
    expect(plan.credentialsToDelete).toEqual([
      {
        providerId: 'tencent-asr',
        secretsProfileId: 'profile-a',
        credentialId: 'credential-default',
      },
    ]);
    expect(plan.remainingBindings).toEqual([]);
  });
});
