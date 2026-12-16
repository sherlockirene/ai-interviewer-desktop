import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = join(__dirname, '../../../../..');

const readSource = (relativePath: string): string =>
  readFileSync(join(repoRoot, relativePath), 'utf8');

describe('AI 架构停止守卫', () => {
  it('公共能力来源类型只有共享契约一份', () => {
    const execution = readSource(
      'src/preload/ai/request/aiCapabilityExecution.ts'
    );
    const sharedRoute = readSource('src/shared/ai/capabilityRoute.ts');

    expect(sharedRoute).toContain('export type AiCapabilitySource');
    expect(execution).not.toMatch(/export type AiCapabilitySource\s*=/);
    expect(execution).toContain(
      "import type { AiCapabilitySource } from 'shared/ai/capabilityRoute';"
    );
    // 中文：保留旧模块的类型导出，避免业务调用方因迁移而发生接口破坏。
    expect(execution).toContain('export type { AiCapabilitySource };');
  });

  it('公共 API 根不直接写入旧 Token Store', () => {
    const aiApi = readSource('src/preload/ai/aiAPI.ts');

    expect(aiApi).not.toContain('tokenTelemetryStore.publish(');
    expect(aiApi).toContain('publishCapabilityUsageEvent');
  });

  it('Provider 运行时判断不保留只面向内置清单的顶层入口', () => {
    const registry = readSource('src/preload/ai/core/providerRegistry.ts');

    expect(registry).not.toMatch(/export const isRuntimeProvider\s*=/);
    expect(registry).not.toMatch(/export const listRuntimeProviders\s*=/);
    // 中文：运行时判断必须来自当前装配实例，才能覆盖内置和追加注册项。
    expect(registry).toContain('isRuntimeProvider:');
  });

  it('LLM 请求选择不保留来源改写旁路', () => {
    const selection = readSource(
      'src/preload/ai/request/aiTaskSelection.ts'
    );
    const registry = readSource('src/preload/ai/core/providerRegistry.ts');
    const adapter = readSource('src/shared/providers/adapter.ts');

    /** 中文：来源能力由 Registry 声明，选择层只能校验冻结来源。 */
    expect(selection).toContain('supportsSource');
    /** 中文：请求阶段不得通过旧入口把 BYOK 和 Server 互相改写。 */
    expect(selection).not.toContain('resolveEffectiveSource');
    expect(registry).not.toContain('resolveEffectiveSource');
    expect(adapter).not.toContain('resolveEffectiveSource');
  });

  it('执行层只接收最小 Provider Binding，不依赖 Registry 条目包装', () => {
    const selection = readSource(
      'src/preload/ai/request/aiTaskSelection.ts'
    );
    const executionFiles = [
      'src/preload/ai/request/aiTaskProviderCall.ts',
      'src/preload/ai/request/aiTaskMeteredControlPlane.ts',
      'src/preload/ai/request/aiTaskFinalize.ts',
    ];

    // 中文：Registry 只负责选择阶段解析，执行层只能消费冻结的 Binding 能力。
    expect(selection).toContain(
      'createRuntimeProvider: providerRegistryItem.createRuntimeProvider'
    );
    for (const file of executionFiles) {
      expect(readSource(file)).not.toContain('providerRegistryItem');
    }
  });

  it('传输边界只转发公共执行链，不创建第二套定时器', () => {
    const transportBoundary = readSource(
      'src/renderer/application/flows/ai/aiTaskTransport.ts'
    );

    expect(transportBoundary).toContain('executeAiTask');
    expect(transportBoundary).toContain('streamAiTask');
    expect(transportBoundary).not.toMatch(/set(?:Timeout|Interval)\s*\(/);
  });
});
