// @vitest-environment jsdom
// Unit tests for session edit actions prompt-context preservation.

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useInterviewContextSessionEditActions } from '../useInterviewContextSessionEditActions';

type HookHandle = ReturnType<typeof useInterviewContextSessionEditActions>;

describe('useInterviewContextSessionEditActions', () => {
  let latestHandle: HookHandle | null = null;

  const updateSessionUiState = vi.fn();
  const applyContextOverride = vi.fn();
  const persistContext = vi.fn();

  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (
    container: HTMLDivElement,
    root: ReturnType<typeof createRoot>
  ) => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  };

  const TestHarness = () => {
    latestHandle = useInterviewContextSessionEditActions({
      sessionId: 'session-1',
      currentContext: {
        resume: {
          rawText: '张三简历',
          extractedInfo: { name: '张三' },
          compactSummary: '候选人张三',
          contextPrompt: '候选人：张三',
        },
        jobDescription: {
          rawText: '前端岗位',
          extractedInfo: { position: '前端工程师' },
          compactSummary: '招聘前端工程师',
          contextPrompt: '岗位：前端工程师',
        },
        compactSummary: '候选人张三 → 招聘前端工程师',
        promptContext: '候选人：张三\n\n岗位：前端工程师',
      },
      updateSessionUiState,
      applyContextOverride,
      persistContext,
    });

    return null;
  };

  beforeEach(() => {
    latestHandle = null;
    updateSessionUiState.mockReset();
    applyContextOverride.mockReset();
    persistContext.mockReset();
    persistContext.mockResolvedValue(true);
  });

  it('switches into resume structured editing without mutating context', async () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<TestHarness />);
    });

    await act(async () => {
      latestHandle?.onStartResumeRawEdit();
      await Promise.resolve();
    });

    expect(applyContextOverride).not.toHaveBeenCalled();
    expect(persistContext).not.toHaveBeenCalled();
    expect(updateSessionUiState).toHaveBeenCalledWith(
      'session-1',
      expect.any(Function)
    );

    cleanup(container, root);
  });

  it('switches into job structured editing without mutating context', async () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<TestHarness />);
    });

    await act(async () => {
      latestHandle?.onStartJobRawEdit();
      await Promise.resolve();
    });

    expect(applyContextOverride).not.toHaveBeenCalled();
    expect(persistContext).not.toHaveBeenCalled();
    expect(updateSessionUiState).toHaveBeenCalledWith(
      'session-1',
      expect.any(Function)
    );

    cleanup(container, root);
  });

  it('rebuilds prompt context when saving edited resume structured fields', async () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<TestHarness />);
    });

    await act(async () => {
      await latestHandle?.onSaveResumeStructuredEdit?.({
        name: '王五',
        coreSkills: ['TypeScript', 'React'],
        yearsOfExperience: '8年经验',
      });
    });

    expect(applyContextOverride).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        resume: expect.objectContaining({
          extractedInfo: {
            name: '王五',
            coreSkills: ['TypeScript', 'React'],
            yearsOfExperience: '8年经验',
          },
          contextPrompt: expect.stringContaining('姓名: 王五'),
        }),
        promptContext: expect.stringContaining('核心技能: TypeScript / React'),
        compactSummary: '',
      })
    );
    expect(persistContext).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        promptContext: expect.stringContaining('岗位上下文'),
      }),
      expect.any(String)
    );

    cleanup(container, root);
  });
});
