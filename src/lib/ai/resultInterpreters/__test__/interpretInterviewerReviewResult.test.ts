import { describe, expect, it } from 'vitest';
import {
  interpretCandidateAssessmentResult,
  interpretInterviewerSessionReviewResult,
  interpretInterviewerSessionReviewV2Result,
  interpretNextQuestionSuggestionResult,
} from '../interpretInterviewerReviewResult';

describe('interpretInterviewerReviewResult', () => {
  it('独立换题保留完整建卡字段并拒绝缺少考察重点的草稿', () => {
    expect(
      interpretNextQuestionSuggestionResult({
        questionText: '请说明缓存失效策略。',
        rationale: '继续验证边界处理。',
        evaluationFocus: ['失效条件', '一致性风险'],
        difficulty: 'advanced',
        referenceAnswer: {
          summary: '根据一致性要求选择失效策略。',
          keyPoints: ['TTL', '主动失效', '版本号'],
          explanation: '需要说明适用边界和失败恢复。',
        },
      })
    ).toMatchObject({
      evaluationFocus: ['失效条件', '一致性风险'],
      difficulty: 'advanced',
    });

    expect(() =>
      interpretNextQuestionSuggestionResult({
        questionText: '请说明缓存失效策略。',
        rationale: '继续验证边界处理。',
        referenceAnswer: {
          summary: '说明 TTL。',
          keyPoints: ['TTL'],
          explanation: '说明失效条件。',
        },
      })
    ).toThrow('invalid_next_question_suggestion');

    expect(() =>
      interpretNextQuestionSuggestionResult({
        questionText: '请说明缓存失效策略。',
        rationale: '继续验证边界处理。',
        evaluationFocus: ['失效条件'],
        difficulty: 'advanced',
        referenceAnswer: {
          summary: '根据一致性要求选择失效策略。',
          keyPoints: [],
          explanation: '需要说明适用边界和失败恢复。',
        },
      })
    ).toThrow('invalid_next_question_suggestion');

    expect(() =>
      interpretNextQuestionSuggestionResult({
        rawText: `{
          "questionText": "请说明缓存失效策略。",
          "rationale": "验证边界。",
          "evaluationFocus": ["失效条件"],
          "difficulty": "advanced",
          "referenceAnswer": {
            "summary": "定义失效条件。",
            "keyPoints": ["TTL", "主动失效", "版本号"],
            "explanation": "完整解释。",
            "explanation": "重复解释。"
          }
        }`,
      })
    ).toThrow('invalid_next_question_suggestion');
  });

  it('keeps interviewer assessment visible when next question is omitted and assessment fields are partial', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: 'partial',
          score: 68,
          summary: '候选人回答覆盖部分缓存策略。',
          strengths: '能说明热键和 TTL。',
          weaknesses: '缺少 LRU 和冷键治理细节。',
        },
      }),
    });

    expect(result.assessment).toMatchObject({
      correctness: 'partial',
      score: 68,
      summary: '候选人回答覆盖部分缓存策略。',
      strengths: ['能说明热键和 TTL。'],
      weaknesses: ['缺少 LRU 和冷键治理细节。'],
      gapAnalysis: '',
      followUpAdvice: [],
      capabilityScores: [],
      riskFlags: [],
      suggestedDecision: 'follow_up',
    });
    expect(result.nextQuestion).toEqual({
      questionText: '',
      referenceAnswer: {
        summary: '',
        keyPoints: [],
        explanation: '',
      },
      rationale: '',
    });
  });

  it('keeps interviewer session review visible when dimension summary is omitted', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '候选人整体可进入下一轮观察。',
        strengths: '表达较清楚。',
        hiringRecommendation: '需要进一步考察',
      }),
    });

    expect(result).toEqual({
      overallSummary: '候选人整体可进入下一轮观察。',
      dimensionSummary: [],
      strengths: ['表达较清楚。'],
      weaknesses: [],
      hiringRecommendation: 'mixed',
      hiringRecommendationDetail: '需要进一步考察',
      nextRoundAdvice: [],
    });
  });

  it('rejects interviewer session output that is actually a candidate assessment schema', () => {
    expect(() =>
      interpretInterviewerSessionReviewResult({
        rawText: JSON.stringify({
          assessment: {
            correctness: 'partial',
            score: 68,
            summary: '候选人回答覆盖部分缓存策略。',
            strengths: ['能说明热键'],
            weaknesses: ['缺少 LRU'],
          },
          nextQuestion: {
            questionText: '继续追问 Redis 缓存策略。',
          },
        }),
      })
    ).toThrow('invalid_interviewer_session_review');
  });

  it('parses candidate assessment and next question JSON', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: 'partial',
          score: 72,
          summary: '理解基本概念',
          strengths: ['答出缓存'],
          weaknesses: ['缺少依赖说明'],
          gapAnalysis: '没有说明依赖数组',
          followUpAdvice: ['追问依赖变化'],
          capabilityScores: [
            { name: 'React', score: 70, evidence: '答出 useMemo' },
          ],
          riskFlags: ['边界不足'],
          suggestedDecision: 'follow_up',
        },
        nextQuestion: {
          questionText: 'useMemo 和 React.memo 有什么区别？',
          referenceAnswer: {
            summary: '一个缓存值，一个缓存组件渲染',
            keyPoints: ['useMemo', 'React.memo'],
            explanation: '适用对象不同',
          },
          rationale: '继续考察性能优化边界',
        },
      }),
    });

    expect(result.assessment.score).toBe(72);
    expect(result.nextQuestion.questionText).toContain('React.memo');
  });

  it('逐字段保留新版五维评分、岗位信号和完整下一题建卡数据', () => {
    const dimension = {
      score: 83,
      evidence: '回答直接覆盖了题目核心。',
      detail: {
        positiveObservation: '能够明确说明主要判断。',
        concern: '退出条件仍不明确。',
        followUpProbe: '什么信号会让你终止方案？',
        scoreRationale: '方向正确但风险边界证据不足。',
      },
    };
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          dimensions: {
            relevance: dimension,
            reliability: { ...dimension, score: 76 },
            coverage: { ...dimension, score: 69 },
            substantiation: { ...dimension, score: 61 },
            clarity: { ...dimension, score: 79 },
          },
          summary: '回答具备基本决策框架，但结果证据仍需补齐。',
          competencySignals: [
            {
              competency: '风险判断',
              signal: 'mixed',
              evidence: '有试点意识，但没有退出条件。',
            },
          ],
          riskFlags: ['结果证据不足'],
          suggestedDecision: 'follow_up',
          decisionRationale: '追问退出条件可以补齐关键判断证据。',
        },
        nextQuestion: {
          questionText: '什么情况下你会终止试点？',
          rationale: '验证风险边界。',
          evaluationFocus: ['退出条件', '损失控制'],
          difficulty: 'intermediate',
          referenceAnswer: {
            summary: '定义退出阈值和回滚方案。',
            keyPoints: ['指标阈值', '回滚'],
            explanation: '应明确可观察信号。',
          },
        },
      }),
    });

    expect(result.assessment.dimensions?.relevance).toMatchObject({
      score: 85,
      evidence: '回答直接覆盖了题目核心。',
      detail: dimension.detail,
    });
    expect(result.assessment.competencySignals).toEqual([
      {
        competency: '风险判断',
        signal: 'mixed',
        evidence: '有试点意识，但没有退出条件。',
      },
    ]);
    expect(result.assessment.decisionRationale).toContain('关键判断证据');
    expect(result.nextQuestion).toMatchObject({
      evaluationFocus: ['退出条件', '损失控制'],
      difficulty: 'intermediate',
    });
  });

  it('下一题参考答案出现重复键时保留评分并废弃受污染草稿', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: `{
        "assessment": {
          "summary": "评分有效，下一题契约异常。",
          "suggestedDecision": "follow_up"
        },
        "nextQuestion": {
          "questionText": "请补充缓存失效策略。",
          "rationale": "补齐关键边界。",
          "evaluationFocus": ["失效条件"],
          "difficulty": "intermediate",
          "referenceAnswer": {
            "summary": "定义失效条件。",
            "keyPoints": ["主动失效", "版本号", "TTL"],
            "explanation": "先返回的完整解释。",
            "keyPoints": ["标签"],
            "explanation": "被覆盖的简短解释。"
          }
        }
      }`,
    });

    expect(result.assessment.summary).toBe('评分有效，下一题契约异常。');
    expect(result.nextQuestion).toEqual({
      questionText: '',
      referenceAnswer: { summary: '', keyPoints: [], explanation: '' },
      rationale: '',
    });
  });

  it('保留弱模型返回的部分新版维度而不伪造缺失维度', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          dimensions: {
            relevance: {
              score: 80,
              evidence: '回答围绕题目展开。',
            },
          },
          summary: '当前只形成部分评分。',
          suggestedDecision: 'follow_up',
        },
      }),
    });

    expect(Object.keys(result.assessment.dimensions ?? {})).toEqual([
      'relevance',
    ]);
    expect(result.assessment.dimensions?.clarity).toBeUndefined();
  });

  it('throws stable error for invalid candidate assessment', () => {
    expect(() =>
      interpretCandidateAssessmentResult({
        rawText: '{"assessment":{"score":999}}',
      })
    ).toThrow('invalid_interviewer_assessment');
  });

  it('normalizes provider output that uses Chinese labels and flexible shapes', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: '部分正确',
          score: 0.7,
          summary: '候选人的回答抓住了核心概念。',
          strengths: [
            '正确识别了阿梅纳技术应用领域',
            '能够总结出其核心目标',
          ],
          weaknesses: [
            '缺乏对阿梅纳技术底层实现方式的描述',
            '未能解释示例代码的意义',
          ],
          gapAnalysis: '候选人在底层技术细节方面存在明显不足。',
          followUpAdvice:
            '建议深入学习阿梅纳技术背后的数据管理思想。',
          capabilityScores: {
            technicalKnowledge: 0.6,
            problemSolving: 0.7,
            communicationSkills: 0.8,
          },
          riskFlags: ['缺乏对技术细节的理解可能影响方案设计。'],
          suggestedDecision:
            '继续考察，重点评估候选人在数据结构、算法和性能优化方面的知识储备。',
        },
        nextQuestion: {
          questionText: '请解释一下 Bloom filter 和 LSM-tree 为什么可以用于阿梅纳技术中。',
          referenceAnswer:
            'Bloom filter 用于快速判断某个元素是否可能存在于数据集中。LSM-tree 是一种高效的数据库存储和查询结构。',
          rationale: '这个问题旨在考察候选人对底层实现细节的理解程度。',
        },
      }),
    });

    expect(result.assessment).toMatchObject({
      correctness: 'partial',
      score: 70,
      followUpAdvice: ['建议深入学习阿梅纳技术背后的数据管理思想。'],
      capabilityScores: [
        {
          name: 'technicalKnowledge',
          score: 60,
          evidence: 'technicalKnowledge: 0.6',
        },
        {
          name: 'problemSolving',
          score: 70,
          evidence: 'problemSolving: 0.7',
        },
        {
          name: 'communicationSkills',
          score: 80,
          evidence: 'communicationSkills: 0.8',
        },
      ],
      suggestedDecision: 'follow_up',
    });
    expect(result.nextQuestion.referenceAnswer).toEqual({
      summary:
        'Bloom filter 用于快速判断某个元素是否可能存在于数据集中。LSM-tree 是一种高效的数据库存储和查询结构。',
      keyPoints: [],
      explanation:
        'Bloom filter 用于快速判断某个元素是否可能存在于数据集中。LSM-tree 是一种高效的数据库存储和查询结构。',
    });
  });

  it('accepts next question without rationale when the provider omits it', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: 'good',
          score: 85,
          summary: '候选人对基本概念和应用场景有理解。',
          strengths: ['正确识别了应用场景'],
          weaknesses: ['缺乏具体优化策略'],
          gapAnalysis: '需要更深入地了解内存管理实现策略。',
          followUpAdvice: ['请详细解释基于页面的分配和释放机制。'],
          capabilityScores: [
            {
              name: '技术理解',
              score: 75,
              evidence: '对应用场景有一定了解。',
            },
          ],
          riskFlags: ['底层内存管理理解不足'],
          suggestedDecision: 'follow_up',
        },
        nextQuestion: {
          questionText: '基于页面分配和释放机制是如何提高性能的？',
          referenceAnswer: {
            summary: '通过减少内存碎片提升分配效率。',
            keyPoints: ['降低内存碎片', '加速分配释放'],
            explanation: '适合频繁申请和释放内存的场景。',
          },
        },
      }),
    });

    expect(result.nextQuestion).toMatchObject({
      questionText: '基于页面分配和释放机制是如何提高性能的？',
      rationale: '',
    });
  });

  it('normalizes array-shaped assessment fields from real provider output', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: 'good',
          score: '80',
          summary: '候选人回答覆盖了主要应用场景。',
          strengths: ['能说明高负载数据处理场景'],
          weaknesses: ['底层机制解释不足'],
          gapAnalysis: ['缺少内存控制细节', '缺少具体工程案例'],
          followUpAdvice: ['追问内存优化机制'],
          capabilityScores: [
            {
              name: '技术理解',
              score: '0.75',
              evidence: '能说出核心用途。',
            },
          ],
          riskFlags: [],
          suggestedDecision: ['follow_up'],
        },
        nextQuestion: {
          questionText: '请解释阿梅纳技术如何降低内存消耗？',
          referenceAnswer: {
            summary: '通过精细控制数据加载和内存管理降低占用。',
            keyPoints: ['按需加载', '减少冗余对象'],
            explanation: '核心是减少不必要的内存常驻。',
          },
        },
      }),
    });

    expect(result.assessment.gapAnalysis).toBe(
      '缺少内存控制细节\n缺少具体工程案例'
    );
    expect(result.assessment.suggestedDecision).toBe('follow_up');
  });

  it('normalizes string-shaped strengths and weaknesses from real assessment output', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: 'partial',
          score: 65,
          summary: '候选人能识别应用场景，但缺少优化细节。',
          strengths: '候选人能够识别出内存消耗敏感的应用场景。',
          weaknesses: '缺乏针对性地描述具体的优化措施。',
          gapAnalysis: [
            '候选人在具体内存优化技术细节方面知识储备不够充分。',
            '实际应用优化方案的表达有待提高。',
          ],
          followUpAdvice: ['继续追问内存优化手段'],
          capabilityScores: [
            {
              name: '技术理解',
              score: 65,
              evidence: '回答覆盖场景但缺少机制。',
            },
          ],
          riskFlags: [],
          suggestedDecision: 'follow_up',
        },
        nextQuestion: {
          questionText: '如何进一步降低高负载应用的内存占用？',
          referenceAnswer: {
            summary: '通过按需加载、缓存和减少对象创建降低占用。',
            keyPoints: ['按需加载', '缓存机制'],
            explanation: '需要结合具体场景选择优化策略。',
          },
          rationale: '继续考察工程优化能力。',
        },
      }),
    });

    expect(result.assessment.strengths).toEqual([
      '候选人能够识别出内存消耗敏感的应用场景。',
    ]);
    expect(result.assessment.weaknesses).toEqual([
      '缺乏针对性地描述具体的优化措施。',
    ]);
    expect(result.assessment.gapAnalysis).toContain(
      '具体内存优化技术细节'
    );
  });

  it('parses interviewer session review JSON', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '整体符合初筛要求',
        dimensionSummary: [
          { name: 'React', score: 76, evidence: '多题表现稳定' },
        ],
        strengths: ['基础扎实'],
        weaknesses: ['系统性不足'],
        hiringRecommendation: 'mixed',
        nextRoundAdvice: ['继续考察项目深度'],
      }),
    });

    expect(result.hiringRecommendation).toBe('mixed');
    expect(result.dimensionSummary[0]?.name).toBe('React');
  });

  it('parses session review v2 narrative without accepting model numeric aggregates', () => {
    const result = interpretInterviewerSessionReviewV2Result({
      rawText: JSON.stringify({
        overallScore: 99,
        overallSummary: '候选人方向成立，但结果证据仍需核验。',
        riskStatus: 'identified',
        competencyThemes: [
          {
            id: 'delivery',
            name: '方案落地',
            verdict: 'mixed',
            summary: '方案结构清晰，验证闭环不稳定。',
            supportingCardIds: ['Q1'],
            concernCardIds: ['Q2'],
            nextProbe: '追问验收指标。',
          },
        ],
        riskThemes: [
          {
            id: 'metrics',
            title: '量化证据不足',
            severity: 'medium',
            summary: '多题没有给出结果数据。',
            evidenceCardIds: ['Q2'],
            verification: '要求说明数据来源和上线前后变化。',
          },
        ],
        recommendation: {
          decision: 'mixed',
          rationale: '可以继续推进，但需要补齐结果证据。',
          supportingCardIds: ['Q1'],
          reservations: ['缺少结果数据'],
        },
        nextRoundPlan: [
          {
            id: 'verify-metrics',
            priority: 1,
            objective: '补齐量化证据。',
            suggestedQuestion: '请说明上线前后的核心指标。',
            positiveSignal: '给出可信基线、结果和数据来源。',
            riskSignal: '继续使用模糊结论代替数据。',
          },
        ],
      }),
    });

    expect(result).toMatchObject({
      overallSummary: '候选人方向成立，但结果证据仍需核验。',
      riskStatus: 'identified',
      competencyThemes: [
        {
          id: 'delivery',
          verdict: 'mixed',
          supportingCardIds: ['Q1'],
        },
      ],
      riskThemes: [{ id: 'metrics', severity: 'medium' }],
      recommendation: {
        decision: 'mixed',
        supportingCardIds: ['Q1'],
      },
      nextRoundPlan: [{ id: 'verify-metrics', priority: 1 }],
    });
    expect(result).not.toHaveProperty('overallScore');
    expect(result).not.toHaveProperty('dimensionSummary');
  });

  it('preserves usable partial session v2 output and leaves missing sections empty', () => {
    const result = interpretInterviewerSessionReviewV2Result({
      rawText: JSON.stringify({
        overallSummary: '现有证据只支持继续观察。',
        recommendation: {
          decision: 'unknown',
          rationale: '有效证据不足。',
        },
      }),
    });

    expect(result).toMatchObject({
      overallSummary: '现有证据只支持继续观察。',
      competencyThemes: [],
      riskThemes: [],
      recommendation: {
        decision: 'unknown',
        rationale: '有效证据不足。',
        supportingCardIds: [],
        reservations: [],
      },
      nextRoundPlan: [],
    });
  });

  it('保留模型明确给出的无风险结论状态', () => {
    const result = interpretInterviewerSessionReviewV2Result({
      rawText: JSON.stringify({
        overallSummary: '当前没有可确认的跨题风险。',
        riskStatus: 'none',
        riskThemes: [],
        recommendation: {
          decision: 'unknown',
          rationale: '缺少岗位上下文，继续收集证据。',
          reservations: ['缺少岗位上下文'],
        },
      }),
    });

    expect(result.riskStatus).toBe('none');
    expect(result.riskThemes).toEqual([]);
  });

  it('normalizes qualitative dimension scores and Chinese recommendation from real session output', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '候选人回答整体较泛，需要继续观察。',
        dimensionSummary: {
          technicalKnowledge: '中等',
          problemSolving: '较低',
          communicationSkills: '良好',
        },
        strengths: ['表达比较清楚'],
        weaknesses: ['缺少具体优化案例'],
        hiringRecommendation: '谨慎',
        nextRoundAdvice:
          '建议候选人深入研究内存管理机制，并准备具体优化案例。',
      }),
    });

    expect(result.hiringRecommendation).toBe('mixed');
    expect(result.nextRoundAdvice).toEqual([
      '建议候选人深入研究内存管理机制，并准备具体优化案例。',
    ]);
    expect(result.dimensionSummary).toEqual([
      {
        name: 'technicalKnowledge',
        score: 60,
        evidence: 'technicalKnowledge: 中等',
      },
      {
        name: 'problemSolving',
        score: 40,
        evidence: 'problemSolving: 较低',
      },
      {
        name: 'communicationSkills',
        score: 75,
        evidence: 'communicationSkills: 良好',
      },
    ]);
  });

  it('normalizes follow-up recommendation text from real session output', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '候选人具备基础知识，但实践经验需要继续确认。',
        dimensionSummary: {
          technicalKnowledge: '75',
          communicationSkills: '70',
          problemSolving: '60',
        },
        strengths: ['能识别应用场景'],
        weaknesses: ['缺少具体优化案例'],
        hiringRecommendation: '需要进一步考察',
        nextRoundAdvice: '下一轮要求候选人提供更详细的内存优化方案。',
      }),
    });

    expect(result.hiringRecommendation).toBe('mixed');
    expect(result.dimensionSummary).toEqual([
      {
        name: 'technicalKnowledge',
        score: 75,
        evidence: 'technicalKnowledge: 75',
      },
      {
        name: 'communicationSkills',
        score: 70,
        evidence: 'communicationSkills: 70',
      },
      {
        name: 'problemSolving',
        score: 60,
        evidence: 'problemSolving: 60',
      },
    ]);
  });

  it('preserves prose dimension summaries from the first failed real session output', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '候选人整体表现良好。',
        dimensionSummary: {
          technicalSkills: '熟练掌握 C++、Qt、React 等核心技术栈。',
          problemSolving: '能识别跨平台应用面临的痛点。',
          communicationSkills: '表达流畅清晰，逻辑性强。',
          strategicThinking: '对技术选型和架构设计的理解不够深入。',
        },
        strengths: ['基础能力良好'],
        weaknesses: ['技术深度不足'],
        hiringRecommendation: '需要谨慎考虑。',
        nextRoundAdvice: ['继续考察技术深度'],
      }),
    });

    expect(result.dimensionSummary).toEqual([
      {
        name: 'technicalSkills',
        score: 50,
        evidence: 'technicalSkills: 熟练掌握 C++、Qt、React 等核心技术栈。',
      },
      {
        name: 'problemSolving',
        score: 50,
        evidence: 'problemSolving: 能识别跨平台应用面临的痛点。',
      },
      {
        name: 'communicationSkills',
        score: 50,
        evidence: 'communicationSkills: 表达流畅清晰，逻辑性强。',
      },
      {
        name: 'strategicThinking',
        score: 50,
        evidence: 'strategicThinking: 对技术选型和架构设计的理解不够深入。',
      },
    ]);
  });

  it('normalizes the recommendation from the second failed real session output', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '候选人整体表现良好。',
        dimensionSummary: { technicalSkills: '85' },
        strengths: ['基础能力良好'],
        weaknesses: ['技术深度不足'],
        hiringRecommendation: '待进一步考察',
        nextRoundAdvice: '下一轮继续考察技术深度。',
      }),
    });

    expect(result.hiringRecommendation).toBe('mixed');
    expect(result.nextRoundAdvice).toEqual(['下一轮继续考察技术深度。']);
  });

  it('normalizes qualitative dimension scores with evidence text from real session output', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '候选人有基础理解，但缺少深度和实际案例。',
        dimensionSummary: {
          技术理解:
            '中等，对阿梅纳技术的应用场景有一定了解，但对技术细节的掌握不足。',
          内存优化技能: '较低，缺乏具体的技术措施和实施方案描述。',
          问题解决能力:
            '一般，在面对复杂问题时，思路不够清晰，缺乏深入的分析和解决方案。',
          沟通表达能力:
            '良好，能够清晰地表达自己的观点，但需要更加强调细节和论据。',
        },
        strengths: ['能识别内存优化价值'],
        weaknesses: ['缺少具体优化案例'],
        hiringRecommendation: '需要进一步考察',
        nextRoundAdvice: '下一轮重点追问工程实践。',
      }),
    });

    expect(result.dimensionSummary).toEqual([
      {
        name: '技术理解',
        score: 60,
        evidence:
          '技术理解: 中等，对阿梅纳技术的应用场景有一定了解，但对技术细节的掌握不足。',
      },
      {
        name: '内存优化技能',
        score: 40,
        evidence: '内存优化技能: 较低，缺乏具体的技术措施和实施方案描述。',
      },
      {
        name: '问题解决能力',
        score: 55,
        evidence:
          '问题解决能力: 一般，在面对复杂问题时，思路不够清晰，缺乏深入的分析和解决方案。',
      },
      {
        name: '沟通表达能力',
        score: 75,
        evidence:
          '沟通表达能力: 良好，能够清晰地表达自己的观点，但需要更加强调细节和论据。',
      },
    ]);
  });

  it('keeps visible assessment fields when non-critical fields are malformed', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: '基本正确',
          score: '80分',
          summary: '候选人理解主要概念。',
          strengths: '能说明缓存收益',
          weaknesses: 123,
          gapAnalysis: ['缺少依赖变化说明'],
          followUpAdvice: '追问缓存失效边界',
          capabilityScores: [
            {
              name: 'React 基础',
              score: '中等，能解释基本用途',
            },
            {
              score: 70,
              evidence: '缺少名称的异常项不应拖垮评分',
            },
          ],
          riskFlags: null,
          suggestedDecision: '建议继续追问细节',
        },
        nextQuestion: {
          questionText: 'useMemo 的依赖数组变化时会发生什么？',
          referenceAnswer: {
            summary: '依赖变化时重新计算。',
            keyPoints: '依赖比较\n重新计算',
            explanation: 'React 会比较依赖数组。',
          },
        },
      }),
    });

    expect(result.assessment).toMatchObject({
      correctness: 'good',
      score: 80,
      summary: '候选人理解主要概念。',
      strengths: ['能说明缓存收益'],
      weaknesses: [],
      gapAnalysis: '缺少依赖变化说明',
      followUpAdvice: ['追问缓存失效边界'],
      riskFlags: [],
      suggestedDecision: 'follow_up',
    });
    expect(result.assessment.capabilityScores).toEqual([
      {
        name: 'React 基础',
        score: 60,
        evidence: 'React 基础: 中等，能解释基本用途',
      },
    ]);
    expect(result.nextQuestion.referenceAnswer.keyPoints).toEqual([
      '依赖比较',
      '重新计算',
    ]);
  });

  it('keeps assessment visible when next question fields are malformed', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: 'good',
          score: 82,
          summary: '候选人回答覆盖核心点。',
          strengths: ['能说明缓存收益'],
          weaknesses: ['缺少边界示例'],
          gapAnalysis: '需要补齐依赖变化后的行为。',
          followUpAdvice: ['追问依赖数组'],
          capabilityScores: [
            {
              name: 'React 基础',
              score: 80,
              evidence: '能解释 useMemo。',
            },
          ],
          riskFlags: [],
          suggestedDecision: 'follow_up',
        },
        nextQuestion: {
          questionText: 123,
          referenceAnswer: null,
        },
      }),
    });

    expect(result.assessment.summary).toBe('候选人回答覆盖核心点。');
    expect(result.nextQuestion).toEqual({
      questionText: '',
      referenceAnswer: {
        summary: '',
        keyPoints: [],
        explanation: '',
      },
      rationale: '',
    });
  });

  it('keeps visible interviewer session fields when dimension entries are partial', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '候选人具备基础能力。',
        dimensionSummary: [
          {
            name: 'React 基础',
            score: '良好',
          },
          {
            score: 90,
            evidence: '缺少名称的异常项不应拖垮整轮评价',
          },
        ],
        strengths: '表达清晰',
        weaknesses: 456,
        hiringRecommendation: '建议进入下一轮继续观察',
        nextRoundAdvice: '追问项目复杂度',
      }),
    });

    expect(result).toMatchObject({
      overallSummary: '候选人具备基础能力。',
      strengths: ['表达清晰'],
      weaknesses: [],
      hiringRecommendation: 'mixed',
      nextRoundAdvice: ['追问项目复杂度'],
    });
    expect(result.dimensionSummary).toEqual([
      {
        name: 'React 基础',
        score: 75,
        evidence: 'React 基础: 良好',
      },
    ]);
  });

  it('recovers usable session review fields from the reported nested section output', () => {
    const result = interpretInterviewerSessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '候选人整体表现良好，在技术理解与实施细节方面有基础，但存在不足之处。',
        dimensionSummary: [
          {
            name: '总体评分',
            score: 78,
            evidence: '理解到位，但缺乏具体细节描述。',
          },
          {
            name: '技术能力',
            score: 80,
            evidence: '能识别应用场景与常见优化策略。',
          },
          {
            name: '业务理解',
            score: 70,
            evidence: '方案思路存在，但技术选型不够明确。',
          },
          {
            name: '弱点',
            strengths: ['基础扎实', '理解了业务背景'],
            weaknesses: ['缺乏具体实现细节'],
          },
          {
            name: '招聘建议',
            hiringRecommendation: '混合（可考虑），整体表现合格。',
          },
          {
            name: '下一步建议',
            nextRoundAdvice: ['追问项目细节', '深入探讨实施方案'],
          },
        ],
      }),
    });

    expect(result).toEqual({
      overallSummary: '候选人整体表现良好，在技术理解与实施细节方面有基础，但存在不足之处。',
      dimensionSummary: [
        {
          name: '总体评分',
          score: 78,
          evidence: '理解到位，但缺乏具体细节描述。',
        },
        {
          name: '技术能力',
          score: 80,
          evidence: '能识别应用场景与常见优化策略。',
        },
        {
          name: '业务理解',
          score: 70,
          evidence: '方案思路存在，但技术选型不够明确。',
        },
      ],
      strengths: ['基础扎实', '理解了业务背景'],
      weaknesses: ['缺乏具体实现细节'],
      hiringRecommendation: 'mixed',
      hiringRecommendationDetail: '混合（可考虑），整体表现合格。',
      nextRoundAdvice: ['追问项目细节', '深入探讨实施方案'],
    });
  });

  it('keeps a candidate assessment visible when its overall score is absent', () => {
    const result = interpretCandidateAssessmentResult({
      rawText: JSON.stringify({
        assessment: {
          correctness: 'good',
          summary: '候选人回答覆盖了主要概念。',
          strengths: ['能说明核心场景'],
          weaknesses: ['缺少工程细节'],
        },
      }),
    });

    expect(result.assessment).toMatchObject({
      correctness: 'good',
      summary: '候选人回答覆盖了主要概念。',
      strengths: ['能说明核心场景'],
      weaknesses: ['缺少工程细节'],
    });
    expect(result.assessment.score).toBeUndefined();
  });
});
