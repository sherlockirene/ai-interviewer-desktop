// @vitest-environment jsdom
// 中文：实验面板只演示方向、草稿与确认，不触发真实 AI。
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { InterviewerNextQuestionPanel } from '../InterviewerNextQuestionPanel';

afterEach(cleanup);

it('AI 建议方向显示 AI 字标，手动重新生成后不再显示', () => {
  render(<InterviewerNextQuestionPanel />);
  expect(within(screen.getByRole('button', { name: '建议追问' })).getByText('AI')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
  expect(screen.queryByText('AI')).toBeNull();
});

it('展开和收起状态均可拖动，按钮仍能正常切换', () => {
  render(<InterviewerNextQuestionPanel />);
  const panel = screen.getByLabelText('出题助手位置');
  vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({ left: 200, top: 100, width: 320, height: 360, right: 520, bottom: 460, x: 200, y: 100, toJSON: () => ({}) });
  fireEvent.mouseDown(screen.getByText(/跨机房复制延迟/), { button: 0, clientX: 210, clientY: 110 });
  fireEvent.mouseMove(window, { clientX: 260, clientY: 150 });
  fireEvent.mouseUp(window);
  expect(panel.style.left).toBe('250px');
  expect(panel.style.top).toBe('140px');
  fireEvent.click(screen.getByRole('button', { name: '收起出题助手' }));
  fireEvent.mouseDown(screen.getByText('出题助手'), { button: 0, clientX: 210, clientY: 110 });
  fireEvent.mouseMove(window, { clientX: 240, clientY: 130 });
  fireEvent.mouseUp(window);
  expect(panel.style.left).toBe('230px');
  fireEvent.click(screen.getByRole('button', { name: '展开出题助手' }));
  expect(screen.getByRole('heading', { name: '下一题建议' })).toBeTruthy();
  fireEvent.mouseDown(screen.getByRole('button', { name: '切换话题' }), { button: 0, clientX: 210, clientY: 110 });
  fireEvent.mouseMove(window, { clientX: 310, clientY: 210 });
  fireEvent.mouseUp(window);
  expect(panel.style.left).toBe('230px');
});

it('难度设置与标题位于同一工具栏，保留可访问名称', () => {
  render(<InterviewerNextQuestionPanel />);
  const header = screen.getByRole('heading', { name: '下一题建议' }).closest('header');
  expect(header).not.toBeNull();
  expect(within(header as HTMLElement).getByRole('combobox', { name: '面试难度' })).toBeTruthy();
  expect(within(header as HTMLElement).getByText('面试难度')).toBeTruthy();
});

it('切换生成方向不改变当前题目，重新生成后才替换草稿', () => {
  render(<InterviewerNextQuestionPanel />);
  expect(screen.getByRole('button', { name: '建议追问' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText(/跨机房复制延迟/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '切换话题' }));
  expect(screen.getByText(/跨机房复制延迟/)).toBeTruthy();
  expect(screen.getByRole('button', { name: '建议追问' })).toBeTruthy();
  expect(screen.getByRole('group', { name: '生成方向' }).getAttribute('title')).toBe('切换方向后，点击重新生成生效');
  fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
  expect(screen.getByText(/消息积压/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /建议追问|建议换题/ })).toBeNull();
  expect(screen.getByRole('button', { name: '切换话题' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
  expect(screen.getByText(/消费者重复处理/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '确认下一题' }));
  expect(screen.getByText('已确认下一题')).toBeTruthy();
});

it('AI 建议换题时突出换题并默认选中，手动生成后不再标注建议', () => {
  render(<InterviewerNextQuestionPanel initialSuggestedDirection="topic" />);
  expect(screen.getByRole('button', { name: '建议换题' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText(/消息积压/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '继续追问' }));
  expect(screen.getByText(/消息积压/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
  expect(screen.getByText(/跨机房复制延迟/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /建议追问|建议换题/ })).toBeNull();
});

it('考察重点以标签出现在题目下方，生成后随草稿更新', () => {
  render(<InterviewerNextQuestionPanel />);
  expect(screen.getByText('切换条件')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '切换话题' }));
  expect(screen.getByText('切换条件')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
  expect(screen.getByText('积压定位')).toBeTruthy();
  expect(screen.queryByText('切换条件')).toBeNull();
});

it('参考答案和面板均可展开收起', () => {
  render(<InterviewerNextQuestionPanel />);
  expect(screen.getByText(/切换阈值/, { selector: 'p' })).toBeTruthy();
  expect(screen.queryByText('数据丢失容忍度', { selector: 'li' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /参考回答/ }));
  expect(screen.getByText('数据丢失容忍度', { selector: 'li' })).toBeTruthy();
  expect(screen.getByText(/先根据业务目标确定/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '收起出题助手' }));
  expect(screen.queryByText(/跨机房复制延迟/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '展开出题助手' }));
  expect(screen.getByText(/跨机房复制延迟/)).toBeTruthy();
});


it('切换话题后参考回答与当前草稿保持一致', () => {
  render(<InterviewerNextQuestionPanel />);
  fireEvent.click(screen.getByRole('button', { name: '切换话题' }));
  fireEvent.click(screen.getByRole('button', { name: /参考回答/ }));
  expect(screen.getByText(/切换阈值/, { selector: 'p' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
  expect(screen.getByText(/消费者组延迟/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
  expect(screen.getByText(/使用业务幂等键/)).toBeTruthy();
});
