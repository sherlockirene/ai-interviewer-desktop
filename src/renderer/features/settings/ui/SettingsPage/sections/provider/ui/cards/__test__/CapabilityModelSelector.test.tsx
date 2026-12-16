// @vitest-environment jsdom
// 中文：锁定短模型选择器与长目录搜索弹层的真实交互。
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CapabilityModelSelector } from '../CapabilityModelSelector';
import type { CapabilityModelSelectorProps } from '../CapabilityModelSelector';

afterEach(cleanup);

const createProps = (
  overrides: Partial<CapabilityModelSelectorProps> = {}
) => ({
  label: '模型',
  placeholder: '请选择模型',
  searchPlaceholder: '搜索模型',
  noResults: '没有匹配的模型',
  selectedLabel: '已选',
  modelOptions: [
    'qwen3.8-max',
    'qwen3.8-flash',
    ...Array.from({ length: 30 }, (_, index) => `qwen-model-${index}`),
  ],
  selectedModel: 'qwen3.8-max',
  onModelChange: vi.fn(),
  ...overrides,
});

it('长模型目录默认只显示单行触发器，点击后才显示搜索弹层', () => {
  render(<CapabilityModelSelector {...createProps()} />);

  const trigger = screen.getByTestId('provider-model-trigger');
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(trigger.textContent).toContain('qwen3.8-max');
  expect(screen.queryByTestId('provider-model-search')).toBeNull();

  fireEvent.click(trigger);

  expect(screen.getByTestId('provider-model-search')).not.toBeNull();
  expect(screen.getByRole('listbox')).not.toBeNull();
});

it('长目录搜索只过滤弹层选项，不更改当前模型，选中后才提交', () => {
  const onModelChange = vi.fn();
  render(
    <CapabilityModelSelector
      {...createProps({ onModelChange })}
    />
  );
  fireEvent.click(screen.getByTestId('provider-model-trigger'));
  fireEvent.change(screen.getByTestId('provider-model-search'), {
    target: { value: 'flash' },
  });

  expect(screen.getByTestId('provider-model-trigger').textContent).toContain(
    'qwen3.8-max'
  );
  expect(screen.getByTestId('provider-model-option-qwen3.8-max')).not.toBeNull();
  expect(screen.getByTestId('provider-model-option-qwen3.8-flash')).not.toBeNull();
  expect(screen.queryByTestId('provider-model-option-qwen-model-1')).toBeNull();
  expect(onModelChange).not.toHaveBeenCalled();

  fireEvent.click(screen.getByTestId('provider-model-option-qwen3.8-flash'));

  expect(onModelChange).toHaveBeenCalledExactlyOnceWith('qwen3.8-flash');
  expect(screen.queryByTestId('provider-model-search')).toBeNull();
  expect(screen.getByTestId('provider-model-trigger')).toBe(
    document.activeElement
  );
});

it('长目录无搜索结果时保留当前模型并显示提示', () => {
  render(<CapabilityModelSelector {...createProps()} />);
  fireEvent.click(screen.getByTestId('provider-model-trigger'));
  fireEvent.change(screen.getByTestId('provider-model-search'), {
    target: { value: 'no-such-model' },
  });

  expect(screen.getByRole('status').textContent).toBe('没有匹配的模型');
  expect(screen.getByTestId('provider-model-option-qwen3.8-max')).not.toBeNull();
});

it('模型目录切换后清除旧搜索并关闭弹层', () => {
  const { rerender } = render(
    <CapabilityModelSelector {...createProps()} />
  );
  fireEvent.click(screen.getByTestId('provider-model-trigger'));
  fireEvent.change(screen.getByTestId('provider-model-search'), {
    target: { value: 'flash' },
  });

  rerender(
    <CapabilityModelSelector
      {...createProps({
        modelOptions: ['embed-small', 'embed-large'],
        selectedModel: 'embed-small',
      })}
    />
  );

  const select = screen.getByTestId('provider-model-select') as HTMLSelectElement;
  expect(screen.queryByTestId('provider-model-popover')).toBeNull();
  expect(select.options).toHaveLength(3);
  expect(Array.from(select.options).map(option => option.value)).toEqual([
    '',
    'embed-small',
    'embed-large',
  ]);

  rerender(
    <CapabilityModelSelector
      {...createProps({
        modelOptions: [
          'new-model-first',
          ...Array.from({ length: 30 }, (_, index) => `new-model-${index}`),
        ],
        selectedModel: 'new-model-first',
      })}
    />
  );
  fireEvent.click(screen.getByTestId('provider-model-trigger'));
  expect(
    (screen.getByTestId('provider-model-search') as HTMLInputElement).value
  ).toBe('');
  expect(screen.getByTestId('provider-model-option-new-model-0')).not.toBeNull();
});

it('短目录继续使用原生选择控件且不显示搜索框', () => {
  render(
    <CapabilityModelSelector
      {...createProps({ modelOptions: ['gemma3:4b', 'gemma3:12b'] })}
    />
  );

  expect(screen.getByTestId('provider-model-select')).not.toBeNull();
  expect(screen.queryByTestId('provider-model-search')).toBeNull();
});

it('没有可用模型时禁用选择入口', () => {
  render(
    <CapabilityModelSelector
      {...createProps({ modelOptions: [], selectedModel: '' })}
    />
  );

  expect(
    (screen.getByTestId('provider-model-select') as HTMLSelectElement).disabled
  ).toBe(true);
});

it('已失效的当前模型在长目录弹层中保留显示但不可选择', () => {
  render(
    <CapabilityModelSelector
      {...createProps({
        selectedModel: 'removed-model',
        selectedModelUnavailable: true,
      })}
    />
  );
  fireEvent.click(screen.getByTestId('provider-model-trigger'));

  const unavailableModel = screen.getByTestId(
    'provider-model-option-removed-model'
  );
  expect(unavailableModel.getAttribute('aria-disabled')).toBe('true');
  expect(unavailableModel.getAttribute('aria-selected')).toBe('true');
});
