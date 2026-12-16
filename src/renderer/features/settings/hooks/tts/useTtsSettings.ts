/** 中文：设置 TTS 的目录发现和选择编排；凭据 IO 复用既有发现入口。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getLocalModelsRuntime } from 'renderer/application/runtime/bootstrap/localModelsRuntime';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import type {
  LocalTtsQuery,
  LocalTtsStatus,
  LocalTtsStatusByService,
} from 'shared/tts/ipc';
import { TTS_SERVICE_CAPABILITIES } from 'shared/tts/providerCapabilities';
import type { TtsServiceCapability } from 'shared/tts/providerCapabilities';
import { buildTtsSettingsState } from '../../model/ttsSettingsModel';
import type {
  TtsSettingsDraft,
  TtsSettingsViewState,
} from '../../model/ttsSettingsModel';
import { useTtsVoicePreview } from './useTtsVoicePreview';

/** 中文：读目录不改变 LLM 验证；异步结束时不擅自提交正式 TTS 选择。 */
export const useTtsSettings = (input: {
  summaries: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
  refreshCatalog: (
    providerId: AiProviderId,
    credentialId: string,
    profileId: string,
    domain: 'tts',
    options?: { force?: boolean }
  ) => Promise<void>;
  io: { getLocalStatus: (query?: LocalTtsQuery) => Promise<LocalTtsStatus> };
  runtimeServiceKeys: readonly string[];
  /** 中文：可选扩展服务声明；内置设置默认由 Provider Manifest 提供。 */
  serviceCapabilities?: readonly TtsServiceCapability[];
}): TtsSettingsViewState => {
  const settings = useSettingsStore();
  const [drafts, setDrafts] = useState<TtsSettingsDraft>({});
  const [local, setLocal] = useState<LocalTtsStatusByService>({});
  const [localLoading, setLocalLoading] = useState(true);
  const [loadingKeys, setLoadingKeys] = useState<ReadonlySet<string>>(
    new Set()
  );
  const attempted = useRef(new Set<string>());
  const mounted = useRef(true);
  const profile = settings.byokActiveProfileId;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setDrafts({});
  }, [profile]);
  const probeRevision = useRef(0);
  const services = input.serviceCapabilities ?? TTS_SERVICE_CAPABILITIES;
  const localModelsRuntime = getLocalModelsRuntime();
  const checkLocal = useCallback(() => {
    const revision = ++probeRevision.current;
    setLocal({});
    setLocalLoading(true);
    void Promise.all(
      services
        .filter(service => service.sources.includes('local'))
        .map(
          async service =>
            [
              `${service.providerId}:${service.serviceId}`,
              await Promise.resolve()
                .then(() => input.io.getLocalStatus(service))
                .then(status => {
                  const resource = service.resource
                    ? localModelsRuntime
                        .getState()
                        .models.find(
                          item =>
                            item.model.id === service.resource?.modelId &&
                            item.model.version === service.resource?.version
                        )
                    : undefined;
                  return service.resource && resource?.phase !== 'ready'
                    ? { ...status, ready: false }
                    : status;
                })
                .catch(() => ({ ready: false })),
            ] as const
        )
    ).then(entries => {
      if (mounted.current && revision === probeRevision.current) {
        setLocal(Object.fromEntries(entries));
        setLocalLoading(false);
      }
    });
  }, [input.io, localModelsRuntime, services]);
  useEffect(() => {
    // 中文：只关注 TTS 资源身份、版本和部署阶段，下载字节或 STT 广播不能打断试听。
    const resourceKey = () =>
      JSON.stringify(
        localModelsRuntime
          .getState()
          .models.filter(item => item.model.capability === 'tts')
          .map(item =>
            [item.model.id, item.model.version, item.phase].join(':')
          )
          .sort()
      );
    let previousKey = resourceKey();
    checkLocal();
    const stop = localModelsRuntime.subscribe(() => {
      const nextKey = resourceKey();
      if (nextKey === previousKey) return;
      previousKey = nextKey;
      checkLocal();
    });
    return () => {
      ++probeRevision.current;
      stop();
    };
  }, [checkLocal, localModelsRuntime]);
  const build = (snapshot = useSettingsStore.getState()) =>
    buildTtsSettingsState({
      settings: snapshot,
      summaries: input.summaries,
      drafts,
      runtimeServiceKeys: input.runtimeServiceKeys,
      localStatusByService: local,
      localModels: localModelsRuntime.getState(),
      localLoading,
      loadingKeys,
      serviceCapabilities: input.serviceCapabilities,
    });
  const view = build(settings);
  const preview = useTtsVoicePreview({
    cards: view.cards,
    resolveRoute: key => build().routes[key] ?? null,
  });
  const loadCatalog = (card: (typeof view.cards)[number], force = false) => {
    if (card.source !== 'byok' || !card.credentialId) return;
    const id = JSON.stringify([card.profileId, card.credentialId]);
    if (loadingKeys.has(id)) return;
    attempted.current.add(id);
    setLoadingKeys(previous => new Set([...previous, id]));
    void input
      .refreshCatalog(
        card.providerId as AiProviderId,
        card.credentialId,
        card.profileId,
        'tts',
        { force }
      )
      .catch(() => undefined)
      .finally(() => {
        if (mounted.current)
          setLoadingKeys(
            previous => new Set([...previous].filter(key => key !== id))
          );
      });
  };
  const pending = view.cards.find(
    card =>
      card.source === 'byok' &&
      card.credentialId &&
      !card.modelOptions.length &&
      !attempted.current.has(
        JSON.stringify([card.profileId, card.credentialId])
      )
  );
  useEffect(() => {
    if (pending) loadCatalog(pending);
  }, [pending?.credentialId, pending?.profileId]);
  const updateDraft = (
    key: string,
    patch: NonNullable<TtsSettingsDraft[string]>
  ) =>
    setDrafts(previous => ({
      ...previous,
      [key]: { ...previous[key], ...patch },
    }));
  return {
    cards: view.cards,
    preview,
    onSourceChange: (key, source) => updateDraft(key, { source, model: '' }),
    onCredentialChange: (key, credentialId) =>
      updateDraft(key, { credentialId, model: '' }),
    onModelChange: (key, model) => updateDraft(key, { model }),
    onVoiceChange: (key, voiceId) => {
      const card = build().cards.find(item => item.key === key);
      if (card)
        useSettingsStore
          .getState()
          .setTtsVoice(card.providerId, card.serviceId, voiceId);
    },
    onSelect: key => {
      const latest = useSettingsStore.getState();
      if (latest.byokActiveProfileId !== profile) return;
      const binding = build(latest).bindings[key];
      if (binding) latest.setCapabilityRoute(binding, 'user');
    },
    onRefresh: key => {
      const card = build().cards.find(item => item.key === key);
      if (!card) return;
      if (card.source === 'local') checkLocal();
      else loadCatalog(card, true);
    },
  };
};
