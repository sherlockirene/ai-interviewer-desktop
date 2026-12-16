// Shared desktop client-config contracts across preload and renderer.

export type ClientConfigSnapshot = {
  version: string;
  webBaseUrl: string | null;
  purchaseUrl: string | null;
  supportUrl: string | null;
  aiMaxConcurrentRequests: number | null;
};
