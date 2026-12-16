// macOS 交互截图错误分类；只负责稳定诊断，不推断系统权限状态。

/** 中文：交互截图在主进程阶段可观测的稳定失败分类。 */
export type InteractiveCaptureErrorCode =
  | 'capture_cancelled'
  | 'capture_failed';

/** 中文：把 screencapture/临时文件错误归一为可观测的截图错误码。 */
export const classifyInteractiveCaptureError = (
  /** 中文：主进程截图命令或临时文件操作抛出的原始异常。 */
  error: unknown
): InteractiveCaptureErrorCode => {
  const candidate =
    error && typeof error === 'object'
      ? (error as {
          /** 中文：Node 文件/命令错误的系统错误码。 */
          code?: unknown;
          /** 中文：Node 报告错误发生阶段的系统调用名称。 */
          syscall?: unknown;
          /** 中文：发生错误的文件或命令路径。 */
          path?: unknown;
        })
      : null;
  if (
    candidate?.code === 'ENOENT' &&
    candidate.syscall === 'open' &&
    typeof candidate.path === 'string' &&
    candidate.path.endsWith('/capture.png')
  ) {
    // 中文：命令成功返回后没有产出文件，是系统交互截图的取消语义。
    return 'capture_cancelled';
  }
  return 'capture_failed';
};
