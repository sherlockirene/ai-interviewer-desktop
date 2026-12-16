### Step 2.2 — 语音转文本（STT）模块（已完成）

#### Overview
实现 batch STT 转写。

#### Goal
输入音频输出带时间戳文本，接口可替换。

#### Implementation Plan
- 接入至少 1 个 STT 引擎
- 输出结构含时间戳
- 类型与服务设计需预留 streaming 扩展点（但不实现）

#### Test Acceptance
- 单元测试（mock provider）：输入音频→输出文本（含时间戳）
- 多 provider 扩展能力可测试

#### 约束与假设
- 不实现 streaming STT
- 作为输入层，不耦合 AI 推理

---
