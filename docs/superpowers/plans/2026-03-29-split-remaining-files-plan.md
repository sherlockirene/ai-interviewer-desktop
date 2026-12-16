# 拆分剩余大文件实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将设计文档附录中剩余的 6 个大文件（500+ 行）拆分为更小、职责单一的模块

**Architecture:** 基于设计文档第4节的拆分策略，按版本、domain、职责分层拆分，保持向后兼容的导出

**Tech Stack:** TypeScript, React, Zustand

**Note on Scope:** `providerCatalogSync.test.ts` (1,105 lines) 已在前期任务中完成拆分（拆分为 `providerCatalogSync.ai.test.ts` 和 `providerCatalogSync.stt.test.ts`），本计划专注于剩余的 6 个文件。

---

## 文件结构总览

| 原文件 | 行数 | 拆分策略 | 目标文件数 |
|--------|------|----------|-----------|
| `settingsStoreDefaults.migration.ts` | 732 | 按迁移版本拆分 | 5 |
| `settingsCore.viewModelInput.ts` | 590 | 按 domain 拆分 | 5 |
| `useSettingScreenState.core.ts` | 549 | 提取 effects 和 sections | 4 |
| `useProviderValidation.ts` | 532 | 提取 provider 逻辑到 services | 4 |
| `ResumeContextCard.tsx` | 497 | 提取子组件和 hooks | 4 |
| `JobContextCard.tsx` | 496 | 复用组件，提取特有逻辑 | 2 |

---

## Task 1: 拆分 settingsStoreDefaults.migration.ts

**文件:**
- 源文件: `src/renderer/store/settings/settingsStoreDefaults.migration.ts` (732 lines)
- 目标目录: `src/renderer/store/settings/migrations/`

**分析:**
原文件包含一个大型 `createMigrateSettingsSnapshot` 工厂函数。按功能模块拆分为：
- `v1BaseFields.ts` - 基础字段迁移 (aiProvider, language, sttVadEngine)
- `v2SttTuning.ts` - STT 调优配置迁移
- `v3ProviderSource.ts` - Provider 源和验证状态迁移
- `v4EmbeddingKnowledge.ts` - 嵌入 Provider 和知识库迁移
- `index.ts` - 聚合所有版本

- [ ] **Step 1: 创建 migrations 目录结构**

创建目录: `src/renderer/store/settings/migrations/`

- [ ] **Step 2: 迁移 v1 - 基础字段**

创建: `src/renderer/store/settings/migrations/v1BaseFields.ts`

```typescript
// v1: 基础字段迁移 (aiProvider, language, sttVadEngine)
import type { SettingsSnapshot } from '../settingsStoreDefaults';

export const migrateV1BaseFields = (
  snapshot: Partial<SettingsSnapshot>,
  defaults: SettingsSnapshot
): Partial<SettingsSnapshot> => {
  const legacyProvider = (snapshot as { aiProvider?: string }).aiProvider;
  const rawVadEngine = (snapshot as { sttVadEngine?: string }).sttVadEngine;
  const rawLanguage = (snapshot as { language?: string }).language;

  const nextLanguage =
    rawLanguage === 'zh-CN' || rawLanguage === 'en'
      ? rawLanguage
      : defaults.language;

  return {
    ...snapshot,
    aiProvider: legacyProvider ?? defaults.aiProvider,
    sttVadEngine: rawVadEngine ?? defaults.sttVadEngine,
    language: nextLanguage,
  };
};
```

- [ ] **Step 3: 迁移 v2 - STT 调优配置**

创建: `src/renderer/store/settings/migrations/v2SttTuning.ts`

```typescript
// v2: STT 调优配置迁移
import { normalizeSttTuningConfig } from 'shared/stt/sttTuningConfig';
import {
  resolveSttTuningPresetId,
  STT_TUNING_PRESET_IDS,
  type SttTuningPresetResolvedId,
} from 'shared/stt/sttTuningPresets';
import type { SettingsSnapshot } from '../settingsStoreDefaults';

export const migrateV2SttTuning = (
  snapshot: Partial<SettingsSnapshot>,
  defaults: SettingsSnapshot
): Partial<SettingsSnapshot> => {
  const normalizedSttTuningConfig = normalizeSttTuningConfig(
    snapshot.sttTuningConfig ?? defaults.sttTuningConfig
  );

  const rawSttTuningPresetSelection = (
    snapshot as { sttTuningPresetSelection?: unknown }
  ).sttTuningPresetSelection;

  const normalizedSttTuningPresetSelection: SttTuningPresetResolvedId =
    rawSttTuningPresetSelection === 'custom' ||
    STT_TUNING_PRESET_IDS.includes(
      rawSttTuningPresetSelection as (typeof STT_TUNING_PRESET_IDS)[number]
    )
      ? (rawSttTuningPresetSelection as SttTuningPresetResolvedId)
      : resolveSttTuningPresetId(normalizedSttTuningConfig);

  const rawSttTuningProfileSnapshots = (
    snapshot as {
      sttTuningProfileSnapshots?: Partial<
        Record<SttTuningPresetResolvedId, Partial<SettingsSnapshot['sttTuningConfig']>>
      >;
    }
  ).sttTuningProfileSnapshots;

  const normalizedSttTuningProfileSnapshots: SettingsSnapshot['sttTuningProfileSnapshots'] = {
    balanced: normalizeSttTuningConfig(
      rawSttTuningProfileSnapshots?.balanced ?? defaults.sttTuningProfileSnapshots.balanced
    ),
    'noisy-room': normalizeSttTuningConfig(
      rawSttTuningProfileSnapshots?.['noisy-room'] ??
        defaults.sttTuningProfileSnapshots['noisy-room']
    ),
    'soft-voice': normalizeSttTuningConfig(
      rawSttTuningProfileSnapshots?.['soft-voice'] ??
        defaults.sttTuningProfileSnapshots['soft-voice']
    ),
    'low-latency': normalizeSttTuningConfig(
      rawSttTuningProfileSnapshots?.['low-latency'] ??
        defaults.sttTuningProfileSnapshots['low-latency']
    ),
    custom: normalizeSttTuningConfig(
      rawSttTuningProfileSnapshots?.custom ?? normalizedSttTuningConfig
    ),
  };

  return {
    ...snapshot,
    sttTuningConfig: normalizedSttTuningConfig,
    sttTuningPresetSelection: normalizedSttTuningPresetSelection,
    sttTuningProfileSnapshots: normalizedSttTuningProfileSnapshots,
  };
};
```

- [ ] **Step 4: 迁移 v3 - Provider 源和验证状态**

创建: `src/renderer/store/settings/migrations/v3ProviderSource.ts`

