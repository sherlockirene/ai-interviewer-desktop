// @vitest-environment jsdom
// 覆盖评分栏异步保存期间的锁定与选中保留。
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { PracticeRatingControls } from '../PracticeRatingControls';

it('保存期间锁定重复提交并保留评分，完成前不挤压选项', async () => {
  let resolveSave!: () => void;
  const save = vi.fn(() => new Promise<void>(resolve => { resolveSave = resolve; }));
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<PracticeRatingControls rating={{ selectedRating: 'good', canSubmit: true, answerEvidence: 'text' }} isAiReviewGenerating={false} onSelectRating={vi.fn()} onSubmitAndAdvance={save} onPostponeAndAdvance={vi.fn()} onMarkUnmasteredAndAdvance={vi.fn()} />));
  const submit = container.querySelector<HTMLButtonElement>('[data-submit-practice]')!;
  await act(async () => submit.click());
  expect(submit.disabled).toBe(true);
  expect(submit.textContent).toContain('保存中');
  expect(container.querySelector('[data-practice-rating="good"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(container.textContent).not.toContain('正在保存「');
  await act(async () => resolveSave());
  act(() => root.unmount());
  container.remove();
});
