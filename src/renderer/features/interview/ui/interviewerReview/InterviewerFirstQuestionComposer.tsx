// 面试官空会话首题生成表单，仅维护用户尚未提交的方向草稿。

import * as React from 'react';
import type { InterviewerFirstQuestionStatus } from 'renderer/application/types/InterviewReplayTypes';

/** 首题生成表单的本地化文案。 */
export type InterviewerFirstQuestionComposerText = {
  /** 表单标题。 */
  title: string;
  /** 上下文使用规则说明。 */
  contextHint: string;
  /** 自由方向输入标签。 */
  directionLabel: string;
  /** 自由方向输入占位提示。 */
  directionPlaceholder: string;
  /** 空闲状态的生成按钮文案。 */
  generate: string;
  /** AI 请求进行中的按钮文案。 */
  generating: string;
  /** 错误信息前缀。 */
  errorPrefix: string;
};

/** 首题生成表单属性；业务状态全部由 ViewState 映射后传入。 */
export interface InterviewerFirstQuestionComposerProps {
  /** 当前首题生成状态。 */
  status: InterviewerFirstQuestionStatus;
  /** 应用层返回的脱敏错误信息。 */
  errorMessage?: string;
  /** 已完成本地化的可见文案。 */
  text: InterviewerFirstQuestionComposerText;
  /** 提交用户自由方向；空字符串表示不指定方向。 */
  onGenerate: (direction: string) => void;
}

/** 渲染自由方向输入及首题生成状态。 */
export const InterviewerFirstQuestionComposer = ({
  status,
  errorMessage,
  text,
  onGenerate,
}: InterviewerFirstQuestionComposerProps) => {
  const [direction, setDirection] = React.useState('');
  const isGenerating = status === 'generating';
  const hintId = React.useId();
  const errorId = React.useId();

  const submit = () => {
    if (!isGenerating) {
      onGenerate(direction.trim());
    }
  };

  return (
    <section
      data-first-question-composer
      className={[
        'mx-auto w-full max-w-[680px] rounded-lg border px-8 py-8',
        'border-[var(--ui-border)] bg-[var(--ui-surface-card)] shadow-sm shadow-[var(--ui-panel-shadow)]',
        'sm:px-10 sm:py-9',
      ].join(' ')}
    >
      <header>
        <h2 className="select-text text-xl font-semibold tracking-tight text-[var(--ui-text-primary)]">
          {text.title}
        </h2>
        <p
          id={hintId}
          className="mt-2 max-w-lg select-text text-sm leading-6 text-[var(--ui-text-subtle)]"
        >
          {text.contextHint}
        </p>
      </header>
      <label className="mt-7 block text-xs font-medium text-[var(--ui-text-primary)]">
        <span className="select-text">{text.directionLabel}</span>
        <textarea
          data-first-question-direction
          value={direction}
          maxLength={500}
          disabled={isGenerating}
          aria-describedby={
            status === 'error' && errorMessage ? `${hintId} ${errorId}` : hintId
          }
          placeholder={text.directionPlaceholder}
          onChange={event => setDirection(event.target.value)}
          className={[
            'ui-field mt-2.5 h-28 w-full resize-none px-4 py-3 text-sm leading-6',
            'disabled:cursor-wait disabled:opacity-60',
          ].join(' ')}
        />
      </label>
      {status === 'error' && errorMessage ? (
        <p
          id={errorId}
          className="mt-3 rounded-md bg-[var(--ui-status-error-surface)] px-2.5 py-2 text-xs leading-5 text-[var(--ui-status-error)]"
          role="alert"
        >
          {text.errorPrefix}: {errorMessage}
        </p>
      ) : null}
      <footer className="mt-4 flex justify-end">
        <button
          type="button"
          data-first-question-generate
          disabled={isGenerating}
          onClick={submit}
          className={[
            'rounded-md bg-[var(--ui-action)] px-3.5 py-1.5 text-xs font-semibold',
            'text-[var(--ui-action-foreground)] shadow-[var(--ui-panel-shadow)]',
            'hover:bg-[var(--ui-action-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]',
            'disabled:cursor-wait disabled:opacity-60',
          ].join(' ')}
        >
          {isGenerating ? text.generating : text.generate}
        </button>
      </footer>
    </section>
  );
};
