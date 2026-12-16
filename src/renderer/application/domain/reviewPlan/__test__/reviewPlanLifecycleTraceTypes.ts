// 复习计划链路报告的稳定数据结构，供测试断言与 HTML 渲染共用。
export interface ReviewPlanLifecycleTraceLoadDay {
  day: number;
  dateLabel: string;
  stageLabel: string;
  cardIds: string[];
  suggestedCount: number;
  suggestedMinutes: number;
}

export interface ReviewPlanLifecycleTracePlan {
  id: string;
  title: string;
  cardCount: number;
  durationDays: number;
  dailyMinutes: number;
  baselineCardCount: number;
  stageDayCounts: number[];
  load: ReviewPlanLifecycleTraceLoadDay[];
}

export interface ReviewPlanLifecycleTraceCard {
  id: string;
  cardId: string;
  stageId: string;
  stageLabel: string;
  priority: string;
  priorityLabel: string;
  rating: string;
  memory: string;
  queueLabels: string[];
  recommendation?: string;
  scheduleLabel: string;
  queueState: string;
  queueStateLabel: string;
  practiceMode?: string;
  practiceModeLabel?: string;
  examResultLabel?: string;
}

export interface ReviewPlanLifecycleTraceSession {
  modeLabel: string;
  statusLabel: string;
  currentIndex: number;
  totalCount: number;
  orderedCardIds: string[];
  remainingCardIds: string[];
  frozen: boolean;
  reinforcementLabel?: string;
}

export interface ReviewPlanLifecycleTraceExam {
  cardIds: string[];
  resultByCardId: Record<string, string>;
  passRateLabel: string;
  statusLabel: string;
}

export interface ReviewPlanLifecycleTraceAssertion {
  label: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface ReviewPlanLifecycleTraceScenario {
  id: string;
  title: string;
  planId: string;
  stage: string;
  stageLabel: string;
  button: string;
  examCards: string[];
  exam?: ReviewPlanLifecycleTraceExam;
  session?: ReviewPlanLifecycleTraceSession;
  queues: { now: string[]; ahead: string[]; later: string[] };
  cards: ReviewPlanLifecycleTraceCard[];
  assertions: string[];
  assertionResults: ReviewPlanLifecycleTraceAssertion[];
}

export interface ReviewPlanLifecycleTrace {
  plan: ReviewPlanLifecycleTracePlan;
  plans: ReviewPlanLifecycleTracePlan[];
  scenarios: ReviewPlanLifecycleTraceScenario[];
}
