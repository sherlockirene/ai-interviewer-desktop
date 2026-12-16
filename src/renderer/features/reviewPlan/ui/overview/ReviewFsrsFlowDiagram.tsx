// 用一张连通 SVG 解释混合排期、阶段推进与计划巩固生命周期。
import { createI18nTextProxy } from 'i18n/proxyText';
import { ReviewFsrsHybridScheduleFlow } from './ReviewFsrsHybridScheduleFlow';
import { ReviewFsrsStageLifecycleFlow } from './ReviewFsrsStageLifecycleFlow';

const TEXT = createI18nTextProxy('reviewPlan', 'fsrsFlow', {
  aria: 'FSRS 混合排期与计划阶段流程图：正式练习按四级自评计算天级排期，重来时本轮追加一次补救；阶段达标后解锁下一阶段或进入巩固期，再由用户完成或延长计划。',
  memoryTitle: '可能的记忆状态（不是固定单向流程）',
  memoryBoundary: '正式排期由当前记忆、计划强度与本次自评共同决定',
  memory: {
    new: '新卡',
    learning: '学习中',
    review: '巩固中',
    relearning: '再学习',
  },
});

const getMemoryStates = () =>
  [
    { id: 'new', label: TEXT.memory.new, color: 'var(--ui-text-secondary)' },
    {
      id: 'learning',
      label: TEXT.memory.learning,
      color: 'var(--ui-status-warning)',
    },
    { id: 'review', label: TEXT.memory.review, color: 'var(--chart-2)' },
    {
      id: 'relearning',
      label: TEXT.memory.relearning,
      color: 'var(--ui-status-error)',
    },
  ] as const;

/** 单张连通图的记忆状态图例。 */
const MemoryStateLegend = () => (
  <g>
    <text fill="var(--ui-text-secondary)" fontSize={11} x={50} y={954}>
      {TEXT.memoryTitle}
    </text>
    {getMemoryStates().map((state, index) => {
      const x = 50 + index * 112;
      return (
        <g key={state.id}>
          <rect
            fill="var(--ui-chart-wash)"
            height={30}
            rx={6}
            stroke={state.color}
            strokeOpacity={1 / 3}
            width={94}
            x={x}
            y={968}
          />
          <circle cx={x + 17} cy={983} fill={state.color} r={5} />
          <text fill="var(--ui-text-primary)" fontSize={12} x={x + 30} y={988}>
            {state.label}
          </text>
        </g>
      );
    })}
    <text fill="var(--ui-text-subtle)" fontSize={10} x={50} y={1024}>
      {TEXT.memoryBoundary}
    </text>
  </g>
);

/** 以单张 SVG 展示单卡混合排期与计划阶段生命周期。 */
export const ReviewFsrsFlowDiagram = () => (
  <svg
    aria-label={TEXT.aria}
    className="h-auto w-full"
    preserveAspectRatio="xMidYMid meet"
    role="img"
    viewBox="0 0 1200 1040"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <marker
        id="fsrs-arrow"
        markerHeight={7}
        markerWidth={7}
        orient="auto-start-reverse"
        refX={5.5}
        refY={3}
        viewBox="0 0 7 6"
      >
        <path d="M0,0 L7,3 L0,6 Z" fill="context-stroke" />
      </marker>
    </defs>
    <ReviewFsrsHybridScheduleFlow />
    <ReviewFsrsStageLifecycleFlow />
    <MemoryStateLegend />
  </svg>
);
