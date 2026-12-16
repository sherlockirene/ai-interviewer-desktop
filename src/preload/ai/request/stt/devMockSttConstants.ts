/**
 * 中文：开发环境 STT Mock 的稳定标识集中定义，避免 HTTP/SSE 与 WebSocket
 * 适配器各自复制 Provider/Service 常量。
 */

/** 中文：开发 Mock STT Provider 的稳定运行时标识。 */
export const DEV_MOCK_STT_PROVIDER_ID = 'aliyun-stt-mock' as const;

/** 中文：开发 Mock STT Service 的稳定长连接标识。 */
export const DEV_MOCK_STT_SERVICE_ID = 'aliyun-streaming-mock' as const;
