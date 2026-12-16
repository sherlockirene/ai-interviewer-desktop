import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** 中文：业务层不得重新出现的旧结果交付接线和内部生命周期旁路。 */
const FORBIDDEN_BUSINESS_DELIVERY_WIRING = [
  'onDeliveryContext',
  'deliverAiTaskOutcome',
  'executeAndDeliver',
  'startStreamAndDeliver',
  'AiTaskDeliveryOptions',
  'AiTaskResultHandler',
  'createAiTaskDeliveryContext',
  'AiTaskDeliveryContext',
  'runGuardedCommit',
  'completeCommit',
  'finalizeAiTaskDelivery',
  'discardAiTaskDelivery',
  'publishAiTaskUserFacingFailure',
] as const;

/** 中文：QA 历史专属状态实现必须退出生产调用链，避免形成第二套结果来源。 */
const FORBIDDEN_QA_STATE_RESIDUE = [
  'AiAnswerOrchestrator',
  'useAiAnswerState',
  'aiStateByCardId',
  '__AI_ORCHESTRATORS__',
  'getOrchestratorForCard',
  'activeOrchestrator',
  'aiOrchestrator',
] as const;

/** 中文：递归收集指定生产目录中的 TypeScript 文件，不包含测试夹具。 */
const collectProductionSources = (
  /** 中文：要扫描的生产目录绝对路径。 */
  directory: string
): string[] => {
  const sources: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === '__test__' || entry.name === 'node_modules') {
        continue;
      }
      sources.push(...collectProductionSources(path.join(directory, entry.name)));
      continue;
    }
    if (
      entry.isFile() &&
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx')
    ) {
      sources.push(path.join(directory, entry.name));
    }
  }
  return sources;
};

