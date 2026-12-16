// 进程内 Speech/PCM 识别会话与串行生命周期。
import AVFoundation
import Foundation
import Speech

public typealias MacSpeechTextCallback = @convention(c) (
  UnsafePointer<CChar>?, UnsafeMutableRawPointer?
) -> Void

/// Swift 运行时持有的 C 回调集合；context 由 N-API 层管理。
struct MacSpeechEventSink {
  let partial: MacSpeechTextCallback?
  let final: MacSpeechTextCallback?
  let error: MacSpeechTextCallback?
  let context: UnsafeMutableRawPointer?
}

/// 将 Apple delegate 回调收敛为运行时可串行处理的四种事件。
final class MacSpeechTaskDelegate: NSObject, SFSpeechRecognitionTaskDelegate {
  let onPartial: (String) -> Void
  let onFinal: (String) -> Void
  let onCompleted: (Bool, Error?) -> Void
  let onCancelled: (Error?) -> Void

  init(
    onPartial: @escaping (String) -> Void,
    onFinal: @escaping (String) -> Void,
    onCompleted: @escaping (Bool, Error?) -> Void,
    onCancelled: @escaping (Error?) -> Void
  ) {
    self.onPartial = onPartial
    self.onFinal = onFinal
    self.onCompleted = onCompleted
    self.onCancelled = onCancelled
  }

  func speechRecognitionTask(
    _ task: SFSpeechRecognitionTask,
    didHypothesizeTranscription transcription: SFTranscription
  ) {
    onPartial(transcription.formattedString)
  }

  func speechRecognitionTask(
    _ task: SFSpeechRecognitionTask,
    didFinishRecognition recognitionResult: SFSpeechRecognitionResult
  ) {
    onFinal(recognitionResult.bestTranscription.formattedString)
  }

  func speechRecognitionTask(
    _ task: SFSpeechRecognitionTask,
    didFinishSuccessfully successfully: Bool
  ) {
    onCompleted(successfully, task.error)
  }

  func speechRecognitionTaskWasCancelled(_ task: SFSpeechRecognitionTask) {
    onCancelled(task.error)
  }
}

final class MacSpeechRuntime {
  private let queue = DispatchQueue(label: "com.ai-interviewer.mac-speech")
  private var generation: UInt64 = 0
  private var recognizer: SFSpeechRecognizer?
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var recognitionTask: SFSpeechRecognitionTask?
  private var taskDelegate: MacSpeechTaskDelegate?
  private var segmentState = MacSpeechSegmentState()
  private let pcmBacklog = MacSpeechPcmBacklog()
  private var pcmSequence: UInt64 = 0
  private var segmentReceivedFinal = false
  /// 中文：当前识别段是否已经产生过可见文本；用于区分正常空段结束和真实失败。
  private var segmentReceivedTranscript = false
  /// 中文：当前识别段是否因用户发送而提前封存；该场景不应制造“无 final”错误。
  private var segmentSealedForQuestionSend = false
  private var sessionId = ""
  private var segmentRevision: UInt64 = 0
  private var finalizeTimer: DispatchSourceTimer?
  private var sink: MacSpeechEventSink?
  private var lastTranscript = ""
  /// 中文：当前分段已经交付的最终事件；正常停止时作为终态快照返回。
  private var lastFinalEvent: MacSpeechTranscriptEvent?
  /// 中文：正常停止是否正在等待 Apple Speech 完成当前识别请求。
  private var gracefulStopRequested = false
  /// 中文：正常停止等待的唤醒信号；只在运行时串行队列内读写。
  private var gracefulStopWaiter: DispatchSemaphore?
  /// 中文：Apple Speech 完成回调确认的停止结果。
  private var gracefulStopResult: MacSpeechTranscriptEvent?
  private var silenceSeconds = 1.2
  private var running = false
  /// 中文：当前会话是否由公共音频管道推送；外部模式禁止原生再次采集。
  private var acceptsExternalAudio = false

