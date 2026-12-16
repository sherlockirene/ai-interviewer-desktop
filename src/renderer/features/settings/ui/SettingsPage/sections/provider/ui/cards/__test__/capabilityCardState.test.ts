import { describe, expect, it } from 'vitest';

import { resolveCapabilityCardState } from '../capabilityCardState';

describe('resolveCapabilityCardState', () => {
  it('allows selection attempts to report missing models and retains inline guidance', () => {
    const selected = resolveCapabilityCardState({
      domain: 'embedding',
      source: 'byok',
      sourceCapabilities: { byok: true, server: false },
      byokKeySummaries: [],
      modelOptions: ['text-embedding-3-small'],
      selectedModel: '',
      isSelected: true,
      errorCode: null,
    });
    const unselected = resolveCapabilityCardState({
      domain: 'embedding',
      source: 'byok',
      sourceCapabilities: { byok: true, server: false },
      byokKeySummaries: [],
      modelOptions: ['text-embedding-3-small'],
      selectedModel: '',
      isSelected: false,
      errorCode: null,
    });

    expect(selected.showModelRequiredHint).toBe(true);
    expect(unselected.showModelRequiredHint).toBe(true);
  });

  it('allows embedding selection when the card has a selected catalog model', () => {
    const state = resolveCapabilityCardState({
      domain: 'embedding',
      source: 'server',
      sourceCapabilities: { byok: true, server: true },
      byokKeySummaries: [],
      modelOptions: ['text-embedding-v4'],
      selectedModel: 'text-embedding-v4',
      isSelected: false,
      errorCode: null,
    });

    expect(state.showModelRequiredHint).toBe(false);
  });

  it('keeps remove hidden when provider has no byok keys', () => {
    const state = resolveCapabilityCardState({
      domain: 'ai',
      source: 'server',
      sourceCapabilities: { byok: true, server: true },
      byokKeySummaries: [],
      modelOptions: [],
      selectedModel: '',
      isSelected: false,
      errorCode: null,
    });

    expect(state.removePolicy.showRemove).toBe(false);
  });
});
