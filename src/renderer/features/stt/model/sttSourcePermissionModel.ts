import type {
  AuthorizationCenterResult,
  AuthorizationRecoveryAction,
  AuthorizationResultCode,
  PermissionEffectiveStatus,
  PermissionObservation,
  PermissionObservationAction,
  PermissionObservationEvidence,
} from 'shared/permissions/authorizationContract';
import type { PermissionStatus } from 'shared/permissions/types';
import type { SttAudioSourceKind } from 'shared/stt/types';

/** 中文：主页面来源槽位的授权状态；不等同于 Provider 基础授权状态。 */
export type SttSourcePermissionStatus =
  | 'idle'
  | 'checking'
  | 'needs_verification'
  | 'available'
  | 'needs_user_action'
  | 'unavailable';

/** 中文：来源权限状态对应的用户恢复动作。 */
export type SttSourcePermissionAction =
  | 'none'
  | 'request'
  | 'open_settings'
  | 'retry'
  | 'switch_source';

/** 中文：一个主页面来源槽位可以直接消费的权限状态快照。 */
export type SttSourcePermissionState = Readonly<{
  /** 中文：self 表示己方来源，other 表示对方来源。 */
  routeId: 'self' | 'other';
  /** 中文：当前槽位选择的中性音频来源；未启用时为空。 */
  sourceKind: SttAudioSourceKind | null;
  /** 中文：该来源槽位当前是否参与 STT 采集。 */
  active: boolean;
  /** 中文：结合系统状态和主动探针得到的有效能力状态。 */
  status: SttSourcePermissionStatus;
  /** 中文：操作系统返回的原始权限状态；没有快照时为空。 */
  rawStatus: PermissionStatus | null;
  /** 中文：证明状态的来源；系统音频只有 active_probe 才能变绿。 */
  evidence: PermissionObservationEvidence | null;
  /** 中文：用户当前可以执行的恢复动作。 */
  action: SttSourcePermissionAction;
  /** 中文：授权中心的稳定结果码，用于诊断而非 UI 分支文案。 */
  resultCode: AuthorizationResultCode | null;
  /** 中文：最近一次完成检查的时间戳。 */
  checkedAt: number | null;
}>;

/** 中文：来源权限控件所需的通用文案；业务入口只提供翻译，不重复判断状态。 */
export type SttSourcePermissionStatusLabels = Readonly<{
  /** 中文：权限检查正在进行。 */
  checking: string;
  /** 中文：系统权限已授予，但来源能力尚未验证。 */
  needsVerification: string;
  /** 中文：来源已经可以使用。 */
  available: string;
  /** 中文：需要用户授权或处理。 */
  needsUserAction: string;
  /** 中文：来源在当前环境不可用。 */
  unavailable: string;
}>;

export type SttSourcePermissionCopy = Readonly<{
  /** 中文：权限状态在紧凑状态条中使用的短标签。 */
  statusLabels: SttSourcePermissionStatusLabels;
  /** 中文：权限检查尚未结束。 */
  checking: string;
  /** 中文：系统权限已授予，但尚未验证实际音频来源能力。 */
  verificationRequired?: string;
  /** 中文：来源已通过权限和能力检查。 */
  ready: string;
  /** 中文：麦克风或设备来源缺少麦克风权限。 */
  microphoneRequired: string;
  /** 中文：系统音频来源缺少屏幕录制/系统音频能力。 */
  systemAudioRequired: string;
  /** 中文：来源无法使用。 */
  unavailable: string;
  /** 中文：请求尚未决定的系统权限。 */
  request: string;
  /** 中文：打开系统设置处理已拒绝权限。 */
  openSettings: string;
  /** 中文：重新运行实际能力检查。 */
  retry: string;
  /** 中文：改选其他来源。 */
  switchSource: string;
}>;

/** 中文：把权限观察动作映射成主页面来源控件可执行的动作。 */
const mapObservationAction = (
  /** 中文：授权中心返回的观察动作。 */
  action: PermissionObservationAction | AuthorizationRecoveryAction | undefined
): SttSourcePermissionAction => {
  switch (action) {
    case 'native_prompt':
    case 'request':
      return 'request';
    case 'open_settings':
      return 'open_settings';
    case 'retry':
      return 'retry';
    case 'switch_source':
      return 'switch_source';
    default:
      return 'none';
  }
};

