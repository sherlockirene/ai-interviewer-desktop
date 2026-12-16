/** 中文：全应用共用模型资源客户端，跨设置和复习路由持续订阅。 */
import { createLocalModelsClient } from 'renderer/application/domain/localModels/localModelsClient';
import { localModelsFacade } from 'renderer/facade/preload/localModelsFacade';
const runtime = createLocalModelsClient(localModelsFacade);
export const getLocalModelsRuntime = () => runtime;
