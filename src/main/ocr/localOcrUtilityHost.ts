import { OCR_SERVICE_CAPABILITIES } from 'shared/ocr/providerCapabilities';
/** 中文：独立 OCR 宿主验证受信数据并装配 Adapter；业务状态和计费均不进入此处。 */
import { join } from 'node:path';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import type { LocalModelDescriptor } from 'shared/localModels/types';
import type { OcrProvider } from 'shared/ocr/types';
import { hashModelFile, modelFileSize } from '../localModels/modelFileDownload';
import type {
  LocalOcrWorkerRequest,
  LocalOcrWorkerResponse,
} from './localOcrProtocol';
/** 中文：加载时校验精确摘要，避免旧版本或损坏权重进入原生推理。 */
export const verifyOcrModelData = async (
  /** 中文：主进程指定的持久部署目录。 */ root: string,
  /** 中文：当前适配器要求的受信文件清单。 */ model: Pick<
    LocalModelDescriptor,
    'files'
  >
): Promise<void> => {
  for (const file of model.files) {
    const path = join(root, file.relativePath);
    if (
      (await modelFileSize(path)) !== file.sizeBytes ||
      (await hashModelFile(path)) !== file.sha256
    )
      throw new Error('ocr_local_resources_invalid');
  }
};
/** 中文：只有引擎创建不同，资源校验、进程控制和响应均走公共路径。 */
const adapters: Readonly<
  Record<
    string,
    {
      /** 中文：基于部署目录创建原生适配器。 */ create: (
        root: string
      ) => Promise<OcrProvider>;
    }
  >
> = {
  'local-tesseract': {
    create: async root => {
      const { TesseractOcrProvider } = await import(
        'lib/ocr/providers/TesseractOcrProvider'
      );
      return new TesseractOcrProvider('eng+chi_sim', {
        languageDirectory: join(root, 'models/tesseract'),
      });
    },
  },
  'local-ppocr': {
    create: async root => {
      const { createPpocrRuntime } = await import(
        'lib/ocr/providers/ppocr/createPpocrRuntime'
      );
      return createPpocrRuntime(join(root, 'models/ppocr'));
    },
  },
};
/** 中文：用于主进程注册，声明外的 Provider 不能访问模型目录。 */
export const LOCAL_OCR_PROVIDER_IDS = Object.keys(adapters);
const createProvider = async (
  request: LocalOcrWorkerRequest
): Promise<OcrProvider> => {
  const adapter = adapters[request.providerId];
  const resource = OCR_SERVICE_CAPABILITIES.find(
    service => service.providerId === request.providerId
  )?.resource;
  const model =
    resource &&
    LOCAL_MODEL_CATALOG.find(
      model =>
        model.id === resource.modelId && model.version === resource.version
    );
  if (!adapter || !model) throw new Error('ocr_provider_not_configured');
  await verifyOcrModelData(request.modelRoot, model);
  return adapter.create(request.modelRoot);
};
/** 中文：父进程已保证单任务与固定 Provider；此边界再次阻止混用和并发。 */
export const attachLocalOcrUtilityHost = (
  /** 中文：Electron 父端口。 */ port: {
    on: (
      event: 'message',
      listener: (event: { data: LocalOcrWorkerRequest }) => void
    ) => unknown;
    postMessage: (response: LocalOcrWorkerResponse) => void;
  },
  /** 中文：可替换的原生 Adapter 工厂，测试不加载模型。 */ create: (
    request: LocalOcrWorkerRequest
  ) => Promise<OcrProvider> = createProvider
): void => {
  let provider: Promise<OcrProvider> | undefined;
  let identity: string | undefined;
  let busy = false;
  port.on('message', async ({ data }) => {
    const requestId = data?.requestId;
    if (typeof requestId !== 'string') return;
    let ownsSlot = false;
    try {
      const key = JSON.stringify([data.providerId, data.modelRoot]);
      if (busy || (identity && identity !== key))
        throw new Error('ocr_request_invalid');
      busy = true;
      ownsSlot = true;
      identity = key;
      provider ??= create(data);
      const result = await (await provider).recognize(data.input, {
        requestId,
      });
      port.postMessage({ requestId, ok: true, result });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      port.postMessage({
        requestId,
        ok: false,
        reason: /^ocr_[a-z0-9_]+$/.test(message) ? message : 'ocr_local_failed',
      });
    } finally {
      if (ownsSlot) busy = false;
    }
  });
};
