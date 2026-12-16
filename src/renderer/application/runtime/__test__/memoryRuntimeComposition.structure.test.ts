import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readRuntimeSource = (fileName: string): string =>
  readFileSync(new URL(`../bootstrap/${fileName}`, import.meta.url), 'utf8');

describe('Memory Runtime 组装边界', () => {
  it('运行时入口不再各自解析 Embedding 或创建 Memory 依赖', () => {
    for (const fileName of [
      'interviewRuntime.ts',
      'interviewReplayRuntime.ts',
      'memoryWriteRuntime.ts',
    ]) {
      const source = readRuntimeSource(fileName);
      expect(source).toContain('createCurrentMemoryRuntimeSnapshot');
      expect(source).not.toContain('resolveEmbeddingProvider(');
      expect(source).not.toContain('createMemoryRuntimeDeps(');
    }
  });

  it('Embedding 批量入口是必需端口，不保留逐条兼容回退', () => {
    const source = readFileSync(
      new URL('../factories/createEmbeddingProvider.ts', import.meta.url),
      'utf8'
    );

    // 中文：批量能力缺失必须在装配边界暴露配置错误，不能把一次批量任务
    // 拆成多次单条请求，避免计费、并发和性能语义重新分叉。
    expect(source).toContain('generateEmbeddings: GenerateEmbeddingsBridge');
    expect(source).not.toContain('Promise.all(filtered.map(text => this.embed(text)))');
  });
});
