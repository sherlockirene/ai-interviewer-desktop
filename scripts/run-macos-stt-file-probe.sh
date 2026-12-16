#!/usr/bin/env bash
# 构建独立签名探针并由用户主动运行；不会被普通自动测试调用。

set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "macOS Speech file probe only runs on macOS" >&2
  exit 69
fi

if [[ "${1:-}" == "--" ]]; then
  shift
fi

INPUT_PATH="${1:?usage: pnpm test:macos-stt-native -- /absolute/path/to/input.wav}"
if [[ ! -f "${INPUT_PATH}" ]]; then
  echo "WAV file not found: ${INPUT_PATH}" >&2
  exit 66
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_DIR="${ROOT_DIR}/native-build/macos-stt-file-probe"
APP_PATH="${BUILD_DIR}/MacSpeechFileProbe.app"
EXECUTABLE_PATH="${APP_PATH}/Contents/MacOS/MacSpeechFileProbe"
OUTPUT_PATH="${BUILD_DIR}/events.ndjson"

rm -rf "${APP_PATH}"
mkdir -p "${APP_PATH}/Contents/MacOS"
cp "${ROOT_DIR}/scripts/macos-stt-file-probe/Info.plist" "${APP_PATH}/Contents/Info.plist"
xcrun swiftc \
  "${ROOT_DIR}/scripts/macos-stt-file-probe/MacSpeechFileProbe.swift" \
  -framework AVFoundation \
  -framework Speech \
  -o "${EXECUTABLE_PATH}"
codesign --force --sign - --identifier com.dalton-menezes.ai-interviewer.stt-file-probe "${APP_PATH}"
rm -f "${OUTPUT_PATH}"

echo "The probe may request Speech Recognition permission once." >&2
/usr/bin/open -n -W "${APP_PATH}" --args "${INPUT_PATH}" "${OUTPUT_PATH}"
echo "Probe events: ${OUTPUT_PATH}" >&2
cat "${OUTPUT_PATH}"
