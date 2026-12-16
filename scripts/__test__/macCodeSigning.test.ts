import { describe, expect, it } from 'vitest';

import { resolveMacCodeSigningPlan } from '../macCodeSigning';

describe('macOS code signing plan', () => {
  it('uses a stable designated requirement for development ad-hoc signing', () => {
    expect(
      resolveMacCodeSigningPlan({
        /** 中文：当前应用的稳定 Bundle ID。 */
        appIdentifier: 'com.example.interviewer',
        /** 中文：开发启动需要跨重建保留 TCC 授权。 */
        useStableAdhoc: true,
      })
    ).toEqual({
      mode: 'stable-adhoc',
      deepSignArgs: ['--force', '--deep', '--sign', '-'],
      nativeSignArgs: ['--force', '--sign', '-'],
      finalSignArgs: [
        '--force',
        '--sign',
        '-',
        '--requirements',
        '=designated => identifier "com.example.interviewer"',
      ],
    });
  });

  it('uses an explicit stable signing identity when one is configured', () => {
    expect(
      resolveMacCodeSigningPlan({
        /** 中文：当前应用的稳定 Bundle ID。 */
        appIdentifier: 'com.example.interviewer',
        /** 中文：用户钥匙串中稳定的 macOS 签名身份。 */
        signingIdentity: '面试舱开发',
        /** 中文：显式签名身份优先于开发 ad-hoc 模式。 */
        useStableAdhoc: true,
      })
    ).toEqual({
      mode: 'identity',
      deepSignArgs: ['--force', '--deep', '--sign', '面试舱开发'],
      nativeSignArgs: ['--force', '--sign', '面试舱开发'],
      finalSignArgs: [],
    });
  });

  it('keeps the release ad-hoc signing command unchanged by default', () => {
    expect(
      resolveMacCodeSigningPlan({
        /** 中文：当前应用的稳定 Bundle ID。 */
        appIdentifier: 'com.example.interviewer',
      })
    ).toEqual({
      mode: 'adhoc',
      deepSignArgs: ['--force', '--deep', '--sign', '-'],
      nativeSignArgs: ['--force', '--sign', '-'],
      finalSignArgs: [],
    });
  });
});
