// TDD Tests for Interview Context Settings in settings store
import { beforeEach, describe, expect, it } from 'vitest';
import { useSettingsStore } from '../useSettingsStore';

describe('InterviewContextSettings', () => {
  beforeEach(() => {
    useSettingsStore.persist.clearStorage();
    useSettingsStore.setState({
      interviewContextEnabled: false,
      interviewContextAutoExtract: true,
    });
  });

  describe('defaults', () => {
    it('initializes with interviewContextEnabled defaulting to false', () => {
      const state = useSettingsStore.getState();
      expect(state.interviewContextEnabled).toBe(false);
    });

    it('initializes with interviewContextAutoExtract defaulting to true', () => {
      const state = useSettingsStore.getState();
      expect(state.interviewContextAutoExtract).toBe(true);
    });
  });

  describe('setInterviewContextEnabled', () => {
    it('updates interviewContextEnabled to true', () => {
      useSettingsStore.getState().setInterviewContextEnabled(true);
      expect(useSettingsStore.getState().interviewContextEnabled).toBe(true);
    });

    it('updates interviewContextEnabled to false', () => {
      useSettingsStore.getState().setInterviewContextEnabled(true);
      useSettingsStore.getState().setInterviewContextEnabled(false);
      expect(useSettingsStore.getState().interviewContextEnabled).toBe(false);
    });

    it('persists interviewContextEnabled to localStorage', () => {
      useSettingsStore.getState().setInterviewContextEnabled(true);

      const partialize = useSettingsStore.persist.getOptions().partialize;
      if (!partialize) {
        throw new Error('settings store partialize is required');
      }

      const persisted = partialize(useSettingsStore.getState()) as {
        interviewContextEnabled: boolean;
      };

      expect(persisted.interviewContextEnabled).toBe(true);
    });
  });

  describe('setInterviewContextAutoExtract', () => {
    it('updates interviewContextAutoExtract to false', () => {
      useSettingsStore.getState().setInterviewContextAutoExtract(false);
      expect(useSettingsStore.getState().interviewContextAutoExtract).toBe(false);
    });

    it('updates interviewContextAutoExtract to true', () => {
      useSettingsStore.getState().setInterviewContextAutoExtract(false);
      useSettingsStore.getState().setInterviewContextAutoExtract(true);
      expect(useSettingsStore.getState().interviewContextAutoExtract).toBe(true);
    });

    it('persists interviewContextAutoExtract to localStorage', () => {
      useSettingsStore.getState().setInterviewContextAutoExtract(false);

      const partialize = useSettingsStore.persist.getOptions().partialize;
      if (!partialize) {
        throw new Error('settings store partialize is required');
      }

      const persisted = partialize(useSettingsStore.getState()) as {
        interviewContextAutoExtract: boolean;
      };

      expect(persisted.interviewContextAutoExtract).toBe(false);
    });
  });

  describe('independent settings', () => {
    it('allows interviewContextEnabled and interviewContextAutoExtract to be set independently', () => {
      // Enable context but disable auto-extract
      useSettingsStore.getState().setInterviewContextEnabled(true);
      useSettingsStore.getState().setInterviewContextAutoExtract(false);

      const state = useSettingsStore.getState();
      expect(state.interviewContextEnabled).toBe(true);
      expect(state.interviewContextAutoExtract).toBe(false);
    });

    it('allows both settings to be true', () => {
      useSettingsStore.getState().setInterviewContextEnabled(true);
      useSettingsStore.getState().setInterviewContextAutoExtract(true);

      const state = useSettingsStore.getState();
      expect(state.interviewContextEnabled).toBe(true);
      expect(state.interviewContextAutoExtract).toBe(true);
    });

    it('allows both settings to be false', () => {
      useSettingsStore.getState().setInterviewContextEnabled(false);
      useSettingsStore.getState().setInterviewContextAutoExtract(false);

      const state = useSettingsStore.getState();
      expect(state.interviewContextEnabled).toBe(false);
      expect(state.interviewContextAutoExtract).toBe(false);
    });
  });
});
