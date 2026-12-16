import type { MacosNativeTranscriptEvent } from 'shared/stt/macosNativeTranscriptEvent';

/** 从真实 WAV 事件模式提炼的脱敏 fixture，保留累计扩展和 rewrite。 */
export const macosSpeechRewriteSession: MacosNativeTranscriptEvent[] = [
  { sessionId: 'fixture-session', segmentId: 1, revision: 1, kind: 'partial', text: '每层时间关联' },
  { sessionId: 'fixture-session', segmentId: 1, revision: 2, kind: 'partial', text: '每层时间关联关联信息' },
  { sessionId: 'fixture-session', segmentId: 1, revision: 3, kind: 'partial', text: '每一层时间关联信息' },
  { sessionId: 'fixture-session', segmentId: 1, revision: 4, kind: 'final', text: '每层时间关联信息' },
];
