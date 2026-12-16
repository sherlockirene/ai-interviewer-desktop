// BYOK key summary hook for provider cards in settings.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DomainProviderSets } from 'renderer/features/settings/model/providerDomain';
import {
  isEmbeddingProviderId,
  isOcrProviderId,
  isSttProviderId,
} from 'renderer/features/settings/model/providerDomain';
import { DOMAIN_PROVIDER_IDS } from 'renderer/features/settings/model/providerDomainRegistry';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type {
  ByokProfileProviderSnapshot,
  ByokSecretCredentialReference,
  ByokSecretCredentialSummary,
} from 'shared/secrets/types';

type UseByokKeysSummaryInput = {
  activeProfileId: string;
  refreshNonce?: number;
  /** 中文：凭据被初选或切换时，请验证层按能力域补齐其缺失模型目录。 */
  onCredentialSelected?: (
    /** 中文：被选择凭据所属的 Provider。 */
    providerId: AiProviderId,
    /** 中文：本次选择的稳定凭据 ID，不包含任何密钥明文。 */
    credentialId: string,
    /** 中文：该凭据所属安全档案。 */
    profileId: string,
    /** 中文：选择凭据的模型能力域。 */
    domain: 'ai' | 'embedding'
  ) => void | Promise<void>;
  onByokKeysEmpty?: (providerId: AiProviderId) => void;
  onByokProvidersChange?: (
    /** 中文：当前档案中已验证可用的 AI Provider 列表。 */
    providers: AiProviderId[],
    /** 中文：当前档案按 Provider 记录的正式 key ID，不含明文密钥。 */
    selectedKeyIds: ByokSelectedKeyIds
  ) => void;
  onByokProvidersByDomainChange?: (
    /** 中文：当前档案各能力域中可用的 BYOK Provider 列表。 */
    providersByDomain: DomainProviderSets,
    /** 中文：当前档案按 AI/Embedding 域隔离的正式 key ID。 */
    selectedKeyIdsByDomain: ByokSelectedKeyIdsByDomain
  ) => void;
};

/** 中文：区分系统安全存储不可访问与其他凭据摘要读取失败。 */
export type ByokCredentialSnapshotError =
  | 'credential_storage_unavailable'
  | 'credential_read_failed';

/** 中文：按 Provider 保存的当前 BYOK 档案所选非敏感 key ID。 */
export type ByokSelectedKeyIds = Record<AiProviderId, string>;

/** 中文：按模型能力域隔离的当前 BYOK 档案所选非敏感 key ID。 */
export type ByokSelectedKeyIdsByDomain = {
  /** 中文：AI 文本生成能力对应的 Provider→key ID 映射。 */
  ai: ByokSelectedKeyIds;
  /** 中文：Embedding 能力对应的 Provider→key ID 映射。 */
  embedding: ByokSelectedKeyIds;
};

export type UseByokKeysSummaryOutput = {
  /** 中文：摘要读取失败原因；非空时不可将摘要空列表解释为无凭据。 */
  credentialSnapshotError: ByokCredentialSnapshotError | null;
  /** 中文：删除明确指定的凭据，不要求先切换当前选择。 */
  deleteCredential: (target: ByokSecretCredentialReference) => Promise<void>;
  /** 中文：按 Provider 统一提供安全存储中的非敏感凭据摘要。 */
  summaries: Record<string, ByokSecretCredentialSummary[]>;
  selectedKeyIdByAiProvider: Record<AiProviderId, string>;
  selectedKeyIdByEmbeddingProvider: Record<AiProviderId, string>;
  setSelectedKeyId: (
    providerId: AiProviderId,
    keyId: string,
    domain?: 'ai' | 'embedding'
  ) => void;
  copySelectedKey: (
    providerId: AiProviderId,
    domain?: 'ai' | 'embedding'
  ) => Promise<void>;
  deleteSelectedKey: (
    providerId: AiProviderId,
    domain?: 'ai' | 'embedding'
  ) => Promise<void>;
};

