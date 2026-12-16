// 使用固定 WAV 对照验证 Apple Speech URL 与 PCM buffer 回调，不经过 Electron。
import AVFoundation
import Foundation
import Speech

/// 探针输出的原始事件；仅用于用户主动运行的本地测试，可包含转写原文。
struct ProbeEvent: Codable {
  let sequence: Int
  let elapsedMs: Int
  let mode: String
  let kind: String
  let text: String?
  let isFinal: Bool?
  let taskState: Int?
  let taskStateName: String?
  let processedAudioSeconds: Double?
  let success: Bool?
  let inputFrames: Int64?
  let sampleRate: Double?
  let channelCount: Int?
  let segmentId: Int?
  let chunkSequence: Int?
  let backlogFrames: Int64?
  let activeTaskCount: Int?
  let error: String?
  let errorDomain: String?
  let errorCode: Int?
}

final class EventWriter {
  private let lock = NSLock()
  private let handle: FileHandle
  private let startedAt = Date()
  private var sequence = 0

  init(path: String) throws {
    FileManager.default.createFile(atPath: path, contents: nil)
    guard let handle = FileHandle(forWritingAtPath: path) else {
      throw NSError(domain: "MacSpeechFileProbe", code: 1)
    }
    self.handle = handle
  }

  func write(
    mode: String,
    kind: String,
    text: String? = nil,
    isFinal: Bool? = nil,
    taskState: SFSpeechRecognitionTaskState? = nil,
    processedAudioSeconds: Double? = nil,
    success: Bool? = nil,
    inputFrames: Int64? = nil,
    sampleRate: Double? = nil,
    channelCount: Int? = nil,
    segmentId: Int? = nil,
    chunkSequence: Int? = nil,
    backlogFrames: Int64? = nil,
    activeTaskCount: Int? = nil,
    error: Error? = nil,
    errorMessage: String? = nil
  ) {
    lock.lock()
    defer { lock.unlock() }
    sequence += 1
    let nsError = error as NSError?
    let event = ProbeEvent(
      sequence: sequence,
      elapsedMs: Int(Date().timeIntervalSince(startedAt) * 1000),
      mode: mode,
      kind: kind,
      text: text,
      isFinal: isFinal,
      taskState: taskState.map { Int($0.rawValue) },
      taskStateName: taskState.map(taskStateLabel),
      processedAudioSeconds: processedAudioSeconds,
      success: success,
      inputFrames: inputFrames,
      sampleRate: sampleRate,
      channelCount: channelCount,
      segmentId: segmentId,
      chunkSequence: chunkSequence,
      backlogFrames: backlogFrames,
      activeTaskCount: activeTaskCount,
      error: nsError?.localizedDescription ?? errorMessage,
      errorDomain: nsError?.domain,
      errorCode: nsError?.code
    )
    guard
      let data = try? JSONEncoder().encode(event),
      let newline = "\n".data(using: .utf8)
    else { return }
    handle.write(data)
    handle.write(newline)
    try? handle.synchronize()
  }
}

func taskStateLabel(_ state: SFSpeechRecognitionTaskState) -> String {
  switch state {
  case .starting: return "starting"
  case .running: return "running"
  case .finishing: return "finishing"
  case .canceling: return "canceling"
  case .completed: return "completed"
  @unknown default: return "unknown"
  }
}

/// 使用 Apple delegate 原样记录假设、final 和任务终态。
final class ProbeDelegate: NSObject, SFSpeechRecognitionTaskDelegate {
  private let mode: String
  private let writer: EventWriter
  private let segmentId: Int?
  private let terminalLock = NSLock()
  private var terminalReached = false

  init(mode: String, writer: EventWriter, segmentId: Int? = nil) {
    self.mode = mode
    self.writer = writer
    self.segmentId = segmentId
  }

  func speechRecognitionDidDetectSpeech(_ task: SFSpeechRecognitionTask) {
    writer.write(mode: mode, kind: "speech-detected", taskState: task.state, segmentId: segmentId)
  }

