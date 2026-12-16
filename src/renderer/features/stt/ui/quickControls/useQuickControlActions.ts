// QuickControls action-state hook.
import * as React from 'react';

import { toggleQuickControlsCollapsed } from './QuickControlsActions';

export const useQuickControlActions = (input?: {
  isCollapsed?: boolean;
  onCollapsedChange?: (value: boolean) => void;
}) => {
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const resolvedCollapsed = input?.isCollapsed ?? isCollapsed;

  const toggleCollapsed = () => {
    if (input?.onCollapsedChange) {
      input.onCollapsedChange(!resolvedCollapsed);
      return;
    }
    toggleQuickControlsCollapsed(setIsCollapsed);
  };

  return {
    isCollapsed: resolvedCollapsed,
    toggleCollapsed,
  };
};
