// 通过共享的进程内原生模块枚举 macOS 音频输入设备。
import type { SttInputDevice } from 'shared/stt/types';
import type { MacSpeechNativeBinding } from './macSpeech/nativeTypes';

/** 返回原生 CoreAudio 枚举结果，不启动外部进程或执行系统命令。 */
export const listMacAudioInputDevices = (
  binding: MacSpeechNativeBinding
): Promise<SttInputDevice[]> => binding.listInputDevices();