```typescript
// v3: Provider 源和验证状态迁移
import {
  isBuiltinAiProviderId,
  normalizeAiProviderId,
} from 'shared/ai/providerId';
import type { AiProviderId } from 'shared/ai/types';
import type { EmbeddingProviderId, ProviderSource } from '../useSettingsStore';
import type { SettingsSnapshot } from '../settingsStoreDefaults';

const normalizeBuiltinAiProvider = (
  value: unknown
): AiProviderId | null => {
  const normalized = normalizeAiProviderId(value);
  if (!normalized || !isBuiltinAiProviderId(normalized)) {
    return null;
  }
  return normalized;
};

export const migrateV3ProviderSource = (
  snapshot: Partial<SettingsSnapshot>,
  defaults: SettingsSnapshot
): Partial<SettingsSnapshot> => {
  // Normalize AI provider source
  const source: Partial<Record<string, ProviderSource>> = {
    ...defaults.aiProviderSource,
  };
  const raw = (snapshot as { aiProviderSource?: Record<string, unknown> }).aiProviderSource;
  if (raw && typeof raw === 'object') {
    for (const [providerId, next] of Object.entries(raw)) {
      if (next === 'byok' || next === 'server') {
        const normalized = normalizeBuiltinAiProvider(providerId);
        if (normalized) {
          source[normalized] = next;
        }
      }
    }
  }

  // Normalize AI provider list
  const normalizeAiProviderList = (value: unknown): AiProviderId[] => {
    if (!Array.isArray(value)) return [];
    const next = new Set<AiProviderId>();
    for (const item of value) {
      const normalized = normalizeBuiltinAiProvider(item);
      if (normalized) next.add(normalized);
    }
    return Array.from(next);
  };

  // Normalize last validated at
  const normalizeAiLastValidatedAt = (
    value: unknown
  ): Partial<Record<string, number | null>> => {
    const result: Partial<Record<string, number | null>> = {
      ...defaults.aiLastValidatedAt,
    };
    if (!value || typeof value !== 'object') return result;
    const raw = value as Record<string, unknown>;
    for (const [providerId, next] of Object.entries(raw)) {
      if (typeof next === 'number' || next === null) {
        const normalized = normalizeBuiltinAiProvider(providerId);
        if (normalized) result[normalized] = next;
      }
    }
    return result;
  };

  return {
    ...snapshot,
    aiProviderSource: source,
    aiAvailableProviders: normalizeAiProviderList(snapshot.aiAvailableProviders),
    aiLastValidatedAt: normalizeAiLastValidatedAt(snapshot.aiLastValidatedAt),
  };
};
```

- [ ] **Step 5: 迁移 v4 - 嵌入 Provider 和知识库**

创建: `src/renderer/store/settings/migrations/v4EmbeddingKnowledge.ts`

```typescript
// v4: 嵌入 Provider 和知识库迁移
import { createInterviewKnowledgeBase } from 'lib/memory/knowledgeBase';
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';
import type { EmbeddingProviderId, ProviderSource } from '../useSettingsStore';
import type { SettingsSnapshot } from '../settingsStoreDefaults';

export const migrateV4EmbeddingKnowledge = (
  snapshot: Partial<SettingsSnapshot>,
  defaults: SettingsSnapshot
): Partial<SettingsSnapshot> => {
  // Normalize embedding provider source
  const normalizeEmbeddingProviderSource = (
    value: unknown
  ): Partial<Record<string, ProviderSource>> => {
    const source: Partial<Record<string, ProviderSource>> = {
      ...defaults.embeddingProviderSource,
    };
    if (!value || typeof value !== 'object') return source;
    const raw = value as Record<string, unknown>;
    const apply = (providerId: EmbeddingProviderId) => {
      const next = raw[providerId];
      if (next === 'byok' || next === 'server') {
        source[providerId] = next;
      }
    };
    apply('openai');
    apply('ollama');
    apply('aliyun');
    return source;
  };

  // Ensure interview knowledge base exists
  const storedBases = snapshot.knowledgeBases ?? [];
  const hasInterviewBase = storedBases.some(
    base => base.id === INTERVIEW_KNOWLEDGE_BASE_ID
  );

  const knowledgeBases = hasInterviewBase
    ? storedBases
    : [createInterviewKnowledgeBase(), ...storedBases];

  return {
    ...snapshot,
    embeddingProviderSource: normalizeEmbeddingProviderSource(
      snapshot.embeddingProviderSource
    ),
    knowledgeBases,
  };
};
```

- [ ] **Step 6: 创建聚合入口**

创建: `src/renderer/store/settings/migrations/index.ts`

```typescript
// Migration factory aggregator
import { migrateV1BaseFields } from './v1BaseFields';
import { migrateV2SttTuning } from './v2SttTuning';
import { migrateV3ProviderSource } from './v3ProviderSource';
import { migrateV4EmbeddingKnowledge } from './v4EmbeddingKnowledge';
import type { SettingsSnapshot } from '../settingsStoreDefaults';

export const createMigrateSettingsSnapshot = (defaults: SettingsSnapshot) => {
  return (persisted: unknown): SettingsSnapshot => {
    let snapshot = persisted as Partial<SettingsSnapshot>;

    // Execute migrations in order
    snapshot = migrateV1BaseFields(snapshot, defaults);
    snapshot = migrateV2SttTuning(snapshot, defaults);
    snapshot = migrateV3ProviderSource(snapshot, defaults);
    snapshot = migrateV4EmbeddingKnowledge(snapshot, defaults);

    // Merge with defaults for final snapshot
    return { ...defaults, ...snapshot } as SettingsSnapshot;
  };
};

// Export individual migrations for testing
export {
  migrateV1BaseFields,
  migrateV2SttTuning,
  migrateV3ProviderSource,
  migrateV4EmbeddingKnowledge,
};
```

- [ ] **Step 7: 更新原文件为向后兼容导出**

修改: `src/renderer/store/settings/settingsStoreDefaults.migration.ts`

```typescript
// Backward-compatible re-export
// All migration logic moved to migrations/ directory
export { createMigrateSettingsSnapshot } from './migrations';
```

- [ ] **Step 8: 运行测试验证**

运行: `pnpm test src/renderer/store/settings/`
预期: 所有测试通过

- [ ] **Step 9: 提交**

```bash
git add src/renderer/store/settings/migrations/
git commit -m "refactor(settings): 拆分 migration 文件按版本组织"
```

---

## Task 2: 拆分 settingsCore.viewModelInput.ts

**文件:**
- 源文件: `src/renderer/features/settings/hooks/core/orchestrator/settingsCore.viewModelInput.ts` (590 lines)
- 目标目录: `src/renderer/features/settings/hooks/core/viewModelInput/`

