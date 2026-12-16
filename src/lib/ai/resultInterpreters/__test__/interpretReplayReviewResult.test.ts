import { describe, expect, it } from 'vitest';

import {
  interpretReplayCardReviewResult,
  interpretReplaySessionReviewResult,
} from '../interpretReplayReviewResult';

describe('interpretReplayReviewResult', () => {
  it('preserves the complete candidate five-dimension review and normalizes scores to multiples of five', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察复杂协作中的判断与推进能力',
        expectedCapabilities: ['目标对齐', '执行推进'],
        dimensions: {
          relevance: {
            score: 83,
            evidence: '回答始终围绕跨团队冲突展开。',
            detail: {
              strength: '主题明确。',
              gap: '开头缺少个人职责。',
              improvementAction: '首句说明职责。',
              rewriteExample: '我负责推动双方形成共同目标。',
            },
          },
          reliability: { score: 101, evidence: '行动与结果前后一致。' },
          coverage: { score: 62, evidence: '遗漏了结果和复盘。' },
          substantiation: { score: -3, evidence: '没有事实或数据支撑。' },
          clarity: { score: 77, evidence: '表达主线基本清晰。' },
        },
        overall: {
          summary: '方向正确，但证据和闭环不足。',
          fullRewriteExample: '我负责协调双方目标，通过小范围试点验证方案并推动交付。',
        },
        reviewFocus: '补齐个人行动与结果证据',
        priority: 'high',
      }),
    });

    expect(result.dimensions).toMatchObject({
      relevance: {
        score: 85,
        evidence: '回答始终围绕跨团队冲突展开。',
        detail: {
          strength: '主题明确。',
          gap: '开头缺少个人职责。',
          improvementAction: '首句说明职责。',
          rewriteExample: '我负责推动双方形成共同目标。',
        },
      },
      reliability: { score: 100, evidence: '行动与结果前后一致。' },
      coverage: { score: 60, evidence: '遗漏了结果和复盘。' },
      substantiation: { score: 0, evidence: '没有事实或数据支撑。' },
      clarity: { score: 75, evidence: '表达主线基本清晰。' },
    });
    expect(result.overall).toEqual({
      summary: '方向正确，但证据和闭环不足。',
      fullRewriteExample: '我负责协调双方目标，通过小范围试点验证方案并推动交付。',
    });
  });

  it('keeps valid fields independently when candidate dimension insight is partial or malformed', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察表达质量',
        dimensions: {
          relevance: {
            score: 70,
            evidence: { invalid: true },
            detail: {
              strength: '能够回应主题。',
              gap: 42,
              improvementAction: '补充问题目标。',
            },
          },
          reliability: 'invalid',
          clarity: {
            evidence: '表达顺序可以跟随。',
            detail: { rewriteExample: '先说结论，再说明依据。' },
          },
          unknownDimension: { score: 100, evidence: '不得进入内部结果。' },
        },
        overall: { summary: '信息不完整，但仍有可用诊断。' },
        reviewFocus: '先补齐回答结构',
        priority: 'medium',
      }),
    });

    expect(result.dimensions).toEqual({
      relevance: {
        score: 70,
        detail: {
          strength: '能够回应主题。',
          improvementAction: '补充问题目标。',
        },
      },
      clarity: {
        evidence: '表达顺序可以跟随。',
        detail: { rewriteExample: '先说结论，再说明依据。' },
      },
    });
    expect(result.overall).toEqual({
      summary: '信息不完整，但仍有可用诊断。',
    });
  });

  it('保留弱模型数组 reviewFocus 和全局复盘，但不猜测无标签维度数组', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察结构化表达与问题分析能力',
        expectedCapabilities: ['切题表达', '论据组织'],
        dimensions: [
          {
            score: 75,
            evidence: '回答能够围绕问题展开。',
            detail: { strength: '主线明确。' },
          },
        ],
        overall: {
          summary: '回答方向基本正确，但关键证据仍不完整。',
          fullRewriteExample: '我会先说明结论，再补充依据和边界。',
        },
        reviewFocus: ['补充可核对的事实依据', '明确行动与结果之间的关系'],
        priority: 'high',
      }),
    });

    expect(result.reviewFocus).toBe(
      '补充可核对的事实依据\n明确行动与结果之间的关系'
    );
    expect(result.overall).toEqual({
      summary: '回答方向基本正确，但关键证据仍不完整。',
      fullRewriteExample: '我会先说明结论，再补充依据和边界。',
    });
    expect(result.dimensions).toBeUndefined();
  });

  it('按明确维度键恢复弱模型返回的标量分数且不虚构证据', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        dimensions: {
          relevance: 95,
          reliability: 90,
          coverage: 85,
          substantiation: 75,
          clarity: 80,
        },
        overall: { summary: '回答方向正确，但缺少技术细节。' },
        reviewFocus: '补充实施细节。',
      }),
    });

    expect(result.dimensions).toEqual({
      relevance: { score: 95 },
      reliability: { score: 90 },
      coverage: { score: 85 },
      substantiation: { score: 75 },
      clarity: { score: 80 },
    });
    expect(result.dimensions?.relevance).not.toHaveProperty('evidence');
  });

  it('保留弱模型顶层通用洞察但不复制到五个维度', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        dimensions: {
          relevance: 90,
          reliability: 85,
          coverage: 75,
          substantiation: 70,
          clarity: 88,
        },
        details: {
          strength: '缓存策略描述较完整。',
          gap: '缺少底层数据类型分析。',
          improvementAction: '补充数据类型选择依据。',
          rewriteExample: '先说明数据特征，再选择缓存策略。',
        },
      }),
    });

    expect(result.globalDetail).toEqual({
      strength: '缓存策略描述较完整。',
      gap: '缺少底层数据类型分析。',
      improvementAction: '补充数据类型选择依据。',
      rewriteExample: '先说明数据特征，再选择缓存策略。',
    });
    expect(result.dimensions?.relevance).toEqual({ score: 90 });
    expect(result.dimensions?.reliability).toEqual({ score: 85 });
    expect(result.dimensions?.coverage).toEqual({ score: 75 });
    expect(result.dimensions?.substantiation).toEqual({ score: 70 });
    expect(result.dimensions?.clarity).toEqual({ score: 90 });
  });

  it('keeps candidate assessment visible when replay card top-level fields are missing', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        cardId: 'card_1783100062513_phuxja',
        questionText: '请解释 Redis 热键冷键和 LRU。',
        candidateAssessment: {
          correctness: 'partial',
          strengths: '能说明热键、冷键和 TTL 的基本方向。',
          weaknesses: '缺少 LRU 策略和具体工程实现。',
          gapAnalysis: '回答停留在概念层，没有覆盖内存淘汰策略。',
        },
      }),
    });

    expect(result).toMatchObject({
      intent: '',
      expectedCapabilities: [],
      reviewFocus: '',
      candidateAssessment: {
        correctness: 'partial',
        strengths: ['能说明热键、冷键和 TTL 的基本方向。'],
        weaknesses: ['缺少 LRU 策略和具体工程实现。'],
        gapAnalysis: '回答停留在概念层，没有覆盖内存淘汰策略。',
        improvementAdvice: [],
      },
    });
    expect(result).not.toHaveProperty('priority');
  });

  it('keeps replay session visible when only summary-like fields are returned', () => {
    const result = interpretReplaySessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '本轮复盘可用，但模型缺少部分结构化字段。',
        priorityCards: [
          {
            cardId: 'card-1',
            reason: '回答缺少工程细节。',
          },
        ],
      }),
    });

    expect(result).toMatchObject({
      overallSummary: '本轮复盘可用，但模型缺少部分结构化字段。',
      capabilityThemes: [],
      strengths: [],
      weaknesses: [],
      nextStudyPlan: [],
    });
    expect(result.priorityCards).toEqual([
      {
        cardId: 'card-1',
        reason: '回答缺少工程细节。',
        reviewFocus: '',
        priority: 'medium',
      },
    ]);
  });

  it('rejects replay session output that is actually a card review schema', () => {
    expect(() =>
      interpretReplaySessionReviewResult({
        rawText: JSON.stringify({
          cardId: 'card_1783000084805_d1wl12',
          inputCompleteness: 'with_candidate_answer',
          intent: '技术概念理解',
          expectedCapabilities: ['对技术概念进行描述'],
          candidateAssessment: {
            correctness: 'correct',
            strengths: ['能说明基本用途'],
            weaknesses: ['缺少细节'],
            gapAnalysis: '需要补充实现机制',
            improvementAdvice: ['补充代码示例'],
          },
          reviewFocus: '候选人对阿梅纳技术的理解程度',
          priority: 'medium',
        }),
      })
    ).toThrow('invalid_replay_session_review');
  });

  it('rejects an empty card review that has no usable business fields', () => {
    expect(() =>
      interpretReplayCardReviewResult({ rawText: JSON.stringify({}) })
    ).toThrow('invalid_replay_card_review');
  });

  it('rejects an empty session review that has no usable business fields', () => {
    expect(() =>
      interpretReplaySessionReviewResult({ rawText: JSON.stringify({}) })
    ).toThrow('invalid_replay_session_review');
  });

  it('keeps visible card review fields when optional assessment fields are malformed', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察候选人是否理解缓存失效边界',
        expectedCapabilities: '解释缓存收益\n说明失效条件',
        reviewFocus: '补齐依赖变化后的重新计算',
        priority: '紧急',
        candidateAssessment: {
          correctness: '基本正确',
          strengths: '能说明缓存收益',
          weaknesses: 123,
          gapAnalysis: ['缺少失效边界', '缺少工程案例'],
          improvementAdvice: '补充依赖变化示例',
        },
      }),
    });

    expect(result).toMatchObject({
      intent: '考察候选人是否理解缓存失效边界',
      expectedCapabilities: ['解释缓存收益', '说明失效条件'],
      reviewFocus: '补齐依赖变化后的重新计算',
      priority: 'high',
      candidateAssessment: {
        correctness: 'partial',
        strengths: ['能说明缓存收益'],
        weaknesses: [],
        gapAnalysis: '缺少失效边界\n缺少工程案例',
        improvementAdvice: ['补充依赖变化示例'],
      },
    });
  });

  it('keeps card review visible when candidate assessment cannot be recovered', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察候选人是否理解状态更新',
        expectedCapabilities: ['解释闭包', '说明更新时机'],
        reviewFocus: '复习 React 状态快照',
        priority: 'medium',
        candidateAssessment: {
          correctness: 123,
        },
      }),
    });

    expect(result).toMatchObject({
      intent: '考察候选人是否理解状态更新',
      expectedCapabilities: ['解释闭包', '说明更新时机'],
      reviewFocus: '复习 React 状态快照',
      priority: 'medium',
    });
    expect(result.candidateAssessment).toBeUndefined();
  });

  it('keeps visible session review fields when priority card entries are partial', () => {
    const result = interpretReplaySessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '整体表达可用，但细节不足。',
        capabilityThemes: 'React 缓存\n工程案例',
        strengths: '能够识别核心场景',
        weaknesses: ['缺少边界条件'],
        priorityCards: [
          {
            cardId: 'card-1',
            reason: ['依赖边界不足'],
            priority: '中',
          },
          {
            reason: '缺少卡片 ID 的异常项不应拖垮整轮结果',
          },
        ],
        nextStudyPlan: '补齐 useMemo 失效案例',
      }),
    });

    expect(result).toMatchObject({
      overallSummary: '整体表达可用，但细节不足。',
      capabilityThemes: ['React 缓存', '工程案例'],
      strengths: ['能够识别核心场景'],
      weaknesses: ['缺少边界条件'],
      nextStudyPlan: ['补齐 useMemo 失效案例'],
    });
    expect(result.priorityCards).toEqual([
      {
        cardId: 'card-1',
        reason: '依赖边界不足',
        reviewFocus: '',
        priority: 'medium',
      },
    ]);
  });

  it('preserves object arrays and card-keyed priority entries for shared display', () => {
    const result = interpretReplaySessionReviewResult({
      rawText: JSON.stringify({
        capabilityThemes: [
          {
            themeName: '系统架构设计',
            strengths: ['高并发处理'],
            weaknesses: ['方案细节不足'],
          },
        ],
        priorityCards: {
          'card-1': {
            reason: '缺少容量估算。',
            reviewFocus: '补齐压测与容量规划。',
            priority: 'high',
          },
        },
        nextStudyPlan: [
          {
            planType: '技术学习',
            goals: ['学习内存优化'],
            resources: ['官方文档'],
          },
        ],
      }),
    });

    expect(result.capabilityThemes).toEqual([
      expect.objectContaining({ themeName: '系统架构设计' }),
    ]);
    expect(result.priorityCards).toEqual([
      {
        cardId: 'card-1',
        reason: '缺少容量估算。',
        reviewFocus: '补齐压测与容量规划。',
        priority: 'high',
      },
    ]);
    expect(result.nextStudyPlan).toEqual([
      expect.objectContaining({ planType: '技术学习' }),
    ]);
  });

  it('keeps a card review when its optional capability list and priority are malformed', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察候选人是否理解缓存失效边界。',
        expectedCapabilities: 42,
        reviewFocus: '补齐缓存一致性和淘汰策略。',
        priority: '需要重点关注',
      }),
    });

    expect(result).toEqual({
      intent: '考察候选人是否理解缓存失效边界。',
      expectedCapabilities: [],
      reviewFocus: '补齐缓存一致性和淘汰策略。',
    });
  });

  it('limits expected capabilities to the prompt contract maximum', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察综合能力',
        expectedCapabilities: ['一', '二', '三', '四', '五'],
        reviewFocus: '优先复习关键能力',
        priority: 'medium',
      }),
    });

    expect(result.expectedCapabilities).toEqual(['一', '二', '三', '四']);
  });

  it('recovers five scored dimensions when later text corrupts their parent object', () => {
    const rawText = `{
      "dimensions": {
        "relevance": {"score":95,"evidence":"完全切题","detail":{"strength":"直接回应问题"}},
        "reliability": {"score":90,"evidence":"方案基本可靠","detail":{"gap":"缺少实施步骤"}},
        "coverage": {"score":85,"evidence":"覆盖两个关键点","detail":{"improvementAction":"补充边界分析"}},
        "substantiation": {"score":75,"evidence":"有策略说明","detail":{"gap":"缺少量化依据"}},
        "clarity": {"score":90,"evidence":"表达清楚","detail":{"strength":"结构紧凑"}},
      "overall": {"summary":"首次总结","fullRewriteExample":"损坏的改写“}}",
      "candidateAnswerText":"候选人的原回答"
    },
    "overall":{"summary":"最终有效总结","fullRewriteExample":"完整改写内容"}
    }`;

    const result = interpretReplayCardReviewResult({ rawText });

    expect(result.dimensions).toEqual({
      relevance: {
        score: 95,
        evidence: '完全切题',
        detail: { strength: '直接回应问题' },
      },
      reliability: {
        score: 90,
        evidence: '方案基本可靠',
        detail: { gap: '缺少实施步骤' },
      },
      coverage: {
        score: 85,
        evidence: '覆盖两个关键点',
        detail: { improvementAction: '补充边界分析' },
      },
      substantiation: {
        score: 75,
        evidence: '有策略说明',
        detail: { gap: '缺少量化依据' },
      },
      clarity: {
        score: 90,
        evidence: '表达清楚',
        detail: { strength: '结构紧凑' },
      },
    });
    expect(result.overall).toEqual({
      summary: '最终有效总结',
      fullRewriteExample: '完整改写内容',
    });
  });

  it('recovers the complete review from the reported valid cascading dimension nesting', () => {
    const rawText = JSON.stringify({
      intent: '考察内存优化方案能力',
      expectedCapabilities: ['识别关键约束', '说明方案依据'],
      dimensions: {
        relevance: {
          score: 95,
          evidence: '直接回应题目。',
          detail: { strength: '结论切题。' },
          reliability: {
            score: 85,
            evidence: '方案基本可靠。',
            detail: { gap: '缺少技术边界。' },
            coverage: {
              score: 75,
              evidence: '覆盖主要方案。',
              detail: { improvementAction: '补充验证环节。' },
              substantiation: {
                score: 70,
                evidence: '缺少量化依据。',
                detail: { gap: '缺少测试数据。' },
                clarity: {
                  score: 90,
                  evidence: '表达清晰。',
                  detail: { strength: '结构完整。' },
                  overall: {
                    summary: '框架完整但深度不足。',
                    fullRewriteExample: '这是完整改写。',
                  },
                  reviewFocus: '深化数据类型和缓存策略分析',
                  priority: 'high',
                },
              },
            },
          },
        },
      },
    });

    const result = interpretReplayCardReviewResult({ rawText });

    expect(Object.keys(result.dimensions ?? {})).toEqual([
      'relevance',
      'reliability',
      'coverage',
      'substantiation',
      'clarity',
    ]);
    expect(result.dimensions?.clarity).toEqual({
      score: 90,
      evidence: '表达清晰。',
      detail: { strength: '结构完整。' },
    });
    expect(result.overall).toEqual({
      summary: '框架完整但深度不足。',
      fullRewriteExample: '这是完整改写。',
    });
    expect(result.reviewFocus).toBe('深化数据类型和缓存策略分析');
    expect(result.priority).toBe('high');
  });

  it('recovers a generated full rewrite from a misplaced overall detail wrapper', () => {
    const rawText = `{
      "dimensions": {
        "coverage": {"score":85,"evidence":"覆盖关键方面","detail":{"strength":"优点","gap":"仍可补充","improvementAction":"完善内容"}},
        "substantiation": {"score":75,"evidence":"提供了示例","detail":{"strength":"良好","gap":"缺少上下文","improvementAction":"补充解释"}},
        "overall": {"score":92,"detail":{"summary":"整体质量较高","fullRewriteExample":"这是模型实际生成的完整改写内容。”}}}}}}, "
      }
    }`;

    const result = interpretReplayCardReviewResult({ rawText });

    expect(result.dimensions?.coverage?.detail?.rewriteExample).toBeUndefined();
    expect(
      result.dimensions?.substantiation?.detail?.rewriteExample
    ).toBeUndefined();
    expect(result.overall).toEqual({
      summary: '整体质量较高',
      fullRewriteExample: '这是模型实际生成的完整改写内容。',
    });
  });

  it('keeps a session review when one optional top-level list has an invalid shape', () => {
    const result = interpretReplaySessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '整体表达清晰，但工程细节仍需补齐。',
        capabilityThemes: 42,
        strengths: ['能说明核心方案'],
        weaknesses: ['缺少落地案例'],
      }),
    });

    expect(result).toEqual({
      overallSummary: '整体表达清晰，但工程细节仍需补齐。',
      capabilityThemes: [],
      strengths: ['能说明核心方案'],
      weaknesses: ['缺少落地案例'],
      priorityCards: [],
      nextStudyPlan: [],
    });
  });
});
