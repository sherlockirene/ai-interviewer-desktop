// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { KnowledgeSourcesPreview } from '../KnowledgeSourcesPreview';
afterEach(cleanup);

it('资料表格支持展开详情列、编辑名称和确认删除', () => {
  render(<KnowledgeSourcesPreview />);
  const checkbox = screen.getByRole('checkbox', { name: 'C++ 设计模式' });
  expect(checkbox).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'React 基础知识' })).toBeDisabled();
  expect(screen.getByTitle('此资料使用的 Embedding 模型与当前模型不一致，切换模型后可用于检索。')).toBeInTheDocument();
  fireEvent.click(checkbox);
  expect(checkbox).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: '查看更多列' }));
  expect(screen.getByRole('columnheader', { name: '向量化' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '编辑 C++ 设计模式名称' }));
  const name = screen.getByRole('textbox', { name: '资料名称' });
  fireEvent.change(name, { target: { value: 'C++ 模式' } });
  fireEvent.keyDown(name, { key: 'Enter' });
  expect(screen.getByText('C++ 模式')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '删除 Redux 问答' }));
  expect(screen.getByRole('dialog', { name: '删除知识资料' })).toBeInTheDocument();
  expect(screen.getByText(/无法恢复.*重新向量化/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
  expect(screen.queryByRole('checkbox', { name: 'Redux 问答' })).not.toBeInTheDocument();
});

it('正文默认显示且可进入全屏编辑，保存后同步预览', () => {
  render(<KnowledgeSourcesPreview />);
  expect(screen.getByRole('textbox', { name: 'C++面试问答正文' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '全屏编辑正文' }));
  expect(screen.getByRole('button', { name: /粗体|Bold/ })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /富文本正文|Rich text/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /保存正文|Save text/ }));
  expect((screen.getByRole('textbox', { name: 'C++面试问答正文' }) as HTMLTextAreaElement).value).toContain('什么是 RAII');
});
