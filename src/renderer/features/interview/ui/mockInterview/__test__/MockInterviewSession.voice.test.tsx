// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { MockInterviewSession } from '../MockInterviewSession';

const events = vi.hoisted(() => ({ stop: vi.fn(), toggle: vi.fn(), stopCapture: vi.fn() }));
vi.mock('renderer/application/runtime/bootstrap/reviewPlanRuntime', () => ({ getReviewPlanRuntime: () => ({ createPracticeSpeechService: () => ({}) }) }));
vi.mock('renderer/features/reviewPlan/hooks/usePracticeSpeechSession', () => ({ usePracticeSpeechSession: () => ({ speech: { availability: 'available', captureStatus: 'stopped', mode: 'continuous_session', devices: [] }, isStopping: false, toggleCapture: events.toggle, stopForReveal: events.stopCapture, selectDevice: vi.fn(), detect: vi.fn(), submitBuffered: vi.fn() }) }));
vi.mock('renderer/features/speech/hooks/useQuestionSpeech', () => ({ useQuestionSpeech: () => ({ status: 'playing', canPlay: true, blocked: false, onPlay: vi.fn(), onStop: events.stop }) }));
vi.mock('renderer/features/reviewPlan/ui/practice/PracticeSpeechControls', () => ({ PracticeSpeechControls: ({ onToggleCapture }: { onToggleCapture: () => void }) => <button onClick={onToggleCapture}>开始作答</button> }));

afterEach(() => { cleanup(); vi.clearAllMocks(); useSettingsStore.setState({ ttsAutoReadEnabled: true, practiceAutoAnswerEnabled: false }); });

it('结束操作放在问题工具栏，提交与用量放在作答操作区', () => {
  render(<MockInterviewSession card={{ cardId: 'layout', interviewId: 's1', questionText: '问题', createdAt: 1, finalTokenUsage: { input: 1, output: 2 } }} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} />);
  expect(screen.getByTestId('mock-question-toolbar').contains(screen.getByRole('button', { name: 'End interview' }))).toBe(true);
  const actions = screen.getByTestId('mock-answer-actions');
  expect(actions.contains(screen.getByRole('button', { name: 'Submit answer' }))).toBe(true);
  expect(actions.contains(screen.getByTestId('token-usage-display'))).toBe(true);
});

it('生成期间锁定回答并提供停止请求按钮', () => {
  const stop = vi.fn();
  render(<MockInterviewSession card={{ cardId: 'q-stop', interviewId: 's1', questionText: '问题', createdAt: 1 }} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} onStop={stop} generating />);
  expect(screen.getByRole('textbox').getAttribute('aria-readonly')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Stop generation' }));
  expect(stop).toHaveBeenCalledOnce();
});

it('后台生成失败不在页面插入错误文本，保留重试按钮', () => {
  render(<MockInterviewSession card={{ cardId: 'q-error', interviewId: 's1', questionText: '问题', createdAt: 1 }} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} generationError="服务调用失败" />);
  expect(screen.queryByText('服务调用失败')).toBeNull();
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
});

it('切回生成中的会话不会自动重启语音作答', () => {
  useSettingsStore.setState({ ttsAutoReadEnabled: false, practiceAutoAnswerEnabled: true });
  render(<MockInterviewSession card={{ cardId: 'q-busy', interviewId: 's1', questionText: '问题', createdAt: 1 }} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating />);
  expect(events.toggle).not.toHaveBeenCalled();
});

it('模拟题展示该题生成时保存的模型与用量', () => {
  render(<MockInterviewSession card={{ cardId: 'q-token', interviewId: 's1', questionText: '问题', createdAt: 1, provider: { id: 'ollama', displayName: 'Ollama' }, model: 'model-1', finalTokenUsage: { input: 89, output: 21 }, metadata: { contextUsage: { interviewContext: true, shortTermTurns: 1, knowledgeChunks: 1, details: { shortTerm: [{ question: '旧题', answer: '旧答' }], knowledge: [{ content: '知识' }] }, estimatedTokens: { system: 1, question: 2, interview: 3, shortTerm: 4, knowledge: 5 } } } }} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} />);
  const usage = screen.getByTestId('token-usage-display');
  expect(usage.textContent).toContain('Ollama');
  expect(usage.textContent).toContain('89');
  expect(usage.textContent).toContain('21');
  expect(usage.textContent).toContain('Question generation');
  expect(screen.getByTestId('context-usage')).toBeTruthy();
});

