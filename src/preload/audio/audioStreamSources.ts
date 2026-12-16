// Audio capture source helpers for system and device modes.

const requireAudioTrack = (
  /** 中文：应用内桌面捕获返回的候选 MediaStream。 */
  stream: MediaStream
): MediaStream => {
  const hasLiveAudioTrack = stream
    .getAudioTracks()
    .some(track => track.readyState === 'live');
  if (hasLiveAudioTrack) {
    return stream;
  }

  // 中文：没有实时音频轨道时立即释放已经打开的桌面捕获资源，避免假成功和资源泄漏。
  for (const track of stream.getTracks()) {
    track.stop();
  }
  throw new Error('System audio capture returned no live audio track');
};

const requireVideoTrack = (
  /** 中文：应用内屏幕捕获返回的候选 MediaStream。 */
  stream: MediaStream
): MediaStream => {
  const hasLiveVideoTrack = stream
    .getVideoTracks()
    .some(track => track.readyState === 'live');
  if (hasLiveVideoTrack) {
    return stream;
  }

  // 中文：没有实时视频轨道时立即释放探针资源，避免把失败误报成成功。
  for (const track of stream.getTracks()) {
    track.stop();
  }
  throw new Error('Screen capture returned no live video track');
};

const getSystemAudioFromDisplayMedia = async (): Promise<MediaStream> => {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('System audio display media capture unavailable');
  }

  // 中文：主进程 handler 负责注入屏幕来源和 loopback 音频，这里只消费统一流。
  const stream = await navigator.mediaDevices.getDisplayMedia({
    audio: true,
    video: true,
  });
  const audioStream = requireAudioTrack(stream);
  for (const track of audioStream.getVideoTracks()) {
    track.stop();
  }

  return audioStream;
};

export const getSystemAudioStream = async (): Promise<MediaStream> => {
  try {
    // 中文：系统音频统一使用主进程 handler 管理的显示媒体采集链。
    return await getSystemAudioFromDisplayMedia();
  } catch (error) {
    const message =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : String(error);
    throw new Error(`System audio capture failed: ${message}`);
  }
};

/** 中文：通过真实显示媒体入口建立一次屏幕视频流，供权限探针使用。 */
export const getScreenCaptureStream = async (): Promise<MediaStream> => {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Screen capture display media unavailable');
  }

  // 中文：屏幕能力探针与系统音频共用显示媒体入口，但只申请视频轨道。
  const stream = await navigator.mediaDevices.getDisplayMedia({
    audio: false,
    video: true,
  });
  return requireVideoTrack(stream);
};

export const getDeviceAudioStream = async (
  /** 中文：设置层冻结的本地音频设备 ID；缺省时使用系统默认输入。 */
  deviceId?: string
): Promise<MediaStream> => {
  const constraints: MediaStreamConstraints = {
    audio: deviceId ? { deviceId: { exact: deviceId } } : true,
    video: false,
  };
  return navigator.mediaDevices.getUserMedia(constraints);
};
