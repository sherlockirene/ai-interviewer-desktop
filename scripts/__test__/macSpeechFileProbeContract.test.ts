// 固定 WAV 原生探针的命令和 Speech 事件输出契约测试。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('macOS Speech file probe contract', () => {
  it('compares URL control with runtime-equivalent mono PCM input', () => {
    const source = readFileSync(
      resolve('scripts/macos-stt-file-probe/MacSpeechFileProbe.swift'),
      'utf8'
    );

    expect(source).toContain('AVAudioFile');
    expect(source).toContain('SFSpeechURLRecognitionRequest');
    expect(source).toContain('SFSpeechAudioBufferRecognitionRequest');
    expect(source).toContain('buildMonoBuffer');
    expect(source).toContain('request.append(buffer)');
    expect(source).toContain('request.endAudio()');
    expect(source).toContain('"url-control"');
    expect(source).toContain('"pcm-runtime"');
  });

  it('records delegate partial, final, completion, cancellation, and errors', () => {
    const source = readFileSync(
      resolve('scripts/macos-stt-file-probe/MacSpeechFileProbe.swift'),
      'utf8'
    );

    expect(source).toContain('SFSpeechRecognitionTaskDelegate');
    expect(source).toContain('didHypothesizeTranscription');
    expect(source).toContain('didFinishRecognition');
    expect(source).toContain('didFinishSuccessfully');
    expect(source).toContain('speechRecognitionTaskWasCancelled');
    expect(source).toContain('task.error');
    expect(source).toContain('speechRecognitionDidDetectSpeech');
    expect(source).toContain('speechRecognitionTaskFinishedReadingAudio');
    expect(source).toContain('didProcessAudioDuration');
    expect(source).toContain('errorDomain');
    expect(source).toContain('errorCode');
    expect(source).toContain('inputFrames');
    expect(source).toContain('sampleRate');
    expect(source).toContain('channelCount');
  });

  it('keeps the main run loop alive instead of blocking Speech callbacks', () => {
    const source = readFileSync(
      resolve('scripts/macos-stt-file-probe/MacSpeechFileProbe.swift'),
      'utf8'
    );

    expect(source).toContain('RunLoop.current.run');
    expect(source).not.toContain('completed.wait(timeout:');
    expect(source).not.toContain('DispatchSemaphore(value: 0)');
  });

  it('paces PCM and starts the next segment only after successful completion', () => {
    const source = readFileSync(
      resolve('scripts/macos-stt-file-probe/MacSpeechFileProbe.swift'),
      'utf8'
    );

    expect(source).toContain('"paced-segmentation"');
    expect(source).toContain('Thread.sleep(forTimeInterval: chunkDuration)');
    expect(source).toContain('request.endAudio()');
    expect(source).toContain('didFinishSuccessfully');
    expect(source).toContain('backlog');
    expect(source).toContain('activeTaskCount');
  });

  it('exposes an explicit command that never runs as part of pnpm test', () => {
    const packageJson = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));

    expect(packageJson.scripts['test:macos-stt-native']).toBe(
      'bash ./scripts/run-macos-stt-file-probe.sh'
    );
    expect(packageJson.scripts.test).not.toContain('test:macos-stt-native');
  });

  it('accepts the argument separator forwarded by pnpm', () => {
    const source = readFileSync(
      resolve('scripts/run-macos-stt-file-probe.sh'),
      'utf8'
    );

    expect(source).toContain('if [[ "${1:-}" == "--" ]]');
    expect(source).toContain('shift');
  });
});
