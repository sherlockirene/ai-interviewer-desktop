import { describe, expect, it, vi } from 'vitest';

import type { AiProviderTransportResult } from 'lib/ai/types';
import type { AiTaskExecutionDeps } from '../aiRequestFlowTypes';
import { executeAiTransportWait } from '../aiTaskTransport';

const createDeps = (input: {
  /** 中文：等待型 Facade 的最终结果。 */
  waitResult: AiProviderTransportResult;
  /** 中文：流式 Facade；等待测试中用于证明不能被调用。 */
  streamAiTask: AiTaskExecutionDeps['aiFacade']['streamAiTask'];
}): AiTaskExecutionDeps => ({
  aiFacade: {
    executeAiTask: vi.fn().mockResolvedValue(input.waitResult),
    streamAiTask: input.streamAiTask,
  },
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
  getAiRequestTimeoutMs: () => 1000,
  requestId: 1,
});

describe('等待型 AI 传输', () => {
  it('等待型计时请求只调用等待 Facade，不因流式 Facade 存在而改走流式', async () => {
    const waitResult: AiProviderTransportResult = {
      rawText: '{"ok":true}',
      model: 'mock-model',
    };
    const streamAiTask = vi.fn(() => {
      throw new Error('等待请求不应启动流式 Facade');
    });
    const deps = createDeps({ waitResult, streamAiTask });

    await expect(
      executeAiTransportWait({
        deps,
        input: { question: '生成计划' },
      })
    ).resolves.toBe(waitResult);

    expect(deps.aiFacade.executeAiTask).toHaveBeenCalledOnce();
    expect(streamAiTask).not.toHaveBeenCalled();
  });
});
