// macOS Speech 长占用识别的应用自有分段生命周期。
import Foundation

/// 应用控制的识别段阶段；Apple task.state 仅用于诊断，不推进此状态。
enum MacSpeechSegmentPhase: Equatable {
  case idle
  case active
  case finishing
  case completed
}

/// 当前识别段的稳定标识和阶段，所有修改必须发生在运行时串行队列。
struct MacSpeechSegmentState {
  private(set) var phase: MacSpeechSegmentPhase = .idle
  private(set) var segmentId: UInt64 = 0

  mutating func beginNextSegment() -> UInt64? {
    guard phase == .idle || phase == .completed else { return nil }
    segmentId += 1
    phase = .active
    return segmentId
  }

  mutating func sealActiveSegment() -> Bool {
    guard phase == .active else { return false }
    phase = .finishing
    return true
  }

  mutating func completeFinishingSegment() -> Bool {
    guard phase == .finishing else { return false }
    phase = .completed
    return true
  }

  mutating func reset() {
    phase = .idle
    segmentId = 0
  }
}
