import { describe, expect, it } from 'vitest';
import { ShortcutResolver } from '../ShortcutResolver';

describe('ShortcutResolver', () => {
  const resolver = new ShortcutResolver('darwin');

  describe('resolve', () => {
    it('resolves Mod to Cmd on darwin', () => {
      const result = resolver.resolve('Mod+Shift+O');
      expect(result.accelerator).toBe('Cmd+Shift+O');
      expect(result.key).toBe('O');
      expect(result.modifiers).toEqual(['Cmd', 'Shift']);
    });

    it('resolves Mod to Ctrl on win32', () => {
      const winResolver = new ShortcutResolver('win32');
      const result = winResolver.resolve('Mod+Enter');
      expect(result.accelerator).toBe('Ctrl+Enter');
    });

    it('resolves Mod to Ctrl on linux', () => {
      const linuxResolver = new ShortcutResolver('linux');
      const result = linuxResolver.resolve('Mod+Enter');
      expect(result.accelerator).toBe('Ctrl+Enter');
    });

    it('preserves explicit Cmd and Ctrl modifiers', () => {
      const result = resolver.resolve('Cmd+Ctrl+K');
      expect(result.accelerator).toBe('Cmd+Ctrl+K');
    });

    it('normalizes modifier ordering', () => {
      const result = resolver.resolve('Shift+Mod+K');
      expect(result.accelerator).toBe('Cmd+Shift+K');
    });

    it('handles single-key accelerator (no modifiers)', () => {
      const result = resolver.resolve('Escape');
      expect(result.accelerator).toBe('Escape');
      expect(result.key).toBe('Escape');
      expect(result.modifiers).toEqual([]);
    });

    it('maps all platform to Cmd', () => {
      const allResolver = new ShortcutResolver('all');
      const result = allResolver.resolve('Mod+K');
      expect(result.accelerator).toBe('Cmd+K');
    });
  });

  describe('parse', () => {
    it('parses a simple accelerator', () => {
      const parsed = resolver.parse('Mod+Shift+O');
      expect(parsed.key).toBe('O');
      expect(parsed.modifiers).toContain('Mod');
      expect(parsed.modifiers).toContain('Shift');
      expect(parsed.raw).toBe('Mod+Shift+O');
    });

    it('parses single key with no modifiers', () => {
      const parsed = resolver.parse('Enter');
      expect(parsed.key).toBe('Enter');
      expect(parsed.modifiers).toEqual([]);
    });

    it('parses accelerator with Alt modifier', () => {
      const parsed = resolver.parse('Alt+S');
      expect(parsed.key).toBe('S');
      expect(parsed.modifiers).toEqual(['Alt']);
    });
  });

  describe('validate', () => {
    it.each(['Shift+！', 'Shift+1', 'Alt+A', 'Process', 'Cmd+Cmd+K'])('rejects unsafe recording %s', accelerator => {
      expect(resolver.validate(accelerator).valid).toBe(false);
    });
    it('accepts valid accelerators', () => {
      expect(resolver.validate('Mod+Shift+O').valid).toBe(true);
      expect(resolver.validate('Mod+Enter').valid).toBe(true);
      expect(resolver.validate('Escape').valid).toBe(true);
    });

    it('rejects empty string', () => {
      const result = resolver.validate('');
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('rejects invalid modifier', () => {
      const result = resolver.validate('Fn+O');
      expect(result.valid).toBe(false);
    });

    it('rejects too many modifiers', () => {
      const result = resolver.validate('Cmd+Ctrl+Alt+Shift+Meta+K');
      expect(result.valid).toBe(false);
    });

    it('rejects when first segment is not a valid modifier', () => {
      const result = resolver.validate('A+B');
      expect(result.valid).toBe(false);
    });

    it('rejects leading plus with empty modifier', () => {
      const result = resolver.validate('+K');
      expect(result.valid).toBe(false);
    });

    it('rejects modifier as key', () => {
      const result = resolver.validate('Mod+Shift');
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});
