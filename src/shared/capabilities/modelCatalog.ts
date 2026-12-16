// Capability-scoped model catalog data contract.
import type {
  CapabilityBinding,
  CapabilityDomain,
  CapabilitySource,
} from './capabilitySelection';

/** 中文：模型目录只支持用户自有或服务端来源；本地无模型目录来源。 */
export type CapabilityModelCatalogSource = Exclude<CapabilitySource, 'local'>;

/** 中文：冻结一份 BYOK 模型目录所需的非敏感凭据身份。 */
export type CapabilityCredentialIdentity = {
  /** 中文：凭据所在的安全存储档案；与账号登录态无关。 */
  secretsProfileId: string;
  /** 中文：同一档案中具体凭据的稳定 ID，不包含密钥明文。 */
  credentialId: string;
};

/** 中文：一次模型发现结果按可选择模型的能力域分别发布。 */
export type ModelCatalogsByDomain = Partial<
  Record<Extract<CapabilityDomain, 'ai' | 'embedding' | 'tts'>, string[]>
>;

/** 中文：一个 Provider 的服务端目录与按具体凭据隔离的 BYOK 目录。 */
export type CapabilityModelCatalogBySource = {
  /** 中文：按档案 ID 与凭据 ID 组合键隔离的用户自有模型目录。 */
  byok?: Record<string, string[]>;
  /** 中文：账户下发的服务端模型目录，不依赖本地凭据身份。 */
  server?: string[];
};

/** 中文：模型目录按能力域和 Provider 隔离，再区分服务端或具体 BYOK 凭据。 */
export type CapabilityModelCatalogs = Partial<
  Record<
    CapabilityDomain,
    Partial<Record<string, CapabilityModelCatalogBySource>>
  >
>;

/** 中文：写目录时按来源强制携带 BYOK 凭据身份，避免遗漏后误写共享缓存。 */
export type CapabilityModelCatalogWrite =
  | {
      /** 中文：本次模型目录所属能力域。 */
      domain: CapabilityDomain;
      /** 中文：本次模型目录所属 Provider。 */
      providerId: string;
      /** 中文：服务端目录不依赖本地凭据。 */
      source: 'server';
      /** 中文：本次发现的完整模型目录；空数组表示验证成功但没有可选模型。 */
      models: string[];
    }
  | {
      /** 中文：本次模型目录所属能力域。 */
      domain: CapabilityDomain;
      /** 中文：本次模型目录所属 Provider。 */
      providerId: string;
      /** 中文：BYOK 目录必须对应一份具体凭据。 */
      source: 'byok';
      /** 中文：本次目录所属的精确 BYOK 凭据档案与 ID。 */
      credential: CapabilityCredentialIdentity;
      /** 中文：本次发现的完整模型目录；空数组表示验证成功但没有可选模型。 */
      models: string[];
    };

/**
 * 中文：凭据目录复合键使用 JSON 元组编码，避免分隔符碰撞，也不包含密钥内容。
 *
 * @param identity 中文：目录所属的凭据档案和凭据 ID。
 */
export const createCapabilityCredentialKey = (
  identity: CapabilityCredentialIdentity
): string =>
  JSON.stringify([
    identity.secretsProfileId.trim(),
    identity.credentialId.trim(),
  ]);

/** 中文：校验持久化凭据复合键是否为两个非空字符串构成的 JSON 元组。 */
export const isCapabilityCredentialKey = (key: string): boolean => {
  try {
    const parsed: unknown = JSON.parse(key);
    return (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      parsed.every(
        value => typeof value === 'string' && value.trim().length > 0
      )
    );
  } catch {
    return false;
  }
};

