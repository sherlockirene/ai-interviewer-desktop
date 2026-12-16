// Registers IPC handlers for macOS Speech STT events.
import { BrowserWindow, ipcMain } from 'electron';

import type { Logger } from 'lib/logger/Logger';
import { STT_IPC_CHANNELS } from 'shared/stt/ipc';
import type {
  MacosNativeErrorEnvelope,
  MacosNativeTranscriptEnvelope,
  MacosSttStartInput,
} from 'shared/stt/macosNativeTranscriptEvent';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionResult,
} from 'shared/stt/fileTranscription';
import { isMacosSttDiagnosticEnabled } from 'shared/stt/macosSttDiagnostic';
import type {
  SttAudioInput,
  SttInputDevice,
  SttListenConfig,
} from 'shared/stt/types';
import { MacSpeechSttService } from './MacSpeechSttService';

const broadcast = (channel: string, payload?: unknown) => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(channel, payload);
  }
};

/**
 * Sets up IPC for STT start/stop and event forwarding.
 */
export const registerMacSpeechSttIpc = (logger: Logger) => {
  const forwardTranscript = (envelope: MacosNativeTranscriptEnvelope) => {
    const event = envelope.event;
    if (isMacosSttDiagnosticEnabled()) {
      logger.debug('[stt:macos:diag] ipc-forwarded', {
        sessionId: event.sessionId,
        segmentId: event.segmentId,
        revision: event.revision,
        kind: event.kind,
        sourceLength: event.text.length,
      });
    }
    broadcast(STT_IPC_CHANNELS.macosTranscript, envelope);
  };
  const service = new MacSpeechSttService({
    logger,
    onPartial: forwardTranscript,
    onFinal: forwardTranscript,
    onError: (error: MacosNativeErrorEnvelope) =>
      broadcast(STT_IPC_CHANNELS.error, error),
  });

  ipcMain.handle(
    STT_IPC_CHANNELS.start,
    async (_event, input: MacosSttStartInput) => {
      const config = input.config;
      logger.info('[stt:macos] ipc start', {
        hasConfig: Boolean(config),
        hasDeviceId: Boolean(config?.deviceId),
        hasLanguage: Boolean(config?.language),
      });
      await service.start(input);
    }
  );

  ipcMain.handle(
    STT_IPC_CHANNELS.sendAudio,
    async (_event, input: SttAudioInput) => {
      if (isMacosSttDiagnosticEnabled()) {
        logger.debug('[stt:macos] ipc send-audio', {
          sessionId: input.sessionId ?? null,
          byteLength: input.audio.byteLength,
        });
      }
      await service.sendAudio(input);
    }
  );

  ipcMain.handle(STT_IPC_CHANNELS.stop, async () => {
    logger.info('[stt:macos] ipc stop');
    return service.stop();
  });

  ipcMain.handle(STT_IPC_CHANNELS.cancel, async () => {
    logger.info('[stt:macos] ipc cancel');
    await service.cancel();
  });

  ipcMain.handle(
    STT_IPC_CHANNELS.transcribeFile,
    async (
      _event,
      input: Pick<SttFileTranscriptionRequest, 'requestId' | 'storageRef' | 'language'>
    ): Promise<SttFileTranscriptionResult> => {
      logger.info('[stt:macos] ipc transcribe file', {
        requestId: input.requestId,
      });
      return service.transcribeFile(input);
    }
  );

  ipcMain.handle(
    STT_IPC_CHANNELS.cancelFileTranscription,
    (_event, requestId: string) => {
      logger.info('[stt:macos] ipc cancel file transcription', { requestId });
      service.cancelFileTranscription(requestId);
    }
  );

  ipcMain.handle(STT_IPC_CHANNELS.rotateTranscriptSegmentAtSend, () => {
    logger.debug('[stt:macos] ipc rotate transcript segment at send');
    return service.rotateTranscriptSegmentAtSend();
  });

  ipcMain.handle(
    STT_IPC_CHANNELS.updateConfig,
    async (_event, config?: SttListenConfig) => {
      logger.info('[stt:macos] ipc update-config', {
        hasConfig: Boolean(config),
        hasSilenceMs: Boolean(config?.autoCommitSilenceMs),
      });
      if (!config) {
        return;
      }
      await service.updateConfig(config);
    }
  );

  ipcMain.handle(
    STT_IPC_CHANNELS.listDevices,
    async (): Promise<SttInputDevice[]> => {
      if (process.platform !== 'darwin') {
        return [];
      }
      return service.listInputDevices();
    }
  );

  return {
    stop: () => service.stop(),
    shutdown: () => service.shutdown(),
    getAuthorizationStatus: () => service.getAuthorizationStatus(),
    requestAuthorization: () => service.requestAuthorization(),
  };
};
