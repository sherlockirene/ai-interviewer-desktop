// Provider transport 的唯一边界；任务业务解析不进入 Provider。
import type {
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
} from './types';

/**
 * Provider transport 的统一接口；只负责供应商协议和运行元数据。
 */
export interface AiProviderTransport {
  /** 执行一次性供应商请求并返回原始 transport 结果。 */
  generate(
    /** 当前任务已经组装完成的供应商请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult>;
  /**
   * 执行流式供应商请求；增量只携带原始文本和 reasoning。
   */
  generateStream?: (
    /** 当前任务已经组装完成的供应商请求。 */
    request: AiProviderRequest,
    /** 供应商协议层产生的文本增量。 */
    onDelta: (delta: AiRawResultDelta) => void
  ) => Promise<AiProviderTransportResult>;
}
