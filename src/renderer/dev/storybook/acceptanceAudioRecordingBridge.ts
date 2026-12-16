// 完整应用验收的隔离内存音频文件桥，不访问真实磁盘。
export function createAcceptanceAudioRecordingBridge() {
  const audioFiles = new Map<string, ArrayBuffer>();
  return {
    /** 为已合成音频创建仅在当前 Story 可见的引用。 */
    saveGeneratedPlaybackAudio: async ({
      assetId,
      audio,
    }: { assetId: string; audio: ArrayBuffer }) => {
      const path = `acceptance-audio://${encodeURIComponent(assetId)}`;
      audioFiles.set(path, audio.slice(0));
      return { path };
    },
    /** 从当前 Story 的内存读取已保存的音频。 */
    readPlaybackAudio: async ({ path }: { path: string }) => {
      const audio = audioFiles.get(path);
      if (!audio) throw new Error('acceptance_audio_missing');
      return { audio: audio.slice(0), mimeType: 'audio/wav' as const };
    },
    /** 从当前 Story 的内存删除音频。 */
    deletePlaybackAudio: async ({ path }: { path: string }) => {
      audioFiles.delete(path);
    },
  };
}
