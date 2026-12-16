### Step 5.4 — Streaming STT 的真实 Provider 接入与验证（已完成）

#### Overview
接入至少一个真实 streaming provider 并可验证。

#### Goal
streaming 可启停、可回退，batch 保持可用。

#### Implementation Plan
- 真实 provider 实现 SttStreamingProvider
- streaming error 映射为产品级状态
- streaming 策略默认 batch_only

#### Test Acceptance
- 单元测试：start/stop/error
- Application：streaming on/off 与回退
- 手动验证：启停/partial/final/回退

#### 约束与假设
- UI 不感知 provider 细节

---
