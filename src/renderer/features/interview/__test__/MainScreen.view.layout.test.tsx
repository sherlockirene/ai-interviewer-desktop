// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MainScreenView } from '../MainScreen.view';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];
const renderStats = vi.hoisted(() => ({
  replayDetail: 0,
  contextPanel: 0,
}));

vi.mock('../ui/mockInterview/MockInterviewSession', () => ({
  MockInterviewSession: ({ card, onEnd }: { card: { questionText: string; metadata?: { candidateAnswerText?: string } }; onEnd: () => void }) => <section data-testid="mock-interview-session">{card.questionText}{card.metadata?.candidateAnswerText}<button data-testid="mock-end-action" onClick={onEnd}>结束</button></section>,
}));

vi.mock('../container', () => {
  const MainScreenShell = ({
    content,
    pendingQuestion,
    replayFloatingOverlay,
  }: {
    content: React.ReactNode;
    pendingQuestion?: React.ReactNode;
    replayFloatingOverlay?: React.ReactNode;
  }) => (
      <div data-testid="shell-mock">
      <div data-testid="floating-slot-mock">{replayFloatingOverlay}</div>
      <div data-testid="content-slot-mock">{content}</div>
      <div data-testid="pending-slot-mock">{pendingQuestion}</div>
    </div>
  );
  return {
    MAIN_SCREEN_TEXT: {
      title: 'Interview',
      description: 'desc',
      replayControls: {
        expand: '展开',
        create: '新建',
      },
      modal: {
        close: 'Close',
        settingsTitle: 'Settings',
        settingsAria: 'Settings',
        aboutTitle: 'About',
        aboutAria: 'About',
      },
    },
    getPendingSttState: () => 'idle',
    MainScreenShell,
    MainReplaySidebar: () => null,
    MainScreenDialogs: () => null,
    MainScreenPanels: ({
      className,
      detailPanel,
    }: {
      className?: string;
      detailPanel?: ReactNode;
    }) => (
      <div data-testid="panels-mock" data-class-name={className ?? ''}>
        {detailPanel}
      </div>
    ),
    MainOnboardingFlow: () => <div data-testid="mode-select-modal" />,
    ReplayFloatingControls: ({
      expandLabel,
      createLabel,
      onExpandReplayList,
      onCreateSession,
    }: {
      expandLabel: string;
      createLabel: string;
      onExpandReplayList: () => void;
      onCreateSession: () => void;
    }) => (
      <div data-testid="replay-floating-controls">
        <button
          type="button"
          aria-label={expandLabel}
          onClick={onExpandReplayList}
        />
        <button
          type="button"
          aria-label={createLabel}
          onClick={onCreateSession}
        />
      </div>
    ),
    MainPendingQuestionBridge: ({
      overlayViewState,
      isInitialQuestion,
      onOverlayAction,
      onRuntimeAction,
    }: {
      overlayViewState: {
        interviewMode?: 'interviewee' | 'interviewer';
        cards?: { activeCardId: string | null };
      };
      isInitialQuestion?: boolean;
      onOverlayAction: (action: unknown) => void;
      onRuntimeAction: (action: unknown) => void;
    }) => (
      <button
        type="button"
        data-testid="pending-get-answer"
        data-initial-question={String(Boolean(isInitialQuestion))}
        onClick={() => {
          if (overlayViewState.interviewMode === 'interviewer') {
            onOverlayAction({
              type: 'SUBMIT_CAPTURE_DRAFT',
              draft: {
                kind: 'candidate_answer',
                text: '什么是星星？',
                semanticRole: 'candidate_answer_source',
              },
            });
          } else {
            onOverlayAction({
              type: 'AI_REQUEST_ANSWER',
              question: '什么是星星？',
              forceCreateCard: true,
            });
          }
          onRuntimeAction({ type: 'DISMISS_PENDING_QUESTION' });
        }}
      >
        send
      </button>
    ),
  };
});

vi.mock('../ui', () => ({
  InterviewReplayDetail: () => {
    renderStats.replayDetail += 1;
    return <div data-testid="replay-detail-mock" />;
  },
}));

vi.mock('../ui/interviewContext/InterviewContextPanel', () => ({
  InterviewContextPanel: () => {
    renderStats.contextPanel += 1;
    return <div data-testid="interview-context-panel-mock" />;
  },
}));

