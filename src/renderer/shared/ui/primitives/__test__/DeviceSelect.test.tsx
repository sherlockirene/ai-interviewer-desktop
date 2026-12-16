// @vitest-environment jsdom
// DeviceSelect 合同：触发器显示当前设备；内部模式点击展开/选择收起；
// 受控模式 open 由外部驱动（宣传片帧驱动展示"展开→选中"过程）。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { DeviceSelect } from '../DeviceSelect';

const OPTIONS = [
  { id: 'macbook-mic', label: 'MacBook Pro 麦克风' },
  { id: 'blackhole-2ch', label: '面试官音频（BlackHole 2ch）' },
];

describe('DeviceSelect', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (
    container: HTMLDivElement,
    root: ReturnType<typeof createRoot>
  ) => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  };

  it('renders trigger with the selected option label', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <DeviceSelect
          options={OPTIONS}
          value="macbook-mic"
          onChange={() => {}}
          ariaLabel="音频来源"
          testId="audio-device-select"
        />
      );
    });

    const trigger = container.querySelector(
      '[data-testid="audio-device-select"]'
    );
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('MacBook Pro 麦克风');
    // 关闭态不渲染选项列表。
    expect(container.querySelector('[role="listbox"]')).toBeNull();

    cleanup(container, root);
  });

  it('opens the listbox on trigger click and selects an option', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onChange = vi.fn();

    act(() => {
      root.render(
        <DeviceSelect
          options={OPTIONS}
          value="macbook-mic"
          onChange={onChange}
          ariaLabel="音频来源"
          testId="audio-device-select"
        />
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>(
      '[data-testid="audio-device-select"]'
    );
    act(() => {
      trigger?.click();
    });

    const listbox = container.querySelector('[role="listbox"]');
    expect(listbox).not.toBeNull();
    // 每个选项带 data-device-option 锚点（宣传片光标锚定用）。
    const target = container.querySelector<HTMLButtonElement>(
      '[data-device-option="blackhole-2ch"]'
    );
    expect(target?.textContent).toContain('面试官音频（BlackHole 2ch）');
    // 当前选中项带 aria-selected。
    expect(
      container
        .querySelector('[data-device-option="macbook-mic"]')
        ?.getAttribute('aria-selected')
    ).toBe('true');

    act(() => {
      target?.click();
    });
    expect(onChange).toHaveBeenCalledWith('blackhole-2ch');
    // 选择后自动收起。
    expect(container.querySelector('[role="listbox"]')).toBeNull();

    cleanup(container, root);
  });

  it('honors controlled open without interaction', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <DeviceSelect
          options={OPTIONS}
          value="macbook-mic"
          onChange={() => {}}
          ariaLabel="音频来源"
          open={true}
        />
      );
    });

    expect(container.querySelector('[role="listbox"]')).not.toBeNull();

    act(() => {
      root.render(
        <DeviceSelect
          options={OPTIONS}
          value="macbook-mic"
          onChange={() => {}}
          ariaLabel="音频来源"
          open={false}
        />
      );
    });
    expect(container.querySelector('[role="listbox"]')).toBeNull();

    cleanup(container, root);
  });

  it('reports trigger clicks through onOpenChange in controlled mode', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onOpenChange = vi.fn();

    act(() => {
      root.render(
        <DeviceSelect
          options={OPTIONS}
          value="macbook-mic"
          onChange={() => {}}
          ariaLabel="音频来源"
          testId="audio-device-select"
          open={false}
          onOpenChange={onOpenChange}
        />
      );
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="audio-device-select"]'
        )
        ?.click();
    });
    expect(onOpenChange).toHaveBeenCalledWith(true);
    // 受控模式下不自行展开。
    expect(container.querySelector('[role="listbox"]')).toBeNull();

    cleanup(container, root);
  });

  it('places the listbox above the trigger with top-end placement', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <DeviceSelect
          options={OPTIONS}
          value="macbook-mic"
          onChange={() => {}}
          ariaLabel="音频来源"
          open={true}
          placement="top-end"
        />
      );
    });

    // top-end：弹层出现在触发器左上方，避免向下遮挡编辑区。
    const listbox = container.querySelector('[role="listbox"]');
    expect(listbox?.className).toContain('bottom-full');
    expect(listbox?.className).toContain('right-0');
    expect(listbox?.className).not.toContain('top-full');

    cleanup(container, root);
  });

  it('keeps the default placement below the trigger', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <DeviceSelect
          options={OPTIONS}
          value="macbook-mic"
          onChange={() => {}}
          ariaLabel="音频来源"
          open={true}
        />
      );
    });

    const listbox = container.querySelector('[role="listbox"]');
    expect(listbox?.className).toContain('top-full');
    expect(listbox?.className).toContain('left-0');

    cleanup(container, root);
  });

  it('falls back to placeholder when value is missing', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <DeviceSelect
          options={OPTIONS}
          value={null}
          onChange={() => {}}
          ariaLabel="音频来源"
          placeholder="选择设备"
          testId="audio-device-select"
        />
      );
    });

    expect(
      container.querySelector('[data-testid="audio-device-select"]')
        ?.textContent
    ).toContain('选择设备');

    cleanup(container, root);
  });
});
