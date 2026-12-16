// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18n/index';
import type {
  InterviewUserAction,
  InterviewViewState,
} from
  'renderer/application/types/InterviewApplicationTypes';
import type { InterviewSession } from 'shared/interview-replay/types';
import { InterviewReplayDetail } from '../InterviewReplayDetail';

vi.mock(
  'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring',
  () => ({
    useShortcutActionWiring: vi.fn(),
  })
);

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

afterEach(() => {
  cleanup();
});

const createSessionFixture = (): InterviewSession => ({
  id: 'session-focus',
  title: 'Focus session',
  description: '',
  interviewer: '',
  startedAt: 1,
  endedAt: null,
  tags: [],
  metadata: {},
});

const createOverlayViewStateFixture = (): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  pendingQuestion: {
    text: '',
    source: 'user',
    timestamp: 0,
  },
  cards: {
    all: [
      {
        cardId: 'card-1',
        questionText: 'What is caching?',
        isActive: true,
        answer: {
          summary: 'Cache data close to reads.',
          keyPoints: ['Reduce repeated computation.'],
          explanation: 'Caching avoids repeated expensive operations.',
        },
      },
    ],
    activeCardId: 'card-1',
    totalCount: 1,
    hasMore: false,
  },
});

describe('InterviewReplayDetail focus view mode', () => {
  it('uses the controlled viewMode and reports view mode changes', () => {
    const onViewModeChange = vi.fn();

    render(
      <InterviewReplayDetail
        session={createSessionFixture()}
        overlayViewState={createOverlayViewStateFixture()}
        isAlwaysOnTop={false}
        cardQuery=""
        onCardQueryChange={vi.fn()}
        onOverlayAction={vi.fn()}
        onUpdateSession={vi.fn()}
        viewMode="focus"
        onViewModeChange={onViewModeChange}
      />
    );

    expect(screen.getByTestId('view-mode-focus-btn')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.click(screen.getByTestId('view-mode-standard-btn'));

    expect(onViewModeChange).toHaveBeenCalledWith('standard');
  });

  it('exits focus mode via the testid-anchored close button', () => {
    // 宣传片光标引擎按此锚点定位 ✕ 退出按钮（i18n aria-label 不稳定）。
    const onViewModeChange = vi.fn();

    render(
      <InterviewReplayDetail
        session={createSessionFixture()}
        overlayViewState={createOverlayViewStateFixture()}
        isAlwaysOnTop={false}
        cardQuery=""
        onCardQueryChange={vi.fn()}
        onOverlayAction={vi.fn()}
        onUpdateSession={vi.fn()}
        viewMode="focus"
        onViewModeChange={onViewModeChange}
      />
    );

    fireEvent.click(screen.getByTestId('focus-mode-exit-btn'));

    expect(onViewModeChange).toHaveBeenCalledWith('standard');
  });

  it('dispatches DELETE_CARD from focus mode card actions', async () => {
    const actions: InterviewUserAction[] = [];
    const onRequestCardDelete = vi.fn();

    render(
      <InterviewReplayDetail
        session={createSessionFixture()}
        overlayViewState={createOverlayViewStateFixture()}
        isAlwaysOnTop={false}
        cardQuery=""
        onCardQueryChange={vi.fn()}
        onOverlayAction={action => actions.push(action)}
        onRequestCardDelete={onRequestCardDelete}
        onUpdateSession={vi.fn()}
        viewMode="focus"
        onViewModeChange={vi.fn()}
      />
    );

    fireEvent.click(screen.getByLabelText('卡片操作'));
    fireEvent.click(screen.getByText('删除卡片'));
    expect(onRequestCardDelete).toHaveBeenCalledWith({
      cardId: 'card-1',
      questionText: 'What is caching?',
    });
    expect(actions).not.toContainEqual({ type: 'DELETE_CARD', cardId: 'card-1' });
  });
});
