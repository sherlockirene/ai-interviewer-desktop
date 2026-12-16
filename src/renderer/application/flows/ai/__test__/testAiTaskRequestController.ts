import { AiTaskRequestController } from '../aiTaskRequestController';
import { createAiTaskPresentationRegistry } from '../aiTaskPresentationStore';

/** 中文：为单元测试创建独立请求作用域注册表，避免测试之间共享页面快照。 */
export const createTestAiTaskRequestController = (): AiTaskRequestController =>
  new AiTaskRequestController({
    registry: createAiTaskPresentationRegistry(),
  });
