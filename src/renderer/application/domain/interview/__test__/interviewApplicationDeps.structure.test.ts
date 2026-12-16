import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Interview 应用依赖组装边界', () => {
  it('业务装配层不再根据 Embedding Provider 重复创建 Memory Provider', () => {
    const depsSource = readFileSync(
      new URL('../interviewApplicationDeps.ts', import.meta.url),
      'utf8'
    );
    const wiringSource = readFileSync(
      new URL('../interviewApplicationWiring.ts', import.meta.url),
      'utf8'
    );
    const coordinatorSource = readFileSync(
      new URL('../../coordinator/core/coordinatorOrchestration.ts', import.meta.url),
      'utf8'
    );

    expect(depsSource).not.toContain('LangChainMemoryProvider');
    expect(depsSource).not.toContain('options.embeddingProvider');
    expect(wiringSource).not.toContain('embeddingProvider:');
    expect(coordinatorSource).not.toContain('deps.embeddingProvider');
  });
});
