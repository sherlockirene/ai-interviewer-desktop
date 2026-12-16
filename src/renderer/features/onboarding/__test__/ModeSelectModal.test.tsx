// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { ModeSelectModal } from '../ModeSelectModal';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('ModeSelectModal', () => {
  it('renders modal with Server and BYOK options', () => {
    render(<ModeSelectModal onModeSelect={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByTestId('mode-select-modal')).toBeInTheDocument();
    expect(screen.getByTestId('mode-select-server')).toBeInTheDocument();
    expect(screen.getByTestId('mode-select-byok')).toBeInTheDocument();
    expect(screen.getByTestId('mode-select-skip')).toBeInTheDocument();
  });

  it('calls onModeSelect("server") when Server card clicked', () => {
    const onModeSelect = vi.fn();
    render(<ModeSelectModal onModeSelect={onModeSelect} onSkip={vi.fn()} />);
    fireEvent.click(screen.getByTestId('mode-select-server'));
    expect(onModeSelect).toHaveBeenCalledWith('server');
  });

  it('calls onModeSelect("byok") when BYOK card clicked', () => {
    const onModeSelect = vi.fn();
    render(<ModeSelectModal onModeSelect={onModeSelect} onSkip={vi.fn()} />);
    fireEvent.click(screen.getByTestId('mode-select-byok'));
    expect(onModeSelect).toHaveBeenCalledWith('byok');
  });

  it('calls onSkip when skip link clicked', () => {
    const onSkip = vi.fn();
    render(<ModeSelectModal onModeSelect={vi.fn()} onSkip={onSkip} />);
    fireEvent.click(screen.getByTestId('mode-select-skip'));
    expect(onSkip).toHaveBeenCalled();
  });

  it('calls onSkip when overlay clicked', () => {
    const onSkip = vi.fn();
    render(<ModeSelectModal onModeSelect={vi.fn()} onSkip={onSkip} />);
    fireEvent.click(screen.getByTestId('mode-select-modal'));
    expect(onSkip).toHaveBeenCalled();
  });
});