/** 中文：读取模型目录时服务端无需凭据身份，BYOK 则必须给出完整身份。 */
export type CapabilityModelCatalogRead =
  | {
      /** 中文：待读取目录所属的能力域。 */
      domain: CapabilityDomain;
      /** 中文：待读取目录所属的 Provider。 */
      providerId: string;
      /** 中文：服务端目录由账户路由确定。 */
      source: 'server';
      /** 中文：按能力域、Provider、来源及凭据隔离保存的目录。 */
      catalogs: CapabilityModelCatalogs | null | undefined;
    }
  | {
      /** 中文：待读取目录所属的能力域。 */
      domain: CapabilityDomain;
      /** 中文：待读取目录所属的 Provider。 */
      providerId: string;
      /** 中文：BYOK 目录必须精确匹配设置冻结的凭据。 */
      source: 'byok';
      /** 中文：被选择的 BYOK 凭据档案和凭据 ID。 */
      credential: CapabilityCredentialIdentity;
      /** 中文：按能力域、Provider、来源及凭据隔离保存的目录。 */
      catalogs: CapabilityModelCatalogs | null | undefined;
    };

/**
 * 中文：读取指定能力路由唯一对应的模型目录。
 * 未发现目录时返回 undefined，已发现但为空时返回空数组。
 */
export const getCapabilityModelCatalog = (
  input: CapabilityModelCatalogRead
): string[] | undefined => {
  const providerCatalog = input.catalogs?.[input.domain]?.[input.providerId];
  if (!providerCatalog) {
    return undefined;
  }
  if (input.source === 'server') {
    return providerCatalog.server;
  }
  if (!input.credential) {
    // 中文：运行时也防御 JavaScript 或旧调用方遗漏凭据身份，禁止回退共享 BYOK 目录。
    return undefined;
  }
  if (
    !input.credential.secretsProfileId.trim() ||
    !input.credential.credentialId.trim()
  ) {
    return undefined;
  }
  const key = createCapabilityCredentialKey(input.credential);
  return providerCatalog.byok?.[key];
};

/** 中文：从设置冻结的完整 Binding 读取目录，不再单独猜测来源或凭据。 */
export const getCapabilityModelCatalogForBinding = (input: {
  /** 中文：按能力域、Provider、来源和 BYOK 凭据隔离保存的目录。 */
  catalogs: CapabilityModelCatalogs | null | undefined;
  /** 中文：设置页已冻结并交给执行层的正式能力 Binding。 */
  binding: Pick<
    CapabilityBinding,
    'domain' | 'providerId' | 'source' | 'secretsProfileId' | 'credentialId'
  >;
}): string[] | undefined => {
  const { binding } = input;
  if (binding.source === 'local') {
    return undefined;
  }
  if (binding.source === 'server') {
    return getCapabilityModelCatalog({
      catalogs: input.catalogs,
      domain: binding.domain,
      providerId: binding.providerId,
      source: 'server',
    });
  }
  const secretsProfileId = binding.secretsProfileId?.trim();
  const credentialId = binding.credentialId?.trim();
  if (!secretsProfileId || !credentialId) {
    return undefined;
  }
  return getCapabilityModelCatalog({
    catalogs: input.catalogs,
    domain: binding.domain,
    providerId: binding.providerId,
    source: 'byok',
    credential: { secretsProfileId, credentialId },
  });
};

/** 中文：按明确的来源身份纯函数替换目录快照，不改动其他路由目录。 */
export const replaceCapabilityModelCatalog = (
  current: CapabilityModelCatalogs,
  write: CapabilityModelCatalogWrite
): CapabilityModelCatalogs => {
  if (
    write.source === 'byok' &&
    (!write.credential.secretsProfileId.trim() ||
      !write.credential.credentialId.trim())
  ) {
    return current;
  }
  const next: CapabilityModelCatalogs = { ...current };
  const nextDomain = { ...(current[write.domain] ?? {}) };
  const currentProvider = current[write.domain]?.[write.providerId] ?? {};
  const nextProvider: CapabilityModelCatalogBySource = { ...currentProvider };

  if (write.source === 'server') {
    nextProvider.server = [...write.models];
  } else {
    const byok = { ...(currentProvider.byok ?? {}) };
    byok[createCapabilityCredentialKey(write.credential)] = [...write.models];
    nextProvider.byok = byok;
  }

  nextDomain[write.providerId] = nextProvider;
  next[write.domain] = nextDomain;
  return next;
};

