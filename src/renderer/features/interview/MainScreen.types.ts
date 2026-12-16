import type { ReactNode } from 'react';
import type { useInterviewContextSessionController } from './hooks/useInterviewContextSessionController';
/*
 * Types for MainScreen container/view split.
 */
import type { useMainScreenContainerState } from './hooks/useMainScreenContainerState';

export type MainScreenContainerState = ReturnType<
  typeof useMainScreenContainerState
>;

export type InterviewContextController = ReturnType<
  typeof useInterviewContextSessionController
> & {
  /** Whether interview context feature is enabled in settings */
  interviewContextEnabled: boolean;
  /** Current session title */
  sessionTitle: string;
  /** Callback when session title changes */
  onSessionTitleChange: (title: string) => void;
  /** Callback to end the interview */
  onEndInterview: () => void;
};

export interface MainScreenViewProps {
  /** 中文：容器提供的账户展示插槽，视图不读取认证或保存凭据。 */
  accountEntry?: ReactNode;
  state: MainScreenContainerState;
  interviewContext: InterviewContextController;
}
