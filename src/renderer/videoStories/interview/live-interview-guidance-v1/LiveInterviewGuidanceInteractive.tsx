// E04 独立 Interactive：用本集阶段清单演示一场面试如何连续推进。
// 不接入 Journey v1 的 usePrototypeJourney 或通用阶段条，阶段跳转完全由 E04 声明。
import { useState } from 'react';
import type { TeleprompterViewMode } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle';
import { LiveInterviewGuidanceBaseline } from './LiveInterviewGuidanceBaseline';
import {
  LIVE_INTERVIEW_GUIDANCE_STAGES,
  LIVE_INTERVIEW_GUIDANCE_STAGE_LABELS,
  type LiveInterviewGuidanceStage,
} from './liveInterviewGuidanceStages';

/** E04 阶段导航 + 真实产品壳：点击阶段即可查看该场连续面试快照。 */
export const LiveInterviewGuidanceInteractive = () => {
  const [stage, setStage] =
    useState<LiveInterviewGuidanceStage>('pain-flash-1');
  const [viewMode, setViewMode] = useState<TeleprompterViewMode>('standard');

  return (
    <div className="relative h-screen w-full overflow-hidden bg-zinc-950">
      <nav
        aria-label="实时面试叙事阶段"
        className="fixed right-3 top-3 z-50 flex max-w-[72vw] flex-wrap items-center gap-1 rounded-lg bg-zinc-900/90 px-2 py-1 ring-1 ring-amber-300/30 backdrop-blur"
      >
        {LIVE_INTERVIEW_GUIDANCE_STAGES.map(item => (
          <button
            key={item}
            type="button"
            onClick={() => setStage(item)}
            className={[
              'rounded px-2 py-0.5 text-[11px] transition',
              item === stage
                ? 'bg-amber-400/25 text-amber-100'
                : 'text-zinc-400 hover:bg-zinc-700/50 hover:text-zinc-200',
            ].join(' ')}
          >
            {LIVE_INTERVIEW_GUIDANCE_STAGE_LABELS[item]}
          </button>
        ))}
      </nav>
      <LiveInterviewGuidanceBaseline
        stage={stage}
        viewMode={viewMode}
        // 交互原型提供一个轻量展示切换，阶段推进仍由本集阶段条控制。
        stateOverrides={{}}
      />
      <div className="fixed bottom-3 right-3 z-50 flex gap-1 rounded-lg bg-zinc-900/90 p-1 text-xs text-zinc-300 ring-1 ring-zinc-700/60">
        {(['standard', 'teleprompter', 'focus'] as const).map(mode => (
          <button
            key={mode}
            type="button"
            onClick={() => setViewMode(mode)}
            className={[
              'rounded px-2 py-1',
              mode === viewMode
                ? 'bg-sky-500/25 text-sky-100'
                : 'text-zinc-400',
            ].join(' ')}
          >
            {mode === 'standard'
              ? '全貌'
              : mode === 'teleprompter'
                ? '提词器'
                : '聚焦'}
          </button>
        ))}
      </div>
    </div>
  );
};