**分析:**
文件包含 `buildCoreViewModelInput` 函数，返回大量字段。按输入类别拆分：
- `providerInput.ts` - Provider 验证相关输入 (providers, providerValidation, etc.)
- `sttInput.ts` - STT 验证相关输入 (sttProvider, sttValidationStatus, etc.)
- `valuesInput.ts` - UI 值输入 (overlayOpacity, language, etc.)
- `callbacksInput.ts` - 回调函数输入 (onToggleAutoSend, onProviderChange, etc.)
- `index.ts` - 组合所有输入构建器

- [ ] **Step 1: 创建目录结构**

创建目录: `src/renderer/features/settings/hooks/core/viewModelInput/`

- [ ] **Step 2: 提取 Provider 输入构建**

创建: `src/renderer/features/settings/hooks/core/viewModelInput/providerInput.ts`

```typescript
// Provider validation input builder
import type { SettingsPageProps } from 'renderer/features/settings/ui';
import type { AiProviderId } from 'shared/ai/types';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';

type ProviderInputArgs = {
  providerList: SettingsPageProps['providers'];
  providerState: {
    validation: SettingsPageProps['providerValidation'];
    lastValidatedAt: SettingsPageProps['providerLastValidatedAt'];
    availableProviders: SettingsPageProps['availableAiProviders'];
    activeProvider: SettingsPageProps['activeAiProvider'];
  };
  aiProviderOrigins: SettingsPageProps['aiProviderOrigins'];
  aiProviderSourceCapabilities: SettingsPageProps['aiProviderSourceCapabilities'];
  providerHealth: { ai: Partial<Record<AiProviderId, ProviderHealthState>> };
  selectedAiModelErrors?: Partial<Record<AiProviderId, string | null>>;
};

export type ProviderInputResult = {
  providers: SettingsPageProps['providers'];
  activeAiProvider: SettingsPageProps['activeAiProvider'];
  availableAiProviders: SettingsPageProps['availableAiProviders'];
  aiProviderOrigins: SettingsPageProps['aiProviderOrigins'];
  aiProviderSourceCapabilities: SettingsPageProps['aiProviderSourceCapabilities'];
  providerValidation: SettingsPageProps['providerValidation'];
  providerLastValidatedAt: SettingsPageProps['providerLastValidatedAt'];
  aiProviderErrors?: SettingsPageProps['aiProviderErrors'];
};

export const buildProviderInput = (
  args: ProviderInputArgs
): ProviderInputResult => ({
  providers: args.providerList,
  activeAiProvider: args.providerState.activeProvider,
  availableAiProviders: args.providerState.availableProviders,
  aiProviderOrigins: args.aiProviderOrigins,
  aiProviderSourceCapabilities: args.aiProviderSourceCapabilities,
  providerValidation: args.providerState.validation,
  providerLastValidatedAt: args.providerState.lastValidatedAt,
  aiProviderErrors: args.selectedAiModelErrors,
});
```

- [ ] **Step 3: 提取 STT 输入构建**

创建: `src/renderer/features/settings/hooks/core/viewModelInput/sttInput.ts`

```typescript
// STT validation input builder
import type { SettingsPageProps } from 'renderer/features/settings/ui';

type SttInputArgs = {
  sttProvider: SettingsPageProps['sttProvider'];
  sttAvailableProviders: SettingsPageProps['sttAvailableProviders'];
  sttProviderOrigins: SettingsPageProps['sttProviderOrigins'];
  sttProviderSourceCapabilities: SettingsPageProps['sttProviderSourceCapabilities'];
  sttLastValidatedAt: SettingsPageProps['sttLastValidatedAt'];
  sttValidationStatus: SettingsPageProps['sttValidationStatus'];
  sttValidationError?: SettingsPageProps['sttValidationError'];
  sttMacosAuthStatus: SettingsPageProps['sttMacosAuthStatus'];
  sttMacosAuthErrorCode: SettingsPageProps['sttMacosAuthErrorCode'];
  sttAutoCommitSilenceMs: SettingsPageProps['sttAutoCommitSilenceMs'];
  sttAutoCommitMinChars: SettingsPageProps['sttAutoCommitMinChars'];
  sttSentenceWindowSec: SettingsPageProps['sttSentenceWindowSec'];
  sttSentenceTrimLeadingSilence: SettingsPageProps['sttSentenceTrimLeadingSilence'];
  sttSentenceMinSpeechMs: SettingsPageProps['sttSentenceMinSpeechMs'];
  sttVadEngine: SettingsPageProps['sttVadEngine'];
  sttVadCompactEnabled: SettingsPageProps['sttVadCompactEnabled'];
  sttTuningConfig: SettingsPageProps['sttTuningConfig'];
  sttTuningPresetSelection: SettingsPageProps['sttTuningPresetSelection'];
  sttTuningCustomSnapshot: SettingsPageProps['sttTuningCustomSnapshot'];
  sttValidationProvider: SettingsPageProps['sttValidationProvider'];
  tencentSecretId: SettingsPageProps['tencentSecretId'];
  tencentSecretKey: SettingsPageProps['tencentSecretKey'];
};

export type SttInputResult = Pick<
  SettingsPageProps,
  | 'sttProvider'
  | 'sttAvailableProviders'
  | 'sttProviderOrigins'
  | 'sttProviderSourceCapabilities'
  | 'sttLastValidatedAt'
  | 'sttValidationStatus'
  | 'sttValidationError'
  | 'sttMacosAuthStatus'
  | 'sttMacosAuthErrorCode'
  | 'sttAutoCommitSilenceMs'
  | 'sttAutoCommitMinChars'
  | 'sttSentenceWindowSec'
  | 'sttSentenceTrimLeadingSilence'
  | 'sttSentenceMinSpeechMs'
  | 'sttVadEngine'
  | 'sttVadCompactEnabled'
  | 'sttTuningConfig'
  | 'sttTuningPresetSelection'
  | 'sttTuningCustomSnapshot'
  | 'sttValidationProvider'
  | 'tencentSecretId'
  | 'tencentSecretKey'
>;

export const buildSttInput = (args: SttInputArgs): SttInputResult => ({
  sttProvider: args.sttProvider,
  sttAvailableProviders: args.sttAvailableProviders,
  sttProviderOrigins: args.sttProviderOrigins,
  sttProviderSourceCapabilities: args.sttProviderSourceCapabilities,
  sttLastValidatedAt: args.sttLastValidatedAt,
  sttValidationStatus: args.sttValidationStatus,
  sttValidationError: args.sttValidationError,
  sttMacosAuthStatus: args.sttMacosAuthStatus,
  sttMacosAuthErrorCode: args.sttMacosAuthErrorCode,
  sttAutoCommitSilenceMs: args.sttAutoCommitSilenceMs,
  sttAutoCommitMinChars: args.sttAutoCommitMinChars,
  sttSentenceWindowSec: args.sttSentenceWindowSec,
  sttSentenceTrimLeadingSilence: args.sttSentenceTrimLeadingSilence,
  sttSentenceMinSpeechMs: args.sttSentenceMinSpeechMs,
  sttVadEngine: args.sttVadEngine,
  sttVadCompactEnabled: args.sttVadCompactEnabled,
  sttTuningConfig: args.sttTuningConfig,
  sttTuningPresetSelection: args.sttTuningPresetSelection,
  sttTuningCustomSnapshot: args.sttTuningCustomSnapshot,
  sttValidationProvider: args.sttValidationProvider,
  tencentSecretId: args.tencentSecretId,
  tencentSecretKey: args.tencentSecretKey,
});
```