  func speechRecognitionTaskFinishedReadingAudio(_ task: SFSpeechRecognitionTask) {
    writer.write(mode: mode, kind: "finished-reading-audio", taskState: task.state, segmentId: segmentId)
  }

  func speechRecognitionTask(
    _ task: SFSpeechRecognitionTask,
    didProcessAudioDuration duration: TimeInterval
  ) {
    writer.write(
      mode: mode,
      kind: "audio-processed",
      taskState: task.state,
      processedAudioSeconds: duration,
      segmentId: segmentId
    )
  }

  func speechRecognitionTask(
    _ task: SFSpeechRecognitionTask,
    didHypothesizeTranscription transcription: SFTranscription
  ) {
    writer.write(
      mode: mode,
      kind: "partial",
      text: transcription.formattedString,
      isFinal: false,
      taskState: task.state,
      segmentId: segmentId
    )
  }

  func speechRecognitionTask(
    _ task: SFSpeechRecognitionTask,
    didFinishRecognition recognitionResult: SFSpeechRecognitionResult
  ) {
    writer.write(
      mode: mode,
      kind: "final",
      text: recognitionResult.bestTranscription.formattedString,
      isFinal: recognitionResult.isFinal,
      taskState: task.state,
      segmentId: segmentId
    )
  }

  func speechRecognitionTask(
    _ task: SFSpeechRecognitionTask,
    didFinishSuccessfully successfully: Bool
  ) {
    writer.write(
      mode: mode,
      kind: "completed",
      taskState: task.state,
      success: successfully,
      segmentId: segmentId,
      error: task.error,
      errorMessage: successfully ? nil : "finished_unsuccessfully"
    )
    finishOnce()
  }

  func speechRecognitionTaskWasCancelled(_ task: SFSpeechRecognitionTask) {
    writer.write(
      mode: mode,
      kind: "cancelled",
      taskState: task.state,
      segmentId: segmentId,
      error: task.error
    )
    finishOnce()
  }

  func wait(for task: SFSpeechRecognitionTask, timeoutSeconds: Double) {
    let deadline = Date().addingTimeInterval(timeoutSeconds)
    while !isTerminal && Date() < deadline {
      _ = RunLoop.current.run(
        mode: .default,
        before: min(deadline, Date().addingTimeInterval(0.05))
      )
    }
    if !isTerminal {
      writer.write(
        mode: mode,
        kind: "timeout",
        taskState: task.state,
        segmentId: segmentId,
        error: task.error
      )
      task.cancel()
      let cancelDeadline = Date().addingTimeInterval(2)
      while !isTerminal && Date() < cancelDeadline {
        _ = RunLoop.current.run(
          mode: .default,
          before: min(cancelDeadline, Date().addingTimeInterval(0.05))
        )
      }
    }
  }

  private var isTerminal: Bool {
    terminalLock.lock()
    defer { terminalLock.unlock() }
    return terminalReached
  }

  private func finishOnce() {
    terminalLock.lock()
    defer { terminalLock.unlock() }
    guard !terminalReached else { return }
    terminalReached = true
  }
}

func resolveAuthorization() -> Bool {
  if SFSpeechRecognizer.authorizationStatus() == .authorized {
    return true
  }
  var granted = false
  var resolved = false
  SFSpeechRecognizer.requestAuthorization { status in
    granted = status == .authorized
    resolved = true
  }
  let deadline = Date().addingTimeInterval(30)
  while !resolved && Date() < deadline {
    _ = RunLoop.current.run(
      mode: .default,
      before: min(deadline, Date().addingTimeInterval(0.05))
    )
  }
  return granted
}