vi.mock('../ui/PendingQuestionPanel', () => ({
  PendingQuestionPanel: ({
    onGetAnswer,
    sendLabel,
    submitDisabled,
  }: {
    onGetAnswer?: (text: string) => void;
    sendLabel?: string;
    submitDisabled?: boolean;
  }) => (
    <button
      type="button"
      data-testid="pending-get-answer"
      disabled={submitDisabled}
      onClick={() => onGetAnswer?.('什么是星星？')}
    >
      {sendLabel ?? 'send'}
    </button>
  ),
}));

let mockHasCompletedOnboarding = true;
let mockDontShowOnStartup = true;
const mockSetUsageMode = vi.fn();
const mockCompleteOnboarding = vi.fn();
const mockResetOnboarding = vi.fn();
vi.mock('renderer/store/settings/useSettingsStore', () => ({
  useSettingsStore: (selector?: (s: Record<string, unknown>) => unknown) => {
    const state = {
      hasCompletedOnboarding: mockHasCompletedOnboarding,
      dontShowOnStartup: mockDontShowOnStartup,
      onboardingVersion: 0,
      resetOnboarding: mockResetOnboarding,
      usageMode: null,
      setUsageMode: mockSetUsageMode,
      completeOnboarding: mockCompleteOnboarding,
      availableProvidersByDomain: { ai: [], embedding: [], stt: [] },
      providerSourceByDomain: {},
    };
    return selector ? selector(state) : state;
  },
}));


const createState = (
  selectedSession: unknown = { id: 'session-1' },
  overlayOverrides: Record<string, unknown> = {}
) =>
  ({
    overlayViewState: {
      pendingQuestion: null,
      stt: {},
      ...overlayOverrides,
    },
    replayState: {
      viewState: {
        selectedSession,
        sessions: selectedSession ? [selectedSession] : [],
        selectedSessionId: selectedSession ? (selectedSession as { id: string }).id : null,
        cardQuery: '',
      },
      onSelectSession: vi.fn(),
      onCreateSession: vi.fn(),
      onCardQueryChange: vi.fn(),
      onOverlayAction: vi.fn(),
      onExportSession: vi.fn(),
      onUpdateSession: vi.fn(),
      onUpdateSessionById: vi.fn(),
      onResetTranscript: vi.fn(),
      pendingDeleteIds: [],
      onUndoSttAppend: vi.fn(),
    },
    viewState: {
      stt: {
        partialText: null,
        finalText: null,
        windowBufferedSec: 0,
        status: 'idle',
      },
    },
    sttSentenceWindowSec: 60,
    sttServiceCapability: { maxWindowSec: 60 },
    sttProvider: undefined,
    sttControlEnabled: true,
    sttControlHint: '',
    quickControlHandlers: {
      onToggleStt: vi.fn(),
      onOpacityChange: vi.fn(),
      onToggleAlwaysOnTop: vi.fn(),
    },
    handleUserAction: vi.fn(),
    isReplayListCollapsed: false,
    shouldShowHeaderBar: false,
    alwaysOnTop: false,
    appNavItems: [],
    updateBadge: null,
    handleCollapseReplayList: vi.fn(),
    handleExpandReplayList: vi.fn(),
    handleNavSelect: vi.fn(),
    statusModel: {
      micState: 'ready',
      sttState: 'idle',
      micErrorMessage: null,
      sttErrorMessage: null,
    },
    memoryStatus: {
      shortTermEnabled: true,
      longTermState: 'idle',
    },
    activeModal: null,
    modalTestIds: {
      settings: 'settings-modal',
      about: 'about-modal',
    },
    setActiveModal: vi.fn(),
    authSession: { state: 'anonymous' },
    handleLoginPassword: vi.fn(),
    handleLogout: vi.fn(),
    handleRefreshSession: vi.fn(),
    audioDevices: [],
    overlayOpacity: 100,
    setSelectedAudioDeviceId: vi.fn(),
    refreshAudioDevices: vi.fn(),
    notificationState: {
      messages: [],
      history: [],
      dismiss: vi.fn(),
      pauseAutoDismiss: vi.fn(),
      resumeAutoDismiss: vi.fn(),
    },
    isInterviewBusy: false,
    handleNotificationAction: vi.fn(),
  }) as const;