- [ ] **Step 4: 提取 Values 输入构建**

创建: `src/renderer/features/settings/hooks/core/viewModelInput/valuesInput.ts`

```typescript
// UI values input builder
import type { SettingsPageProps } from 'renderer/features/settings/ui';
import type { SettingsLanguagePreference } from 'renderer/store/settings/useSettingsStore';

type ValuesInputArgs = {
  longTermMemoryEnabled: SettingsPageProps['longTermMemoryEnabled'];
  autoSendEnabled: SettingsPageProps['autoSendEnabled'];
  shortTermMemoryEnabled: SettingsPageProps['shortTermMemoryEnabled'];
  shortTermMemoryCount: SettingsPageProps['shortTermMemoryCount'];
  longTermMemoryTopK: SettingsPageProps['longTermMemoryTopK'];
  overlayOpacity: SettingsPageProps['overlayOpacity'];
  alwaysOnTop: SettingsPageProps['alwaysOnTop'];
  hotkeyHint: SettingsPageProps['hotkeyHint'];
  language: SettingsLanguagePreference;
  aiRequestTimeoutMs: SettingsPageProps['aiRequestTimeoutMs'];
  systemPrompt: SettingsPageProps['systemPrompt'];
  questionFormatStrategy: SettingsPageProps['questionFormatStrategy'];
  textValidationProvider: SettingsPageProps['textValidationProvider'];
  ocrValidationProvider: SettingsPageProps['ocrValidationProvider'];
  knowledgeBases: SettingsPageProps['knowledgeBases'];
  activeEmbeddingProvider: SettingsPageProps['activeEmbeddingProvider'];
  embeddingModelErrorCodes: SettingsPageProps['embeddingProviderErrors'];
  ollamaModelErrorCode?: string | null;
};

export type ValuesInputResult = Pick<
  SettingsPageProps,
  | 'longTermMemoryEnabled'
  | 'autoSendEnabled'
  | 'shortTermMemoryEnabled'
  | 'shortTermMemoryCount'
  | 'longTermMemoryTopK'
  | 'overlayOpacity'
  | 'alwaysOnTop'
  | 'hotkeyHint'
  | 'aiRequestTimeoutMs'
  | 'systemPrompt'
  | 'questionFormatStrategy'
  | 'textValidationProvider'
  | 'ocrValidationProvider'
  | 'knowledgeBases'
  | 'activeEmbeddingProvider'
  | 'embeddingProviderErrors'
  | 'ollamaStatus'
> & {
  languagePreference: SettingsLanguagePreference;
};

export const buildValuesInput = (args: ValuesInputArgs): ValuesInputResult => ({
  longTermMemoryEnabled: args.longTermMemoryEnabled,
  autoSendEnabled: args.autoSendEnabled,
  shortTermMemoryEnabled: args.shortTermMemoryEnabled,
  shortTermMemoryCount: args.shortTermMemoryCount,
  longTermMemoryTopK: args.longTermMemoryTopK,
  overlayOpacity: args.overlayOpacity,
  alwaysOnTop: args.alwaysOnTop,
  hotkeyHint: args.hotkeyHint,
  languagePreference: args.language,
  aiRequestTimeoutMs: args.aiRequestTimeoutMs,
  systemPrompt: args.systemPrompt,
  questionFormatStrategy: args.questionFormatStrategy,
  textValidationProvider: args.textValidationProvider,
  ocrValidationProvider: args.ocrValidationProvider,
  knowledgeBases: args.knowledgeBases,
  activeEmbeddingProvider: args.activeEmbeddingProvider,
  embeddingProviderErrors: args.embeddingModelErrorCodes,
  ollamaStatus: args.ollamaModelErrorCode ? 'error' : 'idle',
});
```

- [ ] **Step 5: 提取 Callbacks 输入构建**

创建: `src/renderer/features/settings/hooks/core/viewModelInput/callbacksInput.ts`

```typescript
// Callbacks input builder
import type { SettingsPageProps } from 'renderer/features/settings/ui';

type CallbacksInputArgs = {
  onProviderKeyChange?: SettingsPageProps['onProviderKeyChange'];
  onProviderValidate?: SettingsPageProps['onProviderValidate'];
  onToggleAutoSend: SettingsPageProps['onToggleAutoSend'];
  onTextValidationProviderChange: SettingsPageProps['onTextValidationProviderChange'];
  onQuestionFormatStrategyChange: SettingsPageProps['onQuestionFormatStrategyChange'];
  onOcrValidationProviderChange: SettingsPageProps['onOcrValidationProviderChange'];
  onOpenAiBaseUrlChange: SettingsPageProps['onOpenAiBaseUrlChange'];
  onOpenAiModelChange: SettingsPageProps['onOpenAiModelChange'];
  onOllamaApiKeyChange: SettingsPageProps['onOllamaApiKeyChange'];
  onOllamaBaseUrlChange: SettingsPageProps['onOllamaBaseUrlChange'];
  onToggleLongTermMemory: SettingsPageProps['onToggleLongTermMemory'];
  onAiProviderChange: SettingsPageProps['onAiProviderChange'];
};

export type CallbacksInputResult = Pick<
  SettingsPageProps,
  | 'onProviderKeyChange'
  | 'onProviderValidate'
  | 'onToggleAutoSend'
  | 'onTextValidationProviderChange'
  | 'onQuestionFormatStrategyChange'
  | 'onOcrValidationProviderChange'
  | 'onOpenAiBaseUrlChange'
  | 'onOpenAiModelChange'
  | 'onOllamaApiKeyChange'
  | 'onOllamaBaseUrlChange'
  | 'onToggleLongTermMemory'
  | 'onAiProviderChange'
>;

export const buildCallbacksInput = (
  args: CallbacksInputArgs
): CallbacksInputResult => ({
  onProviderKeyChange: args.onProviderKeyChange ?? (() => undefined),
  onProviderValidate: args.onProviderValidate ?? (() => undefined),
  onToggleAutoSend: args.onToggleAutoSend,
  onTextValidationProviderChange: args.onTextValidationProviderChange,
  onQuestionFormatStrategyChange: args.onQuestionFormatStrategyChange,
  onOcrValidationProviderChange: args.onOcrValidationProviderChange,
  onOpenAiBaseUrlChange: args.onOpenAiBaseUrlChange,
  onOpenAiModelChange: args.onOpenAiModelChange,
  onOllamaApiKeyChange: args.onOllamaApiKeyChange,
  onOllamaBaseUrlChange: args.onOllamaBaseUrlChange,
  onToggleLongTermMemory: args.onToggleLongTermMemory,
  onAiProviderChange: args.onAiProviderChange,
});
```

