// Tests that user intents are routed to the correct handlers.
import { describe, expect, it, vi } from 'vitest';
import type { IntentRuleResult } from '../../state/interviewIntentRules';
import type { InterviewUserAction } from '../../types/InterviewApplicationTypes';
import { dispatchInterviewIntent } from '../intent/interviewIntentDispatcher';

const createHandlers = () => ({
  handleSttStart: vi.fn().mockResolvedValue(undefined),
  handleSttStop: vi.fn().mockResolvedValue(undefined),
  handleResetStt: vi.fn().mockResolvedValue(undefined),
  handleClearSttTranscript: vi.fn().mockResolvedValue(undefined),
  handleToggleQuestionFormat: vi.fn(),
  handleSetPendingQuestion: vi.fn(),
  handleAiRequest: vi.fn().mockResolvedValue(undefined),
  handleAiCancel: vi.fn(),
  handleResetAi: vi.fn(),
  handleAcceptPendingQuestion: vi.fn(),
  handleDismissPendingQuestion: vi.fn(),
  handlePreparePendingQuestionSend: vi.fn(),
  handleUndoSttAppend: vi.fn(),
  handleReset: vi.fn().mockResolvedValue(undefined),
  handleCreateCard: vi.fn(),
  handleDeleteCard: vi.fn(),
  handleUpdateCard: vi.fn(),
  handleNavigatePrevCard: vi.fn(),
  handleNavigateNextCard: vi.fn(),
  handleSelectCard: vi.fn(),
});

type HandlerKey = keyof ReturnType<typeof createHandlers>;

type Case = {
  action: InterviewUserAction;
  expected: HandlerKey;
  args?: unknown[];
};

const cases: Case[] = [
  { action: { type: 'STT_START' }, expected: 'handleSttStart' },
  { action: { type: 'STT_STOP' }, expected: 'handleSttStop' },
  { action: { type: 'RESET_STT' }, expected: 'handleResetStt' },
  {
    action: { type: 'CLEAR_STT_TRANSCRIPT' },
    expected: 'handleClearSttTranscript',
  },
  {
    action: { type: 'TOGGLE_QUESTION_FORMAT' },
    expected: 'handleToggleQuestionFormat',
  },
  {
    action: {
      type: 'SET_PENDING_QUESTION',
      text: 'hello',
      source: 'user',
    },
    expected: 'handleSetPendingQuestion',
    args: ['hello', 'user'],
  },
  {
    action: { type: 'AI_REQUEST_ANSWER', question: 'hello' },
    expected: 'handleAiRequest',
    args: ['hello', undefined, undefined, undefined],
  },
  {
    action: {
      type: 'AI_REQUEST_ANSWER',
      question: 'hello',
      cardId: 'card-1',
      retryContext: {
        source: 'interview',
        sessionId: 'session-1',
        clientTraceId: 'trace-1',
      },
    },
    expected: 'handleAiRequest',
    args: [
      'hello',
      'card-1',
      undefined,
      {
        source: 'interview',
        sessionId: 'session-1',
        clientTraceId: 'trace-1',
      },
    ],
  },
  {
    action: {
      type: 'AI_REQUEST_ANSWER',
      question: 'hello',
      aiInput: {
        question: 'hello',
        messages: [
          {
            role: 'user',
            content: 'hello',
            images: ['AA=='],
          },
        ],
      },
    },
    expected: 'handleAiRequest',
    args: [
      'hello',
      undefined,
      {
        question: 'hello',
        messages: [
          {
            role: 'user',
            content: 'hello',
            images: ['AA=='],
          },
        ],
      },
      undefined,
    ],
  },
  { action: { type: 'AI_CANCEL_ANSWER' }, expected: 'handleAiCancel' },
  { action: { type: 'RESET_AI' }, expected: 'handleResetAi' },
  {
    action: { type: 'ACCEPT_PENDING_QUESTION' },
    expected: 'handleAcceptPendingQuestion',
    args: ['create'],
  },
  {
    action: { type: 'ACCEPT_PENDING_QUESTION', mode: 'reuse' },
    expected: 'handleAcceptPendingQuestion',
    args: ['reuse'],
  },
  {
    action: {
      type: 'ACCEPT_PENDING_QUESTION',
      mode: 'create',
      expectedTimestamp: 101,
    },
    expected: 'handleAcceptPendingQuestion',
    args: ['create', 101],
  },
  {
    action: { type: 'DISMISS_PENDING_QUESTION' },
    expected: 'handleDismissPendingQuestion',
  },
  {
    action: {
      type: 'DISMISS_PENDING_QUESTION',
      expectedTimestamp: 101,
    },
    expected: 'handleDismissPendingQuestion',
    args: [101],
  },
  {
    action: { type: 'PREPARE_PENDING_QUESTION_SEND' },
    expected: 'handlePreparePendingQuestionSend',
  },
  {
    action: {
      type: 'PREPARE_PENDING_QUESTION_SEND',
      expectedTimestamp: 101,
    },
    expected: 'handlePreparePendingQuestionSend',
    args: [101],
  },
  { action: { type: 'UNDO_STT_APPEND' }, expected: 'handleUndoSttAppend' },
  { action: { type: 'RESET_ALL' }, expected: 'handleReset' },
  {
    action: { type: 'CREATE_CARD', questionText: 'Test question' },
    expected: 'handleCreateCard',
    args: ['Test question'],
  },
  {
    action: { type: 'DELETE_CARD', cardId: 'card_1' },
    expected: 'handleDeleteCard',
    args: ['card_1'],
  },
  {
    action: {
      type: 'UPDATE_CARD',
      cardId: 'card_1',
      questionText: 'Updated question',
    },
    expected: 'handleUpdateCard',
    args: ['card_1', 'Updated question', undefined],
  },
  {
    action: { type: 'NAVIGATE_PREV_CARD' },
    expected: 'handleNavigatePrevCard',
  },
  {
    action: { type: 'NAVIGATE_NEXT_CARD' },
    expected: 'handleNavigateNextCard',
  },
  {
    action: { type: 'SELECT_CARD', cardId: 'card_1' },
    expected: 'handleSelectCard',
    args: ['card_1'],
  },
];

describe('dispatchInterviewIntent', () => {
  it.each(cases)('routes $action.type', async ({ action, expected, args }) => {
    const handlers = createHandlers();
    const allowed: IntentRuleResult = {
      decision: 'allowed',
      transition: {},
    };

    await dispatchInterviewIntent(handlers, action, allowed);

    if (args) {
      expect(handlers[expected]).toHaveBeenCalledWith(...args);
    } else {
      expect(handlers[expected]).toHaveBeenCalledTimes(1);
    }
    for (const key of Object.keys(handlers) as HandlerKey[]) {
      if (key === expected) {
        continue;
      }
      expect(handlers[key]).not.toHaveBeenCalled();
    }
  });

  it('skips dispatch when rule result is ignored', async () => {
    const handlers = createHandlers();
    const ignored: IntentRuleResult = {
      decision: 'ignored',
      reason: 'stt_already_idle',
      transition: {},
    };

    await dispatchInterviewIntent(handlers, { type: 'STT_STOP' }, ignored);

    for (const key of Object.keys(handlers) as HandlerKey[]) {
      expect(handlers[key]).not.toHaveBeenCalled();
    }
  });
});
