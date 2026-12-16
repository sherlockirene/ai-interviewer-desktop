// 使用 macOS Speech URL 请求转写已关闭音频文件，不启动第二个音频采集引擎。
import Foundation
import Speech

/// 中文：macOS 原生文件识别只接收稳定请求身份、文件路径和冻结语言。
struct MacSpeechFileTranscriptionRequest: Decodable {
  /// 中文：用于精确取消和跨层诊断关联的稳定请求 ID。
  let requestId: String
  /// 中文：已关闭 WAV 文件的绝对路径。
  let storageRef: String
  /// 中文：本次文件任务冻结的识别语言。
  let language: String?
}

/// 中文：原生文件识别完成后返回的成功或失败事实。
struct MacSpeechFileTranscriptionResponse: Encodable {
  /// 中文：与输入一一对应的稳定请求 ID。
  let requestId: String
  /// 中文：成功时返回完整最终文本。
  let text: String?
  /// 中文：失败时返回公共错误码。
  let errorCode: String?
  /// 中文：失败时返回稳定错误原因。
  let errorReason: String?
}

/// 中文：保存单个原生文件任务的取消、完成和等待状态。
private final class MacSpeechFileRequestState {
  let semaphore = DispatchSemaphore(value: 0)
  private let lock = NSLock()
  private(set) var task: SFSpeechRecognitionTask?
  private var response: MacSpeechFileTranscriptionResponse?

  /// 中文：绑定 Speech 任务，支持后续按请求 ID取消。
  func attach(_ task: SFSpeechRecognitionTask) {
    lock.lock()
    self.task = task
    lock.unlock()
  }

  /// 中文：只接受第一次完成事实，避免 final/error/cancel 重复唤醒等待线程。
  func finish(_ response: MacSpeechFileTranscriptionResponse) {
    lock.lock()
    guard self.response == nil else {
      lock.unlock()
      return
    }
    self.response = response
    lock.unlock()
    semaphore.signal()
  }

  /// 中文：读取已经确认的文件识别终态。
  func readResponse() -> MacSpeechFileTranscriptionResponse? {
    lock.lock()
    defer { lock.unlock() }
    return response
  }
}

/// 中文：macOS 保存音频专用的 URL 识别适配器，不复用实时外部音频 Session。
final class MacSpeechFileTranscriber {
  private let queue = DispatchQueue(label: "ai-interviewer.macos-speech.file")
  private var active: [String: MacSpeechFileRequestState] = [:]

  /// 中文：等待 Apple Speech 完整处理已关闭文件，返回完整尾部文本。
  func transcribe(
    /// 中文：文件路径、识别语言和稳定请求 ID。
    request: MacSpeechFileTranscriptionRequest
  ) -> MacSpeechFileTranscriptionResponse {
    guard FileManager.default.fileExists(atPath: request.storageRef) else {
      return failure(request.requestId, "file_not_found")
    }

    let locale = Locale(identifier: request.language ?? "zh-CN")
    guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.isAvailable else {
      return failure(request.requestId, "recognizer_unavailable")
    }

    let state = MacSpeechFileRequestState()
    let urlRequest = SFSpeechURLRecognitionRequest(
      url: URL(fileURLWithPath: request.storageRef)
    )
    urlRequest.shouldReportPartialResults = true

    queue.sync {
      active[request.requestId] = state
      let task = recognizer.recognitionTask(with: urlRequest) { result, error in
        if let result, result.isFinal {
          state.finish(
            MacSpeechFileTranscriptionResponse(
              requestId: request.requestId,
              text: result.bestTranscription.formattedString,
              errorCode: nil,
              errorReason: nil
            )
          )
          return
        }
        if error != nil {
          state.finish(self.failure(request.requestId, "recognition_failed"))
        }
      }
      state.attach(task)
    }

    if state.semaphore.wait(timeout: .now() + 120) == .timedOut {
      state.task?.cancel()
      state.finish(failure(request.requestId, "recognition_timeout"))
    }
    queue.sync {
      active[request.requestId] = nil
    }
    return state.readResponse() ?? failure(request.requestId, "recognition_failed")
  }

  /// 中文：按稳定请求 ID中止对应任务，不影响实时 Speech 会话或其他文件任务。
  func cancel(
    /// 中文：需要精确取消的文件请求 ID。
    requestId: String
  ) {
    queue.sync {
      guard let state = active[requestId] else { return }
      state.finish(failure(requestId, "cancelled"))
      state.task?.cancel()
    }
  }

  /// 中文：把底层原因映射为公共 Provider 错误，不泄露文件内容。
  private func failure(
    _ requestId: String,
    _ reason: String
  ) -> MacSpeechFileTranscriptionResponse {
    MacSpeechFileTranscriptionResponse(
      requestId: requestId,
      text: nil,
      errorCode: reason == "cancelled" ? "cancelled" : "retryable",
      errorReason: reason
    )
  }
}
