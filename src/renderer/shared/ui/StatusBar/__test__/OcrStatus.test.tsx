// @vitest-environment jsdom
// 验证 OCR 状态与即时原因提示。
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
vi.mock('renderer/shared/hooks/useOcrAvailability', () => ({ useOcrAvailability: () => 'unavailable' }));
import { StatusBar } from '../StatusBar';

it('OCR 不可用时显示状态，并在悬停时立即说明如何处理', () => {
  render(<StatusBar micState="idle" sttState="idle" />);
  const status = screen.getByText('OCR unavailable').parentElement;
  expect(status).not.toBeNull();
  fireEvent.mouseEnter(status!);
  expect(screen.getByRole('tooltip').textContent).toContain('Deploy or select');
  fireEvent.mouseLeave(status!);
  expect(screen.queryByRole('tooltip')).toBeNull();
});
