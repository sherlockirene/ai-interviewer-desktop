// 面试和考试共用的纯朗读控件；题干与执行策略均由容器提供。
import { createI18nTextProxy } from 'i18n/proxyText';
import { Square, Volume2 } from 'lucide-react';
import type { QuestionSpeechViewState } from '../hooks/useQuestionSpeech';

const TEXT = createI18nTextProxy('common', 'questionSpeech', {
  play: '朗读 / 重播题目',
  stop: '停止朗读',
  idle: '仅朗读当前题干',
  synthesizing: '正在生成题目语音…',
  playing: '正在朗读题目',
  stopped: '朗读已停止',
  error: '朗读失败，请检查语音设置后重试。',
  blocked: '录音中，请停止录音后再朗读。',
});
const BUTTON =
  'inline-flex h-7 items-center gap-1 rounded-md border border-[var(--ui-border)] px-2 text-xs text-foreground hover:bg-[var(--ui-surface-raised)] disabled:opacity-50';
export interface QuestionSpeechControlsProps {
  state: QuestionSpeechViewState;
}

/** 媒体终态只改变自身提示，不自动触发题目或作答动作。 */
export function QuestionSpeechControls({ state }: QuestionSpeechControlsProps) {
  const active = state.status === 'synthesizing' || state.status === 'playing';
  return (
    <div
      className="flex min-h-8 flex-wrap items-center gap-2"
      data-question-speech={state.status}
    >
      <button
        type="button"
        className={BUTTON}
        disabled={!state.canPlay || active}
        onClick={() => {
          void state.onPlay();
        }}
      >
        <Volume2 size={12} aria-hidden="true" />
        {TEXT.play}
      </button>
      {active ? (
        <button type="button" className={BUTTON} onClick={state.onStop}>
          <Square size={12} aria-hidden="true" />
          {TEXT.stop}
        </button>
      ) : null}
      <output className="select-text text-xs text-muted-foreground">
        {state.blocked ? TEXT.blocked : TEXT[state.status]}
      </output>
    </div>
  );
}
