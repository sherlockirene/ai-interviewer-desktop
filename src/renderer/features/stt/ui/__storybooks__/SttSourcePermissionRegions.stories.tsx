// STT 来源权限在真实使用区域中的 Storybook 场景。
import type { Meta, StoryObj } from '@storybook/react-vite';

import { PendingQuestionPanel } from 'renderer/features/interview/ui';
import { QuickControls } from 'renderer/features/stt';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';

/** 中文：组合场景的展示参数，控制正常态和需要处理态。 */
export type SttSourcePermissionRegionsPreviewProps = {
  /** 中文：是否把两处来源切换为需要用户处理的对比状态。 */
  attention?: boolean;
};

/** 中文：创建一个来源权限快照，故事只替换与场景有关的字段。 */
const createPermissionState = (
  /** 中文：当前场景需要覆盖的来源权限字段。 */
  overrides: Partial<SttSourcePermissionState>
): SttSourcePermissionState => ({
  routeId: 'other',
  sourceKind: 'system_audio',
  active: true,
  status: 'available',
  rawStatus: 'granted',
  evidence: 'active_probe',
  action: 'none',
  resultCode: 'ok',
  checkedAt: 1,
  ...overrides,
});

/** 中文：组合场景展示 Quick Control 与 pending 的完整来源权限区域。 */
export const SttSourcePermissionRegionsPreview = ({
  attention = false,
}: SttSourcePermissionRegionsPreviewProps) => {
  /** 中文：Quick Control 代表对方音频来源，正常态为系统音频已就绪。 */
  const quickControlPermission = attention
    ? createPermissionState({
        status: 'needs_user_action',
        rawStatus: 'denied',
        action: 'open_settings',
        resultCode: 'needs_attention',
      })
    : createPermissionState({
        status: 'available',
        rawStatus: 'granted',
        action: 'none',
        resultCode: 'ok',
      });

  /** 中文：pending 代表己方音频来源，正常态为本地麦克风已就绪。 */
  const pendingPermission = attention
    ? createPermissionState({
        routeId: 'self',
        sourceKind: 'audio_device',
        status: 'needs_user_action',
        rawStatus: 'denied',
        evidence: 'system_status',
        action: 'open_settings',
        resultCode: 'needs_attention',
      })
    : createPermissionState({
        routeId: 'self',
        sourceKind: 'audio_device',
        status: 'available',
        rawStatus: 'granted',
        evidence: 'system_status',
        action: 'none',
        resultCode: 'ok',
      });

  return (
    <div
      data-testid="stt-source-permission-regions"
      className="min-h-[700px] space-y-6 bg-zinc-950 p-6 text-foreground"
    >
      <section
        data-testid="storybook-quick-controls-region"
        className="relative min-h-[124px] rounded-2xl border border-zinc-700/60 bg-zinc-900/70 p-4"
      >
        <div className="mb-2 text-xs text-zinc-400">
          Quick Control · 对方音频来源
        </div>
        <QuickControls
          audioDevices={[
            { id: 'system', label: '系统音频', isActive: true },
            { id: 'external-mic', label: '外置麦克风', isActive: false },
          ]}
          opacityPercent={85}
          isAlwaysOnTop={false}
          onAudioDeviceSelect={() => undefined}
          onRefreshAudioDevices={() => undefined}
          onOpacityChange={() => undefined}
          onToggleAlwaysOnTop={() => undefined}
          sourcePermission={quickControlPermission}
          onRequestSourcePermission={() => undefined}
        />
      </section>

      <section
        data-testid="storybook-pending-region"
        className="rounded-2xl border border-zinc-700/60 bg-zinc-900/40 p-4"
      >
        <div className="mb-2 text-xs text-zinc-400">pending · 己方音频来源</div>
        <div className="max-w-3xl">
          <PendingQuestionPanel
            pendingQuestion={{
              text: '请介绍一个你解决复杂问题的实际案例。',
              source: 'user',
              timestamp: 1735689600000,
            }}
            sttState="idle"
            sttControlEnabled
            localAudioCaptureEnabled
            localAudioDeviceId="local-mic"
            localAudioInputDetected
            localAudioDevices={[
              { deviceId: 'local-mic', label: 'MacBook 麦克风' },
            ]}
            localAudioPermission={pendingPermission}
            localAudioPanelOpen
            onLocalAudioCaptureEnabledChange={() => undefined}
            onLocalAudioDeviceChange={() => undefined}
            onRequestLocalAudioPermission={() => undefined}
            onGetAnswer={() => undefined}
          />
        </div>
      </section>
    </div>
  );
};

const meta = {
  title: 'Renderer/Components/STT/SourcePermissionRegions',
  component: SttSourcePermissionRegionsPreview,
  tags: ['autodocs'],
} satisfies Meta<typeof SttSourcePermissionRegionsPreview>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 中文：两处完整区域均展示来源已就绪的正常态。 */
export const Normal: Story = {
  args: {
    attention: false,
  },
};

/** 中文：两处完整区域均展示需要用户处理的对比态。 */
export const NeedsAttention: Story = {
  args: {
    attention: true,
  },
};
