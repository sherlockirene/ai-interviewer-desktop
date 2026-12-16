// 面试官单题评分的高、中、低分正式契约 fixture。
import type {
  InterviewerCardAssessmentPromptOutput,
  InterviewerDimensionDetail,
  SingleCardDimensionId,
  SingleCardReadyFixture,
} from 'renderer/videoStories/interview/journey-v1/singleCardReadyContracts';

/** 默认 Story 逐维展示的生产级面试官诊断。 */
const INTERVIEWER_DETAILS: Record<
  SingleCardDimensionId,
  InterviewerDimensionDetail
> = {
  relevance: {
    positiveObservation:
      '候选人围绕冲突处理展开，能够识别协作和目标对齐这一核心主题。',
    concern: '尚未明确当时的业务目标和个人责任，可能掩盖其真实参与深度。',
    followUpProbe: '当时最关键的目标冲突是什么，你本人必须对哪个结果负责？',
    scoreRationale: '主题方向正确，但问题目标与个人责任的证据仍不完整。',
  },
  reliability: {
    positiveObservation:
      '先对齐目标再验证方案的行动顺序合理，叙述前后没有明显矛盾。',
    concern: '决策依据、退出条件和备选方案缺失，暂时无法判断其风险意识。',
    followUpProbe: '为什么选择试点而不是直接切换，什么信号会让你终止方案？',
    scoreRationale: '行动基本可信，但关键取舍缺少足够依据，不能给出高分。',
  },
  coverage: {
    positiveObservation:
      '已提供背景、参与方和主要行动，具备继续深挖的案例基础。',
    concern: '个人职责、结果、失败边界和复盘没有完整出现，证据链存在断点。',
    followUpProbe: '请补充你的具体职责、最终结果，以及事后会改变的一件事。',
    scoreRationale: '覆盖了基本过程，但缺少结果和反思，因此只能视为部分完整。',
  },
  substantiation: {
    positiveObservation: '提到了试点和达成一致，存在可以进一步核验的具体节点。',
    concern: '没有指标、结果变化或他人反馈，无法区分个人贡献与团队自然推进。',
    followUpProbe: '试点前后哪个指标发生了变化，你的哪项行动直接促成该变化？',
    scoreRationale: '当前只有过程性陈述，缺少可核对结果，是最主要的证据短板。',
  },
  clarity: {
    positiveObservation: '基本叙事顺序可理解，参与方和协作方向能够被快速识别。',
    concern: '背景偏长且关键决策不突出，可能影响高压沟通中的信息效率。',
    followUpProbe: '如果只能用三句话说明冲突、你的决定和结果，你会怎么讲？',
    scoreRationale: '表达可跟随但重点不够集中，尚未达到清晰有力的水平。',
  },
};

/** 面试官单题评分的三个评分档位。 */
export const interviewerCardAssessmentFixtures: Record<
  'high' | 'medium' | 'low',
  SingleCardReadyFixture<InterviewerCardAssessmentPromptOutput>
