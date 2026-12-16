# STT 文档索引（按时间与方案演进）

## 阅读顺序

1. [STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md](./STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md)  
   目标：把 STT 捕获与发送入口迁到 Pending 区域，形成单入口交互。

2. [STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md](./STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md)  
   目标：引入 Raw/Cloud 双轨，建立“累计/试听/提交一致”的数据基础。

3. [STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md](./STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md)  
   目标：在在线链路引入 Silero 异步修正，保证不阻塞主录音链路。

4. [STT_LAYERED_BUFFER_TUNING_PLAN.md](./STT_LAYERED_BUFFER_TUNING_PLAN.md)  
   目标：收敛为可运营的统一方案（stable/pending/live 三层语义 + 设置页可调参 + 事件驱动调度）。

5. [STT_VAD_CONTINUITY_AUTOMATION_TDD_PLAN.md](./STT_VAD_CONTINUITY_AUTOMATION_TDD_PLAN.md)  
   目标：在“全自动连续捕获”约束下，解决气口/尾词切断问题，并以严格 TDD（先红后绿）推进实现。

6. [STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md](./STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md)  
   目标：记录 Step A~D 的 Red/Green 证据与验收结果。

7. [STT_CPU_OPTIMIZATION_TDD_PLAN.md](./STT_CPU_OPTIMIZATION_TDD_PLAN.md)  
   目标：面向 STT Start 高 CPU 问题，以严格 TDD 分步降低采集、Cloud 轨、refine 与 telemetry 的运行成本。

8. [STT_CPU_OPTIMIZATION_VALIDATION_LOG.md](./STT_CPU_OPTIMIZATION_VALIDATION_LOG.md)  
   目标：记录 CPU 优化各 Step 的 Red/Green/Refactor 证据与全量回归结果。

## 当前主方案

- 基线方案（架构与参数化基础）：
  - [STT_LAYERED_BUFFER_TUNING_PLAN.md](./STT_LAYERED_BUFFER_TUNING_PLAN.md)
- 上一阶段权威实施方案（VAD 连续性与自动化体验）：
  - [STT_VAD_CONTINUITY_AUTOMATION_TDD_PLAN.md](./STT_VAD_CONTINUITY_AUTOMATION_TDD_PLAN.md)
  - [STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md](./STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md)
- 当前阶段权威实施方案（STT CPU 性能优化）：
  - [STT_CPU_OPTIMIZATION_TDD_PLAN.md](./STT_CPU_OPTIMIZATION_TDD_PLAN.md)
  - [STT_CPU_OPTIMIZATION_VALIDATION_LOG.md](./STT_CPU_OPTIMIZATION_VALIDATION_LOG.md)
- 旧文档保留为设计决策历史，不直接作为最新实现规范。

## 当前源码索引（目录治理后）

- 入口与状态同步：`src/preload/stt/api/*`
- 配置与校验：`src/preload/stt/config/*`
- 错误映射：`src/preload/stt/errors/*`
- 控制面（reserve/authorize/report/settle）：`src/preload/stt/controlPlane/*`
- 批处理编排：`src/preload/stt/orchestration/batch/{controller,capture,refine,actions,infra,shared}/*`
- 流式编排：`src/preload/stt/orchestration/streaming/*`
- 在线运行时：`src/preload/stt/runtime/online/*`
- Silero 运行时：`src/preload/stt/runtime/silero/*`
- 执行期：`src/preload/stt/runtime/execution/*`
