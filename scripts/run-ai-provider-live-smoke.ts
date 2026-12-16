import { resolveProviderRegistryItem } from 'preload/ai/core/providerRegistry';
import {
  parseLiveProviderIds,
  resolveLiveProviderConfig,
  runAiProviderLiveSmoke,
} from 'lib/ai/liveSmoke/aiProviderLiveSmoke';

const main = async (): Promise<void> => {
  const providerIds = parseLiveProviderIds(process.env.AI_LIVE_PROVIDERS ?? '');
  const report = await runAiProviderLiveSmoke({
    providerIds,
    resolveConfig: providerId =>
      resolveLiveProviderConfig(providerId, process.env),
    createProvider: (config, signalProvider) =>
      resolveProviderRegistryItem(config.providerId).createRuntimeProvider(
        config,
        signalProvider
      ),
  });

  if (report.exitCode === 2) {
    console.error(
      '未发起网络请求。请通过 AI_LIVE_PROVIDERS 显式选择 Provider，并设置对应的 AI_LIVE_<PROVIDER>_MODEL/API_KEY/BASE_URL。'
    );
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
  process.exitCode = report.exitCode;
};

void main();
