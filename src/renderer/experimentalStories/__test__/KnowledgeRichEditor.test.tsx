// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { KnowledgeRichEditor } from 'renderer/shared/ui/documents/KnowledgeRichEditor';

afterEach(cleanup);
it('较长的知识正文未修改时保存保持原文', () => {
  const value = Array.from({ length: 500 }, (_, index) => `## 问题 ${index}\n\n答案 ${index}：通过构造与析构管理资源。`).join('\n\n');
  const save = vi.fn();
  render(<KnowledgeRichEditor value={value} onSave={save} onCancel={() => undefined} />);
  fireEvent.click(screen.getByRole('button', { name: /保存正文|Save text/ }));
  expect(save).toHaveBeenCalledWith(value);
});
it('富文本编辑后的内容以 Markdown 保存', async () => {
  const save = vi.fn();
  render(<KnowledgeRichEditor value="原文" onSave={save} onCancel={() => undefined} />);
  const editor = screen.getByRole('textbox', { name: /富文本正文|Rich text/ });
  document.elementFromPoint = () => editor;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  await userEvent.click(editor);
  await userEvent.type(editor, '新增内容');
  fireEvent.click(screen.getByRole('button', { name: /保存正文|Save text/ }));
  expect(save.mock.calls[0]?.[0]).toContain('新增内容');
});
it('富文本可显示标题与代码，并在未修改时原样保存', () => {
  const markdown = '# 标题\n\n```cpp\nstd::mutex m;\n```';
  const save = vi.fn();
  render(<KnowledgeRichEditor value={markdown} onSave={save} onCancel={() => undefined} />);
  expect(screen.getByRole('heading', { name: '标题' })).toBeInTheDocument();
  expect(screen.getByText('std::mutex m;')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /保存正文|Save text/ }));
  expect(save).toHaveBeenCalledWith(markdown);
});
it('不支持安全往返的内容保留源码编辑，避免内容丢失', () => {
  const value = '<table><tr><td>资料</td></tr></table>';
  const save = vi.fn();
  render(<KnowledgeRichEditor value={value} onSave={save} onCancel={() => undefined} />);
  expect(screen.getByRole('textbox', { name: /正文源码|Document source/ })).toHaveValue(value);
  fireEvent.change(screen.getByRole('textbox', { name: /正文源码|Document source/ }), { target: { value: `${value}\n附加内容` } });
  expect(screen.getByRole('textbox', { name: /正文源码|Document source/ })).toHaveValue(`${value}\n附加内容`);
  fireEvent.click(screen.getByRole('button', { name: /保存正文|Save text/ }));
  expect(save).toHaveBeenCalledWith(`${value}\n附加内容`);
});
