import { afterEach, describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = process.cwd();
const SCRIPT = path.join(ROOT, 'scripts', 'check-no-legacy-ai-paths.ts');
const FIXTURE_DIR = path.join(ROOT, 'src', 'renderer', 'features', 'settings', 'model');

const runGuard = (fixturePath: string, content: string) => {
  fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
  fs.writeFileSync(fixturePath, content);

  try {
    execSync(`tsx ${SCRIPT}`, { encoding: 'utf-8', stdio: 'pipe' });
    return { failed: false, stderr: '' };
  } catch (error: unknown) {
    return {
      failed: true,
      stderr: (error as { stderr?: string }).stderr ?? '',
    };
  } finally {
    if (fs.existsSync(fixturePath)) {
      fs.unlinkSync(fixturePath);
    }
  }
};

const runGuardInFixtureDir = (fixtureName: string, content: string) => {
  const fixturePath = path.join(FIXTURE_DIR, fixtureName);
  return runGuard(fixturePath, content);
};

describe('check-no-legacy-ai-paths', () => {
  afterEach(() => {
    for (const fileName of [
      'fixture-legacy-ai-stream.ts',
      'fixture-legacy-replay-orchestrator.ts',
      'fixture-legacy-replay-service-generate-answer.ts',
      'fixture-ai-request-mode.ts',
      'fixture-ai-transport-bypass.ts',
      'fixture-direct-extraction-service.ts',
      'fixture-request-ai-task-bypass.ts',
      'fixture-ai-facade-bypass.ts',
      'fixture-ai-service-bypass.ts',
      'fixture-concrete-provider-bypass.ts',
      'fixture-execute-task-with-deps-bypass.ts',
      'fixture-start-task-stream-with-deps-bypass.ts',
    ]) {
      const fixturePath = path.join(FIXTURE_DIR, fileName);
      if (fs.existsSync(fixturePath)) {
        fs.unlinkSync(fixturePath);
      }
    }
  });

  it('fails when a non-allowlisted file calls the legacy App AI stream path', () => {
    const result = runGuardInFixtureDir(
      'fixture-legacy-ai-stream.ts',
      `
export const legacyStreamCall = () => {
  return window.App?.ai?.startGenerateAnswerStream?.({ question: 'q' }, () => undefined);
};
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path');
    expect(result.stderr).toContain('fixture-legacy-ai-stream.ts');
  }, 20000);

  it('fails when a non-allowlisted file imports replayAiOrchestrator', () => {
    const result = runGuardInFixtureDir(
      'fixture-legacy-replay-orchestrator.ts',
      `
import { createReplayAiOrchestrator } from 'renderer/application/domain/replay/core/ai/replayAiOrchestrator';

export const buildLegacy = () => createReplayAiOrchestrator;
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path:replay-legacy-orchestrator');
    expect(result.stderr).toContain('fixture-legacy-replay-orchestrator.ts');
  }, 20000);

  it('fails when replayService.generateAnswer is used in renderer source', () => {
    const result = runGuardInFixtureDir(
      'fixture-legacy-replay-service-generate-answer.ts',
      `
export const callLegacy = (replayService: { generateAnswer: (...args: unknown[]) => Promise<unknown> }) => {
  return replayService.generateAnswer({ question: 'q' });
};
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain(
      'legacy-ai-path:replay-service-generate-answer'
    );
    expect(result.stderr).toContain(
      'fixture-legacy-replay-service-generate-answer.ts'
    );
  }, 20000);

  it('fails when QA or extraction mode is used as an execution selector', () => {
    const result = runGuardInFixtureDir(
      'fixture-ai-request-mode.ts',
      `
export const request = { mode: 'qa', question: 'q' };
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path:request-mode');
  }, 20000);

  it('fails when renderer business code imports a low-level AI executor', () => {
    const result = runGuardInFixtureDir(
      'fixture-ai-transport-bypass.ts',
      `
import { executeTimedAiTask } from 'renderer/application/flows/ai/executeTimedAiTask';
export const bypass = executeTimedAiTask;
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain(
      'legacy-ai-path:task-runner-module-bypass'
    );
  }, 20000);

  it('fails when a direct Provider extraction service is reintroduced', () => {
    const result = runGuardInFixtureDir(
      'fixture-direct-extraction-service.ts',
      `
export class ResumeExtractionService {}
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path:direct-extraction-service');
  }, 20000);

  it('fails when renderer business code imports requestAiTask directly', () => {
    const result = runGuardInFixtureDir(
      'fixture-request-ai-task-bypass.ts',
      `
import { requestAiTask } from 'renderer/application/flows/ai/requestAiTask';
export const bypass = requestAiTask;
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain(
      'legacy-ai-path:task-runner-module-bypass'
    );
  }, 20000);

  it('fails when business code imports executeAiTaskWithDeps directly', () => {
    const result = runGuardInFixtureDir(
      'fixture-execute-task-with-deps-bypass.ts',
      `
import { executeAiTaskWithDeps } from 'renderer/application/flows/ai/executeAiTask';
export const bypass = executeAiTaskWithDeps;
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path:task-runner-module-bypass');
  }, 20000);

  it('fails when a lower stream entry is imported through an alias', () => {
    const result = runGuardInFixtureDir(
      'fixture-start-task-stream-with-deps-bypass.ts',
      `
import { streamAiTaskWithDeps as executeTask } from 'renderer/application/flows/ai/executeAiTask';
export const bypass = executeTask;
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path:task-runner-module-bypass');
  }, 20000);

  it('fails when renderer business code calls the unified AI facade directly', () => {
    const result = runGuardInFixtureDir(
      'fixture-ai-facade-bypass.ts',
      `
export const bypass = (deps: { aiFacade: { executeAiTask: (input: unknown) => unknown } }) =>
  deps.aiFacade.executeAiTask({ question: 'q' });
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path:facade-bypass');
  }, 20000);

  it('fails when business code imports AiService directly', () => {
    const result = runGuardInFixtureDir(
      'fixture-ai-service-bypass.ts',
      `
import { AiService } from 'lib/ai/AiService';
export const bypass = AiService;
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path:ai-service-bypass');
  }, 20000);

  it('fails when business code imports a concrete text AI Provider', () => {
    const result = runGuardInFixtureDir(
      'fixture-concrete-provider-bypass.ts',
      `
import { AliyunChatProvider } from 'lib/ai/providers/aliyun/AliyunChatProvider';
export const bypass = AliyunChatProvider;
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-path:concrete-provider-bypass');
  }, 20000);
});
