// Dev-only missing-key logger with per-key dedupe.
const loggedMissingKeys = new Set<string>();

export const warnMissingKeyOnce = (
  isDev: boolean,
  namespace: string,
  key: string
): void => {
  if (!isDev) {
    return;
  }
  const missingKeyId = `${namespace}.${key}`;
  if (loggedMissingKeys.has(missingKeyId)) {
    return;
  }
  loggedMissingKeys.add(missingKeyId);
  console.warn(`[i18n] missing key: ${missingKeyId}`);
};

export const __resetMissingKeyWarnForTest = (): void => {
  loggedMissingKeys.clear();
};
