// 官网模拟内容，经正式任务解释器解析；不向生产任务入口注入固定结果。
import type { AiQuestionInput } from 'lib/ai/types';
import { DEMO_SESSIONS } from 'renderer/features/demoData';
import reviewResults from './marketingReviewResults.json';

const answer = {
  summary:
    '先保证数据库写入成功，再删除缓存；通过消息重试与过期时间收敛短暂不一致。',
  keyPoints: [
    '数据库是事实来源，缓存承担读取加速',
    '采用 Cache Aside，写库成功后删除缓存',
    '失败重试、幂等消费与 TTL 共同兜底',
  ],
  explanation:
    '### 先明确一致性目标\n大多数读取场景允许短暂的最终一致性。先写数据库，再使缓存失效，避免直接更新缓存带来的并发覆盖。\n\n### 补齐失败路径\n删除失败时，将变更事件写入可靠消息队列，消费者幂等重试；TTL 作为最后一道保护。对强一致要求的库存和余额，直接走数据库事务。\n\n### 验证效果\n监控缓存命中率、消息积压和不一致窗口，并用并发写入、删除失败等场景验证恢复能力。',
};
const resume = {
  generatedTitle: '林晨 · 后端工程师',
  compactSummary:
    '3 年后端开发经验，熟悉 Java、Redis 与高并发系统，负责过订单服务与缓存治理。',
  extractedInfo: {
    name: '林晨',
    currentPosition: '后端工程师',
    yearsOfExperience: '3 年',
    location: '上海',
    workExperience: [
      {
        company: '星河科技（演示）',
        position: '后端工程师',
        description: '负责订单服务、缓存治理和故障恢复。',
      },
    ],
    coreSkills: ['Java', 'Redis', 'MySQL', '分布式系统'],
    strengths: ['熟悉高并发服务的性能优化与可观测性'],
    education: [{ school: '示例大学', degree: '本科', major: '计算机科学' }],
    targetPosition: '后端工程师',
    targetLocation: '上海',
  },
};
const job = {
  generatedTitle: '后端工程师 · 某B',
  compactSummary:
    '负责高并发业务服务，重点考察数据库、缓存一致性与系统设计能力。',
  extractedInfo: {
    position: '后端工程师',
    company: '某B',
    department: '技术平台',
    level: '中级',
    location: '上海',
    salary: '面议',
    employmentType: '全职',
    responsibilities: [
      '设计高可用业务服务',
      '优化数据库与缓存',
      '完善监控和故障恢复',
    ],
    requirements: ['熟悉 Java 与分布式系统', '具备 Redis、MySQL 实践经验'],
    requiredSkills: ['Java', 'Redis', 'MySQL'],
    projectScope: '高并发后端服务',
    businessDomain: '在线内容平台',
    techStack: ['Java', 'Redis', 'MySQL'],
    experience: '3 年以上',
    education: '本科及以上',
    benefits: ['技术成长与团队协作'],
  },
};
/** 按正式任务类型返回可解释的离线内容，并保留当前输入的短引用。 */
export function marketingTaskResult(input: AiQuestionInput): object {
  const task = input.requestMeta?.taskType ?? 'interview-answer';
  if (task === 'interview-context-resume') return resume;
  if (task === 'interview-context-job') return job;
  if (task === 'interview-answer') {
    const card = DEMO_SESSIONS.flatMap(session => session.cards).find(card =>
      input.question.includes(card.questionText)
    );
    return card
      ? {
          summary: card.summary,
          keyPoints: card.keyPoints,
          explanation: card.explanation,
        }
      : answer;
  }
  if (
    task === 'interviewer-first-question' ||
    task === 'mock-interview-question' ||
    task === 'interviewer-next-question-suggestion'
  )
    return {
      questionText: '如何设计高并发场景下的缓存一致性方案？',
      rationale: '从熟悉的项目切入，观察方案选择与失败处理。',
      evaluationFocus: ['一致性边界', '失败补偿'],
      difficulty: 'intermediate',
      referenceAnswer: answer,
    };
  if (task === 'review-plan-diagnosis') {
    const snapshot = JSON.parse(input.question);
    return {
      summary: '当前优先巩固边界说明与验证闭环。',
      confidence: {
        level: 'high',
        reason: '基于本次演示中的练习与单卡复盘记录。',
      },
      findings: (snapshot.requiredFindings ?? []).map(
        (finding: { code: string; evidenceRefs: string[] }) => ({
          code: finding.code,
          title: '补齐关键证据',
          detail: '练习时先说明结论，再补充适用边界、失败路径和验证方法。',
          tone: 'focus',
          evidenceRefs: finding.evidenceRefs,
        })
      ),
      actionIntents: [
        {
          kind: 'keep_plan',
          summary: '继续当前计划',
          rationale: '先完成当前重点卡，再观察后续表现。',
          targetRefs: [],
        },
      ],
    };
  }
  if (task === 'review-plan-adjustment')
    return {
      summary: '强化边界与证据表达',
      rationale: '保持当前学习方向，减少遗漏关键验证步骤。',
      actions: [
        {
          kind: 'set_card_priority',
          cardRef: input.question.match(/C\d+/)?.[0] ?? 'C1',
          priority: 'high',
        },
      ],
    };
  const result = structuredClone(reviewResults[task]);
  if (task === 'review-plan-generation') {
    const request = JSON.parse(input.question);
    const plan = result as (typeof reviewResults)['review-plan-generation'];
    const refs = (request.evidence ?? []).map(
      (item: { evidenceId: string }) => item.evidenceId
    );
    if (request.stageSkeleton?.length)
      plan.stages = request.stageSkeleton.map(
        (stage: { order: number }, index: number) => ({
          ...plan.stages[index % plan.stages.length],
          order: stage.order,
          relatedEvidenceIds: refs.slice(0, 2),
        })
      );
    else
      for (const stage of plan.stages)
        stage.relatedEvidenceIds = refs.slice(0, 2);
    plan.newCardIntents = [];
  }
  // 无证据输入时不制造越界编号；正式客户端仍负责评分、选卡和持久化。
  if (task === 'replay-session-review') {
    const session = result as (typeof reviewResults)['replay-session-review'];
    const refs = [...new Set(input.question.match(/Q\d+/g) ?? [])];
    for (const insight of Object.values(session.dimensionInsights))
      insight.representativeEvidence = refs
        .slice(0, 1)
        .map(evidenceId => ({ evidenceId }));
    session.priorityCardExplanations = refs.slice(0, 1).map(evidenceId => ({
      evidenceId,
      reason: '优先补齐方案边界与验证闭环。',
    }));
    for (const phase of session.studyPhases)
      phase.relatedEvidenceIds = refs.slice(0, 2);
  }
  return result;
}
