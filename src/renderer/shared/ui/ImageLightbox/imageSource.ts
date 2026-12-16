// Normalizes renderer image sources for shared preview components.
const PRESERVED_SCHEMES = ['data:', 'app:', 'blob:', 'file:'];

/** Converts a plain local path to a file URL while preserving known schemes. */
export function normalizeImageSource(source: string): string {
  if (PRESERVED_SCHEMES.some(scheme => source.startsWith(scheme))) {
    return source;
  }
  return `file://${encodeURI(source)}`;
}
