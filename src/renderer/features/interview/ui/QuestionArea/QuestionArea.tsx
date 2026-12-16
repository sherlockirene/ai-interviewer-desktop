import { createI18nTextProxy } from 'i18n/proxyText';
import { FilePenLine, RotateCcw } from 'lucide-react';
import * as React from 'react';
import { useShortcutActionWiring } from 'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { InterviewSurfaceVariant } from '../interviewSurface';

export interface QuestionAreaProps {
  finalizedQuestion: string | null;
  onQuestionChange?: (value: string) => void;
  onGenerateAnswer: (question: string) => void;
  onStopAnswer?: () => void;
  isAwaiting?: boolean;
  defaultEditMode?: boolean;
  viewMode?: 'standard' | 'teleprompter' | 'focus';
  cardActions?: React.ReactNode;
  /** 问题文本上方的可选辅助内容，例如问题来源音频证据。 */
  audioEvidence?: React.ReactNode;
  /** 问题区交互能力；只读模式供 Practice 等组合场景复用纯展示。 */
  interactionMode?: 'interview' | 'readonly';
  /** 中文：问题区所属的视觉表面；QA 卡片内不创建嵌套卡片。 */
  surfaceVariant?: InterviewSurfaceVariant;
}

const QUESTION_AREA_TEXT_FALLBACK = {
  heading: 'Question',
  action: 'Regenerate Answer',
  stop: 'Stop',
  edit: 'Edit',
  done: 'Done',
  helper: 'Double-click to edit question.',
  aria: {
    questionInput: 'Editable question text',
    questionBubble: 'Interview question',
  },
  placeholder: {
    idle: 'Type or paste the question here.',
  },
};

const TEXT = createI18nTextProxy(
  'interview',
  'questionArea',
  QUESTION_AREA_TEXT_FALLBACK
);

