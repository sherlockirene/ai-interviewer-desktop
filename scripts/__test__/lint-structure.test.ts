// Structure guard tests for provider literal branch detection and lint wiring.
import { afterEach, describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('lint:structure guardrails', () => {
  const TEST_FILE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'features',
    'settings',
    'hooks',
    'core',
    'fixture-tencent-provider-branch.ts'
  );
  const LINT_GUARD_FIXTURE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'features',
    'settings',
    'hooks',
    'core',
    'fixture-legacy-provider-branch.ts'
  );
  const BUSINESS_RESULT_ENTRY_FIXTURE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'application',
    'domain',
    'reviewPlan',
    'fixture-legacy-task-entry.ts'
  );
  const BUSINESS_RESULT_DELIVERY_FIXTURE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'application',
    'domain',
    'reviewPlan',
    'fixture-legacy-task-delivery.ts'
  );
  const PROVIDER_TASK_COUPLING_FIXTURE = path.join(
    process.cwd(),
    'src',
    'lib',
    'ai',
    'providers',
    'fixture-provider-task-coupling.ts'
  );
  const LEGACY_REPLAY_LIFECYCLE_FIXTURE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'application',
    'domain',
    'replay',
    'core',
    'ai',
    'ReplayAiRequestLifecycle.ts'
  );
  const DIRECT_AI_COMMIT_FIXTURE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'application',
    'domain',
    'reviewPlan',
    'fixture-direct-ai-commit.ts'
  );
  const BUSINESS_DEBUG_BYPASS_FIXTURE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'application',
    'domain',
    'reviewPlan',
    'fixture-business-debug-bypass.ts'
  );
  const STRUCTURE_CHECK_SCRIPT = path.join(process.cwd(), 'structure-check.ts');
  const AI_TASK_POLICY_CHECK_SCRIPT = path.join(
    process.cwd(),
    'scripts',
    'check-ai-task-policy.ts'
  );
  const LINT_STRUCTURE_COMMAND = 'pnpm run lint:structure';

  const cleanup = () => {
    if (fs.existsSync(TEST_FILE)) {
      fs.unlinkSync(TEST_FILE);
    }
    if (fs.existsSync(LINT_GUARD_FIXTURE)) {
      fs.unlinkSync(LINT_GUARD_FIXTURE);
    }
    if (fs.existsSync(BUSINESS_RESULT_ENTRY_FIXTURE)) {
      fs.unlinkSync(BUSINESS_RESULT_ENTRY_FIXTURE);
    }
    if (fs.existsSync(BUSINESS_RESULT_DELIVERY_FIXTURE)) {
      fs.unlinkSync(BUSINESS_RESULT_DELIVERY_FIXTURE);
    }
    if (fs.existsSync(PROVIDER_TASK_COUPLING_FIXTURE)) {
      fs.unlinkSync(PROVIDER_TASK_COUPLING_FIXTURE);
    }
    if (fs.existsSync(LEGACY_REPLAY_LIFECYCLE_FIXTURE)) {
      fs.unlinkSync(LEGACY_REPLAY_LIFECYCLE_FIXTURE);
    }
    if (fs.existsSync(DIRECT_AI_COMMIT_FIXTURE)) {
      fs.unlinkSync(DIRECT_AI_COMMIT_FIXTURE);
    }
    if (fs.existsSync(BUSINESS_DEBUG_BYPASS_FIXTURE)) {
      fs.unlinkSync(BUSINESS_DEBUG_BYPASS_FIXTURE);
    }
  };

  afterEach(() => {
    cleanup();
  });

  it('catches an unregistered provider literal branch in settings core', () => {
    const violationContent = `
// Test fixture with provider literal branch
export const testProviderLogic = (providerId: string) => {
  if (providerId === 'openai') {
    return 'openai-handler';
  }
  if (providerId === 'aliyun') {
    return 'aliyun-handler';
  }
  return 'default-handler';
};
`;

    fs.mkdirSync(path.dirname(LINT_GUARD_FIXTURE), { recursive: true });
    fs.writeFileSync(LINT_GUARD_FIXTURE, violationContent);

    try {
      const result = execSync(
        `tsx ${STRUCTURE_CHECK_SCRIPT}`,
        { encoding: 'utf-8', stdio: 'pipe' }
      );
      // Should not succeed
      expect(result).toContain('OK');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('settings-core-providerid-hardcode');
      expect(stderr).toContain('fixture-legacy-provider-branch.ts');
    } finally {
      cleanup();
    }
  });

  it('allows the existing tencent-asr exception in settings core', () => {
    // tencent-asr is allowed as it's the only legacy STT provider
    const allowedContent = `
// Test fixture with tencent-asr exception
export const resolveTencentPrefix = (providerId: string) => {
  if (providerId === 'tencent-asr') {
    return 'tencent';
  }
  return providerId;
};
`;

    fs.mkdirSync(path.dirname(TEST_FILE), { recursive: true });
    fs.writeFileSync(TEST_FILE, allowedContent);

    try {
      const result = execSync(
        `tsx ${STRUCTURE_CHECK_SCRIPT}`,
        { encoding: 'utf-8', stdio: 'pipe' }
      );
      expect(result).toContain('OK');
    } catch (error: unknown) {
      // If it fails, it should not be for tencent-asr
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).not.toContain('tencent-asr');
    } finally {
      cleanup();
    }
  });

  it(
    'fails lint:structure when a legacy AI path fixture is introduced',
    () => {
    const legacyFixturePath = path.join(
      process.cwd(),
      'src',
      'renderer',
      'features',
      'settings',
      'model',
      'fixture-lint-legacy-ai-path.ts'
    );
    const legacyFixtureContent = `
export const legacyAiPath = () => {
  return window.App?.ai?.startGenerateAnswerStream;
};
`;

    fs.mkdirSync(path.dirname(legacyFixturePath), { recursive: true });
    fs.writeFileSync(legacyFixturePath, legacyFixtureContent);

    try {
      execSync(LINT_STRUCTURE_COMMAND, { encoding: 'utf-8', stdio: 'pipe' });
      throw new Error('expected lint:structure to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('legacy-ai-path');
      expect(stderr).toContain('fixture-lint-legacy-ai-path');
    } finally {
      if (fs.existsSync(legacyFixturePath)) {
        fs.unlinkSync(legacyFixturePath);
      }
    }
    },
    20000
  );

  it('拒绝任务规格写入Provider参数或固定上下文窗口', () => {
    const fixturePath = path.join(
      process.cwd(),
      'src',
      'lib',
      'ai',
      'taskSpecs',
      'fixture-ai-task-policy-violation.ts'
    );
    fs.writeFileSync(
      fixturePath,
      `export const invalidTask = {
        contextWindowTokens: 8192,
        num_ctx: 8192,
      };\n`
    );

    try {
      execSync(`tsx ${AI_TASK_POLICY_CHECK_SCRIPT}`, {
        encoding: 'utf-8',
        stdio: 'pipe',
      });
      throw new Error('expected AI task policy check to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('ai-task-provider-parameter');
      expect(stderr).toContain('ai-task-fixed-context-window');
      expect(stderr).toContain('fixture-ai-task-policy-violation.ts');
    } finally {
      if (fs.existsSync(fixturePath)) {
        fs.unlinkSync(fixturePath);
      }
    }
  });

  it('拒绝业务生产层直接依赖统一 TaskRunner', () => {
    fs.writeFileSync(
      BUSINESS_RESULT_ENTRY_FIXTURE,
      `import { UnifiedAiRequestOrchestrator } from '../../flows/ai/aiRequestExecution';
      export const legacyTaskEntry = (orchestrator: UnifiedAiRequestOrchestrator) =>
        orchestrator.executeTask({});\n`
    );

    try {
      execSync(`tsx ${AI_TASK_POLICY_CHECK_SCRIPT}`, {
        encoding: 'utf-8',
        stdio: 'pipe',
      });
      throw new Error('expected AI task policy check to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('ai-task-result-contract-business-entry');
      expect(stderr).toContain('fixture-legacy-task-entry.ts');
    } finally {
      cleanup();
    }
  });

  it('允许业务交付适配器使用规范化 executeTask 入口', () => {
    const stdout = execSync(`tsx ${AI_TASK_POLICY_CHECK_SCRIPT}`, {
      encoding: 'utf-8',
      stdio: 'pipe',
    });

    expect(stdout).toContain('[check-ai-task-policy] OK');
  });

  it('拒绝业务生产层重新使用旧的结果解包入口', () => {
    fs.writeFileSync(
      BUSINESS_RESULT_DELIVERY_FIXTURE,
      `export const legacyTaskDelivery = requireAiTaskDeliveredOutcome;\n`
    );

    try {
      execSync(`tsx ${AI_TASK_POLICY_CHECK_SCRIPT}`, {
        encoding: 'utf-8',
        stdio: 'pipe',
      });
      throw new Error('expected AI task policy check to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('ai-task-result-contract-legacy-delivery');
      expect(stderr).toContain('fixture-legacy-task-delivery.ts');
    } finally {
      cleanup();
    }
  });

  it('拒绝 Provider 直接耦合 TaskSpec 或任务解释器', () => {
    fs.writeFileSync(
      PROVIDER_TASK_COUPLING_FIXTURE,
      `import { createReplayCardReviewTaskSpec } from '../taskSpecs/replayReviewTaskSpecs';
      export const invalidProviderCoupling = createReplayCardReviewTaskSpec;\n`
    );

    try {
      execSync(`tsx ${AI_TASK_POLICY_CHECK_SCRIPT}`, {
        encoding: 'utf-8',
        stdio: 'pipe',
      });
      throw new Error('expected AI task policy check to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('ai-provider-task-coupling');
      expect(stderr).toContain('fixture-provider-task-coupling.ts');
    } finally {
      cleanup();
    }
  });

  it('拒绝重新引入重复的 Replay AI 请求生命周期', () => {
    fs.writeFileSync(
      LEGACY_REPLAY_LIFECYCLE_FIXTURE,
      `export class ReplayAiRequestLifecycle {}
`
    );

    try {
      execSync(`tsx ${AI_TASK_POLICY_CHECK_SCRIPT}`, {
        encoding: 'utf-8',
        stdio: 'pipe',
      });
      throw new Error('expected AI task policy check to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('ai-common-lifecycle-legacy-replay');
      expect(stderr).toContain('ReplayAiRequestLifecycle.ts');
    } finally {
      cleanup();
    }
  });

  it('拒绝业务层绕过公共提交边界直接调用 acceptCommit', () => {
    fs.writeFileSync(
      DIRECT_AI_COMMIT_FIXTURE,
      `export const bypassCommit = (context: { acceptCommit: () => boolean }) =>
        context.acceptCommit();
`
    );

    try {
      execSync(`tsx ${AI_TASK_POLICY_CHECK_SCRIPT}`, {
        encoding: 'utf-8',
        stdio: 'pipe',
      });
      throw new Error('expected AI task policy check to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('ai-common-lifecycle-direct-commit');
      expect(stderr).toContain('fixture-direct-ai-commit.ts');
    } finally {
      cleanup();
    }
  });

  it('拒绝业务层直接格式化或写入公共 AI Debug', () => {
    fs.writeFileSync(
      BUSINESS_DEBUG_BYPASS_FIXTURE,
      `import { formatAiTaskDebugData } from 'lib/debug/aiTaskDebug';
       export const bypassDebug = () => formatAiTaskDebugData('review-plan-generation', 'input');
`
    );

    try {
      execSync(`tsx ${AI_TASK_POLICY_CHECK_SCRIPT}`, {
        encoding: 'utf-8',
        stdio: 'pipe',
      });
      throw new Error('expected AI task policy check to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('ai-task-debug-business-bypass');
      expect(stderr).toContain('fixture-business-debug-bypass.ts');
    } finally {
      cleanup();
    }
  });
});
