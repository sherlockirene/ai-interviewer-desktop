import { validateShortcutAccelerator } from 'shared/shortcut/accelerator';
import type {
  ShortcutAction,
  ShortcutBinding,
  ShortcutConflict,
  ShortcutPlatform,
} from 'shared/shortcut/types';
import type { KnownShortcutEntry } from './knownConflicts';
import { KNOWN_APP_CONFLICTS, KNOWN_OS_CONFLICTS } from './knownConflicts';

export class ConflictDetector {
  private knownConflicts: KnownShortcutEntry[];

  constructor() {
    this.knownConflicts = [...KNOWN_OS_CONFLICTS, ...KNOWN_APP_CONFLICTS];
  }

  registerKnownConflicts(entries: KnownShortcutEntry[]): void {
    this.knownConflicts.push(...entries);
  }

  check(
    candidate: ShortcutBinding,
    existingBindings: ShortcutBinding[],
    actions: ShortcutAction[],
    platform: ShortcutPlatform
  ): ShortcutConflict[] {
    const conflicts: ShortcutConflict[] = [];

    // --- Validation errors ---
    if (candidate.enabled) {
      const validation = validateShortcutAccelerator(
        candidate.accelerator,
        candidate.scope
      );
      if (!validation.valid) {
        conflicts.push({
          level: 'error',
          source: 'validation',
          code: validation.code,
          message: validation.error ?? 'Invalid shortcut',
          affectedBindings: [candidate.id],
        });
      }
    }

    const action = actions.find(a => a.id === candidate.actionId);
    if (!action) {
      conflicts.push({
        level: 'error',
        source: 'validation',
        message: `Unknown actionId: ${candidate.actionId}`,
        affectedBindings: [candidate.id],
      });
      return conflicts;
    }

    if (!action.allowScopes.includes(candidate.scope)) {
      conflicts.push({
        level: 'error',
        source: 'validation',
        message: `Scope "${candidate.scope}" is not allowed for action "${candidate.actionId}"`,
        affectedBindings: [candidate.id],
      });
    }

    if (candidate.scope === 'global' && candidate.when) {
      conflicts.push({
        level: 'error',
        source: 'validation',
        message: 'Global shortcut cannot have a "when" condition',
        affectedBindings: [candidate.id],
      });
    }

    // --- L1 internal conflicts ---

    for (const existing of existingBindings) {
      if (!existing.enabled) continue;

      if (
        existing.scope === candidate.scope &&
        existing.accelerator === candidate.accelerator
      ) {
        conflicts.push({
          level: 'error',
          source: 'internal',
          message: `Duplicate binding: "${candidate.accelerator}" already used in scope "${candidate.scope}"`,
          affectedBindings: [existing.id, candidate.id],
        });
      } else if (
        existing.scope !== candidate.scope &&
        existing.accelerator === candidate.accelerator
      ) {
        conflicts.push({
          level: 'info',
          source: 'internal',
          message: `Same accelerator "${candidate.accelerator}" used across different scopes`,
          affectedBindings: [existing.id, candidate.id],
        });
      }
    }

    const sameActionBindings = existingBindings.filter(
      b =>
        b.enabled && b.actionId === candidate.actionId && b.id !== candidate.id
    );
    if (sameActionBindings.length > 0) {
      conflicts.push({
        level: 'info',
        source: 'internal',
        message: `Action "${candidate.actionId}" has multiple bindings`,
        affectedBindings: [candidate.id, ...sameActionBindings.map(b => b.id)],
      });
    }

    // --- L3 known conflicts ---

    for (const known of this.knownConflicts) {
      if (known.accelerator === candidate.accelerator) {
        const platformMatch =
          known.platforms.includes('all') || known.platforms.includes(platform);
        if (platformMatch) {
          conflicts.push({
            level: 'warning',
            source: known.source,
            message: `Known conflict: "${candidate.accelerator}" is used by ${known.app} (${known.description})`,
            affectedBindings: [candidate.id],
          });
        }
      }
    }

    return conflicts;
  }

  checkAll(
    bindings: ShortcutBinding[],
    actions: ShortcutAction[],
    platform: ShortcutPlatform
  ): ShortcutConflict[] {
    const allConflicts: ShortcutConflict[] = [];
    const dedupKeys = new Set<string>();

    for (let i = 0; i < bindings.length; i++) {
      const conflicts = this.check(
        bindings[i],
        bindings.slice(i + 1),
        actions,
        platform
      );
      for (const conflict of conflicts) {
        const key = `${conflict.message}|${conflict.source}|${conflict.level}`;
        if (dedupKeys.has(key)) continue;
        dedupKeys.add(key);
        allConflicts.push(conflict);
      }
    }

    return allConflicts;
  }
}
