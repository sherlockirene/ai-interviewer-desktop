// 云端在线 STT 的兼容入口；轨道算法统一由 audio-core 提供。
export {
  createSpeechSegmentTrack as createSttOnlineCloudTrack,
  type SpeechSegmentTrackOptions as SttOnlineCloudTrackOptions,
  type SpeechTrackRangeMs as SttOnlineCloudRangeMs,
} from 'lib/audio-core/pipeline/SpeechSegmentTrack';
