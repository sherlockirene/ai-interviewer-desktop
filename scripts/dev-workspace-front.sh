#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OS_NAME="$(uname -s)"

if [[ "${OS_NAME}" != "Darwin" ]]; then
  echo "[dev:workspace-front] 当前仅支持 macOS，检测到平台：${OS_NAME}" >&2
  exit 1
fi

echo "[dev:workspace-front] 检测到 macOS，启动桌面端（dev:stt）"
pnpm -C "${ROOT_DIR}" dev:stt
