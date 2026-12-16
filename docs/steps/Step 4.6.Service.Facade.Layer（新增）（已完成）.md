### Step 4.6 — Service Facade Layer（新增）（已完成）

#### Overview
建立 UI Application Layer 的唯一依赖（Facade）。

#### Goal
以稳定、可 mock 的接口隐藏 IPC/Provider 细节。

#### Implementation Plan
- 定义 Facade 接口与 thin adapter
- Application 仅依赖 Facade 接口

#### Test Acceptance
- 单元测试：Facade 调用与输入输出稳定
- 半集成测试：mock Main Service 的异常路径

#### 约束与假设
- Facade 不含业务决策与状态机

---
