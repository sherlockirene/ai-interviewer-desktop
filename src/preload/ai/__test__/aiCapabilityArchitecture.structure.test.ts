import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const testDirectory = dirname(fileURLToPath(import.meta.url));
const sourceRoot = resolve(testDirectory, '../../../..');

const readSource = (relativePath: string): string =>
  readFileSync(resolve(sourceRoot, relativePath), 'utf8');

describe('AI 能力架构公共边界守卫', () => {
  it('四种能力的执行入口都进入公共 Operation 或 Session', () => {
    const llm = readSource('src/preload/ai/request/aiTaskExecutionCore.ts');
    const embedding = readSource(
      'src/preload/ai/request/aiGenerateEmbedding.ts'
    );
    const sttOperation = readSource(
      'src/preload/ai/request/stt/sttTranscriptionExecution.ts'
    );
    const sttSession = readSource(
      'src/preload/ai/request/stt/sttSessionExecution.ts'
    );
    const ocr = readSource('src/preload/ocr/ocrExecution.ts');

    expect(llm).toContain('executeAiCapabilityOperation');
    expect(embedding).toContain('executeAiCapabilityOperation');
    expect(sttOperation).toContain('executeAiCapabilityOperation');
    expect(sttSession).toContain('executeAiCapabilitySession');
    expect(ocr).toContain('executeAiCapabilityOperation');
    expect(ocr).not.toContain('TesseractOcrProvider');
    expect(readSource('src/main/ocr/registerOcrIpc.ts')).not.toContain('TesseractOcrProvider');
    expect(readSource('src/main/ocr/localOcrUtilityHost.ts')).toContain('TesseractOcrProvider');
    expect(readSource('src/main/ocr/registerPackagedLocalOcrIpc.ts')).toContain('createLocalOcrUtilityService');
  });

  it('STT 按次、保存音频和长会话各由独立执行模块拥有', () => {
    const unary = readSource(
      'src/preload/ai/request/stt/sttTranscriptionExecution.ts'
    );
    const storedAudio = readSource(
      'src/preload/ai/request/stt/sttStoredAudioExecution.ts'
    );
    const session = readSource(
      'src/preload/ai/request/stt/sttSessionExecution.ts'
    );

    expect(unary).toContain('export const executeSttTranscription');
    expect(unary).toContain('executeAiCapabilityOperation');
    expect(unary).not.toContain('executeAiCapabilitySession');
    expect(storedAudio).toContain(
      'export const executeSttStoredAudioTranscription'
    );
    expect(storedAudio).toContain('executeAiCapabilityOperation');
    expect(storedAudio).not.toContain('executeAiCapabilitySession');
    expect(session).toContain('export const executeSttSession');
    expect(session).toContain('executeAiCapabilitySession');
    expect(session).not.toContain('executeAiCapabilityOperation');
    expect(
      existsSync(
        resolve(sourceRoot, 'src/preload/ai/request/stt/sttExecution.ts')
      )
    ).toBe(false);
  });

  it('Preload 装配根只创建并注入一套能力 Registry', () => {
    const preloadApi = readSource('src/preload/api.ts');
    const runtime = readSource('src/preload/ai/aiCapabilityRuntime.ts');

    // 中文：业务 API 必须消费装配根实例，不能在边界内偷偷创建默认 Registry。
    expect(preloadApi).toContain('createAiCapabilityRuntime');
    expect(preloadApi).toContain('providerRegistry: aiCapabilityRuntime.llmProviderRegistry');
    expect(preloadApi).toContain(
      'embeddingProviderRegistry: aiCapabilityRuntime.embeddingProviderRegistry'
    );
    expect(preloadApi).toContain(
      'providerRegistry: aiCapabilityRuntime.sttProviderRegistry'
    );
    expect(preloadApi).toContain(
      'registry: aiCapabilityRuntime.ocrProviderRegistry'
    );
    expect(runtime).toContain('createAiCapabilityRuntime');
  });

  it('OCR 主进程和 Preload 共用服务声明，具体引擎只在 Worker 适配',()=>{
    const preload=readSource('src/preload/ai/aiCapabilityProviderPackages.ts');
    const assembly=readSource('src/main/ocr/registerPackagedLocalOcrIpc.ts');
    for(const source of [preload,assembly]) {
      expect(source).toContain('OCR_SERVICE_CAPABILITIES');
      expect(source).not.toContain("providerId: 'local-tesseract'");
      expect(source).not.toContain('new TesseractOcrProvider');
    }
  });

  it('公共执行核心不读取设置或承担 Provider 选择', () => {
    const operation = readSource(
      'src/preload/ai/request/aiCapabilityExecution.ts'
    );
    const session = readSource(
      'src/preload/ai/request/aiCapabilitySessionExecution.ts'
    );

    for (const source of [operation, session]) {
      expect(source).not.toContain('useSettingsStore');
      expect(source).not.toContain('readSettingsSnapshot');
      expect(source).not.toContain('resolveAiTaskSelection');
      expect(source).not.toContain('resolveSttCapabilityRoute');
    }
  });

  it('业务服务不直接导入厂商协议或 SDK', () => {
    const businessFiles = [
      'src/renderer/application/ai/InterviewAnswerApplicationService.ts',
      'src/renderer/application/domain/reviewPlan/ReviewPlanApplicationService.ts',
      'src/renderer/application/domain/replay/review/ReplayReviewApplicationService.ts',
      'src/renderer/application/domain/replay/interviewerReview/InterviewerReviewApplicationService.ts',
      'src/renderer/application/domain/interview/InterviewContextExtractionApplicationService.ts',
    ];
    const vendorImport =
      /(?:from\s+|import\s*\(\s*)['"][^'"]*(?:openai|ollama|aliyun|tencent|tesseract)[^'"]*['"]/i;

    const violations = businessFiles.filter(file =>
      vendorImport.test(readSource(file))
    );

    expect(violations).toEqual([]);
  });
});
