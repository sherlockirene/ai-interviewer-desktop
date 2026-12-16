import { contextBridge } from 'electron';

import { createPreloadAPI } from './api';
import type { PreloadAPI } from './api';
import { preloadLogger } from './logger';

declare global {
  interface Window {
    App: PreloadAPI;
  }
}

const API = createPreloadAPI();

preloadLogger.info(process.versions.modules);

preloadLogger.info('[preload] cross-origin isolation status', {
  crossOriginIsolated: self.crossOriginIsolated,
  sharedArrayBuffer: typeof SharedArrayBuffer,
});

contextBridge.exposeInMainWorld('App', API);
