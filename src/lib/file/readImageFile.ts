// Image file reading utilities for multimodal support

/**
 * Infer MIME type from file path extension.
 * Defaults to image/png for unknown extensions.
 */
export const inferMimeType = (filePath: string): string => {
  const lowerPath = filePath.toLowerCase();
  if (lowerPath.endsWith('.png')) return 'image/png';
  if (lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerPath.endsWith('.webp')) return 'image/webp';
  if (lowerPath.endsWith('.gif')) return 'image/gif';
  if (lowerPath.endsWith('.bmp')) return 'image/bmp';
  return 'image/png';
};

/**
 * Read image file as base64 string via preload API.
 */
export const readImageFileAsBase64 = async (filePath: string): Promise<string> => {
  const buffer = await window.App.readFile(filePath);
  if (buffer instanceof Uint8Array || Buffer.isBuffer(buffer)) {
    return Buffer.from(buffer).toString('base64');
  }
  return String(buffer);
};

/**
 * Read image file and return as data URL.
 */
export const readImageFileAsDataUrl = async (filePath: string): Promise<string> => {
  const base64 = await readImageFileAsBase64(filePath);
  const mimeType = inferMimeType(filePath);
  return `data:${mimeType};base64,${base64}`;
};

/**
 * Check if file exists via preload API.
 */
export const fileExists = async (filePath: string): Promise<boolean> => {
  try {
    await window.App.readFile(filePath);
    return true;
  } catch {
    return false;
  }
};
