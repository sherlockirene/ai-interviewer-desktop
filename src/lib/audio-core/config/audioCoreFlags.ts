// Audio-core feature flag helpers used by migration steps.
const TRUTHY_VALUES = new Set(['1', 'true', 'yes', 'on']);

const readBooleanEnv = (
  keys: string[],
  defaultValue = false
): boolean => {
  for (const key of keys) {
    const raw = process.env[key];
    if (typeof raw !== 'string') {
      continue;
    }
    return TRUTHY_VALUES.has(raw.trim().toLowerCase());
  }
  return defaultValue;
};

export const isAudioTraceStagesEnabled = (): boolean =>
  readBooleanEnv(
    ['AUDIO_DEBUG_TRACE_STAGES', 'audio.debug.traceStages'],
    true
  );

export const isAudioResampleForce16kEnabled = (): boolean =>
  readBooleanEnv(
    ['AUDIO_RESAMPLE_FORCE_16K', 'audio.resample.force16k'],
    true
  );

export const isAudioDebugDumpWavStagesEnabled = (): boolean =>
  readBooleanEnv(
    ['AUDIO_DEBUG_DUMP_WAV_STAGES', 'audio.debug.dumpWavStages'],
    true
  );

export const isAudioVadCompactEnabled = (): boolean =>
  readBooleanEnv(['AUDIO_VAD_COMPACT_ENABLED', 'audio.vad.compact'], true);

export const getAudioVadEngine = (): 'energy' | 'silero' => {
  const raw =
    process.env.AUDIO_VAD_ENGINE ?? process.env['audio.vad.engine'] ?? '';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'silero' || normalized === 'ricky') {
    return 'silero';
  }
  return 'energy';
};

export const getAudioVadSileroMode = (): 'shadow' | 'replace' => {
  const raw =
    process.env.AUDIO_VAD_SILERO_MODE ??
    process.env['audio.vad.silero.mode'] ??
    'shadow';
  return raw.trim().toLowerCase() === 'replace' ? 'replace' : 'shadow';
};

export const getAudioVadSileroInitTimeoutMs = (): number => {
  const raw =
    process.env.AUDIO_VAD_SILERO_INIT_TIMEOUT_MS ??
    process.env['audio.vad.silero.initTimeoutMs'] ??
    '1800';
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return 1800;
  }
  return Math.max(300, Math.min(10_000, Math.floor(parsed)));
};

export const getAudioVadSileroInferenceTimeoutMs = (): number => {
  const raw =
    process.env.AUDIO_VAD_SILERO_INFERENCE_TIMEOUT_MS ??
    process.env['audio.vad.silero.inferenceTimeoutMs'] ??
    '1200';
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return 1200;
  }
  return Math.max(150, Math.min(10_000, Math.floor(parsed)));
};

export const isAudioVadSileroShadowEnabled = (): boolean =>
  readBooleanEnv(
    ['AUDIO_VAD_SILERO_SHADOW_ENABLED', 'audio.vad.silero.shadow.enabled'],
    true
  );

export const getAudioEncoderPreferred = (): 'wav' | 'opus' | 'aac' => {
  const raw =
    process.env.AUDIO_ENCODER_PREFERRED ??
    process.env['audio.encoder.preferred'] ??
    '';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'opus') {
    return 'opus';
  }
  if (normalized === 'aac') {
    return 'aac';
  }
  return 'wav';
};
