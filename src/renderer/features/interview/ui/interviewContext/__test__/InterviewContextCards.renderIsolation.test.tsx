// @vitest-environment jsdom
// 验证简历卡片和岗位卡片各自拥有独立的渲染边界。

import type { ComponentProps } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const structuredEditHookCalls = vi.hoisted(() => ({ value: 0 }));

vi.mock('../useStructuredEditState', () => ({
  useStructuredEditState: () => {
    structuredEditHookCalls.value += 1;
    return {
      draftRows: [],
      setDraftRows: vi.fn(),
      jsonFieldErrors: {},
      setJsonFieldErrors: vi.fn(),
      handleSave: vi.fn().mockResolvedValue(undefined),
    };
  },
}));

import { JobContextCard } from '../JobContextCard';
import { ResumeContextCard } from '../ResumeContextCard';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

const resumeProps = {
  status: 'idle' as const,
  isLoading: false,
  isRawEditing: false,
  isStructuredEditing: false,
};

const jobProps = {
  status: 'idle' as const,
  isLoading: false,
  isRawEditing: false,
  isStructuredEditing: false,
};

describe('InterviewContextCards render isolation', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    structuredEditHookCalls.value = 0;
  });

  it('无关父级更新时跳过简历卡片重新渲染', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    mountedRoots.push(root);

    const stableProps = resumeProps satisfies ComponentProps<
      typeof ResumeContextCard
    >;
    const Parent = ({ tick }: { tick: number }) => (
      <div data-unrelated-render={tick}>
        <ResumeContextCard {...stableProps} />
      </div>
    );

    act(() => {
      root.render(<Parent tick={0} />);
    });
    act(() => {
      root.render(<Parent tick={1} />);
    });

    expect(structuredEditHookCalls.value).toBe(1);
  });

  it('无关父级更新时跳过岗位卡片重新渲染', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    mountedRoots.push(root);

    const stableProps = jobProps satisfies ComponentProps<
      typeof JobContextCard
    >;
    const Parent = ({ tick }: { tick: number }) => (
      <div data-unrelated-render={tick}>
        <JobContextCard {...stableProps} />
      </div>
    );

    act(() => {
      root.render(<Parent tick={0} />);
    });
    act(() => {
      root.render(<Parent tick={1} />);
    });

    expect(structuredEditHookCalls.value).toBe(1);
  });
});
