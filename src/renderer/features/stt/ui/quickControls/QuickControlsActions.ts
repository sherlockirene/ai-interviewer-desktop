// Action helpers for QuickControls interactions.

export const toggleQuickControlsCollapsed = (
  setIsCollapsed: (updater: (value: boolean) => boolean) => void
): void => {
  setIsCollapsed(value => !value);
};