describe('统一业务交付公共入口结构', () => {
  it('Live 控制器不再保留旧 QA 结果写入入口', () => {
    const controllerSource = readFileSync(
      path.resolve(
        process.cwd(),
        'src/renderer/application/controllers/AiSessionController.ts'
      ),
      'utf8'
    );

    // 中文：请求控制器可以继续服务 Live 并发和低频状态，但旧 QA 门面不得
    // 再组装领域答案或直接写 Presentation Store。
    expect(controllerSource).not.toContain('public requestAnswer(');
    expect(controllerSource).not.toContain('public beginGenerating(');
    expect(controllerSource).not.toContain('public completeAnswer(');
    expect(controllerSource).not.toContain('public setError(');
    expect(controllerSource).not.toContain('requestController.publishPresentation(');
  });

  it('Delivery 不允许从创建参数注入另一套终态实现', () => {
    const deliverySource = readFileSync(
      new URL('../aiTaskBusinessDelivery.ts', import.meta.url),
      'utf8'
    );

    expect(deliverySource).not.toContain('AiTaskBusinessDeliveryFinalization');
    expect(deliverySource).not.toContain('finalization?:');
  });

  it('执行器不再暴露旧的 Outcome/DeliveryContext 兼容路径', () => {
    const executorSource = readFileSync(
      new URL('../aiTaskDeliveryExecutor.ts', import.meta.url),
      'utf8'
    );

    expect(executorSource).toContain('executeWaitTask');
    expect(executorSource).toContain('executeStreamTask');
    expect(executorSource).not.toContain('executeAndDeliver');
    expect(executorSource).not.toContain('startStreamAndDeliver');
    expect(executorSource).not.toContain('AiTaskDeliveryOptions');
    expect(executorSource).not.toContain('onDeliveryContext');
    expect(executorSource).not.toContain('deliverAiTaskOutcome');
    expect(executorSource).not.toContain('AiTaskResultHandler');
  });

  it('业务交付入口名称明确区分等待和流式执行', () => {
    const adapterSource = readFileSync(
      new URL('../aiTaskBusinessAdapter.ts', import.meta.url),
      'utf8'
    );
    const executorSource = readFileSync(
      new URL('../aiTaskDeliveryExecutor.ts', import.meta.url),
      'utf8'
    );

    // 中文：业务交付层的名称直接表达执行模式，避免把传输层 streamTask
    // 和业务层终态交付入口混为同一层职责。
    for (const source of [adapterSource, executorSource]) {
      expect(source).toContain('executeWaitTask');
      expect(source).toContain('executeWaitTaskWithDelivery');
      expect(source).toContain('executeStreamTask');
      expect(source).not.toContain('executeTaskAndHandle');
      expect(source).not.toContain('executeTaskWithDelivery');
    }
    expect(adapterSource).not.toMatch(/\bstreamTask\s*:/);
    expect(executorSource).not.toMatch(/public streamTask</);
  });

  it('等待与流式 Handler 共用同一个业务终态收口实现', () => {
    const executorSource = readFileSync(
      new URL('../aiTaskDeliveryExecutor.ts', import.meta.url),
      'utf8'
    );

    // 中文：等待和流式只在传输入口分叉，业务 Delivery 的创建、完成和异常收口只能维护一份。
    expect(executorSource).toContain('deliverOutcomeToHandler');
    expect(executorSource.match(/await handler\.handle\(delivery\)/g)).toHaveLength(
      1
    );
    expect(
      executorSource.match(/createBoundBusinessDelivery\(/g)
    ).toHaveLength(2);
  });

  it('流式终态幂等门禁与 completion 由专属生命周期拥有', () => {
    const executorSource = readFileSync(
      new URL('../aiTaskDeliveryExecutor.ts', import.meta.url),
      'utf8'
    );
    const lifecycleSource = readFileSync(
      new URL('../aiTaskStreamDeliveryLifecycle.ts', import.meta.url),
      'utf8'
    );

    // 中文：执行器只编排业务终态；重复终态门禁和 completion Promise 的结算策略
    // 只能由一个有状态的生命周期对象持有，避免未来重新出现两份并行状态。
    expect(executorSource).toContain('createAiTaskStreamDeliveryLifecycle');
    expect(executorSource).not.toContain('terminalDelivered');
    expect(executorSource).not.toContain('resolveCompletion');
    expect(executorSource).not.toContain('rejectCompletion');
    expect(lifecycleSource).toContain('terminalDelivered');
    expect(lifecycleSource).toContain('completion');
  });

  it('业务生产代码只通过统一交付对象接收 AI 终态', () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const applicationDirectory = path.resolve(testDirectory, '../../..');
    const businessSources = [
      ...collectProductionSources(path.join(applicationDirectory, 'ai')),
      ...collectProductionSources(path.join(applicationDirectory, 'domain')),
      ...collectProductionSources(
        path.resolve(applicationDirectory, '../features/interview/hooks')
      ),
    ];

    for (const sourcePath of businessSources) {
      const source = readFileSync(sourcePath, 'utf8');
      for (const forbiddenToken of FORBIDDEN_BUSINESS_DELIVERY_WIRING) {
        expect(
          source,
          `${path.relative(applicationDirectory, sourcePath)} 不得包含 ${forbiddenToken}`
        ).not.toContain(forbiddenToken);
      }
      expect(source).not.toContain('if (!input.delivery)');
      expect(source).not.toContain('return persist();');
      expect(
        source,
        `${path.relative(applicationDirectory, sourcePath)} 不得绕过终态协调器直接提交 AI 交付`
      ).not.toContain('.commit(');
    }
  });

  it('业务生产代码使用显式的手动 Delivery 入口', () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const applicationDirectory = path.resolve(testDirectory, '../../..');
    const businessSources = [
      ...collectProductionSources(path.join(applicationDirectory, 'ai')),
      ...collectProductionSources(path.join(applicationDirectory, 'domain')),
      ...collectProductionSources(
        path.resolve(applicationDirectory, '../features/interview/hooks')
      ),
    ];

    for (const sourcePath of businessSources) {
      const source = readFileSync(sourcePath, 'utf8');
      expect(
        source,
        `${path.relative(applicationDirectory, sourcePath)} 必须使用等待或流式业务交付入口`
      ).not.toMatch(/\.executeTask\s*\(/);
    }
  });

  it('生产代码不再保留 QA 专属状态和旧编排器残留', () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const rendererDirectory = path.resolve(testDirectory, '../../../..');
    const productionSources = collectProductionSources(rendererDirectory);

    for (const sourcePath of productionSources) {
      const source = readFileSync(sourcePath, 'utf8');
      for (const forbiddenToken of FORBIDDEN_QA_STATE_RESIDUE) {
        expect(
          source,
          `${path.relative(rendererDirectory, sourcePath)} 不得包含 ${forbiddenToken}`
        ).not.toContain(forbiddenToken);
      }
    }
  });

  it('QA AI 协调器不再携带无调用方的通知中心依赖', () => {
    const coordinatorSource = readFileSync(
      path.resolve(
        process.cwd(),
        'src/renderer/application/domain/coordinator/handlers/interviewAiCoordinator.ts'
      ),
      'utf8'
    );

    // 中文：通知由公共终态运行时消费，QA 协调器只负责请求生命周期和快照。
    expect(coordinatorSource).not.toContain('NotificationCenter');
    expect(coordinatorSource).not.toContain('notificationCenter');
  });
});
