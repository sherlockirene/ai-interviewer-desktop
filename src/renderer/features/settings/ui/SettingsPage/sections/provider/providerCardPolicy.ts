// Shared source/remove policy rules for provider cards.

export type ProviderCardDomain = 'ai' | 'embedding' | 'stt' | 'ocr' | 'tts';

export type ProviderSourceCapability = {
  byok: boolean;
  server: boolean;
};

export type ProviderRemovePolicy = {
  showRemove: boolean;
  disabled: boolean;
  reason: 'none' | 'server_only' | 'no_byok_data';
  action: 'delete_byok' | 'noop';
};

export type ProviderSourceBadge = {
  source: 'byok' | 'server';
  visible: boolean;
  active: boolean;
  disabled: boolean;
};

/**
 * 统一卡片动作语义，避免各卡片语义漂移。
 */
export const resolveProviderCardPolicy = (input: {
  domain: ProviderCardDomain;
  origin: 'byok' | 'server' | null;
  sourceCapabilities: ProviderSourceCapability;
  hasByokData: boolean;
}): {
  showByokBadge: boolean;
  showServerBadge: boolean;
  canSwitchSource: boolean;
  remove: ProviderRemovePolicy;
} => {
  const showByokBadge = input.sourceCapabilities.byok;
  const showServerBadge = input.sourceCapabilities.server;
  const canSwitchSource = showByokBadge && showServerBadge;

  if (!input.sourceCapabilities.byok) {
    return {
      showByokBadge,
      showServerBadge,
      canSwitchSource,
      remove: {
        showRemove: false,
        disabled: true,
        reason: 'server_only',
        action: 'noop',
      },
    };
  }
  if (!input.hasByokData) {
    return {
      showByokBadge,
      showServerBadge,
      canSwitchSource,
      remove: {
        showRemove: false,
        disabled: true,
        reason: 'no_byok_data',
        action: 'noop',
      },
    };
  }
  return {
    showByokBadge,
    showServerBadge,
    canSwitchSource,
    remove: {
      // server-only 永不出现 remove；dual-source remove 只删 BYOK。
      showRemove: true,
      disabled: false,
      reason: 'none',
      action: 'delete_byok',
    },
  };
};

export const resolveProviderRemovePolicy = (input: {
  domain: ProviderCardDomain;
  origin: 'byok' | 'server' | null;
  sourceCapabilities: ProviderSourceCapability;
  hasByokData: boolean;
}): ProviderRemovePolicy => {
  return resolveProviderCardPolicy(input).remove;
};

const resolveEffectiveOrigin = (input: {
  origin: 'byok' | 'server' | null;
  sourceCapabilities: ProviderSourceCapability;
}): 'byok' | 'server' | null => {
  if (input.origin === 'byok' || input.origin === 'server') {
    return input.origin;
  }
  if (input.sourceCapabilities.server && !input.sourceCapabilities.byok) {
    return 'server';
  }
  if (!input.sourceCapabilities.server && input.sourceCapabilities.byok) {
    return 'byok';
  }
  // Dual-source provider without explicit selection - return null to indicate no selection
  return null;
};

export const resolveProviderSourceBadges = (input: {
  origin: 'byok' | 'server' | null;
  sourceCapabilities: ProviderSourceCapability;
}): ProviderSourceBadge[] => {
  const effectiveOrigin = resolveEffectiveOrigin(input);
  const canSwitchSource =
    input.sourceCapabilities.byok && input.sourceCapabilities.server;

  return [
    {
      source: 'byok',
      visible: input.sourceCapabilities.byok,
      active: effectiveOrigin === 'byok',
      disabled: !canSwitchSource,
    },
    {
      source: 'server',
      visible: input.sourceCapabilities.server,
      active: effectiveOrigin === 'server',
      disabled: !canSwitchSource,
    },
  ];
};
