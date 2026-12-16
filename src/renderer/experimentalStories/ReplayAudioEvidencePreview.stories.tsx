// 中文：独立视觉实验；真实应用只提供页面背景，音频行不连接播放或转写业务。
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Pause,
  Play,
  RotateCw,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AudioEvidenceCapsule } from 'renderer/shared/ui/primitives/audio/AudioEvidenceCapsule';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import './replayAudioEvidencePreview.css';

type PreviewState =
  | 'single'
  | 'multiple'
  | 'playing'
  | 'transcribing'
  | 'error';

/** 中文：视觉演示状态，不代表真实音频播放或转写任务。 */
interface PreviewProps {
  state: PreviewState;
}

function EvidenceLine({
  kind,
  state,
}: { kind: 'question' | 'answer'; state: PreviewState }) {
  const [collapsed, setCollapsed] = useState(false);
  const [playing, setPlaying] = useState<number | null>(
    state === 'playing' && kind === 'question' ? 0 : null
  );
  const question = kind === 'question';
  const label = question ? '问题音频' : '回答音频';
  const title = question ? '问题音频证据' : '回答音频证据';
  const durations =
    state === 'multiple' ? (question ? [7, 11, 6] : [9, 8]) : [7];
  const total = durations.reduce((sum, duration) => sum + duration, 0);
  const transcribing = state === 'transcribing' && !question;
  const error = state === 'error' && !question;

  return (
    <section
      className="evidence-preview-line"
      data-preview-slot={kind}
      aria-label={title}
    >
      <div className="evidence-preview-heading">
        <button
          className="evidence-preview-toggle"
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <Volume2 size={13} /> {title}{' '}
          {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
        </button>
        <span className="evidence-preview-stat">
          {durations.length} 段 · 有效 {total}s · 移除静音 {question ? 22 : 2}s
          · 语音活动检测：Silero
        </span>
        {!collapsed && (
          <button
            className="evidence-preview-batch"
            type="button"
            title="视觉演示"
          >
            <FileText size={11} /> 一键转写全部{label}
          </button>
        )}
      </div>
      {!collapsed && (
        <div className="evidence-preview-segments" aria-label={`${label}片段`}>
          {durations.map((duration, index) => (
            <AudioEvidenceCapsule
              key={duration}
              segmentId={`${kind}-${duration}`}
              label={label}
              detail={index + 1}
              metadata={question ? '对方' : '本机'}
              statusText={
                index === 0 && transcribing
                  ? '转写中'
                  : index === 0 && error
                    ? '转写失败'
                    : '已就绪'
              }
              tone={
                index === 0 && transcribing
                  ? 'processing'
                  : index === 0 && error
                    ? 'error'
                    : 'ready'
              }
              progressPercent={playing === index ? 43 : 0}
              actions={
                <>
                  <button
                    className="evidence-preview-action"
                    type="button"
                    aria-label={`${playing === index ? '暂停' : '播放'}${label} ${index + 1}（视觉演示）`}
                    onClick={() => setPlaying(playing === index ? null : index)}
                  >
                    {playing === index ? (
                      <Pause size={12} />
                    ) : (
                      <Play size={12} />
                    )}
                  </button>
                  <button
                    className="evidence-preview-action"
                    type="button"
                    title="转写（视觉演示）"
                    aria-label={`转写${label} ${index + 1}（视觉演示）`}
                  >
                    {transcribing ? (
                      <X size={12} />
                    ) : error ? (
                      <RotateCw size={12} />
                    ) : (
                      <FileText size={12} />
                    )}
                  </button>
                  <button
                    className="evidence-preview-action evidence-preview-delete"
                    type="button"
                    aria-label={`删除${label} ${index + 1}（视觉演示）`}
                    title="删除音频（视觉演示）"
                  >
                    <Trash2 size={12} />
                  </button>
                </>
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ReplayAudioEvidencePreview({ state }: PreviewProps) {
  const [questionSlot, setQuestionSlot] = useState<HTMLElement | null>(null);
  const [answerSlot, setAnswerSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    let question: HTMLDivElement | undefined;
    let answer: HTMLDivElement | undefined;
    let selected = false;
    let scrolled = false;
    const update = () => {
      if (!selected) {
        const button = [
          ...document.querySelectorAll<HTMLButtonElement>('button'),
        ].find(item =>
          item.textContent?.includes('[完整示例] 某B - 后端工程师')
        );
        if (button) {
          selected = true;
          button.click();
        }
      }
      const questionArea = document.querySelector<HTMLElement>(
        '[data-question-area-surface]'
      );
      if (questionArea && (!question || !questionArea.contains(question))) {
        question?.remove();
        question = document.createElement('div');
        question.className = 'evidence-preview-question-slot';
        questionArea.appendChild(question);
        setQuestionSlot(question);
      }
      const answerCard = document.querySelector<HTMLElement>(
        '[data-candidate-answer-card]'
      );
      if (answerCard && (!answer || !answerCard.contains(answer))) {
        answer?.remove();
        answer = document.createElement('div');
        answer.className = 'evidence-preview-answer-slot';
        answerCard.appendChild(answer);
        setAnswerSlot(answer);
      }
      if (questionArea && answerCard && !scrolled) {
        scrolled = true;
        requestAnimationFrame(() =>
          questionArea.scrollIntoView({ block: 'start' })
        );
      }
    };
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    update();
    return () => {
      observer.disconnect();
      question?.remove();
      answer?.remove();
    };
  }, []);
  return (
    <div className="evidence-preview-application">
      <ProductStageApplication />
      {questionSlot &&
        createPortal(
          <EvidenceLine kind="question" state={state} />,
          questionSlot
        )}
      {answerSlot &&
        createPortal(<EvidenceLine kind="answer" state={state} />, answerSlot)}
    </div>
  );
}

const meta = {
  title: 'Experimental/面试/音频证据精简',
  component: ReplayAudioEvidencePreview,
  parameters: { layout: 'fullscreen' },
  args: { state: 'single' },
} satisfies Meta<typeof ReplayAudioEvidencePreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Single: Story = { name: '完整主页面 · 单段音频' };
export const Multiple: Story = {
  name: '完整主页面 · 多段音频',
  args: { state: 'multiple' },
};
export const Playing: Story = {
  name: '完整主页面 · 播放中',
  args: { state: 'playing' },
};
export const Transcribing: Story = {
  name: '完整主页面 · 转写中',
  args: { state: 'transcribing' },
};
export const ErrorState: Story = {
  name: '完整主页面 · 转写失败',
  args: { state: 'error' },
};
