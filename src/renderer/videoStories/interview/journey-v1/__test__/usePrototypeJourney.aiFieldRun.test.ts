// AI 分部件流式受控字段测试：宣传片帧驱动 streaming 阶段时，summary /
// keyPoints / explanation 三部件按各自 status+fraction 依次生成；未提供
// aiFieldRun 时保持旧的 aiStreamLen 单字段推进行为（story 自动播放兼容）。
import { describe, expect, it } from 'vitest';
import {
  type AiFieldRun,
  buildJourneyViewState,
  buildPhaseState,
} from '../usePrototypeJourney';
import { PROTO_ANSWER } from '../prototypeFixtures';
import { CARD_ID } from '../realflowFixtures';

const streamingAi = (aiFieldRun: AiFieldRun) => {
  const view = buildJourneyViewState(
    buildPhaseState('streaming', { aiFieldRun })
  );
  expect(view.ai.status).toBe('streaming');
  if (view.ai.status !== 'streaming') {
    throw new Error('unreachable');
  }
  return view.ai;
};

describe('journey ai field run (per-field streaming states)', () => {
  it('renders an all-pending stream right after the send responds', () => {
    const ai = streamingAi({
      summary: { status: 'pending', fraction: 0 },
      keyPoints: { status: 'pending', fraction: 0 },
      explanation: { status: 'pending', fraction: 0 },
    });
    expect(ai.partialAnswer?.fieldStatus).toEqual({
      summary: 'pending',
      keyPoints: 'pending',
      explanation: 'pending',
    });
    expect(ai.partialAnswer?.summary).toBe('');
    expect(ai.partialAnswer?.keyPoints).toEqual([]);
    expect(ai.partialAnswer?.explanation).toBe('');
  });

  it('streams the summary first while the rest stays pending', () => {
    const ai = streamingAi({
      summary: { status: 'streaming', fraction: 0.5 },
      keyPoints: { status: 'pending', fraction: 0 },
      explanation: { status: 'pending', fraction: 0 },
    });
    expect(ai.partialAnswer?.fieldStatus?.summary).toBe('streaming');
    const summary = ai.partialAnswer?.summary ?? '';
    expect(summary.length).toBeGreaterThan(0);
    expect(summary.length).toBeLessThan(PROTO_ANSWER.summary.length);
    expect(PROTO_ANSWER.summary.startsWith(summary)).toBe(true);
    expect(ai.partialAnswer?.keyPoints).toEqual([]);
  });

  it('reveals key points one by one after the summary is done', () => {
    const ai = streamingAi({
      summary: { status: 'done', fraction: 1 },
      keyPoints: { status: 'streaming', fraction: 0.5 },
      explanation: { status: 'pending', fraction: 0 },
    });
    expect(ai.partialAnswer?.fieldStatus).toEqual({
      summary: 'done',
      keyPoints: 'streaming',
      explanation: 'pending',
    });
    expect(ai.partialAnswer?.summary).toBe(PROTO_ANSWER.summary);
    const points = ai.partialAnswer?.keyPoints ?? [];
    expect(points.length).toBeGreaterThan(0);
    expect(points.length).toBeLessThan(PROTO_ANSWER.keyPoints.length);
    expect(points).toEqual(PROTO_ANSWER.keyPoints.slice(0, points.length));
  });

  it('streams the explanation last on top of completed fields', () => {
    const ai = streamingAi({
      summary: { status: 'done', fraction: 1 },
      keyPoints: { status: 'done', fraction: 1 },
      explanation: { status: 'streaming', fraction: 0.4 },
    });
    expect(ai.partialAnswer?.fieldStatus?.explanation).toBe('streaming');
    expect(ai.partialAnswer?.keyPoints).toEqual(PROTO_ANSWER.keyPoints);
    const explanation = ai.partialAnswer?.explanation ?? '';
    expect(explanation.length).toBeGreaterThan(0);
    expect(explanation.length).toBeLessThan(
      PROTO_ANSWER.explanation.length
    );
  });

  it('falls back to the legacy aiStreamLen path without aiFieldRun', () => {
    const view = buildJourneyViewState(
      buildPhaseState('streaming', { aiStreamLen: 10 })
    );
    expect(view.ai.status).toBe('streaming');
    if (view.ai.status !== 'streaming') {
      throw new Error('unreachable');
    }
    // 旧行为：summary/keyPoints 直接完成，仅 explanation 按长度推进。
    expect(view.ai.partialAnswer?.fieldStatus).toEqual({
      summary: 'done',
      keyPoints: 'done',
      explanation: 'streaming',
    });
    expect(view.ai.partialAnswer?.explanation).toBe(
      PROTO_ANSWER.explanation.slice(0, 10)
    );
  });
});

// 回归：提词器/聚焦视图读的是 cards.all 主卡的 answer 字段（而非
// ai.stream.partialAnswer）。流式阶段主卡必须携带与 ai 同源的部分答案
// （answerStatus:'partial'，对齐真实产品 interviewAiSnapshotService 的
// 流式快照契约），否则切视图只见空骨架、没有可滚动内容。
describe('journey streaming main card partial answer', () => {
  const streamingMainCard = (
    overrides: Parameters<typeof buildPhaseState>[1]
  ) => {
    const view = buildJourneyViewState(buildPhaseState('streaming', overrides));
    const card = view.cards?.all.find(
      c => c.cardId === view.cards?.activeCardId
    );
    expect(card).toBeDefined();
    if (!card) {
      throw new Error('unreachable');
    }
    return { view, card };
  };

  it('mirrors the field-run partial answer onto the active card', () => {
    const { view, card } = streamingMainCard({
      aiFieldRun: {
        summary: { status: 'done', fraction: 1 },
        keyPoints: { status: 'streaming', fraction: 0.5 },
        explanation: { status: 'pending', fraction: 0 },
      },
    });
    expect(view.ai.status).toBe('streaming');
    if (view.ai.status !== 'streaming') {
      throw new Error('unreachable');
    }
    expect(card.answerStatus).toBe('partial');
    expect(card.answer?.summary).toBe(view.ai.partialAnswer?.summary);
    expect(card.answer?.keyPoints).toEqual(view.ai.partialAnswer?.keyPoints);
    expect(card.answer?.explanation).toBe(
      view.ai.partialAnswer?.explanation
    );
    expect(card.answer?.summary).toBe(PROTO_ANSWER.summary);
  });

  it('mirrors the legacy aiStreamLen partial answer onto the active card', () => {
    const { card } = streamingMainCard({ aiStreamLen: 10 });
    expect(card.answerStatus).toBe('partial');
    expect(card.answer?.summary).toBe(PROTO_ANSWER.summary);
    expect(card.answer?.keyPoints).toEqual(PROTO_ANSWER.keyPoints);
    expect(card.answer?.explanation).toBe(
      PROTO_ANSWER.explanation.slice(0, 10)
    );
  });

  it('keeps the completed card on the done answer contract', () => {
    const view = buildJourneyViewState(buildPhaseState('completed'));
    const card = view.cards?.all.find(c => c.cardId === CARD_ID);
    expect(card?.answerStatus).toBe('done');
    expect(card?.answer).toEqual(PROTO_ANSWER);
  });
});
