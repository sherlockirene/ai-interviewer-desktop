// Subscribes MainScreen to preload update state changes.
import { useEffect, useState } from 'react';

import type { UpdateState } from 'shared/update/types';

export const useAppUpdateState = (): UpdateState => {
  const [state, setState] = useState<UpdateState>({ status: 'idle' });

  useEffect(() => {
    const updateApi =
      typeof window === 'undefined' ? undefined : window.App?.update;
    if (!updateApi) {
      return;
    }
    let active = true;
    let hasRealtimeUpdate = false;
    const unsubscribe =
      updateApi.onStateChange?.(nextState => {
        if (!active) {
          return;
        }
        hasRealtimeUpdate = true;
        setState(nextState ?? { status: 'idle' });
      }) ?? (() => undefined);
    void updateApi.getState().then(nextState => {
      if (!active || hasRealtimeUpdate) {
        return;
      }
      setState(nextState ?? { status: 'idle' });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return state;
};
