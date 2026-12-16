import { describe, expect, it, vi } from 'vitest';
import type {
  AiTaskPresentationFinalizer,
  AiTaskPresentationPublisher,
} from '../aiTaskPresentationStore';
import { createAiTaskPresentationTerminalCoordinator } from '../aiTaskExecutionPresentation';

describe('aiTaskExecutionPresentation', () => {
  it('延迟页面终态直到 Delivery finalize，并且只发布一次', () => {
    const publisher: AiTaskPresentationPublisher<{ text: string }> = {
      publish: vi.fn(),
    };
    let finalizer: AiTaskPresentationFinalizer | undefined;
    const coordinator = createAiTaskPresentationTerminalCoordinator({
      publisher,
      defer: true,
      onFinalizer: nextFinalizer => {
        finalizer = nextFinalizer;
      },
    });

    coordinator.publish({
      phase: 'completed',
      rawText: '原始答案',
      result: { text: '原始结果' },
    });
    expect(publisher.publish).not.toHaveBeenCalled();

    finalizer?.({
      rawText: '最终答案',
      result: { text: '最终结果' },
    });
    finalizer?.({ rawText: '不应再次覆盖' });

    expect(publisher.publish).toHaveBeenCalledTimes(1);
    expect(publisher.publish).toHaveBeenCalledWith({
      phase: 'completed',
      rawText: '最终答案',
      result: { text: '最终结果' },
    });
  });
});