- [ ] **Step 6: 创建聚合入口**

创建: `src/renderer/features/settings/hooks/core/viewModelInput/index.ts`

```typescript
// ViewModel input builder aggregator
import { buildProviderInput, type ProviderInputResult } from './providerInput';
import { buildSttInput, type SttInputResult } from './sttInput';
import { buildValuesInput, type ValuesInputResult } from './valuesInput';
import { buildCallbacksInput, type CallbacksInputResult } from './callbacksInput';

export type BuildCoreViewModelInputResult = ProviderInputResult &
  SttInputResult &
  ValuesInputResult &
  CallbacksInputResult;

export type BuildCoreViewModelInputArgs = {
  provider: Parameters<typeof buildProviderInput>[0];
  stt: Parameters<typeof buildSttInput>[0];
  values: Parameters<typeof buildValuesInput>[0];
  callbacks: Parameters<typeof buildCallbacksInput>[0];
};

export const buildCoreViewModelInput = (
  args: BuildCoreViewModelInputArgs
): BuildCoreViewModelInputResult => ({
  ...buildProviderInput(args.provider),
  ...buildSttInput(args.stt),
  ...buildValuesInput(args.values),
  ...buildCallbacksInput(args.callbacks),
});

// Export individual builders for flexible usage
export {
  buildProviderInput,
  buildSttInput,
  buildValuesInput,
  buildCallbacksInput,
};
export type {
  ProviderInputResult,
  SttInputResult,
  ValuesInputResult,
  CallbacksInputResult,
};
```

- [ ] **Step 7: 更新原文件为向后兼容导出**

修改: `src/renderer/features/settings/hooks/core/orchestrator/settingsCore.viewModelInput.ts`

```typescript
// Backward-compatible re-export
// All viewModel input builders moved to viewModelInput/ directory
export {
  buildCoreViewModelInput,
  buildProviderInput,
  buildSttInput,
  buildValuesInput,
  buildCallbacksInput,
  type BuildCoreViewModelInputResult,
  type BuildCoreViewModelInputArgs,
  type ProviderInputResult,
  type SttInputResult,
  type ValuesInputResult,
  type CallbacksInputResult,
} from './viewModelInput';
```

- [ ] **Step 8: 运行测试验证**

运行: `pnpm test src/renderer/features/settings/hooks/core/`
预期: 所有测试通过

- [ ] **Step 9: 提交**

```bash
git add src/renderer/features/settings/hooks/core/viewModelInput/
git commit -m "refactor(settings): 拆分 viewModelInput 按 domain 组织"
```

---

## Task 3: 拆分 useSettingScreenState.core.ts

**文件:**
- 源文件: `src/renderer/features/settings/hooks/core/orchestrator/useSettingScreenState.core.ts` (549 lines)
- 目标: 提取 sections 和 errors 管理

**分析:**
文件包含大量 store selector 解构、状态管理和 effects。拆分为：
- `useSettingsSectionStates.ts` - 按 section 分组的状态选择
- `useSettingsErrorStates.ts` - 错误状态管理
- `useSettingsDerivedValues.ts` - 派生值计算
- 原文件精简为 orchestrator

- [ ] **Step 1: 提取 Section States**

创建: `src/renderer/features/settings/hooks/core/orchestrator/useSettingsSectionStates.ts`

```typescript
// Section-specific state selectors
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

export const useSettingsSectionStates = () => {
  const store = useSettingsStore();

  return {
    // Provider section
    providerSection: {
      aiAvailableProviders: store.aiAvailableProviders,
      aiServerManagedProviders: store.aiServerManagedProviders,
      availableProvidersByDomain: store.availableProvidersByDomain,
      serverManagedProvidersByDomain: store.serverManagedProvidersByDomain,
      aiLastValidatedAt: store.aiLastValidatedAt,
      providerAvailableModels: store.providerAvailableModels,
    },
    // STT section
    sttSection: {
      sttAvailableProviders: store.sttAvailableProviders,
      sttLastValidatedAt: store.sttLastValidatedAt,
      sttAutoCommitSilenceMs: store.sttAutoCommitSilenceMs,
      sttAutoCommitMinChars: store.sttAutoCommitMinChars,
      sttSentenceWindowSec: store.sttSentenceWindowSec,
      sttSentenceTrimLeadingSilence: store.sttSentenceTrimLeadingSilence,
      sttSentenceMinSpeechMs: store.sttSentenceMinSpeechMs,
      sttVadEngine: store.sttVadEngine,
      sttVadCompactEnabled: store.sttVadCompactEnabled,
      sttTuningConfig: store.sttTuningConfig,
      sttTuningPresetSelection: store.sttTuningPresetSelection,
      sttTuningCustomSnapshot: store.sttTuningCustomSnapshot,
    },
    // Memory section
    memorySection: {
      knowledgeBases: store.knowledgeBases,
    },
    // Interview context section
    interviewContextSection: {
      interviewContextEnabled: store.interviewContextEnabled,
      interviewContextAutoExtract: store.interviewContextAutoExtract,
    },
  };
};
```

- [ ] **Step 2: 提取 Error States**

创建: `src/renderer/features/settings/hooks/core/orchestrator/useSettingsErrorStates.ts`

