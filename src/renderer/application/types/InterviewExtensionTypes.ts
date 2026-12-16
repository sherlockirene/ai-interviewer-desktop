// Types for pluggable application-layer extensions.
import type { InterviewViewState } from './InterviewApplicationTypes';

/**
 * Defines the input contract for extension execution.
 */
export type ExtensionExecutionInput = {
  intent: string;
  payload?: unknown;
};

/**
 * Result envelope for extension execution responses.
 */
export type ExtensionExecutionResult<T = unknown> =
  | { status: 'ok'; value: T }
  | { status: 'error'; error: 'not_found' | 'execution_failed' };

/**
 * Read-only context surfaced to extension capabilities.
 */
export type ExtensionContext = {
  getViewState: () => InterviewViewState;
};

/**
 * Pluggable application-layer capability contract.
 */
export type ExtensionCapability = {
  id: string;
  displayName: string;
  initialize?: (context: ExtensionContext) => Promise<void> | void;
  execute?: (
    input: ExtensionExecutionInput,
    context: ExtensionContext
  ) => Promise<unknown> | unknown;
  dispose?: () => Promise<void> | void;
};
