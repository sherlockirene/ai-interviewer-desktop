// 在单张 FSRS 流程图上绘制正式复习、四级自评和混合排期分支。
import { createI18nTextProxy } from 'i18n/proxyText';
import {
  DecisionNode,
  FlowEdge,
  FlowNode,
  FlowSectionLabel,
} from './ReviewFsrsFlowPrimitives';

const TEXT = createI18nTextProxy('reviewPlan', 'fsrsHybridSchedule', {
  sectionTitle: '正式练习与混合排期',
  scheduleReference: '首次新卡 · 标准强度参考',
  referenceBoundary: '后续按记忆状态动态调整 · 与计划总天数不直接换算',
  reinforcementLabel: '本轮队尾 · 仅一次',
  reinforcementDueUnchanged: '不改正式到期',
  pipeline: {
    seedTitle: '新卡入池',
    seedDetail: '尚无记忆状态',
    memoryTitle: '读取记忆状态',
    memoryDetail: '难度 / 稳定性 / 到期',
    queueTitle: '到期进队列',
    queueDetail: '按原因、到期、优先级排序',
    answerTitle: '作答',
    answerDetail: '回忆作答',
    revealTitle: '揭晓',
    revealDetail: '对照答案',
  },
  rating: {
    againTitle: '重来',
    againAction: '本轮补救一次',
    againDetail: '正式排期最早',
    hardTitle: '困难',
    hardAction: '本轮不追加',
    hardDetail: '缩短正式间隔',
    goodTitle: '掌握',
    goodAction: '本轮不追加',
    goodDetail: '标准间隔巩固',
    easyTitle: '轻松',
    easyAction: '本轮不追加',
    easyDetail: '显著延长间隔',
  },
  decisionTitle: '自评',
  decisionDetail: '决定正式排期',
  completedTitle: 'D0',
  completedDetail: '本次完成',
  writeTitle: '写回正式排期',
  writeDetail: '更新记忆状态与下次到期',
});

/** 四级自评对应的混合排期展示模型。 */
interface RatingBranch {
  /** 自评稳定标识。 */
  id: 'again' | 'hard' | 'good' | 'easy';
  /** 分支左坐标。 */
  x: number;
  /** 分支强调色。 */
  color: string;
  /** 用户自评文案。 */
  title: string;
  /** 本轮队列动作。 */
  action: string;
  /** 首次正式排期参考节点。 */
  dueLabel: string;
  /** 正式间隔解释。 */
  dueDetail: string;
}

const NODE_Y = 42;
const NODE_HEIGHT = 54;
const SELF_CENTER = { x: 1005, y: 69 } as const;
const D0 = { x: 952, y: 128, width: 106, height: 34 } as const;
const FORK_Y = 188;
const BRANCH_Y = 214;
const BRANCH_WIDTH = 222;
const BRANCH_HEIGHT = 76;
const DUE_Y = 316;
const DUE_WIDTH = 152;
const DUE_HEIGHT = 42;
const MERGE_Y = 382;
const WRITE = { x: 470, y: 402, width: 260, height: 56 } as const;

const getPipeline = () =>
  [
    {
      id: 'seed',
      x: 44,
      width: 120,
      title: TEXT.pipeline.seedTitle,
      detail: TEXT.pipeline.seedDetail,
    },
    {
      id: 'memory',
      x: 188,
      width: 154,
      title: TEXT.pipeline.memoryTitle,
      detail: TEXT.pipeline.memoryDetail,
    },
    {
      id: 'queue',
      x: 366,
      width: 184,
      title: TEXT.pipeline.queueTitle,
      detail: TEXT.pipeline.queueDetail,
    },
    {
      id: 'answer',
      x: 574,
      width: 104,
      title: TEXT.pipeline.answerTitle,
      detail: TEXT.pipeline.answerDetail,
    },
    {
      id: 'reveal',
      x: 702,
      width: 104,
      title: TEXT.pipeline.revealTitle,
      detail: TEXT.pipeline.revealDetail,
    },
  ] as const;

const getBranches = (): RatingBranch[] => [
  {
    id: 'again',
    x: 44,
    color: 'var(--ui-status-error)',
    title: TEXT.rating.againTitle,
    action: TEXT.rating.againAction,
    dueLabel: 'D+1',
    dueDetail: TEXT.rating.againDetail,
  },
  {
    id: 'hard',
    x: 286,
    color: 'var(--ui-status-warning)',
    title: TEXT.rating.hardTitle,
    action: TEXT.rating.hardAction,
    dueLabel: 'D+2',
    dueDetail: TEXT.rating.hardDetail,
  },
  {
    id: 'good',
    x: 528,
    color: 'var(--chart-2)',
    title: TEXT.rating.goodTitle,
    action: TEXT.rating.goodAction,
    dueLabel: 'D+3',
    dueDetail: TEXT.rating.goodDetail,
  },
  {
    id: 'easy',
    x: 770,
    color: 'var(--ui-status-success)',
    title: TEXT.rating.easyTitle,
    action: TEXT.rating.easyAction,
    dueLabel: 'D+8',
    dueDetail: TEXT.rating.easyDetail,
  },
];

const branchCenterX = (/** 自评分支。 */ branch: RatingBranch): number =>
  branch.x + BRANCH_WIDTH / 2;

const dueX = (/** 自评分支。 */ branch: RatingBranch): number =>
  branchCenterX(branch) - DUE_WIDTH / 2;

