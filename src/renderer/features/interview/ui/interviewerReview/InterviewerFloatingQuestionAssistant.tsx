// 面试官下一题浮动面板，展示持久化草稿并委托现有业务操作。
import {
  Check,
  ChevronDown,
  ChevronRight,
  GripVertical,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { NextQuestionDifficulty } from 'lib/ai/taskSpecs/nextQuestionContext';
import type { NextQuestionDraft } from 'renderer/application/domain/replay/interviewerReview/types';
import { useSettingsPageActive } from 'renderer/app/SettingsPageNavigationFrame';
import { useQuestionAssistantDrag } from './useQuestionAssistantDrag';
import './interviewerFloatingQuestionAssistant.css';

/** 浮动面板需要的草稿及操作。 */
export interface InterviewerFloatingQuestionAssistantProps {
  /** 当前题卡的持久化草稿。 */
  draft?: NextQuestionDraft;
  /** 按选择的方向重新生成。 */
  onRegenerate?: (
    intent: NextQuestionGenerationIntent,
    difficulty?: NextQuestionDifficulty
  ) => void;
  /** 确认当前草稿。 */
  onConfirm?: () => void;
  /** 草稿结构校验通过后才可确认。 */
  canConfirm?: boolean;
  /** 取消正在执行的出题请求。 */
  onCancel?: () => void;
}

const TEXT = {
  title: '下一题建议',
  follow: '继续追问',
  topic: '切换话题',
  aiFollow: '建议追问',
  aiTopic: '建议换题',
  regenerate: '重新生成',
  confirm: '确认下一题',
  confirmed: '已确认下一题',
  answer: '参考回答',
  details: '参考回答详情',
  generating: '正在生成下一题',
  preparing: '正在准备下一题',
  preparingDescription: '结合当前回答，整理合适的提问方向',
  error: '下一题生成失败',
  missing: '暂无可用的下一题',
  cancel: '取消生成',
  open: '展开出题助手',
  close: '收起出题助手',
  tooltip: '切换方向后，点击重新生成生效',
  difficulty: '面试难度',
  easy: '轻松',
  standard: '标准',
  challenge: '挑战',
  points: '要点',
  explanation: '解释',
  position: '出题助手位置',
  assistant: '出题助手',
};

/** 显示一个可拖动的真实草稿；生成时保留旧内容，确认交由领域服务。 */
export function InterviewerFloatingQuestionAssistant({
  draft,
  onRegenerate,
  onConfirm,
  onCancel,
  canConfirm = true,
}: InterviewerFloatingQuestionAssistantProps) {
  const drag = useQuestionAssistantDrag();
  const isSettings = useSettingsPageActive();
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [intent, setIntent] = useState<
    NextQuestionGenerationIntent | undefined
  >(draft?.nextQuestionIntent);
  const [difficulty, setDifficulty] =
    useState<NextQuestionDifficulty>('standard');
  const shown =
    draft?.status === 'ready' || draft?.status === 'confirmed'
      ? draft
      : draft?.previousDraft;
  useEffect(() => {
    setIntent(
      draft?.nextQuestionIntent ?? draft?.previousDraft?.nextQuestionIntent
    );
  }, [draft?.sourceCardId, draft?.draftId, draft?.updatedAt]);
  const suggested = shown?.origin === 'ai_recommendation';
  const isGenerating = draft?.status === 'generating';
  const isReady = draft?.status === 'ready' || draft?.status === 'confirmed';
  const style = drag.position
    ? {
        left: drag.position.x,
        top: drag.position.y,
        right: 'auto',
        bottom: 'auto',
      }
    : undefined;
  return (
    <div
      ref={drag.ref}
      className="question-assistant-position"
      hidden={isSettings}
      style={style}
      onMouseDown={drag.onMouseDown}
      aria-label={TEXT.position}
    >
      {!open ? (
        <div className="question-assistant-collapsed">
          <GripVertical size={16} />
          <span>{TEXT.assistant}</span>
          <button
            type="button"
            aria-label={TEXT.open}
            onClick={() => setOpen(true)}
          >
            <PanelRightOpen size={17} />
          </button>
        </div>
      ) : (
        <aside className="question-assistant" aria-label={TEXT.assistant}>
          <header className="question-assistant-header">
            <div>
              <GripVertical size={16} />
              <strong>{TEXT.title}</strong>
            </div>
            <div>
              <label className="question-assistant-difficulty">
                {TEXT.difficulty}{' '}
                <select
                  aria-label={TEXT.difficulty}
                  value={difficulty}
                  onChange={event =>
                    setDifficulty(event.target.value as NextQuestionDifficulty)
                  }
                >
                  <option value="easy">{TEXT.easy}</option>
                  <option value="standard">{TEXT.standard}</option>
                  <option value="challenge">{TEXT.challenge}</option>
                </select>
              </label>
              <button
                type="button"
                aria-label={TEXT.close}
                onClick={() => setOpen(false)}
              >
                <PanelRightClose size={17} />
              </button>
            </div>
          </header>
          <div className="question-assistant-body">
            {isGenerating && !shown ? (
              <div
                className="question-assistant-loading"
                role="status"
                aria-live="polite"
              >
                <div className="question-assistant-loading-heading">
                  <span
                    className="question-assistant-loading-spinner"
                    aria-hidden="true"
                  />
                  <div>
                    <strong>{TEXT.preparing}</strong>
                    <p>{TEXT.preparingDescription}</p>
                  </div>
                </div>
                <div className="question-assistant-skeleton" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                {onCancel && (
                  <button type="button" onClick={onCancel}>
                    {TEXT.cancel}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div
                  className="question-assistant-segments"
                  role="group"
                  aria-label="生成方向"
                  title={
                    intent !== shown?.nextQuestionIntent
                      ? TEXT.tooltip
                      : undefined
                  }
                >
                  {(['follow_up', 'change_topic'] as const).map(value => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={intent === value}
                      onClick={() => setIntent(value)}
                    >
                      {suggested && shown?.nextQuestionIntent === value ? (
                        <>
                          <i aria-hidden="true">AI</i>
                          {value === 'follow_up' ? TEXT.aiFollow : TEXT.aiTopic}
                        </>
                      ) : value === 'follow_up' ? (
                        TEXT.follow
                      ) : (
                        TEXT.topic
                      )}
                    </button>
                  ))}
                </div>
                {shown?.rationale && (
                  <p className="question-assistant-rationale">
                    {shown.rationale}
                  </p>
                )}
                {shown?.questionText ? (
                  <>
                    <p className="question-assistant-question">
                      {shown.questionText}
                    </p>
                    <div
                      className="question-assistant-tags"
                      aria-label="考察重点"
                    >
                      {shown.evaluationFocus?.map(item => (
                        <span key={item}>{item}</span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="question-assistant-rationale">{TEXT.missing}</p>
                )}
                {shown?.referenceAnswer && (
                  <div className="question-assistant-answer">
                    <span>{TEXT.answer}</span>
                    <p>{shown.referenceAnswer.summary}</p>
                    <button
                      type="button"
                      onClick={() => setExpanded(!expanded)}
                      aria-expanded={expanded}
                    >
                      {expanded ? (
                        <ChevronDown size={14} />
                      ) : (
                        <ChevronRight size={14} />
                      )}
                      {TEXT.details}
                    </button>
                    {expanded && (
                      <div>
                        <strong>{TEXT.points}</strong>
                        <ul>
                          {shown.referenceAnswer.keyPoints.map(item => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                        <strong>{TEXT.explanation}</strong>
                        <p>{shown.referenceAnswer.explanation}</p>
                      </div>
                    )}
                  </div>
                )}
                {isGenerating && (
                  <p role="status" className="question-assistant-status">
                    {TEXT.generating}
                  </p>
                )}
                {draft?.status === 'error' && (
                  <p role="alert" className="question-assistant-error">
                    {draft.error?.message ?? TEXT.error}
                  </p>
                )}
                <div className="question-assistant-actions">
                  {isGenerating ? (
                    <button type="button" onClick={onCancel}>
                      {TEXT.cancel}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        !intent ||
                        !onRegenerate ||
                        (draft?.status === 'error' && !draft.error?.retryable)
                      }
                      onClick={() =>
                        intent && onRegenerate?.(intent, difficulty)
                      }
                    >
                      <RefreshCw size={15} />
                      {TEXT.regenerate}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!isReady || !onConfirm || !canConfirm}
                    onClick={onConfirm}
                  >
                    <Check size={15} />
                    {draft?.status === 'confirmed'
                      ? TEXT.confirmed
                      : TEXT.confirm}
                  </button>
                </div>
              </>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