/** 中文：把统一权限观察状态投影为来源控件状态。 */
const mapEffectiveStatus = (
  /** 中文：权限中心已经归一化的有效状态。 */
  status: PermissionEffectiveStatus
): SttSourcePermissionStatus => {
  switch (status) {
    case 'checking':
      return 'checking';
    case 'available':
      return 'available';
    case 'needs_user_action':
      return 'needs_user_action';
    case 'unavailable':
      return 'unavailable';
  }
};

/** 中文：没有主动观察时，把系统原始权限转换成保守的来源状态。 */
const mapRawStatus = (
  /** 中文：系统权限原始状态。 */
  status: PermissionStatus | undefined,
  /** 中文：系统原始状态是否来自屏幕来源。 */
  requiresProbe: boolean
): SttSourcePermissionStatus => {
  switch (status) {
    case 'granted':
      return requiresProbe ? 'needs_verification' : 'available';
    case 'not_determined':
    case 'denied':
    case 'restricted':
      return 'needs_user_action';
    default:
      return 'unavailable';
  }
};

/** 中文：从原始状态推导默认动作；不把权限失败伪装成网络错误。 */
const mapRawAction = (
  /** 中文：系统权限原始状态。 */
  status: PermissionStatus | undefined,
  /** 中文：是否需要用户改换音频来源。 */
  unavailableToSwitch = false
): SttSourcePermissionAction => {
  if (unavailableToSwitch || status === 'unavailable') {
    return 'switch_source';
  }
  if (status === 'not_determined') {
    return 'request';
  }
  if (status === 'granted') {
    return 'retry';
  }
  return 'open_settings';
};

/** 中文：创建未启用来源槽位的稳定初始状态。 */
export const createIdleSttSourcePermissionState = (
  /** 中文：要创建状态的来源槽位。 */
  routeId: 'self' | 'other'
): SttSourcePermissionState => ({
  routeId,
  sourceKind: null,
  active: false,
  status: 'idle',
  rawStatus: null,
  evidence: null,
  action: 'none',
  resultCode: null,
  checkedAt: null,
});

/** 中文：创建一次来源检查中的状态，避免请求期间继续显示旧结果。 */
export const createCheckingSttSourcePermissionState = (
  /** 中文：本次检查对应的来源槽位。 */
  routeId: 'self' | 'other',
  /** 中文：本次检查对应的中性音频来源。 */
  sourceKind: SttAudioSourceKind
): SttSourcePermissionState => ({
  routeId,
  sourceKind,
  active: true,
  status: 'checking',
  rawStatus: null,
  evidence: null,
  action: 'none',
  resultCode: null,
  checkedAt: null,
});

type MapAuthorizationResultInput = {
  /** 中文：结果要交付给己方还是对方来源控件。 */
  routeId: 'self' | 'other';
  /** 中文：本次授权结果对应的中性来源。 */
  sourceKind: SttAudioSourceKind;
  /** 中文：公共授权中心返回的统一快照。 */
  result: AuthorizationCenterResult;
};