```typescript
// Error state management
import { useState, useCallback } from 'react';
import type { AppErrorCode } from 'shared/appError';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';

export const useSettingsErrorStates = () => {
  const [ollamaModelErrorCode, setOllamaModelErrorCode] =
    useState<AppErrorCode | null>(null);

  const [embeddingModelErrorCodes, setEmbeddingModelErrorCodes] = useState<
    Partial<Record<EmbeddingProviderId, AppErrorCode | null>>
  >({
    openai: null,
    ollama: null,
    aliyun: null,
  });

  const clearOllamaError = useCallback(() => {
    setOllamaModelErrorCode(null);
  }, []);

  const setEmbeddingError = useCallback(
    (providerId: EmbeddingProviderId, error: AppErrorCode | null) => {
      setEmbeddingModelErrorCodes(prev => ({ ...prev, [providerId]: error }));
    },
    []
  );

  return {
    ollamaModelErrorCode,
    setOllamaModelErrorCode,
    embeddingModelErrorCodes,
    setEmbeddingModelErrorCodes,
    clearOllamaError,
    setEmbeddingError,
  };
};
```

- [ ] **Step 3: 提取 Derived Values**

创建: `src/renderer/features/settings/hooks/core/orchestrator/useSettingsDerivedValues.ts`

```typescript
// Derived values computation
import { useMemo } from 'react';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

export const useSettingsDerivedValues = () => {
  const store = useSettingsStore();

  const runtimeConfigs = useMemo(() => {
    return {
      openai: {
        apiKey: store.providerConfigs.openai?.apiKey ?? '',
        baseUrl: store.providerConfigs.openai?.baseUrl ?? 'https://api.openai.com/v1',
        model: store.providerConfigs.openai?.model ?? '',
      },
      ollama: {
        apiKey: store.providerConfigs.ollama?.apiKey ?? '',
        baseUrl: store.providerConfigs.ollama?.baseUrl ?? '',
        model: store.providerConfigs.ollama?.model ?? '',
      },
    };
  }, [store.providerConfigs]);

  const currentValues = useMemo(() => {
    return {
      currentOpenAiBaseUrl: runtimeConfigs.openai.baseUrl,
      currentOpenAiModel: runtimeConfigs.openai.model,
      currentClaudeModel: store.providerConfigs.anthropic?.model ?? '',
      currentOllamaApiKey: runtimeConfigs.ollama.apiKey,
      currentOllamaBaseUrl: runtimeConfigs.ollama.baseUrl,
      currentOllamaModel: runtimeConfigs.ollama.model,
    };
  }, [runtimeConfigs, store.providerConfigs]);

  return {
    runtimeConfigs,
    currentValues,
  };
};
```

- [ ] **Step 4: 精简原文件**

修改: `src/renderer/features/settings/hooks/core/orchestrator/useSettingScreenState.core.ts`

使用新提取的 hooks 替换原有代码，将文件精简到 ~200 行

- [ ] **Step 5: 运行测试验证**

运行: `pnpm test src/renderer/features/settings/hooks/core/`
预期: 所有测试通过

- [ ] **Step 6: 提交**

```bash
git commit -m "refactor(settings): 拆分 useSettingScreenState.core 提取 sections 和 errors"
```

---

## Task 4: 拆分 useProviderValidation.ts

**文件:**
- 源文件: `src/renderer/features/settings/hooks/validation/useProviderValidation.ts` (532 lines)
- 目标目录: `src/renderer/features/settings/services/validation/`

**分析:**
文件包含 Provider 验证的核心逻辑，拆分为：
- `providerValidationState.ts` - 状态管理 (providerState, providerList)
- `providerValidationActions.ts` - 验证动作 (validateProvider, handlers)
- `providerModelSync.ts` - 模型列表同步逻辑
- 原文件改为组合这些 services

- [ ] **Step 1: 创建 services 目录**

创建目录: `src/renderer/features/settings/services/validation/`

- [ ] **Step 2: 提取状态管理**

创建: `src/renderer/features/settings/services/validation/providerValidationState.ts`

```typescript
// Provider validation state management
import { useState, useMemo } from 'react';
import { buildAiProviderRecord } from 'shared/providers';
import { INITIAL_VALIDATION_STATE } from 'renderer/features/settings/utils/settingsProviderState';
import { buildProviderList } from 'renderer/features/settings/utils/providerListBuilder';
import type { SettingsProviderState } from 'renderer/application/domain/settings/SettingsApplicationService';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';

type UseProviderValidationStateInput = {
  activeAiProvider: AiProviderId | null;
  aiAvailableProviders: AiProviderId[];
  aiServerManagedProviders: AiProviderId[];
  aiLastValidatedAt: Partial<Record<AiProviderId, number | null>>;
  providerAvailableModels: Partial<Record<AiProviderId, string[]>>;
};

export const useProviderValidationState = (input: UseProviderValidationStateInput) => {
  const [providerState, setProviderState] = useState<SettingsProviderState>({
    validation: INITIAL_VALIDATION_STATE,
    validatedModels: buildAiProviderRecord<string[]>(() => []),
    lastValidatedAt: input.aiLastValidatedAt,
    availableProviders: [],
    activeProvider: null,
  });

  const providerList = useMemo(
    () =>
      buildProviderList({
        activeProvider: input.activeAiProvider,
        availableProviders: input.aiAvailableProviders,
        serverManagedProviders: input.aiServerManagedProviders,
        providerSourceByDomain: {},
        selectedProviderByDomain: {},
        selectedModelByDomain: {},
        providerHealthByDomain: {},
        lastValidatedAt: input.aiLastValidatedAt,
        providerRuntimeConfigs: {},
      }),
    [input]
  );

  return {
    providerState,
    setProviderState,
    providerList,
  };
};
```

- [ ] **Step 3: 提取模型同步逻辑**

创建: `src/renderer/features/settings/services/validation/providerModelSync.ts`

```typescript
// Provider available models synchronization
import { useState, useEffect, useRef, useCallback } from 'react';
import type { AiProviderId } from 'shared/ai/types';

export const useProviderModelSync = (
  persistedProviderAvailableModels: Partial<Record<AiProviderId, string[]>> | undefined,
  setProviderAvailableModels: (providerId: AiProviderId, models: string[]) => void
) => {
  const [providerAvailableModels, setProviderAvailableModelsState] = useState<
    Partial<Record<AiProviderId, string[]>>
  >(persistedProviderAvailableModels ?? {});

  const areProviderModelMapsEqual = (
    left: Partial<Record<AiProviderId, string[]>>,
    right: Partial<Record<AiProviderId, string[]>>
  ): boolean => {
    const leftKeys = Object.keys(left) as AiProviderId[];
    const rightKeys = Object.keys(right) as AiProviderId[];
    if (leftKeys.length !== rightKeys.length) return false;

    for (const key of leftKeys) {
      const leftModels = left[key] ?? [];
      const rightModels = right[key] ?? [];
      if (leftModels.length !== rightModels.length) return false;
      for (let i = 0; i < leftModels.length; i++) {
        if (leftModels[i] !== rightModels[i]) return false;
      }
    }
    return true;
  };

  // Sync with persisted models
  useEffect(() => {
    const nextModels = persistedProviderAvailableModels ?? {};
    setProviderAvailableModelsState(state => {
      if (areProviderModelMapsEqual(state, nextModels)) return state;
      return nextModels;
    });
  }, [persistedProviderAvailableModels]);

  const setProviderAvailableModelsRef = useRef(setProviderAvailableModels);
  useEffect(() => {
    setProviderAvailableModelsRef.current = setProviderAvailableModels;
  }, [setProviderAvailableModels]);

  const syncProviderAvailableModels = useCallback(
    (providerId: AiProviderId, models: string[]) => {
      setProviderAvailableModelsState(state => {
        const previous = state[providerId] ?? [];
        const unchanged =
          previous.length === models.length &&
          previous.every((item, index) => item === models[index]);
        if (unchanged) return state;
        return { ...state, [providerId]: models };
      });
      setProviderAvailableModelsRef.current(providerId, models);
    },
    []
  );

  return {
    providerAvailableModels,
    syncProviderAvailableModels,
  };
};
```

