export const behaviorSectionText = {
  heading: 'Advanced Settings',
  description: 'Tune streaming segmentation without changing the AI workflow.',
  silenceLabel: 'Auto-commit silence (ms)',
  minCharsLabel: 'Auto-commit minimum characters',
  sentenceWindowLabel: 'Tencent sentence window (sec, max 60)',
  sentenceTrimLeadingSilenceLabel: 'Trim leading silence before send',
  sentenceMinSpeechMsLabel: 'Minimum speech duration (ms)',
  vadEngineLabel: 'VAD engine',
  vadCompactEnabledLabel: 'Enable mid-sentence silence compaction',
  vadEngineOptions: {
    energy: 'Energy (current default)',
    silero: 'Silero VAD (experimental)',
  },
  sttTuningHeading: 'STT Tuning',
  sttTuningDescription:
    'Tune online refine scheduling and diagnostics without code edits.',
  sttTuningResetButton: 'Reset tuning',
  sttTuningPreset: {
    heading: 'Preset',
    customLabel: 'Custom',
    options: {
      balanced: 'Balanced',
      'noisy-room': 'Noisy Room',
      'soft-voice': 'Soft Voice',
      'low-latency': 'Low Latency',
    },
    resetStageButtons: {
      capture: 'Reset capture',
      windowing: 'Reset windowing',
      refine: 'Reset refine',
      commitDiagnostics: 'Reset diagnostics',
    },
  },
  sttTuningStageStatus: {
    enabled: 'Enabled',
    disabled: 'Disabled',
  },
  sttTuningLabels: {
    energyGateEnabled: 'Enable energy gate',
    adaptiveGateEnabled: 'Enable adaptive gate',
    windowingEnabled: 'Enable sentence windowing',
    sileroRefineEnabled: 'Enable Silero refine',
    captureWindowSec: 'Capture window (sec)',
    preRollMs: 'Pre-roll (ms)',
    hangoverMs: 'Audio tail after silence (ms)',
    mergeGapMs: 'Merge gap (ms)',
    rightEdgeProtectionSec: 'Right-edge protection (sec)',
    minSpeechMs: 'Min speech (ms)',
    eventDrivenEnabled: 'Enable event-driven refine',
    fallbackIntervalSec: 'Fallback interval (sec)',
    refineSliceSec: 'Refine slice (sec)',
    minUnrefinedSec: 'Min unrefined span (sec)',
    maxQueuePending: 'Max refine queue pending',
    degradeFailThreshold: 'Degrade fail threshold',
    recoverProbeSec: 'Recover probe interval (sec)',
    sendRefineWaitMs: 'Commit wait for refine (ms)',
    patchHighlightMs: 'Patch highlight (ms)',
    showRefineDiagnostics: 'Show refine diagnostics',
  },
  sttTuningGroupLabels: {
    capture: 'Capture (Energy Gate)',
    windowing: 'Windowing',
    refine: 'Refine (Silero)',
    commitDiagnostics: 'Commit & Diagnostics',
  },
  sttTuningGroupDescriptions: {
    capture: 'Controls speech boundary detection and continuity.',
    windowing: 'Controls 60-second sentence window buffering behavior.',
    refine: 'Controls async refine queue and fallback cadence.',
    commitDiagnostics: 'Controls commit delay and diagnostics rendering.',
  },
  sttTuningLabelTooltips: {
    adaptiveGateEnabled:
      'Auto-adjusts threshold in noisy environments to reduce false triggers.',
    minSpeechMs: 'Shorter value captures quieter and shorter utterances.',
    preRollMs:
      'Keeps a little audio before speech onset to avoid clipped starts.',
    hangoverMs:
      'Keeps audio for this duration after speech drops to avoid clipping sentence endings.',
    mergeGapMs: 'Merges short pauses into one sentence segment.',
    captureWindowSec:
      'How much recent audio remains available for window commit.',
    rightEdgeProtectionSec:
      'Protects the newest edge from being committed too early.',
    eventDrivenEnabled:
      'If enabled, refine runs on VAD events instead of periodic polling only.',
    fallbackIntervalSec:
      'Polling interval when event-driven refine cannot trigger.',
    refineSliceSec: 'Chunk size used for each refine pass.',
    minUnrefinedSec: 'Minimum unresolved span required before refine runs.',
    maxQueuePending: 'Upper bound of refine backlog before degradation mode.',
    degradeFailThreshold:
      'Failure count threshold before refine enters degraded mode.',
    recoverProbeSec: 'Probe interval for exiting degraded mode.',
    sendRefineWaitMs: 'Wait time for refine patch before sending final commit.',
    patchHighlightMs: 'How long patch highlights stay visible in preview.',
    showRefineDiagnostics:
      'Shows internal refine diagnostics in the pending preview panel.',
  },
  timeoutLabel: 'AI request timeout (ms)',
  formatLabel: 'Question cleanup',
  formatOptions: {
    basic: 'Basic cleanup (recommended)',
    structured: 'Structured cleanup (coming soon)',
  },
  streamThrottle: {
    heading: 'Stream Output Performance',
    description: 'Adjust AI stream output performance and response balance.',
    enabledLabel: 'Enable adaptive throttling',
    presets: {
      smooth: 'Smooth',
      balanced: 'Balanced',
      performance: 'Performance',
    },
    contentIntervalLabel: 'Content update interval',
    reasoningIntervalLabel: 'Reasoning update interval',
    helperText:
      'Based on recent stream-chunk density, the system adjusts the display interval from your selected base toward 100 ms. A lower base interval responds sooner but updates more often; a higher interval is steadier but adds display latency.',
  },
  memory: {
    heading: 'Memory Section',
    description:
      'Adjust how short-term history and long-term retrieval behave.',
    interviewContextToggle: {
      title: 'Enable Interview Context',
      description:
        'Include extracted resume and job details in answers. This toggle does not start extraction.',
    },
    shortTermToggle: {
      title: 'Enable short-term memory',
      description:
        'Include summaries of earlier Q&A from this session in the answer context.',
    },
    missingEmbeddingAlert:
      'Select an embedding provider and model before enabling ' +
      'long-term memory.',
    missingKnowledgeBaseAlert:
      'Select at least one knowledge base before enabling ' +
      'long-term memory.',
    shortTermCountLabel: 'Short-term memory limit',
    shortTermCountHelper:
      "Sets how many previous Q&A turns are included in each answer's context (up to 30).",
    longTermTopKLabel: 'Long-term retrieval depth',
    longTermTopKHelper:
      'Adds up to 10 relevant excerpts to keep answer context focused.',
  },
} as const;
