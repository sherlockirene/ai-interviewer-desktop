// interviewExtensionRegistry manages extension lifecycle and execution.
import type {
  ExtensionCapability,
  ExtensionContext,
  ExtensionExecutionInput,
  ExtensionExecutionResult,
} from '../../types/InterviewExtensionTypes';
import { createAnswerSnapshotExtension } from './answerSnapshotExtension';

/**
 * Central registry for pluggable interview extensions in the application layer.
 */
export class InterviewExtensionRegistry {
  private readonly capabilities = new Map<string, ExtensionCapability>();

  /**
   * Registers a capability by id, returning false on duplicate ids.
   */
  public register(capability: ExtensionCapability): boolean {
    if (this.capabilities.has(capability.id)) {
      return false;
    }
    this.capabilities.set(capability.id, capability);
    return true;
  }

  /**
   * Removes a capability by id, returning true if it existed.
   */
  public unregister(id: string): boolean {
    return this.capabilities.delete(id);
  }

  /**
   * Returns a snapshot list of registered capabilities.
   */
  public list(): ExtensionCapability[] {
    return Array.from(this.capabilities.values());
  }

  /**
   * Initializes all registered capabilities with the provided context.
   */
  public async initializeAll(context: ExtensionContext): Promise<void> {
    await Promise.all(
      this.list().map(capability => capability.initialize?.(context))
    );
  }

  /**
   * Disposes all registered capabilities.
   */
  public async disposeAll(): Promise<void> {
    await Promise.all(this.list().map(capability => capability.dispose?.()));
  }

  /**
   * Executes a capability by id and wraps the result.
   */
  public async execute<T = unknown>(
    id: string,
    input: ExtensionExecutionInput,
    context: ExtensionContext
  ): Promise<ExtensionExecutionResult<T>> {
    const capability = this.capabilities.get(id);
    if (!capability?.execute) {
      return { status: 'error', error: 'not_found' };
    }
    try {
      const value = (await capability.execute(input, context)) as T;
      return { status: 'ok', value };
    } catch (error) {
      void error;
      return { status: 'error', error: 'execution_failed' };
    }
  }
}

/**
 * Creates a registry seeded with default extension capabilities.
 */
export const createDefaultExtensionRegistry =
  (): InterviewExtensionRegistry => {
    const registry = new InterviewExtensionRegistry();
    registry.register(createAnswerSnapshotExtension());
    return registry;
  };
