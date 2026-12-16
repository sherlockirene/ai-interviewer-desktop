import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { getSttCredentialRestoreFields } from 'shared/stt/providerCapabilities';
/** 中文：凭据缓存的生命周期身份，复位后禁止旧异步请求重新写入。 */
let credentialGeneration = 0;

/** 中文：运行时恢复任意 STT BYOK 所需的最小安全存储接口。 */
export type SttCredentialSecretsApi = {
  /** 中文：仅按字段读取安全存储中的明文凭据。 */
  revealCredentialField: (
    /** 中文：凭据所属 Provider。 */
    providerId: string,
    /** 中文：凭据标识。 */
    credentialId: string,
    /** 中文：要读取的字段名。 */
    field: string,
    /** 中文：本次 Binding 冻结的安全凭据配置档。 */
    profileId: string
  ) => Promise<{ value: string }>;
};

/** 中文：已通过设置页验证、可供冻结路由读取的通用 STT 凭据快照。 */
export type ValidatedSttCredentialSnapshot = {
  /** 中文：凭据所属的 STT Provider。 */
  providerId: string;
  /** 中文：完整能力绑定冻结的安全存储档案 ID。 */
  secretsProfileId: string;
  /** 中文：完整能力绑定冻结的具体凭据 ID。 */
  credentialId: string;
  /** 中文：Provider Adapter 专属字段；只保存在运行时内存。 */
  config: Readonly<Record<string, unknown>>;
};

/** 中文：从安全存储读出的凭据结果；尚未转换成运行时档案引用。 */
export type RestoredSttCredentialSnapshot = {
  /** 中文：恢复结果所属的 STT Provider。 */
  providerId: string;
  /** 中文：安全存储中实际读取的配置档 ID。 */
  secretsProfileId: string;
  /** 中文：安全存储中实际读取的凭据标识。 */
  credentialId: string;
  /** 中文：按能力声明读取的 Provider 专属凭据字段。 */
  config: Readonly<Record<string, string>>;
};

const validatedSttCredentialSnapshots = new Map<
  string,
  ValidatedSttCredentialSnapshot
>();

/** 中文：按 Provider、安全档案和具体凭据生成无歧义的运行时缓存键。 */
export const createSttCredentialRuntimeKey = (input: {
  /** 中文：凭据所属的 STT Provider。 */
  providerId: string;
  /** 中文：安全存储中的实际档案 ID。 */
  secretsProfileId: string;
  /** 中文：安全存储中的实际凭据 ID。 */
  credentialId: string;
}): string =>
  [input.providerId, input.secretsProfileId, input.credentialId]
    .map(value => encodeURIComponent(value.trim()))
    .join(':');

/** 中文：缓存一套已经由设置层验证成功的 STT 凭据，不参与选择和网络验证。 */
export const cacheValidatedSttCredentialSnapshot = (
  /** 中文：待缓存的 Provider、凭据档案和不透明运行配置。 */
  input: ValidatedSttCredentialSnapshot
): void => {
  const runtimeKey = createSttCredentialRuntimeKey(input);
  if (
    !input.providerId.trim() ||
    !input.secretsProfileId.trim() ||
    !input.credentialId.trim()
  ) {
    return;
  }
  validatedSttCredentialSnapshots.set(runtimeKey, {
    providerId: input.providerId,
    secretsProfileId: input.secretsProfileId.trim(),
    credentialId: input.credentialId.trim(),
    config: Object.freeze({ ...input.config }),
  });
};

/** 中文：凭据档案已从所有 Binding 移除后，同步清掉进程内的明文配置快照。 */
export const removeValidatedSttCredentialSnapshot = (
  /** 中文：需要从安全运行时缓存中删除的精确 Provider/档案/凭据组合。 */
  input: Pick<
    ValidatedSttCredentialSnapshot,
    'providerId' | 'secretsProfileId' | 'credentialId'
  >
): void => {
  validatedSttCredentialSnapshots.delete(createSttCredentialRuntimeKey(input));
};

/** 中文：返回按冻结凭据身份隔离的运行配置，供设置边界生成冻结 Route。 */
export const getSttCredentialRuntimeConfigsByCredential = (): Readonly<
  Record<string, Readonly<Record<string, unknown>>>
> =>
  Object.freeze(
    Object.fromEntries(
      Array.from(validatedSttCredentialSnapshots.values()).map(snapshot => [
        createSttCredentialRuntimeKey(snapshot),
        snapshot.config,
      ])
    )
  );

const resolveWindowSecretsApi = (): SttCredentialSecretsApi | undefined =>
  typeof window === 'undefined' ? undefined : window.App?.byokSecrets;

/**
 * 只恢复“设置页已经验证成功”的 STT BYOK 凭据。
 *
 * 这里不做网络验证、不选择 Provider，也不改变设置来源；它只是把安全存储
 * 中已保存的凭据恢复到运行时需要的内存快照，供设置路由冻结使用。
 */
