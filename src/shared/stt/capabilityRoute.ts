// STT 设置选择与运行时交接的路由契约；不包含 Provider 调用或页面状态。
import type { AiCapabilityRoute } from 'shared/ai/capabilityRoute';
import type { PermissionId } from 'shared/permissions/types';
import type {
  SttCapturePermissionPolicy,
  SttServiceExecutionKind,
} from './providerCapabilities';
import type {
  SttAudioSourceKind,
  SttProviderId,
  SttSessionMode,
} from './types';

/** 中文：设置层交给 STT Facade 的能力路由。 */
export type SttCapabilityRoute<TProviderId extends string = SttProviderId> =
  AiCapabilityRoute & {
    /** 中文：STT 路由固定属于 stt 能力域。 */
    domain: 'stt';
    /** 中文：当前版本的内置 STT Provider；扩展 Provider 时只替换注册表类型。 */
    providerId: TProviderId;
    /** 中文：Provider 下由选择层解析出的具体服务标识。 */
    serviceId: string;
    /** 中文：本次服务采用的底层执行形态。 */
    executionKind: SttServiceExecutionKind;
    /** 中文：本次请求冻结的音频调度模式。 */
    mode: SttSessionMode;
    /** 中文：本次请求冻结的中性音频来源，不表示 Provider 或计费来源。 */
    audioSource: SttAudioSourceKind;
    /** 中文：本次冻结 Service 声明的系统权限，执行层不得按 Provider 名称推断。 */
    requiredPermissions?: readonly PermissionId[];
    /** 中文：本次冻结 Service 是否按输入设备补充采集权限。 */
    capturePermissionPolicy?: SttCapturePermissionPolicy;
    /** 中文：系统能力或本地模型使用 local，Provider 资源使用 BYOK 或 Server。 */
    source: 'byok' | 'server' | 'local';
    /** 中文：设置层冻结的 Provider 专属配置；公共执行层只负责透传。 */
    providerConfig?: Readonly<Record<string, unknown>>;
  };

/** 中文：业务向设置选择层提出的 STT Service 能力要求。 */
export type SttCapabilityRequirement = Readonly<{
  /** 中文：需要的单次、长连接或本地会话执行形态。 */
  executionKind?: SttServiceExecutionKind;
  /** 中文：业务可接受的执行形态集合；顺序不代表选择优先级。 */
  executionKinds?: readonly SttServiceExecutionKind[];
  /** 中文：需要的连续识别或句窗提交音频调度模式。 */
  mode?: SttSessionMode;
  /** 中文：业务本次明确要求的中性音频来源；缺省由设置边界推导。 */
  audioSource?: SttAudioSourceKind;
}>;

/** 中文：实时语音业务允许的执行形态集合；具体 Service 仍由设置页冻结。 */
export const STT_LIVE_CAPABILITY_REQUIREMENT = Object.freeze({
  /** 中文：兼容长连接、本地会话和已有单次窗口三类已注册 Service。 */
  executionKinds: ['streaming', 'local_session', 'unary'] as const,
}) satisfies SttCapabilityRequirement;

/**
 * 中文：复盘保存音频允许的执行形态集合；不是 Provider 是否支持“文件能力”的声明。
 * 保存音频会作为统一音频输入源进入 unary 或 streaming 公共执行链。
 */
export const STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT = Object.freeze({
  /** 中文：复盘优先使用单次执行，其次兼容本地会话和长连接。 */
  executionKinds: ['unary', 'local_session', 'streaming'] as const,
  /** 中文：保存音频任务固定使用 recording 来源，不读取实时设备选择。 */
  audioSource: 'recording' as const,
}) satisfies SttCapabilityRequirement;

/**
 * 中文：生成 STT 能力选择的稳定身份，供设置边界和执行 Debug 共同使用。
 *
 * @param providerId 中文：本次选择的 STT Provider。
 * @param source 中文：本次选择的 local、BYOK 或 Server 来源。
 * @param model 中文：本次选择的模型；本地能力可以为空。
 */
export const createSttCapabilitySelectionKey = (
  providerId: string,
  source: SttCapabilityRoute['source'],
  model?: string | null,
  /** 中文：同一 Provider 下用于区分具体服务的稳定标识。 */
  serviceId?: string | null,
  /** 中文：本次请求使用的中性音频来源；提供时必须进入选择身份。 */
  audioSource?: SttCapabilityRoute['audioSource']
): string => {
  const baseKey = ['stt', providerId, source, model ?? ''].join(':');
  const serviceKey = serviceId ?? '';
  return audioSource
    ? `${baseKey}:${serviceKey}:${audioSource}`
    : serviceId
      ? `${baseKey}:${serviceId}`
      : baseKey;
};
