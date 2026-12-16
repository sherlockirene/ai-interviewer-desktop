// 防止业务任务规格绕过统一资源策略和 Provider Adapter。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TASK_SPEC_ROOT = path.join(ROOT, 'src', 'lib', 'ai', 'taskSpecs');
const AI_TASK_SPEC_FILE = path.join(TASK_SPEC_ROOT, 'AiTaskSpec.ts');
const AI_TASK_EXECUTOR_FILE = path.join(
  ROOT,
  'src',
  'renderer',
  'application',
  'flows',
  'ai',
  'executeAiTask.ts'
);
/** 公共交付边界自身允许实现 acceptCommit；业务层不得直接调用它。 */
const AI_TASK_OUTCOME_FILE = path.join(
  ROOT,
  'src',
  'renderer',
  'application',
  'flows',
  'ai',
  'aiTaskOutcome.ts'
);
/** 公共 Debug 交付实现自身允许调用 formatter/writer；业务文件不得绕过它。 */
const AI_TASK_DEBUG_DELIVERY_FILE = path.join(
  ROOT,
  'src',
  'renderer',
  'application',
  'flows',
  'ai',
  'aiTaskDebugDelivery.ts'
);
/** 已被统一生命周期入口取代、不得重新保留的无生产调用旧 helper。 */
const LEGACY_AI_FLOW_STEPS_FILE = path.join(
  ROOT,
  'src',
  'renderer',
  'application',
  'flows',
  'ai',
  'aiFlowSteps.ts'
);
/** 业务生产代码根目录；结果解析只能从结果契约内部进入。 */
const BUSINESS_PRODUCTION_ROOT = path.join(
  ROOT,
  'src',
  'renderer',
  'application'
);
/** Provider 生产代码根目录；Provider 只能依赖 transport 与协议适配。 */
const PROVIDER_PRODUCTION_ROOT = path.join(
  ROOT,
  'src',
  'lib',
  'ai',
  'providers'
);

/** 中文：统一 TaskRunner 的实现、装配和公开导出属于基础设施，不按业务层检查。 */
const TASK_RUNNER_OWNER_FILES = new Set([
  AI_TASK_EXECUTOR_FILE,
  path.join(
    ROOT,
    'src',
    'renderer',
    'application',
    'flows',
    'ai',
    'aiRequestExecution.ts'
  ),
  path.join(
    ROOT,
    'src',
    'renderer',
    'application',
    'flows',
    'ai',
    'aiTaskDeliveryExecutor.ts'
  ),
  path.join(
    ROOT,
    'src',
    'renderer',
    'application',
    'flows',
    'ai',
    'aiTaskDeliveryTypes.ts'
  ),
  path.join(
    ROOT,
    'src',
    'renderer',
    'application',
    'runtime',
    'factories',
    'createAiTaskRuntime.ts'
  ),
  path.join(ROOT, 'src', 'renderer', 'application', 'ai', 'index.ts'),
]);

/** 一条禁止进入任务规格层的供应商或固定资源参数。 */
type ForbiddenTaskSpecRule = {
  /** 稳定诊断标签，供结构测试与 CI 定位。 */
  tag: string;
  /** 用于识别违规源码的表达式。 */
  pattern: RegExp;
};

const RULES: ForbiddenTaskSpecRule[] = [
  {
    tag: 'ai-task-provider-parameter',
    pattern: /\b(?:num_ctx|max_tokens|response_format)\s*:/,
  },
  {
    tag: 'ai-task-fixed-context-window',
    pattern: /\bcontextWindowTokens\s*:/,
  },
];

