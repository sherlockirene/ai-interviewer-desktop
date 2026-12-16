import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readSource = (relativePath: string): string =>
  readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');

describe('aiTaskDeliveryTypes', () => {
  it('集中声明等待、流式和直接交付的公共类型契约', () => {
    const source = readSource('aiTaskDeliveryTypes.ts');

    expect(source).toContain('export type AiTaskDeliveryExecutionPort');
    expect(source).toContain('export type AiTaskBusinessDeliveryRequest');
    expect(source).toContain('export type AiTaskTaskDeliveryRequest');
    expect(source).toContain('export type AiTaskBusinessStreamDeliveryRequest');
    expect(source).toContain('export type AiTaskStreamDeliverySession');
  });

  it('交付端口只依赖执行方法形状，不绑定具体编排器实现', () => {
    const source = readSource('aiTaskDeliveryTypes.ts');

    expect(source).not.toContain('UnifiedAiRequestOrchestrator');
    expect(source).toContain('executeWaitTask:');
    expect(source).toContain('executeStreamTask?:');
  });
});
