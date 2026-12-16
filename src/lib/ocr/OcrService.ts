// Core OCR service that normalizes provider output into app-wide shape.
import type {
  OcrImageInput,
  OcrProvider,
  OcrProviderExecutionOptions,
  OcrProviderResult,
  OcrResult,
} from 'shared/ocr/types';

/**
 * Orchestrates OCR providers and enforces normalized result output.
 */
export class OcrService {
  private readonly provider: OcrProvider;

  constructor(provider: OcrProvider) {
    this.provider = provider;
  }

  /**
   * Recognizes text from an image into a normalized OCR payload.
   */
  async recognize(
    /** 中文：待识别的统一截图输入。 */
    input: OcrImageInput,
    /** 中文：公共执行层传入的取消和请求身份。 */
    options?: OcrProviderExecutionOptions
  ): Promise<OcrResult> {
    const result = options
      ? await this.provider.recognize(input, options)
      : await this.provider.recognize(input);
    return this.normalizeResult(input, result);
  }

  private normalizeResult(
    input: OcrImageInput,
    result: OcrProviderResult
  ): OcrResult {
    const blocks = result.blocks ?? [];
    const text =
      result.text ??
      blocks
        .map(block => block.text)
        .join('\n')
        .trim();

    return {
      text,
      blocks,
      language: result.language,
      createdAt: result.createdAt ?? Date.now(),
      source: result.source ?? input.source,
    };
  }
}
