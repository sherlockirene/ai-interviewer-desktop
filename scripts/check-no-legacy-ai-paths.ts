// check-no-legacy-ai-paths blocks new legacy smartLayout and AI bridge usage.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SOURCE_ROOT = path.join(ROOT, 'src');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.git',
  '__test__',
  '__tests__',
  '__storybooks__',
]);

const LEGACY_RULES: Array<{
  tag: string;
  pattern: RegExp;
  allowedFiles: Set<string>;
}> = [
  {
    tag: 'legacy-ai-path:answer-stream-bridge',
    pattern: /startGenerateAnswerStream/,
    allowedFiles: new Set([
      'src/preload/ai/aiRuntimeApi.ts',
      'src/renderer/application/flows/ai/executeInterviewAnswerTask.ts',
      'src/renderer/application/flows/ai/executeTimedAiRequest.ts',
      'src/renderer/application/flows/ai/requestAiAnswer.ts',
      'src/renderer/facade/domain/InterviewFacade.ts',
      'src/renderer/facade/preload/aiFacade.ts',
      'src/renderer/facade/preload/calls/preloadInterviewFacade.calls.ts',
    ]),
  },
  {
    tag: 'legacy-ai-path:replay-legacy-orchestrator',
    pattern: /\breplayAiOrchestrator\b/,
    allowedFiles: new Set([
      'src/renderer/application/domain/replay/core/ai/index.ts',
      'src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts',
      'src/renderer/application/runtime/bootstrap/interviewReplayRuntime.ts',
    ]),
  },
  {
    tag: 'legacy-ai-path:replay-service-generate-answer',
    pattern: /\breplayService\.generateAnswer\s*\(/,
    allowedFiles: new Set([]),
  },
  {
    tag: 'legacy-ai-path:request-mode',
    pattern: /\bAiRequestMode\b|\bmode\s*:\s*['"](?:qa|extraction)['"]/,
    allowedFiles: new Set([]),
  },
  {
    tag: 'legacy-ai-path:task-runner-module-bypass',
    pattern:
      /(?:from\s*|import\s*)['"][^'"]*(?:executeAiTask|executeTimedAiTask|requestAiTask)['"]/,
    allowedFiles: new Set([
      'src/renderer/application/flows/ai/aiRequestExecution.ts',
      'src/renderer/application/flows/ai/executeAiTask.ts',
      'src/renderer/application/flows/ai/executeTimedAiTask.ts',
    ]),
  },
  {
    tag: 'legacy-ai-path:facade-bypass',
    pattern: /\.aiFacade\.(?:executeAiTask|streamAiTask)\s*\(/,
    allowedFiles: new Set([
      'src/renderer/application/flows/ai/requestAiTask.ts',
    ]),
  },
  {
    tag: 'legacy-ai-path:ai-service-bypass',
    pattern:
      /import\s*\{[^}]*\b(?:AiService|executeAiProviderTransportRequest)\b[^}]*\}\s*from/,
    allowedFiles: new Set([
      'src/lib/ai/AiService.ts',
      'src/preload/ai/request/aiTaskProviderCall.ts',
    ]),
  },
  {
    tag: 'legacy-ai-path:concrete-provider-bypass',
    pattern:
      /import\s*\{[^}]*(?:AnthropicAiProvider|OllamaAiProvider|OpenAiChatProvider|VolcengineChatProvider|AliyunChatProvider)[^}]*\}\s*from/,
    allowedFiles: new Set([
      'src/lib/ai/providers/aliyun/index.ts',
      'src/lib/ai/providers/claude/index.ts',
      'src/lib/ai/providers/ollama/index.ts',
      'src/lib/ai/providers/openai/index.ts',
      'src/lib/ai/providers/volcengine/index.ts',
    ]),
  },
  {
    tag: 'legacy-ai-path:direct-extraction-service',
    pattern: /\b(?:ResumeExtractionService|JobDescriptionExtractionService)\b/,
    allowedFiles: new Set([]),
  },
];

const collectFiles = (dir: string): string[] => {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) {
        continue;
      }
      files.push(...collectFiles(absolutePath));
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    if (!SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      continue;
    }
    files.push(absolutePath);
  }

  return files;
};

const violations: string[] = [];

for (const file of collectFiles(SOURCE_ROOT)) {
  const relativePath = path.relative(ROOT, file);
  let source = '';
  try {
    source = readFileSync(file, 'utf-8');
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError.code === 'ENOENT') {
      continue;
    }
    throw error;
  }
  for (const { tag, pattern, allowedFiles } of LEGACY_RULES) {
    if (pattern.test(source)) {
      if (allowedFiles.has(relativePath)) {
        continue;
      }
      violations.push(`[${tag}] ${relativePath} matches ${pattern}`);
      break;
    }
  }
}

if (violations.length > 0) {
  console.error('[check-no-legacy-ai-paths] Violations found:');
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.log('[check-no-legacy-ai-paths] OK');
