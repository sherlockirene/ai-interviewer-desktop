import type { AiCapabilityAvailabilitySnapshot } from 'shared/ai/capabilityAvailability';

/** 中文：读取 Preload 提供的可执行能力快照；Renderer 不接触任何 Registry 实例。 */
export const getRuntimeCapabilityAvailabilitySnapshot =
  (): AiCapabilityAvailabilitySnapshot | undefined => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    return (
      window as typeof window & {
        App?: {
          capabilities?: {
            getSnapshot?: () => AiCapabilityAvailabilitySnapshot;
          };
        };
      }
    ).App?.capabilities?.getSnapshot?.();
  };
