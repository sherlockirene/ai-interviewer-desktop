// Opt-in, redacted tracing for macOS safeStorage call boundaries.
import type { Logger } from 'lib/logger/Logger';
import { createAppLogger } from 'lib/logger';

/** 中文注释：安全存储诊断事件只描述调用边界，绝不携带密钥、密文、会话或转写文本。 */
export type SafeStorageDiagnosticEvent = {
  /** 发起安全存储操作的业务模块。 */
  module: 'auth' | 'byok';
  /** 即将调用的 Electron safeStorage 操作。 */
  operation: 'availability' | 'decrypt' | 'encrypt';
};

let sequence = 0;
const diagnosticLogger = createAppLogger('main');

/** 中文注释：仅由显式环境变量启用，便于定位钥匙串弹窗前的应用侧调用。 */
export const recordSafeStorageDiagnostic = (
  logger: Pick<Logger, 'info'> | undefined,
  event: SafeStorageDiagnosticEvent
): void => {
  if (process.env.SAFE_STORAGE_DIAGNOSTIC !== '1') {
    return;
  }
  sequence += 1;
  (logger ?? diagnosticLogger).info('[safe-storage:diag]', {
    sequence,
    module: event.module,
    operation: event.operation,
  });
};
