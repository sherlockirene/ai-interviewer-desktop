// mainQuickControls builds QuickControls callback handlers for Main screen.
import type { MainScreenState } from 'renderer/features/interview/hooks/main/useMainScreenState';
import {
  throttledSetOpacity,
  setIpcFn,
} from 'renderer/shared/utils/throttledSetOpacity';

type MainQuickControlHandlersInput = {
  app: MainScreenState['app'];
  alwaysOnTop: boolean;
  setOverlayOpacity: (value: number) => void;
  toggleAlwaysOnTop: () => void;
  handleUserAction: MainScreenState['handleUserAction'];
  isSttListening: boolean;
};

export const buildMainQuickControlHandlers = (
  input: MainQuickControlHandlersInput
) => {
  const {
    app,
    alwaysOnTop,
    setOverlayOpacity,
    toggleAlwaysOnTop,
    handleUserAction,
    isSttListening,
  } = input;

  return {
    onOpacityChange: (value: number) => {
      setOverlayOpacity(value);
      if (app?.window?.setOpacity) setIpcFn(app.window.setOpacity);
      throttledSetOpacity(value);
    },
    onToggleAlwaysOnTop: () => {
      const nextValue = !alwaysOnTop;
      toggleAlwaysOnTop();
      void app?.window?.setAlwaysOnTop?.(nextValue);
    },
    onToggleStt: () => {
      handleUserAction({
        type: isSttListening ? 'STT_STOP' : 'STT_START',
      });
    },
  };
};
