// 浏览器中模拟原生音频、语音与窗口控制，不访问主机设备或 Electron。
import type { PreloadAPI } from 'preload/api';
import type { AudioCaptureState } from 'shared/audio/types';
import { STAGE_HEIGHT, STAGE_WIDTH } from '../stageCanvas';

type TextListener = Parameters<PreloadAPI['stt']['onFinal']>[0];
const question = '如何设计高并发场景下的缓存一致性方案？';
const demoAnswer =
  '我会先明确一致性要求，使用 Cache Aside，并通过消息重试和 TTL 补齐失败恢复。';
const unsubscribe = () => () => undefined;

/** 创建可停止、可卸载的模拟语音会话，以及独立的窗口状态。 */
export function createMarketingNative(base: PreloadAPI) {
  let transcript = question;
  const audioDevices: PreloadAPI['audioDevices'] = {
    listInputDevices: async () => [
      {
        deviceId: 'marketing-demo-mic',
        label: '演示麦克风（模拟）',
        kind: 'audioinput',
      },
    ],
  };
  let recording: AudioCaptureState = 'idle';
  let opacity = 1;
  let maximized = false;
  let bounds = { width: STAGE_WIDTH, height: STAGE_HEIGHT };
  const final = new Set<TextListener>();
  const partial = new Set<TextListener>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let context: Parameters<TextListener>[1];
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const emit = () => {
    for (const listener of final) listener(transcript, context);
  };
  const stt: PreloadAPI['stt'] = {
    ...base.stt,
    startListeningWithRoute: async input => {
      stop();
      transcript =
        input.route.audioSource === 'microphone' ? demoAnswer : question;
      context = {
        sessionGeneration: input.sessionGeneration ?? 1,
        scopeKey: input.scopeKey,
        sessionId: input.sessionId,
      };
      timer = setTimeout(() => {
        for (const listener of partial)
          listener(transcript.slice(0, 12), context);
        timer = setTimeout(emit, 650);
      }, 500);
    },
    stopListening: async () => {
      stop();
      return null;
    },
    onFinal: listener => {
      final.add(listener);
      return () => {
        final.delete(listener);
      };
    },
    onPartial: listener => {
      partial.add(listener);
      return () => {
        partial.delete(listener);
      };
    },
    onError: unsubscribe,
    onAudioEvidenceError: unsubscribe,
    onLevel: unsubscribe,
    transcribeBoundAudio: async input => ({
      requestId: input.requestId,
      text: '我会先明确一致性要求，使用 Cache Aside，并通过消息重试和 TTL 补齐失败恢复。',
    }),
    cancelBoundAudioTranscription: () => undefined,
    finalizeRemoteAudioSegment: async () => null,
    rotateTranscriptSegmentAtSend: async () => null,
    commitWindowNow: async () => {
      stop();
      emit();
      return transcript;
    },
    clearWindowNow: async () => {
      stop();
    },
    previewWindowAudio: async () => undefined,
    debugRefineWindowNow: async () => undefined,
    updateConfig: async () => undefined,
    listInputDevices: async () => [
      { deviceId: 'marketing-demo-mic', label: '演示麦克风（模拟）' },
    ],
    validateCredentials: async () => ({ ok: true }),
  };
  const audioRecording: PreloadAPI['audioRecording'] = {
    saveGeneratedPlaybackAudio: async ({ assetId }) => ({
      path: `marketing-${assetId}.wav`,
    }),
    start: async () => {
      recording = 'running';
      return { path: 'marketing-demo.wav' };
    },
    stop: async () => {
      recording = 'idle';
      return { captured: true, durationSec: 12, effectiveSpeechSec: 10 };
    },
    getState: () => recording,
    onAudioEvidenceError: unsubscribe,
    onData: unsubscribe,
    readPlaybackAudio: async () => {
      // 有效的 1 秒 PCM WAV，供原生音频播放控件走完加载与结束生命周期。
      const buffer = new ArrayBuffer(16044);
      const view = new DataView(buffer);
      const write = (offset: number, value: string) => {
        for (let i = 0; i < value.length; i++)
          view.setUint8(offset + i, value.charCodeAt(i));
      };
      write(0, 'RIFF');
      view.setUint32(4, 16036, true);
      write(8, 'WAVEfmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 8000, true);
      view.setUint32(28, 16000, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      write(36, 'data');
      view.setUint32(40, 16000, true);
      return { audio: buffer, mimeType: 'audio/wav' };
    },
    deletePlaybackAudio: async () => undefined,
  };
  const window: PreloadAPI['window'] = {
    getOpacity: async () => opacity,
    setOpacity: async value => {
      opacity = value;
    },
    setAlwaysOnTop: async () => undefined,
    getBounds: async () => ({ ...bounds }),
    setBounds: async value => {
      bounds = { ...value };
    },
    minimize: async () => undefined,
    close: async () => undefined,
    toggleMaximize: async () => {
      maximized = !maximized;
      return maximized;
    },
    isMaximized: async () => maximized,
    onMaximizedChange: unsubscribe,
  };
  return {
    stt,
    audioDevices,
    audioRecording,
    window,
    dispose: () => {
      stop();
      partial.clear();
      final.clear();
    },
  };
}
