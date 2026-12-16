// 在同一张 FSRS 流程图下半部绘制阶段推进、巩固、完成和延长。
import { createI18nTextProxy } from 'i18n/proxyText';
import {
  DecisionNode,
  FlowEdge,
  FlowNode,
  FlowSectionLabel,
} from './ReviewFsrsFlowPrimitives';
import {
  FORMAL_SCHEDULE_EXIT_X,
  FORMAL_SCHEDULE_EXIT_Y,
} from './ReviewFsrsHybridScheduleFlow';

const TEXT = createI18nTextProxy('reviewPlan', 'fsrsStageLifecycle', {
  sectionTitle: '阶段重点与计划生命周期',
  stageCriteria: '阶段成功条件',
  allSatisfied: '全部满足？',
  notSatisfied: '未达标',
  satisfied: '已达标',
  hasNextStage: '还有下一阶段？',
  nextStage: '解锁下一阶段',
  nextStageDetail: '新阶段卡进入正式队列',
  consolidation: '进入记忆巩固期',
  consolidationDetail: '主阶段完成 · 计划仍激活',
  consolidationWait: '等待正式到期',
  consolidationWaitDetail: '不再解锁主阶段',
  dueAgain: '卡片到期 · 回到正式队列',
  keepWaiting: '未到结束日 · 继续等待',
  planDecision: '结束日选择',
  planDecisionDetail: '完成还是顺延？',
  complete: '完成计划',
  completeDetail: '停止贡献正式队列',
  extend: '延长计划',
  extendDetail: '创建新版本继续巩固',
  configuredCriteria: '每个阶段只评估计划配置的条件',
  allMainCompleted: '全部主阶段达标',
  rescheduleWithFsrs: '按 FSRS 排期再次进入队列',
  remainingMainStage: '仍有主阶段',
  reachPlanEndDate: '到达计划结束日',
  criterion: {
    attempts: '练习次数',
    streak: '连续掌握',
    score: 'AI 均分',
    due: '到期完成率',
    coverage: '覆盖率',
  },
  stageProgressTitle: '阶段推进',
});

/** 阶段条件的小型说明节点。 */
interface CriterionNode {
  /** 条件稳定标识。 */
  id: string;
  /** 条件显示名称。 */
  label: string;
  /** 节点宽度。 */
  width: number;
}

const getCriteria = (): CriterionNode[] => [
  { id: 'attempts', label: TEXT.criterion.attempts, width: 78 },
  { id: 'streak', label: TEXT.criterion.streak, width: 78 },
  { id: 'score', label: TEXT.criterion.score, width: 70 },
  { id: 'due', label: TEXT.criterion.due, width: 92 },
  { id: 'coverage', label: TEXT.criterion.coverage, width: 66 },
];

const GATE = { x: 258, y: 548, halfWidth: 104, halfHeight: 52 } as const;
const NEXT_GATE = {
  x: 548,
  y: 548,
  halfWidth: 104,
  halfHeight: 52,
} as const;
const NEXT_STAGE = { x: 722, y: 519, width: 218, height: 58 } as const;
const CONSOLIDATION = {
  x: 426,
  y: 648,
  width: 244,
  height: 60,
} as const;
const CONSOLIDATION_WAIT = {
  x: 456,
  y: 738,
  width: 184,
  height: 60,
} as const;
const PLAN_GATE = {
  x: 548,
  y: 862,
  halfWidth: 100,
  halfHeight: 50,
} as const;
const COMPLETE = { x: 210, y: 833, width: 190, height: 58 } as const;
const EXTEND = { x: 696, y: 833, width: 190, height: 58 } as const;
const CONDITION_Y = 620;

