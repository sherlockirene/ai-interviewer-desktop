// @vitest-environment jsdom
/** 中文：共享本地模型操作按钮的变体、尺寸和交互契约。 */
import { fireEvent, render, screen } from '@testing-library/react';
import { Download } from 'lucide-react';
import { expect, it, vi } from 'vitest';
import { LocalModelActionButton } from '../LocalModelActionButton';

it('renders the requested action style and forwards the click', () => {
  const onClick = vi.fn();
  render(
    <LocalModelActionButton
      action="download"
      label="下载并部署"
      ariaLabel="下载并部署 Kokoro"
      variant="primary"
      size="regular"
      icon={<Download aria-hidden="true" />}
      onClick={onClick}
    />
  );

  const button = screen.getByRole('button', { name: '下载并部署 Kokoro' });
  expect(button.getAttribute('data-local-model-action')).toBe('download');
  expect(button.className).toContain('local-model-action--primary');
  expect(button.className).toContain('local-model-action--regular');
  fireEvent.click(button);
  expect(onClick).toHaveBeenCalledOnce();
});

it('supports compact secondary and quiet controls with disabled state', () => {
  const onClick = vi.fn();
  const { rerender } = render(
    <LocalModelActionButton
      action="pause"
      label="暂停"
      variant="secondary"
      size="compact"
      onClick={onClick}
    />
  );
  const pause = screen.getByRole('button', { name: '暂停' });
  expect(pause.className).toContain('local-model-action--secondary');
  expect(pause.className).toContain('local-model-action--compact');

  rerender(
    <LocalModelActionButton
      action="cancel"
      label="取消"
      variant="quiet"
      size="compact"
      disabled
      onClick={onClick}
    />
  );
  const cancel = screen.getByRole('button', { name: '取消' });
  expect(cancel.className).toContain('local-model-action--quiet');
  expect((cancel as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(cancel);
  expect(onClick).not.toHaveBeenCalled();
});