- [ ] **Step 4: 提取验证动作**

创建: `src/renderer/features/settings/services/validation/providerValidationActions.ts`

```typescript
// Provider validation actions
import { useCallback } from 'react';
import { SettingsApplicationService } from 'renderer/application/domain/settings/SettingsApplicationService';
import { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';

export type ValidateProviderOptions = {
  persistMeta?: { providerId: AiProviderId; source: 'byok' | 'server' };
  persistByok?: boolean;
  configOverride?: Partial<
    Record<AiProviderId, Partial<{ apiKey: string; baseUrl: string; model: string }>>
  >;
  secretPayloadOverride?: Record<string, string>;
};

export const useProviderValidationActions = () => {
  const validationFacade = new PreloadSettingsValidationFacade();

  const validateProvider = useCallback(
    async (
      id: string,
      options?: ValidateProviderOptions
    ): Promise<{ ok: boolean; errorCode?: AppErrorCode }> => {
      const service = new SettingsApplicationService({
        validateProvider: validationFacade.validateProvider.bind(validationFacade),
        getAvailableProviders: () => [],
        getLastValidatedAt: () => ({}),
      });

      try {
        const result = await service.validateProvider(id as AiProviderId);
        return { ok: result.success, errorCode: result.errorCode };
      } catch (error) {
        return {
          ok: false,
          errorCode: error instanceof Error ? error.message : 'VALIDATION_FAILED',
        };
      }
    },
    []
  );

  return {
    validateProvider,
  };
};
```

- [ ] **Step 5: 重构原文件**

修改: `src/renderer/features/settings/hooks/validation/useProviderValidation.ts`

使用新的 services，保持对外接口不变

- [ ] **Step 6: 运行测试验证**

运行: `pnpm test src/renderer/features/settings/hooks/validation/`
预期: 所有测试通过

- [ ] **Step 7: 提交**

```bash
git add src/renderer/features/settings/services/
git commit -m "refactor(settings): 拆分 providerValidation 到 services 层"
```

---

## Task 5: 拆分 ResumeContextCard.tsx

**文件:**
- 源文件: `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx` (497 lines)
- 目标: 提取子组件和 hooks

**分析:**
文件包含：
- ThinkingHeader 子组件 (约 30 行)
- StreamTextViewer 子组件 (约 20 行)
- renderActionIcon + ActionIconButton (约 100 行)
- ResumeContextCard 主组件及状态管理 (约 350 行)

拆分策略：
- `components/ThinkingHeader.tsx` - 思考状态头部
- `components/StreamTextViewer.tsx` - 流式文本展示
- `components/ActionIconButton.tsx` - 动作图标按钮
- `hooks/useResumeContextState.ts` - 状态管理 hook

- [ ] **Step 1: 创建组件目录**

创建目录: `src/renderer/features/interview/ui/interviewContext/components/`

- [ ] **Step 2: 提取 ThinkingHeader**

创建: `src/renderer/features/interview/ui/interviewContext/components/ThinkingHeader.tsx`

```typescript
import type React from 'react';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import { formatTokenTelemetry } from 'renderer/shared/ui/StatusBar/tokenTelemetryText';

type ThinkingHeaderProps = {
  isLoading: boolean;
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  label?: string;
};

export const ThinkingHeader: React.FC<ThinkingHeaderProps> = ({
  isLoading,
  tokenTelemetry,
  label = 'thinking',
}) => {
  const telemetryText = tokenTelemetry ? formatTokenTelemetry(tokenTelemetry) : '';

  return (
    <div
      data-thinking-header
      className="flex w-full items-center justify-between px-1 py-1.5"
    >
      <div className="flex items-center gap-2">
        {isLoading && (
          <span className="relative flex h-2 w-2" data-loading-indicator>
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-violet-500" />
          </span>
        )}
        <span className="text-xs font-medium text-zinc-400">
          {isLoading ? `${label}...` : label}
        </span>
      </div>
      {telemetryText && (
        <span className="text-[11px] text-zinc-600">{telemetryText}</span>
      )}
    </div>
  );
};
```

- [ ] **Step 3: 提取 StreamTextViewer**

创建: `src/renderer/features/interview/ui/interviewContext/components/StreamTextViewer.tsx`

```typescript
import type React from 'react';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import { ThinkingHeader } from './ThinkingHeader';

type StreamTextViewerProps = {
  streamText: string;
  isLoading: boolean;
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  label?: string;
  dataAttr?: string;
};

export const StreamTextViewer: React.FC<StreamTextViewerProps> = ({
  streamText,
  isLoading,
  tokenTelemetry,
  label,
  dataAttr = 'stream-preview',
}) => {
  if (!streamText) return null;

  return (
    <div>
      <ThinkingHeader isLoading={isLoading} tokenTelemetry={tokenTelemetry} label={label} />
      <pre
        data-{dataAttr}
        className="mt-1 max-h-[100px] overflow-x-auto overflow-y-auto rounded-lg bg-zinc-950/65 px-3 py-2 text-[11px] text-zinc-400"
        style={{ lineHeight: '20px' }}
      >
        {streamText}
      </pre>
    </div>
  );
};
```

- [ ] **Step 4: 提取 ActionIconButton**

创建: `src/renderer/features/interview/ui/interviewContext/components/ActionIconButton.tsx`