  func start(config: MacSpeechRuntimeConfig, sink: MacSpeechEventSink) -> Error? {
    queue.sync {
      if running { return nil }
      generation += 1
      self.sink = sink
      silenceSeconds = max(0.1, (config.autoCommitSilenceMs ?? 1200) / 1000)
      segmentState.reset()
      sessionId = UUID().uuidString
      pcmBacklog.clear()
      pcmSequence = 0
      lastTranscript = ""
      lastFinalEvent = nil
      gracefulStopRequested = false
      gracefulStopWaiter = nil
      gracefulStopResult = nil
      guard config.inputMode == "external_audio" else {
        cleanup()
        return runtimeError("external_audio_required")
      }
      acceptsExternalAudio = true

      let recognizer = config.language.flatMap {
        SFSpeechRecognizer(locale: Locale(identifier: $0))
      } ?? SFSpeechRecognizer()
      guard let recognizer else {
        return runtimeError("speech_recognizer_unavailable")
      }
      self.recognizer = recognizer
      let sampleRate = config.sampleRate ?? 16_000
      let channels = config.channels ?? 1
      guard
        sampleRate > 0,
        channels > 0,
        channels <= 8,
        sampleRate > 0,
        channels > 0,
        channels <= 8
      else {
        cleanup()
        return runtimeError("external_audio_format_unavailable")
      }
      running = true
      startRecognitionSegment(generation: generation)
      return nil
    }
  }

  /// 在发送边界原子退休当前识别段；保持音频引擎运行并返回退休水位。
  func rotateTranscriptSegmentAtSend() -> MacSpeechTranscriptBoundary? {
    queue.sync {
      guard running, !sessionId.isEmpty, segmentState.segmentId > 0 else {
        return nil
      }
      let boundary = MacSpeechTranscriptBoundary(
        sessionId: sessionId,
        segmentId: segmentState.segmentId
      )
      if segmentState.phase == .active {
        segmentSealedForQuestionSend = true
        sealCurrentSegment(generation: generation)
      }
      return boundary
    }
  }

  func update(silenceMs: Double) {
    queue.sync {
      silenceSeconds = max(0.1, silenceMs / 1000)
      if running && segmentState.phase == .active && !lastTranscript.isEmpty {
        scheduleFinalize(generation: generation)
      }
    }
  }

  /// 接收公共音频管道发送的一个 WAV/PCM16 片段，并进入同一 Speech request。
  func sendAudio(
    /// 中文：公共音频来源产生的 WAV 或原始 PCM16 字节。
    data: Data,
    /// 中文：发送片段声明的采样率，必须与启动配置一致。
    sampleRate: Double,
    /// 中文：发送片段声明的声道数，必须与启动配置一致。
    channels: UInt32,
    /// 中文：发送片段位深；当前原生解码只接受 PCM16。
    bitDepth: UInt32
  ) -> Error? {
    queue.sync {
      guard running else { return runtimeError("speech_not_running") }
      guard acceptsExternalAudio else {
        return runtimeError("external_audio_not_enabled")
      }
      guard
        sampleRate > 0,
        channels > 0,
        channels <= 8,
        bitDepth == 16,
        let buffer = decodeExternalAudio(
          data: data,
          sampleRate: sampleRate,
          channels: channels,
          bitDepth: bitDepth
        )
      else {
        return runtimeError("invalid_external_audio")
      }
      consumeAudioBuffer(buffer, generation: generation)
      return nil
    }
  }

  /// 正常结束当前识别请求，并在有限等待内保留 Apple Speech 最后一条结果。
  func stop() -> MacSpeechTranscriptEvent? {
    let shouldWait = queue.sync { () -> Bool in
      guard running else { return false }
      gracefulStopRequested = true
      gracefulStopResult = nil
      let waiter = DispatchSemaphore(value: 0)
      gracefulStopWaiter = waiter
      if segmentState.phase == .active {
        sealCurrentSegment(generation: generation)
      } else if segmentState.phase == .finishing {
        request?.endAudio()
      }
      return true
    }

    if shouldWait {
      // 中文：Apple Speech 回调可能受系统服务调度影响，停止最多等待 1500ms；
      // 超时仍使用已收到的 final/partial，随后释放原生资源。
      _ = queue.sync {
        gracefulStopWaiter
      }?.wait(timeout: .now() + 1.5)
    }

    return queue.sync {
      let fallbackText = lastTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
      let result =
        gracefulStopResult ??
        lastFinalEvent ??
        (fallbackText.isEmpty
          ? nil
          : MacSpeechTranscriptEvent(
              sessionId: sessionId,
              segmentId: segmentState.segmentId,
              revision: segmentRevision + 1,
              kind: "final",
              text: fallbackText
            ))
      generation += 1
      cleanup()
      gracefulStopWaiter = nil
      gracefulStopResult = nil
      return result
    }
  }

  /// 立即取消当前识别请求，不等待 Apple Speech 的最终回调。
  func cancel() {
    queue.sync {
      generation += 1
      cleanup()
    }
  }

