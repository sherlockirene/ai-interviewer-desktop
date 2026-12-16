import { OCR_SERVICE_CAPABILITIES } from 'shared/ocr/providerCapabilities';
/** 中文：OCR 组合根只注入持久模型路径和 utility 进程端口，IPC 不包含推理实现。 */
import { join } from 'node:path';
import { app, utilityProcess } from 'electron';
import type { Logger } from 'lib/logger/Logger';
import { isLocalModelAvailable } from 'shared/localModels/availability';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import type { LocalModelsState } from 'shared/localModels/types';
import { LOCAL_OCR_PROVIDER_IDS } from './localOcrUtilityHost';
import { createLocalOcrUtilityService } from './localOcrUtilityService';
import { registerOcrIpc } from './registerOcrIpc';
/** 中文：返回关闭函数供应用清理入口复用，原业务 OCR 请求/结果契约不变。 */
export const registerPackagedLocalOcrIpc = (options: {
  /** 中文：受控模型目录查询。 */ modelRoot: (id: string) => string;
  /** 中文：唯一 Local 资源状态。 */ getState: () => LocalModelsState;
  /** 中文：不包含 OCR 原文的诊断日志。 */ logger?: Logger;
}): (() => void) => {
  const service = createLocalOcrUtilityService({
    modelRoot: providerId => {
      const resource = OCR_SERVICE_CAPABILITIES.find(
        service => service.providerId === providerId
      )?.resource;
      const model = LOCAL_MODEL_CATALOG.find(
        model =>
          model.id === resource?.modelId && model.version === resource.version
      );
      const state = options.getState();
      const snapshot = state.models.find(item => item.model.id === model?.id);
      if (
        !model ||
        !isLocalModelAvailable(
          { modelId: model.id, version: model.version },
          state,
          snapshot?.runtimeReady === true
        )
      )
        throw new Error('ocr_local_resources_missing');
      return options.modelRoot(model.id);
    },
    fork: () =>
      utilityProcess.fork(
        join(
          app.getAppPath(),
          app.isPackaged ? 'main' : 'node_modules/.dev/main',
          'localOcrWorker.js'
        ),
        [],
        { serviceName: 'Local OCR', stdio: 'ignore' }
      ),
  });
  registerOcrIpc(
    options.logger,
    LOCAL_OCR_PROVIDER_IDS.map(providerId => ({
      providerId,
      provider: {
        recognize: (input, execution) =>
          service.recognize(providerId, input, execution),
      },
    }))
  );
  return () => service.dispose();
};
