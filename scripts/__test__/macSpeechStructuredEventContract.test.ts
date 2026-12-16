// macOS Speech 原生结构化转写事件与 ABI 契约测试。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('macSpeech structured event contract', () => {
  it('defines stable session, segment, revision, kind, and text fields', () => {
    const source = readFileSync(
      resolve('src/shared/stt/macosNativeTranscriptEvent.ts'),
      'utf8'
    );
    for (const field of ['sessionId', 'segmentId', 'revision', 'kind', 'text']) {
      expect(source).toContain(field);
    }
  });

  it('encodes Swift transcript events as JSON and exposes ABI version 6', () => {
    const models = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechModels.swift'),
      'utf8'
    );
    const runtime = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift'),
      'utf8'
    );
    const addon = readFileSync(
      resolve('src/main/stt/native/macos-addon/src/MacSpeechAddon.mm'),
      'utf8'
    );

    expect(models).toContain('struct MacSpeechTranscriptEvent: Codable');
    expect(runtime).toContain('JSONEncoder().encode(event)');
    expect(addon).toContain('exports.Set("nativeApiVersion", "6")');
    expect(addon).toContain('exports.Set("sendAudio"');
    expect(addon).toContain('exports.Set("transcribeFile"');
    expect(addon).toContain('exports.Set("cancelFileTranscription"');
    expect(addon).toContain('partial, value, true');
    expect(addon).toContain('final, value, true');
  });
});
