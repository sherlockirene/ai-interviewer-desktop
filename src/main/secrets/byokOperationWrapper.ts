// Operation wrapper and logging helpers for BYOK secrets operations.
import type { Logger } from 'lib/logger/Logger';
import {
  type ByokOperationMeta,
  logByokOperationFailed,
  logByokOperationOk,
} from './byokSecretsLogFns';

type CreateByokOperationWrapperInput = {
  logger?: Logger;
};

export const createByokOperationWrapper = (
  input: CreateByokOperationWrapperInput = {}
) => {
  /** 中文：串行化所有凭据库读改写，避免不同管理器并发覆盖同一文件。 */
  let mutationTail: Promise<void> = Promise.resolve();

  /** 中文：在共享队列中执行一次凭据库状态变更。 */
  const withMutation = <T>(
    /** 中文：需要串行执行的读取、修改及持久化操作。 */
    mutation: () => Promise<T>
  ): Promise<T> => {
    const current = mutationTail.then(mutation, mutation);
    mutationTail = current.then(
      () => undefined,
      () => undefined
    );
    return current;
  };

  const withOp = async <T>(
    meta: ByokOperationMeta,
    run: () => Promise<T>,
    projectResultMeta?: (result: T) => Record<string, unknown>
  ): Promise<T> => {
    try {
      const result = await run();
      const resultMeta = projectResultMeta?.(result) ?? {};
      logByokOperationOk(input.logger, {
        ...meta,
        ...resultMeta,
      });
      return result;
    } catch (error) {
      logByokOperationFailed(input.logger, meta, error);
      throw error;
    }
  };

  return {
    withOp,
    withMutation,
  };
};

export type ByokOperationWrapper = ReturnType<
  typeof createByokOperationWrapper
>;
