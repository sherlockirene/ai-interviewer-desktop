// Tests for provider-independent STT audio permission requirements.
import { describe, expect, it } from 'vitest';
import { resolveSttAudioAccessPermissions } from '../audioAccess';

describe('resolveSttAudioAccessPermissions', () => {
  it('本地能力使用能力声明的麦克风和语音权限，不按 system 设备猜屏幕权限', () => {
    expect(
      resolveSttAudioAccessPermissions({
        declaredPermissions: ['microphone', 'speech'],
        capturePermissionPolicy: 'declared_only',
        sourcePermissions: ['screen'],
      })
    ).toEqual(['microphone', 'speech']);
  });

  it('云端能力使用 system 音频时补充屏幕权限且不重复麦克风', () => {
    expect(
      resolveSttAudioAccessPermissions({
        /** 中文：云端 Provider 不声明采集权限，由系统音频来源单独提供。 */
        declaredPermissions: [],
        /** 中文：系统音频 Source 自己声明屏幕录制权限。 */
        sourcePermissions: ['screen'],
        capturePermissionPolicy: 'declared_plus_input',
      })
    ).toEqual(['screen']);
  });

  it('云端能力使用设备音频时只保留麦克风权限', () => {
    expect(
      resolveSttAudioAccessPermissions({
        /** 中文：设备采集权限由 audio_device 来源单独提供。 */
        declaredPermissions: [],
        /** 中文：设备 Source 自己声明麦克风权限。 */
        sourcePermissions: ['microphone'],
        capturePermissionPolicy: 'declared_plus_input',
      })
    ).toEqual(['microphone']);
  });

  it('显式音频来源优先于历史 deviceId 推断', () => {
    expect(
      resolveSttAudioAccessPermissions({
        /** 中文：Provider 只声明自身需要的语音识别权限。 */
        declaredPermissions: ['speech'],
        /** 中文：麦克风 Source 自己声明麦克风权限。 */
        sourcePermissions: ['microphone'],
        /** 中文：输入来源权限由显式音频来源补充。 */
        capturePermissionPolicy: 'declared_plus_input',
      })
    ).toEqual(['speech', 'microphone']);
  });

  it('没有显式音频来源时不按旧设备标识推断采集权限', () => {
    expect(
      resolveSttAudioAccessPermissions({
        /** 中文：能力没有声明额外的系统权限。 */
        declaredPermissions: [],
        /** 中文：策略仅表示允许显式来源补充权限。 */
        capturePermissionPolicy: 'declared_plus_input',
        /** 中文：模拟来源收口前遗留的设备哨兵配置。 */
        sourcePermissions: [],
      })
    ).toEqual([]);
  });

  it('声明仅使用能力权限时不自动追加音频来源权限', () => {
    expect(
      resolveSttAudioAccessPermissions({
        /** 中文：能力只声明自身需要的语音识别权限。 */
        declaredPermissions: ['speech'],
        /** 中文：即使传入来源权限，也不能越过 Service 权限策略。 */
        sourcePermissions: ['microphone'],
        /** 中文：声明不由公共入口追加采集来源权限。 */
        capturePermissionPolicy: 'declared_only',
      })
    ).toEqual(['speech']);
  });

});
