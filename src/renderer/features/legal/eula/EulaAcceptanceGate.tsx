import { type PropsWithChildren, useEffect, useState } from 'react';

import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { EulaAcceptanceDialog } from './EulaAcceptanceDialog';
import { EULA_VERSION } from './eulaAcceptance';

/** 中文：在持久化完成前不判断同意状态，避免旧设置尚未读取时错误放行。 */
export function EulaAcceptanceGate({ children }: PropsWithChildren) {
  const acceptedVersion = useSettingsStore(state => state.acceptedEulaVersion);
  const [hasHydrated, setHasHydrated] = useState(() =>
    useSettingsStore.persist.hasHydrated()
  );

  useEffect(() => {
    if (useSettingsStore.persist.hasHydrated()) {
      setHasHydrated(true);
      return;
    }
    return useSettingsStore.persist.onFinishHydration(() => {
      setHasHydrated(true);
    });
  }, []);

  if (!hasHydrated) return null;
  if (acceptedVersion === EULA_VERSION) return children;

  return (
    <EulaAcceptanceDialog
      onAccept={() =>
        useSettingsStore.getState().setAcceptedEulaVersion(EULA_VERSION)
      }
      onDecline={() => window.App?.window?.close()}
    />
  );
}
