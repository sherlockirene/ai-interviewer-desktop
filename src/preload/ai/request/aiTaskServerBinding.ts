const isAbsoluteHttpUrl = (value: string): boolean => {
  try {
    const target = new URL(value);
    return target.protocol === 'http:' || target.protocol === 'https:';
  } catch {
    return false;
  }
};

export const isRelativeServerBindingTarget = (value: string): boolean =>
  !isAbsoluteHttpUrl(value);

const normalizeServerBindingEndpoint = (value: string): string =>
  value.replace(/\/+$/, '');

export const resolveServerBindingEndpoint = (input: {
  reserveApiBaseUrl: string;
  bindingPath: string;
  bindingEndpoint?: string;
  allowDerivedFromPath: boolean;
}): string | null => {
  const explicitEndpoint = input.bindingEndpoint?.trim();
  if (explicitEndpoint) {
    return normalizeServerBindingEndpoint(explicitEndpoint);
  }
  if (
    !input.allowDerivedFromPath ||
    !isAbsoluteHttpUrl(input.reserveApiBaseUrl)
  ) {
    return null;
  }
  try {
    const endpoint = new URL(input.bindingPath, input.reserveApiBaseUrl);
    if (endpoint.protocol !== 'http:' && endpoint.protocol !== 'https:') {
      return null;
    }
    return normalizeServerBindingEndpoint(endpoint.toString());
  } catch {
    return null;
  }
};
