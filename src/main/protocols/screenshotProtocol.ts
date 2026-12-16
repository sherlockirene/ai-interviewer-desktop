import { protocol } from 'electron';
import * as fs from 'node:fs';
import { resolveScreenshotAppUrlToPath } from '../screenshot/screenshotUrlResolver';

const SCREENSHOT_PROTOCOL = 'app';
const SCREENSHOT_HOST = 'screenshots';

export const registerScreenshotProtocol = (userDataPath: string): void => {
  protocol.registerFileProtocol(SCREENSHOT_PROTOCOL, (request, callback) => {
    const filePath = resolveScreenshotAppUrlToPath(request.url, userDataPath);
    if (!filePath) {
      callback({ error: -6 }); // NET_ERROR_UNKNOWN_URL_SCHEME
      return;
    }

    // Check if file exists
    if (!fs.existsSync(filePath)) {
      callback({ error: -6 }); // NET_ERROR_FILE_NOT_FOUND
      return;
    }

    callback(filePath);
  });
};

export const buildScreenshotUrl = (sessionId: string, filename: string): string => {
  return `app://${SCREENSHOT_HOST}/${sessionId}/${filename}`;
};
