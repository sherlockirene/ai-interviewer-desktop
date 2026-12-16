// @vitest-environment jsdom
/** 中文：验证通用卡片的模块约束与精确意图，不访问真实设置或服务。 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, expectTypeOf, it, vi } from 'vitest';
import type { CardAccess, CapabilityCardCopy, CapabilityCardView } from '../capabilityCardTypes';
import { CapabilityCard } from '../CapabilityCard';

const copy: CapabilityCardCopy = {
  select: '选择', selected: '已选择', source: '能力来源', more: '更多操作',
  modelPlaceholder: '选择模型', searchPlaceholder: '搜索模型', noResults: '没有匹配模型', details: '查看原因',
};
const example = (): CapabilityCardView & { domain: 'ocr' } => ({
  id: 'opaque-card-17', domain: 'ocr', title: '未来 OCR 服务',
  sourceOptions: [{ value: 'byok', label: 'BYOK' }, { value: 'server', label: 'Server' }],
  selection: { selected: false, visible: true }, access: { kind: 'byok' },
  fields: [{ id: 'model', kind: 'catalog', label: '模型', value: 'model-a', options: ['model-a', 'model-b'] }],
});
afterEach(cleanup);

it.each([
  ['data-provider-id', 'aliyun'],
  ['data-embedding-provider-id', 'openai'],
  ['data-stt-provider-id', 'tencent-asr'],
  ['data-tts-provider-id', 'volcengine'],
  ['data-ocr-provider-id', 'local-ppocr'],
  ['data-ocr-provider-id', 'local-tesseract'],
])('各能力卡片通过服务商身份展示品牌标识：%s', (attribute, providerId) => {
  const view = example();
  view.attributes = { [attribute]: providerId };
  render(<CapabilityCard view={view} copy={copy} onIntent={vi.fn()} />);
  expect(screen.getByRole('article').querySelector('[data-provider-brand] img')?.getAttribute('src')).toBeTruthy();
});

it('未收录品牌使用中性文字标记，不显示错误品牌', () => {
  const view = example();
  view.attributes = { 'data-ocr-provider-id': 'future-provider' };
  render(<CapabilityCard view={view} copy={copy} onIntent={vi.fn()} />);
  expect(screen.getByRole('article').querySelector('[data-provider-brand]')?.getAttribute('data-fallback')).toBe('未');
});

it('点击卡片空白提交选择，但操作内部控件不会选中', () => {
  const onIntent = vi.fn();
  const view = example();
  view.access = { kind: 'byok', credential: { id: 'credential', kind: 'choice', label: '密钥', value: 'one', options: [{ value: 'one', label: '账号一' }, { value: 'two', label: '账号二' }] } };
  render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  const card = screen.getByRole('article');
  fireEvent.click(screen.getByRole('button', { name: 'Server' }));
  expect(onIntent).not.toHaveBeenCalledWith({ cardId: 'opaque-card-17', type: 'select' });
  fireEvent.click(screen.getByText('模型'));
  fireEvent.click(screen.getByText('密钥'));
  fireEvent.click(card.querySelector('[data-field-id="model"] .capability-field__control')!);
  fireEvent.click(card.querySelector('[data-field-id="credential"] .capability-field__control')!);
  expect(onIntent.mock.calls.filter(([intent]) => intent.type === 'select')).toHaveLength(4);
  onIntent.mockClear();
  fireEvent.click(screen.getByRole('button', { name: '模型: model-a' }));
  fireEvent.click(screen.getByRole('listbox', { name: '模型' }));
  fireEvent.click(screen.getByRole('option', { name: 'model-b' }));
  fireEvent.click(screen.getByRole('button', { name: '密钥' }));
  fireEvent.click(screen.getByRole('listbox', { name: '密钥' }));
  fireEvent.click(screen.getByRole('option', { name: '账号二' }));
  expect(onIntent.mock.calls.filter(([intent]) => intent.type === 'select')).toHaveLength(0);
  expect(screen.queryByRole('button', { name: copy.select })).toBeNull();
});

it('不可选择时卡片点击不会覆盖健康状态或发送选择', () => {
  const onIntent = vi.fn();
  const view = example();
  view.selection = { selected: false, visible: true, disabled: true };
  view.status = { tone: 'warning', label: '服务不可用' };
  render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  fireEvent.click(screen.getByRole('article'));
  expect(onIntent).not.toHaveBeenCalled();
  expect(screen.getByText('服务不可用')).toBeTruthy();
});

it('凭据使用自定义下拉选择并支持 Esc 关闭', () => {
  const view = example();
  view.access = { kind: 'byok', credential: { id: 'credential', kind: 'choice', label: '凭据', value: 'one', options: [{ value: 'one', label: '账号一' }, { value: 'two', label: '账号二' }] } };
  const onIntent = vi.fn();
  render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  const trigger = screen.getByRole('button', { name: '凭据' });
  fireEvent.click(trigger);
  expect(screen.getByRole('listbox', { name: '凭据' })).toBeTruthy();
  fireEvent.keyDown(trigger, { key: 'Escape' });
  expect(screen.queryByRole('listbox', { name: '凭据' })).toBeNull();
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('option', { name: '账号二' }));
  expect(onIntent).toHaveBeenCalledWith({ cardId: view.id, type: 'field', fieldId: 'credential', value: 'two' });
});

it('没有状态或操作时不保留空页脚占位', () => {
  const view = example(); view.access = { kind: 'server' };
  render(<CapabilityCard view={view} copy={copy} onIntent={vi.fn()} />);
  expect(screen.getByRole('article').querySelector('footer')).toBeNull();
});

it('会话锁定时来源控件遵守上游禁用信息', () => {
  const view = example(); const onIntent = vi.fn();
  view.sourceOptions = [{ value: 'byok', label: 'BYOK', disabled: true }, { value: 'server', label: 'Server', disabled: true }];
  render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  fireEvent.click(screen.getByRole('button', { name: 'Server' }));
  expect(onIntent).not.toHaveBeenCalled();
});

it('来源与能力在类型上禁止凭据、部署和试听的非法组合', () => {
  expectTypeOf<Extract<CardAccess, { kind: 'local' }>['credential']>().toEqualTypeOf<undefined>();
  expectTypeOf<Extract<CardAccess, { kind: 'byok' | 'server' }>['deployment']>().toEqualTypeOf<undefined>();
  expectTypeOf<Extract<CapabilityCardView, { domain: 'ai' | 'embedding' | 'stt' | 'ocr' }>['voice']>().toEqualTypeOf<undefined>();
});

it('云端 OCR 使用相同模型目录并提交完整来源和模型意图', () => {
  const onIntent = vi.fn();
  render(<CapabilityCard view={example()} copy={copy} onIntent={onIntent} />);
  fireEvent.click(screen.getByRole('button', { name: 'Server' }));
  fireEvent.click(screen.getByRole('button', { name: '模型: model-a' }));
  fireEvent.click(screen.getByRole('option', { name: 'model-b' }));
  expect(onIntent.mock.calls.map(([intent]) => intent)).toEqual([
    { cardId: 'opaque-card-17', type: 'source', value: 'server' },
    { cardId: 'opaque-card-17', type: 'field', fieldId: 'model', value: 'model-b' },
  ]);
});

it('卡片支持键盘选择并通过属性表达选中', () => {
  const onIntent = vi.fn(); const view = example();
  const { rerender } = render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  const choose = screen.getByRole('article');
  fireEvent.keyDown(choose, { key: 'Enter' });
  expect(onIntent).toHaveBeenCalledWith({ cardId: view.id, type: 'select' });
  rerender(<CapabilityCard view={{ ...view, selection: { selected: true, visible: true } }} copy={copy} onIntent={onIntent} />);
  expect(screen.getByRole('article').getAttribute('data-selected')).toBe('true');
});

it('本地文本能力按声明显示部署，缺失凭据和试听模块不留占位', () => {
  const onIntent = vi.fn();
  const view: CapabilityCardView = {
    ...example(), domain: 'ai', title: '本地文本能力', sourceOptions: [{ value: 'local', label: '本地' }],
    selection: { selected: false, visible: false },
    access: { kind: 'local', deployment: { phase: 'downloading', sizeLabel: '500 MiB', status: { label: '正在下载', tone: 'neutral' }, progress: { value: 42, max: 100, label: '210 / 500 MiB · 42%' }, actions: [{ id: 'pause', label: '暂停', variant: 'secondary' }] } },
  };
  render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  expect(screen.getByRole('progressbar').getAttribute('value')).toBe('42');
  expect(screen.queryByRole('button', { name: copy.select })).toBeNull();
  expect(screen.queryByText('凭据')).toBeNull(); expect(screen.queryByText('音色')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '暂停' }));
  expect(onIntent).toHaveBeenCalledWith({ cardId: view.id, type: 'action', actionId: 'pause' });
});

it('已选但不可用仍保留选择身份，禁用原因位于内容区', () => {
  const view = example();
  render(<CapabilityCard view={{ ...view, selection: { selected: true, visible: true, disabled: true, reason: '识别运行中，暂停切换' }, status: { tone: 'warning', label: '凭据需要验证' } }} copy={copy} onIntent={vi.fn()} />);
  const chosen = screen.getByRole('article');
  expect(chosen.getAttribute('tabindex')).toBeNull(); expect(chosen.getAttribute('data-selected')).toBe('true');
  expect(screen.getByText('凭据需要验证')).toBeTruthy();
  expect(screen.getByText('识别运行中，暂停切换').closest('header')).toBeNull();
});

it('凭据只显示安全摘要，编辑和删除菜单提交同一精确卡片身份', () => {
  const onIntent = vi.fn(); const view = example();
  view.access = { kind: 'byok', credential: { id: 'credential', kind: 'choice', label: '凭据', value: 'credential-2', options: [{ value: 'credential-2', label: '工作账号 · ••••1234' }], actions: [{ id: 'edit-credential', label: '编辑凭据', variant: 'secondary', icon: 'edit' }] } };
  view.menuActions = [{ id: 'delete-credential-2', label: '删除当前凭据', variant: 'quiet', destructive: true }];
  render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  fireEvent.click(screen.getByRole('button', { name: '凭据' }));
  expect(screen.getByRole('option', { name: '工作账号 · ••••1234' })).toBeTruthy();
  fireEvent.keyDown(screen.getByRole('button', { name: '凭据' }), { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: '编辑凭据' }));
  fireEvent.click(screen.getByRole('button', { name: copy.more }));
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: '删除当前凭据' }));
  expect(onIntent.mock.calls.map(([intent]) => intent)).toEqual([
    { cardId: view.id, type: 'action', actionId: 'edit-credential' },
    { cardId: view.id, type: 'action', actionId: 'delete-credential-2' },
  ]);
  expect(screen.queryByRole('menu')).toBeNull();
});

it('语音能力按声明显示音色和试听，点击试听不提交选择', () => {
  const onIntent = vi.fn(); const view: CapabilityCardView = {
    ...example(), domain: 'tts',
    voice: { field: { kind: 'choice', id: 'voice', label: '音色', value: 'voice-1', options: [{ value: 'voice-1', label: '中文女声' }] }, preview: { id: 'preview-voice', label: '试听音色', icon: 'play', variant: 'secondary' } },
  };
  render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  fireEvent.click(screen.getByRole('button', { name: '试听音色' }));
  expect(onIntent).toHaveBeenCalledExactlyOnceWith({ cardId: view.id, type: 'action', actionId: 'preview-voice' });
});

it('长模型目录继续使用已有搜索选择器', () => {
  const view = example(); const onIntent = vi.fn();
  view.fields = [{ kind: 'catalog', id: 'model', label: '模型', value: 'model-0', options: Array.from({ length: 32 }, (_, index) => `model-${index}`) }];
  render(<CapabilityCard view={view} copy={copy} onIntent={onIntent} />);
  fireEvent.click(screen.getByRole('button', { name: '模型: model-0' }));
  fireEvent.change(screen.getByRole('searchbox', { name: copy.searchPlaceholder }), { target: { value: 'model-31' } });
  fireEvent.click(screen.getByRole('option', { name: 'model-31' }));
  expect(onIntent).toHaveBeenCalledWith({ cardId: view.id, type: 'field', fieldId: 'model', value: 'model-31' });
});
