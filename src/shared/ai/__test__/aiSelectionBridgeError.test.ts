// AI selection errors must retain their phase across the Electron bridge.
import { describe, expect, it } from 'vitest';

import {
  decodeAiSelectionBridgeError,
  encodeAiSelectionBridgeError,
} from '../aiSelectionBridgeError';

describe('aiSelectionBridgeError', () => {
  it('round-trips a selection error through its bridge-safe code', () => {
    const encoded = encodeAiSelectionBridgeError({
      code: 'provider_not_configured',
      reason: 'available_providers_empty',
    });

    expect(encoded).toEqual({
      code: 'ai_selection:provider_not_configured',
      reason: 'available_providers_empty',
    });
    expect(decodeAiSelectionBridgeError(encoded)).toEqual({
      code: 'provider_not_configured',
      reason: 'available_providers_empty',
      phase: 'selection',
    });
  });

  it('leaves non-selection errors unchanged', () => {
    const error = { code: 'provider_not_configured', phase: 'provider_call' };

    expect(decodeAiSelectionBridgeError(error)).toBe(error);
  });
});
