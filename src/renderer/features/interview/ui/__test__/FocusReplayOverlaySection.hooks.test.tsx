// @vitest-environment jsdom
// Unit tests for FocusReplayOverlaySection hook ordering.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';

import { createAiTaskPresentationRegistry } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { createTestAiTaskRequestController } from 'renderer/application/flows/ai/__test__/testAiTaskRequestController';
import {
  AiTaskTeleprompterPanel,
  FocusReplayOverlaySection,
} from 'renderer/features/interview/ui/FocusReplayOverlaySection';

describe('FocusReplayOverlaySection', () => {
  const roots: ReturnType<typeof createRoot>[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
  });

  it('切换会话获得 AI 编排器时保持 Hook 顺序不变', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    const taskController = createTestAiTaskRequestController();
    const baseProps = {
      overlayViewState: {
        status: 'idle' as const,
        stt: { status: 'idle' as const },
        ai: { status: 'idle' as const },
        cards: {
          all: [],
          activeCardId: null,
          totalCount: 0,
          hasMore: false,
        },
      },
      onOverlayAction: () => undefined,
      setViewMode: () => undefined,
      width: 320,
      fontSize: 'base' as const,
      lineHeight: 'comfortable' as const,
      autoScroll: false,
      scrollSpeed: 1,
      repeatScroll: false,
      repeatDelay: 0,
      onWidthChange: () => undefined,
      onFontSizeChange: () => undefined,
      onLineHeightChange: () => undefined,
      onAutoScrollChange: () => undefined,
      onScrollSpeedChange: () => undefined,
      onRepeatScrollChange: () => undefined,
      onRepeatDelayChange: () => undefined,
    } satisfies ComponentProps<typeof FocusReplayOverlaySection>;

    expect(() => {
      act(() => {
        root.render(<FocusReplayOverlaySection {...baseProps} />);
      });
      act(() => {
        root.render(
          <FocusReplayOverlaySection
            {...baseProps}
            selectedSessionId="session-1"
            taskController={taskController}
          />
        );
      });
    }).not.toThrow();
  });

  it('只在提词器叶子消费本请求快照，静态无关区域不重新执行', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    const presentationRegistry = createAiTaskPresentationRegistry();
    const scope = {
      sessionId: 'session-teleprompter-isolation',
      taskType: 'interview-answer',
      target: 'card',
      cardId: 'card-teleprompter-isolation',
      requestId: 'teleprompter-request-1',
    } as const;
    const unrelatedRender = vi.fn();

    function UnrelatedRegion() {
      unrelatedRender();
      return <div>静态区域</div>;
    }

    act(() => {
      root.render(
        <>
          <AiTaskTeleprompterPanel
            answer={{
              summary: '初始摘要',
              keyPoints: [],
              explanation: '',
            }}
            presentationScope={scope}
            presentationRegistry={presentationRegistry}
            width={320}
            fontSize="base"
            lineHeight="comfortable"
          />
          <UnrelatedRegion />
        </>
      );
    });

    const store = presentationRegistry.getOrCreate(scope);
    act(() => {
      store.publish({
        scope,
        phase: 'streaming',
        rawText: '当前提词器原始增量',
        result: {
          summary: '当前提词器摘要',
          keyPoints: ['当前提词器关键点'],
          explanation: '',
        },
      });
    });

    expect(container.textContent).toContain('当前提词器摘要');
    expect(unrelatedRender).toHaveBeenCalledTimes(1);
  });
});
