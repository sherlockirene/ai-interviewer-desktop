// 中文：官网产品导览讲解卡与播放控制。
import { ArrowRight, Pause, Play } from 'lucide-react';
import { stageNarration } from './guideNarration';
import type { StageStep } from './stageTimeline';
import './productStageGuideCard.css';

export interface ProductStageGuideCardProps {
  step: StageStep;
  action: string;
  durationMs: number;
  timingKey: number;
  cueReady: boolean;
  paused: boolean;
  onTogglePause: () => void;
  onTakeover: () => void;
}

export function ProductStageGuideCard({
  step,
  action,
  durationMs,
  timingKey,
  cueReady,
  paused,
  onTogglePause,
  onTakeover,
}: ProductStageGuideCardProps) {
  const number = step === 'overview' ? '01' : step === 'evidence' ? '02' : '03';
  const narration = stageNarration[step];

  return (
    <section
      className="ps-guide-card"
      aria-label="自动导览讲解"
      data-stage-guide-card
    >
      <div className="ps-guide-card-heading">
        <span className="ps-guide-card-step">
          {number} / 03 · {narration.label}
        </span>
        <span className="ps-guide-card-mode">
          自动讲解 · 约 {Math.ceil(durationMs / 1000)} 秒
        </span>
      </div>
      <div aria-live="polite">
        <h2>{narration.title}</h2>
        <p className="ps-guide-card-body">{narration.body}</p>
      </div>
      {action && (
        <p className="ps-guide-card-action" aria-live="polite">
          {action}
        </p>
      )}
      <div className="ps-guide-card-controls">
        <button
          type="button"
          aria-label={paused ? '继续自动导览' : '暂停自动导览'}
          disabled={!cueReady}
          title={cueReady ? undefined : '操作完成后即可暂停'}
          onClick={onTogglePause}
        >
          {paused ? (
            <Play size={13} fill="currentColor" />
          ) : (
            <Pause size={13} />
          )}
          {paused ? '继续讲解' : '暂停讲解'}
        </button>
        <button type="button" onClick={onTakeover}>
          开始自由探索
          <ArrowRight size={13} />
        </button>
      </div>
      <div
        className="ps-guide-reading-progress"
        data-testid="guide-reading-progress"
        data-active={cueReady}
        data-paused={paused}
        data-duration-ms={durationMs}
        aria-hidden="true"
      >
        <span
          key={`${step}-${timingKey}`}
          style={{ animationDuration: `${durationMs}ms` }}
        />
      </div>
    </section>
  );
}
