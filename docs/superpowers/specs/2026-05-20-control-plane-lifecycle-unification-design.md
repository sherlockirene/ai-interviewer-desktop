# 控制面生命周期统一设计（2026-05-20）

## 1. 背景

桌面端已经接入后端认证、usage reserve、egress authorize、provider
report、settle/cancel。当前 AI 问答和 STT 的 access token 过期场景已经能在
部分控制面请求失败后触发 `auth.refreshSession`，再重放一次失败的控制面请求。

现状仍有三个结构性问题：

- 刷新与重放能力分散在 AI、STT、embedding 的多个函数参数里，调用链需要不断传
  `refreshSessionOnce`。
- 每个能力各自拼接 `reserve -> authorize -> provider -> report -> settle/cancel`
  的生命周期，后续 OCR 接入服务端控制面时容易复制旧模式。
- refresh 重放的测试覆盖按功能散落，不能证明所有未来 metered operation 都遵守同
  一套语义。

本设计只定义后续实现计划，不在本次改动中修改业务代码。

## 2. 目标与硬约束

目标：

- AI 问答、embedding、STT 以及未来 server-managed OCR 统一使用一套控制面生命周期。
- access token 到期时，控制面请求可自动刷新并重放一次；并发过期时只发起一次
  refresh，其他请求复用同一个刷新结果。
- 新能力只需要声明 operation descriptor，不允许再复制 reserve/authorize/report/
  settle/cancel 的刷新重放逻辑。
- 删除旧的分散刷新传参和重复生命周期代码，避免新旧两套语义并存。

硬约束：

- 严格禁止功能语义漂移。对外行为、错误码映射、日志阶段、计费阻断规则必须保持现
  有语义。
- 只重放控制面请求，不自动重放 provider 数据面请求。
- reserve 或 authorize 失败必须阻断 provider 调用。
- refresh 失败、refresh token 失效、会话撤销时必须进入现有重新登录/无权限产品态。
- BYOK、本地 OCR、本地模型等原本不走服务端控制面的路径不得被强行纳入计费控制面。
- 不允许保留平行旧实现。迁移完成后，旧代码要删除或变成很薄的兼容导出，并在同一
  次实现中清理调用方。

## 3. 现状边界

当前代码中有可复用但位置不理想的能力：

- `src/preload/auth/refresh/authRefreshCoordinator.ts` 已提供 refresh 去重能力。
- `src/preload/ai/controlPlane/authenticatedControlPlaneRequest.ts` 已提供控制面
  token 过期后的 refresh + replay 雏形。
- `src/preload/ai/usage/*` 和 `src/preload/ai/egress/*` 分别封装 reserve、
  cancel、settle、authorize、report。
- STT 在 `src/preload/stt/controlPlane/*` 和 batch client 中补齐了
  `refreshSessionOnce` 传递。
- embedding 在 `src/preload/ai/request/aiGenerateEmbedding.ts` 内部串联完整控制面。
- OCR 当前主要是本地截图与本地识别能力，`src/preload/ocr/ocrAPI.ts` 不应在没有
  server-managed OCR provider 前改变语义。

问题不是“没有刷新能力”，而是“刷新能力没有成为控制面基础设施”。

## 4. 备选方案

### 方案 A：继续在每个能力内手动传 `refreshSessionOnce`

优点：

- 改动最小，短期风险低。

缺点：

- 每加一个能力都要复制刷新与重放传参。
- 测试矩阵会继续扩散。
- STT、AI、embedding、未来 OCR 很容易出现细节不一致。

结论：不采用。它不能满足高可维护性，也不能保证旧代码清理。

### 方案 B：只抽一个 `authenticatedFetch`

优点：

- 可以集中处理 token 过期、refresh、重放一次。
- 迁移成本比完整生命周期抽象低。

缺点：

- 只能解决“单个 HTTP 请求如何重放”，不能约束
  `reserve -> authorize -> provider -> report -> settle/cancel` 的业务顺序。
- 各能力仍会复制生命周期编排和失败补偿。

结论：可作为底层组件，但不能作为完整方案。

### 方案 C：统一 `ControlPlaneClient` + `MeteredOperationLifecycle`

优点：

- `ControlPlaneClient` 统一处理鉴权 header、token 过期识别、refresh 去重、控制面
  请求重放一次、错误归一化。
- `MeteredOperationLifecycle` 统一编排 reserve、authorize、provider、report、
  settle/cancel。
