// 跨能力共享的执行路由契约；只描述选择结果，不包含设置 Store 或 Provider 实现。
import type { AppError } from 'shared/appError';

/** 中文：AI 能力的稳定领域标识，业务任务不进入公共执行层。 */
export type AiCapabilityDomain = 'ai' | 'embedding' | 'stt' | 'ocr' | 'tts';

/** 中文：本次请求实际采用的 Provider 来源；local 表示本机能力。 */
export type AiCapabilitySource = 'byok' | 'server' | 'local';

/**
 * 中文：设置/账户选择层交给能力执行层的不可变路由基础。
 *
 * Provider 专属参数留在各能力的扩展字段中，公共执行层只读取这些稳定字段。
 */
export type AiCapabilityRoute = Readonly<{
  /** 中文：本次请求所属的能力域。 */
  domain: AiCapabilityDomain;
  /** 中文：设置层最终选定的 Provider 标识。 */
  providerId: string;
  /** 中文：本次请求实际使用的 BYOK、Server 或本地来源。 */
  source: AiCapabilitySource;
  /** 中文：本次请求实际使用的模型；本地能力没有模型时可以为空。 */
  model?: string | null;
  /** 中文：BYOK 路由冻结的安全存储档案 ID；其他来源不携带该字段。 */
  secretsProfileId?: string;
  /** 中文：BYOK 路由冻结的具体安全凭据 ID；不包含任何明文密钥。 */
  credentialId?: string;
  /** 中文：稳定标识能力域、Provider、来源和模型的选择身份。 */
  selectionKey: string;
  /** 中文：设置层自动降级或修正路由的原因；无修正时为空。 */
  fallbackReason: string | null;
}>;

/**
 * 中文：设置边界统一返回的路由解析结果；执行层只接收 available 分支。
 *
 * 各能力的路由字段可以继续扩展，但“有路由/无路由”的边界不能再各写一套。
 */
export type AiCapabilityRouteResolution<
  TRoute extends AiCapabilityRoute = AiCapabilityRoute,
  TError = AppError,
> =
  | Readonly<{
      /** 中文：设置快照已经解析出可执行路由。 */
      status: 'available';
      /** 中文：本次请求应冻结并交给执行层的路由。 */
      route: TRoute;
    }>
  | Readonly<{
      /** 中文：设置快照无法形成可执行路由。 */
      status: 'unavailable';
      /** 中文：供上层统一映射消息、状态栏和日志的错误。 */
      error: TError;
    }>;

/** 中文：构造统一的能力路由解析结果，避免各能力重复维护判别分支。 */
export function createAiCapabilityRouteResolution<
  TRoute extends AiCapabilityRoute,
  TError = AppError,
>(
  /** 中文：设置边界已经生成的冻结路由；不可用时传 null。 */
  route: TRoute,
  /** 中文：仅在不可用结果中使用的稳定错误；可用结果会忽略它。 */
  error?: TError
): AiCapabilityRouteResolution<TRoute, TError>;
export function createAiCapabilityRouteResolution<
  TRoute extends AiCapabilityRoute,
  TError = AppError,
>(
  /** 中文：设置边界已经生成的冻结路由；不可用时传 null。 */
  route: null,
  /** 中文：路由不可用时必须交给上层的稳定错误。 */
  error: TError
): AiCapabilityRouteResolution<TRoute, TError>;
export function createAiCapabilityRouteResolution<
  TRoute extends AiCapabilityRoute,
  TError = AppError,
>(
  /** 中文：可执行路由或不可用标记。 */
  route: TRoute | null,
  /** 中文：不可用时的错误；可用时仅为类型兼容保留。 */
  error?: TError
): AiCapabilityRouteResolution<TRoute, TError> {
  if (route) {
    return Object.freeze({ status: 'available', route });
  }
  if (error === undefined) {
    throw new Error('capability_route_resolution_error_required');
  }
  return Object.freeze({ status: 'unavailable', error });
}

/**
 * 中文：复制并深度冻结一次能力路由，隔离设置快照与请求生命周期。
 *
 * Route 只允许携带 JSON 风格的配置数据；Provider 实例、Store 和函数不属于 Route。
 */
const cloneAndFreezeCapabilityRouteValue = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return Object.freeze(
      value.map(item => cloneAndFreezeCapabilityRouteValue(item))
    ) as T;
  }
  if (value && typeof value === 'object') {
    const cloned = Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        cloneAndFreezeCapabilityRouteValue(item),
      ])
    );
    return Object.freeze(cloned) as T;
  }
  return value;
};

/** 中文：生成与输入数据隔离的不可变能力路由快照。 */
export const freezeAiCapabilityRoute = <TRoute extends AiCapabilityRoute>(
  /** 中文：设置边界或领域解析器刚刚生成的能力路由。 */
  route: TRoute
): TRoute => cloneAndFreezeCapabilityRouteValue(route);
