// macOS Speech 进程内运行时的线程、生命周期和 UI 隔离契约测试。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('macSpeechNative runtime contract', () => {
  it('macOS Speech 运行时只消费外部音频，不保留原生采集旁路', () => {
    const runtime = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift'),
      'utf8'
    );
    const devices = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechDevices.swift'),
      'utf8'
    );

    // 中文：采集职责已经属于公共 Audio Source，原生 Speech 只能接收统一 PCM。
    expect(runtime).toContain('func sendAudio');
    expect(runtime).not.toContain('AVAudioEngine');
    expect(runtime).not.toContain('audioEngine');
    expect(runtime).not.toContain('installTap');
    expect(runtime).not.toContain('setMacSpeechInputDevice');
    expect(runtime).not.toContain('stabilizeMacSpeechInputRoute');
    expect(devices).not.toContain('setMacSpeechInputDevice');
    expect(devices).not.toContain('stabilizeMacSpeechInputRoute');
  });

  it('uses serialized generation-based lifecycle without an app delegate', () => {
    const runtimePath = resolve(
      'src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift'
    );
    expect(existsSync(runtimePath)).toBe(true);
    const source = readFileSync(runtimePath, 'utf8');

    expect(source).toContain('DispatchQueue');
    expect(source).toContain('generation');
    expect(source).toContain('DispatchSourceTimer');
    expect(source).toContain('func sendAudio');
    expect(source).not.toContain('AVAudioEngine');
    expect(source).not.toContain('installTap');
    expect(source).not.toContain('NSApplication');
    expect(source).not.toContain('NSApp');
  });

  it('bridges native events through ThreadSafeFunction', () => {
    const addon = readFileSync(
      resolve('src/main/stt/native/macos-addon/src/MacSpeechAddon.mm'),
      'utf8'
    );

    expect(addon).toContain('ThreadSafeFunction');
    expect(addon).toContain('onPartial');
    expect(addon).toContain('onFinal');
    expect(addon).toContain('onError');
  });

  it('accepts external PCM audio without starting a second native capture engine', () => {
    const runtime = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift'),
      'utf8'
    );
    const models = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechModels.swift'),
      'utf8'
    );
    const addon = readFileSync(
      resolve('src/main/stt/native/macos-addon/src/MacSpeechAddon.mm'),
      'utf8'
    );

    // 中文：外部来源已经由公共音频管道采集，原生层只能接收并转码音频片段。
    expect(models).toContain('inputMode');
    expect(runtime).toContain('external_audio');
    expect(runtime).toContain('func sendAudio');
    expect(runtime).toContain('AVAudioPCMBuffer');
    expect(addon).toContain('mac_speech_send_audio');
    expect(addon).toContain('exports.Set("sendAudio"');
  });

  it('converts public PCM16 into mono Float32 before appending to Apple Speech', () => {
    const runtime = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift'),
      'utf8'
    );
    const decodeStart = runtime.indexOf('private func decodeExternalAudio(');
    const decodeEnd = runtime.indexOf(
      '/// 解析标准 RIFF/WAVE',
      decodeStart
    );
    const decodeMethod = runtime.slice(decodeStart, decodeEnd);

    // 中文：公共传输仍然是 PCM16；只在 macOS Provider 边界转换成 Speech
    // 稳定消费的 Float32 单声道，避免 Provider 把协议格式直接泄漏给系统 API。
    expect(decodeMethod).toContain('.pcmFormatFloat32');
    expect(decodeMethod).toContain('floatChannelData');
    expect(decodeMethod).not.toContain('int16ChannelData');
  });

  it('seals a recognition segment on silence and only commits Apple final results', () => {
    const source = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift'),
      'utf8'
    );

    expect(source).not.toContain('dropFirst(lastFinalTranscript.count)');
    expect(source).not.toContain('lastFinalTranscript = trimmed');
    expect(source).not.toContain('self.emitFinal(self.lastTranscript)');
    // 中文：正常停止允许把 Apple 已交付的最后 partial 提升为本次文件终态，
    // 但该兜底只发生在 gracefulStopRequested 分支，不影响实时分段提交规则。
    expect(source).toContain('gracefulStopRequested');
    expect(source).toContain('lastFinalEvent = emitFinal(lastTranscript');
    expect(source).toContain('sealCurrentSegment');
    expect(source).toContain('request.endAudio()');
    expect(source).toContain('didFinishRecognition');
    expect(source).toContain('didFinishSuccessfully');
    expect(source).toContain('startRecognitionSegment');
    expect(source).toContain('MacSpeechPcmBacklog');
    expect(source).toContain('segmentState.phase == .finishing');
    expect(source).not.toContain('sealedTasks');
  });

  it('发送边界主动结束 Speech request 后不把完成回调错误当成 STT 故障', () => {
    const source = readFileSync(
      resolve('src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift'),
      'utf8'
    );
    const completionStart = source.indexOf('private func handleCompleted(');
    const completionEnd = source.indexOf(
      '/// 静音只结束当前 request',
      completionStart
    );
    const completionMethod = source.slice(completionStart, completionEnd);

    // 中文：主动发送边界可能收到 Apple 的 completion error，但不能结束整个 STT 会话。
    expect(completionMethod).toMatch(
      /if segmentSealedForQuestionSend\s*\{[\s\S]*?\}\s*else if let error/
    );
    expect(completionMethod.indexOf('if segmentSealedForQuestionSend')).toBeLessThan(
      completionMethod.indexOf('if let error')
    );
  });
});
