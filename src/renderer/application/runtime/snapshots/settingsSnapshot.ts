import { selectSearchableKnowledgeBaseIds } from 'lib/memory/knowledgeBase';
// Settings snapshot helpers for renderer runtime wiring.
import type { MemoryConfig } from 'renderer/application/state/interviewState';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { resolveCapabilitySelectionBinding } from 'shared/capabilities/capabilitySelection';

const DEFAULT_AI_MAX_CONCURRENT_REQUESTS = 4;
const MIN_AI_MAX_CONCURRENT_REQUESTS = 1;
const MAX_AI_MAX_CONCURRENT_REQUESTS = 16;

const normalizeAiMaxConcurrentRequests = (value: unknown): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const normalized = Math.floor(value);
  if (normalized < MIN_AI_MAX_CONCURRENT_REQUESTS) {
    return null;
  }
  return Math.min(normalized, MAX_AI_MAX_CONCURRENT_REQUESTS);
};

/**
 * Returns the current memory configuration snapshot.
 */
export const getMemoryConfigSnapshot = (): MemoryConfig => {
  const settings = useSettingsStore.getState();
  const selection = settings.capabilitySelectionByDomain.embedding;
  const binding = resolveCapabilitySelectionBinding(
    selection,
    Object.values(settings.capabilityBindingsById)
  );
  const knowledgeBaseIds = selectSearchableKnowledgeBaseIds(
    settings.knowledgeBases,
    {
      providerId: binding?.providerId ?? null,
      model: selection?.modelId ?? binding?.modelId ?? '',
    }
  );
  const longTermEnabled =
    settings.longTermMemoryEnabled && knowledgeBaseIds.length > 0;
  return {
    shortTermEnabled: settings.shortTermMemoryEnabled,
    longTermEnabled,
    shortTermN: settings.shortTermMemoryCount,
    longTermTopK: settings.longTermMemoryTopK,
    knowledgeBaseIds,
  };
};

/**
 * Returns the current AI request timeout in milliseconds.
 */
export const getAiRequestTimeoutMsSnapshot = (): number =>
  useSettingsStore.getState().aiRequestTimeoutMs;

/**
 * Returns current editable system prompt snapshot.
 */
export const getSystemPromptSnapshot = (): string =>
  useSettingsStore.getState().systemPrompt;

/**
 * 中文：读取客户端本地的 AI 并发上限。
 * 服务端容量不是客户端准入规则；服务端可以拒绝单个请求，但客户端仍
 * 必须提交彼此独立的卡片，并在各自作用域渲染返回结果。
 */
export const getAiMaxConcurrentRequestsSnapshot = (): number => {
  const local = normalizeAiMaxConcurrentRequests(
    useSettingsStore.getState().aiMaxConcurrentRequests
  );
  if (local !== null) {
    return local;
  }
  return DEFAULT_AI_MAX_CONCURRENT_REQUESTS;
};
