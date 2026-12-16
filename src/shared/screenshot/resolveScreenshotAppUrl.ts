// Resolve app://screenshots/{sessionId}/{filename} into on-disk path.
// Shared between main process and lib/requestComposers.

import * as path from 'node:path';

const SCREENSHOT_HOST = 'screenshots';

const parseScreenshotUrl = (
  appUrl: string
): { sessionId: string; filename: string } | null => {
  try {
    const url = new URL(appUrl);
    if (url.protocol !== 'app:' || url.host !== SCREENSHOT_HOST) {
      return null;
    }

    const pathParts = url.pathname.split('/').filter(Boolean);
    if (pathParts.length < 2) {
      return null;
    }

    const [sessionId, ...filenameParts] = pathParts;
    const filename = filenameParts.join('/');
    if (!sessionId || !filename) {
      return null;
    }

    return { sessionId, filename };
  } catch {
    return null;
  }
};

export const resolveScreenshotAppUrlToPath = (
  appUrl: string,
  userDataPath: string
): string | null => {
  const parsed = parseScreenshotUrl(appUrl);
  if (!parsed) {
    return null;
  }

  const screenshotsDir = path.join(
    userDataPath,
    'sessions',
    parsed.sessionId,
    'screenshots'
  );
  const filePath = path.join(screenshotsDir, parsed.filename);
  if (!filePath.startsWith(screenshotsDir)) {
    return null;
  }

  return filePath;
};
