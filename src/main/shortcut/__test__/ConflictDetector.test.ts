import { describe, expect, it } from 'vitest';
import type { ShortcutAction, ShortcutBinding } from 'shared/shortcut/types';
import { ConflictDetector } from '../ConflictDetector';
import type { KnownShortcutEntry } from '../knownConflicts';

const sampleActions: ShortcutAction[] = [
  {
    id: 'ai.send', label: 'Send', description: 'Send to AI',
    category: 'ai', target: 'renderer', allowScopes: ['local'], defaultBindings: [],
  },
  {
    id: 'window.toggleVisibility', label: 'Toggle', description: 'Show/hide',
    category: 'window', target: 'main', allowScopes: ['global'], defaultBindings: [],
  },
  {
    id: 'capture.screenshot', label: 'Screenshot', description: 'Take screenshot',
    category: 'capture', target: 'main', allowScopes: ['global', 'local'], defaultBindings: [],
  },
  {
    id: 'stt.toggleRecording', label: 'STT', description: 'Toggle recording',
    category: 'stt', target: 'main', allowScopes: ['global', 'local'], defaultBindings: [],
  },
];

describe('ConflictDetector', () => {
  describe('check', () => {
    it('returns no conflicts for a valid binding', () => {
      const detector = new ConflictDetector();
      const binding: ShortcutBinding = {
        id: 'b1',
        actionId: 'window.toggleVisibility',
        accelerator: 'Cmd+Shift+O',
        scope: 'global',
        enabled: true,
        platform: 'darwin',
        source: 'user',
      };
      const conflicts = detector.check(binding, [], sampleActions, 'darwin');
      expect(conflicts).toHaveLength(0);
    });

    it('returns error for same-scope-same-combo conflict', () => {
      const detector = new ConflictDetector();
      const candidate: ShortcutBinding = {
        id: 'b2',
        actionId: 'ai.send',
        accelerator: 'Cmd+Enter',
        scope: 'local',
        enabled: true,
        platform: 'all',
        source: 'user',
      };
      const existing: ShortcutBinding = {
        id: 'b1',
        actionId: 'capture.screenshot',
        accelerator: 'Cmd+Enter',
        scope: 'local',
        enabled: true,
        platform: 'all',
        source: 'default',
      };
      const conflicts = detector.check(candidate, [existing], sampleActions, 'darwin');
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].level).toBe('error');
      expect(conflicts[0].source).toBe('internal');
      expect(conflicts[0].affectedBindings).toContain('b1');
      expect(conflicts[0].affectedBindings).toContain('b2');
    });

    it('returns info for different-scope-same-combo (allowed but noted)', () => {
      const detector = new ConflictDetector();
      const candidate: ShortcutBinding = {
        id: 'b2',
        actionId: 'capture.screenshot',
        accelerator: 'Cmd+Option+N',
        scope: 'global',
        enabled: true,
        platform: 'all',
        source: 'user',
      };
      const existing: ShortcutBinding = {
        id: 'b1',
        actionId: 'ai.send',
        accelerator: 'Cmd+Option+N',
        scope: 'local',
        enabled: true,
        platform: 'all',
        source: 'default',
      };
      const conflicts = detector.check(candidate, [existing], sampleActions, 'darwin');
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].level).toBe('info');
      expect(conflicts[0].source).toBe('internal');
    });

    it('returns validation error when scope is not in allowScopes', () => {
      const detector = new ConflictDetector();
      const binding: ShortcutBinding = {
        id: 'b1',
        actionId: 'ai.send',
        accelerator: 'Cmd+Shift+O',
        scope: 'global',
        enabled: true,
        platform: 'all',
        source: 'user',
      };
      const conflicts = detector.check(binding, [], sampleActions, 'darwin');
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].level).toBe('error');
      expect(conflicts[0].source).toBe('validation');
      expect(conflicts[0].message).toContain('not allowed');
    });

    it('returns validation error for global shortcut with when condition', () => {
      const detector = new ConflictDetector();
      const binding: ShortcutBinding = {
        id: 'b1',
        actionId: 'window.toggleVisibility',
        accelerator: 'Cmd+Shift+O',
        scope: 'global',
        enabled: true,
        when: "focusedArea == 'chatInput'",
        platform: 'all',
        source: 'user',
      };
      const conflicts = detector.check(binding, [], sampleActions, 'darwin');
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].level).toBe('error');
      expect(conflicts[0].source).toBe('validation');
      expect(conflicts[0].message).toContain('when');
    });

    it('returns validation error for unknown actionId', () => {
      const detector = new ConflictDetector();
      const binding: ShortcutBinding = {
        id: 'b1',
        actionId: 'unknown.action' as any,
        accelerator: 'Cmd+Shift+O',
        scope: 'global',
        enabled: true,
        platform: 'all',
        source: 'user',
      };
      const conflicts = detector.check(binding, [], sampleActions, 'darwin');
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].level).toBe('error');
      expect(conflicts[0].source).toBe('validation');
      expect(conflicts[0].message).toContain('Unknown actionId');
    });

    it('warns about macOS Spotlight conflict (source: os)', () => {
      const detector = new ConflictDetector();
      const binding: ShortcutBinding = {
        id: 'b1',
        actionId: 'capture.screenshot',
        accelerator: 'Cmd+Space',
        scope: 'global',
        enabled: true,
        platform: 'darwin',
        source: 'user',
      };
      const conflicts = detector.check(binding, [], sampleActions, 'darwin');
      const osConflict = conflicts.find((c) => c.source === 'os');
      expect(osConflict).toBeDefined();
      expect(osConflict!.level).toBe('warning');
      expect(osConflict!.message).toContain('Spotlight');
    });

    it('warns about Zoom Alt+A conflict (source: known-app)', () => {
      const detector = new ConflictDetector();
      const binding: ShortcutBinding = {
        id: 'b1',
        actionId: 'capture.screenshot',
        accelerator: 'Alt+A',
        scope: 'local',
        enabled: true,
        platform: 'all',
        source: 'user',
      };
      const conflicts = detector.check(binding, [], sampleActions, 'all');
      const appConflict = conflicts.find((c) => c.source === 'known-app');
      expect(appConflict).toBeDefined();
      expect(appConflict!.level).toBe('warning');
      expect(appConflict!.message).toContain('Zoom');
    });

    it('detects custom known conflicts registered via registerKnownConflicts', () => {
      const detector = new ConflictDetector();
      detector.registerKnownConflicts([
        {
          accelerator: 'Ctrl+Shift+F',
          platforms: ['all'],
          description: 'Custom Search',
          app: 'CustomApp',
          source: 'known-app',
        },
      ]);
      const binding: ShortcutBinding = {
        id: 'b1',
        actionId: 'capture.screenshot',
        accelerator: 'Ctrl+Shift+F',
        scope: 'local',
        enabled: true,
        platform: 'linux',
        source: 'user',
      };
      const conflicts = detector.check(binding, [], sampleActions, 'linux');
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].level).toBe('warning');
      expect(conflicts[0].source).toBe('known-app');
      expect(conflicts[0].message).toContain('CustomApp');
    });

    it('returns info when same action has multiple distinct-accelerator bindings', () => {
      const detector = new ConflictDetector();
      const candidate: ShortcutBinding = {
        id: 'b2',
        actionId: 'ai.send',
        accelerator: 'Ctrl+Enter',
        scope: 'local',
        enabled: true,
        platform: 'all',
        source: 'user',
      };
      const existing: ShortcutBinding = {
        id: 'b1',
        actionId: 'ai.send',
        accelerator: 'Cmd+Enter',
        scope: 'local',
        enabled: true,
        platform: 'all',
        source: 'default',
      };
      const conflicts = detector.check(candidate, [existing], sampleActions, 'darwin');
      const infoConflict = conflicts.find(
        (c) => c.level === 'info' && c.source === 'internal',
      );
      expect(infoConflict).toBeDefined();
      expect(infoConflict!.message).toContain('multiple bindings');
    });
  });

  describe('checkAll', () => {
    it('detects duplicate binding across all bindings', () => {
      const detector = new ConflictDetector();
      const bindings: ShortcutBinding[] = [
        {
          id: 'b1',
          actionId: 'ai.send',
          accelerator: 'Cmd+Enter',
          scope: 'local',
          enabled: true,
          platform: 'all',
          source: 'default',
        },
        {
          id: 'b2',
          actionId: 'ai.send',
          accelerator: 'Cmd+Enter',
          scope: 'local',
          enabled: true,
          platform: 'all',
          source: 'user',
        },
        {
          id: 'b3',
          actionId: 'window.toggleVisibility',
          accelerator: 'Cmd+Shift+O',
          scope: 'global',
          enabled: true,
          platform: 'all',
          source: 'default',
        },
      ];
      const conflicts = detector.checkAll(bindings, sampleActions, 'darwin');
      const internalError = conflicts.find(
        (c) => c.source === 'internal' && c.level === 'error',
      );
      expect(internalError).toBeDefined();
      expect(internalError!.message).toContain('Duplicate binding');
    });
  });
});
