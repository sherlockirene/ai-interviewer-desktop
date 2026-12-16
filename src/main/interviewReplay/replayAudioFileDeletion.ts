// 永久删除卡片时校验并清理应用托管的物理音频文件。
import path from 'node:path';

const isPathInside = (
  /** 待验证的绝对路径。 */ targetPath: string,
  /** 允许访问的父目录。 */ parentPath: string
): boolean => {
  const relativePath = path.relative(parentPath, targetPath);
  return (
    relativePath.length === 0 ||
    (!relativePath.startsWith('..') && !path.isAbsolute(relativePath))
  );
};

const isMissingFileError = (/** 底层文件异常。 */ error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === 'ENOENT';

/** 创建受路径边界保护的音频文件删除器。 */
export const createReplayAudioFileDeleter = (
  /** 录音目录、兼容临时目录和底层删除函数。 */
  input: {
    /** 应用持久化录音目录。 */
    recordingsDirectory: string;
    /** 兼容旧版本录音的系统临时目录。 */
    temporaryDirectory: string;
    /** 实际执行物理文件删除的函数。 */
    unlinkFile: (path: string) => Promise<void>;
  }
): ((path: string) => Promise<void>) => {
  const recordingsDirectory = path.resolve(input.recordingsDirectory);
  const temporaryDirectory = path.resolve(input.temporaryDirectory);
  return async recordingPath => {
    const resolvedPath = path.resolve(recordingPath);
    const legacyTemporaryRecording =
      isPathInside(resolvedPath, temporaryDirectory) &&
      path.basename(resolvedPath).startsWith('ai-interviewer-local-audio-') &&
      path.extname(resolvedPath).toLowerCase() === '.wav';
    if (
      !isPathInside(resolvedPath, recordingsDirectory) &&
      !legacyTemporaryRecording
    ) {
      throw new Error('audio deletion path is not allowed');
    }
    try {
      await input.unlinkFile(resolvedPath);
    } catch (error) {
      if (!isMissingFileError(error)) throw error;
    }
  };
};
