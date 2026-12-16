// 问题标题栏的紧凑语音操作；仅维护弹层和焦点等展示状态。
import { createI18nTextProxy } from 'i18n/proxyText';
import {
  LoaderCircle,
  MoreHorizontal,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReviewQuestionSpeechViewState } from '../hooks/useReviewQuestionSpeech';

const TEXT = createI18nTextProxy('common', 'reviewQuestionSpeech', {
  automatic: '自动朗读题目',
  automaticShort: '自动朗读',
  replay: '重播',
  replayLabel: '朗读 / 重播题目',
  stop: '停止',
  stopLabel: '停止朗读',
  preparing: '正在生成题目语音，可停止',
  playing: '正在朗读题目',
  retry: '重试',
  retryLabel: '重试朗读题目',
  error: '朗读失败',
  blocked: '录音中，请停止录音后再朗读。',
  more: '更多朗读选项',
  regenerate: '重新生成题目语音',
  regenerateHint: '使用当前模型和音色替换已保存语音；生成失败时保留原语音。',
  hint: '题目语音随卡片保存，更换模型或音色不会自动替换。',
  selectedVoiceHint: '题目语音随卡片保存，更换模型或音色后会生成新语音。',
});
const BUTTON =
  'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-xs text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-action)] disabled:opacity-50';
export interface ReviewQuestionSpeechControlsProps {
  state: ReviewQuestionSpeechViewState;
  /** 模拟面试读取当前模型音色，复习默认保留原语音。 */
  followSelectedVoice?: boolean;
}
/** 常用操作原位切换；持久化规则和低频重建只在更多选项中展示。 */
export function ReviewQuestionSpeechControls({
  state,
  followSelectedVoice = false,
}: ReviewQuestionSpeechControlsProps) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const busy = state.status === 'synthesizing' || state.status === 'playing';
  const failed = state.status === 'error' && !state.blocked;
  const label = busy
    ? TEXT.stopLabel
    : failed
      ? TEXT.retryLabel
      : TEXT.replayLabel;
  useEffect(() => {
    if (!open) return;
    action.current?.focus();
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        setOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);
  return (
    <div
      className="flex shrink-0 items-center gap-1"
      data-review-question-speech
      data-question-speech={state.status}
    >
      <button
        type="button"
        role="switch"
        aria-label={TEXT.automatic}
        aria-checked={state.autoReadEnabled}
        className={BUTTON}
        onClick={() => state.onAutoReadChange(!state.autoReadEnabled)}
      >
        <span>{TEXT.automaticShort}</span>
        <span
          aria-hidden="true"
          className="relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors"
          style={{
            backgroundColor: state.autoReadEnabled
              ? 'var(--ui-action)'
              : 'var(--ui-control-track)',
          }}
        >
          <span
            className="absolute left-0.5 top-0.5 h-3 w-3 rounded-full bg-[var(--ui-control-thumb)] transition-transform"
            style={{
              transform: state.autoReadEnabled
                ? 'translateX(12px)'
                : 'translateX(0)',
            }}
          />
        </span>
      </button>
      <button
        type="button"
        className={BUTTON}
        aria-label={label}
        title={
          state.blocked
            ? TEXT.blocked
            : state.status === 'synthesizing'
              ? TEXT.preparing
              : busy
                ? TEXT.playing
                : label
        }
        disabled={!busy && !state.canPlay}
        onClick={() => {
          if (busy) state.onStop();
          else void state.onPlay();
        }}
      >
        {state.status === 'synthesizing' ? (
          <LoaderCircle
            size={13}
            className="animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        ) : busy ? (
          <Square size={12} aria-hidden="true" />
        ) : (
          <Volume2 size={13} aria-hidden="true" />
        )}
        <span>{busy ? TEXT.stop : failed ? TEXT.retry : TEXT.replay}</span>
      </button>
      <div
        ref={container}
        className="relative flex items-center"
        onBlur={event => {
          if (
            event.relatedTarget instanceof Node &&
            !event.currentTarget.contains(event.relatedTarget)
          )
            setOpen(false);
        }}
      >
        <button
          ref={trigger}
          type="button"
          className={`${BUTTON} w-8 px-0`}
          aria-label={TEXT.more}
          title={TEXT.more}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={() => setOpen(value => !value)}
        >
          <MoreHorizontal size={15} aria-hidden="true" />
        </button>
        {open ? (
          <dialog
            open
            id={menuId}
            aria-label={TEXT.more}
            className="absolute left-auto right-0 top-full z-30 m-0 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-popover)] p-1 text-xs text-[var(--ui-text-primary)] shadow-[var(--ui-panel-shadow)]"
          >
            <p className="select-text px-3 py-2 leading-relaxed text-[var(--ui-text-secondary)]">
              {followSelectedVoice ? TEXT.selectedVoiceHint : TEXT.hint}
            </p>
            <button
              ref={action}
              type="button"
              disabled={busy || !state.canPlay}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
                void state.onRegenerate();
              }}
              className="flex min-h-9 w-full items-center gap-2 rounded-md px-3 text-left hover:bg-[var(--ui-neutral-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-action)] disabled:opacity-50"
            >
              <RotateCcw size={13} aria-hidden="true" />
              {TEXT.regenerate}
            </button>
            <p className="select-text px-3 py-2 leading-relaxed text-[var(--ui-text-subtle)]">
              {TEXT.regenerateHint}
            </p>
          </dialog>
        ) : null}
      </div>
    </div>
  );
}
