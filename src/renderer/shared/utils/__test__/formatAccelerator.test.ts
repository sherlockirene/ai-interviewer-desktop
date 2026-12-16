import { describe, expect, it } from 'vitest';
import { formatAcceleratorForDisplay } from '../formatAccelerator';

describe('formatAcceleratorForDisplay', () => {
  describe('macOS (darwin)', () => {
    const platform = 'darwin';

    it('converts Mod to ⌘', () => {
      expect(formatAcceleratorForDisplay('Mod+S', platform)).toEqual(['⌘', 'S']);
    });

    it('converts Shift to ⇧', () => {
      expect(formatAcceleratorForDisplay('Mod+Shift+S', platform)).toEqual(['⌘', '⇧', 'S']);
    });

    it('converts Ctrl to ⌃', () => {
      expect(formatAcceleratorForDisplay('Ctrl+Shift+R', platform)).toEqual(['⌃', '⇧', 'R']);
    });

    it('converts Alt to ⌥', () => {
      expect(formatAcceleratorForDisplay('Alt+X', platform)).toEqual(['⌥', 'X']);
    });

    it('preserves plain keys without modifiers', () => {
      expect(formatAcceleratorForDisplay('F5', platform)).toEqual(['F5']);
    });

    it('handles special keys (Enter, Comma)', () => {
      expect(formatAcceleratorForDisplay('Mod+Enter', platform)).toEqual(['⌘', '↵']);
      expect(formatAcceleratorForDisplay('Mod+,', platform)).toEqual(['⌘', ',']);
    });

    it('handles three modifiers', () => {
      expect(formatAcceleratorForDisplay('Mod+Shift+Alt+T', platform)).toEqual(['⌘', '⇧', '⌥', 'T']);
    });

    it('converts arrow keys to symbols', () => {
      expect(formatAcceleratorForDisplay('Mod+Left', platform)).toEqual(['⌘', '←']);
      expect(formatAcceleratorForDisplay('Mod+Right', platform)).toEqual(['⌘', '→']);
      expect(formatAcceleratorForDisplay('Mod+Up', platform)).toEqual(['⌘', '↑']);
      expect(formatAcceleratorForDisplay('Mod+Down', platform)).toEqual(['⌘', '↓']);
    });

    it('converts Space to ␣', () => {
      expect(formatAcceleratorForDisplay('Mod+Space', platform)).toEqual(['⌘', '␣']);
    });
  });

  describe('Windows (win32)', () => {
    const platform = 'win32';

    it('converts Mod to Ctrl', () => {
      expect(formatAcceleratorForDisplay('Mod+S', platform)).toEqual(['Ctrl', 'S']);
    });

    it('keeps Shift as text', () => {
      expect(formatAcceleratorForDisplay('Mod+Shift+S', platform)).toEqual(['Ctrl', 'Shift', 'S']);
    });

    it('keeps Alt as text', () => {
      expect(formatAcceleratorForDisplay('Alt+X', platform)).toEqual(['Alt', 'X']);
    });
  });

  describe('Linux', () => {
    const platform = 'linux';

    it('converts Mod to Ctrl', () => {
      expect(formatAcceleratorForDisplay('Mod+S', platform)).toEqual(['Ctrl', 'S']);
    });
  });
});