```typescript
import type React from 'react';

export type ActionIcon = 'edit' | 'upload' | 'done' | 'cancel' | 'stop';

const renderActionIcon = (icon: ActionIcon) => {
  const icons: Record<ActionIcon, React.ReactNode> = {
    edit: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
        <path
          d="M13.75 3.75l2.5 2.5M5 15l2.5-.5L15.5 6.5a1.768 1.768 0 000-2.5l-.5-.5a1.768 1.768 0 00-2.5 0L4.5 11.5 4 14z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
    upload: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
        <path
          d="M10 13V4m0 0L6.75 7.25M10 4l3.25 3.25M4.75 14.75h10.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
    done: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
        <path
          d="M5.5 10.25l3 3 6-6"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
    cancel: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
        <path
          d="M6 6l8 8M14 6l-8 8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
    stop: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
        <rect
          x="5.75"
          y="5.75"
          width="8.5"
          height="8.5"
          rx="1.25"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
    ),
  };
  return icons[icon];
};

type ActionIconButtonProps = {
  ariaLabel: string;
  icon: ActionIcon;
  onClick?: () => void;
  testId?: string;
  dataAttr?: string;
};

export const ActionIconButton: React.FC<ActionIconButtonProps> = ({
  ariaLabel,
  icon,
  onClick,
  testId,
  dataAttr,
}) => {
  const dataProps: Record<string, boolean> = {};
  if (dataAttr) {
    dataProps[`data-${dataAttr}`] = true;
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={ariaLabel}
      data-testid={testId}
      {...dataProps}
      onClick={onClick}
      className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-300"
    >
      {renderActionIcon(icon)}
    </button>
  );
};
```

- [ ] **Step 5: 提取 State Hook**

创建: `src/renderer/features/interview/ui/interviewContext/hooks/useResumeContextState.ts`

```typescript
import { useState, useEffect, useMemo, useCallback } from 'react';
import type { ResumeInfo } from 'shared/interview-context/types';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import {
  buildStructuredFieldEntries,
  buildStructuredInfoFromEntries,
  parseStructuredFieldValue,
  serializeStructuredFieldValue,
  type StructuredFieldEntry,
} from 'renderer/features/interview/hooks/interviewContextStructuredInfo';

type StructuredFieldDraftRow = {
  key: string;
  label: string;
  kind: 'text' | 'list';
  value: string;
  known: boolean;
};

const createDraftRows = (entries: StructuredFieldEntry[]): StructuredFieldDraftRow[] =>
  entries.map(entry => ({
    ...entry,
    value: serializeStructuredFieldValue(entry.value),
  }));

export type UseResumeContextStateInput = {
  resume?: ResumeInfo | null;
  isStructuredEditing: boolean;
};

export const useResumeContextState = (input: UseResumeContextStateInput) => {
  const entries = useMemo(
    () => buildStructuredFieldEntries('resume', input.resume?.extractedInfo),
    [input.resume?.extractedInfo]
  );

  const [draftRows, setDraftRows] = useState<StructuredFieldDraftRow[]>(() =>
    createDraftRows(entries)
  );

  useEffect(() => {
    setDraftRows(createDraftRows(entries));
  }, [entries, input.isStructuredEditing]);

  const updateDraftRow = useCallback((key: string, value: string) => {
    setDraftRows(prev =>
      prev.map(row => (row.key === key ? { ...row, value } : row))
    );
  }, []);

  const buildExtractedInfo = useCallback(() => {
    return buildStructuredInfoFromEntries(
      draftRows.map(row => ({
        key: row.key,
        label: row.label,
        kind: row.kind,
        known: row.known,
        value: parseStructuredFieldValue(row.kind, row.value),
      }))
    );
  }, [draftRows]);

  return {
    draftRows,
    updateDraftRow,
    buildExtractedInfo,
  };
};
```

- [ ] **Step 6: 精简原文件**

修改: `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx`

使用新提取的组件和 hook，将原文件从 497 行精简到 ~150 行

- [ ] **Step 7: 运行测试验证**

运行: `pnpm test src/renderer/features/interview/ui/interviewContext/`
预期: 所有测试通过

- [ ] **Step 8: 提交**

```bash
git add src/renderer/features/interview/ui/interviewContext/components/
git add src/renderer/features/interview/ui/interviewContext/hooks/
git commit -m "refactor(interview): 拆分 ResumeContextCard 提取子组件和 hooks"
```

---

## Task 6: 拆分 JobContextCard.tsx

**文件:**
- 源文件: `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx` (496 lines)
- 目标: 复用 ResumeContextCard 的组件，提取特有逻辑

**分析:**
JobContextCard 与 ResumeContextCard 结构高度相似，差异在于：
- 处理的数据类型不同 (JobDescriptionInfo vs ResumeInfo)
- 子组件不同 (JobDescriptionInput vs ResumeUploader)

- [ ] **Step 1: 复用共享组件**

确认 Task 5 的以下组件可被复用：
- `components/ThinkingHeader.tsx`
- `components/StreamTextViewer.tsx`
- `components/ActionIconButton.tsx`

- [ ] **Step 2: 提取 Job State Hook**

创建: `src/renderer/features/interview/ui/interviewContext/hooks/useJobContextState.ts`

参考 `useResumeContextState.ts`，将 'resume' 改为 'job'，类型改为 `JobDescriptionInfo`

```typescript
import { useState, useEffect, useMemo, useCallback } from 'react';
import type { JobDescriptionInfo } from 'shared/interview-context/types';
// ... 其他导入与 useResumeContextState 相同

export type UseJobContextStateInput = {
  job?: JobDescriptionInfo | null;
  isStructuredEditing: boolean;
};

export const useJobContextState = (input: UseJobContextStateInput) => {
  // 实现与 useResumeContextState 类似，只是使用 'job' 作为字段类型
};
```

- [ ] **Step 3: 精简原文件**

修改: `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx`

导入共享组件：
```typescript
import { ThinkingHeader } from './components/ThinkingHeader';
import { StreamTextViewer } from './components/StreamTextViewer';
import { ActionIconButton } from './components/ActionIconButton';
import { useJobContextState } from './hooks/useJobContextState';
```

将原文件从 496 行精简到 ~150 行

- [ ] **Step 4: 运行测试验证**

运行: `pnpm test src/renderer/features/interview/ui/interviewContext/`
预期: 所有测试通过

- [ ] **Step 5: 提交**

```bash
git commit -m "refactor(interview): 拆分 JobContextCard 复用共享组件"
```

---

## 验证清单

所有 Task 完成后：

- [ ] 运行完整测试套件: `pnpm test`
- [ ] 运行类型检查: `pnpm typecheck`
- [ ] 运行 lint: `pnpm lint`
- [ ] 统计文件行数，确认大文件数量减少

---

## 预期结果

| 指标 | 优化前 | 优化后 |
|------|--------|--------|
| >500 行文件数 | 6 | 0 |
| 新增文件数 | - | ~22 |
| 平均文件行数 | ~550 | ~150 |
| 测试通过率 | 100% | 100% |
