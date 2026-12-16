// Memory and Knowledge Base related settings actions
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';
import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
import {
  MAX_LONG_TERM_RETRIEVAL_RESULTS,
  MAX_SHORT_TERM_MEMORY_TURNS,
  normalizeMemorySettingLimit,
} from 'lib/memory/memorySettingLimits';
import { normalizeAutoQuestionSilenceMs } from 'shared/stt/automaticQuestionSilence';
import type { SettingsState } from '../settingsStore.types';

type SettingsUpdater =
  | SettingsState
  | Partial<SettingsState>
  | ((state: SettingsState) => SettingsState | Partial<SettingsState>);

type SettingsSet = (updater: SettingsUpdater, replace?: false) => void;

export type MemorySettingsActions = {
  setRememberAuthSession: (value: boolean) => void;
  /** 中文：设置自动发起 AI 问题的用户偏好。 */
  setAutoQuestionEnabled: (value: boolean) => void;
  /** 中文：设置自动提问的静音等待时间。 */
  setAutoQuestionSilenceMs: (value: number) => void;
  setShortTermMemoryEnabled: (value: boolean) => void;
  setLongTermMemoryEnabled: (value: boolean) => void;
  /** 中文：保存短期记忆轮数，并遵守最近历史的最大读取范围。 */
  setShortTermMemoryCount: (value: number) => void;
  /** 中文：保存长期检索数量，并限制加入回答上下文的片段数。 */
  setLongTermMemoryTopK: (value: number) => void;
  setKnowledgeBases: (value: KnowledgeBaseConfig[]) => void;
  addKnowledgeBase: (value: KnowledgeBaseConfig) => void;
  updateKnowledgeBase: (
    id: string,
    patch: Partial<KnowledgeBaseConfig>
  ) => void;
  removeKnowledgeBase: (id: string) => void;
  setKnowledgeBaseSearchEnabled: (id: string, enabled: boolean) => void;
};

export const createMemorySettingsActions = (
  set: SettingsSet
): MemorySettingsActions => ({
  setRememberAuthSession: value => set({ rememberAuthSession: value }),
  setAutoQuestionEnabled: value => set({ autoQuestionEnabled: value }),
  setAutoQuestionSilenceMs: value =>
    set({ autoQuestionSilenceMs: normalizeAutoQuestionSilenceMs(value) }),
  setShortTermMemoryEnabled: value => set({ shortTermMemoryEnabled: value }),
  setLongTermMemoryEnabled: value => set({ longTermMemoryEnabled: value }),
  setShortTermMemoryCount: value =>
    set({
      shortTermMemoryCount: normalizeMemorySettingLimit(
        value,
        MAX_SHORT_TERM_MEMORY_TURNS
      ),
    }),
  setLongTermMemoryTopK: value =>
    set({
      longTermMemoryTopK: normalizeMemorySettingLimit(
        value,
        MAX_LONG_TERM_RETRIEVAL_RESULTS
      ),
    }),
  setKnowledgeBases: value => set({ knowledgeBases: value }),
  addKnowledgeBase: value =>
    set(state => ({
      knowledgeBases: [...state.knowledgeBases, value],
    })),
  updateKnowledgeBase: (id, patch) =>
    set(state => ({
      knowledgeBases: state.knowledgeBases.map(base => {
        if (base.id !== id) {
          return base;
        }
        return {
          ...base,
          ...patch,
          updatedAt: Date.now(),
        };
      }),
    })),
  removeKnowledgeBase: id =>
    set(state => {
      if (id === INTERVIEW_KNOWLEDGE_BASE_ID) {
        return state;
      }
      return {
        knowledgeBases: state.knowledgeBases.filter(base => base.id !== id),
      };
    }),
  setKnowledgeBaseSearchEnabled: (id, enabled) =>
    set(state => ({
      knowledgeBases: state.knowledgeBases.map(base => {
        if (base.id !== id) {
          return base;
        }
        return {
          ...base,
          searchEnabled: enabled,
          updatedAt: Date.now(),
        };
      }),
    })),
});
