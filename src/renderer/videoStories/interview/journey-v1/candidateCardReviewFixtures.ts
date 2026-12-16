// 面试者单卡复盘的高、中、低分正式契约 fixture。
import type {
  CandidateCardReviewPromptOutput,
  CandidateDimensionDetail,
  SingleCardDimensionId,
  SingleCardReadyFixture,
} from './singleCardReadyContracts';

/** 默认 Story 逐维展示的生产级面试者诊断。 */
const CANDIDATE_DETAILS: Record<
  SingleCardDimensionId,
  CandidateDimensionDetail
> = {
  relevance: {
    strength: '回答始终围绕跨团队协作展开，听者能够快速识别主题和基本立场。',
    gap: '开头没有明确冲突目标与个人责任，导致后续行动缺少清晰的问题锚点。',
    improvementAction: '首句用“目标冲突 + 我的职责”限定问题，再展开具体行动。',
    rewriteExample:
      '项目进入交付阶段时，产品与研发对优先级产生冲突，我负责在不推迟核心上线时间的前提下推动双方形成共同方案。',
  },
  reliability: {
    strength:
      '提出先对齐目标再小范围验证，行动顺序符合复杂协作场景的基本规律。',
    gap: '没有说明为什么选择试点，也没有交代方案失败时的退出条件，判断依据不够完整。',
    improvementAction: '补充决策依据、风险边界以及试点未达标时采用的备选路径。',
    rewriteExample:
      '我先比较全面切换与小范围试点的风险，决定用一周试点验证；若关键指标未改善，就回退并采用双方事先确认的备选方案。',
  },
  coverage: {
    strength: '已经交代参与方、协调动作和大致方向，具备完整案例的基本骨架。',
    gap: '个人职责、关键取舍、最终结果和事后复盘没有形成闭环。',
    improvementAction:
      '按“职责—判断—行动—结果—反思”补齐缺失信息，每部分只保留关键一句。',
    rewriteExample:
      '我负责推进共同验收标准，先澄清双方不可妥协项，再组织试点并跟踪结果，最终按期交付；事后把这套对齐机制写入协作流程。',
  },
  substantiation: {
    strength: '回答提到了试点和达成一致，已经出现可以继续补强的证据节点。',
    gap: '没有数据、结果变化或他人反馈，个人行动与最终成效之间无法核对。',
    improvementAction:
      '补充一个真实结果指标，并明确该变化如何由自己的行动推动。',
    rewriteExample:
      '我推动双方用共同指标验收，试点后返工率下降约三成，关键需求按原计划上线，双方随后沿用了同一套评审机制。',
  },
  clarity: {
    strength: '表达顺序基本可跟随，主要参与方和协作方向能够被听者理解。',
    gap: '背景铺陈偏长，关键判断与个人行动没有通过层次或转折突出。',
    improvementAction:
      '压缩背景，用“因此、我决定、结果”三个信号词突出判断主线。',
    rewriteExample:
      '双方争议集中在优先级，因此我先统一验收目标；我决定用小范围试点降低风险，结果证明方案可行并按期完成核心交付。',
  },
};

/** 面试者单卡复盘的三个评分档位。 */
export const candidateCardReviewFixtures: Record<
  'high' | 'medium' | 'low',
  SingleCardReadyFixture<CandidateCardReviewPromptOutput>
