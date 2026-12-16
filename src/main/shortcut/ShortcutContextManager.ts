// Manages shortcut context state received from renderer and evaluates when expressions.
import type { ShortcutContext } from 'shared/shortcut/types';
import { DEFAULT_SHORTCUT_CONTEXT } from 'shared/shortcut/types';
import { evaluateWhen } from './WhenEvaluator';

export class ShortcutContextManager {
  private context: ShortcutContext = { ...DEFAULT_SHORTCUT_CONTEXT };

  updateContext(partial: Partial<ShortcutContext>): void {
    Object.assign(this.context, partial);
  }

  getContext(): ShortcutContext {
    return { ...this.context };
  }

  evaluateWhen(expression: string | undefined): { matched: boolean; error?: string } {
    return evaluateWhen(expression, this.context);
  }
}
