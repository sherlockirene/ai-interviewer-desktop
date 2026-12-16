import { AlertTriangle, Check } from 'lucide-react';
import type { SessionReviewProgressPhase } from 'renderer/application/types/InterviewReplayTypes';
import { REPLAY_REVIEW_TEXT } from './replayReviewText';

/** 阶段条展示状态。 */
export type SessionReviewStageState =
  | 'completed'
  | 'active'
  | 'pending'
  | 'error';

/** 单个整轮任务阶段的视觉定义。 */
interface SessionReviewStageDefinition {
  /** 领域阶段标识。 */
  id: SessionReviewProgressPhase;
  /** 低饱和阶段强调色。 */
  accentClassName: string;
  /** 低饱和阶段底部指示线。 */
  lineClassName: string;
}

export interface SessionReviewStageTrackProps {
  /** 当前执行或失败所在阶段。 */
  phase: SessionReviewProgressPhase;
  /** 整轮任务状态。 */
  status: 'generating' | 'ready' | 'error';
}

const STAGES: SessionReviewStageDefinition[] = [
  {
    id: 'transcribing_audio',
    accentClassName: 'text-[var(--ui-status-warning)]',
    lineClassName: 'bg-[var(--ui-status-warning-surface)]',
  },
  {
    id: 'reviewing_cards',
    accentClassName: 'text-[var(--ui-status-info)]',
    lineClassName: 'bg-[var(--ui-status-info-surface)]',
  },
  {
    id: 'generating_session',
    accentClassName: 'text-[var(--ui-status-success)]',
    lineClassName: 'bg-[var(--ui-status-success-surface)]',
  },
];

const resolveStageLabel = (
  /** 当前需要展示标题的领域阶段。 */ phase: SessionReviewProgressPhase
): string => {
  if (phase === 'transcribing_audio') {
    return REPLAY_REVIEW_TEXT.progress.transcribingStage;
  }
  if (phase === 'reviewing_cards') {
    return REPLAY_REVIEW_TEXT.progress.reviewingStage;
  }
  return REPLAY_REVIEW_TEXT.progress.generatingStage;
};

const resolveStageState = (
  /** 目标阶段序号。 */ stageIndex: number,
  /** 当前阶段序号。 */ activeIndex: number,
  /** 整轮任务状态。 */ status: SessionReviewStageTrackProps['status']
): SessionReviewStageState => {
  if (status === 'ready') return 'completed';
  if (stageIndex < activeIndex) return 'completed';
  if (stageIndex > activeIndex) return 'pending';
  return status === 'error' ? 'error' : 'active';
};

/** 始终展示完整流程，并在当前阶段提供克制的动态反馈。 */
export const SessionReviewStageTrack = ({
  phase,
  status,
}: SessionReviewStageTrackProps) => {
  const activeIndex = Math.max(
    0,
    STAGES.findIndex(stage => stage.id === phase)
  );

  return (
    <ol className="mt-6 flex h-12 overflow-hidden rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-base)]">
      {STAGES.map((stage, index) => {
        const stageState = resolveStageState(index, activeIndex, status);
        return (
          <li
            key={stage.id}
            data-session-review-stage={stage.id}
            data-state={stageState}
            className={`relative flex flex-1 items-center justify-center gap-2.5 text-xs font-medium ${
              index > 0 ? '-ml-2 pl-2' : ''
            } ${
              stageState === 'active' || stageState === 'error'
                ? 'z-30 bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)] ring-1 ring-inset ring-[var(--ui-border)]'
                : stageState === 'completed'
                  ? 'z-20 bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]'
                  : 'z-10 bg-[var(--ui-surface-card)] text-[var(--ui-text-subtle)]'
            }`}
            style={{
              clipPath:
                index === 0
                  ? 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%)'
                  : index === STAGES.length - 1
                    ? 'polygon(0 0, 100% 0, 100% 100%, 0 100%, 12px 50%)'
                    : 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 12px 50%)',
            }}
          >
            {stageState === 'completed' ? (
              <Check
                size={11}
                aria-hidden="true"
                className={stage.accentClassName}
              />
            ) : stageState === 'active' ? (
              <span
                data-session-review-stage-beats
                className={`flex items-end gap-0.5 ${stage.accentClassName}`}
                aria-hidden="true"
              >
                {[0, 1, 2].map(beat => (
                  <span
                    key={beat}
                    className="session-review-motion-beat size-1 rounded-full bg-current"
                    style={{ animationDelay: `${beat * 180}ms` }}
                  />
                ))}
              </span>
            ) : stageState === 'error' ? (
              <AlertTriangle
                size={11}
                aria-hidden="true"
                className="text-[var(--ui-status-error)]"
              />
            ) : (
              <span
                className={`size-1.5 rounded-full border border-current ${stage.accentClassName} opacity-30`}
                aria-hidden="true"
              />
            )}
            {resolveStageLabel(stage.id)}
            {stageState === 'active' || stageState === 'error' ? (
              <span
                className={`absolute inset-x-5 bottom-0 h-px ${
                  stageState === 'error'
                    ? 'bg-[var(--ui-status-error-surface)]'
                    : stage.lineClassName
                }`}
                aria-hidden="true"
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
};
