// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

import {
  createReplayInteractionDiagnostic,
} from '../replayInteractionDiagnostics';

describe('replayInteractionDiagnostics', () => {
  it('stays silent when the development diagnostic is disabled', () => {
    const logger = { debug: vi.fn() };
    const diagnostic = createReplayInteractionDiagnostic({
      enabled: false,
      logger,
      now: () => 100,
    });

    diagnostic.start({ mode: 'interviewee', cardId: 'card-1' });
    diagnostic.mark('ai_returned');

    expect(logger.debug).not.toHaveBeenCalled();
  });

  it('records masked hit-test data without button text', () => {
    const logger = { debug: vi.fn() };
    const diagnostic = createReplayInteractionDiagnostic({
      enabled: true,
      logger,
      now: () => 100,
    });
    const button = document.createElement('button');
    button.textContent = '不应写入日志的按钮文案';
    button.dataset.replayCardReviewAction = '';
    document.body.appendChild(button);

    diagnostic.start({ mode: 'interviewer', cardId: 'card-1' });
    diagnostic.recordPointerDown({ target: button } as unknown as PointerEvent);

    expect(logger.debug).toHaveBeenCalledWith(
      '[replay-interaction:diag]',
      expect.objectContaining({
        event: 'pointer_down',
        targetTag: 'button',
        targetMarkers: ['replayCardReviewAction'],
        hasSessionProgressOverlay: false,
      })
    );
    expect(JSON.stringify(logger.debug.mock.calls)).not.toContain(
      button.textContent ?? ''
    );
    document.body.removeChild(button);
  });
});
