// 主程序进程内的麦克风与语音识别权限服务。
import AVFoundation
import Foundation
import Speech

private func microphoneLabel(_ status: AVAuthorizationStatus) -> String {
  switch status {
  case .authorized: return "authorized"
  case .denied: return "denied"
  case .restricted: return "restricted"
  case .notDetermined: return "not_determined"
  @unknown default: return "unknown"
  }
}

private func speechLabel(
  _ status: SFSpeechRecognizerAuthorizationStatus
) -> String {
  switch status {
  case .authorized: return "authorized"
  case .denied: return "denied"
  case .restricted: return "restricted"
  case .notDetermined: return "not_determined"
  @unknown default: return "unknown"
  }
}

/// 权限查询只读系统状态，不触发任何授权提示。
func currentMacSpeechAuthorizationStatus() -> MacSpeechAuthorizationStatus {
  let microphone = AVCaptureDevice.authorizationStatus(for: .audio)
  let speech = SFSpeechRecognizer.authorizationStatus()
  return MacSpeechAuthorizationStatus(
    microphone: microphoneLabel(microphone),
    speech: speechLabel(speech),
    micGranted: microphone == .authorized,
    speechGranted: speech == .authorized,
    bundleIdentifier: Bundle.main.bundleIdentifier,
    executablePath: Bundle.main.executablePath
  )
}

/// 仅供用户主动授权路径调用；在后台 worker 上等待两个系统回调完成。
func requestMacSpeechAuthorization() -> MacSpeechAuthorizationStatus {
  if AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined {
    let microphoneSemaphore = DispatchSemaphore(value: 0)
    AVCaptureDevice.requestAccess(for: .audio) { _ in
      microphoneSemaphore.signal()
    }
    microphoneSemaphore.wait()
  }
  if SFSpeechRecognizer.authorizationStatus() == .notDetermined {
    let speechSemaphore = DispatchSemaphore(value: 0)
    SFSpeechRecognizer.requestAuthorization { _ in
      speechSemaphore.signal()
    }
    speechSemaphore.wait()
  }
  return currentMacSpeechAuthorizationStatus()
}

func encodeAuthorizationStatus(
  _ status: MacSpeechAuthorizationStatus
) -> UnsafeMutablePointer<CChar>? {
  guard
    let data = try? JSONEncoder().encode(status),
    let json = String(data: data, encoding: .utf8)
  else {
    return nil
  }
  return strdup(json)
}
