/** 中文：Local TTS 主进程装配根；资源定位不依赖 Renderer 或当前工作目录。 */
import { join } from 'node:path';
import { readLocalTtsStatus } from './localTtsResources';
import { registerTtsIpc } from './registerTtsIpc';
import { createLocalTtsUtilityService } from './ttsUtilityProcess';

/** 中文：主入口只装配端口，独立 worker 拥有模型加载与重计算。 */
export const registerPackagedLocalTtsIpc = (options: {
  isPackaged: boolean;
  resourcesPath: string;
  developmentRoot: string;
  /** 中文：已部署模型的独立持久目录。 */
  modelRoot?: string;
}) => {
  const runtimeRoot = options.isPackaged
    ? join(options.resourcesPath, 'local-tts')
    : join(options.developmentRoot, 'resources', 'local-tts');
  const resourcesRoot = options.modelRoot ?? runtimeRoot;
  return registerTtsIpc({
    service: createLocalTtsUtilityService({ resourcesRoot, runtimeRoot }),
    getStatus: () => readLocalTtsStatus(resourcesRoot, runtimeRoot),
  });
};
