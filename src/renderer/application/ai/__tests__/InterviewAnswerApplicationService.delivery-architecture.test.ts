import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('InterviewAnswerApplicationService 结果交付边界', () => {
  it('QA 终态通过统一交付执行器，不直接拼接生命周期和交付闸门', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewAnswerApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).toContain('AiTaskBusinessAdapter');
    expect(serviceSource).toContain('executeStreamTask');
    expect(serviceSource).not.toContain('new AiTaskDeliveryExecutor');
    expect(serviceSource).not.toContain('executeTaskAsStream');
    expect(serviceSource).not.toContain('deliveryExecutor.executeWaitTask');
    expect(serviceSource).not.toContain('createAiTaskDeliveryContext');
    expect(serviceSource).not.toContain('deliverAiTaskOutcome');
    expect(serviceSource).not.toContain('executeAndDeliver');
    expect(serviceSource).not.toContain('AiTaskDeliveryContext');
    expect(serviceSource).not.toContain('AiTaskDeliveredOutcome');
  });

  it('QA 业务服务不直接持有通用请求编排器或兼容桥', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewAnswerApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).not.toContain('UnifiedAiRequestOrchestrator');
    expect(serviceSource).not.toContain(
      'createAiTaskBusinessAdapterFromExecution'
    );
  });

  it('QA 流式增量不再写入旧回答编排器', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewAnswerApplicationService.ts', import.meta.url),
      'utf8'
    );

    // 中文：高频正文的唯一页面来源是公共 Presentation Store，业务层只处理终态/partial。
    expect(serviceSource).not.toContain('orchestrator.applyStreamDelta(');
    expect(serviceSource).not.toContain('onStreamEvent:');
  });

  it('QA 只提供领域 Debug 扩展，不直接格式化或写入公共 Debug', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewAnswerApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).toContain('AiTaskBusinessDebugOptions');
    expect(serviceSource).not.toContain('formatAiTaskDebugData');
    expect(serviceSource).not.toContain('writeAiTaskDebugFile');
    expect(serviceSource).not.toContain('registerAfterCommit');
  });

  it('QA 不直接决定请求控制器终态，而是投影公共 Delivery 终态', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewAnswerApplicationService.ts', import.meta.url),
      'utf8'
    );

    expect(serviceSource).toContain('applyTerminalEvent');
    expect(serviceSource).not.toContain('requestController.markCompleted(');
    expect(serviceSource).not.toContain('requestController.markStopped(');
    expect(serviceSource).not.toContain('requestController.markFailed(');
    expect(serviceSource).not.toContain(
      'requestController.markPersistenceFailed('
    );
  });

  it('QA 业务层不直接写入请求级 Presentation Store', () => {
    const serviceSource = readFileSync(
      new URL('../InterviewAnswerApplicationService.ts', import.meta.url),
      'utf8'
    );

    // 中文：领域结果必须通过 AiTaskBusinessDelivery 交给公共发布器，禁止形成第二个 Store 写入口。
    expect(serviceSource).not.toContain('requestController.publishPresentation(');
  });

  it('统一 Outcome 后不再保留旧的 partial 错误策略旁路', () => {
    const policySource = readFileSync(
      new URL('../../../domain/ai/ErrorPolicy.ts', import.meta.url),
      'utf8'
    );

    // 中文：partial 由公共 Outcome 表达，领域层只保留仍被页面使用的状态映射。
    expect(policySource).not.toContain('shouldPreservePartial');
  });
});
