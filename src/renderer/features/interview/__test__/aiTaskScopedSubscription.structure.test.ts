import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readSource = (relativePath: string): string =>
  readFileSync(resolve(process.cwd(), relativePath), 'utf8');

describe('AI 作用域订阅生产边界', () => {
  it('不再暴露无消费者的提取 Token 主屏旁路', () => {
    const sourcePaths = [
      'src/renderer/features/interview/MainScreen.view.tsx',
      'src/renderer/features/interview/hooks/useMainScreenContainerState.ts',
      'src/renderer/features/interview/ui/InterviewReplayDetail.tsx',
    ];

    for (const sourcePath of sourcePaths) {
      expect(readSource(sourcePath), sourcePath).not.toContain(
        'onExtractionTelemetryGroupChange'
      );
      expect(readSource(sourcePath), sourcePath).not.toContain(
        'activeExtractionTelemetryGroupId'
      );
    }
  });

  it('上下文高频 partial 不再保留业务旁路，统计由公共交付层提供', () => {
    const source = readSource(
      'src/renderer/features/interview/hooks/interviewContextExtractionSideStream.ts'
    );
    const schedulerSource = readSource(
      'src/lib/ai/stream/aiStreamDeliveryScheduler.ts'
    );

    expect(source).not.toContain('const onResumePartial =');
    expect(source).not.toContain('const onJobPartial =');
    expect(source).toContain('onStreamDeliveryStats');
    expect(schedulerSource).toContain('firstDeliveryLatencyMs');
  });

  it('QA 父级不再从完整 ViewState 读取高频流正文', () => {
    const source = readSource(
      'src/renderer/features/interview/ui/InterviewOverlay.tsx'
    );

    // 中文：流式正文唯一来源是回答叶子的请求作用域快照，父级只保留生命周期边界。
    expect(source).not.toContain('viewState.ai.stream');
  });

  it('QA 覆盖层不再把 viewState.ai 作为任务状态或结果 fallback', () => {
    const sourcePaths = [
      'src/renderer/features/interview/ui/InterviewOverlay.tsx',
      'src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts',
      'src/renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates.ts',
    ];

    for (const sourcePath of sourcePaths) {
      expect(readSource(sourcePath), sourcePath).not.toMatch(
        /viewState\.ai(?:\W|$)/
      );
    }
  });

  it('上下文父级不再保存流文本，终态展示改用最后一次请求作用域', () => {
    const sourcePaths = [
      'src/renderer/features/interview/hooks/interviewContextSessionState.ts',
      'src/renderer/features/interview/hooks/useInterviewContextSessionController.ts',
      'src/renderer/features/interview/MainScreen.regions.tsx',
      'src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx',
      'src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx',
      'src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx',
    ];

    for (const sourcePath of sourcePaths) {
      const source = readSource(sourcePath);
      expect(source, sourcePath).not.toContain('resumeStreamText');
      expect(source, sourcePath).not.toContain('jobStreamText');
      expect(source, sourcePath).not.toContain('resumeStreamReasoning');
      expect(source, sourcePath).not.toContain('jobStreamReasoning');
    }

    const regionSource = readSource(
      'src/renderer/features/interview/MainScreen.regions.tsx'
    );
    expect(regionSource).toContain('lastResumeRequestId');
    expect(regionSource).toContain('lastJobRequestId');
  });

  it('主屏完整状态订阅先经过流式正文过滤边界', () => {
    const source = readSource(
      'src/renderer/features/interview/hooks/main/mainState.effects.ts'
    );
    const applicationSource = readSource(
      'src/renderer/application/domain/interview/InterviewApplicationService.ts'
    );
    const publicApiSource = readSource(
      'src/renderer/application/domain/coordinator/core/publicApi.ts'
    );

    // 中文：主屏必须订阅应用层提供的低频投影，不能在 React 边界临时遮挡完整 AI 状态。
    expect(source).toContain('service.subscribeMainScreenState');
    expect(source).not.toContain('areMainScreenViewStatesEqual');
    expect(applicationSource).toContain('subscribeSnapshot');
    expect(applicationSource).toContain('stableMainScreenViewState');
    expect(publicApiSource).toContain('createStableMainScreenViewState');
  });

  it('复盘请求控制器按会话和卡片共同隔离', () => {
    const hookSource = readSource(
      'src/renderer/features/replay/hooks/useReplayOverlayTaskState.ts'
    );
    const replayStateSource = readSource(
      'src/renderer/features/replay/hooks/useInterviewReplayState.ts'
    );

    // 中文：同一会话可并行处理多卡；不同会话即使 cardId 相同也不能复用状态或取消句柄。
    expect(hookSource).toContain('sessionId');
    expect(hookSource).toContain('toTaskControllerKey');
    expect(replayStateSource).toContain('viewState.selectedSessionId');
  });

  it('生产请求控制器不再保留逐 chunk 的旧回答聚合旁路', () => {
    const controllerSource = readSource(
      'src/renderer/application/flows/ai/aiTaskRequestController.ts'
    );
    const domainContractsSource = readSource(
      'src/renderer/domain/ai/contracts.ts'
    );

    // 中文：高频原始流已由公共 Presentation Store 承担，旧聚合器不得重新成为第二来源。
    expect(controllerSource).not.toContain('applyStreamDelta');
    expect(domainContractsSource).not.toContain('interface AiAnswerDelta');
  });

  it('上下文提取不保留空操作的逐 chunk 业务回调', () => {
    const source = readSource(
      'src/renderer/features/interview/hooks/interviewContextExtractionSideStream.ts'
    );

    expect(source).not.toContain('const onResumePartial =');
    expect(source).not.toContain('const onJobPartial =');
    expect(source).not.toContain('onPartial: onResumePartial');
    expect(source).not.toContain('onPartial: onJobPartial');
  });

});