> = {
  high: {
    derived: { scoreBand: '表现扎实', totalScore: 93 },
    output: {
      intent: '考察如何在复杂项目中推动跨团队协作并交付结果。',
      expectedCapabilities: ['目标对齐', '利益协调', '执行推进', '复盘改进'],
      dimensions: {
        relevance: {
          score: 97,
          evidence: '直接围绕跨团队协作展开，没有偏离问题。',
          detail: CANDIDATE_DETAILS.relevance,
        },
        reliability: {
          score: 95,
          evidence: '行动、决策与结果前后一致，取舍说明合理。',
          detail: CANDIDATE_DETAILS.reliability,
        },
        coverage: {
          score: 92,
          evidence: '完整覆盖背景、目标、行动、结果和复盘。',
          detail: CANDIDATE_DETAILS.coverage,
        },
        substantiation: {
          score: 88,
          evidence: '用时间、转化率和交付结果支撑关键判断。',
          detail: CANDIDATE_DETAILS.substantiation,
        },
        clarity: {
          score: 96,
          evidence: '采用清晰的情境—行动—结果结构，重点明确。',
          detail: CANDIDATE_DETAILS.clarity,
        },
      },
      overall: {
        summary:
          '回答不仅描述了协作过程，还用具体决策和可验证结果证明了个人贡献。',
        fullRewriteExample:
          '项目进入交付阶段时，产品与研发对优先级产生冲突，我负责在不推迟核心上线时间的前提下推动双方形成共同方案。我先梳理双方不可妥协项，把争议转成共同验收指标，再比较全面切换和小范围试点的风险，最终决定用一周试点验证。试点期间我每天同步数据和风险，发现偏差后及时收窄范围，最终核心需求按原计划上线，返工率也明显下降。事后我把共同指标、退出条件和复盘节奏整理成协作模板，供后续项目直接复用。',
      },
      reviewFocus: '备选方案与边界判断',
      priority: 'low',
    },
  },
  medium: {
    derived: { scoreBand: '部分命中', totalScore: 69 },
    output: {
      intent: '考察如何在复杂项目中推动跨团队协作并交付结果。',
      expectedCapabilities: ['目标对齐', '利益协调', '执行推进', '复盘改进'],
      dimensions: {
        relevance: {
          score: 80,
          evidence: '回答紧扣跨团队协作，但对最终目标的说明较弱。',
          detail: CANDIDATE_DETAILS.relevance,
        },
        reliability: {
          score: 75,
          evidence: '主要行动前后一致，但决策依据和取舍未完全说清。',
          detail: CANDIDATE_DETAILS.reliability,
        },
        coverage: {
          score: 65,
          evidence: '说明了背景和行动，遗漏冲突处理、结果和复盘。',
          detail: CANDIDATE_DETAILS.coverage,
        },
        substantiation: {
          score: 55,
          evidence: '缺少数据、具体结果或他人反馈，个人贡献不够可验证。',
          detail: CANDIDATE_DETAILS.substantiation,
        },
        clarity: {
          score: 75,
          evidence: '表达基本有序，但背景偏长，最关键的行动不够突出。',
          detail: CANDIDATE_DETAILS.clarity,
        },
      },
      overall: {
        summary:
          '回答方向正确，能说明基本协作过程，但个人决策、可验证结果和反思仍不足。',
        fullRewriteExample:
          '项目交付前，产品希望继续增加范围，研发担心质量和时间失控，我负责推动双方在上线目标上达成一致。我先分别确认双方最重要的诉求，把需求拆成必须上线、可以延后和需要验证三类，再组织双方用共同指标评估优先级。对于争议最大的部分，我建议先做小范围试点并约定退出条件，试点数据达到标准后再扩大实施。最终核心需求按期上线，返工也有所减少。回顾这次协作，我会在回答中补充更准确的结果数据，并说明如果试点失败会采用什么备选方案。',
      },
      reviewFocus: '个人行动与结果证据',
      priority: 'high',
    },
  },
  low: {
    derived: { scoreBand: '存在关键缺口', totalScore: 36 },
    output: {
      intent: '考察如何在复杂项目中推动跨团队协作并交付结果。',
      expectedCapabilities: ['目标对齐', '利益协调', '执行推进', '复盘改进'],
      dimensions: {
        relevance: {
          score: 65,
          evidence: '提到了团队合作，但没有回应具体冲突和推进过程。',
          detail: CANDIDATE_DETAILS.relevance,
        },
        reliability: {
          score: 40,
          evidence: '只有原则性描述，缺少可验证行动，无法判断方案是否可行。',
          detail: CANDIDATE_DETAILS.reliability,
        },
        coverage: {
          score: 30,
          evidence: '未覆盖个人职责、关键行动、结果和反思。',
          detail: CANDIDATE_DETAILS.coverage,
        },
        substantiation: {
          score: 15,
          evidence: '没有事例、数据或结果支撑，结论停留在口号层面。',
          detail: CANDIDATE_DETAILS.substantiation,
        },
        clarity: {
          score: 35,
          evidence: '背景和观点反复切换，听者难以识别主线。',
          detail: CANDIDATE_DETAILS.clarity,
        },
      },
      overall: {
        summary:
          '回答只表达了重视协作的态度，未展示处理复杂协作问题的真实判断和结果。',
        fullRewriteExample:
          '我会选择一次真实的跨团队协作经历重新回答：当时两个团队对交付优先级存在分歧，我负责协调双方并保证关键任务按期完成。我先分别了解各自的目标和限制，再把争议拆成可以验证的具体问题，组织双方确认共同的验收标准。随后我跟进关键任务和风险，在出现偏差时及时调整范围并同步影响。最终团队完成了核心交付，也形成了后续可以复用的对齐方式。正式回答时，我还需要补上真实项目中的具体结果和自己的反思，避免只停留在重视沟通的态度上。',
      },
      reviewFocus: '用真实案例建立 STAR 回答主线',
      priority: 'high',
    },
  },
};
