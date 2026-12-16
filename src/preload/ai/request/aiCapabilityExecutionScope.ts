// Compatibility entry; does not own Provider or metering lifecycle.
// 保留 Preload 公开入口；纯作用域由共享层实现，供 Renderer 共同消费。
export { createAiCapabilityExecutionScope } from 'shared/ai/aiCapabilityExecutionScope';
export type {
  AiCapabilityExecutionScope,
  AiCapabilityExecutionScopeInput,
} from 'shared/ai/aiCapabilityExecutionScope';
