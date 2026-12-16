import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('InterviewContextExtractionApplicationService 结果交付边界', () => {
  it('等待和流式上下文任务都通过业务适配器', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewContextExtractionApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).toContain('createInterviewContextTaskAdapter');
    expect(serviceSource).toContain('createTaskAdapter');
    expect(serviceSource).toContain('.executeWaitTask({');
    expect(serviceSource).toContain('.executeStreamTask({');
    expect(serviceSource).not.toContain('createExtractionTaskRunner');
    expect(serviceSource).not.toContain('AiTaskDeliveryExecutor');
    expect(serviceSource).not.toContain('executeTaskAsStream');
    expect(serviceSource).not.toContain('createAiTaskDeliveryContext');
    expect(serviceSource).not.toContain('deliverAiTaskOutcome');
    expect(serviceSource).not.toContain('onDeliveryContext');
    expect(serviceSource).not.toContain('delivery.complete');
    expect(serviceSource).not.toContain('delivery.discard');
  });

  it('上下文任务只通过交付执行器接入公共 Debug，不直接格式化或写入', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewContextExtractionApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).toContain('debug:');
    expect(serviceSource).not.toContain('formatAiTaskDebugData');
    expect(serviceSource).not.toContain('writeAiTaskDebugFile');
    expect(serviceSource).not.toContain('terminalDebugOptions');
    expect(serviceSource).not.toContain('writeTerminalDebug');
  });

  it('上下文业务层不再改写统一流式完成事件', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewContextExtractionApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).not.toContain('doneEvent.result');
    expect(serviceSource).not.toContain('doneEvent.outcome');
    expect(serviceSource).not.toContain('internalResult');
  });
});
