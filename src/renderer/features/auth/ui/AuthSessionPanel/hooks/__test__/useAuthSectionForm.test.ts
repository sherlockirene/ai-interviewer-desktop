// @vitest-environment jsdom
// 中文：安全预填可晚于表单挂载，但不能覆盖用户已经输入的内容。
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useAuthSectionForm } from '../useAuthSectionForm';

it('异步读到已保存的凭据后填入尚未编辑的表单', () => {
  const view = renderHook(({ input }) => useAuthSectionForm(input), {
    initialProps: { input: undefined as { email?: string; password?: string } | undefined },
  });
  view.rerender({ input: { email: 'fixture@example.invalid', password: 'fixture-only' } });
  expect(view.result.current.email).toBe('fixture@example.invalid');
  expect(view.result.current.password).toBe('fixture-only');
});
it('迟到的安全预填不覆盖用户开始编辑的邮箱或密码', () => {
  const view = renderHook(({ input }) => useAuthSectionForm(input), {
    initialProps: { input: undefined as { email?: string; password?: string } | undefined },
  });
  act(() => view.result.current.setEmail('typed@example.invalid'));
  view.rerender({ input: { email: 'saved@example.invalid', password: 'fixture-only' } });
  expect(view.result.current.email).toBe('typed@example.invalid');
  expect(view.result.current.password).toBe('');
});