export function QuestionArea({
  finalizedQuestion,
  onQuestionChange,
  onGenerateAnswer,
  onStopAnswer,
  isAwaiting = false,
  defaultEditMode = false,
  viewMode = 'standard',
  cardActions,
  audioEvidence,
  interactionMode = 'interview',
  surfaceVariant = 'default',
}: QuestionAreaProps) {
  const isQaCard = surfaceVariant === 'qa-card';
  const isReadOnly = interactionMode === 'readonly';
  const initialQuestion = finalizedQuestion ?? '';
  const [draftQuestion, setDraftQuestion] = React.useState(initialQuestion);
  const [isEditing, setIsEditing] = React.useState(
    !isReadOnly && (defaultEditMode || !initialQuestion.trim())
  );
  const [isPreviewExpanded, setIsPreviewExpanded] = React.useState(false);
  React.useEffect(() => {
    setDraftQuestion(finalizedQuestion ?? '');
  }, [finalizedQuestion]);
  React.useEffect(() => {
    if (isReadOnly) {
      setIsEditing(false);
    } else if (defaultEditMode) {
      setIsEditing(true);
    }
  }, [defaultEditMode, isReadOnly]);
  const trimmedDraft = draftQuestion.trim();
  const hasDraft = Boolean(trimmedDraft);
  const shouldClampPreview = !isEditing && !isPreviewExpanded;
  const placeholder = TEXT.placeholder.idle;

  React.useEffect(() => {
    setIsPreviewExpanded(false);
  }, [trimmedDraft, isEditing]);

  const handleQuestionChange = (
    event: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    const nextValue = event.target.value;
    setDraftQuestion(nextValue);
    onQuestionChange?.(nextValue);
  };

  const handleGenerate = () => {
    if (!hasDraft) {
      return;
    }
    onGenerateAnswer(trimmedDraft);
  };

  useShortcutActionWiring({
    onAiRegenerate: isReadOnly ? undefined : handleGenerate,
  });

  const showRegenerate = !isReadOnly && !isAwaiting;

  React.useEffect(() => {
    if (isReadOnly) return;
    window.App.shortcut.setContext({ hasLastAnswer: showRegenerate });
    console.debug(
      `[shortcut:context] hasLastAnswer: ${showRegenerate} source=regenerate-button`
    );
  }, [isReadOnly, showRegenerate]);

  React.useEffect(() => {
    if (isReadOnly) return;
    return () => {
      window.App.shortcut.setContext({ hasLastAnswer: false });
    };
  }, [isReadOnly]);

  const isCompactMode = viewMode === 'teleprompter' || viewMode === 'focus';

  return (
    <section
      data-question-area-surface={surfaceVariant}
      className={[
        isQaCard ? 'px-5 pb-4 pt-3' : 'rounded-xl px-2.5',
        isQaCard ? '' : UI_SURFACE.surface1,
      ].join(' ')}
    >
      {/* Header row: Title + Actions merged in one line */}
      <div className="flex items-center justify-between gap-2">
        <h2
          className={`text-[length:var(--ui-font-size-10px)] font-semibold uppercase tracking-[0.14em] ${UI_SURFACE.textSubtle}`}
        >
          {TEXT.heading}
        </h2>
        <div className="flex items-center gap-1">
          {/* Edit button */}
          {!isReadOnly ? (
            <button
              type="button"
              onClick={() => setIsEditing(current => !current)}
              className={[
                'inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs font-medium transition',
                UI_SURFACE.textSecondary,
                'hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
                isCompactMode && 'px-1.5',
              ].join(' ')}
              title={isEditing ? TEXT.done : TEXT.edit}
            >
              <FilePenLine className="h-3.5 w-3.5" />
              {!isCompactMode && (isEditing ? TEXT.done : TEXT.edit)}
            </button>
          ) : null}
          {/* Regenerate button - hidden when awaiting, replaced by stop button */}
          {showRegenerate ? (
            <button
              type="button"
              data-testid="regenerate-answer-button"
              onClick={handleGenerate}
              disabled={!hasDraft}
              aria-disabled={!hasDraft}
              className={[
                'inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs font-medium transition',
                UI_SURFACE.textSecondary,
                'hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
                'disabled:cursor-not-allowed disabled:opacity-50',
                isCompactMode && 'px-1.5',
              ].join(' ')}
              title={TEXT.action}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {!isCompactMode && TEXT.action}
            </button>
          ) : !isReadOnly ? (
            /* Stop button - shown only when awaiting */
            <button
              type="button"
              onClick={() => onStopAnswer?.()}
              aria-label={TEXT.stop}
              title={TEXT.stop}
              className={[
                'inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs font-medium transition',
                UI_SURFACE.textSecondary,
                'hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
                isCompactMode && 'px-1.5',
              ].join(' ')}
            >
              <span
                data-testid="question-area-stop-glyph"
                className="inline-block h-2.5 w-2.5 rounded-[2px] bg-current"
                aria-hidden="true"
              />
              {!isCompactMode && TEXT.stop}
            </button>
          ) : null}
          {cardActions}
        </div>
      </div>
      {/* Question content - tighter spacing */}
      <div
        data-question-area-content
        className={`group/question mt-1.5 select-text text-sm ${UI_SURFACE.textPrimary}`}
      >
        {isEditing ? (
          <textarea
            value={draftQuestion}
            onChange={handleQuestionChange}
            placeholder={placeholder}
            rows={4}
            className={[
              'w-full resize-none rounded-xl px-3 py-2',
              'text-sm leading-relaxed font-medium',
              UI_SURFACE.surface2,
              UI_SURFACE.textPrimary,
              'placeholder:text-[var(--ui-text-subtle)] focus:outline-none',
              'focus:ring-2 focus:ring-[var(--ui-action)]',
            ].join(' ')}
            aria-label={TEXT.aria.questionInput}
          />
        ) : (
          <button
            type="button"
            className={[
              'relative w-full overflow-hidden px-2.5 py-2.5 text-left',
              isQaCard ? 'px-0' : ['rounded-xl', UI_SURFACE.surface2].join(' '),
              'text-sm leading-relaxed',
              'cursor-pointer',
            ].join(' ')}
            aria-label={TEXT.aria.questionBubble}
            aria-expanded={isPreviewExpanded}
            onClick={() => setIsPreviewExpanded(true)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setIsPreviewExpanded(true);
              }
            }}
            onDoubleClick={() => {
              if (!isReadOnly) setIsEditing(true);
            }}
          >
            <p
              data-testid="question-preview-text"
              style={
                shouldClampPreview
                  ? {
                      display: '-webkit-box',
                      WebkitBoxOrient: 'vertical',
                      WebkitLineClamp: 3,
                      overflow: 'hidden',
                    }
                  : undefined
              }
            >
              {trimmedDraft || placeholder}
            </p>
          </button>
        )}
        {!isReadOnly ? (
          <div className="mt-2 flex items-center justify-start">
            <p
              className={`text-[length:var(--ui-font-size-11px)] ${UI_SURFACE.textSubtle} ${isEditing ? '' : 'opacity-60 transition-opacity group-hover/question:opacity-100'}`}
            >
              {TEXT.helper}
            </p>
          </div>
        ) : null}
      </div>
      {audioEvidence ? (
        <div data-testid="question-area-audio-evidence" className="mt-3">
          {audioEvidence}
        </div>
      ) : null}
    </section>
  );
}