- AI 问答、embedding、STT、未来 OCR 只声明 operation descriptor 和 provider 执行
  函数。
- 可以用一套共享测试证明所有 metered operation 的过期重放语义。

缺点：

- 初始迁移需要清理旧函数和旧测试，改动面比方案 B 大。

结论：采用方案 C。它是唯一同时满足通用性、可维护性、旧代码清理和禁止语义漂移的
方案。

## 5. 目标架构

新增 preload 控制面基础设施：

```text
src/preload/controlPlane/
  client/
    controlPlaneClient.ts
    controlPlaneAuthReplay.ts
    controlPlaneError.ts
  metered/
    meteredOperationLifecycle.ts
    meteredOperationDescriptor.ts
    meteredOperationResult.ts
  __test__/
    controlPlaneClient.test.ts
    meteredOperationLifecycle.test.ts
```

职责划分：

- `ControlPlaneClient`
  - 读取当前 access token。
  - 为控制面请求注入鉴权 header。
  - 识别 token 过期类错误。
  - 调用唯一的 `refreshSessionOnce`。
  - 同一个控制面请求最多自动重放一次。
  - refresh 失败时返回现有 auth 错误语义。

- `MeteredOperationLifecycle`
  - 接收 descriptor、输入 payload、provider 执行函数。
  - 固定执行 `reserve -> authorize -> provider -> report -> settle/cancel`。
  - provider 执行前必须已经完成 reserve 和 authorize。
  - provider 执行后无论成功或失败，都按现有语义进入 report + settle 或 cancel。
  - 不保存、不复制、不重放音频、文本、图片等数据面内容。

- `MeteredOperationDescriptor`
  - 声明 domain：`ai`、`embedding`、`stt`、未来 `ocr`。
  - 声明 operation type、计费估算、provider、source、model、idempotency key、
    evidence level、日志阶段映射。
  - 声明是否走 server-managed 控制面。BYOK、本地路径返回 false。

## 6. 数据流与重放语义

正常流程：

```text
feature module
  -> build descriptor
  -> MeteredOperationLifecycle.run()
  -> ControlPlaneClient.reserve()
  -> ControlPlaneClient.authorize()
  -> provider execute()
  -> ControlPlaneClient.report()
  -> ControlPlaneClient.settle()
  -> feature result
```

access token 过期流程：

```text
ControlPlaneClient.<request>()
  -> backend returns token_expired / unauthorized equivalent
  -> authRefreshCoordinator.refreshSessionOnce()
  -> update auth store
  -> replay the same control-plane request once
  -> return replay result
```

并发过期流程：

```text
AI reserve    -> refreshSessionOnce()
STT reserve   -> joins same refresh promise
embedding auth -> joins same refresh promise
all callers   -> retry their own failed control-plane request once
```

明确不做的事情：

- 不重放 provider call。provider call 已经开始后如果失败，按现有失败补偿逻辑处理。
- 不缓存完整 AI prompt、STT 音频、OCR 图片来等待 refresh。
- 不把 refresh 机制变成应用层“任意请求自动重试”。

这意味着用户日常体验稳定的来源是：provider 调用前的控制面过期可以自动修复；provider
调用中的网络、供应商错误仍按原有错误态呈现，不伪装成功。

## 7. 迁移范围

第一阶段迁移必须覆盖：

- AI 问答：`generateAnswer` 相关 reserve/authorize/report/settle/cancel。
- embedding：`generateEmbedding` 的完整 metered lifecycle。
- STT：server source 的 Tencent ASR reserve/authorize/report/settle/cancel。

OCR 只做接口预留：

- 保留当前本地 OCR 行为。
- 为未来 server-managed OCR 定义 descriptor 契约和测试样例。
- 不在没有后端 OCR 控制面契约时改变 OCR 调用链。

不在本设计内处理：

- 后端接口新增或改字段。
- UI 交互改版。
- provider 能力矩阵语义变更。
- 计费价格、额度、风控策略变更。

## 8. 旧代码清理策略

实现时必须删除或收敛以下旧结构：

- 功能模块参数层层透传 `refreshSessionOnce` 的模式。
- AI 与 STT 各自维护的控制面 refresh/replay 包装。
- embedding 内部手写的 reserve/authorize/report/settle/cancel 生命周期编排。
- 只为旧调用链存在的重复类型和测试夹具。

允许保留的兼容层只有一种：旧导出名作为薄 adapter 调用新的
`ControlPlaneClient` 或 `MeteredOperationLifecycle`，并且必须在同一迁移计划中列出
删除条件。不得出现两个实现都在生产路径中生效。

