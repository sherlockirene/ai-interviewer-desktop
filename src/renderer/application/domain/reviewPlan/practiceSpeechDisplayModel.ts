// 复习专用语音能力的稳定展示契约；由语音服务产出，UI 只读消费。

/** 复习录音可选择的输入设备。 */
export interface PracticeAudioDeviceDisplayModel {
  /** 音频输入设备标识。 */
  id: string;
  /** 音频输入设备名称。 */
  label: string;
  /** 当前设备是否被选择。 */
  selected: boolean;
}

/** 复习专用语音控制器状态。 */
export interface PracticeSpeechDisplayModel {
  /** 当前底层能力映射出的稳定语音交互模式，不暴露 provider。 */
  mode: 'continuous_session' | 'buffered_submit';
  /** 当前复习语音能力是否可用，以及不可用的明确原因。 */
  availability:
    | 'available'
    | 'capability_unavailable'
    | 'device_missing'
    | 'realtime_stt_active';
  /** 本地录音生命周期；停止后音频仍可保存或提交识别。 */
  captureStatus: 'idle' | 'capturing' | 'stopped' | 'unavailable' | 'error';
  /** 当前识别任务生命周期。 */
  recognitionStatus: 'idle' | 'recognizing' | 'completed' | 'error';
  /** 当前可选择的复习输入设备。 */
  devices: PracticeAudioDeviceDisplayModel[];
  /** 累积提交模式中已经录制、尚可继续追加的音频摘要。 */
  accumulatedAudio?: {
    /** 当前累积音频片段数。 */
    segmentCount: number;
    /** 当前累积音频总时长。 */
    durationLabel: string;
  };
  /** 权限、设备、录音或识别异常说明。 */
  statusMessage?: string;
  /** 连续识别尚未 final 的临时草稿；只展示，不持久化。 */
  partialTranscript?: string;
}
