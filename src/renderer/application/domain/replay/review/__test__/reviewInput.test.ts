import {
  buildCardReviewInput,
  resolveCardReviewInputHash,
} from '../reviewInput';
import { describe, expect, it } from 'vitest';

describe('reviewInput', () => {
  it('marks card input with candidate answer as assessable', async () => {
    const input = await buildCardReviewInput({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '什么是事务隔离级别？',
      summary: '解释脏读、不可重复读、幻读',
      keyPoints: ['读已提交', '可重复读'],
      explanation: '不同隔离级别处理并发读写异常。',
      createdAt: 1,
      metadata: {
        candidateAnswerText: '我回答了读已提交和可重复读，但没说幻读。',
      },
    });

    expect(input.inputCompleteness).toBe('with_candidate_answer');
    expect(input.candidateAnswerText).toContain('幻读');
    expect(input.referenceAnswer.keyPoints).toContain('读已提交');
  });

  it('marks missing candidate answer without allowing assessment', async () => {
    const input = await buildCardReviewInput({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释索引失效',
      createdAt: 1,
      metadata: {},
    });

    expect(input.inputCompleteness).toBe('question_only');
    expect(input.candidateAnswerText).toBeUndefined();
  });

  it('changes input hash when candidate answer changes', async () => {
    const first = await resolveCardReviewInputHash({
      questionText: 'Q',
      referenceAnswerText: 'A',
      candidateAnswerText: 'old',
    });
    const second = await resolveCardReviewInputHash({
      questionText: 'Q',
      referenceAnswerText: 'A',
      candidateAnswerText: 'new',
    });

    expect(first).not.toBe(second);
  });

  it('excludes streaming reasoning from replay reference answer and input hash', async () => {
    const baseCard = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释索引失效',
      summary: '索引条件需要满足可用规则',
      keyPoints: ['避免函数转换'],
      explanation: '联合索引遵循最左匹配。',
      createdAt: 1,
      metadata: { candidateAnswerText: '避免在索引列上调用函数。' },
    };

    const withoutReasoning = await buildCardReviewInput(baseCard);
    const withReasoning = await buildCardReviewInput({
      ...baseCard,
      reasoning: '这段流式思考不得参与复盘判断。',
    });

    expect(withReasoning.referenceAnswer).not.toHaveProperty('reasoning');
    expect(withReasoning.inputHash).toBe(withoutReasoning.inputHash);
  });
});

it('整轮复盘只选择有实际回答的卡片', async () => {
  const { selectAnsweredReviewCards } = await import('../reviewInput');
  const cards = [
    { cardId: 'q1', interviewId: 's1', questionText: '问题一', createdAt: 1, metadata: { candidateAnswerText: '  ' } },
    { cardId: 'q2', interviewId: 's1', questionText: '问题二', createdAt: 2, metadata: { candidateAnswerText: '实际回答' } },
  ];
  expect(selectAnsweredReviewCards(cards).map(card => card.cardId)).toEqual(['q2']);
});
