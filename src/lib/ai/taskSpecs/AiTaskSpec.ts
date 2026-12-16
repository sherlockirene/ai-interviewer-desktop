// AI 任务规格：只声明请求组装、上下文策略和统一结果契约。

import type { AiTaskContextPolicy } from '../context/aiTaskContextPolicy';
import type { TaskResultQualityPolicy } from '../resultQuality/taskResultQuality';
import type { AiTaskType } from '../types';
import type { AiTaskResultContract } from './AiTaskResultContract';

export type {
  AiTaskPartialRecoveryInput,
  AiTaskResultContract,
} from './AiTaskResultContract';

/**
 * 单个 AI 业务任务的请求和结果契约。
 * Provider transport、取消、超时和计费由公共执行器处理。
 */
export type AiTaskSpec<
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
> = {
  /** 稳定的业务任务类型，用于路由请求和选择错误语义。 */
  taskType: AiTaskType;
  /** 可用于 debug 精确定位规则与示例版本的稳定 Prompt 契约版本。 */
  promptContractVersion?: string;
  /** 当前任务绑定的版本化质量契约；由任务解释器计算结果质量。 */
  qualityPolicy?: TaskResultQualityPolicy;
  /** 当前任务唯一的原始结果解释、流式投影与部分恢复契约。 */
  resultContract: AiTaskResultContract<TRawResult, TResult>;
  /** 可选上下文选择规则；业务优先级必须由当前 TaskSpec 自己定义。 */
  contextPolicy?: AiTaskContextPolicy<TTaskInput>;
  /** 将任务输入转换为统一请求输入。 */
  composeRequest: (input: TTaskInput) => TPreparedInput;
};
