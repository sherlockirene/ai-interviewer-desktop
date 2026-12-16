/** 中文：通知或界面动作可携带的设置页定位信息，不承载凭据或请求路由状态。 */
export type SettingsNavigationTarget = Readonly<{
  /** 中文：能力配置错误定位服务区，登录与购买恢复定位账户区。 */
  section: 'provider' | 'account';
  /** 中文：需要定位的 AI 能力域。 */
  domain?: 'ai' | 'embedding' | 'stt' | 'ocr' | 'tts';
  /** 中文：能力卡片使用的 Provider 稳定标识。 */
  providerId?: string;
  /** 中文：STT Provider 下需要定位的服务标识。 */
  serviceId?: string;
}>;

const PROVIDER_OVERVIEW_TARGET: SettingsNavigationTarget = {
  section: 'provider',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyIdentifier = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

/** 中文：清洗跨消息边界传入的设置定位信息；格式无效时安全回退到 Provider 总览。 */
export const normalizeSettingsNavigationTarget = (
  /** 中文：来自通知动作的运行时值，不能假定它一定符合 TypeScript 类型。 */
  value: unknown
): SettingsNavigationTarget => {
  if (isRecord(value) && value.section === 'account') {
    return { section: 'account' };
  }
  if (!isRecord(value) || value.section !== 'provider') {
    return PROVIDER_OVERVIEW_TARGET;
  }

  const domain = value.domain;
  if (
    domain !== undefined &&
    domain !== 'ai' &&
    domain !== 'embedding' &&
    domain !== 'stt' &&
    domain !== 'ocr' &&
    domain !== 'tts'
  ) {
    return PROVIDER_OVERVIEW_TARGET;
  }

  const providerId = value.providerId;
  const serviceId = value.serviceId;
  if (
    (providerId !== undefined && !isNonEmptyIdentifier(providerId)) ||
    (serviceId !== undefined &&
      (domain !== 'stt' || !isNonEmptyIdentifier(serviceId)))
  ) {
    return PROVIDER_OVERVIEW_TARGET;
  }

  if (domain === undefined) {
    return PROVIDER_OVERVIEW_TARGET;
  }

  return {
    section: 'provider',
    domain,
    ...(providerId === undefined ? {} : { providerId }),
    ...(serviceId === undefined ? {} : { serviceId }),
  };
};
