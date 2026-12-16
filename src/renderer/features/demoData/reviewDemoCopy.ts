/** Localized copy used only when materializing built-in demo review data. */
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import type { DemoReviewCardBlueprint } from './reviewDemoTypes';

export type DemoReviewLocale = 'zh-CN' | 'en';

type DimensionNarrative = {
  strength: string;
  gap: string;
  action: string;
};

export type DemoReviewCopy = {
  dimensionLabels: Record<ReviewDimensionId, string>;
  dimensionNarrative: (
    profile: DemoReviewCardBlueprint,
    dimensionId: ReviewDimensionId
  ) => DimensionNarrative;
  card: {
    candidateIntent: (question: string) => string;
    expectedCapabilities: (competency: string) => string[];
    candidateSummary: (strength: string, gap: string) => string;
    fullRewrite: (answer: string, action: string) => string;
    interviewerSummary: (strength: string, gap: string) => string;
    interviewerFollowUp: (label: string, action: string) => string;
    interviewerRationale: (label: string, gap: string) => string;
    decisionRationale: (risk: string) => string;
    dimensionEvidence: (label: string, strength: string) => string;
    dimensionRewrite: (
      label: string,
      competency: string
    ) => string;
  };
  nextQuestion: {
    question: string;
    summary: string;
    keyPoints: string[];
    explanation: string;
    rationale: (hasNextQuestion: boolean) => string;
    evaluationFocus: string[];
  };
  candidateSession: {
    providerName: string;
    overallSummary: string;
    trendExplanation: string;
    stableStrengths: string[];
    recurringGaps: string[];
    dimensionSummary: (label: string) => string;
    representativeEvidence: (label: string) => string;
    recurringGap: (label: string) => string;
    nextAction: (label: string) => string;
    phases: Array<{
      title: string;
      objective: string;
      actions: string[];
      successCriteria: string;
    }>;
  };
  interviewerSession: {
    overallSummary: string;
    engineeringTheme: {
      name: string;
      summary: string;
      nextProbe: string;
    };
    architectureTheme: {
      name: string;
      summary: string;
      nextProbe: string;
    };
    riskTheme: {
      title: string;
      summary: string;
      verification: string;
    };
    recommendation: {
      rationale: string;
      reservation: string;
    };
    nextRoundPlan: Array<{
      id: string;
      objective: string;
      suggestedQuestion: string;
      positiveSignal: string;
      riskSignal: string;
    }>;
  };
};