结构守卫：

- 新增或更新测试，断言 feature 层不直接导入 auth refresh coordinator。
- `refreshSessionOnce` 只允许出现在组合根、控制面基础设施和测试文件。
- provider 执行函数不得 import 控制面 client。

## 9. 禁止语义漂移清单

迁移后必须保持：

- reserve 失败不调用 provider。
- authorize 失败不调用 provider。
- provider 成功后仍执行 report + settle。
- provider 失败后仍执行 report failure + settle/cancel，顺序与现有语义一致。
- cancel fallback、settle fallback、outbox 或待对账语义不变。
- `usageIntentId`、`traceId`、`providerRequestId` 等审计字段不丢失。
- 现有错误码到产品态映射不变。
- BYOK 和本地 provider 的可用性不被 server-managed 控制面阻断。
- 日志不记录完整 prompt、音频、OCR 图片、secret、临时 provider credential。

任何测试需要因迁移而修改断言时，必须说明是“内部调用位置变化”还是“产品语义变化”。
产品语义变化默认禁止。

## 10. TDD 测试计划

严格按 Red -> Green -> Refactor 执行。

共享控制面测试：

- token 未过期时请求只发一次。
- token 过期时调用一次 refresh，并重放同一个控制面请求一次。
- refresh 失败时返回 auth 错误，业务 provider 不执行。
- 同时多个控制面请求过期时，只发起一次 refresh。
- 同一个控制面请求重放后仍失败时，不进入无限重试。

共享 lifecycle 测试：

- 正常成功：reserve -> authorize -> provider -> report -> settle。
- reserve 过期：refresh -> replay reserve -> 后续继续。
- authorize 过期：refresh -> replay authorize -> provider 只执行一次。
- report/settle 过期：refresh -> replay report/settle，不重放 provider。
- provider 成功但 settle 失败：保持现有待对账/补偿语义。
- provider 失败：进入现有 report failure + cancel/settle fallback 语义。

能力级回归测试：

- AI 问答：保留现有 reserve 阻断、authorize 阻断、stream/non-stream 成功和失败测试。
- embedding：覆盖 server-managed 走统一 lifecycle，BYOK/本地路径不被强制控制面阻断。
- STT：覆盖 batch server source 过期回放、音频数据不被 refresh 层保存或重放。
- OCR：覆盖本地 OCR 行为不变；新增未来 server-managed OCR descriptor 的纯单元契约测试。

非交互验证命令：

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer exec vitest --run <target-test-files> --silent --reporter=dot
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer run typecheck
```

禁止使用 watch 模式作为验收证据。

## 11. 实施步骤

1. 红测：为 `ControlPlaneClient` 写过期重放、refresh 失败、并发 refresh 去重测试。
2. 绿测：把现有 AI `withControlPlaneRefresh` 能力迁移到新的
   `src/preload/controlPlane/client`。
3. 红测：为 `MeteredOperationLifecycle` 写固定顺序、失败阻断、provider 不重放测试。
4. 绿测：实现 lifecycle，复用现有 reserve/authorize/report/settle/cancel request
   payload 语义。
5. 迁移 AI 问答到 lifecycle，先保持旧测试全部通过，再删除旧分散刷新传参。
6. 迁移 embedding 到 lifecycle，确保 BYOK/本地路径语义不变。
7. 迁移 STT server source 到 lifecycle，确保音频数据只在 provider 执行层流动。
8. 为 OCR 增加未来 server-managed descriptor 契约测试，不改变现有本地 OCR 行为。
9. 删除旧包装、旧类型、旧测试夹具，添加结构守卫测试。
10. 运行目标测试、typecheck，并记录 Red -> Green 证据。

## 12. 完成定义

必须同时满足：

- AI 问答、embedding、STT server source 共用同一套控制面 refresh/replay 与 lifecycle。
- 未来 OCR 接入 server-managed provider 时只需要新增 descriptor 和 provider executor。
- 生产路径中没有旧新两套控制面 lifecycle 并行。
- `refreshSessionOnce` 不再由功能模块层层透传。
- provider 数据面不会因为 access token refresh 被自动重放。
- 用户日常使用中，控制面 access token 到期可无感恢复；不可恢复的会话失效仍明确要求
  重新登录。
- 目标测试、typecheck 全部通过，并有严格 TDD 的 Red -> Green 记录。

