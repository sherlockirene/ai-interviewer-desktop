// 公共音频证据捕获适配器的生命周期契约测试。
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createEnergyVadProvider } from 'lib/audio-core/vad';
import { resamplePcm16To16kMono } from 'lib/audio-core/normalizer/resamplePcm16To16kMono';
import type { VadProvider } from 'lib/audio-core/vad';
import type { AudioChunk } from 'shared/audio/types';
import type { CapturedAudioSegmentInput } from 'renderer/application/domain/replay/audioBindings';
import {
  createAudioEvidenceCapture,
} from 'lib/audio-core/pipeline/AudioEvidenceCapture';
import { createNodeAudioEvidenceCapture } from '../audioEvidenceCapture';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  for (const directory of temporaryDirectories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

const remoteSegment: CapturedAudioSegmentInput = {
  segmentId: 'remote-1',
  audioParty: 'remote',
  durationSec: 1,
  effectiveSpeechSec: 0.8,
  storageRef: '/recordings/remote-1.wav',
  capturedAt: 120,
  captureConfig: { mode: 'system' },
};

describe('createAudioEvidenceCapture', () => {
  it('在公共保存入口按声明格式归一化实际采集 chunk', () => {
    const captureSession = {
      /** 中文：记录保存入口最终接收的统一 PCM。 */
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(null),
    };
    const capture = createAudioEvidenceCapture({
      createCaptureSession: vi.fn(() => captureSession),
    });
    const inputChunk: AudioChunk = {
      /** 中文：测试非目标采样率和双声道输入。 */
      data: Int16Array.from([100, 300, 200, 400, 300, 500]),
      format: { sampleRate: 48_000, channels: 2, bitDepth: 16 },
      source: 'system',
      timestamp: 100,
    };

    capture.start({
      /** 中文：保存链声明的统一 WAV PCM 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'system',
      audioParty: 'remote',
      captureConfig: { mode: 'system' },
    });
    capture.appendChunk(inputChunk);

    const expected = resamplePcm16To16kMono(inputChunk).chunk.data;
    expect(captureSession.appendChunk).toHaveBeenCalledWith(expected);
  });

  it('按调用方指定的音频角色保存 local 证据，而不是写死 remote', async () => {
    const captureSession = {
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(null),
    };
    const capture = createAudioEvidenceCapture({
      createCaptureSession: vi.fn(() => captureSession),
    });

    capture.start({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'device',
      audioParty: 'local',
      captureConfig: { mode: 'device' },
    });

    expect(captureSession.start).toHaveBeenCalledWith({
      audioParty: 'local',
      captureConfig: { mode: 'device' },
    });
  });

  it('把采集阶段 fallback 统计透传到公共证据会话', async () => {
    const captureSession = {
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(remoteSegment),
    };
    const capture = createAudioEvidenceCapture({
      createCaptureSession: vi.fn(() => captureSession),
    });
    const fallbackStats = {
      durationSec: 3,
      effectiveSpeechSec: 1.5,
    };

    capture.start({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'system',
      audioParty: 'remote',
      captureConfig: { mode: 'system' },
    });
    await capture.stop(fallbackStats);

    expect(captureSession.stop).toHaveBeenCalledWith(fallbackStats);
  });

  it('persists normalized remote PCM as a replay WAV with the node factory', async () => {
    const directory = await mkdtemp(
      path.join(os.tmpdir(), 'ai-interviewer-remote-replay-')
    );
    temporaryDirectories.push(directory);
    const energyProvider = createEnergyVadProvider();
    /** 用 energy 的确定性分段模拟生产 Silero provider 成功返回。 */
    const sileroProvider: VadProvider = {
      id: 'silero',
      analyze: async input => ({
        ...(await energyProvider.analyze(input)),
        providerId: 'silero',
      }),
    };
    const capture = createNodeAudioEvidenceCapture({
      recordingsDirectory: directory,
      now: () => 120,
      createSileroProvider: () => sileroProvider,
    });
    capture.start({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'system',
      audioParty: 'remote',
      captureConfig: { mode: 'system' },
    });
    const speechLikePcm = new Int16Array(48_000);
    speechLikePcm.fill(8_000, 16_000, 32_000);
    capture.appendChunk({
      data: speechLikePcm,
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'system',
      timestamp: 100,
    });

    const segment = await capture.stop();

    expect(segment).toMatchObject({
      audioParty: 'remote',
      vadEngine: 'silero',
      outputKind: 'compact',
      processingVersion: 1,
    });
    expect((await readFile(segment?.storageRef ?? '')).byteLength).toBeGreaterThan(
      44
    );
  });

  it('forwards normalized chunks and rotates without stopping capture', async () => {
    const captureSession = {
      start: vi.fn(),
      appendChunk: vi.fn(),
      finalizeAndRotate: vi.fn().mockResolvedValue(remoteSegment),
      stop: vi.fn().mockResolvedValue(remoteSegment),
    };
    const createCaptureSession = vi.fn(() => captureSession);
    const capture = createAudioEvidenceCapture({ createCaptureSession });

    capture.start({
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'system',
      audioParty: 'remote',
      captureConfig: { mode: 'system' },
    });
    capture.appendChunk({
      data: new Int16Array([1, 2, 3]),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      source: 'system',
      timestamp: 100,
    });

    expect(await capture.finalizeAndRotate()).toBe(remoteSegment);
    expect(captureSession.appendChunk).toHaveBeenCalledWith(
      new Int16Array([1, 2, 3])
    );
    expect(captureSession.stop).not.toHaveBeenCalled();
    expect(await capture.stop()).toBe(remoteSegment);
  });
});
