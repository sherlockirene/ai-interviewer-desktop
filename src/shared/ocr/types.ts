// 共享 OCR 类型与 Provider 契约，用于截图文字识别。

import type { AiAdapterAuthentication } from 'shared/ai/providerAuthentication';
import type { OcrCapabilityRoute } from './capabilityRoute';

/** 中文：截图、文件和文档页共用输入来源；不伪装成区域截图。 */
export type OcrImageSource = 'system' | 'window' | 'region' | 'file' | 'document';

/**
 * 中文：一次 OCR 识别请求在进入执行层前的不可变输入。
 * 路由由设置边界生成，公共执行层只消费这份快照，不重新读取设置。
 */
export type OcrRecognitionRequest = {
  /** 中文：设置层已经冻结的 OCR Provider 路由。 */
  route: OcrCapabilityRoute;
  /** 中文：待识别的截图输入。 */
  input: OcrImageInput;
  /** 中文：可选的请求关联键；未提供时由 preload 公共执行层生成。 */
  requestKey?: string;
  /** 中文：可选的业务作用域，用于并发隔离和 Debug 关联。 */
  scopeKey?: string;
  /** 中文：可选的公共超时预算，单位为毫秒。 */
  timeoutMs?: number;
};

/**
 * 中文：发送给 OCR Provider 的图像输入。
 */
export type OcrImageInput = {
  /** 中文：截图的原始字节。 */
  image: Uint8Array;
  /** 中文：图像 MIME 类型。 */
  format: 'image/png' | 'image/jpeg';
  /** 中文：图像宽度，单位为像素。 */
  width: number;
  /** 中文：图像高度，单位为像素。 */
  height: number;
  /** 中文：截图来源。 */
  source: OcrImageSource;
};

/**
 * 中文：描述 OCR 文本位置的边界框。
 */
export type OcrBoundingBox = {
  /** 中文：左上角横坐标。 */
  x: number;
  /** 中文：左上角纵坐标。 */
  y: number;
  /** 中文：边界框宽度。 */
  width: number;
  /** 中文：边界框高度。 */
  height: number;
};

/**
 * 中文：OCR Provider 返回的文本块。
 */
export type OcrBlock = {
  /** 中文：文本内容。 */
  text: string;
  /** 中文：文本在原图中的位置，可选。 */
  boundingBox?: OcrBoundingBox;
  /** 中文：Provider 给出的识别置信度，可选。 */
  confidence?: number;
};

/**
 * 中文：尚未归一化为应用统一 OCR 结构的 Provider 结果。
 */
export type OcrProviderResult = {
  /** 中文：Provider 原生请求标识，不伪造缺失值。 */
  providerRequestId?: string;
  /** 中文：Provider 实报的图像输入与文本输出 token，用于公共用量与计费。 */
  usage?: { inputTokens: number; outputTokens: number };
  /** 中文：Provider 直接返回的全文，可选。 */
  text?: string;
  /** 中文：Provider 直接返回的文本块，可选。 */
  blocks?: OcrBlock[];
  /** 中文：识别语言，可选。 */
  language?: string;
  /** 中文：Provider 结果生成时间，可选。 */
  createdAt?: number;
  /** 中文：Provider 识别的截图来源，可选。 */
  source?: OcrImageSource;
};

/**
 * 中文：Provider 执行时收到的公共控制上下文；IPC 适配器只传递可序列化的请求身份。
 */
export type OcrProviderExecutionOptions = {
  /** 中文：冻结路由，仅由来源准备替换凭据地址或 Server 授权地址。 */
  route?: OcrCapabilityRoute;
  /** 中文：来源认证材料，协议参数由 Provider 翻译。 */
  authentication?: AiAdapterAuthentication;
  /** 中文：公共执行层的取消或超时信号。 */
  signal?: AbortSignal;
  /** 中文：跨进程关联当前 OCR 请求的稳定身份。 */
  requestId?: string;
};

/**
 * 中文：应用各层统一消费的 OCR 结果。
 */
export type OcrResult = {
  /** 中文：归一化后的全文。 */
  text: string;
  /** 中文：归一化后的文本块。 */
  blocks: OcrBlock[];
  /** 中文：识别语言，可选。 */
  language?: string;
  /** 中文：结果生成时间。 */
  createdAt: number;
  /** 中文：截图来源。 */
  source: OcrImageSource;
};

/**
 * 中文：可替换 OCR 实现的 Provider 接口。
 */
export interface OcrProvider {
  /** 中文：实现支持的来源；兼容既有本地 Adapter 时缺省为 local。 */
  sources?: readonly OcrCapabilityRoute['source'][];
  /** 中文：Server 预留所需的图像 token 估算；按模型规则由 Adapter 提供。 */
  estimateImageInputTokens?: (
    /** 中文：待识别图像。 */ input: OcrImageInput,
    /** 中文：本次模型及服务配置。 */ route: OcrCapabilityRoute
  ) => number;
  /** 中文：根据图像输入识别文字，返回待归一化领域结果。 */
  recognize(
    /** 中文：待识别的统一截图输入。 */
    input: OcrImageInput,
    /** 中文：公共执行层传入的取消和请求身份。 */
    options?: OcrProviderExecutionOptions
  ): Promise<OcrProviderResult>;
}
