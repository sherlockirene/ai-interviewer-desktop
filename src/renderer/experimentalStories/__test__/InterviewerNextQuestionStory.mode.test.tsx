// @vitest-environment jsdom
// 实验页的示例悬浮层必须跟随完整应用的面试模式。
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ productionPanel: false }));
vi.mock('../productStage/ProductStageApplication', () => ({
  ProductStageApplication: () => {
    const [interviewer, setInterviewer] = useState(false);
    return <><div data-testid="replay-sidebar"><button>[完整示例] 某B - 后端工程师</button></div><button aria-label="面试官模式" aria-pressed={interviewer} onClick={() => setInterviewer(!interviewer)}>切换模式</button>{interviewer && fixture.productionPanel && <div className="question-assistant-position">正式面板</div>}</>;
  },
}));
import meta from '../InterviewerNextQuestion.stories';

afterEach(() => { cleanup(); fixture.productionPanel = false; });
it('切回面试者模式时隐藏示例悬浮层', async () => {
  const Preview = meta.component;
  render(<Preview />);
  await waitFor(() => expect(screen.getByRole('button', { name: '面试官模式' }).getAttribute('aria-pressed')).toBe('true'));
  expect(screen.getByLabelText('出题助手')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '面试官模式' }));
  await waitFor(() => expect(screen.queryByLabelText('出题助手')).toBeNull());
});

it('正式面板存在时不叠加实验面板', async () => {
  fixture.productionPanel = true;
  const Preview = meta.component;
  render(<Preview />);
  await waitFor(() => expect(screen.getByText('正式面板')).toBeTruthy());
  await waitFor(() => expect(screen.queryByLabelText('出题助手')).toBeNull());
});
