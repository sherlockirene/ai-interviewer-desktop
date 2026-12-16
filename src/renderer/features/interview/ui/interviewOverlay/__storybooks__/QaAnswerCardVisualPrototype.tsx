import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MessageSquareText,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type * as React from 'react';

import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import type { AiStreamState } from 'renderer/domain/ai/contracts';
import { QuestionArea } from 'renderer/features/interview/ui/QuestionArea';
import { Markdown } from 'renderer/shared/ui/primitives';
import type { AnswerPayload } from '../../answerArea/AnswerArea.types';
import { ANSWER_AREA_MARKDOWN_TEXT } from '../../answerArea/answerAreaText';

/** 中文：QA Storybook 原型覆盖的用户可见状态，不代表新的生产状态枚举。 */
export type QaAnswerCardVisualState =
  | 'empty'
  | 'requesting'
  | 'streaming'
  | 'partialFailure'
  | 'failed'
  | 'completed';

export interface QaAnswerCardVisualPrototypeProps {
  /** 中文：当前原型要展示的 QA 状态。 */
  state: QaAnswerCardVisualState;
  /** 中文：点击重试按钮时触发的演示回调。 */
  onRetry?: () => void;
  /** 中文：点击编辑问题按钮时触发的演示回调。 */
  onEditQuestion?: () => void;
}

type QaAnswerCardStateMeta = {
  /** 中文：状态栏中的短状态文案。 */
  label: string;
  /** 中文：状态图标；加载态只保留一个动态图标。 */
  icon: LucideIcon;
  /** 中文：状态图标和文字使用的颜色类。 */
  toneClassName: string;
};

type QaAnswerCardFixture = {
  /** 中文：当前 QA 卡片的问题文本。 */
  question: string;
  /** 中文：已经可直接阅读的终态或部分答案。 */
  answer?: AnswerPayload;
  /** 中文：流式期间按生产契约累计的部分答案和生命周期信息。 */
  streamState?: AiStreamState;
  /** 中文：请求过程中的输入、输出 token 预估或 Provider 实际用量。 */
  tokenTelemetry?: AiTokenTelemetrySnapshot;
};

const QA_CARD_TEXT = {
  title: 'AI 问答',
  answerHeading: '回答',
  summaryHeading: '结论',
  keyPointsHeading: '关键依据',
  explanationHeading: '说明',
  emptyTitle: '还没有 QA 卡片',
  emptyDetail: '输入一个问题后，生成第一张回答卡。',
  emptyAction: '输入第一个问题',
  requestingDetail: '正在连接模型，收到内容后会逐步显示。',
  streamingDetail: '内容正在整理中，可以先阅读已经出现的部分。',
  summaryPending: '正在整理结论',
  keyPointsPending: '关键依据会在结论后补充',
  explanationPending: '说明会在主要结论稳定后补充',
  partialFailureTitle: '连接中断，已保留当前回答',
  partialFailureDetail: '已有内容仍然有效，可以直接阅读或重新生成完整回答。',
  failedTitle: '这次没有生成可用回答',
  failedDetail: '请检查模型连接后重试，也可以先修改问题再生成。',
  retry: '重新生成',
  editQuestion: '编辑问题',
  stop: '停止生成',
  inputEstimate: '输入预估',
  outputEstimate: '输出预估',
  inputActual: '输入',
  outputActual: '输出',
} as const;

const QA_CARD_STATE_META: Record<
  Exclude<QaAnswerCardVisualState, 'empty'>,
  QaAnswerCardStateMeta
> = {
  requesting: {
    label: '准备回答',
    icon: Loader2,
    toneClassName: 'text-sky-300',
  },
  streaming: {
    label: '正在生成',
    icon: Loader2,
    toneClassName: 'text-violet-300',
  },
  partialFailure: {
    label: '已保留部分回答',
    icon: AlertTriangle,
    toneClassName: 'text-amber-300',
  },
  failed: {
    label: '生成失败',
    icon: TriangleAlert,
    toneClassName: 'text-rose-300',
  },
  completed: {
    label: '已完成',
    icon: CheckCircle2,
    toneClassName: 'text-emerald-300',
  },
};

const STREAMING_ANSWER: AiStreamState = {
  phase: 'streaming',
  partialAnswer: {
    summary: '先给出结论，再用候选人的实际取舍说明判断依据。',
    keyPoints: [
      '先确认目标和约束，再比较可行方案。',
      '用一个真实结果说明方案带来的影响。',
    ],
    explanation: '回答仍在补充具体例子和风险边界。',
    fieldStatus: {
      summary: 'done',
      keyPoints: 'streaming',
      explanation: 'streaming',
    },
  },
  deltaCount: 18,
  firstDeltaAt: 640,
  lastDeltaAt: 120,
};