/** 中文：从授权中心统一结果投影出一个来源槽位的 UI 状态。 */
export const mapAuthorizationResultToSttSourcePermissionState = ({
  routeId,
  sourceKind,
  result,
}: MapAuthorizationResultInput): SttSourcePermissionState => {
  if (sourceKind === 'system_audio') {
    const snapshot = result.screenCapture;
    const observation = snapshot?.observation;
    const rawStatus = observation?.rawStatus ?? snapshot?.status ?? null;
    const hasMatchingSource = snapshot?.source === sourceKind;
    const hasForeignSource = Boolean(snapshot?.source && !hasMatchingSource);
    const usableObservation = hasForeignSource ? undefined : observation;
    const hasExplicitCapability =
      hasMatchingSource && typeof snapshot?.capabilityAvailable === 'boolean';
    const probeTimedOut =
      hasMatchingSource &&
      snapshot?.capabilityErrorCode === 'probe_timeout' &&
      rawStatus === 'granted';
    let status: SttSourcePermissionStatus;
    let action: SttSourcePermissionAction;
    if (hasExplicitCapability && snapshot.capabilityAvailable === true) {
      // 中文：当前来源已通过主动探针，能力字段是绿色状态的唯一依据。
      status = 'available';
      action = 'none';
    } else if (hasExplicitCapability) {
      // 中文：当前来源明确不可用时，即使旧 observation 残留 available 也不能放行。
      status = probeTimedOut
        ? 'needs_verification'
        : usableObservation?.effectiveStatus === 'needs_user_action'
          ? 'needs_user_action'
          : 'unavailable';
      const observedAction = usableObservation
        ? mapObservationAction(usableObservation.action)
        : 'retry';
      action = observedAction === 'none' ? 'retry' : observedAction;
    } else if (usableObservation) {
      // 中文：只有兼容旧快照时，才继续消费 observation 有效状态。
      status =
        usableObservation.effectiveStatus === 'checking' &&
        usableObservation.evidence !== 'active_probe'
          ? 'needs_verification'
          : mapEffectiveStatus(usableObservation.effectiveStatus);
      action = mapObservationAction(usableObservation.action);
    } else {
      status = mapRawStatus(rawStatus ?? undefined, true);
      action = mapRawAction(
        rawStatus ?? undefined,
        result.resultCode === 'unsupported_platform'
      );
    }

    return {
      routeId,
      sourceKind,
      active: true,
      status,
      rawStatus,
      evidence:
        usableObservation?.evidence ??
        (hasMatchingSource
          ? 'active_probe'
          : snapshot
            ? 'system_status'
            : null),
      action,
      resultCode: result.resultCode,
      checkedAt:
        usableObservation?.checkedAt ?? (snapshot ? result.observedAt : null),
    };
  }

  if (sourceKind === 'recording') {
    return {
      routeId,
      sourceKind,
      active: true,
      status: 'available',
      rawStatus: null,
      evidence: 'system_status',
      action: 'none',
      resultCode: null,
      checkedAt: null,
    };
  }

  const snapshot = result.globalMic;
  const observation: PermissionObservation | undefined = snapshot?.observation;
  const rawStatus = observation?.rawStatus ?? snapshot?.status ?? null;
  const status =
    result.resultCode === 'unsupported_platform'
      ? 'available'
      : observation
        ? mapEffectiveStatus(observation.effectiveStatus)
        : mapRawStatus(rawStatus ?? undefined, false);
  const action =
    result.resultCode === 'unsupported_platform'
      ? 'none'
      : observation
        ? mapObservationAction(observation.action)
        : snapshot?.recommendedAction
          ? mapObservationAction(snapshot.recommendedAction)
          : mapRawAction(rawStatus ?? undefined);

  return {
    routeId,
    sourceKind,
    active: true,
    status,
    rawStatus,
    evidence: observation?.evidence ?? (snapshot ? 'system_status' : null),
    action,
    resultCode: result.resultCode,
    checkedAt: observation?.checkedAt ?? (snapshot ? result.observedAt : null),
  };
};

/** 中文：根据来源和有效状态生成统一的异常提示，避免两个入口产生漂移。 */
export const resolveSttSourcePermissionMessage = (
  /** 中文：要展示的来源权限状态。 */
  state: SttSourcePermissionState,
  /** 中文：当前语言下的来源权限文案。 */
  copy: SttSourcePermissionCopy
): string => {
  switch (state.status) {
    case 'checking':
      return copy.checking;
    case 'needs_verification':
      return (
        copy.verificationRequired ??
        (state.sourceKind === 'system_audio'
          ? copy.systemAudioRequired
          : copy.microphoneRequired)
      );
    case 'available':
      return copy.ready;
    case 'needs_user_action':
      return state.sourceKind === 'system_audio'
        ? copy.systemAudioRequired
        : copy.microphoneRequired;
    case 'unavailable':
      return copy.unavailable;
    case 'idle':
      return '';
  }
};

/** 中文：把来源权限状态映射成紧凑展示标签；具体原因由共享组件直出。 */
export const resolveSttSourcePermissionStatusLabel = (
  /** 中文：要展示的来源权限状态。 */
  state: SttSourcePermissionState,
  /** 中文：当前语言下的短状态文案。 */
  labels: SttSourcePermissionStatusLabels
): string => {
  switch (state.status) {
    case 'checking':
      return labels.checking;
    case 'needs_verification':
      return labels.needsVerification;
    case 'available':
      return labels.available;
    case 'needs_user_action':
      return labels.needsUserAction;
    case 'unavailable':
      return labels.unavailable;
    case 'idle':
      return '';
  }
};

/** 中文：将统一恢复动作转换为来源控件按钮文案。 */
export const resolveSttSourcePermissionActionLabel = (
  /** 中文：要展示的来源权限状态。 */
  state: SttSourcePermissionState,
  /** 中文：当前语言下的来源权限文案。 */
  copy: SttSourcePermissionCopy
): string | undefined => {
  switch (state.action) {
    case 'request':
      return copy.request;
    case 'open_settings':
      return copy.openSettings;
    case 'retry':
      return copy.retry;
    case 'switch_source':
      return copy.switchSource;
    case 'none':
      return undefined;
  }
};
