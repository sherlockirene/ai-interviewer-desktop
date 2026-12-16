// 卡片永久删除时物理音频路径边界的单元测试。
import { describe, expect, it, vi } from 'vitest';
import { createReplayAudioFileDeleter } from '../replayAudioFileDeletion';

describe('createReplayAudioFileDeleter', () => {
  it('只删除应用录音目录和兼容临时目录中的录音', async () => {
    const unlinkFile = vi.fn(async () => undefined);
    const deleteAudioFile = createReplayAudioFileDeleter({
      recordingsDirectory: '/app-data/recordings',
      temporaryDirectory: '/tmp',
      unlinkFile,
    });

    await deleteAudioFile('/app-data/recordings/card.wav');
    await deleteAudioFile('/tmp/ai-interviewer-local-audio-old.wav');
    await expect(deleteAudioFile('/Users/demo/private.wav')).rejects.toThrow(
      'audio deletion path is not allowed'
    );

    expect(unlinkFile).toHaveBeenCalledTimes(2);
  });

  it('文件已经不存在时保持幂等', async () => {
    const unlinkFile = vi.fn(async () => {
      throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    });
    const deleteAudioFile = createReplayAudioFileDeleter({
      recordingsDirectory: '/app-data/recordings',
      temporaryDirectory: '/tmp',
      unlinkFile,
    });

    await expect(
      deleteAudioFile('/app-data/recordings/missing.wav')
    ).resolves.toBeUndefined();
  });
});