const taskSpecFiles = readdirSync(TASK_SPEC_ROOT, { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.ts'))
  .map(entry => path.join(TASK_SPEC_ROOT, entry.name));

const violations: string[] = [];

if (existsSync(LEGACY_AI_FLOW_STEPS_FILE)) {
  violations.push(
    '[ai-common-lifecycle-legacy-helper] src/renderer/application/flows/ai/aiFlowSteps.ts'
  );
}

/** 统一结果契约移除后，不允许公共类型重新暴露旧结果字段。 */
const LEGACY_TASK_RESULT_FIELD_PATTERN =
  /^\s+(?:structuredOutput|interpretResult|recoverPartialResult|projectStreamDelta)\??\s*:/m;

/** 公共执行器只能调用 TaskSpec.resultContract，不得自行解析或兼容旧字段。 */
const LEGACY_EXECUTOR_REFERENCE_PATTERN =
  /parseAiStructuredObject|spec\.(?:structuredOutput|interpretResult|recoverPartialResult|projectStreamDelta)|tryInterpretAiTaskResult/;

/** 业务层禁止直接调用结构解析器或历史结果解释入口。 */
const BUSINESS_RESULT_BYPASS_PATTERN =
  /\b(?:parseAiStructuredObject(?:Result)?|tryInterpretAiTaskResult)\b|\.interpretResult\s*\(|\binterpret[A-Z][A-Za-z0-9]*Result\s*\(/;

/** 业务层必须通过业务交付适配器交接结果，不得直接依赖统一 TaskRunner。 */
const BUSINESS_DIRECT_TASK_RUNNER_PATTERN =
  /\bUnifiedAiRequestOrchestrator\b[\s\S]{0,200}\bfrom\s+['"][^'"]*aiRequestExecution['"]/;

/** 统一交付边界收口后，业务层不得重新引入旧的结果解包函数。 */
const LEGACY_RESULT_DELIVERY_PATTERN = /\brequireAiTaskDeliveredOutcome\b/;

/** 公共生命周期收口后，不允许旧 Replay 生命周期类或同名文件复活。 */
const LEGACY_REPLAY_LIFECYCLE_PATTERN = /\bReplayAiRequestLifecycle\b/;

/** 业务层不得绕过公共受保护提交入口直接取得提交授权。 */
const DIRECT_AI_COMMIT_PATTERN = /\.\s*acceptCommit\s*\(/;

/** 业务层不得直接拼装或写入公共 AI Debug。 */
const BUSINESS_DEBUG_BYPASS_PATTERN =
  /\b(?:formatAiTaskDebugData|writeAiTaskDebugFile)\b/;

/** Provider 不得导入 TaskSpec 或具体任务解释器。 */
const PROVIDER_TASK_COUPLING_PATTERN =
  /from\s+['"][^'"]*(?:taskSpecs|resultInterpreters)[^'"]*['"]/;

/** 递归收集业务生产层 TypeScript 文件，排除测试源码。 */
const collectBusinessProductionFiles = (
  /** 当前递归扫描的业务目录。 */
  directory: string
): string[] => {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '__test__' || entry.name === '__tests__') continue;
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectBusinessProductionFiles(entryPath));
      continue;
    }
    if (
      entry.isFile() &&
      /\.(?:ts|tsx)$/.test(entry.name) &&
      !/\.(?:test|spec)\.(?:ts|tsx)$/.test(entry.name)
    ) {
      files.push(entryPath);
    }
  }
  return files;
};

if (
  LEGACY_TASK_RESULT_FIELD_PATTERN.test(readFileSync(AI_TASK_SPEC_FILE, 'utf8'))
) {
  violations.push(
    '[ai-task-result-contract-field] src/lib/ai/taskSpecs/AiTaskSpec.ts'
  );
}

if (
  LEGACY_EXECUTOR_REFERENCE_PATTERN.test(
    readFileSync(AI_TASK_EXECUTOR_FILE, 'utf8')
  )
) {
  violations.push(
    '[ai-task-result-contract-executor] src/renderer/application/flows/ai/executeAiTask.ts'
  );
}

for (const file of taskSpecFiles) {
  const source = readFileSync(file, 'utf8');
  const relativePath = path.relative(ROOT, file);
  for (const rule of RULES) {
    if (rule.pattern.test(source)) {
      violations.push(`[${rule.tag}] ${relativePath}`);
    }
  }
}

for (const file of collectBusinessProductionFiles(BUSINESS_PRODUCTION_ROOT)) {
  const source = readFileSync(file, 'utf8');
  if (
    path.basename(file) === 'ReplayAiRequestLifecycle.ts' ||
    LEGACY_REPLAY_LIFECYCLE_PATTERN.test(source)
  ) {
    violations.push(
      `[ai-common-lifecycle-legacy-replay] ${path.relative(ROOT, file)}`
    );
  }
  if (file !== AI_TASK_OUTCOME_FILE && DIRECT_AI_COMMIT_PATTERN.test(source)) {
    violations.push(
      `[ai-common-lifecycle-direct-commit] ${path.relative(ROOT, file)}`
    );
  }
  if (
    file !== AI_TASK_DEBUG_DELIVERY_FILE &&
    BUSINESS_DEBUG_BYPASS_PATTERN.test(source)
  ) {
    violations.push(
      `[ai-task-debug-business-bypass] ${path.relative(ROOT, file)}`
    );
  }
  if (BUSINESS_RESULT_BYPASS_PATTERN.test(source)) {
    violations.push(
      `[ai-task-result-contract-business] ${path.relative(ROOT, file)}`
    );
  }
  if (
    !TASK_RUNNER_OWNER_FILES.has(file) &&
    BUSINESS_DIRECT_TASK_RUNNER_PATTERN.test(source)
  ) {
    violations.push(
      `[ai-task-result-contract-business-entry] ${path.relative(ROOT, file)}`
    );
  }
  if (LEGACY_RESULT_DELIVERY_PATTERN.test(source)) {
    violations.push(
      `[ai-task-result-contract-legacy-delivery] ${path.relative(ROOT, file)}`
    );
  }
}

for (const file of collectBusinessProductionFiles(PROVIDER_PRODUCTION_ROOT)) {
  const source = readFileSync(file, 'utf8');
  if (PROVIDER_TASK_COUPLING_PATTERN.test(source)) {
    violations.push(`[ai-provider-task-coupling] ${path.relative(ROOT, file)}`);
  }
}

if (violations.length > 0) {
  console.error('[check-ai-task-policy] Violations found:');
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.log('[check-ai-task-policy] OK');
