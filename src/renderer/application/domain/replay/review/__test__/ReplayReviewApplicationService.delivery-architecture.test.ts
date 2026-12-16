import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const serviceSource = readFileSync(
  resolve(
    process.cwd(),
    'src/renderer/application/domain/replay/review/ReplayReviewApplicationService.ts'
  ),
  'utf8'
);

describe('ReplayReviewApplicationService delivery architecture', () => {
  it('通过公共交付执行器收口结果，不直接组合交付模板', () => {
    expect(serviceSource).toContain('createAiTaskRuntimeFactory');
    expect(serviceSource).toContain('createBusinessAdapter');
    expect(serviceSource).not.toContain('resolveAiTaskExecutionPolicyFromSettings');
    expect(serviceSource).not.toContain('createAiTaskPromptDiagnostics');
    expect(serviceSource).not.toContain('executeTaskWithHandler');
    expect(serviceSource).not.toContain('new AiTaskDeliveryExecutor');
    expect(serviceSource).not.toContain('createAiTaskDeliveryContext');
    expect(serviceSource).not.toContain('deliverAiTaskOutcome');
    expect(serviceSource).not.toContain('debug: {}');
  });

  it('不通过 onDeliveryContext 旁路把公共提交上下文交给外层', () => {
    expect(serviceSource).not.toContain('onDeliveryContext');
    expect(serviceSource).not.toContain('bindDeliveryContext');
  });
});
