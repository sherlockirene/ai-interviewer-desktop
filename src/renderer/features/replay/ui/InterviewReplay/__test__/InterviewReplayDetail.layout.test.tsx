// Layout tests for InterviewReplayDetail fixed pending panel.
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';

import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { InterviewReplayDetail } from 'renderer/features/interview/ui';
import { createMockSession } from
  'renderer/features/interview/ui/__test__/interviewReplayDetailSessionTestUtils';

const createViewState = (): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle', questionDisplayMode: 'raw' },
  ai: { status: 'idle' },
  cards: { all: [], activeCardId: null, totalCount: 0, hasMore: false },
});

describe('InterviewReplayDetail layout', () => {
  it('lets an empty QA canvas fill the replay area while the outer container owns scrolling', () => {
    const html = renderToString(
      <InterviewReplayDetail
        session={createMockSession('layout')}
        overlayViewState={createViewState()}
        isAlwaysOnTop={false}
        showOverlayWhenEmpty={false}
        pendingSttState="idle"
        pendingPartialTranscript={null}
        pendingFinalTranscript={null}
        cardQuery=""
        onCardQueryChange={() => undefined}
        onOverlayAction={() => undefined}
        onResetTranscript={() => undefined}
        onUndoSttAppend={() => undefined}
        onUpdateSession={() => undefined}
      />
    );

    expect(html).toContain('data-testid="replay-scroll-area"');
    expect(html).toMatch(
      /data-testid="replay-scroll-area" class="flex min-h-0 flex-col px-1 pb-3 flex-1"/
    );
    expect(html).toContain('data-interview-empty-state="true"');
    expect(html).not.toContain('data-testid="replay-action-bar"');
    // Pending panel is now rendered in MainScreenShell, not InterviewReplayDetail
    // expect(html).toContain('data-testid="replay-pending-panel"');
  });
});
