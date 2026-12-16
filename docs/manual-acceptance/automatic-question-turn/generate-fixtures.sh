#!/usr/bin/env bash
# 在 macOS 上生成可重复播放的中文停顿和续说验收样本。
set -euo pipefail

fixture_dir="$(cd "$(dirname "$0")" && pwd)"
scratch_dir="$(mktemp -d "${TMPDIR:-/tmp}/interviewer-turn-audio.XXXXXX")"
trap 'rm -rf "$scratch_dir"' EXIT

speak() {
  local name="$1" text="$2"
  say -v Tingting -o "$scratch_dir/$name.aiff" "$text"
  ffmpeg -hide_banner -loglevel error -y -i "$scratch_dir/$name.aiff" \
    -ar 16000 -ac 1 -c:a pcm_s16le "$scratch_dir/$name.wav"
}

silence() {
  local name="$1" duration="$2"
  ffmpeg -hide_banner -loglevel error -y -f lavfi \
    -i "anullsrc=r=16000:cl=mono" -t "$duration" \
    -c:a pcm_s16le "$scratch_dir/$name.wav"
}

join_audio() {
  local output="$1"
  shift
  local list="$scratch_dir/concat.txt"
  : > "$list"
  for name in "$@"; do
    printf "file '%s/%s.wav'\n" "$scratch_dir" "$name" >> "$list"
  done
  ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$list" \
    -c:a pcm_s16le "$fixture_dir/$output.wav"
}

speak whole '请介绍一下你最近参与的项目，并说明你负责了哪些工作。'
speak first '请介绍一下你最近参与的项目，'
speak rest '重点说说你负责的工作和遇到的困难。'
speak second '如果线上服务突然变慢，你会怎样排查？'
speak supplement '另外，请具体说明你如何验证自己的判断。'
silence short 0.8
silence long 4
silence followup 2.8
silence tail 4
silence empty 8
join_audio 01-one-question whole tail
join_audio 02-short-pause first short rest tail
join_audio 03-two-questions whole long second tail
join_audio 04-late-supplement whole followup supplement tail
join_audio 05-silence empty
