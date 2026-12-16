// Practice 揭晓态与卡片成长瀑布流共用的单次 Attempt 展示边界。
import type { ReactNode } from 'react';
import type { BoundAudioTranscriptionState } from 'renderer/application/domain/replay/audioBindings';
import { CandidateAnswerEditor } from 'renderer/features/interview/ui/replayReview/CandidateAnswerEditor';
import type { CardAudioBindingPlaybackState } from 'renderer/features/interview/ui/replayReview/CardAudioBindingsSummary';
import type { PracticeAttemptDisplayModel } from '../../model/reviewPlanDisplayModels';
import type { PracticeAudioAction } from '../../model/reviewPlanDisplayModels';
import { PracticeAttemptDetails } from './PracticeAttemptDetails';
import { PracticeAudioEvidence } from './PracticeAudioEvidence';

/** 单次 Attempt 复盘展示项参数。 */
export interface PracticeAttemptReviewItemProps {
  /** 当前 Attempt 所属的原子卡片标识。 */
  cardId: string;
  /** 当前需要完整展示的真实 Attempt。 */
  attempt: PracticeAttemptDisplayModel;
  /** 可插入回答与复盘之间的原卡参考答案；成长页只在瀑布流外展示一次。 */
  referenceContent?: ReactNode;
  /** 每段音频的生产播放状态。 */
  audioPlaybackStateBySegmentId?: Record<string, CardAudioBindingPlaybackState>;
  /** 实时 STT 生命周期；运行时文件转写不可用。 */
  sttStatus?: 'idle' | 'starting' | 'listening' | 'stopping';
  /** 当前复习音频转写任务。 */
  audioTranscriptionState?: BoundAudioTranscriptionState;
  /** 用户对 Attempt 音频执行生产级操作。 */
  onAudioAction: (action: PracticeAudioAction) => void;
  /** 用户为缺失或失败的单卡复盘重新发起生成。 */
  onRetryReview: (attemptId: string) => void;
  /** 用户取消当前 Attempt 正在进行的单卡复盘。 */
  onCancelReview?: (attemptId: string) => void;
  /** 保存当前 Attempt 的最新回答；历史 Attempt 不会触发。 */
  onAnswerChange: (attemptId: string, text: string) => void;
  /** 输入时立即同步当前 Attempt 的内存草稿。 */
  onAnswerDraftChange?: (attemptId: string, text: string) => void;
}

/** 作为 Practice 与成长详情共享的 Attempt 复盘展示边界。 */
export const PracticeAttemptReviewItem = ({
  cardId,
  attempt,
  referenceContent,
  audioPlaybackStateBySegmentId,
  sttStatus = 'idle',
  audioTranscriptionState,
  onAudioAction,
  onRetryReview,
  onCancelReview,
  onAnswerChange,
  onAnswerDraftChange,
}: PracticeAttemptReviewItemProps) => (
  <div className="space-y-3" data-practice-attempt-review-item={attempt.id}>
    <CandidateAnswerEditor
      audioEvidence={
        <PracticeAudioEvidence
          bindings={attempt.audioBindings}
          onAudioAction={onAudioAction}
          owner={{ kind: 'practice-attempt', attemptId: attempt.id, cardId }}
          playbackStateBySegmentId={audioPlaybackStateBySegmentId}
          slot="candidateAnswerSource"
          sttStatus={sttStatus}
          transcriptionState={audioTranscriptionState}
        />
      }
      cardId={attempt.id}
      onSave={(_attemptId, text) => onAnswerChange(attempt.id, text)}
      onDraftChange={(_attemptId, text) =>
        onAnswerDraftChange?.(attempt.id, text)
      }
      readOnly={!attempt.isCurrent}
      value={attempt.answerText}
    />
    {referenceContent}
    <PracticeAttemptDetails
      allowReviewRegeneration={attempt.isCurrent}
      attempt={attempt}
      onCancelReview={onCancelReview}
      onRetryReview={onRetryReview}
    />
  </div>
);
