// 主程序进程内的 CoreAudio 输入设备枚举与路由选择。
import CoreAudio
import Foundation

private func audioPropertyString(
  deviceId: AudioObjectID,
  selector: AudioObjectPropertySelector
) -> String? {
  var address = AudioObjectPropertyAddress(
    mSelector: selector,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
  )
  var value: CFString?
  var size = UInt32(MemoryLayout<CFString?>.size)
  let status = withUnsafeMutablePointer(to: &value) { pointer in
    AudioObjectGetPropertyData(deviceId, &address, 0, nil, &size, pointer)
  }
  guard status == noErr else { return nil }
  return value as String?
}

private func hasInputChannels(_ deviceId: AudioObjectID) -> Bool {
  var address = AudioObjectPropertyAddress(
    mSelector: kAudioDevicePropertyStreamConfiguration,
    mScope: kAudioDevicePropertyScopeInput,
    mElement: kAudioObjectPropertyElementMain
  )
  var size: UInt32 = 0
  guard AudioObjectGetPropertyDataSize(deviceId, &address, 0, nil, &size) == noErr
  else { return false }
  let raw = UnsafeMutableRawPointer.allocate(
    byteCount: Int(size),
    alignment: MemoryLayout<AudioBufferList>.alignment
  )
  defer { raw.deallocate() }
  guard AudioObjectGetPropertyData(deviceId, &address, 0, nil, &size, raw) == noErr
  else { return false }
  let list = raw.bindMemory(to: AudioBufferList.self, capacity: 1)
  return UnsafeMutableAudioBufferListPointer(list).contains {
    $0.mNumberChannels > 0
  }
}

/// 枚举拥有输入通道且具备稳定 UID/名称的 CoreAudio 设备。
func listMacSpeechInputDevices() -> [MacSpeechInputDevice] {
  var address = AudioObjectPropertyAddress(
    mSelector: kAudioHardwarePropertyDevices,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
  )
  var size: UInt32 = 0
  let system = AudioObjectID(kAudioObjectSystemObject)
  guard AudioObjectGetPropertyDataSize(system, &address, 0, nil, &size) == noErr
  else { return [] }
  var ids = Array(
    repeating: AudioObjectID(0),
    count: Int(size) / MemoryLayout<AudioObjectID>.size
  )
  guard AudioObjectGetPropertyData(system, &address, 0, nil, &size, &ids) == noErr
  else { return [] }
  return ids.compactMap { deviceId in
    guard
      hasInputChannels(deviceId),
      let uid = audioPropertyString(
        deviceId: deviceId,
        selector: kAudioDevicePropertyDeviceUID
      ),
      let name = audioPropertyString(
        deviceId: deviceId,
        selector: kAudioDevicePropertyDeviceNameCFString
      )
    else { return nil }
    return MacSpeechInputDevice(deviceId: uid, label: name)
  }
}

func encodeMacSpeechInputDevices() -> UnsafeMutablePointer<CChar>? {
  guard
    let data = try? JSONEncoder().encode(listMacSpeechInputDevices()),
    let json = String(data: data, encoding: .utf8)
  else { return nil }
  return strdup(json)
}
