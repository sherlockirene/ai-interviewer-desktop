// 云端在线 STT 的兼容入口；VAD 状态机统一由 audio-core 提供。
export {
  createSpeechVadStateMachine as createSttOnlineVadStateMachine,
  type SpeechVadConfig as OnlineVadConfig,
  type SpeechVadFrame as OnlineVadFrame,
  type SpeechVadSegment as OnlineVadSegment,
} from 'lib/audio-core/pipeline/SpeechVadStateMachine';