const ZH_COPY: DemoReviewCopy = {
  dimensionLabels: {
    relevance: '切题度',
    reliability: '可靠性',
    coverage: '完整度',
    substantiation: '说服力',
    clarity: '清晰度',
  },
  dimensionNarrative: (profile, dimensionId) => {
    switch (dimensionId) {
      case 'relevance':
        return {
          strength: `回答始终围绕${profile.competency}展开，没有明显偏离题目。`,
          gap: '还可以更早说明本题的判断目标，避免听者自行推断重点。',
          action: `开头先用一句话定义${profile.competency}的目标和适用场景。`,
        };
      case 'reliability':
        return {
          strength: profile.strength,
          gap: profile.gap,
          action: profile.action,
        };
      case 'coverage':
        return {
          strength: `已经覆盖${profile.competency}的主要处理路径和核心动作。`,
          gap: '前提、异常分支、失败边界与验证闭环尚未全部连起来。',
          action: '按“前提—方案—异常—回退—验证”补齐缺失环节。',
        };
      case 'substantiation':
        return {
          strength: `回答给出了可以继续核验的${profile.competency}行动线索。`,
          gap: '关键判断缺少容量、时延、转化或结果变化等可核对证据。',
          action: '为最重要的判断补一个基线、结果指标或真实案例。',
        };
      case 'clarity':
        return {
          strength: `表达有基本顺序，听者能够识别${profile.competency}的主线。`,
          gap: '关键取舍与结论没有通过层次和信号词充分突出。',
          action: '压缩背景，用“目标、判断、行动、结果”四段式表达。',
        };
    }
  },
  card: {
    candidateIntent: question =>
      `考察候选人对“${question}”所涉及问题的理解、判断和表达。`,
    expectedCapabilities: competency => [competency, '结构化分析', '证据化表达'],
    candidateSummary: (strength, gap) => `${strength} 当前主要改进点是：${gap}`,
    fullRewrite: (answer, action) => `${answer} 如果重新组织，我会进一步${action}`,
    interviewerSummary: (strength, gap) => `${strength} 仍需核验：${gap}`,
    interviewerFollowUp: (label, action) =>
      `请结合一个具体场景补充${label}证据：${action}`,
    interviewerRationale: (label, gap) =>
      `${label}已有可用信息，但“${gap}”限制了当前分数。`,
    decisionRationale: risk =>
      risk
        ? `已有部分有效证据，但“${risk}”仍会影响岗位判断，需要继续追问。`
        : '当前题的核心证据已经达到通过标准，下一题可以切换到新的能力主题。',
    dimensionEvidence: (label, strength) => `${label}证据：${strength}`,
    dimensionRewrite: (label, competency) =>
      `针对${label}，我会先明确${competency}的判断目标，再补充必要依据、行动和验证结果。`,
  },
  nextQuestion: {
    question: '请基于刚才的回答，进一步说明最关键的失败边界和验证方案。',
    summary: '识别失败边界，并给出可观测、可回退的验证方案。',
    keyPoints: ['失败条件', '监控信号', '回退策略', '验证标准'],
    explanation: '优质回答应明确什么情况下方案会失效、如何尽早发现，以及怎样安全恢复。',
    rationale: hasNextQuestion =>
      hasNextQuestion
        ? '当前能力证据已经可用，继续覆盖新的岗位能力。'
        : '最后一题仍存在关键边界，可通过追问补齐决策证据。',
    evaluationFocus: ['边界识别', '风险验证', '回退能力'],
  },
  candidateSession: {
    providerName: '内置示例',
    overallSummary:
      '本轮能够持续围绕问题给出可执行思路，中段证据明显增强；主要短板是复杂边界和验证指标不够稳定。',
    trendExplanation:
      '前段偏重方案罗列，中段通过真实数据和行动闭环拉高表现，末段遇到复杂系统边界时再次回落。',
    stableStrengths: [
      '能够快速识别题目核心矛盾',
      '表达主线清楚，行动方向可跟随',
    ],
    recurringGaps: ['关键取舍缺少量化依据', '失败边界与回退验证不够完整'],
    dimensionSummary: label => `${label}整体可用，但跨题稳定性仍有提升空间。`,
    representativeEvidence: label => `代表题目展示了${label}的真实水平。`,
    recurringGap: label => `多道题在${label}上仍缺少一个关键闭环。`,
    nextAction: label => `下一次回答时显式补齐${label}所需的判断依据和验证结果。`,
    phases: [
      {
        title: '补齐关键边界',
        objective: '把最低分题目改写为有前提、有取舍、有回退的完整回答。',
        actions: ['复述题目目标', '列出两个失败条件', '补充监控与回退'],
        successCriteria: '能够在两分钟内说明方案、边界和验证闭环。',
      },
      {
        title: '强化证据表达',
        objective: '让技术或业务判断都有可核对结果。',
        actions: ['补充量化指标', '区分个人行动与团队结果'],
        successCriteria: '每个关键结论至少有一个指标或事实支撑。',
      },
    ],
  },
  interviewerSession: {
    overallSummary:
      '候选人在常见工程问题上具备可落地经验，故障治理证据较强；复杂架构边界的系统性仍需下一轮验证。',
    engineeringTheme: {
      name: '工程治理',
      summary: '能够从诊断、止损和长期治理形成闭环。',
      nextProbe: '进一步核验其在更大业务规模下的治理方法。',
    },
    architectureTheme: {
      name: '系统设计',
      summary: '常见方案可用，但复杂故障模型与边界不够稳定。',
      nextProbe: '要求候选人明确容量、数据一致性和故障切换边界。',
    },
    riskTheme: {
      title: '复杂边界覆盖不足',
      summary: '在开放式架构题中容易先给组件方案，后补目标与失败模型。',
      verification: '使用带明确 RTO/RPO 和脑裂风险的多机房情境继续验证。',
    },
    recommendation: {
      rationale: '基础工程能力达到岗位要求，但高级后端岗位所需的复杂系统边界仍需补证。',
      reservation: '复杂系统设计的目标量化和失败模型不足',
    },
    nextRoundPlan: [
      {
        id: 'system-boundary',
        objective: '验证复杂系统边界与取舍',
        suggestedQuestion:
          '当跨机房复制延迟超过业务容忍窗口时，你会如何选择一致性、可用性和降级策略？',
        positiveSignal: '先明确业务目标，再给出数据冲突、降级和回切方案。',
        riskSignal: '继续只罗列中间件，无法说明失败模型和验证门槛。',
      },
      {
        id: 'leadership',
        objective: '验证跨团队故障领导力',
        suggestedQuestion:
          '请说明一次需要多个团队共同止损的故障中，你如何建立决策和同步机制？',
        positiveSignal: '明确个人责任、决策节奏和业务验收结果。',
        riskSignal: '只能描述团队做了什么，无法区分个人贡献。',
      },
    ],
  },
};