  /// 创建下一识别段；只有 completed 或首次 idle 状态允许调用。
  private func startRecognitionSegment(generation expectedGeneration: UInt64) {
    guard
      running,
      self.generation == expectedGeneration,
      let recognizer,
      let segmentId = segmentState.beginNextSegment()
    else { return }

    let segmentRequest = SFSpeechAudioBufferRecognitionRequest()
    segmentRequest.shouldReportPartialResults = true
    segmentReceivedFinal = false
    segmentReceivedTranscript = false
    segmentSealedForQuestionSend = false
    segmentRevision = 0
    lastTranscript = ""
    lastFinalEvent = nil
    let delegate = MacSpeechTaskDelegate(
      onPartial: { [weak self] text in
        self?.queue.async {
          self?.handlePartial(text, segmentId: segmentId, generation: expectedGeneration)
        }
      },
      onFinal: { [weak self] text in
        self?.queue.async {
          self?.handleFinal(text, segmentId: segmentId, generation: expectedGeneration)
        }
      },
      onCompleted: { [weak self] successful, error in
        self?.queue.async {
          self?.handleCompleted(
            successful: successful,
            error: error,
            segmentId: segmentId,
            generation: expectedGeneration
          )
        }
      },
      onCancelled: { [weak self] error in
        self?.queue.async {
          guard let self, self.running, self.generation == expectedGeneration else { return }
          if let error { self.emitError(error) }
        }
      }
    )
    request = segmentRequest
    taskDelegate = delegate
    recognitionTask = recognizer.recognitionTask(with: segmentRequest, delegate: delegate)

    for chunk in pcmBacklog.drain() {
      segmentRequest.append(chunk.buffer)
    }
  }

  private func handlePartial(
    _ text: String,
    segmentId: UInt64,
    generation expectedGeneration: UInt64
  ) {
    guard
      running,
      generation == expectedGeneration,
      segmentState.segmentId == segmentId,
      segmentState.phase == .active || segmentState.phase == .finishing
    else { return }
    lastTranscript = text
    segmentReceivedTranscript = !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    _ = emitTranscript(
      text,
      kind: "partial",
      segmentId: segmentId,
      callback: sink?.partial
    )
    if segmentState.phase == .active {
      scheduleFinalize(generation: expectedGeneration)
    }
  }

  private func handleFinal(
    _ text: String,
    segmentId: UInt64,
    generation expectedGeneration: UInt64
  ) {
    guard
      running,
      generation == expectedGeneration,
      segmentState.segmentId == segmentId,
      !segmentReceivedFinal
    else { return }
    cancelFinalizeTimer()
    segmentReceivedFinal = true
    segmentReceivedTranscript = !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    if let event = emitFinal(text, segmentId: segmentId) {
      lastFinalEvent = event
    }
  }