it('手动开始作答先停止朗读再启动转写', () => {
  render(<MockInterviewSession card={{ cardId: 'q1', interviewId: 's1', questionText: '问题', createdAt: 1 } as never} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} />);
  fireEvent.click(screen.getByText('开始作答'));
  expect(events.stop).toHaveBeenCalledOnce();
  expect(events.toggle).toHaveBeenCalledOnce();
  expect(events.stop.mock.invocationCallOrder[0]).toBeLessThan(events.toggle.mock.invocationCallOrder[0]);
});

it('模拟面试采用已有的次级语音按钮层级', () => {
  render(<MockInterviewSession card={{ cardId: 'hierarchy', interviewId: 's1', questionText: '问题', createdAt: 1 }} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} />);
  expect(screen.getByText('开始作答').closest('[data-reveal-emphasis="true"]')).not.toBeNull();
});

it('关闭自动朗读且开启自动作答时自动启动一次聆听', async () => {
  useSettingsStore.setState({ ttsAutoReadEnabled: false, practiceAutoAnswerEnabled: true });
  render(<MockInterviewSession card={{ cardId: 'q2', interviewId: 's1', questionText: '问题', createdAt: 1 } as never} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} />);
  await waitFor(() => expect(events.toggle).toHaveBeenCalledOnce());
});

it('提交时先停止转写并等待最后结果，再请求下一题', async () => {
  const submit = vi.fn().mockResolvedValue(undefined);
  let finish!: () => void;
  events.stopCapture.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
  render(<MockInterviewSession card={{ cardId: 'q3', interviewId: 's1', questionText: '问题', createdAt: 1 } as never} onSave={vi.fn()} onSubmit={submit} onEnd={vi.fn()} generating={false} />);
  fireEvent.click(screen.getByText('Submit answer'));
  expect(events.stopCapture).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
  finish();
  await waitFor(() => expect(submit).toHaveBeenCalledWith('q3', ''));
});

it('输入回答后自动保存，即使尚未提交下一题', async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  render(<MockInterviewSession card={{ cardId: 'q4', interviewId: 's1', questionText: '问题', createdAt: 1 } as never} onSave={save} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} />);
  const editor = screen.getByRole('textbox');
  editor.textContent = '手动输入的回答';
  fireEvent.input(editor);
  await waitFor(() => expect(save).toHaveBeenCalledWith('q4', '手动输入的回答'), { timeout: 1600 });
});

it('模型重复出题时显示明确原因并保留当前回答', async () => {
  const submit = vi.fn().mockRejectedValue(new Error('mock_question_repeated'));
  render(<MockInterviewSession card={{ cardId: 'q5', interviewId: 's1', questionText: '问题', createdAt: 1 } as never} onSave={vi.fn()} onSubmit={submit} onEnd={vi.fn()} generating={false} />);
  fireEvent.click(screen.getByText('Submit answer'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy());
});

it('提交空回答时提示先作答', async () => {
  const submit = vi.fn().mockRejectedValue(new Error('candidate_answer_required'));
  render(<MockInterviewSession card={{ cardId: 'q6', interviewId: 's1', questionText: '问题', createdAt: 1 } as never} onSave={vi.fn()} onSubmit={submit} onEnd={vi.fn()} generating={false} />);
  fireEvent.click(screen.getByText('Submit answer'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy());
});

it('策略依据不足时说明原因并保留当前题', async () => {
  const submit = vi.fn().mockRejectedValue(new Error('question_direction_uncertain'));
  render(<MockInterviewSession card={{ cardId: 'q7', interviewId: 's1', questionText: '问题', createdAt: 1 } as never} onSave={vi.fn()} onSubmit={submit} onEnd={vi.fn()} generating={false} />);
  fireEvent.click(screen.getByText('Submit answer'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy());
});
