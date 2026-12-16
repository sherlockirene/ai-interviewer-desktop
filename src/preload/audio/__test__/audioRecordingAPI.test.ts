import { beforeEach, describe, expect, it, vi } from 'vitest';

const startMock = vi.fn().mockResolvedValue(undefined);
const stopMock = vi.fn().mockResolvedValue({
  captured: true,
  durationSec: 10,
  effectiveSpeechSec: 4,
});
const getStateMock = vi.fn(() => 'idle');
const onDataMock = vi.fn();
const offDataMock = vi.fn();
const readFileMock = vi.fn();
const unlinkMock = vi.fn();
const writeMock = vi.fn().mockResolvedValue(undefined);
let evidenceErrorHandler:
  | ((stage: string, error: unknown) => void)
  | undefined;

vi.mock('node:fs/promises', () => ({
  readFile: (...args: unknown[]) => readFileMock(...args),
  unlink: (...args: unknown[]) => unlinkMock(...args),
}));

vi.mock('../../../lib/audio/recording/AudioRecordingSession', () => ({
  AudioRecordingSession: vi.fn(
    (
      _input: unknown,
      _writer: unknown,
      _createEngine: unknown,
      onEvidenceError?: (stage: string, error: unknown) => void
    ) => {
      evidenceErrorHandler = onEvidenceError;
      return {
        start: startMock,
        stop: stopMock,
        getState: getStateMock,
        onData: onDataMock,
        offData: offDataMock,
      };
    }
  ),
}));

vi.mock('../NodeAudioFileWriter', () => ({
  NodeAudioFileWriter: vi.fn(() => ({ write: writeMock })),
}));

vi.mock('../SystemAudioInput', () => ({
  SystemAudioInput: vi.fn(),
}));

describe('createAudioRecordingAPI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    evidenceErrorHandler = undefined;
  });

  it('将 AI 题目语音保存到应用音频目录并可供现有证据播放器读取', async () => {
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();
    const bytes = new ArrayBuffer(48);
    const saved = await api.saveGeneratedPlaybackAudio({ assetId: 'speech:one', audio: bytes });
    expect(saved.path).toContain('/recordings/');
    expect(saved.path).toMatch(/\.wav$/);
    expect(writeMock).toHaveBeenCalledWith(saved.path, expect.any(Uint8Array));
    readFileMock.mockResolvedValue(Buffer.from(bytes));
    expect((await api.readPlaybackAudio({ path: saved.path })).audio.byteLength).toBe(48);
  });

  it('generates and returns a local replay audio path when path is omitted', async () => {
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();

    const result = await api.start({
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    });

    expect(startMock).toHaveBeenCalledWith({
      path: expect.stringContaining('/recordings/'),
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    });
    expect(startMock.mock.calls[0][0].path).not.toContain('/T/');
    expect(result.path).toContain('ai-interviewer-local-audio-');
    expect(result.path).toContain('/recordings/');
    expect(result.path).toContain('.wav');
  });

  it('injects the production replay evidence processor into local recording', async () => {
    vi.resetModules();
    await import('../audioRecordingAPI');
    const { AudioRecordingSession } = await import(
      '../../../lib/audio/recording/AudioRecordingSession'
    );

    expect(vi.mocked(AudioRecordingSession)).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.any(Function),
      expect.any(Function)
    );
  });

  it('returns captured status when recording stops', async () => {
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();

    const result = await api.stop();

    expect(result).toEqual({
      captured: true,
      durationSec: 10,
      effectiveSpeechSec: 4,
    });
  });

  it('subscribes to recording data for lightweight input detection', async () => {
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();
    const listener = vi.fn();

    const unsubscribe = api.onData(listener);
    unsubscribe();

    expect(onDataMock).toHaveBeenCalledWith(listener);
    expect(offDataMock).toHaveBeenCalledWith(listener);
  });

  it('publishes normalized evidence failures to subscribers', async () => {
    vi.resetModules();
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();
    const listener = vi.fn();
    const unsubscribe = api.onAudioEvidenceError(listener);
    const evidenceError = new Error('audio persistence failed');

    evidenceErrorHandler?.('stop', evidenceError);

    expect(listener).toHaveBeenCalledWith({
      code: 'retryable',
      reason: 'audio_evidence_stop_failed',
      message: 'audio persistence failed',
    });
    unsubscribe();
  });

  it('reads a saved replay recording for renderer blob playback', async () => {
    readFileMock.mockResolvedValue(Buffer.from([1, 2, 3]));
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();
    const startResult = await api.start({
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    });

    const result = await api.readPlaybackAudio({ path: startResult.path });

    expect(readFileMock).toHaveBeenCalledWith(startResult.path);
    expect(Array.from(new Uint8Array(result.audio))).toEqual([1, 2, 3]);
    expect(result.mimeType).toBe('audio/wav');
  });

  it('rejects playback reads outside the app recordings directory', async () => {
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();

    await expect(
      api.readPlaybackAudio({ path: '/Users/someone/Desktop/private.wav' })
    ).rejects.toThrow('audio playback path is not allowed');
    expect(readFileMock).not.toHaveBeenCalled();
  });

  it('deletes a saved replay recording from the allowed recordings directory', async () => {
    unlinkMock.mockResolvedValue(undefined);
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();
    const startResult = await api.start({
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    });

    await api.deletePlaybackAudio({ path: startResult.path });

    expect(unlinkMock).toHaveBeenCalledWith(startResult.path);
  });

  it('rejects playback deletes outside the app recordings directory', async () => {
    const { createAudioRecordingAPI } = await import('../audioRecordingAPI');
    const api = createAudioRecordingAPI();

    await expect(
      api.deletePlaybackAudio({ path: '/Users/someone/Desktop/private.wav' })
    ).rejects.toThrow('audio playback path is not allowed');
    expect(unlinkMock).not.toHaveBeenCalled();
  });
});
