// OCR 设置选择与执行层之间的路由契约；不包含设置 Store 或 Provider 实现。
import type { AiCapabilityRoute } from 'shared/ai/capabilityRoute';

/**
 * 中文：OCR Provider 标识保持开放字符串类型；具体可用项由共享 manifest/注册表决定。
 * 新增 OCR Provider 不需要先修改业务层的联合类型。
 */
export type OcrProviderId = string & {};

/** 中文：OCR 路由固定使用图像识别能力域，Provider 协议留在适配器内。 */
export type OcrCapabilityRoute<TProviderId extends string = OcrProviderId> =
  AiCapabilityRoute & {
    /** 中文：OCR 路由固定属于 ocr 能力域。 */
    domain: 'ocr';
    /** 中文：冻结的服务地址，BYOK 凭据及 Server 授权可在执行边界覆盖。 */
    baseUrl?: string;
    /** 中文：设置层最终选定的 OCR Provider。 */
    providerId: TProviderId;
    /** 中文：本地 Tesseract 使用 local；未来云端 OCR 可使用 BYOK 或 Server。 */
    source: 'byok' | 'server' | 'local';
  };

/** 中文：来源由服务声明约束；未声明的旧本地适配器不自动获得云端能力。 */
export const isOcrCapabilitySourceSupported = (
  /** 中文：本次冻结来源。 */ source: OcrCapabilityRoute['source'],
  /** 中文：Manifest 或已注册 Adapter 的来源声明。 */
  supportedSources: readonly OcrCapabilityRoute['source'][] = ['local']
): boolean => supportedSources.includes(source);

/**
 * 中文：生成 OCR 选择的稳定身份，供执行、Debug 和后续计费接线复用。
 *
 * @param providerId 中文：本次选择的 OCR Provider。
 * @param source 中文：本次选择的 local、BYOK 或 Server 来源。
 * @param model 中文：本次选择的模型；本地 Tesseract 没有模型字段。
 */
export const createOcrCapabilitySelectionKey = (
  providerId: string,
  source: OcrCapabilityRoute['source'],
  model?: string | null
): string => ['ocr', providerId, source, model ?? ''].join(':');
