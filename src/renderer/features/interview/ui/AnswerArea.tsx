import * as React from 'react';

import { hasMeaningfulAnswer } from 'renderer/application/domain/ai/answerSemantics';
import type {
  AiTaskPresentationRegistry,
  AiTaskPresentationScope,
} from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import type { AiStreamState } from 'renderer/domain/ai/contracts';
import { useAiTaskPresentationState } from 'renderer/shared/ai/useAiTaskPresentationState';
import { useAiTaskTelemetryState } from 'renderer/shared/ai/useAiTaskTelemetryState';
import type { AnswerAreaProps } from './answerArea/AnswerArea.types';
import { AnswerAreaAwaiting } from './answerArea/AnswerAreaAwaiting';
import { AnswerAreaError } from './answerArea/AnswerAreaError';
import { AnswerAreaResult } from './answerArea/AnswerAreaResult';
import type { TeleprompterViewMode } from './answerArea/teleprompter/TeleprompterViewToggle';
import {
  toPresentationAnswer,
  toPresentationPartialAnswer,
} from './interviewOverlay/InterviewOverlayStates';

export type {
  AiAnswerStatus,
  AnswerPayload,
  AnswerAreaProps,
} from './answerArea/AnswerArea.types';

export type AiTaskAnswerAreaProps = AnswerAreaProps & {
  /** 中文：当前答案叶子需要订阅的完整 AI 请求作用域。 */
  presentationScope?: AiTaskPresentationScope | null;
  /** 中文：测试或隔离窗口使用的公共页面快照注册表。 */
  presentationRegistry?: AiTaskPresentationRegistry;
  /** 中文：当前请求的 Token 观测分组；为空时仅使用父级传入的终态快照。 */
  telemetryGroupId?: string | null;
};

export function AnswerArea({
  aiStatus,
  answer,
  persistenceFailed,
  streamState,
  tokenTelemetry,
  errorLabel,
  errorDetail,
  defaultExplanationOpen = true,
  viewMode: viewModeProp,
  surfaceVariant = 'default',
}: AnswerAreaProps) {
  useAiRenderLifecycleDiagnostics('answer-area');
  const [isOpen, setIsOpen] = React.useState(defaultExplanationOpen);
  // Use prop viewMode if provided, otherwise use internal state
  const [internalViewMode, setInternalViewMode] =
    React.useState<TeleprompterViewMode>('standard');
  const viewMode = viewModeProp ?? internalViewMode;
  const setViewMode = viewModeProp ? () => {} : setInternalViewMode;
  /** 中文：失败或停止时的最终答案可能尚未写入 answer，但流式快照已有正文。 */
  const streamAnswer = streamState?.partialAnswer
    ? {
        /** 中文：流式快照中已经生成的摘要。 */
        summary: streamState.partialAnswer.summary,
        /** 中文：流式快照中已经生成的关键点。 */
        keyPoints: streamState.partialAnswer.keyPoints,
        /** 中文：流式快照中已经生成的解释。 */
        explanation: streamState.partialAnswer.explanation,
        /** 中文：流式快照中可选的 reasoning 文本。 */
        reasoning: streamState.partialAnswer.reasoning,
        /** 中文：复用请求输入图片，避免状态收口时丢失图片证据。 */
        inputImages: answer?.inputImages,
      }
    : undefined;
  const displayAnswer = hasMeaningfulAnswer(answer)
    ? answer
    : hasMeaningfulAnswer(streamAnswer)
      ? streamAnswer
      : answer;

  if (aiStatus === 'failed') {
    if (hasMeaningfulAnswer(displayAnswer)) {
      return (
        <AnswerAreaResult
          answer={displayAnswer}
          resultStatus="partial_failure"
          isExplanationOpen={isOpen}
          onToggleExplanation={() => setIsOpen(current => !current)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          surfaceVariant={surfaceVariant}
        />
      );
    }
    return (
      <AnswerAreaError
        errorLabel={errorLabel}
        errorDetail={errorDetail}
        surfaceVariant={surfaceVariant}
      />
    );
  }
  if (aiStatus === 'requesting' || aiStatus === 'streaming') {
    return (
      <AnswerAreaAwaiting
        streamState={streamState}
        tokenTelemetry={tokenTelemetry}
        inputImages={displayAnswer?.inputImages}
        surfaceVariant={surfaceVariant}
      />
    );
  }
  return (
    <AnswerAreaResult
      answer={displayAnswer}
      resultStatus={
        streamState?.phase === 'cancelled_partial'
          ? 'partial_failure'
          : 'completed'
      }
      persistenceFailed={persistenceFailed}
      isExplanationOpen={isOpen}
      onToggleExplanation={() => setIsOpen(current => !current)}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      surfaceVariant={surfaceVariant}
    />
  );
}

/**
 * QA 的请求作用域答案叶子。
 *
 * 父级只传低频生命周期和布局数据；流式快照与 Token 更新在这里消费，
 * 防止无关的问题区、时间线和页面容器跟随每个增量重渲染。
 */
export function AiTaskAnswerArea({
  presentationScope = null,
  presentationRegistry,
  telemetryGroupId = null,
  tokenTelemetry,
  aiStatus,
  answer,
  streamState,
  ...rest
}: AiTaskAnswerAreaProps) {
  useAiRenderLifecycleDiagnostics('ai-task-answer-area');
  const presentationSnapshot = useAiTaskPresentationState(
    presentationScope,
    presentationRegistry
  );
  const liveTokenTelemetry = useAiTaskTelemetryState(
    telemetryGroupId ? { groupId: telemetryGroupId } : null
  );
  const presentationAnswer = toPresentationAnswer(presentationSnapshot?.result);
  const presentationPartialAnswer = toPresentationPartialAnswer(
    presentationSnapshot?.result
  );
  const displayAnswer = presentationAnswer
    ? {
        ...presentationAnswer,
        ...(answer?.inputImages && !presentationAnswer.inputImages
          ? { inputImages: answer.inputImages }
          : {}),
      }
    : answer;
  const displayStreamState: AiStreamState | undefined =
    presentationPartialAnswer && presentationSnapshot?.phase === 'streaming'
      ? {
          ...(streamState ?? {
            /** 中文：没有父级流状态时由公共快照补齐展示所需的最小流状态。 */
            phase: 'streaming' as const,
            /** 中文：父级不再传递逐增量计数时，展示层仅使用已累计的结果。 */
            deltaCount: 0,
          }),
          partialAnswer: presentationPartialAnswer,
        }
      : streamState;
  const displayTokenTelemetry = telemetryGroupId
    ? (liveTokenTelemetry ?? tokenTelemetry)
    : tokenTelemetry;
  const displayStatus =
    presentationSnapshot?.phase === 'completed'
      ? 'completed'
      : presentationSnapshot?.phase === 'stopped'
        ? 'stopped'
        : presentationSnapshot?.phase === 'failed'
          ? 'failed'
          : aiStatus;

  return (
    <AnswerArea
      {...rest}
      aiStatus={displayStatus}
      answer={displayAnswer}
      streamState={displayStreamState}
      tokenTelemetry={displayTokenTelemetry}
    />
  );
}