const createInterviewContext = () =>
  ({
    interviewContextEnabled: false,
    resume: null,
    jobDescription: '',
    compactSummary: null,
    resumeStatus: 'idle',
    jobStatus: 'idle',
    sessionTitle: '',
    onSessionTitleChange: vi.fn(),
    isResumeRawEditing: false,
    isJobRawEditing: false,
    isResumeStructuredEditing: false,
    isJobStructuredEditing: false,
    draftResumeText: '',
    draftJobText: '',
    onDraftResumeTextChange: vi.fn(),
    onDraftJobTextChange: vi.fn(),
    onResumeChange: vi.fn(),
    onJobChange: vi.fn(),
    onStartResumeRawEdit: vi.fn(),
    onStartJobRawEdit: vi.fn(),
    onCancelResumeRawEdit: vi.fn(),
    onCancelJobRawEdit: vi.fn(),
    onSubmitResumeExtract: vi.fn(),
    onSubmitJobExtract: vi.fn(),
    onStopResumeExtract: vi.fn(),
    onStopJobExtract: vi.fn(),
    onStartResumeStructuredEdit: vi.fn(),
    onStartJobStructuredEdit: vi.fn(),
    onCancelResumeStructuredEdit: vi.fn(),
    onCancelJobStructuredEdit: vi.fn(),
    onSaveResumeStructuredEdit: vi.fn(),
    onSaveJobStructuredEdit: vi.fn(),
    lastResumeRequestId: null,
    lastJobRequestId: null,
    onEndInterview: vi.fn(),
  }) as const;

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  renderStats.replayDetail = 0;
  renderStats.contextPanel = 0;
  mockHasCompletedOnboarding = true;
  mockDontShowOnStartup = true;
});