/// 与正式运行时一致：选择当前块能量最高的通道并复制成 Float32 单声道。
func buildMonoBuffer(from source: AVAudioPCMBuffer) throws -> AVAudioPCMBuffer {
  let format = source.format
  guard
    format.commonFormat == .pcmFormatFloat32,
    let sourceChannels = source.floatChannelData,
    let monoFormat = AVAudioFormat(
      commonFormat: .pcmFormatFloat32,
      sampleRate: format.sampleRate,
      channels: 1,
      interleaved: false
    ),
    let monoBuffer = AVAudioPCMBuffer(
      pcmFormat: monoFormat,
      frameCapacity: max(source.frameLength, 1)
    ),
    let target = monoBuffer.floatChannelData
  else {
    throw NSError(
      domain: "MacSpeechFileProbe",
      code: 2,
      userInfo: [NSLocalizedDescriptionKey: "unsupported_audio_processing_format"]
    )
  }
  monoBuffer.frameLength = source.frameLength
  let channelCount = Int(format.channelCount)
  let frameCount = Int(source.frameLength)
  var selectedChannel = 0
  var selectedEnergy: Float = -1
  for channel in 0..<channelCount {
    var energy: Float = 0
    for frame in 0..<frameCount {
      let value = sourceChannels[channel][frame]
      energy += value * value
    }
    if energy > selectedEnergy {
      selectedEnergy = energy
      selectedChannel = channel
    }
  }
  for frame in 0..<frameCount {
    target[0][frame] = sourceChannels[selectedChannel][frame]
  }
  return monoBuffer
}

func runUrlControl(
  recognizer: SFSpeechRecognizer,
  inputUrl: URL,
  writer: EventWriter
) {
  let mode = "url-control"
  let request = SFSpeechURLRecognitionRequest(url: inputUrl)
  request.shouldReportPartialResults = true
  let delegate = ProbeDelegate(mode: mode, writer: writer)
  let task = recognizer.recognitionTask(with: request, delegate: delegate)
  writer.write(mode: mode, kind: "task-started", taskState: task.state)
  delegate.wait(for: task, timeoutSeconds: 30)
}

func runPcmRuntime(
  recognizer: SFSpeechRecognizer,
  inputUrl: URL,
  writer: EventWriter
) throws {
  let mode = "pcm-runtime"
  let audioFile = try AVAudioFile(forReading: inputUrl)
  let request = SFSpeechAudioBufferRecognitionRequest()
  request.shouldReportPartialResults = true
  let delegate = ProbeDelegate(mode: mode, writer: writer)
  let task = recognizer.recognitionTask(with: request, delegate: delegate)
  writer.write(mode: mode, kind: "task-started", taskState: task.state)

  while audioFile.framePosition < audioFile.length {
    guard
      let source = AVAudioPCMBuffer(
        pcmFormat: audioFile.processingFormat,
        frameCapacity: 4096
      )
    else { break }
    try audioFile.read(into: source)
    if source.frameLength == 0 { break }
    let buffer = try buildMonoBuffer(from: source)
    request.append(buffer)
  }
  request.endAudio()
  writer.write(mode: mode, kind: "end-audio", taskState: task.state)
  delegate.wait(for: task, timeoutSeconds: 30)
}

/// paced 模式中的 PCM 块；保存采集顺序与实际音频时长。
struct ProbePcmChunk {
  let sequence: Int
  let buffer: AVAudioPCMBuffer
  let chunkDuration: Double
}

func loadPacedChunks(from inputUrl: URL) throws -> [ProbePcmChunk] {
  let audioFile = try AVAudioFile(forReading: inputUrl)
  var chunks: [ProbePcmChunk] = []
  while audioFile.framePosition < audioFile.length {
    guard
      let source = AVAudioPCMBuffer(
        pcmFormat: audioFile.processingFormat,
        frameCapacity: 4096
      )
    else { break }
    try audioFile.read(into: source)
    if source.frameLength == 0 { break }
    let buffer = try buildMonoBuffer(from: source)
    chunks.append(
      ProbePcmChunk(
        sequence: chunks.count + 1,
        buffer: buffer,
        chunkDuration: Double(buffer.frameLength) / buffer.format.sampleRate
      )
    )
  }
  return chunks
}