const EN_COPY: DemoReviewCopy = {
  dimensionLabels: {
    relevance: 'Relevance',
    reliability: 'Reliability',
    coverage: 'Coverage',
    substantiation: 'Substantiation',
    clarity: 'Clarity',
  },
  dimensionNarrative: (profile, dimensionId) => {
    switch (dimensionId) {
      case 'relevance':
        return {
          strength: `The answer stays focused on ${profile.competency}.`,
          gap: 'State the decision goal earlier so the listener does not have to infer the main point.',
          action: `Open by defining the goal and scope of ${profile.competency}.`,
        };
      case 'reliability':
        return {
          strength: profile.strength,
          gap: profile.gap,
          action: profile.action,
        };
      case 'coverage':
        return {
          strength: `The answer covers the main paths and actions for ${profile.competency}.`,
          gap: 'Connect the assumptions, exceptional paths, failure boundaries, and verification loop.',
          action: 'Cover the missing links in order: assumptions, approach, failure, rollback, and verification.',
        };
      case 'substantiation':
        return {
          strength: `The answer offers actionable evidence about ${profile.competency}.`,
          gap: 'Support key decisions with capacity, latency, conversion, or outcome measurements.',
          action: 'Add a baseline, outcome metric, or concrete case to the most important decision.',
        };
      case 'clarity':
        return {
          strength: `The answer has a clear sequence and a recognizable ${profile.competency} thread.`,
          gap: 'Use clearer signposts to emphasize the conclusion and the trade-offs.',
          action: 'Condense the background and structure the answer as goal, judgment, action, and result.',
        };
    }
  },
  card: {
    candidateIntent: question =>
      `Assesses how the candidate understands, reasons about, and explains: “${question}”`,
    expectedCapabilities: competency => [competency, 'Structured analysis', 'Evidence-based communication'],
    candidateSummary: (strength, gap) => `${strength} Main improvement area: ${gap}`,
    fullRewrite: (answer, action) => `${answer} To make the answer stronger, I would ${action}`,
    interviewerSummary: (strength, gap) => `${strength} Still needs validation: ${gap}`,
    interviewerFollowUp: (label, action) =>
      `Use a concrete scenario to probe ${label}: ${action}`,
    interviewerRationale: (label, gap) =>
      `There is some evidence for ${label}, but “${gap}” limits the current score.`,
    decisionRationale: risk =>
      risk
        ? `Some useful evidence is present, but “${risk}” still affects the role assessment and needs follow-up.`
        : 'The core evidence for this question meets the bar; the next question can assess another capability.',
    dimensionEvidence: (label, strength) => `${label} evidence: ${strength}`,
    dimensionRewrite: (label, competency) =>
      `For ${label}, I would first define the decision goal for ${competency}, then add the supporting evidence, actions, and verification.`,
  },
  nextQuestion: {
    question: 'Based on that answer, explain the most important failure boundary and how you would verify it.',
    summary: 'Identify failure boundaries and propose observable, reversible verification.',
    keyPoints: ['Failure conditions', 'Monitoring signals', 'Rollback strategy', 'Verification criteria'],
    explanation: 'A strong answer explains when the approach can fail, how to detect it early, and how to recover safely.',
    rationale: hasNextQuestion =>
      hasNextQuestion
        ? 'The current capability has enough evidence; continue with a new role requirement.'
        : 'The final answer still has an important boundary to validate with a follow-up question.',
    evaluationFocus: ['Boundary analysis', 'Risk verification', 'Rollback readiness'],
  },
  candidateSession: {
    providerName: 'Built-in demo',
    overallSummary:
      'The candidate offers actionable ideas throughout the session, with stronger evidence in the middle. Complex boundaries and verification metrics remain inconsistent.',
    trendExplanation:
      'The opening answers list options; evidence and closed-loop actions improve the middle section, then performance dips on complex system boundaries.',
    stableStrengths: [
      'Quickly identifies the core tension in a question',
      'Keeps a clear line of reasoning and actionable direction',
    ],
    recurringGaps: [
      'Key trade-offs lack quantitative support',
      'Failure boundaries and rollback checks are incomplete',
    ],
    dimensionSummary: label => `${label} is serviceable, but consistency across questions can improve.`,
    representativeEvidence: label => `A representative question shows the current level of ${label}.`,
    recurringGap: label => `Several answers are still missing a key ${label} feedback loop.`,
    nextAction: label => `In the next answer, state the evidence and verification needed for ${label}.`,
    phases: [
      {
        title: 'Close the key boundaries',
        objective: 'Rewrite the lowest-scoring answer with explicit assumptions, trade-offs, and rollback.',
        actions: ['Restate the question goal', 'Name two failure conditions', 'Add monitoring and rollback'],
        successCriteria: 'Explain the approach, its boundaries, and the verification loop in two minutes.',
      },
      {
        title: 'Strengthen evidence',
        objective: 'Make technical and product decisions verifiable.',
        actions: ['Add quantitative metrics', 'Separate personal actions from team outcomes'],
        successCriteria: 'Support each key conclusion with at least one metric or fact.',
      },
    ],
  },
  interviewerSession: {
    overallSummary:
      'The candidate shows practical experience with common engineering problems and strong incident-response evidence. Systematic reasoning about complex architecture boundaries needs another round of validation.',
    engineeringTheme: {
      name: 'Engineering operations',
      summary: 'Connects diagnosis, containment, and long-term prevention into a workable loop.',
      nextProbe: 'Validate how the candidate adapts these practices at a larger scale.',
    },
    architectureTheme: {
      name: 'System design',
      summary: 'Common approaches are workable, but complex failure models and boundaries are less consistent.',
      nextProbe: 'Ask the candidate to define capacity, data consistency, and failover boundaries.',
    },
    riskTheme: {
      title: 'Complex boundaries need more coverage',
      summary: 'Open-ended architecture answers tend to list components before defining goals and failure models.',
      verification: 'Use a multi-region scenario with explicit recovery objectives and split-brain risk.',
    },
    recommendation: {
      rationale: 'Core engineering skills meet the role baseline, but complex system boundaries still need evidence for a senior backend role.',
      reservation: 'Complex system goals and failure models are not quantified enough.',
    },
    nextRoundPlan: [
      {
        id: 'system-boundary',
        objective: 'Validate complex system boundaries and trade-offs',
        suggestedQuestion:
          'If cross-region replication lag exceeds the business tolerance window, how would you balance consistency, availability, and degradation?',
        positiveSignal: 'Clarifies business goals before describing conflict handling, degradation, and failback.',
        riskSignal: 'Lists middleware without explaining failure models or verification gates.',
      },
      {
        id: 'leadership',
        objective: 'Validate cross-team incident leadership',
        suggestedQuestion:
          'Describe an incident that required multiple teams to contain impact. How did you establish decisions and keep teams aligned?',
        positiveSignal: 'Clearly states personal ownership, decision cadence, and business acceptance criteria.',
        riskSignal: 'Describes only team activity and cannot distinguish personal contribution.',
      },
    ],
  },
};

export const getDemoReviewCopy = (locale: DemoReviewLocale): DemoReviewCopy =>
  locale === 'en' ? EN_COPY : ZH_COPY;
