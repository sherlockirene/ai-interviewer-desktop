// 中文：在隔离的完整应用画布中预览双方输入音量，不连接真实音频。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import './audioInputMeters.css';

type MeterState = 'active' | 'silent' | 'off';

interface PreviewProps {
  /** 中文：模拟对方输入的视觉状态。 */
  remote: MeterState;
  /** 中文：模拟本人输入的视觉状态。 */
  local: MeterState;
}

function Meter({ label, state }: { label: string; state: MeterState }) {
  return (
    <span className="audio-meter-item" title={`${label}音频输入音量`}>
      <span>{label}</span>
      {state === 'off' ? (
        <span className="audio-meter-off">关闭</span>
      ) : (
        <span
          className="audio-meter-bars"
          data-state={state}
          aria-label={`${label}音频${state === 'active' ? '有输入' : '暂无输入'}`}
        >
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </span>
  );
}

function AudioInputMetersPreview({ remote, local }: PreviewProps) {
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [localEnabled, setLocalEnabled] = useState(local !== 'off');
  useEffect(() => setLocalEnabled(local !== 'off'), [local]);
  useEffect(() => {
    let slot: HTMLSpanElement | undefined;
    let selected = false;
    const update = () => {
      if (!selected) {
        const button = [
          ...document.querySelectorAll<HTMLButtonElement>('button'),
        ].find(item =>
          item.textContent?.includes('[完整示例] 某B - 后端工程师')
        );
        if (button) {
          selected = true;
          button.click();
        }
      }
      const toolbar = document.querySelector<HTMLElement>(
        '[data-testid="pending-question-toolbar"]'
      );
      if (!toolbar || (slot && toolbar.contains(slot))) return;
      slot?.remove();
      slot = document.createElement('span');
      slot.className = 'audio-meter-slot';
      toolbar.insertBefore(slot, toolbar.lastElementChild);
      setMount(slot);
    };
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    update();
    return () => {
      observer.disconnect();
      slot?.remove();
    };
  }, []);
  return (
    <>
      <ProductStageApplication />
      {mount &&
        createPortal(
          <span className="audio-meter-group">
            <button
              type="button"
              className="audio-meter-trigger"
              aria-expanded={open}
              aria-label="音频输入与设备设置"
              onClick={() => setOpen(!open)}
            >
              <Meter label="对方" state={remote} />
              <Meter
                label="己方"
                state={
                  localEnabled ? (local === 'off' ? 'silent' : local) : 'off'
                }
              />
              <ChevronDown size={12} aria-hidden="true" />
            </button>
            {open &&
              createPortal(
                <span
                  className="audio-meter-popover"
                  style={{
                    left: mount.getBoundingClientRect().left,
                    top: mount.getBoundingClientRect().top - 8,
                  }}
                >
                  <span className="audio-meter-heading">
                    <span>音频设备</span>
                    <button
                      type="button"
                      className="audio-meter-refresh"
                      aria-label="刷新音频设备"
                      title="刷新音频设备（预览）"
                    >
                      <RefreshCw size={13} aria-hidden="true" />
                    </button>
                  </span>
                  <label className="audio-meter-row">
                    <span>对方音频</span>
                    <select defaultValue="system">
                      <option value="system">系统音频</option>
                      <option>外接麦克风</option>
                    </select>
                  </label>
                  <span className="audio-meter-row">
                    <span>己方音频</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={localEnabled}
                      className="audio-meter-switch"
                      onClick={() => setLocalEnabled(!localEnabled)}
                      aria-label="启用己方音频"
                    >
                      <span />
                    </button>
                  </span>
                  {localEnabled && (
                    <label className="audio-meter-row">
                      <span>输入设备</span>
                      <select defaultValue="mic">
                        <option value="mic">内置麦克风</option>
                        <option>外接麦克风</option>
                      </select>
                    </label>
                  )}
                </span>,
                document.querySelector('[data-theme-portal-host]') ??
                  document.body
              )}
          </span>,
          mount
        )}
    </>
  );
}

const meta = {
  title: 'Experimental/面试/双方音量指示',
  component: AudioInputMetersPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    remote: { control: 'select', options: ['active', 'silent', 'off'] },
    local: { control: 'select', options: ['active', 'silent', 'off'] },
  },
  args: { remote: 'active', local: 'silent' },
} satisfies Meta<typeof AudioInputMetersPreview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const LiveInputs: Story = { name: '完整主页面 · 双方音量' };
export const LocalDisabled: Story = {
  name: '完整主页面 · 己方关闭',
  args: { remote: 'active', local: 'off' },
};
