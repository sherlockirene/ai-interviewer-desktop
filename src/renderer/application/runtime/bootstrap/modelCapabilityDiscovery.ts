// 中文：按精确模型身份去重后台发现；不负责网络协议和模型路由。
import type { AuthModelCapability } from 'shared/auth/types';

export interface ModelCapabilityTarget {
  providerId: string;
  source: 'byok';
  modelId: string;
  secretsProfileId: string;
  credentialId: string;
  baseUrl: string;
}
export interface ModelCapabilityDiscoveryState {
  key: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
}
export interface ModelCapabilityDiscoveryDependencies {
  getTarget: () => ModelCapabilityTarget | null;
  getCapability: (
    target: ModelCapabilityTarget
  ) => AuthModelCapability | undefined;
  discover: (
    target: ModelCapabilityTarget
  ) => Promise<AuthModelCapability | undefined>;
  apply: (
    target: ModelCapabilityTarget,
    capability: AuthModelCapability
  ) => void;
  invalidate: (target: ModelCapabilityTarget) => void;
  onState: (state: ModelCapabilityDiscoveryState) => void;
  timeoutMs?: number;
}

/** 中文：查询身份含地址与凭据，状态不含密钥。 */
export const modelCapabilityTargetKey = (
  target: ModelCapabilityTarget
): string =>
  JSON.stringify([
    target.providerId,
    target.source,
    target.secretsProfileId,
    target.credentialId,
    target.baseUrl,
    target.modelId,
  ]);

/** 中文：创建可显式重试与释放的发现生命周期。 */
export const createModelCapabilityDiscovery = (
  input: ModelCapabilityDiscoveryDependencies
) => {
  const pending = new Map<string, Promise<void>>();
  const attempted = new Map<string, ModelCapabilityDiscoveryState['status']>();
  const generations = new Map<string, number>();
  const addresses = new Map<string, string>();
  let disposed = false;
  const current = (key: string) => {
    const selected = input.getTarget();
    return !disposed && selected && modelCapabilityTargetKey(selected) === key;
  };
  return {
    refresh: (force = false): Promise<void> => {
      const target = input.getTarget();
      if (disposed || !target) return Promise.resolve();
      const key = modelCapabilityTargetKey(target);
      const credentialKey = JSON.stringify([
        target.providerId,
        target.secretsProfileId,
        target.credentialId,
      ]);
      const previousAddress = addresses.get(credentialKey);
      addresses.set(credentialKey, target.baseUrl);
      if (previousAddress !== undefined && previousAddress !== target.baseUrl) {
        input.invalidate(target);
        attempted.delete(key);
      }
      const inFlight = pending.get(key);
      if (!force && inFlight) return inFlight;
      const capability = input.getCapability(target);
      const complete =
        capability?.inputModalities !== undefined &&
        capability.reasoning?.supported !== undefined;
      if (!force && (complete || attempted.has(key))) {
        input.onState({ key, status: attempted.get(key) ?? 'ready' });
        return Promise.resolve();
      }
      input.onState({ key, status: 'loading' });
      const generation = (generations.get(key) ?? 0) + 1;
      generations.set(key, generation);
      const acceptsResult = () =>
        current(key) && generations.get(key) === generation;
      let timer: ReturnType<typeof setTimeout>;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('capability_discovery_timeout')),
          input.timeoutMs ?? 12000
        );
      });
      const task = Promise.race([input.discover(target), timeout])
        .then(capability => {
          if (!acceptsResult()) return;
          if (capability) input.apply(target, capability);
          attempted.set(key, 'ready');
          input.onState({ key, status: 'ready' });
        })
        .catch(() => {
          if (!acceptsResult()) return;
          attempted.set(key, 'error');
          input.onState({ key, status: 'error' });
        })
        .finally(() => {
          clearTimeout(timer);
          if (generations.get(key) === generation) pending.delete(key);
        });
      pending.set(key, task);
      return task;
    },
    dispose: (): void => {
      disposed = true;
    },
  };
};
