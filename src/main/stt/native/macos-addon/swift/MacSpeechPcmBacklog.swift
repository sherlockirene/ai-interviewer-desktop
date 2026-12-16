// finishing 阶段使用的有界 PCM 环形缓冲。
import AVFoundation
import Foundation

/// finishing 阶段暂存的 PCM 块；buffer 必须是调用方复制后的独立内存。
struct BufferedPcmChunk {
  let sequence: UInt64
  let buffer: AVAudioPCMBuffer
  let durationSeconds: Double
}

/// 按采集顺序保存 PCM；超限时丢弃最旧块并报告明确错误原因。
final class MacSpeechPcmBacklog {
  private let maxDurationSeconds: Double = 5
  private var chunks: [BufferedPcmChunk] = []
  private var durationSeconds: Double = 0

  @discardableResult
  func append(_ chunk: BufferedPcmChunk) -> String? {
    chunks.append(chunk)
    durationSeconds += max(0, chunk.durationSeconds)
    var overflowed = false
    while durationSeconds > maxDurationSeconds, !chunks.isEmpty {
      let removed = chunks.removeFirst()
      durationSeconds = max(0, durationSeconds - removed.durationSeconds)
      overflowed = true
    }
    return overflowed ? "audio_backlog_overflow" : nil
  }

  func drain() -> [BufferedPcmChunk] {
    let drained = chunks.sorted { $0.sequence < $1.sequence }
    clear()
    return drained
  }

  func clear() {
    chunks.removeAll(keepingCapacity: false)
    durationSeconds = 0
  }
}