> = {
  high: {
    derived: { scoreBand: '表现扎实', totalScore: 93 },
    output: {
      assessment: {
        dimensions: {
          relevance: {
            score: 97,
            evidence: '直接回应了高压冲突的处理方法与结果。',
            detail: INTERVIEWER_DETAILS.relevance,
          },
          reliability: {
            score: 95,
            evidence: '行动与结果前后一致，决策依据符合场景。',
            detail: INTERVIEWER_DETAILS.reliability,
          },
          coverage: {
            score: 92,
            evidence: '覆盖冲突、判断、协调、结果和反思。',
            detail: INTERVIEWER_DETAILS.coverage,
          },
          substantiation: {
            score: 88,
            evidence: '用交付时间、客户反馈和返工变化支撑结论。',
            detail: INTERVIEWER_DETAILS.substantiation,
          },
          clarity: {
            score: 96,
            evidence: '表达结构清晰，个人贡献和团队结果区分明确。',
            detail: INTERVIEWER_DETAILS.clarity,
          },
        },
        summary: '候选人展示了在高压冲突中稳定判断、协调利益并推动结果的能力。',
        competencySignals: [
          {
            competency: '复杂冲突处理',
            signal: 'positive',
            evidence: '能将争议转化为共同验收指标并推动落地。',
          },
          {
            competency: '客户沟通',
            signal: 'positive',
            evidence: '对关键取舍给出了可理解的解释与风险管理。',
          },
        ],
        riskFlags: [],
        suggestedDecision: 'pass',
        decisionRationale:
          '当前证据足以支持本题通过，下一题应换到新能力主题而非重复验证。',
      },
      nextQuestion: {
        questionText: '请举例说明你如何在信息不完整时做出高影响决策？',
        rationale: '当前已验证协作能力，下一步应扩展到不确定环境中的决策质量。',
        evaluationFocus: [
          '能否识别关键信息缺口',
          '能否管理可逆与不可逆风险',
          '能否根据新信息调整决策',
        ],
        difficulty: 'advanced',
        referenceAnswer: {
          summary: '用有限信息设定决策门槛、风险边界和反馈机制。',
          keyPoints: ['信息分级', '可逆性', '风险对冲', '反馈迭代'],
          explanation:
            '优质回答应说明当时掌握的信息、未知项、决策门槛以及后续校正过程。',
        },
      },
    },
  },
  medium: {
    derived: { scoreBand: '部分命中', totalScore: 69 },
    output: {
      assessment: {
        dimensions: {
          relevance: {
            score: 80,
            evidence: '回答直接讨论冲突处理，但对关键利益判断说明不足。',
            detail: INTERVIEWER_DETAILS.relevance,
          },
          reliability: {
            score: 75,
            evidence: '主要行动合理，但没有解释为什么选择该协调方式。',
            detail: INTERVIEWER_DETAILS.reliability,
          },
          coverage: {
            score: 65,
            evidence: '有背景和行动，但缺少结果、取舍与事后反思。',
            detail: INTERVIEWER_DETAILS.coverage,
          },
          substantiation: {
            score: 55,
            evidence: '只提到“最后达成一致”，没有可验证结果。',
            detail: INTERVIEWER_DETAILS.substantiation,
          },
          clarity: {
            score: 75,
            evidence: '主线基本清晰，但背景偏长且决策点不够突出。',
            detail: INTERVIEWER_DETAILS.clarity,
          },
        },
        summary:
          '候选人能说明冲突处理的基本方向，但当前证据不足以确认其在复杂高压场景中的稳定性。',
        competencySignals: [
          {
            competency: '客户沟通',
            signal: 'positive',
            evidence: '能说明对齐目标和处理分歧的基本方法。',
          },
          {
            competency: '复杂冲突处理',
            signal: 'insufficient',
            evidence: '只有原则性描述，缺少高压场景下的真实行动与结果。',
          },
        ],
        riskFlags: ['高压冲突中的实际行动证据不足'],
        suggestedDecision: 'follow_up',
        decisionRationale:
          '基础判断和沟通方向可用，但需要通过真实边界场景验证其行动深度与稳定性。',
      },
      nextQuestion: {
        questionText: '请举例说明你如何处理一次高压的跨团队冲突？',
        rationale:
          '当前回答只有原则，需要验证复杂场景下的真实行动、结果与反思。',
        evaluationFocus: [
          '能否识别冲突中的核心利益',
          '能否给出可执行的协商步骤',
          '能否说明结果与反思',
        ],
        difficulty: 'intermediate',
        referenceAnswer: {
          summary: '用 STAR 结构说明冲突判断、协商行动和结果。',
          keyPoints: ['冲突背景', '个人行动', '量化结果', '复盘改进'],
          explanation: '优质回答应展示完整情境、个人行动、可验证结果与反思。',
        },
      },
    },
  },
  low: {
    derived: { scoreBand: '存在关键缺口', totalScore: 36 },
    output: {
      assessment: {
        dimensions: {
          relevance: {
            score: 65,
            evidence: '只表达了重视沟通，未回应具体冲突。',
            detail: INTERVIEWER_DETAILS.relevance,
          },
          reliability: {
            score: 40,
            evidence: '没有具体行动支撑，无法判断方案是否可行。',
            detail: INTERVIEWER_DETAILS.reliability,
          },
          coverage: {
            score: 30,
            evidence: '未说明自己的职责、行动、结果或反思。',
            detail: INTERVIEWER_DETAILS.coverage,
          },
          substantiation: {
            score: 15,
            evidence: '没有事例、数据、结果或他人反馈支撑结论。',
            detail: INTERVIEWER_DETAILS.substantiation,
          },
          clarity: {
            score: 35,
            evidence: '观点反复且没有主线，难以识别关键信息。',
            detail: INTERVIEWER_DETAILS.clarity,
          },
        },
        summary:
          '当前回答未提供可用的冲突处理证据，不能仅凭沟通态度判断相关岗位能力。',
        competencySignals: [
          {
            competency: '客户沟通',
            signal: 'insufficient',
            evidence: '只表达重视沟通，没有展示如何达成对齐。',
          },
          {
            competency: '复杂冲突处理',
            signal: 'negative',
            evidence: '未能识别关键利益，也没有提供可执行处理步骤。',
          },
        ],
        riskFlags: ['岗位关键场景缺少可验证经验', '回答可能停留在原则层面'],
        suggestedDecision: 'risk',
        decisionRationale:
          '当前回答缺少最低可用证据，应先用一个受限的具体场景确认是表达问题还是能力风险。',
      },
      nextQuestion: {
        questionText:
          '假设客户临时要求提前交付，但团队判断质量风险不可接受，你会如何处理？',
        rationale:
          '与其继续要求空泛经历，不如用边界明确的情境题观察实际判断与沟通步骤。',
        evaluationFocus: [
          '是否先识别不可妥协风险',
          '是否提供分阶段或降范围方案',
          '是否建立双方可验收的承诺',
        ],
        difficulty: 'intermediate',
        referenceAnswer: {
          summary: '先量化风险，再提供可交换的范围、时间或质量方案。',
          keyPoints: ['风险边界', '需求分级', '替代方案', '验收承诺'],
          explanation:
            '优质回答不是简单拒绝或迎合，而是将不可接受风险与可交换条件说清。',
        },
      },
    },
  },
};
