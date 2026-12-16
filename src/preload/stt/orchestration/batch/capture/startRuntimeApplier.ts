// Applies start runtime config to controller mutable runtime dependencies.
export const applySttBatchStartRuntime = (input: {
  startRuntimeConfig: {
    tuningConfig: {
      sileroRefineEnabled: boolean;
      preRollMs: number;
      hangoverMs: number;
      mergeGapMs: number;
    };
    sentenceWindowConfig: {
      windowSeconds: number;
      trimLeadingSilence: boolean;
      minSpeechMs: number;
    };
    sentenceVadConfig: {
      engine: 'energy' | 'silero';
      compactEnabled: boolean;
    };
    captureSource: 'system' | 'device';
  };
  setTuningConfig: (value: unknown) => void;
  setSentenceWindowConfig: (value: {
    windowSeconds: number;
    trimLeadingSilence: boolean;
    minSpeechMs: number;
  }) => void;
  setSentenceVadConfig: (value: {
    engine: 'energy' | 'silero';
    compactEnabled: boolean;
  }) => void;
  resetRefineHealth: () => void;
  applySentenceVad: (value: {
    engine: 'energy' | 'silero';
    compactEnabled: boolean;
  }) => void;
  setBufferMaxSeconds: (value: number) => void;
  createOnlineProcessing: (input: {
    maxSeconds: number;
    source: 'system' | 'device';
    sileroRefineEnabled: boolean;
    minSpeechMs: number;
    preRollMs: number;
    hangoverMs: number;
    mergeGapMs: number;
  }) => unknown;
  setOnlineProcessing: (value: unknown) => void;
  setRefineAnalyzer: (input: {
    source: 'system' | 'device';
    minSpeechMs: number;
  }) => void;
}) => {
  input.setTuningConfig(input.startRuntimeConfig.tuningConfig);
  input.setSentenceWindowConfig(input.startRuntimeConfig.sentenceWindowConfig);
  input.setSentenceVadConfig(input.startRuntimeConfig.sentenceVadConfig);
  input.resetRefineHealth();
  input.applySentenceVad(input.startRuntimeConfig.sentenceVadConfig);
  input.setBufferMaxSeconds(
    input.startRuntimeConfig.sentenceWindowConfig.windowSeconds
  );
  input.setOnlineProcessing(
    input.createOnlineProcessing({
      maxSeconds: input.startRuntimeConfig.sentenceWindowConfig.windowSeconds,
      source: input.startRuntimeConfig.captureSource,
      sileroRefineEnabled:
        input.startRuntimeConfig.tuningConfig.sileroRefineEnabled,
      minSpeechMs: input.startRuntimeConfig.sentenceWindowConfig.minSpeechMs,
      preRollMs: input.startRuntimeConfig.tuningConfig.preRollMs,
      hangoverMs: input.startRuntimeConfig.tuningConfig.hangoverMs,
      mergeGapMs: input.startRuntimeConfig.tuningConfig.mergeGapMs,
    })
  );
  input.setRefineAnalyzer({
    source: input.startRuntimeConfig.captureSource,
    minSpeechMs: input.startRuntimeConfig.sentenceWindowConfig.minSpeechMs,
  });
};