func runPacedSegmentation(
  recognizer: SFSpeechRecognizer,
  inputUrl: URL,
  writer: EventWriter
) throws {
  let mode = "paced-segmentation"
  let chunks = try loadPacedChunks(from: inputUrl)
  let splitIndex = max(1, Int(Double(chunks.count) * 0.6))
  let request = SFSpeechAudioBufferRecognitionRequest()
  request.shouldReportPartialResults = true
  let firstDelegate = ProbeDelegate(mode: mode, writer: writer, segmentId: 1)
  let firstTask = recognizer.recognitionTask(with: request, delegate: firstDelegate)
  writer.write(
    mode: mode,
    kind: "task-started",
    taskState: firstTask.state,
    segmentId: 1,
    activeTaskCount: 1
  )
  for chunk in chunks[..<splitIndex] {
    request.append(chunk.buffer)
    writer.write(
      mode: mode,
      kind: "pcm-appended",
      segmentId: 1,
      chunkSequence: chunk.sequence
    )
    let chunkDuration = chunk.chunkDuration
    Thread.sleep(forTimeInterval: chunkDuration)
  }
  request.endAudio()

  // 第一段 finishing 时继续模拟采集，但只进入 backlog，不创建重叠 task。
  let backlog = Array(chunks[splitIndex...])
  var backlogFrames: Int64 = 0
  for chunk in backlog {
    backlogFrames += Int64(chunk.buffer.frameLength)
    writer.write(
      mode: mode,
      kind: "pcm-buffered",
      segmentId: 1,
      chunkSequence: chunk.sequence,
      backlogFrames: backlogFrames,
      activeTaskCount: 1
    )
    let chunkDuration = chunk.chunkDuration
    Thread.sleep(forTimeInterval: chunkDuration)
  }
  firstDelegate.wait(for: firstTask, timeoutSeconds: 30)

  let secondRequest = SFSpeechAudioBufferRecognitionRequest()
  secondRequest.shouldReportPartialResults = true
  let secondDelegate = ProbeDelegate(mode: mode, writer: writer, segmentId: 2)
  let secondTask = recognizer.recognitionTask(with: secondRequest, delegate: secondDelegate)
  writer.write(
    mode: mode,
    kind: "task-started",
    taskState: secondTask.state,
    segmentId: 2,
    backlogFrames: backlogFrames,
    activeTaskCount: 1
  )
  for chunk in backlog {
    secondRequest.append(chunk.buffer)
    writer.write(
      mode: mode,
      kind: "backlog-replayed",
      segmentId: 2,
      chunkSequence: chunk.sequence,
      activeTaskCount: 1
    )
  }
  secondRequest.endAudio()
  secondDelegate.wait(for: secondTask, timeoutSeconds: 30)
}

let arguments = CommandLine.arguments
guard arguments.count == 3 else {
  fputs("usage: MacSpeechFileProbe <input.wav> <output.ndjson>\n", stderr)
  exit(64)
}
let inputUrl = URL(fileURLWithPath: arguments[1])
let outputPath = arguments[2]
guard resolveAuthorization() else {
  fputs("Speech recognition permission was not granted\n", stderr)
  exit(77)
}
guard let recognizer = SFSpeechRecognizer() else {
  fputs("Speech recognizer is unavailable\n", stderr)
  exit(69)
}

do {
  let writer = try EventWriter(path: outputPath)
  let metadataFile = try AVAudioFile(forReading: inputUrl)
  writer.write(
    mode: "probe",
    kind: "input",
    inputFrames: metadataFile.length,
    sampleRate: metadataFile.processingFormat.sampleRate,
    channelCount: Int(metadataFile.processingFormat.channelCount)
  )
  runUrlControl(recognizer: recognizer, inputUrl: inputUrl, writer: writer)
  Thread.sleep(forTimeInterval: 0.25)
  try runPcmRuntime(recognizer: recognizer, inputUrl: inputUrl, writer: writer)
  Thread.sleep(forTimeInterval: 0.25)
  try runPacedSegmentation(recognizer: recognizer, inputUrl: inputUrl, writer: writer)
} catch {
  fputs("Probe failed: \(error.localizedDescription)\n", stderr)
  exit(1)
}
