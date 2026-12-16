// MainScreen status wiring helpers for derived view-level states.

import { shouldShowMainHeader } from './mainModalRouting';
import type { MainScreenState } from '../../hooks/main/useMainScreenState';

export const buildMainStatusWiring = (input: {
  text: {
    title: string;
    description: string;
  };
  viewState: MainScreenState['viewState'];
}) => {
  const shouldShowHeaderBar = shouldShowMainHeader({
    title: input.text.title,
    description: input.text.description,
  });
  const isInterviewBusy =
    input.viewState.stt.status === 'listening' ||
    input.viewState.ai.status === 'requesting' ||
    input.viewState.ai.status === 'streaming';

  return {
    shouldShowHeaderBar,
    isInterviewBusy,
  };
};
