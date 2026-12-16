// Temporary file cleanup utilities

import * as fs from 'node:fs';

/**
 * Cleans up a temporary file by deleting it.
 * Silently ignores errors if the file doesn't exist or can't be deleted.
 */
export const cleanupTempFile = async (filePath: string): Promise<void> => {
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // Ignore cleanup errors (file may not exist or be already deleted)
  }
};

/**
 * Cleans up multiple temporary files.
 */
export const cleanupTempFiles = async (filePaths: string[]): Promise<void> => {
  await Promise.all(filePaths.map(cleanupTempFile));
};