const AI_PROVIDERS = [...DOMAIN_PROVIDER_IDS.ai] as AiProviderId[];

const buildEmptySummaries = (): Record<string, ByokSecretCredentialSummary[]> =>
  AI_PROVIDERS.reduce(
    (accumulator, providerId) => {
      accumulator[providerId] = [];
      return accumulator;
    },
    {} as Record<string, ByokSecretCredentialSummary[]>
  );

const buildEmptySelectedIds = (): Record<AiProviderId, string> =>
  AI_PROVIDERS.reduce(
    (accumulator, providerId) => {
      accumulator[providerId] = '';
      return accumulator;
    },
    {} as Record<AiProviderId, string>
  );

const EMPTY_SUMMARIES: Record<string, ByokSecretCredentialSummary[]> =
  buildEmptySummaries();
const EMPTY_SELECTED_IDS: Record<AiProviderId, string> =
  buildEmptySelectedIds();

const resolveByokSecretsApi = () =>
  typeof window === 'undefined' ? undefined : window.App?.byokSecrets;

const resolveCredentialSnapshotError = (
  /** 中文：安全存储 IPC 返回的脱敏错误对象。 */
  error: unknown
): ByokCredentialSnapshotError =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === 'encryption_unavailable'
    ? 'credential_storage_unavailable'
    : 'credential_read_failed';

const isAiProvider = (value: string): value is AiProviderId =>
  AI_PROVIDERS.includes(value as AiProviderId);

type ByokSelectionState = Record<AiProviderId, string>;

type ByokSelectionByProfile = Record<
  string,
  { ai: ByokSelectionState; embedding: ByokSelectionState }
>;

const mapProfileSnapshotsToState = (
  snapshots: ByokProfileProviderSnapshot[]
): {
  summaries: Record<string, ByokSecretCredentialSummary[]>;
  selected: Record<AiProviderId, string>;
  providers: AiProviderId[];
  providersByDomain: DomainProviderSets;
} => {
  const summaries: Record<string, ByokSecretCredentialSummary[]> = {
    ...EMPTY_SUMMARIES,
  };
  const selected: Record<AiProviderId, string> = { ...EMPTY_SELECTED_IDS };
  const providers: AiProviderId[] = [];
  const providersByDomain: DomainProviderSets = {
    ai: [],
    embedding: [],
    stt: [],
    tts: [],
    ocr: [],
  };
  for (const snapshot of snapshots) {
    if (snapshot.credentialSummaries.length > 0) {
      summaries[snapshot.providerId] = snapshot.credentialSummaries;
    }
    if (snapshot.credentialSummaries.length === 0) {
      continue;
    }
    if (isAiProvider(snapshot.providerId)) {
      const hasStoredSelection =
        snapshot.lastUsedCredentialId !== null &&
        snapshot.credentialSummaries.some(
          item => item.credentialId === snapshot.lastUsedCredentialId
        );
      selected[snapshot.providerId] = hasStoredSelection
        ? (snapshot.lastUsedCredentialId ?? '')
        : (snapshot.credentialSummaries[0]?.credentialId ?? '');
      providers.push(snapshot.providerId);
      providersByDomain.ai.push(snapshot.providerId);
    }
    if (isEmbeddingProviderId(snapshot.providerId)) {
      providersByDomain.embedding.push(snapshot.providerId);
    }
    if (isSttProviderId(snapshot.providerId)) {
      providersByDomain.stt.push(snapshot.providerId);
    }
    if (isOcrProviderId(snapshot.providerId)) {
      providersByDomain.ocr.push(snapshot.providerId);
    }
  }
  return { summaries, selected, providers, providersByDomain };
};