describe('MainScreenView layout', () => {
  it('does not rerender replay detail when only context stream text changes', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const state = createState();
    const firstContext = {
      ...createInterviewContext(),
      interviewContextEnabled: true,
      lastResumeRequestId: 1,
    };

    act(() => {
      root.render(
        <MainScreenView
          state={state as never}
          interviewContext={firstContext as never}
        />
      );
    });

    act(() => {
      root.render(
        <MainScreenView
          state={state as never}
          interviewContext={{
            ...firstContext,
            lastResumeRequestId: 2,
          } as never}
        />
      );
    });

    expect(renderStats.replayDetail).toBe(1);
  });

  it('does not rerender context panel when only QA stream state changes', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const context = {
      ...createInterviewContext(),
      interviewContextEnabled: true,
    };
    const state = createState();

    act(() => {
      root.render(
        <MainScreenView state={state as never} interviewContext={context as never} />
      );
    });

    act(() => {
      root.render(
        <MainScreenView
          state={{
            ...state,
            overlayViewState: {
              ...state.overlayViewState,
              ai: { status: 'streaming', rawText: '回答流式片段' },
            },
          } as never}
          interviewContext={context as never}
        />
      );
    });

    expect(renderStats.contextPanel).toBe(1);
  });

  it('lets a new empty session use the available replay height', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainScreenView
          state={createState() as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    const shell = container.querySelector('[data-testid="shell-mock"]');
    const contentRoot = shell?.querySelector(
      '[data-testid="content-slot-mock"] > div'
    ) as HTMLElement | null;
    expect(contentRoot).not.toBeNull();
    const contentClasses = new Set((contentRoot?.className ?? '').split(' '));
    expect(contentClasses.has('min-h-0')).toBe(true);
    expect(contentClasses.has('flex')).toBe(true);
    expect(contentClasses.has('flex-col')).toBe(true);

    const panels = contentRoot?.querySelector(
      '[data-testid="panels-mock"]'
    ) as HTMLElement | null;
    expect(panels).not.toBeNull();
    const panelsClassName = panels?.getAttribute('data-class-name') ?? '';
    expect(panelsClassName).toContain('w-full');
    expect(panelsClassName).toContain('min-h-0');
    expect(panelsClassName).toContain('flex-1');
    expect(panelsClassName).not.toContain('min-h-[32rem]');
    expect(
      container.querySelector('[data-testid="pending-get-answer"]')?.getAttribute(
        'data-initial-question'
      )
    ).toBe('true');
  });

  it('keeps the regular replay layout content-sized when QA cards exist', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const emptyState = createState();
    const stateWithCard = {
      ...emptyState,
      overlayViewState: {
        ...emptyState.overlayViewState,
        cards: {
          all: [{ cardId: 'card-1', questionText: 'Q1', isActive: true }],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      replayState: {
        ...emptyState.replayState,
        viewState: {
          ...emptyState.replayState.viewState,
          cardsStatus: 'ready',
        },
      },
    };

    act(() => {
      root.render(
        <MainScreenView
          state={stateWithCard as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    const panels = container.querySelector('[data-testid="panels-mock"]');
    const panelsClassName = panels?.getAttribute('data-class-name') ?? '';
    expect(panelsClassName).toContain('min-h-[32rem]');
    expect(panelsClassName).not.toContain('flex-1');
  });

  it('renders full empty guide when no session is selected', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    const interviewContext = {
      ...createInterviewContext(),
      interviewContextEnabled: true,
    };

    act(() => {
      root.render(
        <MainScreenView
          state={createState(null) as never}
          interviewContext={interviewContext as never}
        />
      );
    });

    expect(
      container.querySelector('[data-testid="interview-context-panel-mock"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="replay-detail-mock"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="interview-empty-guide"]')
    ).not.toBeNull();
    expect(container.textContent).toContain('Start a high-quality interview.');
    expect(container.textContent).toContain(
      'Live transcription · Answer assistance · Memory system'
    );
    expect(container.textContent).not.toContain(
      '输入第一个问题后，将自动创建面试会话'
    );
    expect(container.textContent).not.toContain(
      '你也可以从左侧选择历史面试继续。'
    );
  });

  it('renders replay floating controls when replay list is collapsed', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const base = createState();
    const state = {
      ...base,
      replayState: { ...base.replayState, onReturnHome: vi.fn() },
      isReplayListCollapsed: true,
    };

    act(() => {
      root.render(
        <MainScreenView
          state={state as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    const floatingControls = container.querySelector(
      '[data-testid="replay-floating-controls"]'
    );
    const expandButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="展开"]'
    );
    const createButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="新建"]'
    );

    expect(floatingControls).not.toBeNull();

    act(() => {
      expandButton?.click();
      createButton?.click();
    });

    expect(state.handleExpandReplayList).toHaveBeenCalledTimes(1);
    expect(state.replayState.onReturnHome).toHaveBeenCalledTimes(1);
    expect(state.replayState.onCreateSession).not.toHaveBeenCalled();
  });

  it('InterviewEmptyGuide section does not have app-drag class (tooltip clickability)', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainScreenView
          state={createState(null) as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    const section = container.querySelector('[data-testid="interview-empty-guide"]') as HTMLElement | null;
    expect(section).not.toBeNull();
    const classes = (section?.className ?? '').split(' ');
    expect(classes).not.toContain('app-drag');
  });

  it('renders onboarding wizard when onboarding is not completed and no session selected', () => {
    mockHasCompletedOnboarding = false;
    mockDontShowOnStartup = false;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainScreenView
          state={createState(null) as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    expect(
      container.querySelector('[data-testid="mode-select-modal"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="interview-empty-guide"]')
    ).not.toBeNull();
  });

  it('routes pending send to replay overlay actions when a session is selected', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const state = createState();

    act(() => {
      root.render(
        <MainScreenView
          state={state as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    const sendButton = container.querySelector(
      '[data-testid="pending-get-answer"]'
    ) as HTMLButtonElement | null;
    expect(sendButton).not.toBeNull();

    act(() => {
      sendButton?.click();
    });

    expect(state.replayState.onOverlayAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: '什么是星星？',
      forceCreateCard: true,
    });
    expect(state.handleUserAction).toHaveBeenCalledWith({
      type: 'DISMISS_PENDING_QUESTION',
    });
    expect(state.handleUserAction).not.toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: '什么是星星？',
      forceCreateCard: true,
    });
  });

  it('routes pending send to capture draft in interviewer mode', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const state = createState(
      { id: 'session-1' },
      {
        interviewMode: 'interviewer',
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: '解释 useMemo 的作用',
              isActive: true,
            },
          ],
          activeCardId: 'card-1',
        },
      }
    );

    act(() => {
      root.render(
        <MainScreenView
          state={state as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    const sendButton = container.querySelector(
      '[data-testid="pending-get-answer"]'
    ) as HTMLButtonElement | null;
    expect(sendButton).not.toBeNull();

    act(() => {
      sendButton?.click();
    });

    expect(state.replayState.onOverlayAction).toHaveBeenCalledWith({
      type: 'SUBMIT_CAPTURE_DRAFT',
      draft: expect.objectContaining({
        kind: 'candidate_answer',
        text: '什么是星星？',
        semanticRole: 'candidate_answer_source',
      }),
    });
    expect(state.replayState.onOverlayAction).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'AI_REQUEST_ANSWER' })
    );
    expect(state.handleUserAction).toHaveBeenCalledWith({
      type: 'DISMISS_PENDING_QUESTION',
    });
  });

  it('routes pending send to replay overlay actions when no session is selected', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const state = createState(null);

    act(() => {
      root.render(
        <MainScreenView
          state={state as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    const sendButton = container.querySelector(
      '[data-testid="pending-get-answer"]'
    ) as HTMLButtonElement | null;
    expect(sendButton).not.toBeNull();

    act(() => {
      sendButton?.click();
    });

    expect(state.replayState.onOverlayAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: '什么是星星？',
      forceCreateCard: true,
    });
    expect(state.handleUserAction).toHaveBeenCalledWith({
      type: 'DISMISS_PENDING_QUESTION',
    });
  });

  it('renders both panels and tour overlay when onboarding incomplete but session selected', () => {
    mockHasCompletedOnboarding = false;
    mockDontShowOnStartup = false;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainScreenView
          state={createState() as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    // Main panels should render (session is selected)
    expect(
      container.querySelector('[data-testid="panels-mock"]')
    ).not.toBeNull();
    // Mode select modal should also render (onboarding not complete)
    expect(
      container.querySelector('[data-testid="mode-select-modal"]')
    ).not.toBeNull();
  });

  it('renders tour overlay even when no session selected and onboarding incomplete', () => {
    mockHasCompletedOnboarding = false;
    mockDontShowOnStartup = false;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainScreenView
          state={createState(null) as never}
          interviewContext={createInterviewContext() as never}
        />
      );
    });

    // No panels (no session selected)
    expect(
      container.querySelector('[data-testid="panels-mock"]')
    ).toBeNull();
    // But mode select modal should render
    expect(
      container.querySelector('[data-testid="mode-select-modal"]')
    ).not.toBeNull();
    // Empty guide should also render (modal is overlay, not replacement)
    expect(
      container.querySelector('[data-testid="interview-empty-guide"]')
    ).not.toBeNull();
  });
});

