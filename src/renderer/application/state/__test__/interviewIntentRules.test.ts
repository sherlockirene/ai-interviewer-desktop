// Tests for intent rule evaluation (no side effects).
import { describe, expect, it } from 'vitest';
import {
  type IntentRuleState,
  evaluateIntentRule,
} from '../interviewIntentRules';

const createState = (overrides: Partial<IntentRuleState>): IntentRuleState => ({
  stt: {
    status: 'idle',
    partialText: undefined,
    finalText: undefined,
    formattedFinalText: undefined,
    ...overrides.stt,
  },
  ai: {
    status: 'idle',
    ...overrides.ai,
  },
  card: {
    questionText: '',
    answer: undefined,
    ...overrides.card,
  },
  pendingQuestion: overrides.pendingQuestion,
});

describe('evaluateIntentRule', () => {
  it('allows STT_START only from idle', () => {
    const allowed = evaluateIntentRule({ type: 'STT_START' }, createState({}));
    expect(allowed.decision).toBe('allowed');
    expect(allowed.transition.stt?.status).toBe('listening');

    const ignored = evaluateIntentRule(
      { type: 'STT_START' },
      createState({ stt: { status: 'listening' } })
    );
    expect(ignored.decision).toBe('ignored');
    expect(ignored.reason).toBe('stt_already_listening');
  });

  it('allows STT_STOP from any state', () => {
    const allowed = evaluateIntentRule(
      { type: 'STT_STOP' },
      createState({ stt: { status: 'listening' } })
    );
    expect(allowed.decision).toBe('allowed');
    expect(allowed.transition.stt?.status).toBe('idle');

    const idleAllowed = evaluateIntentRule(
      { type: 'STT_STOP' },
      createState({})
    );
    expect(idleAllowed.decision).toBe('allowed');
  });

  it('allows STT_WINDOW_COMMIT only when listening', () => {
    const ignored = evaluateIntentRule(
      { type: 'STT_WINDOW_COMMIT' },
      createState({})
    );
    expect(ignored.decision).toBe('ignored');
    expect(ignored.reason).toBe('stt_already_idle');

    const allowed = evaluateIntentRule(
      { type: 'STT_WINDOW_COMMIT' },
      createState({ stt: { status: 'listening' } })
    );
    expect(allowed.decision).toBe('allowed');
  });

  it('always allows RESET_STT and clears STT text fields', () => {
    const result = evaluateIntentRule(
      { type: 'RESET_STT' },
      createState({
        stt: {
          status: 'listening',
          partialText: 'partial',
          finalText: 'final',
          formattedFinalText: 'formatted',
        },
      })
    );
    expect(result.decision).toBe('allowed');
    expect(result.transition.stt?.status).toBe('idle');
    expect(result.transition.stt?.clearPartial).toBe(true);
    expect(result.transition.stt?.clearFinal).toBe(true);
    expect(result.transition.stt?.clearFormatted).toBe(true);
  });

  it('allows TOGGLE_QUESTION_FORMAT only with final and formatted text', () => {
    const ignored = evaluateIntentRule(
      { type: 'TOGGLE_QUESTION_FORMAT' },
      createState({})
    );
    expect(ignored.decision).toBe('ignored');
    expect(ignored.reason).toBe('missing_format_candidate');

    const allowed = evaluateIntentRule(
      { type: 'TOGGLE_QUESTION_FORMAT' },
      createState({
        stt: {
          status: 'idle',
          finalText: 'final',
          formattedFinalText: 'formatted',
        },
      })
    );
    expect(allowed.decision).toBe('allowed');
    expect(allowed.transition.stt?.toggleQuestionFormat).toBe(true);
  });

  it('always allows SET_PENDING_QUESTION', () => {
    const result = evaluateIntentRule(
      { type: 'SET_PENDING_QUESTION', text: 'q', source: 'user' },
      createState({})
    );
    expect(result.decision).toBe('allowed');
  });

  it('allows local audio binding without changing STT or AI state', () => {
    const result = evaluateIntentRule(
      {
        type: 'BIND_LOCAL_AUDIO_SEGMENT',
        segment: {
          segmentId: 'local-segment-1',
          durationSec: 12,
          effectiveSpeechSec: 8,
          storageRef: 'audio://local-segment-1',
          capturedAt: 100,
          captureConfig: {
            vadEngine: 'silero',
            vadCompactEnabled: true,
          },
        },
      },
      createState({
        stt: { status: 'listening' },
        ai: { status: 'idle' },
      })
    );

    expect(result.decision).toBe('allowed');
    expect(result.transition).toEqual({});
  });

  it('allows unbound audio recovery without changing STT or AI state', () => {
    const result = evaluateIntentRule(
      {
        type: 'REBIND_UNBOUND_AUDIO_SEGMENT',
        segmentId: 'segment-1',
        cardId: 'card-1',
      },
      createState({ stt: { status: 'listening' }, ai: { status: 'idle' } })
    );

    expect(result.decision).toBe('allowed');
    expect(result.transition).toEqual({});
  });

  it('allows interviewer next-question regeneration without changing STT or AI state', () => {
    const result = evaluateIntentRule(
      {
        type: 'REGENERATE_NEXT_QUESTION_DRAFT',
        nextQuestionIntent: 'change_topic',
      },
      createState({
        stt: { status: 'listening' },
        ai: { status: 'idle' },
      })
    );

    expect(result.decision).toBe('allowed');
    expect(result.transition).toEqual({});
  });

  it('guards AI_REQUEST_ANSWER by question text and ai status', () => {
    const empty = evaluateIntentRule(
      { type: 'AI_REQUEST_ANSWER', question: '' },
      createState({ card: { questionText: '' } })
    );
    expect(empty.decision).toBe('ignored');
    expect(empty.reason).toBe('empty_question');

    const generating = evaluateIntentRule(
      { type: 'AI_REQUEST_ANSWER', question: 'hello', cardId: 'card-1' },
      createState({
        ai: { status: 'streaming', cardId: 'card-1' },
        card: { questionText: 'hello' },
      })
    );
    expect(generating.decision).toBe('ignored');
    expect(generating.reason).toBe('ai_generating');

    const concurrent = evaluateIntentRule(
      { type: 'AI_REQUEST_ANSWER', question: 'second', cardId: 'card-2' },
      createState({
        ai: { status: 'streaming', cardId: 'card-1' },
        card: { questionText: 'first' },
      })
    );
    expect(concurrent.decision).toBe('allowed');

    const pendingQuestion = evaluateIntentRule(
      { type: 'AI_REQUEST_ANSWER', question: 'pending question' },
      createState({
        ai: { status: 'streaming', cardId: 'card-1' },
        card: { questionText: 'first' },
      })
    );
    expect(pendingQuestion.decision).toBe('allowed');

    const allowed = evaluateIntentRule(
      { type: 'AI_REQUEST_ANSWER', question: 'hello' },
      createState({ card: { questionText: 'hello' } })
    );
    expect(allowed.decision).toBe('allowed');
    expect(allowed.transition.ai?.status).toBe('requesting');

    const retryAfterError = evaluateIntentRule(
      { type: 'AI_REQUEST_ANSWER', question: 'hello' },
      createState({
        ai: { status: 'failed' },
        card: { questionText: 'hello' },
      })
    );
    expect(retryAfterError.decision).toBe('allowed');
    expect(retryAfterError.transition.ai?.status).toBe('requesting');

    const retryAfterDone = evaluateIntentRule(
      { type: 'AI_REQUEST_ANSWER', question: 'hello' },
      createState({
        ai: { status: 'completed' },
        card: { questionText: 'hello' },
      })
    );
    expect(retryAfterDone.decision).toBe('allowed');
    expect(retryAfterDone.transition.ai?.status).toBe('requesting');
  });

  it('allows AI_CANCEL_ANSWER only when generating', () => {
    const ignored = evaluateIntentRule(
      { type: 'AI_CANCEL_ANSWER' },
      createState({})
    );
    expect(ignored.decision).toBe('ignored');
    expect(ignored.reason).toBe('ai_not_generating');

    const streaming = evaluateIntentRule(
      { type: 'AI_CANCEL_ANSWER' },
      createState({ ai: { status: 'streaming' } })
    );
    expect(streaming.decision).toBe('allowed');
    expect(streaming.transition.ai?.status).toBe('idle');

    const requesting = evaluateIntentRule(
      { type: 'AI_CANCEL_ANSWER' },
      createState({ ai: { status: 'requesting' } })
    );
    expect(requesting.decision).toBe('allowed');
    expect(requesting.transition.ai?.status).toBe('idle');
  });

  it('allows RESET_AI and clears the current card answer', () => {
    const result = evaluateIntentRule(
      { type: 'RESET_AI' },
      createState({
        ai: { status: 'completed' },
        card: {
          questionText: 'q',
          answer: { summary: '', keyPoints: [], explanation: '' },
        },
      })
    );
    expect(result.decision).toBe('allowed');
    expect(result.transition.ai?.status).toBe('idle');
    expect(result.transition.card?.clearAnswer).toBe(true);
  });

  it('treats RESET_ALL as RESET_STT + RESET_AI', () => {
    const result = evaluateIntentRule(
      { type: 'RESET_ALL' },
      createState({
        stt: {
          status: 'listening',
          partialText: 'partial',
          finalText: 'final',
          formattedFinalText: 'formatted',
        },
        ai: { status: 'failed' },
        card: {
          questionText: 'q',
          answer: { summary: '', keyPoints: [], explanation: '' },
        },
      })
    );
    expect(result.decision).toBe('allowed');
    expect(result.transition.stt?.status).toBe('idle');
    expect(result.transition.stt?.clearPartial).toBe(true);
    expect(result.transition.stt?.clearFinal).toBe(true);
    expect(result.transition.stt?.clearFormatted).toBe(true);
    expect(result.transition.ai?.status).toBe('idle');
    expect(result.transition.card?.clearAnswer).toBe(true);
  });

  it('allows ACCEPT_PENDING_QUESTION only when pending exists', () => {
    const ignored = evaluateIntentRule(
      { type: 'ACCEPT_PENDING_QUESTION' },
      createState({})
    );
    expect(ignored.decision).toBe('ignored');
    expect(ignored.reason).toBe('missing_pending_question');

    const allowed = evaluateIntentRule(
      { type: 'ACCEPT_PENDING_QUESTION' },
      createState({
        pendingQuestion: {
          text: 'question',
          source: 'stt',
          timestamp: Date.now(),
        },
      })
    );
    expect(allowed.decision).toBe('allowed');
  });

  it('always allows DISMISS_PENDING_QUESTION', () => {
    const result = evaluateIntentRule(
      { type: 'DISMISS_PENDING_QUESTION' },
      createState({})
    );
    expect(result.decision).toBe('allowed');
  });

  describe('Card CRUD Intents', () => {
    it('allows CREATE_CARD with non-empty question text', () => {
      const result = evaluateIntentRule(
        { type: 'CREATE_CARD', questionText: 'Test question' },
        createState({})
      );
      expect(result.decision).toBe('allowed');
    });

    it('ignores CREATE_CARD with empty question text', () => {
      const result = evaluateIntentRule(
        { type: 'CREATE_CARD', questionText: '' },
        createState({})
      );
      expect(result.decision).toBe('ignored');
      expect(result.reason).toBe('empty_question_text');
    });

    it('ignores CREATE_CARD with whitespace-only question text', () => {
      const result = evaluateIntentRule(
        { type: 'CREATE_CARD', questionText: '   ' },
        createState({})
      );
      expect(result.decision).toBe('ignored');
      expect(result.reason).toBe('empty_question_text');
    });

    it('always allows DELETE_CARD', () => {
      const result = evaluateIntentRule(
        { type: 'DELETE_CARD', cardId: 'card_1' },
        createState({})
      );
      expect(result.decision).toBe('allowed');
    });

    it('allows UPDATE_CARD with question text', () => {
      const result = evaluateIntentRule(
        { type: 'UPDATE_CARD', cardId: 'card_1', questionText: 'Updated' },
        createState({})
      );
      expect(result.decision).toBe('allowed');
    });

    it('allows UPDATE_CARD with answer text', () => {
      const result = evaluateIntentRule(
        { type: 'UPDATE_CARD', cardId: 'card_1', answerText: 'Answer' },
        createState({})
      );
      expect(result.decision).toBe('allowed');
    });

    it('allows UPDATE_CARD with both question and answer text', () => {
      const result = evaluateIntentRule(
        {
          type: 'UPDATE_CARD',
          cardId: 'card_1',
          questionText: 'Updated',
          answerText: 'Answer',
        },
        createState({})
      );
      expect(result.decision).toBe('allowed');
    });
  });

  describe('Card Navigation Intents', () => {
    it('allows NAVIGATE_PREV_CARD with navigatePrev transition', () => {
      const result = evaluateIntentRule(
        { type: 'NAVIGATE_PREV_CARD' },
        createState({})
      );
      expect(result.decision).toBe('allowed');
      expect(result.transition.cards?.navigatePrev).toBe(true);
    });

    it('allows NAVIGATE_NEXT_CARD with navigateNext transition', () => {
      const result = evaluateIntentRule(
        { type: 'NAVIGATE_NEXT_CARD' },
        createState({})
      );
      expect(result.decision).toBe('allowed');
      expect(result.transition.cards?.navigateNext).toBe(true);
    });

    it('allows SELECT_CARD with selectCard transition', () => {
      const result = evaluateIntentRule(
        { type: 'SELECT_CARD', cardId: 'card_1' },
        createState({})
      );
      expect(result.decision).toBe('allowed');
      expect(result.transition.cards?.selectCard).toEqual({
        cardId: 'card_1',
      });
    });
  });
});