/** 中文：删除一份 BYOK 凭据在单一能力域中的目录，不影响其他凭据或 Server。 */
export const removeCapabilityModelCatalogForCredential = (input: {
  /** 中文：当前按域、Provider、来源和凭据隔离的完整模型目录。 */
  catalogs: CapabilityModelCatalogs;
  /** 中文：待清理模型目录所属的能力域。 */
  domain: CapabilityDomain;
  /** 中文：待清理目录所属的 Provider。 */
  providerId: string;
  /** 中文：已从安全存储删除的凭据身份。 */
  credential: CapabilityCredentialIdentity;
}): CapabilityModelCatalogs => {
  const profileId = input.credential.secretsProfileId.trim();
  const credentialId = input.credential.credentialId.trim();
  if (!profileId || !credentialId) {
    return input.catalogs;
  }

  const currentDomain = input.catalogs[input.domain];
  const currentProvider = currentDomain?.[input.providerId];
  const credentialKey = createCapabilityCredentialKey({
    secretsProfileId: profileId,
    credentialId,
  });
  if (!currentProvider?.byok || !(credentialKey in currentProvider.byok)) {
    return input.catalogs;
  }

  const byok = Object.fromEntries(
    Object.entries(currentProvider.byok).filter(
      ([key]) => key !== credentialKey
    )
  );
  const nextProvider = Object.fromEntries(
    Object.entries(currentProvider).filter(([source]) => source !== 'byok')
  ) as CapabilityModelCatalogBySource;
  if (Object.keys(byok).length > 0) {
    nextProvider.byok = byok;
  }

  const nextDomain = Object.fromEntries(
    Object.entries(currentDomain ?? {}).filter(
      ([provider]) => provider !== input.providerId
    )
  ) as NonNullable<CapabilityModelCatalogs[CapabilityDomain]>;
  if (Object.keys(nextProvider).length > 0) {
    nextDomain[input.providerId] = nextProvider;
  }

  const nextCatalogs = Object.fromEntries(
    Object.entries(input.catalogs).filter(([domain]) => domain !== input.domain)
  ) as CapabilityModelCatalogs;
  if (Object.keys(nextDomain).length > 0) {
    nextCatalogs[input.domain] = nextDomain;
  }
  return nextCatalogs;
};

/**
 * 中文：迁移持久化目录；旧的 Provider/source BYOK 缓存没有凭据来源，必须丢弃，
 * 同时保留已经明确归属 Server 的目录和新格式中可校验的 BYOK 凭据目录。
 */
export const normalizeCapabilityModelCatalogs = (
  value: unknown
): CapabilityModelCatalogs => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const next: CapabilityModelCatalogs = {};
  for (const domain of ['ai', 'embedding', 'stt', 'ocr', 'tts'] as const) {
    const rawDomain = (value as Record<string, unknown>)[domain];
    if (
      !rawDomain ||
      typeof rawDomain !== 'object' ||
      Array.isArray(rawDomain)
    ) {
      continue;
    }
    const nextDomain: NonNullable<CapabilityModelCatalogs[typeof domain]> = {};
    for (const [providerId, rawCatalog] of Object.entries(
      rawDomain as Record<string, unknown>
    )) {
      if (
        !rawCatalog ||
        typeof rawCatalog !== 'object' ||
        Array.isArray(rawCatalog)
      ) {
        continue;
      }
      const entry = rawCatalog as Record<string, unknown>;
      const normalized: CapabilityModelCatalogBySource = {};
      if (
        Array.isArray(entry.server) &&
        entry.server.every(item => typeof item === 'string')
      ) {
        normalized.server = [...entry.server];
      }
      if (
        entry.byok &&
        typeof entry.byok === 'object' &&
        !Array.isArray(entry.byok)
      ) {
        const credentials: Record<string, string[]> = {};
        for (const [credentialKey, models] of Object.entries(
          entry.byok as Record<string, unknown>
        )) {
          if (
            isCapabilityCredentialKey(credentialKey) &&
            Array.isArray(models) &&
            models.every(model => typeof model === 'string')
          ) {
            credentials[credentialKey] = [...models];
          }
        }
        if (Object.keys(credentials).length > 0) {
          normalized.byok = credentials;
        }
      }
      if (normalized.server || normalized.byok) {
        nextDomain[providerId] = normalized;
      }
    }
    if (Object.keys(nextDomain).length > 0) {
      next[domain] = nextDomain;
    }
  }
  return next;
};
