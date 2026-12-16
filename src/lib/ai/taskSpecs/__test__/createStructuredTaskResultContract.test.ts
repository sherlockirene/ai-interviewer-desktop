import { describe, expect, it, vi } from 'vitest';

import { createStructuredTaskResultContract } from '../createStructuredTaskResultContract';

describe('createStructuredTaskResultContract', () => {
  it('先复用公共结构解析再调用任务解释器', () => {
    const interpret = vi.fn((payload: { title: string }) => ({
      /** 当前结构化任务生成的领域标题。 */
      title: payload.title,
    }));
    const contract = createStructuredTaskResultContract({
      structuredOutput: {
        /** 从 Provider transport 结果中选择原始 JSON 文本。 */
        selectInput: (rawResult: { rawText: string }) => rawResult.rawText,
        /** 当前测试任务只要求一个非空标题。 */
        config: {
          validation: {
            rules: {
              title: { type: 'string', required: true, default: '' },
            },
            strictMode: false,
          },
        },
        /** 结构无法解析时使用的稳定错误码。 */
        errorCode: 'invalid_test_result',
      },
      interpret,
    });

    const resolution = contract.resolve({ rawText: '{"title":"计划"}' });

    expect(interpret).toHaveBeenCalledWith({ title: '计划' });
    expect(resolution).toMatchObject({
      result: { title: '计划' },
      state: 'complete',
    });
  });
});
