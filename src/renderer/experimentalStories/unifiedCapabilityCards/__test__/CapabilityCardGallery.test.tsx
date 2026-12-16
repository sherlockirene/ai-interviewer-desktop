// @vitest-environment jsdom
/** 中文：画廊适配层验证来源重新投影和同域选择，全部状态仅在内存中。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { CapabilityCardScenario, CapabilityCardView } from '../capabilityCardTypes';
import { CapabilityCardGallery } from '../CapabilityCardGallery';
import { previewScenario } from '../capabilityCardScenarios';

afterEach(cleanup);

it('当前 STT 的凭据按 Binding 分组展示，不把分组改成凭据下拉', () => {
  render(<CapabilityCardGallery title="现有 STT" scenarios={[previewScenario('stt', 'byok')]} />);
  expect(screen.queryByRole('combobox', { name: '凭据' })).toBeNull();
  expect(screen.getByText('工作账号 · ••••8e91')).toBeTruthy();
});

it('没有复制凭据回调的 TTS 示例不产生复制操作', () => {
  render(<CapabilityCardGallery title="现有 TTS" scenarios={[previewScenario('tts', 'byok')]} />);
  fireEvent.click(screen.getByRole('button', { name: '更多操作' }));
  expect(screen.queryByRole('menuitem', { name: '复制密钥' })).toBeNull();
});
const common = { id: 'service', domain: 'ocr' as const, title: '扩展识字服务', fields: [], selection: { selected: false, visible: true }, sourceOptions: [{ value: 'byok' as const, label: 'BYOK' }, { value: 'server' as const, label: 'Server' }, { value: 'local' as const, label: '本地' }] };
const scenario: CapabilityCardScenario = {
  key: 'service', category: 'OCR', initialSource: 'byok', variants: {
    byok: { ...common, access: { kind: 'byok', credential: { kind: 'value', id: 'credential', label: '凭据', value: '工作账号 · ••••1234' } } },
    server: { ...common, access: { kind: 'server' }, status: { label: '平台服务就绪', tone: 'neutral' } },
    local: { ...common, selection: { selected: false, visible: false }, access: { kind: 'local', deployment: { phase: 'missing', status: { label: '未部署', tone: 'neutral' }, sizeLabel: '30 MiB', actions: [{ id: 'download', label: '下载并部署', variant: 'primary' }] } } },
  },
};

it('来源切换完整替换凭据、平台状态和本地部署模块', () => {
  render(<CapabilityCardGallery scenarios={[scenario]} title="分层复用" />);
  expect(screen.getByText('工作账号 · ••••1234')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Server' }));
  expect(screen.queryByText('凭据')).toBeNull(); expect(screen.queryByText('工作账号 · ••••1234')).toBeNull();
  expect(screen.getByText('平台服务就绪')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '本地' }));
  expect(screen.queryByText('平台服务就绪')).toBeNull();
  expect(screen.getByRole('button', { name: '下载并部署' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '选择' })).toBeNull();
});

it('选择只影响同能力域中的演示卡片，保留其他能力域选择', () => {
  const make = (id: string, domain: 'ai' | 'tts', selected: boolean): CapabilityCardScenario => {
    const view: CapabilityCardView = { ...common, id, title: id, domain, access: { kind: 'server' }, sourceOptions: [{ value: 'server', label: 'Server' }], selection: { selected, visible: true } };
    return { key: id, category: domain, initialSource: 'server', variants: { server: view } };
  };
  render(<CapabilityCardGallery title="独立选择" scenarios={[make('文本 A', 'ai', true), make('文本 B', 'ai', false), make('语音 A', 'tts', true)]} />);
  const card = (name: string) => screen.getByRole('article', { name });
  expect(card('文本 B').getAttribute('data-selected')).toBe('false');
  expect(card('文本 B').textContent).toContain('选择');
  fireEvent.click(card('文本 B'));
  expect(card('文本 A').getAttribute('data-selected')).toBe('false');
  expect(card('文本 B').getAttribute('data-selected')).toBe('true');
  expect(card('语音 A').getAttribute('data-selected')).toBe('true');
  for (const name of ['文本 B', '语音 A']) {
    expect(card(name).textContent).toContain('已选择');
  }

});
