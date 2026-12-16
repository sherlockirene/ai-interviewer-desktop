// Probes selected Ollama model services without generating model output.
import { createCapabilityHealthMonitor } from 'renderer/application/domain/providers/capabilityHealthMonitor';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';
import { probeOllamaEmbedding } from 'renderer/application/runtime/factories/memoryDependencyProbe';
import { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { normalizeAiProviderId } from 'shared/ai/providerId';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import { reportCapabilitySelectionFailure } from './notificationRuntime';
import { publishOllamaStartupCatalog } from './ollamaStartupCatalog';

/** Checks selected Ollama models at startup and when their configuration changes. */
export function startCapabilityHealthRuntime(): () => void {
  const facade = new PreloadSettingsValidationFacade();
  const getTargets = () => {
    const settings = useSettingsStore.getState();
    const selected = (['ai', 'embedding'] as const).flatMap(domain => {
      const selection = settings.capabilitySelectionByDomain[domain];
      const binding =
        selection && settings.capabilityBindingsById[selection.bindingId];
      const model = selection?.modelId ?? binding?.modelId;
      const providerId = binding && normalizeAiProviderId(binding.providerId);
      const baseUrl =
        providerId &&
        (settings.providerConfigs[providerId]?.baseUrl ??
          resolveBuiltinAiProviderManifest(providerId)?.runtimeDefaults
            ?.baseUrl);
      if (
        !binding ||
        providerId !== 'ollama' ||
        binding.source !== 'byok' ||
        !binding.credentialId ||
        !binding.secretsProfileId ||
        !model ||
        !baseUrl
      )
        return [];
      return [
        {
          key: JSON.stringify([binding.bindingId, model, baseUrl]),
          domain,
          binding,
          model,
          baseUrl,
          selected: true,
        },
      ];
    });
    return selected;
  };
  const monitor = createCapabilityHealthMonitor({
    registry: capabilityHealthRegistry,
    getTargets,
    now: Date.now,
    probe: target => {
      const api = window.App?.byokSecrets;
      if (!api?.resolveAiRuntimeCredential)
        return Promise.resolve('unknown' as const);
      const credentialId = target.binding.credentialId;
      const secretsProfileId = target.binding.secretsProfileId;
      if (!credentialId || !secretsProfileId)
        return Promise.resolve('unknown' as const);
      const providerId = normalizeAiProviderId(target.binding.providerId);
      if (!providerId) return Promise.resolve('unknown' as const);
      return probeOllamaEmbedding(
        {
          model: target.model,
          baseUrl: target.baseUrl,
          credentialId,
          secretsProfileId,
          providerId,
          normalizeOllamaTags: providerId === 'ollama',
        },
        {
          credential: () =>
            api.resolveAiRuntimeCredential(
              providerId,
              credentialId,
              target.baseUrl,
              secretsProfileId
            ),
          list: async config => {
            const result = await facade.listProviderModels(providerId, {
              providerConfigs: { [providerId]: config },
            });
            if (providerId === 'ollama') publishOllamaStartupCatalog({ settings: useSettingsStore.getState(), binding: target.binding, model: target.model, baseUrl: target.baseUrl, result });
            return result;
          },
        }
      );
    },
    notify: (target, reason) => {
      if (!target.selected) return;
      reportCapabilitySelectionFailure({
        domain: target.domain,
        providerId: target.binding.providerId,
        serviceId: target.binding.serviceId,
        source: 'byok',
        reason:
          reason === 'model_missing'
            ? 'model_unavailable'
            : 'model_catalog_refresh_failed',
      });
    },
  });
  let running = false;
  let queued = false;
  let disposed = false;
  const targetSignature = () =>
    JSON.stringify(
      getTargets().map(target => [target.domain, target.key, target.selected])
    );
  let lastTargets = targetSignature();
  const check = () => {
    if (running) {
      queued = true;
      return;
    }
    running = true;
    void monitor.check().finally(() => {
      running = false;
      if (queued && !disposed) {
        queued = false;
        check();
      }
    });
  };
  const checkTargetsChanged = () => {
    const nextTargets = targetSignature();
    if (nextTargets === lastTargets) return;
    lastTargets = nextTargets;
    check();
  };
  check();
  const unsubscribe = useSettingsStore.subscribe((state, previous) => {
    if (
      state.capabilitySelectionByDomain !==
        previous.capabilitySelectionByDomain ||
      state.providerConfigs !== previous.providerConfigs ||
      state.capabilityFallbackEnabled !== previous.capabilityFallbackEnabled ||
      state.capabilityFallbackCloudAllowed !==
        previous.capabilityFallbackCloudAllowed ||
      state.availableProvidersByDomain !==
        previous.availableProvidersByDomain ||
      state.capabilityBindingsById !== previous.capabilityBindingsById
    )
      checkTargetsChanged();
  });
  const unsubscribeHealth =
    capabilityHealthRegistry.subscribe(checkTargetsChanged);
  return () => {
    disposed = true;
    unsubscribe();
    unsubscribeHealth();
    monitor.dispose();
  };
}
