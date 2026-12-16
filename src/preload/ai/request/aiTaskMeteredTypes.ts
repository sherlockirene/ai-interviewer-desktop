import type { UsageReserveContext } from '../usage/aiUsageReserve';
import type { ActiveRequestContext } from './aiRequestContext';
import type { AiTaskExecutionRoute } from './aiTaskExecutionRoute';

export type AiTaskMeteredState = {
  reserveContext: UsageReserveContext | null;
  activeRequestContext: ActiveRequestContext | null;
  runtimeProviderConfig: AiTaskExecutionRoute['runtimeProviderConfig'];
  requestUrl: string;
  requestModel: string;
};