const PARTIAL_ANSWER: AnswerPayload = {
  summary: '已完成风险梳理，当前回答可以作为初步判断依据。',
  keyPoints: [
    '先确认目标、约束和可接受的风险。',
    '已有结果保留，不因连接中断而清空。',
  ],
  explanation: '连接恢复后可以重新生成更完整的回答。',
};

const COMPLETED_ANSWER: AnswerPayload = {
  summary: '先确认目标和约束，再用可验证的结果说明方案取舍。',
  keyPoints: [
    '从目标、约束和风险出发组织回答。',
    '用一个真实案例证明方案确实带来结果。',
    '最后补充替代方案和适用边界。',
  ],
  explanation:
    '结构化回答可以让面试官先听到结论，再快速判断候选人是否理解背后的取舍。',
};

const QA_CARD_FIXTURES: Record<
  Exclude<QaAnswerCardVisualState, 'empty'>,
  QaAnswerCardFixture
> = {
  requesting: {
    question: '请说明你如何处理一个高风险的技术取舍。',
    tokenTelemetry: {
      estimatedInputTokens: 1284,
      estimatedOutputTokens: 768,
      source: 'estimated',
      model: '示例模型',
    },
  },
  streaming: {
    question: '请说明你如何处理一个高风险的技术取舍。',
    streamState: STREAMING_ANSWER,
    tokenTelemetry: {
      estimatedInputTokens: 1284,
      estimatedOutputTokens: 768,
      source: 'estimated',
      model: '示例模型',
    },
  },
  partialFailure: {
    question: '请说明你如何处理一个高风险的技术取舍。',
    answer: PARTIAL_ANSWER,
    tokenTelemetry: {
      estimatedInputTokens: 1284,
      estimatedOutputTokens: 412,
      actualOutputTokens: 396,
      source: 'fallback_total_only',
      model: '示例模型',
    },
  },
  failed: {
    question: '请说明你如何处理一个高风险的技术取舍。',
  },
  completed: {
    question: '请说明你如何处理一个高风险的技术取舍。',
    answer: COMPLETED_ANSWER,
    tokenTelemetry: {
      estimatedInputTokens: 1284,
      estimatedOutputTokens: 768,
      actualInputTokens: 1296,
      actualOutputTokens: 742,
      source: 'provider_usage',
      model: '示例模型',
    },
  },
};

const QA_CARD_MARKDOWN_TEXT = {
  ...ANSWER_AREA_MARKDOWN_TEXT,
  linkPrefix: '打开链接：',
  placeholder: '暂无内容',
};

const formatTokenCount = (value: number): string =>
  new Intl.NumberFormat('zh-CN').format(value);

/**
 * 中文：把公共 token 快照转换为 QA 原型的紧凑展示文案。
 * 参数 tokenTelemetry 是请求级快照，不能从 QA 字段推断 token 数量。
 */
const formatTokenTelemetry = (
  tokenTelemetry: AiTokenTelemetrySnapshot | undefined
): string | null => {
  if (!tokenTelemetry) {
    return null;
  }

  const inputLabel =
    typeof tokenTelemetry.actualInputTokens === 'number'
      ? QA_CARD_TEXT.inputActual
      : QA_CARD_TEXT.inputEstimate;
  const outputLabel =
    typeof tokenTelemetry.actualOutputTokens === 'number'
      ? QA_CARD_TEXT.outputActual
      : QA_CARD_TEXT.outputEstimate;
  const inputValue =
    tokenTelemetry.actualInputTokens ?? tokenTelemetry.estimatedInputTokens;
  const outputValue =
    tokenTelemetry.actualOutputTokens ?? tokenTelemetry.estimatedOutputTokens;

  return `${inputLabel} ${formatTokenCount(inputValue)} / ${outputLabel} ${formatTokenCount(outputValue)}`;
};

const markdownForList = (items: string[]): string =>
  items.map(item => `- ${item}`).join('\n');

type QaAnswerBodyProps = {
  /** 中文：当前原型状态。 */
  state: Exclude<QaAnswerCardVisualState, 'empty'>;
  /** 中文：生产答案区会收到的终态或流式部分结果。 */
  answer?: AnswerPayload;
  /** 中文：生产流式快照中的部分答案。 */
  streamState?: AiStreamState;
  /** 中文：请求级 token 观测快照。 */
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  /** 中文：无有效回答时的重试动作。 */
  onRetry: () => void;
  /** 中文：无有效回答时的编辑问题动作。 */
  onEditQuestion: () => void;
};

