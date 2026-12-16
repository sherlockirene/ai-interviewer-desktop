// 短生命周期的设备验收，只输出轨道状态且始终释放真实采集资源。
export type DeviceCheckResult =
  | { ok: true; trackCount: number }
  | { ok: false; errorCode: string };

/** 验证指定类型的实时轨道；不读取、不存储音视频内容。 */
export const probeMediaStream = async (
  open: () => Promise<MediaStream>,
  kind: 'audio' | 'video',
  timeoutMs = 8000
): Promise<DeviceCheckResult> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stream: MediaStream | undefined;
  let timedOut = false;
  const release = (value: MediaStream) => {
    for (const track of value.getTracks()) track.stop();
  };
  const pending = Promise.resolve().then(open);
  try {
    stream = await Promise.race([
      pending,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          reject(new Error('probe_timeout'));
        }, timeoutMs);
      }),
    ]);
    const count = stream
      .getTracks()
      .filter(
        track => track.kind === kind && track.readyState === 'live'
      ).length;
    return count > 0
      ? { ok: true, trackCount: count }
      : { ok: false, errorCode: `no_live_${kind}_track` };
  } catch (error) {
    return {
      ok: false,
      errorCode: timedOut
        ? 'probe_timeout'
        : error instanceof Error
          ? error.name
          : 'probe_failed',
    };
  } finally {
    if (timer) clearTimeout(timer);
    if (stream) release(stream);
    if (timedOut) void pending.then(release, () => undefined);
  }
};
