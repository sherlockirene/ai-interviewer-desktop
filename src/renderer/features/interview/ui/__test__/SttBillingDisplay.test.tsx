// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SttBillingDisplay } from '../SttBillingDisplay';

afterEach(cleanup);

describe('SttBillingDisplay', () => {
  it('returns null when both totalAttempts and successfulCommits are 0', () => {
    const { container } = render(
      <SttBillingDisplay
        summary={{ totalAttempts: 0, successfulCommits: 0, totalSeconds: 0 }}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders when successfulCommits > 0 even if totalAttempts is 0 (E2E bypass case)', () => {
    render(
      <SttBillingDisplay
        summary={{ totalAttempts: 0, successfulCommits: 1, totalSeconds: 5 }}
      />,
    );
    const display = screen.getByTestId('stt-billing-display');
    expect(display).toBeTruthy();
    expect(display.textContent).toContain('STT');
    expect(display.textContent).toContain('0(1');
    expect(display.textContent).toContain('5s');
  });

  it('renders when totalAttempts > 0', () => {
    render(
      <SttBillingDisplay
        summary={{ totalAttempts: 2, successfulCommits: 2, totalSeconds: 10 }}
      />,
    );
    const display = screen.getByTestId('stt-billing-display');
    expect(display).toBeTruthy();
    expect(display.textContent).toContain('2(2');
    expect(display.textContent).toContain('10s');
  });

  it('has red highlight when all attempts failed (successfulCommits === 0)', () => {
    render(
      <SttBillingDisplay
        summary={{ totalAttempts: 3, successfulCommits: 0, totalSeconds: 15 }}
      />,
    );
    const display = screen.getByTestId('stt-billing-display');
    expect(display.className).toContain('text-[var(--ui-status-error)]');
    expect(display.textContent).toContain('3(0');
  });

  it('formats duration correctly for minutes', () => {
    render(
      <SttBillingDisplay
        summary={{ totalAttempts: 1, successfulCommits: 1, totalSeconds: 125 }}
      />,
    );
    const display = screen.getByTestId('stt-billing-display');
    expect(display.textContent).toContain('2m5s');
  });

  it('rounds fractional seconds before rendering duration', () => {
    render(
      <SttBillingDisplay
        summary={{
          totalAttempts: 1,
          successfulCommits: 1,
          totalSeconds: 4.69999999999,
        }}
      />,
    );

    expect(screen.getByTestId('stt-billing-display').textContent).toContain(
      '5s',
    );
  });

  it('has correct aria-label for accessibility', () => {
    render(
      <SttBillingDisplay
        summary={{ totalAttempts: 2, successfulCommits: 1, totalSeconds: 8 }}
      />,
    );
    const display = screen.getByTestId('stt-billing-display');
    expect(display.getAttribute('aria-label')).toBe(
      'STT: 2 attempts, 1 successful, 8s',
    );
  });
});
