// 独立专注复习页恢复、保存和退出失败状态的 Storybook 验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import { CardGrowthDetail } from '../../growth/CardGrowthDetail';
import { cardGrowthBeforeRevealFixture } from '../../growth/__storybooks__/cardGrowthStateFixtures';
import { ReviewPracticePageShell } from '../ReviewPracticePageShell';
import { ReviewPracticePageState } from '../ReviewPracticePageState';

/** 专注页异常 Story 参数。 */
interface ReviewPracticePageStatesProps {
  /** 当前需要展示的会话恢复状态。 */
  state:
    | 'restoring'
    | 'saving'
    | 'save_failed'
    | 'session_unrecoverable'
    | 'stt_stop_failed';
  /** 视觉验收用主题偏好，不连接真实设置存储。 */
  themePreferences?: ThemePreferences;
}

const practiceCard = (
  <CardGrowthDetail
    model={cardGrowthBeforeRevealFixture}
    onAnswerChange={() => undefined}
    onAudioAction={() => undefined}
    onPausePractice={() => undefined}
    onRetryAttemptReview={() => undefined}
    onRetrySpeechAvailability={() => undefined}
    onRevealReference={() => undefined}
    onSelectAttempt={() => undefined}
    onSelectDevice={() => undefined}
    onSelectRating={() => undefined}
    onSetGenerateAiReview={() => undefined}
    onSubmitAndAdvance={() => undefined}
    onSubmitBufferedAudio={() => undefined}
    onToggleCapture={() => undefined}
    showSessionHeader={false}
  />
);

const buildStateContent = (
  /** 当前专注页状态。 */ state: ReviewPracticePageStatesProps['state']
): ReactNode => {
  if (state === 'restoring') {
    return (
      <ReviewPracticePageState
        description="正在读取锁定计划版本、稳定队列、当前卡片和未提交草稿。"
        detail="恢复完成前不会创建新的 Attempt。"
        status="restoring"
        title="正在恢复上次复习"
      />
    );
  }
  if (state === 'session_unrecoverable') {
    return (
      <ReviewPracticePageState
        actionLabel="返回复习总览"
        description="当前会话缺少可验证的计划版本或稳定队列，不能安全继续。"
        detail="已完成的回答、音频和复盘仍保留在卡片成长记录中。"
        onAction={() => undefined}
        status="session_unrecoverable"
        title="无法恢复本次专注复习"
      />
    );
  }

  const stateBanner =
    state === 'saving' ? (
      <ReviewPracticePageState
        description="正在停止语音捕获，并保存回答文字、音频和当前队列位置。"
        detail="保存成功后才会返回总览。"
        status="saving"
        title="正在保存本次草稿"
        variant="banner"
      />
    ) : state === 'save_failed' ? (
      <ReviewPracticePageState
        actionLabel="重新保存"
        description="仍停留在当前卡片，已有回答和音频没有丢失。"
        detail="保存成功前不会返回总览，也不会推进 FSRS。"
        onAction={() => undefined}
        status="save_failed"
        title="草稿保存未完成"
        variant="banner"
      />
    ) : (
      <ReviewPracticePageState
        actionLabel="重试停止并保存"
        description="语音捕获尚未安全停止，当前回答和音频证据仍在页面中保留。"
        detail="停止成功前不会离开本页，避免截断正在落盘的音频。"
        onAction={() => undefined}
        status="stt_stop_failed"
        title="语音捕获尚未安全停止"
        variant="banner"
      />
    );

  return (
    <div className="space-y-3">
      {stateBanner}
      {practiceCard}
    </div>
  );
};

/** 在已验收页面壳内原位展示恢复与保存状态。 */
const ReviewPracticePageStates = ({ state }: ReviewPracticePageStatesProps) => (
  <ReviewPracticePageShell
    currentCardNumber={3}
    isReturning={state === 'saving'}
    onReturnToOverview={() => undefined}
    planTitle="某B后端 · 系统设计强化"
    practiceModeLabel="正式复习 · 稳定队列"
    remainingMinutes={12}
    totalCardCount={5}
  >
    {buildStateContent(state)}
  </ReviewPracticePageShell>
);

const meta = {
  title: 'Renderer/ReviewPlan/PracticePage/ReviewPracticePageStates',
  component: ReviewPracticePageStates,
  args: { state: 'restoring' },
  parameters: { layout: 'fullscreen', backgrounds: { default: 'dark' } },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={
          context.args.themePreferences ?? {
            mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
            accent: 'mint',
          }
        }
        className="relative h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <div className="pointer-events-none absolute left-3 top-[18px] z-50 flex gap-2">
          <span className="h-3 w-3 rounded-full bg-red-400/90" />
          <span className="h-3 w-3 rounded-full bg-amber-300/90" />
          <span className="h-3 w-3 rounded-full bg-emerald-400/90" />
        </div>
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewPracticePageStates>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RestoringSession: Story = {};
export const SavingDraft: Story = { args: { state: 'saving' } };
export const SaveFailed: Story = { args: { state: 'save_failed' } };
export const SessionUnrecoverable: Story = {
  args: { state: 'session_unrecoverable' },
};
export const SttStopFailed: Story = { args: { state: 'stt_stop_failed' } };
