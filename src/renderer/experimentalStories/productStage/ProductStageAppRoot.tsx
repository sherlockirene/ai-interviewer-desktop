// 中文：营销演示复用正式页面所需的基础 Provider，不启动桌面后台服务。
import type { PropsWithChildren } from 'react';
import { AppProviders } from 'renderer/app/AppProviders';
import { EulaAcceptanceGate } from 'renderer/features/legal/eula/EulaAcceptanceGate';
import { useResolutionScale } from 'renderer/shared/hooks/useResolutionScale';

/** 中文：保留正式主题、语言和许可状态，省去演示不需要的桌面运行时。 */
export function ProductStageAppRoot({ children }: PropsWithChildren) {
  useResolutionScale();
  return (
    <AppProviders>
      <EulaAcceptanceGate>{children}</EulaAcceptanceGate>
    </AppProviders>
  );
}
