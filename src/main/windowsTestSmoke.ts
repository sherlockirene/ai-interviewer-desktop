// 包内原生冒烟的执行和资源回收；报告只包含稳定状态。
type Check = 'not_tested' | 'passed' | 'failed';

/** 任一失败都阻断测试产物；无论结果如何均回收进程和临时文件。 */
export const executeWindowsTestSmoke = async (input: {
  sqlite: () => Promise<void>;
  startQdrant: () => Promise<string>;
  stopQdrant: () => Promise<void>;
  stt: () => Promise<void>;
  /** 中文：可选模型架构下仍必须能加载平台TTS运行库。 */
  tts?: () => Promise<void>;
  cleanup: () => Promise<void>;
  write: (report: object) => Promise<void>;
}) => {
  const checks: Record<string, Check> = {
    sqlite: 'not_tested',
    qdrant: 'not_tested',
    localStt: 'not_tested',
    cleanup: 'not_tested',
  };
  const check = async (
    key: 'sqlite' | 'qdrant' | 'localStt' | 'localTts',
    run: () => Promise<void>
  ) => {
    try {
      await run();
      checks[key] = 'passed';
    } catch {
      checks[key] = 'failed';
    }
  };
  try {
    await check('sqlite', input.sqlite);
    await check('qdrant', async () => {
      if ((await input.startQdrant()) !== 'running')
        throw new Error('qdrant_smoke_failed');
    });
    await check('localStt', input.stt);
    if(input.tts) await check('localTts', input.tts);
  } finally {
    checks.cleanup = 'passed';
    try {
      await input.stopQdrant();
    } catch {
      checks.cleanup = 'failed';
    }
    try {
      await input.cleanup();
    } catch {
      checks.cleanup = 'failed';
    }
  }
  const report = {
    ok: Object.values(checks).every(value => value === 'passed'),
    checks,
  };
  await input.write(report);
  return report;
};
