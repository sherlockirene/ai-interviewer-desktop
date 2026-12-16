import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
// 中文：对比实际回答输入框与主回答分区的材质处理。
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import type { AnswerPayload } from 'renderer/features/interview/ui/answerArea/AnswerArea.types';
import { AnswerAreaResult } from 'renderer/features/interview/ui/answerArea/AnswerAreaResult';
import { CandidateAnswerEditor } from 'renderer/features/interview/ui/replayReview/CandidateAnswerEditor';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import './interviewAnswerMaterialPolish.css';

const candidateAnswer =
  '多机房要先做数据复制，再通过 DNS 或网关切流，平时定期演练。可以先切少量读流量，确认没问题再逐步扩大；故障时切到备用机房。';

const generatedAnswer: AnswerPayload = {
  summary:
    '从容灾目标、数据一致性、流量调度、灰度迁移和演练验证推进多机房建设。',
  keyPoints: [
    '明确 RTO 与 RPO。',
    '制定数据复制和冲突处理策略。',
    '通过灰度流量验证切换与回滚能力。',
  ],
  reasoning:
    '先按业务影响确定 RTO、RPO 和降级边界，再梳理状态数据与跨机房依赖。迁移从只读流量开始灰度，逐步验证容量、复制延迟和回切能力。',
  explanation:
    '先按业务影响确定 RTO、RPO 和降级边界，再梳理状态数据与跨机房依赖。迁移应从只读流量开始灰度，逐步验证容量、复制延迟和回切能力；切换策略需要防止双写冲突和脑裂，并通过定期演练验证，而不是只依赖架构图。',
  provider: { id: 'openai', displayName: 'OpenAI' },
  model: 'gpt-4.1',
  finalTokenUsage: { input: 1040, output: 590 },
};

type Version = 'before' | 'after';

interface AnswerMaterialPanelProps {
  version: Version;
}

function AnswerMaterialPanel({ version }: AnswerMaterialPanelProps) {
  const [isExplanationOpen, setIsExplanationOpen] = useState(true);
  const isAfter = version === 'after';

  return (
    <div
      className={`interview-answer-material-panel ${isAfter ? 'interview-answer-material-after' : 'interview-answer-material-before'}`}
      data-answer-material-version={version}
    >
      <header className="interview-answer-material-panel__label">
        <span>{isAfter ? '材质统一方案' : '当前样式'}</span>
      </header>

      <section className="interview-answer-material-card interview-answer-material-editor">
        <CandidateAnswerEditor
          cardId={`material-preview-${version}`}
          value={candidateAnswer}
          onSave={() => undefined}
        />
      </section>

      <article className="interview-answer-material-card interview-answer-material-qa">
        <header className="interview-answer-material-question">
          <div className="interview-answer-material-question__meta">
            <span>问题</span>
            <div className="interview-answer-material-question__actions">
              <button type="button">编辑</button>
              <button type="button">重新生成回答</button>
              <button type="button" aria-label="更多操作">
                •••
              </button>
            </div>
          </div>
          <p>
            如果核心推荐接口要从单机房演进到多机房容灾，你会如何制定迁移方案？
          </p>
        </header>
        <AnswerAreaResult
          answer={generatedAnswer}
          surfaceVariant="qa-card"
          isExplanationOpen={isExplanationOpen}
          onToggleExplanation={() => setIsExplanationOpen(current => !current)}
        />
      </article>
    </div>
  );
}

function InterviewAnswerMaterialPolish() {
  return (
    <I18nextProvider i18n={i18n}>
      <main className="interview-answer-material-story interview-answer-material-comparison">
        <AnswerMaterialPanel version="before" />
        <AnswerMaterialPanel version="after" />
      </main>
    </I18nextProvider>
  );
}

const meta = {
  title: 'Experimental/Interview Answer Material Polish',
  component: InterviewAnswerMaterialPolish,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'mint',
        }}
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof InterviewAnswerMaterialPolish>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：保留原始布局与交互，比较回答输入框和思考区分隔材质。 */
export const MaterialComparison: Story = {};
