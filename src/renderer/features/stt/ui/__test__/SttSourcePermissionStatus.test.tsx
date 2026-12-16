// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type {
  SttSourcePermissionCopy,
  SttSourcePermissionState,
} from 'renderer/features/stt/model/sttSourcePermissionModel';
import { SttSourcePermissionStatus } from '../SttSourcePermissionStatus';

/** 中文：共享来源权限状态展示使用的固定文案，测试不依赖真实翻译资源。 */
const COPY: SttSourcePermissionCopy = {
  statusLabels: {
    checking: '检查中',
    needsVerification: '待验证',
    available: '已就绪',
    needsUserAction: '需要处理',
    unavailable: '不可用',
  },
  checking: '正在检查音频来源权限',
  verificationRequired: '系统权限已授予，请验证音频来源',
  ready: '音频来源已就绪',
  microphoneRequired: '需要麦克风权限',
  systemAudioRequired: '需要系统音频权限',
  unavailable: '所选音频来源不可用',
  request: '请求授权',
  openSettings: '打开系统设置',
  retry: '重新检测',
  switchSource: '更换音频来源',
};

/** 中文：创建单个展示状态，避免测试重复拼装无关字段。 */
const createState = (
  overrides: Partial<SttSourcePermissionState> = {}
): SttSourcePermissionState => ({
  routeId: 'other',
  sourceKind: 'system_audio',
  active: true,
  status: 'needs_user_action',
  rawStatus: 'denied',
  evidence: 'active_probe',
  action: 'open_settings',
  resultCode: 'needs_attention',
  checkedAt: 1,
  ...overrides,
});

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

const renderStatus = (
  state: SttSourcePermissionState,
  onAction = vi.fn()
) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(
      <SttSourcePermissionStatus
        state={state}
        copy={COPY}
        onAction={onAction}
        testId="stt-source-permission"
      />
    );
  });
  return { container, onAction };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('SttSourcePermissionStatus', () => {
  it('does not render a status row for an idle source', () => {
    const { container } = renderStatus(createState({ status: 'idle' }));

    expect(
      container.querySelector('[data-testid="stt-source-permission"]')
    ).toBeNull();
  });

  it('does not render a warning before the first STT start has verified system audio', () => {
    const { container } = renderStatus(
      createState({
        /** 中文：系统原始权限已授权，但首次真实 STT 采集尚未开始。 */
        status: 'needs_verification',
        rawStatus: 'granted',
        evidence: 'system_status',
        action: 'retry',
        resultCode: 'ok',
      })
    );

    expect(
      container.querySelector('[data-testid="stt-source-permission"]')
    ).toBeNull();
  });

  it.each([
    ['checking', '检查中'],
    ['needs_verification', '待验证'],
    ['needs_user_action', '需要处理'],
    ['unavailable', '不可用'],
  ] as const)('renders the compact label for %s', (status, label) => {
    const { container } = renderStatus(createState({ status }));
    const row = container.querySelector(
      '[data-testid="stt-source-permission"]'
    );

    expect(row?.getAttribute('data-permission-status')).toBe(status);
    expect(
      row?.querySelector('[data-testid="stt-source-permission-label"]')
        ?.textContent
    ).toBe(label);
  });

  it('does not render a status row for a ready source', () => {
    const { container } = renderStatus(
      createState({
        status: 'available',
        rawStatus: 'granted',
        action: 'none',
      })
    );

    expect(
      container.querySelector('[data-testid="stt-source-permission"]')
    ).toBeNull();
  });

  it('shows the system audio reason directly with its recovery action', () => {
    const onAction = vi.fn();
    const { container } = renderStatus(createState(), onAction);
    const status = container.querySelector(
      '[data-testid="stt-source-permission"]'
    );

    expect(container.textContent).toContain('需要处理');
    expect(container.textContent).toContain('需要系统音频权限');
    expect(
      container.querySelector('[data-testid="stt-source-permission-details"]')
    ).toBeNull();
    expect(
      container.querySelector(
        '[data-testid="stt-source-permission-details-toggle"]'
      )
    ).toBeNull();

    const action = container.querySelector(
      '[data-testid="stt-source-permission-action"]'
    ) as HTMLButtonElement | null;
    expect(action?.textContent).toBe('打开系统设置');

    act(() => {
      fireEvent.click(action as HTMLButtonElement);
    });
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(status?.querySelector('[data-testid="stt-source-permission-message"]'))
      .not.toBeNull();
  });

  it('shows the microphone reason directly for a local audio source', () => {
    const { container } = renderStatus(
      createState({
        sourceKind: 'audio_device',
      })
    );

    expect(container.textContent).toContain('需要麦克风权限');
  });

  it('does not render a recovery action when the state action is none', () => {
    const { container } = renderStatus(
      createState({ status: 'unavailable', action: 'none' })
    );

    expect(
      container.querySelector('[data-testid="stt-source-permission-action"]')
    ).toBeNull();
  });
});
