// 中文：锁定等待与流式执行的职责归属，防止旧出口和兼容转发重新出现。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readSource = (
  /** 中文：当前执行目录下的生产模块文件名。 */
  filename: string
): string => readFileSync(resolve(__dirname, '..', filename), 'utf8');

describe('AI 执行职责边界', () => {
  it('流式执行有独立的真实实现模块，不是等待入口的转发层', () => {
    const streamPath = resolve(__dirname, '..', 'aiTaskStreamExecution.ts');
    expect(existsSync(streamPath)).toBe(true);
    const stream = readSource('aiTaskStreamExecution.ts');
    expect(stream).toContain('export const streamAiTaskWithDeps');
    expect(stream).toContain('createAiStreamDeliveryScheduler');
    expect(stream).toContain('tryRecoverAiTaskOutcome');
    expect(stream).toContain('createAiTaskPresentationTerminalCoordinator');
    expect(stream).not.toMatch(/from ['"].*executeAiTask['"]/);
    expect(stream).not.toContain('executeAiTransportWait');
  });

  it('等待模块不再保留流式实现、类型或兼容导出', () => {
    const wait = readSource('executeAiTask.ts');
    expect(wait).toContain('executeAiTaskWithDepsOutcome');
    expect(wait).toContain('executeAiTransportWait');
    expect(wait).not.toContain('streamAiTaskWithDeps');
    expect(wait).not.toContain('AiTaskStreamExecutionSession');
    expect(wait).not.toContain('UnifiedAiTaskStreamEvent');
    expect(wait).not.toContain('aiTaskStreamExecution');
    expect(wait).not.toContain('createAiStreamDeliveryScheduler');
  });

  it('TaskRunner 直接引用真实流式模块，共同准备不随搬迁复制', () => {
    const runner = readSource('aiRequestExecution.ts');
    expect(runner).toContain("from './aiTaskStreamExecution'");
    for (const filename of ['executeAiTask.ts', 'aiTaskStreamExecution.ts']) {
      const sourcePath = resolve(__dirname, '..', filename);
      expect(existsSync(sourcePath)).toBe(true);
      const source = readSource(filename);
      expect(source).toContain("from './aiTaskRequestPreparation'");
      expect(source).toContain("from './aiTaskResultResolver'");
      expect(source).not.toContain('const prepareAiTaskRequest =');
    }
  });
});
