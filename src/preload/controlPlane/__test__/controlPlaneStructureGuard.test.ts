import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { globSync } from 'glob';
import { describe, expect, it } from 'vitest';

const repoRoot = join(__dirname, '../../../..');

const readSource = (file: string): string => readFileSync(file, 'utf8');

const allowedLowLevelControlPlaneAdapters = new Set([
  'src/preload/ai/request/aiTaskFinalize.ts',
  'src/preload/ai/request/aiGenerateEmbeddingControlPlane.ts',
  'src/preload/ai/request/aiTaskMeteredControlPlane.ts',
  'src/preload/stt/controlPlane/finalize.ts',
  'src/preload/stt/controlPlane/lifecycle.ts',
]);

const lowLevelControlPlaneCalls = [
  'reserveUsageIntent',
  'authorizeEgressCall',
  'reportEgressOutcome',
  'reportUsageSettle',
  'cancelUsageIntent',
];

describe('control-plane structure guard', () => {
  it('keeps refreshSessionOnce out of AI, STT, and OCR feature modules', () => {
    const offenders = globSync('src/preload/{ai,stt,ocr}/**/*.ts', {
      cwd: repoRoot,
      absolute: true,
      ignore: [
        'src/preload/**/*.test.ts',
        'src/preload/**/__test__/**',
        'src/preload/ai/egress/**',
        'src/preload/ai/usage/**',
      ],
    })
      .filter(file => readSource(file).includes('refreshSessionOnce'))
      .map(file => relative(repoRoot, file));

    expect(offenders).toEqual([]);
  });

  it('keeps provider executors independent from ControlPlaneClient', () => {
    const offenders = globSync('src/preload/{ai,stt,ocr}/**/*.ts', {
      cwd: repoRoot,
      absolute: true,
      ignore: ['src/preload/**/__test__/**'],
    })
      .filter(file => readSource(file).includes('ControlPlaneClient'))
      .map(file => relative(repoRoot, file));

    expect(offenders).toEqual([]);
  });

  it('routes server embedding through the shared capability executor', () => {
    const source = readSource(
      join(repoRoot, 'src/preload/ai/request/aiGenerateEmbeddingControlPlane.ts')
    );

    expect(source).toContain('executeAiCapabilityOperation');
    expect(source).not.toContain('runMeteredOperation');
  });

  it('keeps embedding entry point thin and moves server lifecycle IO to its adapter', () => {
    const entry = readSource(
      join(repoRoot, 'src/preload/ai/request/aiGenerateEmbedding.ts')
    );
    const adapter = readSource(
      join(repoRoot, 'src/preload/ai/request/aiGenerateEmbeddingControlPlane.ts')
    );

    expect(entry).not.toContain('reserveUsageIntent');
    expect(entry).not.toContain('authorizeEgressCall');
    expect(entry).not.toContain('reportEgressOutcome');
    expect(entry).not.toContain('reportUsageSettle');
    expect(adapter).toContain('executeAiCapabilityOperation');
    expect(adapter).not.toContain('runMeteredOperation');
    expect(adapter).toContain('createMeteredControlPlaneAdapter');
    expect(adapter).not.toContain('reserveUsageIntent');
    expect(adapter).not.toContain('authorizeEgressCall');
    expect(adapter).not.toContain('reportEgressOutcome');
    expect(adapter).not.toContain('reportUsageSettle');
  });

  it('keeps server STT lifecycle assembly separate from the public executor', () => {
    const source = readSource(
      join(repoRoot, 'src/preload/stt/controlPlane/lifecycle.ts')
    );

    // 中文：Tencent 控制面只装配公共生命周期依赖，实际执行由 STT 公共入口负责。
    expect(source).toContain('createTencentServerExecution');
    expect(source).toContain('SttServerExecution');
    expect(source).toContain('createMeteredControlPlaneAdapter');
    expect(source).not.toContain('runMeteredOperation');
  });

  it('routes server STT control-plane IO through the shared adapter', () => {
    const source = readSource(
      join(repoRoot, 'src/preload/stt/controlPlane/lifecycle.ts')
    );

    expect(source).toContain('createMeteredControlPlaneAdapter');
    expect(source).not.toContain('reserveUsageIntent');
    expect(source).not.toContain('authorizeEgressCall');
    expect(source).not.toContain('reportEgressOutcome');
    expect(source).not.toContain('reportUsageSettle');
    expect(source).not.toContain('cancelUsageIntent');
  });

  it('routes server AI answers through the shared capability executor', () => {
    const source = readSource(
      join(repoRoot, 'src/preload/ai/request/aiTaskExecutionCore.ts')
    );

    expect(source).toContain('executeAiCapabilityOperation');
    expect(source).not.toContain('runMeteredOperation');
  });

  it('让 LLM 计费适配只装配公共控制面，不保留第二套协议实现', () => {
    const source = readSource(
      join(repoRoot, 'src/preload/ai/request/aiTaskMeteredControlPlane.ts')
    );

    expect(source).toContain('createMeteredControlPlaneAdapter');
    expect(source).not.toContain('reserveUsageIntent');
    expect(source).not.toContain('authorizeEgressCall');
    expect(source).not.toContain('reportEgressOutcome');
    expect(source).not.toContain('reportUsageSettle');
    expect(source).not.toContain('cancelUsageIntent');
  });

  it('删除已被公共控制面替代的 LLM 计费生命周期文件', () => {
    expect(
      globSync(
        [
          'src/preload/ai/request/aiTaskMeteredFinalize.ts',
          'src/preload/ai/request/aiRequestLifecycle.ts',
        ],
        { cwd: repoRoot, absolute: true }
      )
    ).toEqual([]);
  });

  it('不保留已无生产消费者的旧计费收口凭证模块', () => {
    expect(
      globSync('src/preload/controlPlane/metered/meteredCloseout.ts', {
        cwd: repoRoot,
        absolute: true,
      })
    ).toEqual([]);
  });

  it('keeps the metered lifecycle inside the shared capability executor', () => {
    const source = readSource(
      join(repoRoot, 'src/preload/ai/request/aiCapabilityExecution.ts')
    );

    expect(source).toContain('runMeteredOperation');
  });

  it('separates one-shot operation lifecycle from long-session lifecycle', () => {
    const operationSource = readSource(
      join(
        repoRoot,
        'src/preload/controlPlane/metered/meteredOperationLifecycle.ts'
      )
    );
    const sessionSource = readSource(
      join(
        repoRoot,
        'src/preload/controlPlane/metered/meteredSessionLifecycle.ts'
      )
    );

    expect(operationSource).toContain('runMeteredOperation');
    expect(operationSource).not.toContain('runMeteredSession');
    expect(sessionSource).toContain('runMeteredSession');
    expect(sessionSource).toContain(
      "from './meteredOperationLifecycle'"
    );
  });

  it('keeps Provider failures inside the public report/settle lifecycle', () => {
    const sources = [
      /** 中文：能力公共入口不能暴露计费生命周期旁路。 */
      readSource(join(repoRoot, 'src/preload/ai/request/aiCapabilityExecution.ts')),
      /** 中文：LLM 任务编排不能重新接回 Provider 错误逃生口。 */
      readSource(join(repoRoot, 'src/preload/ai/request/aiTaskExecutionCore.ts')),
      /** 中文：计费核心只允许统一 report/settle 失败收口。 */
      readSource(
        join(
          repoRoot,
          'src/preload/controlPlane/metered/meteredOperationLifecycle.ts'
        )
      ),
    ];

    expect(
      sources.every(source => !/\bonProviderError\s*[?:(=]/.test(source))
    ).toBe(true);
  });

  it('keeps AI answer prepare free of low-level reserve and authorize calls', () => {
    const source = readSource(
      join(repoRoot, 'src/preload/ai/request/aiTaskRequestPreparation.ts')
    );

    expect(source).not.toContain('reserveUsageIntent');
    expect(source).not.toContain('authorizeEgressCall');
  });

  it('让 LLM 预处理不再转发计费策略函数', () => {
    const source = readSource(
      join(repoRoot, 'src/preload/ai/request/aiTaskRequestPreparation.ts')
    );

    expect(source).not.toContain('resolveFallbackReserveAmount');
  });

  it('keeps low-level control-plane calls inside lifecycle adapters only', () => {
    const offenders = globSync('src/preload/{ai,stt,ocr}/**/*.ts', {
      cwd: repoRoot,
      absolute: true,
      ignore: [
        'src/preload/**/*.test.ts',
        'src/preload/**/__test__/**',
        'src/preload/ai/egress/**',
        'src/preload/ai/usage/**',
      ],
    })
      .filter(file => {
        const normalized = relative(repoRoot, file);
        if (allowedLowLevelControlPlaneAdapters.has(normalized)) {
          return false;
        }
        const source = readSource(file);
        return lowLevelControlPlaneCalls.some(call => source.includes(call));
      })
      .map(file => relative(repoRoot, file));

    expect(offenders).toEqual([]);
  });
});
