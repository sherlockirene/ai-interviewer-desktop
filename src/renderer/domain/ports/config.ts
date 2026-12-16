import type { MemoryConfig } from './memory';

export interface ConfigPort {
  getRequestTimeoutMs(): {
    firstToken?: number;
    total: number;
  };
  getMemoryConfig(): MemoryConfig;
  getInterviewContext(): { enabled: boolean; promptContext?: string };
  getMaxConcurrentRequests(): number;
}