/** 绘制混合排期的上半部分，并把正式排期出口固定在图中央。 */
export const ReviewFsrsHybridScheduleFlow = () => {
  const pipeline = getPipeline();
  const branches = getBranches();
  return (
    <g data-fsrs-hybrid-schedule>
      <FlowSectionLabel x={44} y={27}>
        {TEXT.sectionTitle}
      </FlowSectionLabel>

      {pipeline.map(node => (
        <FlowNode
          detail={node.detail}
          height={NODE_HEIGHT}
          key={node.id}
          title={node.title}
          width={node.width}
          x={node.x}
          y={NODE_Y}
        />
      ))}
      {pipeline.slice(0, -1).map((node, index) => {
        const next = pipeline[index + 1];
        return (
          <FlowEdge
            key={`${node.id}:${next.id}`}
            points={[
              [node.x + node.width, NODE_Y + NODE_HEIGHT / 2],
              [next.x, NODE_Y + NODE_HEIGHT / 2],
            ]}
          />
        );
      })}
      <FlowEdge
        points={[
          [806, NODE_Y + NODE_HEIGHT / 2],
          [SELF_CENTER.x - 82, SELF_CENTER.y],
        ]}
      />
      <DecisionNode
        centerX={SELF_CENTER.x}
        centerY={SELF_CENTER.y}
        color="var(--ui-status-info)"
        detail={TEXT.decisionDetail}
        halfHeight={45}
        halfWidth={82}
        title={TEXT.decisionTitle}
      />

      <FlowEdge
        points={[
          [SELF_CENTER.x, SELF_CENTER.y + 45],
          [SELF_CENTER.x, D0.y],
        ]}
      />
      <FlowNode
        color="var(--ui-status-info)"
        detail={TEXT.completedDetail}
        height={D0.height}
        title={TEXT.completedTitle}
        width={D0.width}
        x={D0.x}
        y={D0.y}
      />
      <FlowEdge
        arrow={false}
        points={[
          [SELF_CENTER.x, D0.y + D0.height],
          [SELF_CENTER.x, FORK_Y],
          [branchCenterX(branches[0]), FORK_Y],
        ]}
      />

      {branches.map(branch => (
        <g key={branch.id}>
          <FlowEdge
            color={branch.color}
            points={[
              [branchCenterX(branch), FORK_Y],
              [branchCenterX(branch), BRANCH_Y],
            ]}
            opacity={0.82}
          />
          <FlowNode
            color={branch.color}
            detail={branch.action}
            height={BRANCH_HEIGHT}
            title={branch.title}
            width={BRANCH_WIDTH}
            x={branch.x}
            y={BRANCH_Y}
          />
          <FlowEdge
            color={branch.color}
            points={[
              [branchCenterX(branch), BRANCH_Y + BRANCH_HEIGHT],
              [branchCenterX(branch), DUE_Y],
            ]}
            opacity={0.7}
          />
          <FlowNode
            color={branch.color}
            dataAttribute="data-fsrs-formal-schedule"
            detail={branch.dueDetail}
            height={DUE_HEIGHT}
            title={branch.dueLabel}
            width={DUE_WIDTH}
            x={dueX(branch)}
            y={DUE_Y}
          />
          <FlowEdge
            arrow={false}
            color={branch.color}
            points={[
              [branchCenterX(branch), DUE_Y + DUE_HEIGHT],
              [branchCenterX(branch), MERGE_Y],
              [WRITE.x + WRITE.width / 2, MERGE_Y],
            ]}
            opacity={0.55}
          />
        </g>
      ))}

      <FlowSectionLabel x={44} y={306}>
        {TEXT.scheduleReference}
      </FlowSectionLabel>
      <text
        fill="var(--ui-text-subtle)"
        fontSize={10}
        textAnchor="end"
        x={992}
        y={306}
      >
        {TEXT.referenceBoundary}
      </text>

      <FlowEdge
        className="fsrs-flow-edge-slow"
        color="var(--ui-status-error)"
        dashed
        dataAttribute="data-fsrs-reinforcement-edge"
        points={[
          [44, BRANCH_Y + BRANCH_HEIGHT / 2],
          [30, BRANCH_Y + BRANCH_HEIGHT / 2],
          [30, 122],
          [458, 122],
          [458, NODE_Y + NODE_HEIGHT],
        ]}
        opacity={0.8}
      />
      <text fill="var(--ui-status-error)" fontSize={10.5} x={54} y={116}>
        {TEXT.reinforcementLabel}
      </text>
      <text fill="var(--ui-text-secondary)" fontSize={10} x={174} y={116}>
        {TEXT.reinforcementDueUnchanged}
      </text>

      <FlowEdge
        points={[
          [WRITE.x + WRITE.width / 2, MERGE_Y],
          [WRITE.x + WRITE.width / 2, WRITE.y],
        ]}
      />
      <FlowNode
        color="var(--ui-status-info)"
        dataAttribute="data-fsrs-formal-schedule"
        detail={TEXT.writeDetail}
        height={WRITE.height}
        title={TEXT.writeTitle}
        width={WRITE.width}
        x={WRITE.x}
        y={WRITE.y}
      />
    </g>
  );
};

/** 正式排期写回节点的出口横坐标。 */
export const FORMAL_SCHEDULE_EXIT_X = WRITE.x + WRITE.width / 2;

/** 正式排期写回节点的出口纵坐标。 */
export const FORMAL_SCHEDULE_EXIT_Y = WRITE.y + WRITE.height;
