// macOS Speech 原生核心共享的数据结构。
import Foundation

/// 原生模块 ABI 版本，用于阻止 JavaScript 加载不兼容产物。
let macSpeechNativeApiVersionValue = "6"

/// 跨 Swift、N-API、Main 和 Renderer 传递的分段转写事件。
struct MacSpeechTranscriptEvent: Codable {
  let sessionId: String
  let segmentId: UInt64
  let revision: UInt64
  let kind: String
  let text: String
}

/// 中文：发送时已经退休的原生识别分段。
struct MacSpeechTranscriptBoundary: Codable {
  /// 中文：原生 Speech 会话的稳定身份。
  let sessionId: String
  /// 中文：本次发送边界退休的分段编号。
  let segmentId: UInt64
}

/// 供 Main 层消费的权限快照，字段与共享 TypeScript 契约保持一致。
struct MacSpeechAuthorizationStatus: Codable {
  let microphone: String
  let speech: String
  let micGranted: Bool
  let speechGranted: Bool
  let bundleIdentifier: String?
  let executablePath: String?
}

/// CoreAudio 输入设备的稳定跨语言表示。
struct MacSpeechInputDevice: Codable {
  let deviceId: String
  let label: String
}

/// JavaScript 传入的识别启动参数。
struct MacSpeechRuntimeConfig: Codable {
  /// 固定为公共 STT Source 推送的外部音频模式。
  let inputMode: String
  /// 识别语言；缺省时使用系统默认语言。
  let language: String?
  /// 静音多久后封存当前识别分段，单位毫秒。
  let autoCommitSilenceMs: Double?
  /// external_audio 输入的采样率；未提供时使用 16000 Hz。
  let sampleRate: Double?
  /// external_audio 输入的声道数；未提供时使用单声道。
  let channels: UInt32?
}

/// 跨 N-API 边界传递的结构化运行时错误。
struct MacSpeechRuntimeError: Codable {
  let code: String
  let reason: String
  let message: String?
}