it('主页模拟面试入口创建模拟会话而不创建实时会话', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  const baseState = createState(null);
  const onCreateMockSession = vi.fn();
  const state = { ...baseState, replayState: { ...baseState.replayState, onCreateMockSession } };
  act(() => root.render(<MainScreenView state={state as never} interviewContext={createInterviewContext() as never} />));
  const button = container.querySelector<HTMLButtonElement>('[data-testid="empty-guide-mock-interview"]');
  expect(button).not.toBeNull();
  act(() => button?.click());
  expect(onCreateMockSession).toHaveBeenCalledOnce();
  expect(state.replayState.onCreateSession).not.toHaveBeenCalled();
});

it('面试官模式主页不显示模拟面试入口', () => {
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container); mountedRoots.push(root);
  const base = createState(null);
  const state = { ...base, replayState: { ...base.replayState, interviewMode: 'interviewer', onCreateMockSession: vi.fn() } };
  act(() => root.render(<MainScreenView state={state as never} interviewContext={createInterviewContext() as never} />));
  expect(container.querySelector('[data-testid="empty-guide-mock-interview"]')).toBeNull();
});

it('新建的模拟会话显示面试准备而非实时面试内容', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  const state = createState({ id: 'mock-1', metadata: { kind: 'mock' } });
  act(() => root.render(<MainScreenView state={state as never} interviewContext={createInterviewContext() as never} />));
  expect(container.querySelector('[data-testid="mock-interview-preparation"]')).not.toBeNull();
  expect(container.querySelectorAll('[data-mock-difficulty]')).toHaveLength(3);
  expect(container.querySelector('[data-testid="pending-get-answer"]')).toBeNull();
  const title = container.querySelector('[data-testid="mock-interview-preparation"] h1');
  const context = container.querySelector('[data-testid="interview-context-panel-mock"]');
  expect(Boolean(title && context && (title.compareDocumentPosition(context) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
});

it('模拟会话资料提取完成后点击开始会请求首题', () => {
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container); mountedRoots.push(root);
  const base = createState({ id: 'mock-1', metadata: { kind: 'mock' } });
  const onGenerateFirstQuestion = vi.fn();
  const state = { ...base, replayState: { ...base.replayState, onGenerateFirstQuestion } };
  const context = { ...createInterviewContext(), resume: { rawText: '简历', extractedInfo: { name: '周航' } }, jobDescription: { rawText: '岗位', extractedInfo: { title: '工程师' } } };
  act(() => root.render(<MainScreenView state={state as never} interviewContext={context as never} />));
  const button = container.querySelector<HTMLButtonElement>('[data-testid="mock-interview-start"]');
  expect(button?.disabled).toBe(false);
  act(() => button?.click());
  expect(onGenerateFirstQuestion).toHaveBeenCalledOnce();
});

it('模拟准备页始终允许填写资料，即使实时上下文开关关闭', () => {
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container); mountedRoots.push(root);
  const state = createState({ id: 'mock-1', metadata: { kind: 'mock' } });
  const context = { ...createInterviewContext(), interviewContextEnabled: false };
  act(() => root.render(<MainScreenView state={state as never} interviewContext={context as never} />));
  expect(container.querySelector('[data-testid="interview-context-panel-mock"]')).not.toBeNull();
});

