import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const legacyWaitExecutionName = ['executeTask', 'AndWait'].join('');

describe('InterviewerReviewApplicationService 结果交付边界', () => {
  it('三个面试官任务都通过统一交付执行器，不直接拼接交付生命周期', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewerReviewApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).toContain('createAiTaskRuntimeFactory');
    expect(serviceSource).toContain('createBusinessAdapter');
    expect(serviceSource).not.toContain('resolveAiTaskExecutionPolicyFromSettings');
    expect(serviceSource).not.toContain('createAiTaskPromptDiagnostics');
    expect(serviceSource).not.toContain(legacyWaitExecutionName);
    expect(serviceSource).not.toContain('new AiTaskDeliveryExecutor');
    expect(serviceSource).not.toContain('createAiTaskDeliveryContext');
    expect(serviceSource).not.toContain('deliverAiTaskOutcome');
    expect(serviceSource).not.toContain('debug: {}');
  });
});
