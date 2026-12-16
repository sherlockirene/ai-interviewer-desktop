// @vitest-environment jsdom

// 实验流程保留完整应用外壳，并使用可操作的模拟状态。
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, vi, it, expect } from 'vitest';
import { MockInterviewJourney } from '../MockInterviewJourney';
import i18n from 'i18n';

vi.mock('../productStage/ProductStageApplication', () => ({
  ProductStageApplication: () => <main><aside>面试舱</aside><div data-testid="main-shell-content-scroll" /></main>,
}));

afterEach(() => cleanup());

it('在完整外壳内完成准备、作答并进入既有复盘', async () => {
  await i18n.changeLanguage('zh-CN');
  render(<MockInterviewJourney />);
  expect(await screen.findByText('开启一次高质量面试。')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /模拟面试/ }));
  expect(document.querySelector('[data-interview-context-panel]')).toBeTruthy();
  expect(document.querySelector('[data-resume-uploader]')).toBeTruthy();
  expect(document.querySelector('[data-job-uploader]')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '使用示例资料' }));
  expect(document.querySelector('[data-compact-summary]')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /挑战/ }));
  fireEvent.click(screen.getByRole('button', { name: '开始模拟面试' }));
  expect(await screen.findByText(/数据库更新成功/)).toBeTruthy();
  expect(screen.queryByText('围绕你的岗位与经历，展开一次真实的对话。')).toBeNull();
  expect(document.querySelector('[data-candidate-answer-variant="practice"]')).toBeTruthy();
  fireEvent.focus(screen.getByRole('button', { name: '开启语音输入' }));
  expect(screen.getByText('内置麦克风')).toBeTruthy();
  expect(screen.getByRole('switch', { name: '自动朗读题目' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '开启语音输入' }));
  expect(screen.getByText('正在聆听，可以开始回答')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '结束面试' }));
  await waitFor(() => expect(screen.queryByText('正在聆听，可以开始回答')).toBeNull());
});
