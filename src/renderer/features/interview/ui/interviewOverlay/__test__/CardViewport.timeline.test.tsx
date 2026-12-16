// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CardViewport } from '../CardViewport';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('CardViewport timeline visuals', () => {
  it('允许组合页面隐藏时间线但保留共享卡片视口', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <CardViewport
          activeCardIndex={0}
          cardCount={1}
          totalCount={1}
          isSingleCard
          timelineItems={[
            { cardId: 'card-1', status: 'idle', absoluteIndex: 0 },
          ]}
          onSelectCardIndex={vi.fn()}
          showTimeline={false}
          timelineLabel="Attempt timeline"
          timelinePositionLabel="{current} / {total}"
          timelinePreviewLabel="Preview {index}"
          viewportLabel="Practice card viewport"
        >
          <div data-viewport-content>content</div>
        </CardViewport>
      );
    });

    expect(container.querySelector('[data-testid="dock-timeline"]')).toBeNull();
    expect(container.querySelector('[data-viewport-content]')).not.toBeNull();
  });

  it('renders dock timeline with correct markers and track', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <CardViewport
          activeCardIndex={1}
          cardCount={3}
          totalCount={3}
          isSingleCard={false}
          timelineItems={[
            { cardId: 'card-1', status: 'done', absoluteIndex: 1 },
            { cardId: 'card-2', status: 'generating', absoluteIndex: 2 },
            { cardId: 'card-3', status: 'error', absoluteIndex: 3 },
          ]}
          onSelectCardIndex={vi.fn()}
          timelineLabel="Card timeline"
          timelinePositionLabel="{current} / {total}"
          timelinePreviewLabel="Preview {index}"
          viewportLabel="Card viewport"
        >
          <div>content</div>
        </CardViewport>
      );
    });

    const timelineStrip = container.querySelector(
      '[data-testid="dock-timeline"]'
    );
    expect(timelineStrip).not.toBeNull();

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    expect(marker).not.toBeNull();
    const dot = marker?.querySelector('span');
    expect(dot?.getAttribute('class')).toContain('bg-[var(--ui-status-info)]');

    const track = container.querySelector('[data-testid="card-timeline-track"]');
    expect(track).not.toBeNull();
  });

  it('固定 Dock 高度并让超长卡片内容只在视口内部滚动', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <CardViewport
          activeCardIndex={0}
          cardCount={2}
          totalCount={2}
          isSingleCard={false}
          timelineItems={[
            { cardId: 'attempt-current', status: 'done', absoluteIndex: 0 },
            { cardId: 'attempt-history', status: 'done', absoluteIndex: 1 },
          ]}
          onSelectCardIndex={vi.fn()}
          timelineLabel="历次回答"
          timelinePositionLabel="{current} / {total}"
          timelinePreviewLabel="回答记录"
          viewportLabel="专注复习问答卡片"
        >
          <div data-long-review>超长单卡复盘</div>
        </CardViewport>
      );
    });

    const viewport = container.firstElementChild;
    const timeline = container.querySelector('[data-testid="dock-timeline"]');
    const content = viewport?.lastElementChild;

    expect(viewport?.getAttribute('class')).toContain('overflow-hidden');
    expect(timeline?.getAttribute('class')).toContain('shrink-0');
    expect(content?.getAttribute('class')).toContain('min-h-0');
    expect(content?.getAttribute('class')).toContain('flex-1');
    expect(content?.getAttribute('class')).toContain('overflow-y-auto');
    expect(content?.getAttribute('class')).toContain('[scrollbar-width:none]');
    expect(content?.getAttribute('class')).toContain(
      '[&::-webkit-scrollbar]:hidden'
    );
  });

  it('页面滚动模式不再创建第二个卡片内容滚动区', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <CardViewport
          {...({ contentScrollMode: 'page' } as Record<string, unknown>)}
          activeCardIndex={0}
          cardCount={1}
          isSingleCard
          onSelectCardIndex={vi.fn()}
          timelineItems={[
            { cardId: 'attempt-current', status: 'done', absoluteIndex: 1 },
          ]}
          timelineLabel="历次回答"
          timelinePositionLabel="{current} / {total}"
          timelinePreviewLabel="回答记录"
          totalCount={1}
          viewportLabel="成长详情回答卡片"
        >
          <div data-long-review>超长单卡复盘</div>
        </CardViewport>
      );
    });

    const viewport = container.firstElementChild;
    const content = viewport?.lastElementChild;
    expect(viewport?.getAttribute('class')).not.toContain('overflow-hidden');
    expect(content?.getAttribute('class')).not.toContain('overflow-y-auto');
  });
});
