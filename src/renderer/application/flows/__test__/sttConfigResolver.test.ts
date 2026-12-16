// Tests for STT config resolvers.
import { describe, expect, it } from 'vitest';
import {
  resolveSttListenConfig,
  buildVadConfig,
  mergeSttListenConfig,
} from '../stt/sttFlowSteps';

describe('STT Config Resolvers - 10.12.4', () => {
  describe('resolveSttListenConfig', () => {
    it('resolves minimal config with silenceMs', () => {
      const result = resolveSttListenConfig({ silenceMs: 900 });

      expect(result).toEqual({
        autoCommitSilenceMs: 900,
        sentenceWindowSec: undefined,
        sentenceTrimLeadingSilence: undefined,
        sentenceMinSpeechMs: undefined,
        vadEngine: undefined,
        vadCompactEnabled: undefined,
      });
    });

    it('resolves full config with all options', () => {
      const result = resolveSttListenConfig({
        silenceMs: 1200,
        minChars: 10,
        sentenceWindowSec: 3,
        sentenceTrimLeadingSilence: true,
        sentenceMinSpeechMs: 500,
        vadEngine: 'silero',
        vadCompactEnabled: true,
      });

      expect(result).toEqual({
        autoCommitSilenceMs: 1200,
        sentenceWindowSec: 3,
        sentenceTrimLeadingSilence: true,
        sentenceMinSpeechMs: 500,
        vadEngine: 'silero',
        vadCompactEnabled: true,
      });
    });

    it('preserves undefined for optional fields', () => {
      const result = resolveSttListenConfig({
        silenceMs: 900,
        vadEngine: 'energy',
      });

      expect(result.vadEngine).toBe('energy');
      expect(result.sentenceWindowSec).toBeUndefined();
    });

    it('gates window and refine options when module switches are disabled', () => {
      const result = resolveSttListenConfig({
        silenceMs: 1200,
        sentenceWindowSec: 3,
        sentenceTrimLeadingSilence: true,
        sentenceMinSpeechMs: 500,
        vadEngine: 'silero',
        vadCompactEnabled: true,
        sttTuningConfig: {
          energyGateEnabled: false,
          windowingEnabled: false,
          sileroRefineEnabled: false,
          adaptiveGateEnabled: true,
          eventDrivenEnabled: true,
          showRefineDiagnostics: true,
        },
      });

      expect(result).toMatchObject({
        sentenceWindowSec: undefined,
        sentenceTrimLeadingSilence: undefined,
        sentenceMinSpeechMs: undefined,
        vadEngine: 'energy',
        sttTuningConfig: {
          energyGateEnabled: false,
          windowingEnabled: false,
          sileroRefineEnabled: false,
          adaptiveGateEnabled: false,
          eventDrivenEnabled: false,
          showRefineDiagnostics: false,
        },
      });
    });
  });

  describe('buildVadConfig', () => {
    it('builds empty config', () => {
      const result = buildVadConfig({});

      expect(result).toEqual({
        sentenceWindowSec: undefined,
        sentenceTrimLeadingSilence: undefined,
        sentenceMinSpeechMs: undefined,
        vadEngine: undefined,
        vadCompactEnabled: undefined,
      });
    });

    it('builds full config', () => {
      const result = buildVadConfig({
        sentenceWindowSec: 5,
        sentenceTrimLeadingSilence: false,
        sentenceMinSpeechMs: 800,
        vadEngine: 'silero',
        vadCompactEnabled: true,
      });

      expect(result).toEqual({
        sentenceWindowSec: 5,
        sentenceTrimLeadingSilence: false,
        sentenceMinSpeechMs: 800,
        vadEngine: 'silero',
        vadCompactEnabled: true,
      });
    });

    it('builds partial config', () => {
      const result = buildVadConfig({
        vadEngine: 'energy',
      });

      expect(result).toEqual({
        sentenceWindowSec: undefined,
        sentenceTrimLeadingSilence: undefined,
        sentenceMinSpeechMs: undefined,
        vadEngine: 'energy',
        vadCompactEnabled: undefined,
      });
    });
  });

  describe('mergeSttListenConfig', () => {
    it('merges base config only', () => {
      const result = mergeSttListenConfig({
        deviceId: 'test-device',
        language: 'en-US',
        autoCommitSilenceMs: 900,
      });

      expect(result).toEqual({
        deviceId: 'test-device',
        language: 'en-US',
        autoCommitSilenceMs: 900,
      });
    });

    it('merges all config parts', () => {
      const result = mergeSttListenConfig(
        {
          deviceId: 'test-device',
          autoCommitSilenceMs: 1200,
        },
        {
          sentenceWindowSec: 3,
          vadEngine: 'silero',
        }
      );

      expect(result).toEqual({
        deviceId: 'test-device',
        autoCommitSilenceMs: 1200,
        sentenceWindowSec: 3,
        vadEngine: 'silero',
      });
    });

    it('merges with undefined parts', () => {
      const result = mergeSttListenConfig(
        { autoCommitSilenceMs: 900 },
        undefined
      );

      expect(result).toEqual({
        autoCommitSilenceMs: 900,
      });
    });

    it('later parts override earlier parts with same keys', () => {
      const result = mergeSttListenConfig(
        { autoCommitSilenceMs: 900, sentenceWindowSec: 2 },
        { sentenceWindowSec: 5 }
      );

      expect(result.sentenceWindowSec).toBe(5);
      expect(result.autoCommitSilenceMs).toBe(900);
    });
  });
});
