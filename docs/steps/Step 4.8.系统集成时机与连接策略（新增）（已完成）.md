### Step 4.8 — 系统集成时机与连接策略（新增）（已完成）

#### Overview
明确 UI/Application/Facade/Domain 连接时机与约束。

#### Goal
避免过早耦合，确保分层稳定后再接真实系统。

#### Implementation Plan
- 定义连接时机原则：仅在应用入口组装（renderer 启动时）选择真实 Facade；测试与 Storybook 使用 mock Facade
- 明确允许接真实 Facade 的唯一时机：应用启动完成且 Application 层契约稳定后
- 固定连接拓扑：UI → Application → Facade → Preload/Main
- 文档化反模式清单：UI 直连 IPC/Provider、Facade 返回 ViewModel、UI 保存 Domain 状态、Application 依赖 UI

#### Test Acceptance
- 结构检查：UI 不直接依赖 Facade/Provider
- 应用层单测可在 mock Facade 下独立运行

#### 约束与假设
- 禁止 UI 直连 STT/AI
- 禁止 Facade 返回 ViewModel

---
