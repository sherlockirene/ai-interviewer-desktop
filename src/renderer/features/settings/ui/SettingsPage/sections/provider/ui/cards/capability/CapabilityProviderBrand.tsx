/** 品牌标识统一按服务商身份匹配；未知项目保留中性名称标记。 */
import alibaba from './assets/alibabacloud-color.svg';
import apple from './assets/apple.svg';
import claude from './assets/claude-color.svg';
import deepseek from './assets/deepseek.svg';
import k2 from './assets/k2.png';
import ollama from './assets/ollama.svg';
import openai from './assets/openai.svg';
import paddle from './assets/paddleocr.png';
import tencent from './assets/tencentcloud-color.svg';
import tesseract from './assets/tesseract.png';
import volcengine from './assets/volcengine-color.svg';

const brands: Readonly<Record<string, string>> = {
  aliyun: alibaba,
  'aliyun-stt': alibaba,
  claude,
  deepseek,
  macos: apple,
  ollama,
  openai,
  'local-ppocr': paddle,
  'local-sherpa-onnx': k2,
  'local-tesseract': tesseract,
  'tencent-asr': tencent,
  volcengine,
};

interface CapabilityProviderBrandProps {
  title: string;
  attributes?: Readonly<Record<`data-${string}`, string | boolean>>;
}

export function CapabilityProviderBrand({
  title,
  attributes,
}: CapabilityProviderBrandProps) {
  const provider =
    attributes?.['data-provider-id'] ??
    attributes?.['data-embedding-provider-id'] ??
    attributes?.['data-stt-provider-id'] ??
    attributes?.['data-tts-provider-id'] ??
    attributes?.['data-ocr-provider-id'];
  const id = typeof provider === 'string' ? provider.replace(/-mock$/, '') : '';
  const logo = brands[id];
  return (
    <span
      className="capability-card__brand"
      data-provider-brand
      data-fallback={logo ? undefined : Array.from(title.trim())[0]}
      aria-hidden="true"
    >
      {logo ? <img src={logo} alt="" /> : null}
    </span>
  );
}
