// @vitest-environment jsdom
// 面试官浮动草稿的可观察交互。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const visibility = vi.hoisted(() => ({ settings: false }));
vi.mock('renderer/app/SettingsPageNavigationFrame', () => ({ useSettingsPageActive: () => visibility.settings }));
import { InterviewerFloatingQuestionAssistant } from '../InterviewerFloatingQuestionAssistant';

afterEach(() => { cleanup(); visibility.settings = false; });

const draft = {
  status: 'ready' as const, sourceCardId: 'card-1', origin: 'ai_recommendation' as const,
  nextQuestionIntent: 'follow_up' as const, questionText: '延迟超限怎么办？',
  referenceAnswer: { summary: '先明确容忍阈值。', keyPoints: ['容忍阈值'], explanation: '根据目标验证切换。' },
  evaluationFocus: ['切换条件'], rationale: '核验故障边界。', createdAt: 1, updatedAt: 1,
};

it('展示 AI 建议、考察标签与摘要，选择方向只在重新生成时提交', () => {
  const regenerate = vi.fn();
  render(<InterviewerFloatingQuestionAssistant draft={draft} onRegenerate={regenerate} onConfirm={vi.fn()} />);
  expect(screen.getByRole('button', { name: '建议追问' })).toBeTruthy();
  expect(screen.getByText('切换条件')).toBeTruthy();
  expect(screen.getByText('先明确容忍阈值。')).toBeTruthy();
  fireEvent.change(screen.getByRole('combobox', { name: '面试难度' }), { target: { value: 'challenge' } });
  fireEvent.click(screen.getByRole('button', { name: '切换话题' }));
  expect(regenerate).not.toHaveBeenCalled();
  expect(screen.getByText('延迟超限怎么办？')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '重新生成' }));
  expect(regenerate).toHaveBeenCalledWith('change_topic', 'challenge');
});

it('生成中或失败时继续展示旧草稿，并限制确认', () => {
  const view = render(<InterviewerFloatingQuestionAssistant draft={{ status: 'generating', sourceCardId: 'card-1', previousDraft: draft, createdAt: 1, updatedAt: 2 }} onRegenerate={vi.fn()} onConfirm={vi.fn()} />);
  expect(screen.getByText('延迟超限怎么办？')).toBeTruthy();
  expect(screen.getByRole('button', { name: '确认下一题' }).hasAttribute('disabled')).toBe(true);
  view.rerender(<InterviewerFloatingQuestionAssistant draft={{ status: 'error', sourceCardId: 'card-1', previousDraft: draft, error: { code: 'invalid_interviewer_assessment', message: '生成失败', retryable: true }, createdAt: 1, updatedAt: 3 }} onRegenerate={vi.fn()} onConfirm={vi.fn()} />);
  expect(screen.getByText('生成失败')).toBeTruthy();
  expect(screen.getByText('延迟超限怎么办？')).toBeTruthy();
});

it('首次生成时呈现专用等待态，不显示空结果和无效操作', () => {
  const cancel = vi.fn();
  render(<InterviewerFloatingQuestionAssistant draft={{ status: 'generating', sourceCardId: 'card-1', createdAt: 1, updatedAt: 1 }} onCancel={cancel} />);
  expect(screen.getByRole('status').textContent).toContain('正在准备下一题');
  expect(screen.queryByText('暂无可用的下一题')).toBeNull();
  expect(screen.queryByRole('group', { name: '生成方向' })).toBeNull();
  expect(screen.queryByRole('button', { name: '确认下一题' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '取消生成' }));
  expect(cancel).toHaveBeenCalledOnce();
});

it('打开设置时隐藏脱离页面层级的悬浮面板，返回后恢复', () => {
  const view = render(<InterviewerFloatingQuestionAssistant draft={draft} />);
  expect(screen.getByLabelText('出题助手')).toBeTruthy();
  visibility.settings = true;
  view.rerender(<InterviewerFloatingQuestionAssistant draft={draft} />);
  expect(screen.getByLabelText('出题助手').closest('[hidden]')).toBeTruthy();
  visibility.settings = false;
  view.rerender(<InterviewerFloatingQuestionAssistant draft={draft} />);
  expect(screen.getByLabelText('出题助手').closest('[hidden]')).toBeNull();
});
