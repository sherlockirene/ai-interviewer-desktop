// Swift 核心对 Objective-C++ 桥公开的窄导出边界。
import Foundation

private let sharedMacSpeechRuntime = MacSpeechRuntime()
/// 中文：保存音频文件使用独立的 URL 识别任务，不占用实时音频运行时。
private let sharedMacSpeechFileTranscriber = MacSpeechFileTranscriber()

/// 返回稳定的原生 ABI 版本；后续导出均集中在本文件。
@_cdecl("mac_speech_native_api_version")
public func macSpeechNativeApiVersion() -> UnsafePointer<CChar>? {
  return (macSpeechNativeApiVersionValue as NSString).utf8String
}

/// 复制只读权限快照 JSON，调用方负责通过统一释放函数回收内存。
@_cdecl("mac_speech_copy_authorization_status")
public func macSpeechCopyAuthorizationStatus() -> UnsafeMutablePointer<CChar>? {
  return encodeAuthorizationStatus(currentMacSpeechAuthorizationStatus())
}

/// 主动请求权限并复制最终快照 JSON；该函数必须在后台 worker 调用。
@_cdecl("mac_speech_request_authorization_status")
public func macSpeechRequestAuthorizationStatus() -> UnsafeMutablePointer<CChar>? {
  return encodeAuthorizationStatus(requestMacSpeechAuthorization())
}

/// 释放 Swift 跨 C ABI 返回的字符串。
@_cdecl("mac_speech_free_string")
public func macSpeechFreeString(_ pointer: UnsafeMutablePointer<CChar>?) {
  free(pointer)
}

/// 复制当前 CoreAudio 输入设备列表 JSON。
@_cdecl("mac_speech_copy_input_devices")
public func macSpeechCopyInputDevices() -> UnsafeMutablePointer<CChar>? {
  return encodeMacSpeechInputDevices()
}

/// 启动进程内识别；返回值非空时为结构化错误字符串。
@_cdecl("mac_speech_start")
public func macSpeechStart(
  _ configJson: UnsafePointer<CChar>?,
  _ partial: MacSpeechTextCallback?,
  _ final: MacSpeechTextCallback?,
  _ errorCallback: MacSpeechTextCallback?,
  _ context: UnsafeMutableRawPointer?
) -> UnsafeMutablePointer<CChar>? {
  guard
    let configJson,
    let data = String(cString: configJson).data(using: .utf8),
    let config = try? JSONDecoder().decode(MacSpeechRuntimeConfig.self, from: data)
  else { return strdup("invalid_native_config") }
  let error = sharedMacSpeechRuntime.start(
    config: config,
    sink: MacSpeechEventSink(
      partial: partial,
      final: final,
      error: errorCallback,
      context: context
    )
  )
  return error.map { strdup($0.localizedDescription) }
}

/// 接收公共音频管道的一个 PCM16 片段；返回值非空时为结构化错误字符串。
@_cdecl("mac_speech_send_audio")
public func macSpeechSendAudio(
  /// 中文：N-API 传入的音频字节首地址。
  _ bytes: UnsafePointer<UInt8>?,
  /// 中文：音频字节长度。
  _ length: Int,
  /// 中文：音频采样率，单位 Hz。
  _ sampleRate: Double,
  /// 中文：音频声道数。
  _ channels: UInt32,
  /// 中文：音频位深；当前只接受 16 位 PCM。
  _ bitDepth: UInt32
) -> UnsafeMutablePointer<CChar>? {
  guard let bytes, length > 0 else { return strdup("invalid_external_audio") }
  let data = Data(bytes: bytes, count: length)
  let error = sharedMacSpeechRuntime.sendAudio(
    data: data,
    sampleRate: sampleRate,
    channels: channels,
    bitDepth: bitDepth
  )
  return error.map { strdup($0.localizedDescription) }
}

/// 热更新静音提交阈值。
@_cdecl("mac_speech_update_silence_ms")
public func macSpeechUpdateSilenceMs(_ silenceMs: Double) {
  sharedMacSpeechRuntime.update(silenceMs: silenceMs)
}

private func encodeTranscriptBoundary(
  _ boundary: MacSpeechTranscriptBoundary?
) -> UnsafeMutablePointer<CChar>? {
  guard
    let boundary,
    let data = try? JSONEncoder().encode(boundary),
    let json = String(data: data, encoding: .utf8)
  else { return nil }
  return strdup(json)
}

private func encodeTranscriptEvent(
  _ event: MacSpeechTranscriptEvent?
) -> UnsafeMutablePointer<CChar>? {
  guard
    let event,
    let data = try? JSONEncoder().encode(event),
    let json = String(data: data, encoding: .utf8)
  else { return nil }
  return strdup(json)
}

/// 在发送边界原子退休当前原生识别分段；保持 Speech 会话监听。
@_cdecl("mac_speech_rotate_transcript_segment_at_send")
public func macSpeechRotateTranscriptSegmentAtSend() -> UnsafeMutablePointer<CChar>? {
  return encodeTranscriptBoundary(
    sharedMacSpeechRuntime.rotateTranscriptSegmentAtSend()
  )
}

/// 中文：在调用线程等待已关闭音频文件的完整 Apple Speech 识别结果。
@_cdecl("mac_speech_transcribe_file")
public func macSpeechTranscribeFile(
  /// 中文：JSON 编码的文件路径、语言和稳定请求 ID。
  _ requestJson: UnsafePointer<CChar>?
) -> UnsafeMutablePointer<CChar>? {
  guard
    let requestJson,
    let data = String(cString: requestJson).data(using: .utf8),
    let request = try? JSONDecoder().decode(
      MacSpeechFileTranscriptionRequest.self,
      from: data
    ),
    let responseData = try? JSONEncoder().encode(
      sharedMacSpeechFileTranscriber.transcribe(request: request)
    ),
    let responseJson = String(data: responseData, encoding: .utf8)
  else {
    return nil
  }
  return strdup(responseJson)
}

/// 中文：按稳定请求 ID取消一个正在等待的文件识别任务。
@_cdecl("mac_speech_cancel_file_transcription")
public func macSpeechCancelFileTranscription(
  /// 中文：需要精确取消的文件请求 ID。
  _ requestId: UnsafePointer<CChar>?
) {
  guard let requestId else { return }
  sharedMacSpeechFileTranscriber.cancel(requestId: String(cString: requestId))
}

/// 正常结束识别并返回停止阶段确认的最终事件。
@_cdecl("mac_speech_stop")
public func macSpeechStop() -> UnsafeMutablePointer<CChar>? {
  encodeTranscriptEvent(sharedMacSpeechRuntime.stop())
}

/// 立即取消识别并释放录音资源。
@_cdecl("mac_speech_cancel")
public func macSpeechCancel() {
  sharedMacSpeechRuntime.cancel()
}
