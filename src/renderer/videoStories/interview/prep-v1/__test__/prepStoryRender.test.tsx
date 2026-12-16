// E03 story 渲染冒烟：逐状态渲染 Baseline 与 Interactive，确保 Storybook 可预览。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { PrepStoryBaseline } from '../PrepStoryBaseline';
import { PrepStoryInteractive } from '../PrepStoryInteractive';
import { PREP_STORY_STATES } from '../prepStates';

const roots: ReturnType<typeof createRoot>[] = [];

const mount = (node: React.ReactNode): void => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(node);
  });
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('prep story preview smoke', () => {
  it('renders every Baseline state', () => {
    for (const stateId of PREP_STORY_STATES) {
      expect(() => mount(<PrepStoryBaseline stateId={stateId} />)).not.toThrow();
    }
  });

  it('renders the Interactive', () => {
    expect(() => mount(<PrepStoryInteractive />)).not.toThrow();
  });
});
