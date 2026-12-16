import type { AiProviderId } from 'shared/ai/types';
import type {
  CapabilityCredentialIdentity,
  CapabilityModelCatalogWrite,
  ModelCatalogsByDomain,
} from 'shared/capabilities/modelCatalog';
import { listProviderIdsByDomain } from 'shared/providers';

/** 中文：按来源约束模型目录身份；BYOK 写入必须附带具体凭据。 */
type ReplaceProviderModelCatalogsInput = {
  /** 中文：本次模型目录发现所属的 Provider。 */
  providerId: AiProviderId;
  /** 中文：分域刷新只替换指定目录，省略时保持整份目录替换语义。 */
  domains?: readonly (keyof ModelCatalogsByDomain)[];
  /** 中文：本次发现按能力域拆分的完整模型清单。 */
  modelCatalogsByDomain: ModelCatalogsByDomain;
  /** 中文：把一条带有来源身份的目录写入设置真相源。 */
  setCapabilityModelCatalog: (write: CapabilityModelCatalogWrite) => void;
} & (
  | {
      /** 中文：账户下发的 Server 目录。 */
      source: 'server';
    }
  | {
      /** 中文：用户凭据发现的 BYOK 目录。 */
      source: 'byok';
      /** 中文：本次验证对应的精确 BYOK 凭据身份。 */
      credential: CapabilityCredentialIdentity;
    }
);

/**
 * 中文：把一次模型发现结果按能力域写入 Provider 支持的目录。
 *
 * 每个能力域只接收 Provider 适配器发现的模型，显式空数组清理该域。
 *
 * @param input 中文：Provider、验证得到的模型目录及设置 Store 写入动作。
 */
export const replaceProviderModelCatalogs = (
  input: ReplaceProviderModelCatalogsInput
): void => {
  for (const domain of input.domains ?? (['ai', 'embedding', 'tts'] as const)) {
    // 中文：Server TTS 目录仅信任已完成授权和生效价格筛选的账户目录。
    if (domain === 'tts' && input.source === 'server') continue;
    if (!listProviderIdsByDomain(domain).includes(input.providerId)) {
      continue;
    }
    const write: CapabilityModelCatalogWrite =
      input.source === 'server'
        ? {
            domain,
            providerId: input.providerId,
            source: 'server',
            models: input.modelCatalogsByDomain[domain] ?? [],
          }
        : {
            domain,
            providerId: input.providerId,
            source: 'byok',
            credential: input.credential,
            models: input.modelCatalogsByDomain[domain] ?? [],
          };
    input.setCapabilityModelCatalog(write);
  }
};