function QaAnswerBody({
  state,
  answer,
  streamState,
  tokenTelemetry,
  onRetry,
  onEditQuestion,
}: QaAnswerBodyProps) {
  const isRequesting = state === 'requesting';
  const isStreaming = state === 'streaming';
  const visibleAnswer = streamState?.partialAnswer ?? answer;
  const telemetryText = formatTokenTelemetry(tokenTelemetry);

  if (isRequesting) {
    return (
      <div className="qa-card-visual-answer border-t border-white/8 px-5 py-6">
        <div className="flex items-start gap-3">
          <div
            className="mt-0.5 h-2 w-2 rounded-full bg-sky-300/80"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-medium text-zinc-100">正在准备回答</p>
            <p className="mt-1 text-sm leading-6 text-zinc-400">
              {QA_CARD_TEXT.requestingDetail}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (state === 'failed') {
    return (
      <div className="qa-card-visual-answer border-t border-white/8 px-5 py-6">
        <div className="border-l-2 border-rose-300/70 pl-4">
          <p className="text-sm font-medium text-zinc-100">
            {QA_CARD_TEXT.failedTitle}
          </p>
          <p className="mt-1 text-sm leading-6 text-zinc-400">
            {QA_CARD_TEXT.failedDetail}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-100 px-3 text-xs font-semibold text-zinc-900 transition hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {QA_CARD_TEXT.retry}
            </button>
            <button
              type="button"
              onClick={onEditQuestion}
              className="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/60 hover:text-zinc-100"
            >
              {QA_CARD_TEXT.editQuestion}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="qa-card-visual-answer border-t border-white/8 px-5 py-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
            {QA_CARD_TEXT.answerHeading}
          </h3>
          {isStreaming ? (
            <span className="text-[11px] text-violet-300">
              {QA_CARD_TEXT.streamingDetail}
            </span>
          ) : null}
        </div>
        {telemetryText ? (
          <span className="text-[11px] tabular-nums text-zinc-500">
            {telemetryText}
          </span>
        ) : null}
      </div>

      <div className="mt-5 space-y-5">
        <QaAnswerField
          heading={QA_CARD_TEXT.summaryHeading}
          content={visibleAnswer?.summary ?? ''}
          placeholder={QA_CARD_TEXT.summaryPending}
          isPending={!visibleAnswer?.summary}
          isStreaming={
            isStreaming &&
            streamState?.partialAnswer.fieldStatus.summary !== 'done'
          }
        />
        <QaAnswerField
          heading={QA_CARD_TEXT.keyPointsHeading}
          content={
            visibleAnswer ? markdownForList(visibleAnswer.keyPoints) : ''
          }
          placeholder={QA_CARD_TEXT.keyPointsPending}
          isPending={!visibleAnswer || visibleAnswer.keyPoints.length === 0}
          isStreaming={
            isStreaming &&
            streamState?.partialAnswer.fieldStatus.keyPoints !== 'done'
          }
        />
        <QaAnswerField
          heading={QA_CARD_TEXT.explanationHeading}
          content={visibleAnswer?.explanation ?? ''}
          placeholder={QA_CARD_TEXT.explanationPending}
          isPending={!visibleAnswer?.explanation}
          isStreaming={
            isStreaming &&
            streamState?.partialAnswer.fieldStatus.explanation !== 'done'
          }
        />
      </div>
    </div>
  );
}

type QaAnswerFieldProps = {
  /** 中文：答案字段标题。 */
  heading: string;
  /** 中文：答案字段的 Markdown 内容。 */
  content: string;
  /** 中文：字段尚未产生有效内容时的说明。 */
  placeholder: string;
  /** 中文：字段当前是否没有有效内容。 */
  isPending: boolean;
  /** 中文：字段当前是否仍在流式生成。 */
  isStreaming: boolean;
};

function QaAnswerField({
  heading,
  content,
  placeholder,
  isPending,
  isStreaming,
}: QaAnswerFieldProps) {
  return (
    <section>
      <div className="flex items-center gap-2">
        <h4 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
          {heading}
        </h4>
        {isStreaming ? (
          <span className="text-[10px] text-violet-300">生成中</span>
        ) : null}
      </div>
      {isPending ? (
        <p className="mt-2 text-sm leading-6 text-zinc-500">{placeholder}</p>
      ) : (
        <Markdown
          content={content}
          text={QA_CARD_MARKDOWN_TEXT}
          className="mt-2 text-sm leading-6 text-zinc-200"
          compact={true}
          inheritFontSize={true}
        />
      )}
    </section>
  );
}

type QaCardNoticeProps = {
  /** 中文：通知条的标题。 */
  title: string;
  /** 中文：通知条的补充说明。 */
  detail: string;
  /** 中文：通知条的图标。 */
  icon: LucideIcon;
  /** 中文：通知条使用的语义色。 */
  toneClassName: string;
  /** 中文：通知条右侧的操作按钮。 */
  action?: React.ReactNode;
};

function QaCardNotice({
  title,
  detail,
  icon: Icon,
  toneClassName,
  action,
}: QaCardNoticeProps) {
  return (
    <div className="border-t border-white/8 px-5 py-4">
      <div className="flex items-start gap-3 border-l-2 border-current pl-4 text-zinc-300">
        <Icon className={`mt-0.5 h-4 w-4 flex-none ${toneClassName}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-zinc-100">{title}</p>
          <p className="mt-1 text-sm leading-6 text-zinc-400">{detail}</p>
        </div>
        {action}
      </div>
    </div>
  );
}

const QA_CARD_PROTOTYPE_STYLES = `
  [data-qa-card-visual-prototype] section {
    border-radius: 0 !important;
    box-shadow: none !important;
  }

  [data-qa-card-visual-prototype] [class*="bg-zinc-900"],
  [data-qa-card-visual-prototype] [class*="bg-zinc-800"] {
    background-color: transparent !important;
  }

  [data-qa-card-visual-prototype] [class~="ring-1"] {
    --tw-ring-color: transparent !important;
  }

  [data-qa-card-visual-prototype] > article > .qa-card-visual-content > section {
    padding-left: 1.25rem !important;
    padding-right: 1.25rem !important;
  }
`;

/**
 * QA 视觉验收原型。
 *
 * 中文：复用生产 QuestionArea 的真实问题语义和 AnswerPayload/AiStreamState
 * 数据形状；答案区是待确认的目标视觉，只在 Storybook 中加载，获批后再接回
 * 生产 AnswerArea，避免在业务链路未确认前改变真实页面。
 */
export function QaAnswerCardVisualPrototype({
  state,
  onRetry = () => undefined,
  onEditQuestion = () => undefined,
}: QaAnswerCardVisualPrototypeProps) {
  if (state === 'empty') {
    return (
      <div data-qa-card-visual-prototype className="w-full">
        <style>{QA_CARD_PROTOTYPE_STYLES}</style>
        <article className="overflow-hidden rounded-2xl bg-zinc-900/78 ring-1 ring-white/10 shadow-[0_16px_30px_-24px_rgba(0,0,0,0.82)]">
          <div className="flex min-h-[420px] flex-col items-center justify-center px-6 py-16 text-center">
            <MessageSquareText
              className="h-9 w-9 text-zinc-500"
              strokeWidth={1.5}
            />
            <h2 className="mt-5 text-base font-semibold text-zinc-100">
              {QA_CARD_TEXT.emptyTitle}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-zinc-400">
              {QA_CARD_TEXT.emptyDetail}
            </p>
            <button
              type="button"
              onClick={onEditQuestion}
              className="mt-6 inline-flex h-9 items-center gap-2 rounded-md bg-zinc-100 px-4 text-xs font-semibold text-zinc-900 transition hover:bg-white"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              {QA_CARD_TEXT.emptyAction}
            </button>
          </div>
        </article>
      </div>
    );
  }

  const fixture = QA_CARD_FIXTURES[state];
  const stateMeta = QA_CARD_STATE_META[state];
  const StateIcon = stateMeta.icon;
  const isAwaiting = state === 'requesting' || state === 'streaming';

  return (
    <div data-qa-card-visual-prototype className="w-full">
      <style>{QA_CARD_PROTOTYPE_STYLES}</style>
      <article className="overflow-hidden rounded-2xl bg-zinc-900/78 ring-1 ring-white/10 shadow-[0_16px_30px_-24px_rgba(0,0,0,0.82)]">
        <div className="flex items-center justify-between gap-4 px-5 pb-1 pt-4">
          <div className="flex min-w-0 items-center gap-2">
            <MessageSquareText className="h-4 w-4 flex-none text-zinc-500" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
              {QA_CARD_TEXT.title}
            </p>
          </div>
          <div
            className={`flex items-center gap-1.5 text-xs ${stateMeta.toneClassName}`}
          >
            <StateIcon
              className={`h-3.5 w-3.5 ${isAwaiting ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{stateMeta.label}</span>
          </div>
        </div>

        <div className="qa-card-visual-content">
          <QuestionArea
            finalizedQuestion={fixture.question}
            onQuestionChange={() => undefined}
            onGenerateAnswer={() => undefined}
            onStopAnswer={() => undefined}
            isAwaiting={isAwaiting}
          />

          {state === 'partialFailure' ? (
            <QaCardNotice
              title={QA_CARD_TEXT.partialFailureTitle}
              detail={QA_CARD_TEXT.partialFailureDetail}
              icon={AlertTriangle}
              toneClassName="text-amber-300"
              action={
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex h-8 flex-none items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800/60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {QA_CARD_TEXT.retry}
                </button>
              }
            />
          ) : null}

          <QaAnswerBody
            state={state}
            answer={fixture.answer}
            streamState={fixture.streamState}
            tokenTelemetry={fixture.tokenTelemetry}
            onRetry={onRetry}
            onEditQuestion={onEditQuestion}
          />
        </div>
      </article>
    </div>
  );
}
