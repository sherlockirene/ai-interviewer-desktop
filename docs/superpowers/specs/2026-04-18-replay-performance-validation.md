# 回放性能改造验证记录（阶段性）

## 1. 目标与范围

本记录覆盖当前会话内已落地的回放性能改造阶段性验证，包含：

1. 轻量列表与详情读取契约（IPC + Store + Renderer 读取链路）
2. 详情 LRU 缓存与旧请求门禁
3. overlay 映射与时间线依赖降本
4. 会话切换 TTI 基准脚本与单测
5. 详情请求显式取消（Renderer AbortSignal + IPC cancel 通道）

## 2. RED -> GREEN 证据

### 2.1 preload IPC 契约

- RED:
  - 测试文件：`src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts`
  - 失败现象：`api.listCardsLite is not a function`
- GREEN:
  - 新增 `listCardsLite/getCardDetail` IPC 通道与 preload API 后同测通过。

### 2.2 Store 轻量/详情查询

- RED:
  - 测试文件：`src/main/interviewReplay/__test__/InterviewReplayStore.test.ts`
  - 失败现象：`store.listCardsLite is not a function`
- GREEN:
  - 新增 `selectCardLiteRows/selectCardDetailRow` 与 mapper/store 方法后通过。

### 2.3 Renderer selectSession 新读路径

- RED:
  - 新增测试：`src/renderer/application/domain/replay/crud/read/__test__/replayCrud.read.selectSessionLite.test.ts`
  - 初始为新行为测试（未实现时不满足调用与状态断言）
- GREEN:
  - `selectSession` 切换为 `listCardsLite + getCardDetail` 后通过。

### 2.4 详情缓存与并发门禁

- RED:
  - 新增测试：`src/renderer/features/replay/hooks/__tests__/useReplayCardDetailLoader.test.tsx`
  - 场景：LRU=5、快速切卡旧响应回写
- GREEN:
  - `useReplayCardDetailLoader` 实现后通过；并发回放相关 hook 测试恢复全绿。

### 2.5 详情请求显式取消

- RED:
  - 测试文件：
    `src/renderer/features/replay/hooks/__tests__/useReplayCardDetailLoader.test.tsx`
  - 失败现象：快速切卡时未触发旧请求 `AbortSignal`
- GREEN:
  - `useReplayCardDetailLoader` 在新请求开始前 `abort` 旧请求；
  - `PreloadInterviewReplayFacade` 透传 abort 到
    `cancelCardDetail` IPC；
  - main store 增加 requestId 级取消短路能力。

## 3. 门禁命令与结果摘要

以下命令在各提交前均执行，且结果为通过：

1. `pnpm typecheck`
2. `pnpm lint`
3. 相关测试集合，例如：
   - `pnpm vitest src/main/interviewReplay/__test__/InterviewReplayStore.test.ts`
   - `pnpm vitest src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts`
   - `pnpm vitest src/renderer/application/domain/replay/crud/read/__test__/replayCrud.read.selectSessionLite.test.ts`
   - `pnpm vitest src/renderer/features/replay/hooks/__tests__/useReplayCardDetailLoader.test.tsx`
   - `pnpm vitest src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx`
   - `pnpm vitest src/renderer/features/replay/hooks/__test__/useInterviewReplayState.errorIsolation.test.tsx`
   - `pnpm vitest src/renderer/features/replay/model/__test__/replayOverlayViewModel.test.ts`
   - `pnpm vitest src/renderer/features/interview/ui/interviewOverlay/__test__/useInterviewOverlayCards.test.tsx`
   - `pnpm vitest src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.cleanup.test.tsx`
   - `pnpm vitest scripts/__test__/replay-switch-tti-benchmark.test.ts`
   - `pnpm vitest src/renderer/facade/__test__/PreloadInterviewReplayFacade.test.ts`

## 4. TTI 基准脚本输出

命令：

`pnpm tsx scripts/replay-switch-tti-benchmark.ts`

当前默认样本输出：

```json
{"p95Ms":320,"p99Ms":320,"samples":[180,220,240,260,280,300,320]}
```

说明：

1. 该输出来自默认样本，属于脚本有效性验证。
2. 后续需接入真实“20 会话 * 50 卡 * 连续 100 次切换”的实测样本，
   再判断是否满足 `P95 <= 300ms`、`P99 <= 450ms`。

## 5. 剩余工作

1. 继续落实生命周期清理策略在真实会话切换中的覆盖验证。
2. 接入真实切换时延采样并出具最终性能门禁结论。
