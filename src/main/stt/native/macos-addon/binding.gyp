{
  "targets": [
    {
      "target_name": "macSpeechNative",
      "sources": ["src/MacSpeechAddon.mm"],
      "include_dirs": ["<!@(node -p \"require('node-addon-api').include\")"],
      "dependencies": ["<!(node -p \"require('node-addon-api').gyp\")"],
      "defines": ["NAPI_DISABLE_CPP_EXCEPTIONS"],
      "actions": [
        {
          "action_name": "build_swift_core",
          "inputs": [
            "swift/MacSpeechModels.swift",
            "swift/MacSpeechAuthorization.swift",
            "swift/MacSpeechDevices.swift",
            "swift/MacSpeechSegmentState.swift",
            "swift/MacSpeechPcmBacklog.swift",
            "swift/MacSpeechRuntime.swift",
            "swift/MacSpeechFileTranscriber.swift",
            "swift/MacSpeechExports.swift",
            "scripts/build-swift-core.sh"
          ],
          "outputs": ["<(PRODUCT_DIR)/libMacSpeechCore.a"],
          "action": [
            "bash",
            "scripts/build-swift-core.sh",
            "<(target_arch)",
            "<(PRODUCT_DIR)/libMacSpeechCore.a"
          ]
        }
      ],
      "libraries": [
        "<(PRODUCT_DIR)/libMacSpeechCore.a",
        "-framework Speech",
        "-framework AVFoundation",
        "-framework CoreAudio"
      ],
      "xcode_settings": {
        "CLANG_CXX_LANGUAGE_STANDARD": "c++20",
        "MACOSX_DEPLOYMENT_TARGET": "12.0",
        "OTHER_LDFLAGS": ["-Wl,-rpath,/usr/lib/swift", "-L/usr/lib/swift"]
      }
    }
  ]
}
