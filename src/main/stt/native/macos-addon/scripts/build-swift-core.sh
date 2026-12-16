#!/usr/bin/env bash
# 按 node-gyp 目标架构构建 Swift 静态核心，不推断或交叉编译其他架构。

set -euo pipefail

TARGET_ARCH="${1:?target architecture is required}"
OUTPUT_PATH="${2:?output path is required}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

case "${TARGET_ARCH}" in
  arm64) SWIFT_ARCH="arm64" ;;
  x64) SWIFT_ARCH="x86_64" ;;
  *)
    echo "Unsupported macOS Speech target architecture: ${TARGET_ARCH}" >&2
    exit 1
    ;;
esac

mkdir -p "$(dirname "${OUTPUT_PATH}")"
xcrun swiftc \
  "${ROOT_DIR}/swift/MacSpeechModels.swift" \
  "${ROOT_DIR}/swift/MacSpeechAuthorization.swift" \
  "${ROOT_DIR}/swift/MacSpeechDevices.swift" \
  "${ROOT_DIR}/swift/MacSpeechSegmentState.swift" \
  "${ROOT_DIR}/swift/MacSpeechPcmBacklog.swift" \
  "${ROOT_DIR}/swift/MacSpeechRuntime.swift" \
  "${ROOT_DIR}/swift/MacSpeechFileTranscriber.swift" \
  "${ROOT_DIR}/swift/MacSpeechExports.swift" \
  -parse-as-library \
  -emit-library \
  -static \
  -target "${SWIFT_ARCH}-apple-macosx12.0" \
  -o "${OUTPUT_PATH}"
