// Resolves macOS signing arguments for development and release packaging.

export type MacCodeSigningPlanInput = {
  /** 中文：当前应用的 Bundle ID，用于构造稳定的 designated requirement。 */
  appIdentifier: string;
  /** 中文：用户钥匙串中稳定的 macOS 签名身份；为空时使用 ad-hoc。 */
  signingIdentity?: string;
  /** 中文：是否为本地开发包启用跨重建稳定的 ad-hoc requirement。 */
  useStableAdhoc?: boolean;
};

export type MacCodeSigningPlan = {
  /** 中文：先签名 App 及所有嵌套组件的 codesign 参数。 */
  deepSignArgs: string[];
  /** 中文：显式签名 App Resources 内不会被 --deep 递归签名的语音原生模块。 */
  nativeSignArgs: string[];
  /** 中文：仅重签主 App 并覆盖稳定 requirement 的 codesign 参数。 */
  finalSignArgs: string[];
  /** 中文：本次构建采用的签名模式，便于日志和验收识别。 */
  mode: 'identity' | 'stable-adhoc' | 'adhoc';
};

const escapeRequirementString = (value: string): string =>
  value.replaceAll('\\', '\\\\').replaceAll('"', '\\"');

const buildStableRequirement = (appIdentifier: string): string =>
  `=designated => identifier "${escapeRequirementString(appIdentifier)}"`;

/** 根据构建环境生成唯一的 macOS 签名步骤。 */
export const resolveMacCodeSigningPlan = ({
  appIdentifier,
  signingIdentity,
  useStableAdhoc = false,
}: MacCodeSigningPlanInput): MacCodeSigningPlan => {
  const normalizedIdentity = signingIdentity?.trim();
  if (normalizedIdentity && normalizedIdentity !== '-') {
    return {
      mode: 'identity',
      deepSignArgs: ['--force', '--deep', '--sign', normalizedIdentity],
      nativeSignArgs: ['--force', '--sign', normalizedIdentity],
      finalSignArgs: [],
    };
  }

  const deepSignArgs = ['--force', '--deep', '--sign', '-'];
  if (useStableAdhoc) {
    return {
      mode: 'stable-adhoc',
      deepSignArgs,
      nativeSignArgs: ['--force', '--sign', '-'],
      finalSignArgs: [
        '--force',
        '--sign',
        '-',
        '--requirements',
        buildStableRequirement(appIdentifier),
      ],
    };
  }

  return {
    mode: 'adhoc',
    deepSignArgs,
    nativeSignArgs: ['--force', '--sign', '-'],
    finalSignArgs: [],
  };
};
