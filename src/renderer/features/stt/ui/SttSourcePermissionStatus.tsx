import {
  type SttSourcePermissionCopy,
  type SttSourcePermissionState,
  resolveSttSourcePermissionActionLabel,
  resolveSttSourcePermissionMessage,
  resolveSttSourcePermissionStatusLabel,
} from '../model/sttSourcePermissionModel';

/** 中文：STT 来源权限状态的纯展示输入，不读取权限 API 或业务状态。 */
export type SttSourcePermissionStatusProps = {
  /** 中文：由 STT 状态模型生成的当前来源快照。 */
  state: SttSourcePermissionState;
  /** 中文：当前入口提供的来源文案。 */
  copy: SttSourcePermissionCopy;
  /** 中文：恢复动作按钮点击回调；组件不决定动作内容。 */
  onAction?: () => void | Promise<void>;
  /** 中文：状态根节点测试标识，便于不同入口保持既有选择器。 */
  testId?: string;
};

const resolveStatusClassName = (
  /** 中文：当前来源状态，用于选择紧凑标签颜色。 */
  status: SttSourcePermissionState['status']
): string => {
  switch (status) {
    case 'available':
      return 'bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)] ring-[var(--ui-status-success-border)]';
    case 'checking':
      return 'bg-[var(--ui-surface-raised)] text-foreground ring-[var(--ui-border)]';
    case 'needs_verification':
      return 'bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)] ring-[var(--ui-status-warning-border)]';
    case 'needs_user_action':
    case 'unavailable':
      return 'bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)] ring-[var(--ui-status-warning-border)]';
    case 'idle':
      return '';
  }
};

const isPassiveSystemAudioVerification = (
  /** 中文：当前来源权限快照；系统权限已授权但尚未由真实 STT 启动验证。 */
  state: SttSourcePermissionState
): boolean =>
  state.sourceKind === 'system_audio' &&
  state.status === 'needs_verification' &&
  state.rawStatus === 'granted' &&
  state.evidence === 'system_status';

export const SttSourcePermissionStatus = ({
  state,
  copy,
  onAction,
  testId = 'stt-source-permission',
}: SttSourcePermissionStatusProps) => {
  /** 中文：正常态不占用主页面空间，只有异常或过渡状态需要提醒用户。 */
  if (
    state.status === 'idle' ||
    state.status === 'available' ||
    isPassiveSystemAudioVerification(state)
  ) {
    return null;
  }

  const detailMessage = resolveSttSourcePermissionMessage(state, copy);
  const actionLabel =
    state.action === 'switch_source'
      ? undefined
      : resolveSttSourcePermissionActionLabel(state, copy);

  return (
    <output
      className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 text-[length:var(--ui-font-size-11px)]"
      data-testid={testId}
      data-permission-status={state.status}
      aria-live="polite"
    >
      <span
        className={`rounded px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] font-medium ring-1 ${resolveStatusClassName(state.status)}`}
        data-testid={`${testId}-label`}
      >
        {resolveSttSourcePermissionStatusLabel(state, copy.statusLabels)}
      </span>
      {detailMessage ? (
        <span
          data-testid={`${testId}-message`}
          className="min-w-0 text-[length:var(--ui-font-size-11px)] text-muted-foreground"
        >
          {detailMessage}
        </span>
      ) : null}
      {actionLabel ? (
        <button
          type="button"
          data-testid={`${testId}-action`}
          onClick={() => {
            onAction?.();
          }}
          disabled={state.status === 'checking'}
          className="rounded px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] font-medium text-foreground/80 underline decoration-foreground/30 underline-offset-2 transition hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
        >
          {actionLabel}
        </button>
      ) : null}
    </output>
  );
};
