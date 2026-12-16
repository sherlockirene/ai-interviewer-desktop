import { type ReactNode, useEffect, useState } from 'react';
import { LocalModelsShell } from 'renderer/features/localModels/LocalModelsShell.container';

import { startAiSettlementRuntime } from 'renderer/application/runtime/bootstrap/aiSettlementRuntime';
import { startCapabilityHealthRuntime } from 'renderer/application/runtime/bootstrap/capabilityHealthRuntime';
import { runStartupModelCatalogSync } from 'renderer/application/runtime/bootstrap/modelCatalogStartup';
import { getAuthRuntime } from 'renderer/application/runtime/bootstrap/authRuntime';
import { initializeCapabilityCredentialRuntime } from 'renderer/application/runtime/bootstrap/capabilityCredentialBindingRuntime';
import { startKnowledgeSourceMigration } from 'renderer/application/runtime/bootstrap/knowledgeSourceMigrationRuntime';
import { startModelCapabilityRuntime } from 'renderer/application/runtime/bootstrap/modelCapabilityRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { EulaAcceptanceGate } from 'renderer/features/legal/eula/EulaAcceptanceGate';
import { useResolutionScale } from 'renderer/shared/hooks/useResolutionScale';
import { ErrorBoundary } from 'renderer/shared/ui/ErrorBoundary/ErrorBoundary';

import { AppProviders } from './AppProviders';
import { WindowsApplicationFrame } from './WindowsApplicationFrame';
import { AppRoutes } from './routes';

/** 中文：仅允许宿主替换路由适配器；应用运行时与正式页面外壳保持同源。 */
export interface AppRootProps {
  /** 中文：Storybook 使用内存路由，其余运行时准备仍由正式根组件负责。 */
  routes?: ReactNode;
}

export function AppRoot({ routes = <AppRoutes /> }: AppRootProps) {
  useResolutionScale();
  return (
    <AppProviders>
      <EulaAcceptanceGate>
        <ApplicationRuntime routes={routes} />
      </EulaAcceptanceGate>
    </AppProviders>
  );
}

/** 中文：只有用户接受当前许可协议后，才启动账户、凭据和模型能力运行时。 */
function ApplicationRuntime({ routes }: { routes: ReactNode }) {
  const isWindowsRuntime =
    typeof window !== 'undefined' && window.App?.runtime?.platform === 'win32';
  const [credentialRuntimeReady, setCredentialRuntimeReady] = useState(false);

  useEffect(() => startKnowledgeSourceMigration(), []);

  useEffect(() => {
    const authRuntime = getAuthRuntime();
    const stopAiSettlementRuntime = startAiSettlementRuntime(
      authRuntime.service
    );
    return () => {
      stopAiSettlementRuntime();
    };
  }, []);

  useEffect(() => {
    void initializeCapabilityCredentialRuntime().then(
      () => setCredentialRuntimeReady(true),
      () => setCredentialRuntimeReady(true)
    );
  }, []);

  useEffect(() => {
    if (credentialRuntimeReady) return startModelCapabilityRuntime();
  }, [credentialRuntimeReady]);

  useEffect(() => {
    if (credentialRuntimeReady) return startCapabilityHealthRuntime();
  }, [credentialRuntimeReady]);

  useEffect(() => {
    if (credentialRuntimeReady) void runStartupModelCatalogSync().catch(() => undefined);
  }, [credentialRuntimeReady]);

  return (
    <ErrorBoundary notificationCenter={getNotificationRuntime().center}>
      <LocalModelsShell>
        {isWindowsRuntime ? (
          <WindowsApplicationFrame>
            {credentialRuntimeReady ? routes : null}
          </WindowsApplicationFrame>
        ) : credentialRuntimeReady ? (
          routes
        ) : null}
      </LocalModelsShell>
    </ErrorBoundary>
  );
}
