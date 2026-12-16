import { describe, expect, it } from 'vitest';
import { createVadProviderRegistry } from '../registry/vadProviderRegistry';

describe('createVadProviderRegistry', () => {
  it('returns configured providers by engine id', () => {
    const energy = { id: 'energy', analyze: async () => null as never };
    const silero = { id: 'silero', analyze: async () => null as never };

    const registry = createVadProviderRegistry({ energy, silero });

    expect(registry.get('energy')).toBe(energy);
    expect(registry.get('silero')).toBe(silero);
  });

  it('returns null for missing providers', () => {
    const registry = createVadProviderRegistry({});

    expect(registry.get('energy')).toBeNull();
    expect(registry.get('silero')).toBeNull();
  });
});
