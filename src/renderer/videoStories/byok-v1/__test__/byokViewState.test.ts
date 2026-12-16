import { describe, expect, it } from 'vitest';
import { cardIdFor } from 'renderer/videoStories/interview/live-interview-guidance-v1/liveInterviewGuidanceContent';
import { buildByokInterviewViewState } from '../byokViewState';

describe('E06 BYOK interview view state', () => {
  it('keeps the completed first answer visible while the next question is pending', () => {
    const state = buildByokInterviewViewState('pending', 1);

    expect(state.pendingQuestion?.text).toBe(
      '如果扣减成功，但订单创建超时，重试时怎样避免重复扣减？'
    );
    expect(state.cards?.all).toHaveLength(1);
    expect(state.cards?.all[0]?.cardId).toBe(cardIdFor('q1'));
    expect(state.cards?.all[0]?.answerStatus).toBe('done');
    expect(state.cards?.activeCardId).toBe(cardIdFor('q1'));
  });

  it('adds the second card only after send and makes it the active answer', () => {
    const state = buildByokInterviewViewState('answer-streaming', 0.2);

    expect(state.cards?.all.map(card => card.cardId)).toEqual([
      cardIdFor('q1'),
      'e06-byok-q2',
    ]);
    expect(state.cards?.activeCardId).toBe('e06-byok-q2');
  });

  it('holds the transcript at the end of a spoken phrase during the pause', () => {
    const state = buildByokInterviewViewState('transcribing', 0.24);

    expect(state.stt?.partialText).toBe('如果扣减成功，');
  });
});