/** 绘制阶段证据评估及计划生命周期的确定性分支。 */
export const ReviewFsrsStageLifecycleFlow = () => {
  const criteria = getCriteria();
  let criterionX = 50;
  return (
    <g data-fsrs-stage-lifecycle>
      <FlowSectionLabel x={50} y={492}>
        {TEXT.sectionTitle}
      </FlowSectionLabel>
      <FlowEdge
        points={[
          [FORMAL_SCHEDULE_EXIT_X, FORMAL_SCHEDULE_EXIT_Y],
          [FORMAL_SCHEDULE_EXIT_X, 478],
          [GATE.x, 478],
          [GATE.x, GATE.y - GATE.halfHeight],
        ]}
      />
      <DecisionNode
        centerX={GATE.x}
        centerY={GATE.y}
        detail={TEXT.allSatisfied}
        halfHeight={GATE.halfHeight}
        halfWidth={GATE.halfWidth}
        title={TEXT.stageCriteria}
      />

      {criteria.map(criterion => {
        const x = criterionX;
        criterionX += criterion.width + 8;
        return (
          <g key={criterion.id}>
            <rect
              fill="var(--ui-status-success-surface)"
              height={24}
              rx={12}
              stroke="var(--ui-status-success-border)"
              width={criterion.width}
              x={x}
              y={CONDITION_Y}
            />
            <text
              fill="var(--ui-text-primary)"
              fontSize={10.5}
              textAnchor="middle"
              x={x + criterion.width / 2}
              y={CONDITION_Y + 16}
            >
              {criterion.label}
            </text>
          </g>
        );
      })}
      <text fill="var(--ui-text-subtle)" fontSize={10} x={50} y={662}>
        {TEXT.configuredCriteria}
      </text>

      <FlowEdge
        arrow={false}
        color="var(--chart-2)"
        points={[
          [GATE.x - GATE.halfWidth, GATE.y],
          [22, GATE.y],
        ]}
        opacity={0.62}
      />
      <FlowEdge
        className="fsrs-flow-edge-slow"
        color="var(--chart-2)"
        dataAttribute="data-fsrs-queue-return-trunk"
        points={[
          [22, GATE.y],
          [22, 30],
          [458, 30],
          [458, 42],
        ]}
        opacity={0.62}
      />
      <g data-fsrs-unmet-label>
        <text
          fill="var(--ui-status-info)"
          fontSize={10.5}
          fontWeight={650}
          x={34}
          y={514}
        >
          {TEXT.notSatisfied}
        </text>
        <text fill="var(--ui-text-secondary)" fontSize={9} x={34} y={530}>
          {TEXT.rescheduleWithFsrs}
        </text>
      </g>

      <FlowEdge
        color="var(--ui-status-success)"
        points={[
          [GATE.x + GATE.halfWidth, GATE.y],
          [NEXT_GATE.x - NEXT_GATE.halfWidth, NEXT_GATE.y],
        ]}
        opacity={0.78}
      />
      <text
        fill="var(--ui-status-success)"
        fontSize={10.5}
        x={382}
        y={GATE.y - 9}
      >
        {TEXT.satisfied}
      </text>
      <DecisionNode
        centerX={NEXT_GATE.x}
        centerY={NEXT_GATE.y}
        color="var(--ui-status-success)"
        detail={TEXT.hasNextStage}
        halfHeight={NEXT_GATE.halfHeight}
        halfWidth={NEXT_GATE.halfWidth}
        title={TEXT.stageProgressTitle}
      />

      <FlowEdge
        color="var(--ui-status-success)"
        dataAttribute="data-fsrs-next-stage-edge"
        points={[
          [NEXT_GATE.x + NEXT_GATE.halfWidth, NEXT_GATE.y],
          [NEXT_STAGE.x, NEXT_STAGE.y + NEXT_STAGE.height / 2],
        ]}
        opacity={0.78}
      />
      <text fill="var(--ui-status-success)" fontSize={10} x={666} y={540}>
        {TEXT.remainingMainStage}
      </text>
      <FlowNode
        color="var(--ui-status-success)"
        detail={TEXT.nextStageDetail}
        height={NEXT_STAGE.height}
        title={TEXT.nextStage}
        width={NEXT_STAGE.width}
        x={NEXT_STAGE.x}
        y={NEXT_STAGE.y}
      />

      <FlowEdge
        color="var(--chart-3)"
        dataAttribute="data-fsrs-consolidation-edge"
        points={[
          [NEXT_GATE.x, NEXT_GATE.y + NEXT_GATE.halfHeight],
          [NEXT_GATE.x, CONSOLIDATION.y],
        ]}
        opacity={0.75}
      />
      <text fill="var(--chart-3)" fontSize={10} x={560} y={632}>
        {TEXT.allMainCompleted}
      </text>
      <FlowNode
        color="var(--chart-3)"
        dataAttribute="data-fsrs-consolidation-node"
        detail={TEXT.consolidationDetail}
        height={CONSOLIDATION.height}
        title={TEXT.consolidation}
        width={CONSOLIDATION.width}
        x={CONSOLIDATION.x}
        y={CONSOLIDATION.y}
      />

      <FlowEdge
        color="var(--chart-3)"
        points={[
          [
            CONSOLIDATION.x + CONSOLIDATION.width / 2,
            CONSOLIDATION.y + CONSOLIDATION.height,
          ],
          [
            CONSOLIDATION_WAIT.x + CONSOLIDATION_WAIT.width / 2,
            CONSOLIDATION_WAIT.y,
          ],
        ]}
        opacity={0.75}
      />
      <FlowNode
        color="var(--chart-3)"
        dataAttribute="data-fsrs-consolidation-wait"
        detail={TEXT.consolidationWaitDetail}
        height={CONSOLIDATION_WAIT.height}
        title={TEXT.consolidationWait}
        width={CONSOLIDATION_WAIT.width}
        x={CONSOLIDATION_WAIT.x}
        y={CONSOLIDATION_WAIT.y}
      />
      <FlowEdge
        className="fsrs-flow-edge-slow"
        color="var(--chart-3)"
        dashed
        dataAttribute="data-fsrs-consolidation-loop"
        points={[
          [
            CONSOLIDATION_WAIT.x,
            CONSOLIDATION_WAIT.y + CONSOLIDATION_WAIT.height / 2,
          ],
          [22, CONSOLIDATION_WAIT.y + CONSOLIDATION_WAIT.height / 2],
          [22, GATE.y],
        ]}
        arrow={false}
        opacity={0.68}
      />
      <text fill="var(--chart-3)" fontSize={10} x={52} y={760}>
        {TEXT.dueAgain}
      </text>
      <text fill="var(--ui-text-secondary)" fontSize={10} x={654} y={784}>
        {TEXT.keepWaiting}
      </text>

      <FlowEdge
        color="var(--chart-3)"
        points={[
          [
            CONSOLIDATION_WAIT.x + CONSOLIDATION_WAIT.width / 2,
            CONSOLIDATION_WAIT.y + CONSOLIDATION_WAIT.height,
          ],
          [PLAN_GATE.x, PLAN_GATE.y - PLAN_GATE.halfHeight],
        ]}
        opacity={0.75}
      />
      <text fill="var(--chart-3)" fontSize={10} x={560} y={808}>
        {TEXT.reachPlanEndDate}
      </text>
      <DecisionNode
        centerX={PLAN_GATE.x}
        centerY={PLAN_GATE.y}
        color="var(--chart-3)"
        detail={TEXT.planDecisionDetail}
        halfHeight={PLAN_GATE.halfHeight}
        halfWidth={PLAN_GATE.halfWidth}
        title={TEXT.planDecision}
      />

      <FlowEdge
        color="var(--ui-status-success)"
        points={[
          [PLAN_GATE.x - PLAN_GATE.halfWidth, PLAN_GATE.y],
          [COMPLETE.x + COMPLETE.width, COMPLETE.y + COMPLETE.height / 2],
        ]}
        opacity={0.75}
      />
      <FlowNode
        color="var(--ui-status-success)"
        detail={TEXT.completeDetail}
        height={COMPLETE.height}
        title={TEXT.complete}
        width={COMPLETE.width}
        x={COMPLETE.x}
        y={COMPLETE.y}
      />

      <FlowEdge
        color="var(--ui-status-warning)"
        points={[
          [PLAN_GATE.x + PLAN_GATE.halfWidth, PLAN_GATE.y],
          [EXTEND.x, EXTEND.y + EXTEND.height / 2],
        ]}
        opacity={0.75}
      />
      <FlowNode
        color="var(--ui-status-warning)"
        detail={TEXT.extendDetail}
        height={EXTEND.height}
        title={TEXT.extend}
        width={EXTEND.width}
        x={EXTEND.x}
        y={EXTEND.y}
      />
      <FlowEdge
        color="var(--ui-status-warning)"
        dashed
        points={[
          [EXTEND.x + EXTEND.width, EXTEND.y + EXTEND.height / 2],
          [920, EXTEND.y + EXTEND.height / 2],
          [920, CONSOLIDATION_WAIT.y + CONSOLIDATION_WAIT.height / 2],
          [
            CONSOLIDATION_WAIT.x + CONSOLIDATION_WAIT.width,
            CONSOLIDATION_WAIT.y + CONSOLIDATION_WAIT.height / 2,
          ],
        ]}
        opacity={0.6}
      />
    </g>
  );
};