it('已生成首题的模拟会话进入作答页，不提前展示参考答案', () => {
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container); mountedRoots.push(root);
  const base = createState({ id: 'mock-1', metadata: { kind: 'mock' } });
  const state = { ...base, replayState: { ...base.replayState, viewState: { ...base.replayState.viewState, cards: [{ cardId: 'q1', interviewId: 'mock-1', questionText: '缓存如何保持一致？', summary: '不可提前展示的答案', createdAt: 1, metadata: {} }], cardsTotalCount: 1 } } };
  act(() => root.render(<MainScreenView state={state as never} interviewContext={createInterviewContext() as never} />));
  expect(container.querySelector('[data-testid="mock-interview-session"]')).not.toBeNull();
  expect(container.textContent).toContain('缓存如何保持一致？');
  expect(container.textContent).not.toContain('不可提前展示的答案');
  expect(container.querySelector('[data-testid="mock-interview-preparation"]')).toBeNull();
});

it('首题生成失败时准备页显示原因并保留重试入口', () => {
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container); mountedRoots.push(root);
  const base = createState({ id: 'mock-1', metadata: { kind: 'mock' } });
  const state = { ...base, replayState: { ...base.replayState, viewState: { ...base.replayState.viewState, firstQuestionStatus: 'error', firstQuestionErrorMessage: '模型不可用' } } };
  const context = { ...createInterviewContext(), resume: { extractedInfo: { name: '候选人' } }, jobDescription: { extractedInfo: { title: '工程师' } } };
  act(() => root.render(<MainScreenView state={state as never} interviewContext={context as never} />));
  expect(container.textContent).toContain('模型不可用');
  expect(container.querySelector<HTMLButtonElement>('[data-testid="mock-interview-start"]')?.disabled).toBe(false);
});

it('继续模拟面试使用完整题卡恢复已经保存的回答', () => {
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container); mountedRoots.push(root);
  const base = createState({ id: 'mock-1', metadata: { kind: 'mock' } });
  const lite = { cardId: 'q1', interviewId: 'mock-1', questionText: '问题', createdAt: 1 };
  const state = { ...base, replayState: { ...base.replayState, viewState: { ...base.replayState.viewState, cards: [lite], activeCardDetail: { cardId: 'q1', interviewId: 'mock-1', metadata: { candidateAnswerText: '已保存回答' } } } } };
  act(() => root.render(<MainScreenView state={state as never} interviewContext={createInterviewContext() as never} />));
  expect(container.textContent).toContain('已保存回答');
  expect(container.textContent).toContain('问题');
});

it('结束模拟面试时绑定当前题卡所属会话', () => {
  const container = document.createElement('div'); document.body.appendChild(container);
  const root = createRoot(container); mountedRoots.push(root);
  const base = createState({ id: 'mock-1', metadata: { kind: 'mock' } });
  const onUpdateSessionById = vi.fn();
  const state = { ...base, replayState: { ...base.replayState, onUpdateSessionById, viewState: { ...base.replayState.viewState, cards: [{ cardId: 'q1', interviewId: 'mock-1', questionText: '问题', createdAt: 1 }] } } };
  act(() => root.render(<MainScreenView state={state as never} interviewContext={createInterviewContext() as never} />));
  act(() => container.querySelector<HTMLButtonElement>('[data-testid="mock-end-action"]')?.click());
  expect(onUpdateSessionById).toHaveBeenCalledWith('mock-1', { endedAt: expect.any(Number) });
  expect(state.replayState.onUpdateSession).not.toHaveBeenCalled();
});
