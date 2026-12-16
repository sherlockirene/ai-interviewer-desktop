// InterviewReplayMetaEditor renders editable session metadata.

import * as React from 'react';

import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { InterviewSession } from 'shared/interview-replay/types';

export interface InterviewReplayMetaText {
  header: {
    titleLabel: string;
    export: string;
    end: string;
  };
  form: {
    description: string;
    interviewer: string;
    tags: string;
    tagsHint: string;
    toggleLabel: string;
    expand: string;
    collapse: string;
  };
}

export interface InterviewReplayMetaEditorProps {
  session: InterviewSession;
  text: InterviewReplayMetaText;
  onExportSession?: () => void;
  onUpdateSession: (patch: {
    title?: string;
    description?: string;
    interviewer?: string;
    tags?: string[];
  }) => void;
}

const InterviewReplayMetaEditorComponent = ({
  session,
  text,
  onExportSession,
  onUpdateSession,
}: InterviewReplayMetaEditorProps) => {
  const [titleDraft, setTitleDraft] = React.useState('');
  const [descriptionDraft, setDescriptionDraft] = React.useState('');
  const [interviewerDraft, setInterviewerDraft] = React.useState('');
  const [tagsDraft, setTagsDraft] = React.useState('');
  const [isMetaExpanded, setIsMetaExpanded] = React.useState(false);

  React.useEffect(() => {
    setTitleDraft(session.title ?? '');
    setDescriptionDraft(session.description ?? '');
    setInterviewerDraft(session.interviewer ?? '');
    setTagsDraft(session.tags?.join(', ') ?? '');
  }, [session]);

  React.useEffect(() => {
    setIsMetaExpanded(false);
  }, [session.id]);

  const handleTitleBlur = () => {
    const next = titleDraft.trim();
    if (next && next !== session.title) {
      onUpdateSession({ title: next });
    }
  };

  const handleDescriptionBlur = () => {
    if (descriptionDraft !== session.description) {
      onUpdateSession({ description: descriptionDraft });
    }
  };

  const handleInterviewerBlur = () => {
    if (interviewerDraft !== session.interviewer) {
      onUpdateSession({ interviewer: interviewerDraft });
    }
  };

  const handleTagsBlur = () => {
    const tags = tagsDraft
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0);
    if (tags.join(',') !== session.tags.join(',')) {
      onUpdateSession({ tags });
    }
  };

  const handleMetaToggle = () => {
    setIsMetaExpanded(value => !value);
  };

  const handleExport = () => {
    onExportSession?.();
  };

  return (
    <>
      {/* Title bar with export and end interview buttons */}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <label className="sr-only" htmlFor="replay-title">
            {text.header.titleLabel}
          </label>
          <input
            id="replay-title"
            value={titleDraft}
            onChange={event => setTitleDraft(event.target.value)}
            onBlur={handleTitleBlur}
            className={[
              'ui-field-bare w-full rounded-xl px-3 py-2 text-base font-semibold',
              UI_SURFACE.textPrimary,
            ].join(' ')}
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={!onExportSession}
            className={[
              'rounded-lg px-3 py-2 text-xs font-medium transition',
              UI_SURFACE.textSecondary,
              'hover:bg-[var(--ui-neutral-hover)] hover:text-[color:var(--ui-text-primary)]',
              'disabled:opacity-50',
            ].join(' ')}
          >
            {text.header.export}
          </button>
        </div>
      </div>

      {/* Meta fields - description, interviewer, tags */}
      <div className={`@container rounded-xl ${UI_SURFACE.surface1}`}>
        <button
          type="button"
          onClick={handleMetaToggle}
          className={[
            'flex w-full items-center justify-between px-3 py-2',
            'text-left text-xs font-semibold uppercase tracking-wide',
            `${UI_SURFACE.textMuted} transition hover:text-[color:var(--ui-text-primary)]`,
          ].join(' ')}
          aria-expanded={isMetaExpanded}
          aria-label={text.form.toggleLabel}
        >
          <span className="select-text">{text.form.toggleLabel}</span>
          <span className="select-text">
            {isMetaExpanded ? text.form.collapse : text.form.expand}
          </span>
        </button>
        {isMetaExpanded ? (
          <div className="grid grid-cols-1 gap-3 px-3 pb-3 @min-[640px]:grid-cols-3">
            <div className={`rounded-xl p-3 ${UI_SURFACE.surface2}`}>
              <label
                className={[
                  `text-[length:var(--ui-font-size-11px)] uppercase tracking-wide ${UI_SURFACE.textMuted}`,
                ].join(' ')}
                htmlFor="replay-description"
              >
                {text.form.description}
              </label>
              <textarea
                id="replay-description"
                value={descriptionDraft}
                onChange={event => setDescriptionDraft(event.target.value)}
                onBlur={handleDescriptionBlur}
                rows={3}
                className={[
                  'ui-field mt-2 w-full resize-none rounded-xl px-3 py-2 text-sm',

                  UI_SURFACE.textPrimary,
                ].join(' ')}
              />
            </div>
            <div className={`rounded-xl p-3 ${UI_SURFACE.surface2}`}>
              <label
                className={[
                  `text-[length:var(--ui-font-size-11px)] uppercase tracking-wide ${UI_SURFACE.textMuted}`,
                ].join(' ')}
                htmlFor="replay-interviewer"
              >
                {text.form.interviewer}
              </label>
              <input
                id="replay-interviewer"
                value={interviewerDraft}
                onChange={event => setInterviewerDraft(event.target.value)}
                onBlur={handleInterviewerBlur}
                className={[
                  'ui-field mt-2 w-full rounded-xl px-3 py-2 text-sm',

                  UI_SURFACE.textPrimary,
                ].join(' ')}
              />
            </div>
            <div className={`rounded-xl p-3 ${UI_SURFACE.surface2}`}>
              <label
                className={[
                  `text-[length:var(--ui-font-size-11px)] uppercase tracking-wide ${UI_SURFACE.textMuted}`,
                ].join(' ')}
                htmlFor="replay-tags"
              >
                {text.form.tags}
              </label>
              <input
                id="replay-tags"
                value={tagsDraft}
                onChange={event => setTagsDraft(event.target.value)}
                onBlur={handleTagsBlur}
                placeholder={text.form.tagsHint}
                className={[
                  'ui-field mt-2 w-full rounded-xl px-3 py-2 text-sm',

                  UI_SURFACE.textPrimary,
                ].join(' ')}
              />
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
};

/** 中文：QA 流式更新不会改变会话元数据输入，跳过无关父级重渲染。 */
export const InterviewReplayMetaEditor = React.memo(
  InterviewReplayMetaEditorComponent
);
