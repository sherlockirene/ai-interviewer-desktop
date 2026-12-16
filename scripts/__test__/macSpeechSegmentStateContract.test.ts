// macOS Speech 分段状态机与 PCM backlog 的源码契约测试。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('macSpeech segment state contract', () => {
  it('uses an app-owned lifecycle that completes before the next segment', () => {
    const source = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechSegmentState.swift'),
      'utf8'
    );

    expect(source).toContain('enum MacSpeechSegmentPhase');
    expect(source).toContain('case idle');
    expect(source).toContain('case active');
    expect(source).toContain('case finishing');
    expect(source).toContain('case completed');
    expect(source).toContain('func sealActiveSegment');
    expect(source).toContain('func completeFinishingSegment');
  });

  it('keeps ordered PCM chunks in a bounded five-second backlog', () => {
    const source = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechPcmBacklog.swift'),
      'utf8'
    );

    expect(source).toContain('struct BufferedPcmChunk');
    expect(source).toContain('let sequence: UInt64');
    expect(source).toContain('let durationSeconds: Double');
    expect(source).toContain('maxDurationSeconds: Double = 5');
    expect(source).toContain('audio_backlog_overflow');
    expect(source).toContain('func drain');
  });
});