const normalizeSelectionState = (
  baseSelected: ByokSelectionState,
  summaries: Readonly<Record<string, ByokSecretCredentialSummary[]>>,
  cached?: Partial<ByokSelectionState>
): ByokSelectionState => {
  const next: ByokSelectionState = { ...baseSelected };
  for (const providerId of AI_PROVIDERS) {
    const keys = summaries[providerId] ?? [];
    const cachedKeyId = cached?.[providerId];
    if (!cachedKeyId) {
      continue;
    }
    if (keys.some(item => item.credentialId === cachedKeyId)) {
      next[providerId] = cachedKeyId;
    }
  }
  return next;
};

/**
 * 管理 BYOK 模式下的 key summary，避免明文进入 renderer 状态。
 */
export const useByokKeysSummary = (
  input: UseByokKeysSummaryInput
): UseByokKeysSummaryOutput => {
  const [summaries, setSummaries] = useState(EMPTY_SUMMARIES);
  const [credentialSnapshotError, setCredentialSnapshotError] =
    useState<ByokCredentialSnapshotError | null>(null);
  const [selectedKeyIdByAiProvider, setSelectedKeyIdByAiProvider] =
    useState(EMPTY_SELECTED_IDS);
  const [
    selectedKeyIdByEmbeddingProvider,
    setSelectedKeyIdByEmbeddingProvider,
  ] = useState(EMPTY_SELECTED_IDS);
  const latestProfileIdRef = useRef(input.activeProfileId);
  const refreshRequestIdRef = useRef(0);
  const selectionByProfileRef = useRef<ByokSelectionByProfile>({});

  const onByokProvidersChangeRef = useRef(input.onByokProvidersChange);
  const onByokProvidersByDomainChangeRef = useRef(
    input.onByokProvidersByDomainChange
  );
  const onByokKeysEmptyRef = useRef(input.onByokKeysEmpty);
  const onCredentialSelectedRef = useRef(input.onCredentialSelected);

  useEffect(() => {
    onByokProvidersChangeRef.current = input.onByokProvidersChange;
  }, [input.onByokProvidersChange, onByokProvidersChangeRef]);

  useEffect(() => {
    onByokProvidersByDomainChangeRef.current =
      input.onByokProvidersByDomainChange;
  }, [input.onByokProvidersByDomainChange, onByokProvidersByDomainChangeRef]);

  useEffect(() => {
    onByokKeysEmptyRef.current = input.onByokKeysEmpty;
  }, [input.onByokKeysEmpty, onByokKeysEmptyRef]);

  useEffect(() => {
    onCredentialSelectedRef.current = input.onCredentialSelected;
  }, [input.onCredentialSelected]);

  useEffect(() => {
    latestProfileIdRef.current = input.activeProfileId;
  }, [input.activeProfileId]);

  const refreshProfileSnapshot = useCallback(async () => {
    const targetProfileId = input.activeProfileId;
    const requestId = refreshRequestIdRef.current + 1;
    refreshRequestIdRef.current = requestId;
    const isStaleResult = () =>
      requestId !== refreshRequestIdRef.current ||
      latestProfileIdRef.current !== targetProfileId;
    const api = resolveByokSecretsApi();
    if (!api?.listProfileProviderSnapshots) {
      if (isStaleResult()) {
        const emptyMapped = mapProfileSnapshotsToState([]);
        return emptyMapped;
      }
      setSummaries(EMPTY_SUMMARIES);
      setSelectedKeyIdByAiProvider(EMPTY_SELECTED_IDS);
      setSelectedKeyIdByEmbeddingProvider(EMPTY_SELECTED_IDS);
      setCredentialSnapshotError('credential_read_failed');
      onByokProvidersChangeRef.current?.([], EMPTY_SELECTED_IDS);
      const emptyMapped = mapProfileSnapshotsToState([]);
      onByokProvidersByDomainChangeRef.current?.(
        emptyMapped.providersByDomain,
        {
          ai: EMPTY_SELECTED_IDS,
          embedding: EMPTY_SELECTED_IDS,
        }
      );
      return emptyMapped;
    }
    let snapshots: ByokProfileProviderSnapshot[];
    try {
      snapshots = await api.listProfileProviderSnapshots(targetProfileId);
    } catch (error) {
      if (isStaleResult()) {
        return mapProfileSnapshotsToState([]);
      }
      setCredentialSnapshotError(resolveCredentialSnapshotError(error));
      setSummaries(EMPTY_SUMMARIES);
      setSelectedKeyIdByAiProvider(EMPTY_SELECTED_IDS);
      setSelectedKeyIdByEmbeddingProvider(EMPTY_SELECTED_IDS);
      return mapProfileSnapshotsToState([]);
    }
    const mapped = mapProfileSnapshotsToState(snapshots);
    if (isStaleResult()) {
      return mapped;
    }
    setCredentialSnapshotError(null);
    const cachedSelection = selectionByProfileRef.current[targetProfileId];
    const nextAiSelection = normalizeSelectionState(
      mapped.selected,
      mapped.summaries,
      cachedSelection?.ai
    );
    const nextEmbeddingSelection = normalizeSelectionState(
      mapped.selected,
      mapped.summaries,
      cachedSelection?.embedding
    );
    selectionByProfileRef.current[targetProfileId] = {
      ai: nextAiSelection,
      embedding: nextEmbeddingSelection,
    };
    setSummaries(mapped.summaries);
    setSelectedKeyIdByAiProvider(nextAiSelection);
    setSelectedKeyIdByEmbeddingProvider(nextEmbeddingSelection);
    onByokProvidersChangeRef.current?.(mapped.providers, nextAiSelection);
    onByokProvidersByDomainChangeRef.current?.(mapped.providersByDomain, {
      ai: nextAiSelection,
      embedding: nextEmbeddingSelection,
    });
    for (const providerId of AI_PROVIDERS) {
      const aiCredentialId = nextAiSelection[providerId]?.trim();
      if (aiCredentialId) {
        void onCredentialSelectedRef.current?.(
          providerId,
          aiCredentialId,
          targetProfileId,
          'ai'
        );
      }
      const embeddingCredentialId = nextEmbeddingSelection[providerId]?.trim();
      if (embeddingCredentialId) {
        void onCredentialSelectedRef.current?.(
          providerId,
          embeddingCredentialId,
          targetProfileId,
          'embedding'
        );
      }
    }
    return mapped;
  }, [input.activeProfileId]);

  useEffect(() => {
    void (async () => {
      await refreshProfileSnapshot();
    })();
  }, [refreshProfileSnapshot, input.activeProfileId, input.refreshNonce]);

  const setSelectedKeyId = useCallback(
    (
      providerId: AiProviderId,
      keyId: string,
      domain: 'ai' | 'embedding' = 'ai'
    ) => {
      if (domain === 'embedding') {
        setSelectedKeyIdByEmbeddingProvider(state => ({
          ...state,
          [providerId]: keyId,
        }));
        const currentProfile = selectionByProfileRef.current[
          input.activeProfileId
        ] ?? {
          ai: { ...EMPTY_SELECTED_IDS },
          embedding: { ...EMPTY_SELECTED_IDS },
        };
        selectionByProfileRef.current[input.activeProfileId] = {
          ...currentProfile,
          embedding: {
            ...currentProfile.embedding,
            [providerId]: keyId,
          },
        };
      } else {
        setSelectedKeyIdByAiProvider(state => ({
          ...state,
          [providerId]: keyId,
        }));
        const currentProfile = selectionByProfileRef.current[
          input.activeProfileId
        ] ?? {
          ai: { ...EMPTY_SELECTED_IDS },
          embedding: { ...EMPTY_SELECTED_IDS },
        };
        selectionByProfileRef.current[input.activeProfileId] = {
          ...currentProfile,
          ai: {
            ...currentProfile.ai,
            [providerId]: keyId,
          },
        };
      }
      const api = resolveByokSecretsApi();
      if (!keyId) {
        return;
      }
      void onCredentialSelectedRef.current?.(
        providerId,
        keyId,
        input.activeProfileId,
        domain
      );
      if (!api || domain !== 'ai') {
        return;
      }
      void (async () => {
        await api.setLastUsedCredentialId(
          providerId,
          keyId,
          input.activeProfileId
        );
      })();
    },
    [input.activeProfileId]
  );

  const copySelectedKey = useCallback(
    async (
      providerId: AiProviderId,
      domain: 'ai' | 'embedding' = 'ai'
    ): Promise<void> => {
      const selectedKeyId =
        domain === 'embedding'
          ? selectedKeyIdByEmbeddingProvider[providerId]
          : selectedKeyIdByAiProvider[providerId];
      if (!selectedKeyId) {
        return;
      }
      const api = resolveByokSecretsApi();
      if (!api) {
        return;
      }
      const result = await api.readDefaultCredentialValue(
        providerId,
        selectedKeyId,
        input.activeProfileId
      );
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        return;
      }
      // 仅复制到剪贴板，不在 renderer 内缓存明文。
      await navigator.clipboard.writeText(result.value);
    },
    [
      selectedKeyIdByAiProvider,
      selectedKeyIdByEmbeddingProvider,
      input.activeProfileId,
    ]
  );

  const deleteCredential = useCallback(
    async (
      /** 中文：点击操作时冻结的非敏感凭据身份。 */ target: ByokSecretCredentialReference
    ): Promise<void> => {
      const { providerId, credentialId, secretsProfileId } = target;
      if (
        !providerId.trim() ||
        !credentialId.trim() ||
        !secretsProfileId.trim()
      )
        throw new Error('invalid_args');
      const api = resolveByokSecretsApi();
      if (!api) {
        throw new Error('byok_secrets_unavailable');
      }
      await api.removeCredential(providerId, credentialId, secretsProfileId);
      const settings = useSettingsStore.getState();
      // 中文：安全存储确认删除成功后，统一移除该凭据的路由和模型发现快照。
      settings.removeByokCredentialReferences(providerId, {
        secretsProfileId,
        credentialId,
      });
      const mapped = await refreshProfileSnapshot();
      const latestKeys = mapped.summaries[providerId] ?? [];
      if (
        isAiProvider(providerId) &&
        secretsProfileId === input.activeProfileId &&
        latestKeys.length === 0 &&
        onByokKeysEmptyRef.current
      ) {
        onByokKeysEmptyRef.current(providerId);
      }
    },
    [input.activeProfileId, refreshProfileSnapshot, onByokKeysEmptyRef]
  );

  /** 中文：卡片把当前选中身份转成同一个精确删除动作，不再维护第二份删除流程。 */
  const deleteSelectedKey = useCallback(
    async (
      providerId: AiProviderId,
      domain: 'ai' | 'embedding' = 'ai'
    ): Promise<void> => {
      const credentialId =
        domain === 'embedding'
          ? selectedKeyIdByEmbeddingProvider[providerId]
          : selectedKeyIdByAiProvider[providerId];
      if (credentialId)
        await deleteCredential({
          providerId,
          credentialId,
          secretsProfileId: input.activeProfileId.trim() || 'default',
        });
    },
    [
      deleteCredential,
      input.activeProfileId,
      selectedKeyIdByAiProvider,
      selectedKeyIdByEmbeddingProvider,
    ]
  );

  return useMemo(
    () => ({
      credentialSnapshotError,
      summaries,
      selectedKeyIdByAiProvider,
      selectedKeyIdByEmbeddingProvider,
      setSelectedKeyId,
      copySelectedKey,
      deleteSelectedKey,
      deleteCredential,
    }),
    [
      credentialSnapshotError,
      summaries,
      selectedKeyIdByAiProvider,
      selectedKeyIdByEmbeddingProvider,
      setSelectedKeyId,
      copySelectedKey,
      deleteSelectedKey,
      deleteCredential,
    ]
  );
};

export type { UseByokKeysSummaryInput };
