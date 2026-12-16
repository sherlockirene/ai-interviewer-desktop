// 中文：完整复习页中的行内实时转写视觉实验，不连接真实 STT 服务。
import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
import { useEffect, useState } from 'react';
import { QuestionArea } from 'renderer/features/interview/ui/QuestionArea/QuestionArea';
import { CardViewport } from 'renderer/features/interview/ui/interviewOverlay/CardViewport';
import type { PracticeSpeechDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { PracticeRevealControls } from 'renderer/features/reviewPlan/ui/practice/PracticeRevealControls';
import { PracticeSpeechControls } from 'renderer/features/reviewPlan/ui/practice/PracticeSpeechControls';
import { ReviewPracticePageShell } from 'renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import './reviewPracticeBeforeReveal.css';
import './inlineDictationInAnswer.css';

type DictationStage = 'partial' | 'final';

const COPY = {
  answer: '你的回答',
  answerBody: '回答正文',
  answerIntro: '我会先确认消费组、分区分配和积压增长趋势，再检查慢处理与重试。',
  answerPrefix: '删除重复消息可以依赖业务幂等键；发生积压时，先定位瓶颈，',
  autoSave: '编辑后自动保存',
  planTitle: '强化证据表达',
  question: 'Kafka 消费者重复消费和消息积压同时发生时，你会如何定位并治理？',
  sentenceEnd: '。',
  timelineLabel: '回答历史',
  timelinePositionLabel: '当前回答',
  timelinePreviewLabel: '回答记录',
  transcript: '消费者按业务主键幂等重试，再通过 binlog 对账兜底',
  viewportLabel: '复习练习题目',
  mode: '正式复习',
} as const;

const PARTIAL_TRANSCRIPTS = [
  '消费者按业务主键',
  '消费者按业务主键幂等重试',
  '消费者按业务主键幂等重试，再通过 binlog 对账',
] as const;

const FOLLOWING_PARTIAL_TRANSCRIPTS = [
  '如果出现 rebalance',
  '如果出现 rebalance，先检查消费组状态',
  '如果出现 rebalance，先检查消费组状态和处理耗时',
] as const;

interface InlineDictationPreviewProps {
  /** 初始展示临时识别或已自动并入正文的状态。 */
  initialStage: DictationStage;
  /** 自动模拟 partial 修订、自动定稿和后续语音草稿。 */
  autoDemo?: boolean;
}

function InlineDictationPreview({
  initialStage,
  autoDemo = false,
}: InlineDictationPreviewProps) {
  const [stage, setStage] = useState(initialStage);
  const [partialTranscript, setPartialTranscript] = useState<string>(
    initialStage === 'partial' ? PARTIAL_TRANSCRIPTS[0] : COPY.transcript
  );
  const [committedTranscripts, setCommittedTranscripts] = useState<string[]>(
    initialStage === 'final' ? [COPY.transcript] : []
  );
  const isCapturing = stage === 'partial';
  const speech: PracticeSpeechDisplayModel = {
    availability: 'available',
    captureStatus: isCapturing ? 'capturing' : 'stopped',
    devices: [{ id: 'built-in', label: '内置麦克风', selected: true }],
    mode: 'continuous_session',
    partialTranscript: isCapturing ? partialTranscript : undefined,
    recognitionStatus: 'idle',
  };

  useEffect(() => {
    if (!autoDemo || !isCapturing) return;

    let revisionIndex = 0;
    let followingRevisionIndex = 0;
    let timer: number | undefined;
    const showFollowingRevision = () => {
      timer = window.setTimeout(() => {
        followingRevisionIndex += 1;
        if (followingRevisionIndex < FOLLOWING_PARTIAL_TRANSCRIPTS.length) {
          setPartialTranscript(
            FOLLOWING_PARTIAL_TRANSCRIPTS[followingRevisionIndex]
          );
          showFollowingRevision();
        }
      }, 1700);
    };
    const showNextRevision = () => {
      timer = window.setTimeout(() => {
        revisionIndex += 1;
        if (revisionIndex < PARTIAL_TRANSCRIPTS.length) {
          setPartialTranscript(PARTIAL_TRANSCRIPTS[revisionIndex]);
          showNextRevision();
          return;
        }

        setCommittedTranscripts(current => [...current, COPY.transcript]);
        setPartialTranscript(FOLLOWING_PARTIAL_TRANSCRIPTS[0]);
        showFollowingRevision();
      }, 1700);
    };

    showNextRevision();
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [autoDemo, isCapturing]);

  const toggleCapture = () => {
    if (isCapturing) {
      if (partialTranscript.trim()) {
        setCommittedTranscripts(current => [...current, partialTranscript]);
      }
      setPartialTranscript('');
      setStage('final');
      return;
    }

    setPartialTranscript(PARTIAL_TRANSCRIPTS[0]);
    setStage('partial');
  };

  return (
    <div
      className="review-practice-before-reveal inline-dictation-page"
      data-review-practice-before-reveal
    >
      <div
        aria-hidden="true"
        className="inline-dictation-page__window-controls"
      >
        <span />
        <span />
        <span />
      </div>
      <ReviewPracticePageShell
        currentCardNumber={2}
        isReturning={false}
        onReturnToOverview={() => undefined}
        planTitle={COPY.planTitle}
        practiceLayout="question-first"
        practiceModeLabel={COPY.mode}
        remainingMinutes={12}
        totalCardCount={4}
      >
        <CardViewport
          activeCardIndex={0}
          cardCount={1}
          contentScrollMode="page"
          isSingleCard
          onSelectCardIndex={() => undefined}
          showTimeline={false}
          timelineItems={[]}
          timelineLabel={COPY.timelineLabel}
          timelinePositionLabel={COPY.timelinePositionLabel}
          timelinePreviewLabel={COPY.timelinePreviewLabel}
          totalCount={1}
          viewportLabel={COPY.viewportLabel}
          surfaceVariant="qa-card"
        >
          <section
            className="inline-dictation-card"
            data-practice-card="inline-dictation-preview"
          >
            <QuestionArea
              finalizedQuestion={COPY.question}
              interactionMode="readonly"
              onGenerateAnswer={() => undefined}
              surfaceVariant="qa-card"
            />

            <section
              aria-label={COPY.answer}
              className="inline-dictation-answer"
              data-candidate-answer-editor
            >
              <div className="inline-dictation-answer__heading">
                <h3>{COPY.answer}</h3>
                <span>{COPY.autoSave}</span>
              </div>

              <div className="inline-dictation-answer__controls">
                <PracticeSpeechControls
                  onAutoSubmitBufferedAudio={() => undefined}
                  onClearBufferedAudio={() => undefined}
                  onPreviewBufferedAudio={() => undefined}
                  onRetryAvailability={() => undefined}
                  onSelectDevice={() => undefined}
                  onSubmitBufferedAudio={() => undefined}
                  onToggleCapture={toggleCapture}
                  speech={speech}
                />
              </div>

              <div className="inline-dictation-answer__surface">
                <div
                  aria-label={COPY.answerBody}
                  aria-multiline="true"
                  className="inline-dictation-answer__text"
                  contentEditable
                  data-inline-dictation-input
                  suppressContentEditableWarning
                  spellCheck={false}
                >
                  <p>{COPY.answerIntro}</p>
                  <p>
                    {COPY.answerPrefix}
                    {committedTranscripts.map((transcript, index) => (
                      <span key={`${index}-${transcript}`}>
                        {transcript}
                        {COPY.sentenceEnd}
                      </span>
                    ))}
                    {isCapturing ? (
                      <>
                        <span
                          className="inline-dictation-answer__provisional"
                          data-provisional-transcript
                        >
                          {partialTranscript}
                        </span>
                        <span
                          aria-hidden="true"
                          className="inline-dictation-answer__caret"
                        />
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
            </section>

            <PracticeRevealControls
              canGenerateAiReview
              generateAiReview
              onReveal={() => undefined}
              onSetGenerateAiReview={() => undefined}
            />
          </section>
        </CardViewport>
      </ReviewPracticePageShell>
    </div>
  );
}

const meta = {
  title: 'Experimental/复习练习/行内语音草稿',
  parameters: {
    layout: 'fullscreen',
    viewport: {
      options: {
        reviewDesktop: {
          name: 'Desktop App · 1600 × 900',
          styles: { width: '1600px', height: '900px' },
          type: 'desktop',
        },
      },
    },
  },
  loaders: [
    async () => {
      await i18n.changeLanguage('zh-CN');
      return {};
    },
  ],
  globals: { viewport: { value: 'reviewDesktop', isRotated: false } },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent:
            context.globals.accent === 'blue' ||
            context.globals.accent === 'violet'
              ? context.globals.accent
              : 'mint',
        }}
        className="relative h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const LiveDraftAtCaret: Story = {
  name: '完整复习页面 · 临时稿位于输入光标处',
  render: () => <InlineDictationPreview autoDemo initialStage="partial" />,
};

export const FinalTranscriptInBody: Story = {
  name: '完整复习页面 · 停止后自动并入正文',
  render: () => <InlineDictationPreview initialStage="final" />,
};