  private func handleCompleted(
    successful: Bool,
    error: Error?,
    segmentId: UInt64,
    generation expectedGeneration: UInt64
  ) {
    guard
      running,
      generation == expectedGeneration,
      segmentState.segmentId == segmentId,
      segmentState.phase == .finishing
    else { return }
    if gracefulStopRequested {
      if !segmentReceivedFinal && !lastTranscript.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        lastFinalEvent = emitFinal(lastTranscript, segmentId: segmentId)
      }
      gracefulStopResult = lastFinalEvent
      gracefulStopWaiter?.signal()
      return
    }
    if segmentSealedForQuestionSend {
      // 中文：发送边界主动调用 endAudio；Apple 可能用 error/unsuccessful
      // 完成旧 request，这不是当前 STT 会话故障，不能关闭持续监听。
    } else if let error {
      emitError(error)
    } else if !successful {
      emitError(runtimeError("speech_recognition_failed"))
    } else if !segmentReceivedFinal && segmentReceivedTranscript {
      emitError(runtimeError("recognition_finished_without_final"))
    }
    guard segmentState.completeFinishingSegment() else { return }
    recognitionTask = nil
    taskDelegate = nil
    request = nil
    startRecognitionSegment(generation: expectedGeneration)
  }

  /// 静音只结束当前 request；下一 task 必须等待 didFinishSuccessfully。
  private func sealCurrentSegment(generation expectedGeneration: UInt64) {
    guard
      running,
      generation == expectedGeneration,
      segmentState.sealActiveSegment(),
      let request
    else { return }
    cancelFinalizeTimer()
    request.endAudio()
  }

  private func consumeAudioBuffer(
    _ buffer: AVAudioPCMBuffer,
    generation expectedGeneration: UInt64
  ) {
    guard running, generation == expectedGeneration else { return }
    if segmentState.phase == .active {
      request?.append(buffer)
      return
    }
    if segmentState.phase == .finishing {
      pcmSequence += 1
      let duration = Double(buffer.frameLength) / buffer.format.sampleRate
      let overflow = pcmBacklog.append(
        BufferedPcmChunk(
          sequence: pcmSequence,
          buffer: buffer,
          durationSeconds: duration
        )
      )
      if let overflow {
        emitError(runtimeError(overflow))
      }
    }
  }

  private func scheduleFinalize(generation expectedGeneration: UInt64) {
    cancelFinalizeTimer()
    let timer = DispatchSource.makeTimerSource(queue: queue)
    timer.schedule(deadline: .now() + silenceSeconds)
    timer.setEventHandler { [weak self] in
      guard
        let self,
        self.running,
        self.generation == expectedGeneration,
        self.segmentState.phase == .active,
        !self.lastTranscript.isEmpty
      else { return }
      self.sealCurrentSegment(generation: expectedGeneration)
    }
    finalizeTimer = timer
    timer.resume()
  }

  /// WAV 解析后的有效音频区间与格式；仅在运行时串行队列内短暂使用。
  private struct ExternalWavPayload {
    /// data chunk 中的交错 PCM16 负载。
    let data: Data
    /// WAV fmt chunk 声明的采样率。
    let sampleRate: Double
    /// WAV fmt chunk 声明的声道数。
    let channels: UInt32
    /// WAV fmt chunk 声明的位深。
    let bitDepth: UInt32
  }

  /// 把公共统一音频输入解码为 Apple Speech 可消费的 Float32 单声道 buffer。
  private func decodeExternalAudio(
    /// 中文：公共来源发送的 WAV 或原始 PCM16 数据。
    data: Data,
    /// 中文：公共来源声明的采样率。
    sampleRate: Double,
    /// 中文：公共来源声明的声道数。
    channels: UInt32,
    /// 中文：公共来源声明的位深。
    bitDepth: UInt32
  ) -> AVAudioPCMBuffer? {
    guard !data.isEmpty else { return nil }
    var pcmData = data
    if let wav = parseWavPayload(data) {
      guard
        wav.channels == channels,
        wav.bitDepth == bitDepth,
        abs(wav.sampleRate - sampleRate) < 0.5
      else { return nil }
      pcmData = wav.data
    } else if data.count < 4 || readASCII(data, offset: 0, length: 4) == "RIFF" {
      // 中文：看起来像 WAV 但结构不完整时不能把头部误当 PCM 数据。
      return nil
    }

    let bytesPerFrame = Int(channels) * 2
    guard bytesPerFrame > 0, pcmData.count % bytesPerFrame == 0 else {
      return nil
    }
    let frameCount = pcmData.count / bytesPerFrame
    guard
      let format = AVAudioFormat(
        commonFormat: .pcmFormatFloat32,
        sampleRate: sampleRate,
        channels: 1,
        interleaved: false
      ),
      let buffer = AVAudioPCMBuffer(
        pcmFormat: format,
        frameCapacity: AVAudioFrameCount(frameCount)
      ),
      let target = buffer.floatChannelData
    else { return nil }
    buffer.frameLength = AVAudioFrameCount(frameCount)

    pcmData.withUnsafeBytes { rawBuffer in
      guard let bytes = rawBuffer.bindMemory(to: UInt8.self).baseAddress else {
        return
      }
      for frame in 0..<frameCount {
        var mixedSample: Float = 0
        for channel in 0..<Int(channels) {
          let offset = (frame * Int(channels) + channel) * 2
          let bits = UInt16(bytes[offset]) | (UInt16(bytes[offset + 1]) << 8)
          // 中文：公共协议是有符号 PCM16，Apple Speech 输入统一为 [-1, 1] Float32。
          mixedSample += Float(Int16(bitPattern: bits)) / 32768.0
        }
        // 中文：多声道来源先混成单声道，避免把 Provider 协议格式直接泄漏给 Speech。
        target[0][frame] = mixedSample / Float(channels)
      }
    }
    return buffer
  }

  /// 解析标准 RIFF/WAVE 的 fmt 与 data chunk，兼容扩展 chunk 和奇数字节填充。
  private func parseWavPayload(_ data: Data) -> ExternalWavPayload? {
    guard
      data.count >= 12,
      readASCII(data, offset: 0, length: 4) == "RIFF",
      readASCII(data, offset: 8, length: 4) == "WAVE"
    else { return nil }

    var cursor = 12
    var formatTag: UInt16?
    var sampleRate: Double?
    var channels: UInt32?
    var bitDepth: UInt32?
    var pcmData: Data?
    while cursor + 8 <= data.count {
      guard
        let chunkId = readASCII(data, offset: cursor, length: 4),
        let chunkSize = readUInt32LE(data, offset: cursor + 4)
      else { return nil }
      let payloadStart = cursor + 8
      let payloadLength = Int(chunkSize)
      let payloadEnd = payloadStart + payloadLength
      guard payloadLength >= 0, payloadEnd <= data.count else { return nil }
      if chunkId == "fmt ", payloadLength >= 16 {
        formatTag = readUInt16LE(data, offset: payloadStart)
        channels = readUInt16LE(data, offset: payloadStart + 2).map(UInt32.init)
        sampleRate = readUInt32LE(data, offset: payloadStart + 4).map(Double.init)
        bitDepth = readUInt16LE(data, offset: payloadStart + 14).map(UInt32.init)
      } else if chunkId == "data", pcmData == nil {
        pcmData = data.subdata(in: payloadStart..<payloadEnd)
      }
      cursor = payloadEnd + (payloadLength % 2)
    }
    guard
      formatTag == 1,
      let sampleRate,
      let channels,
      let bitDepth,
      let pcmData
    else { return nil }
    return ExternalWavPayload(
      data: pcmData,
      sampleRate: sampleRate,
      channels: channels,
      bitDepth: bitDepth
    )
  }

  /// 按小端序读取无符号 16 位数。
  private func readUInt16LE(_ data: Data, offset: Int) -> UInt16? {
    guard offset >= 0, offset + 2 <= data.count else { return nil }
    return UInt16(data[offset]) | (UInt16(data[offset + 1]) << 8)
  }

  /// 按小端序读取无符号 32 位数。
  private func readUInt32LE(_ data: Data, offset: Int) -> UInt32? {
    guard offset >= 0, offset + 4 <= data.count else { return nil }
    return UInt32(data[offset]) |
      (UInt32(data[offset + 1]) << 8) |
      (UInt32(data[offset + 2]) << 16) |
      (UInt32(data[offset + 3]) << 24)
  }

  /// 读取 WAV chunk 标识；非 ASCII 标识一律视为非法输入。
  private func readASCII(
    _ data: Data,
    offset: Int,
    length: Int
  ) -> String? {
    guard offset >= 0, length >= 0, offset + length <= data.count else {
      return nil
    }
    return String(
      data: data.subdata(in: offset..<(offset + length)),
      encoding: .ascii
    )
  }

  private func cancelFinalizeTimer() {
    finalizeTimer?.setEventHandler {}
    finalizeTimer?.cancel()
    finalizeTimer = nil
  }

  private func cleanup() {
    cancelFinalizeTimer()
    request?.endAudio()
    recognitionTask?.cancel()
    recognitionTask = nil
    taskDelegate = nil
    request = nil
    recognizer = nil
    segmentState.reset()
    pcmBacklog.clear()
    running = false
    sink = nil
    lastTranscript = ""
    gracefulStopRequested = false
    lastFinalEvent = nil
    segmentReceivedTranscript = false
    segmentSealedForQuestionSend = false
    acceptsExternalAudio = false
  }

  private func emitFinal(_ text: String, segmentId: UInt64) -> MacSpeechTranscriptEvent? {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { return nil }
    return emitTranscript(
      trimmed,
      kind: "final",
      segmentId: segmentId,
      callback: sink?.final
    )
  }

  private func emitTranscript(
    _ text: String,
    kind: String,
    segmentId: UInt64,
    callback: MacSpeechTextCallback?
  ) -> MacSpeechTranscriptEvent? {
    segmentRevision += 1
    let event = MacSpeechTranscriptEvent(
      sessionId: sessionId,
      segmentId: segmentId,
      revision: segmentRevision,
      kind: kind,
      text: text
    )
    guard
      let data = try? JSONEncoder().encode(event),
      let json = String(data: data, encoding: .utf8)
    else { return nil }
    emit(json, callback: callback)
    return event
  }

  private func emitError(_ error: Error) {
    let message = error.localizedDescription.lowercased()
    let reason = message.contains("network")
      ? "speech_service_network_unavailable"
      : error.localizedDescription
    let payload = MacSpeechRuntimeError(
      code: "retryable",
      reason: reason,
      message: error.localizedDescription
    )
    guard
      let data = try? JSONEncoder().encode(payload),
      let json = String(data: data, encoding: .utf8)
    else { return }
    emit(json, callback: sink?.error)
  }

  private func emit(_ text: String, callback: MacSpeechTextCallback?) {
    text.withCString { callback?($0, sink?.context) }
  }

  private func runtimeError(_ message: String) -> Error {
    NSError(
      domain: "MacSpeechRuntime",
      code: 1,
      userInfo: [NSLocalizedDescriptionKey: message]
    )
  }
}