export const restoreValidatedSttCredentials = async (input: {
  /** 中文：设置页冻结的 STT Provider 标识。 */
  providerId: string;
  /** 中文：设置页冻结的能力来源；只有 BYOK 允许读取本地密钥。 */
  source: 'byok' | 'server' | 'local' | undefined;
  /** 中文：当前完整 STT 能力绑定冻结的安全存储档案 ID。 */
  secretsProfileId?: string | null;
  /** 中文：当前完整 STT 能力绑定冻结的具体凭据 ID。 */
  credentialId?: string | null;
  /** 中文：设置单例中该 Provider + Service + 凭据 Binding 的验证事实。 */
  bindingValidation: 'valid' | 'invalid' | 'unknown' | undefined;
  /** 中文：按 Service 声明得出的需要恢复的共同字段。 */
  requiredFields: readonly string[];
  /** 中文：可注入的安全存储接口；缺省读取 preload 暴露的接口。 */
  api?: SttCredentialSecretsApi;
}): Promise<RestoredSttCredentialSnapshot | null> => {
  const generation = credentialGeneration;
  if (
    input.source !== 'byok' ||
    input.bindingValidation !== 'valid' ||
    !input.secretsProfileId?.trim() ||
    !input.credentialId?.trim() ||
    input.requiredFields.length === 0
  ) {
    return null;
  }

  const api = input.api ?? resolveWindowSecretsApi();
  if (!api) {
    return null;
  }
  const secretsProfileId = input.secretsProfileId.trim();

  try {
    const credentialId = input.credentialId.trim();
    const entries = await Promise.all(
      input.requiredFields.map(
        async field =>
          [
            field,
            await api.revealCredentialField(
              input.providerId,
              credentialId,
              field,
              secretsProfileId
            ),
          ] as const
      )
    );
    if (
      generation !== credentialGeneration ||
      entries.some(([, result]) => !result.value.trim())
    ) {
      return null;
    }
    const config = Object.fromEntries(
      entries.map(([field, result]) => [field, result.value])
    );
    const restored = {
      providerId: input.providerId,
      secretsProfileId,
      credentialId,
      config,
    };
    cacheValidatedSttCredentialSnapshot({
      /** 中文：恢复的凭据只归属于设置 Binding 指定的 Provider。 */
      providerId: input.providerId,
      /** 中文：运行时缓存使用设置冻结的安全存储档案 ID。 */
      secretsProfileId,
      /** 中文：运行时缓存使用设置冻结的具体凭据 ID。 */
      credentialId,
      /** 中文：仅缓存安全存储按声明字段恢复的凭据。 */
      config,
    });
    return restored;
  } catch {
    // 中文：安全存储读取失败只代表当前凭据无法恢复，交给设置/运行时错误边界处理。
    return null;
  }
};

let sttCredentialBootstrapPromise: Promise<void> | null = null;

const waitForSettingsHydration = async (): Promise<void> => {
  const persist = useSettingsStore.persist;
  if (persist.hasHydrated()) {
    return;
  }
  await new Promise<void>(resolve => {
    let unsubscribe = () => {};
    const finish = () => {
      unsubscribe();
      resolve();
    };
    unsubscribe = persist.onFinishHydration(finish);
    if (persist.hasHydrated()) {
      finish();
    }
  });
};

/**
 * 应用级初始化：在任何业务页面可以创建 STT 路由前恢复已验证凭据。
 * 同一窗口只执行一次，避免设置页和主页面分别读取并形成两套恢复逻辑。
 */
export const initializeSttCredentialRuntime = (): Promise<void> => {
  if (sttCredentialBootstrapPromise) {
    return sttCredentialBootstrapPromise;
  }
  sttCredentialBootstrapPromise = (async () => {
    const generation = credentialGeneration;
    await waitForSettingsHydration();
    if (generation !== credentialGeneration) return;
    const settings = useSettingsStore.getState();
    const selectedSttBinding = settings.capabilitySelectionByDomain.stt
      ? settings.capabilityBindingsById[
          settings.capabilitySelectionByDomain.stt.bindingId
        ]
      : undefined;
    const selectedSttProviderId = selectedSttBinding?.providerId;
    const selectedSttSecretsProfileId =
      selectedSttBinding?.source === 'byok'
        ? selectedSttBinding.secretsProfileId
        : undefined;
    const selectedSttCredentialId =
      selectedSttBinding?.source === 'byok'
        ? selectedSttBinding.credentialId
        : undefined;
    const requiredFields =
      selectedSttProviderId && selectedSttBinding?.serviceId
        ? getSttCredentialRestoreFields(
            selectedSttProviderId,
            selectedSttBinding.serviceId
          )
        : [];
    const snapshot = selectedSttProviderId
      ? await restoreValidatedSttCredentials({
          /** 中文：正式完整选择存在时，以绑定中的 Provider 为唯一运行时来源。 */
          providerId: selectedSttProviderId,
          /** 中文：正式完整选择存在时，以绑定中的来源为唯一运行时来源。 */
          source: selectedSttBinding?.source,
          /** 中文：正式完整选择存在时，按绑定引用的凭据档案恢复密钥。 */
          secretsProfileId: selectedSttSecretsProfileId,
          credentialId: selectedSttCredentialId,
          /** 中文：只有设置单例中当前具体 Service Binding 已验证才恢复。 */
          bindingValidation: selectedSttBinding?.validation,
          /** 中文：字段由当前冻结的 Service 能力声明推导，不按 Provider 猜测。 */
          requiredFields,
        })
      : null;
    if (!snapshot || generation !== credentialGeneration) {
      return;
    }
    const current = useSettingsStore.getState();
    if (
      snapshot.providerId !== 'tencent-asr' ||
      (current.tencentAsrSecretId.trim() && current.tencentAsrSecretKey.trim())
    ) {
      return;
    }
    useSettingsStore.setState({
      ...(typeof snapshot.config.appId === 'string'
        ? { tencentAsrAppId: snapshot.config.appId }
        : {}),
      tencentAsrSecretId: String(snapshot.config.secretId ?? ''),
      tencentAsrSecretKey: String(snapshot.config.secretKey ?? ''),
    });
  })().catch(() => {
    // 中文：初始化失败不得阻断应用启动；后续路由会按设置状态报告不可用。
  });
  return sttCredentialBootstrapPromise;
};

/** 中文：仅供测试或应用重新切换账户时清理启动缓存。 */
export const resetSttCredentialRuntimeForStories = (): void => {
  credentialGeneration += 1;
  sttCredentialBootstrapPromise = null;
  validatedSttCredentialSnapshots.clear();
};
