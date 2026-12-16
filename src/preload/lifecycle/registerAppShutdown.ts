// Registers preload-side shutdown handlers to release local resources.
import { ipcRenderer } from 'electron';

import type { Logger } from 'lib/logger/Logger';
import { APP_IPC_CHANNELS } from 'shared/app/ipc';

type ShutdownDeps = {
  logger: Logger;
  audioRecording?: { stop: () => Promise<unknown> };
  stt?: { stopListening?: () => Promise<unknown> };
  aiOutboxRetryRuntime?: { stop: () => void };
};

export const registerAppShutdown = ({
  logger,
  audioRecording,
  stt,
  aiOutboxRetryRuntime,
}: ShutdownDeps) => {
  ipcRenderer.on(APP_IPC_CHANNELS.shutdown, () => {
    logger.info('[preload] shutdown cleanup');
    aiOutboxRetryRuntime?.stop();
    const tasks: Array<Promise<unknown>> = [];
    if (audioRecording?.stop) {
      tasks.push(audioRecording.stop());
    }
    if (stt?.stopListening) {
      tasks.push(stt.stopListening());
    }
    void Promise.all(tasks).catch(error => {
      logger.warn('[preload] shutdown cleanup failed', { error });
    });
  });
};
