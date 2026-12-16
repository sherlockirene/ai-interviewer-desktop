// Resolves optional electron-builder publish config for auto updates.
type EnvMap = Record<string, string | undefined>;
type GenericPublishConfig = {
  provider: 'generic';
  url: string;
};

export const resolveUpdatePublishConfig = (
  env: EnvMap
): GenericPublishConfig[] | undefined => {
  const updateBaseUrl = env.ELECTRON_UPDATE_BASE_URL?.trim();
  if (!updateBaseUrl) {
    return undefined;
  }
  return [
    {
      provider: 'generic',
      url: updateBaseUrl,
    },
  ];
};
