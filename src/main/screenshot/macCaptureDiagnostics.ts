/** 中文：只提取截图命令的有限诊断字段，不记录原始stderr、文件路径或图像。 */
/** 中文：失败发生于命令、文件读取或图像解码阶段。 */
export type MacCaptureStage = 'command' | 'read' | 'decode';
/** 中文：可安全写入主进程日志的错误摘要，不据此推断系统授权。 */
export const describeMacCaptureFailure = (
  /** 中文：系统命令或文件操作异常。 */ error: unknown,
  /** 中文：主流程标记的当前阶段。 */ failureStage: MacCaptureStage
) => {
  const value =
    error && typeof error === 'object'
      ? (error as { code?: unknown; signal?: unknown; stderr?: unknown })
      : {};
  const stderr =
    typeof value.stderr === 'string' ? value.stderr.slice(0, 2048) : '';
  return {
    failureStage,
    ...(typeof value.code === 'number' && Number.isSafeInteger(value.code)
      ? { commandExitCode: value.code }
      : {}),
    ...(typeof value.code === 'string' && /^[A-Z_0-9]{1,32}$/.test(value.code)
      ? { systemErrorCode: value.code }
      : {}),
    ...(typeof value.signal === 'string' &&
    /^SIG[A-Z]{1,16}$/.test(value.signal)
      ? { signal: value.signal }
      : {}),
    commandReason: /permission denied|not authorized|not permitted/i.test(
      stderr
    )
      ? 'permission_rejected'
      : /could not create image|cannot create image/i.test(stderr)
        ? 'image_unavailable'
        : 'unknown',
  };
};
