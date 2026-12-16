// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { SttStageHeader } from '../SttStageHeader';

describe('SttStageHeader', () => {
  it('renders status chip and emits reset action', () => {
    const onReset = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <SttStageHeader
          title="Capture (Energy Gate)"
          stageTestId="capture"
          enabled={false}
          enabledText="Enabled"
          disabledText="Disabled"
          resetLabel="Reset capture"
          onReset={onReset}
        />
      );
    });

    expect(
      container.querySelector('[data-testid="stt-stage-status-capture"]')
        ?.textContent
    ).toContain('Disabled');

    const resetButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Reset capture'
    );
    if (!resetButton) {
      throw new Error('Reset capture button not found');
    }
    fireEvent.click(resetButton);
    expect(onReset).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});

