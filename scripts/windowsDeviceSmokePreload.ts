// 交互式 Windows 验收复用正式采集函数，不录音、不执行 AI 或 OCR 请求。
import { ipcRenderer } from 'electron';
import {
  getDeviceAudioStream,
  getScreenCaptureStream,
  getSystemAudioStream,
} from '../src/preload/audio/audioStreamSources';
import { probeMediaStream } from './windowsDeviceChecks';

window.addEventListener('DOMContentLoaded', () => {
  void (async () => {
    const microphone = await probeMediaStream(
      () => getDeviceAudioStream(),
      'audio'
    );
    const systemAudio = await probeMediaStream(getSystemAudioStream, 'audio');
    const screenCapture = await probeMediaStream(
      getScreenCaptureStream,
      'video'
    );
    const devices = await navigator.mediaDevices.enumerateDevices();
    await ipcRenderer.invoke('windows-device-smoke:report', {
      microphone,
      systemAudio,
      screenCapture,
      inputCount: devices.filter(device => device.kind === 'audioinput').length,
      outputCount: devices.filter(device => device.kind === 'audiooutput')
        .length,
    });
  })().catch(() => ipcRenderer.invoke('windows-device-smoke:failed'));
});
