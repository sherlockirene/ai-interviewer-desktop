# Step 10.9 — AI 目录结构与文件职责收口（测试先行 / 小批次 / 只做结构优化）

## Overview
经过 10.5 到 10.8 的连续收口，AI 主链路的语义、协议家族、provider adapter、执行阶段边界已经基本稳定。当前剩余的问题不再是“功能错误”，而是“结构和命名还可以更利于长期维护”：

- `src/shared/providers/manifests.ts` 已成为稳定的单一真相源，但文件本体开始变长，后续新增 provider 时会继续增长
- `src/lib/ai/providers/OllamaProvider.ts` 仍明显多职责，和其他 provider 相比偏重
- `src/lib/ai/providers` 下流式结构化处理相关文件已经形成一个独立子主题，但当前仍是平铺状态
- 个别文件名（如 `streamStructuredDelta.ts`）职责表达不够直接

Step 10.9 的目标不是改变行为，也不是重构调用链，而是做一轮“目录结构和文件职责”的收口：继续保持对外入口稳定，只优化内部拆分、聚类和命名，降低未来继续扩展时的认知负担。

---

## Goal
- 拆掉继续增长的单文件 manifest 注册表
- 将 `OllamaProvider` 收口为清晰的 IO / parse / 入口分层
- 将流式结构化处理工具聚类到独立目录
- 改善少量文件命名的语义表达
- 保持现有对外导入路径尽量稳定，避免无意义的大范围迁移

---

## Non-Goals
- 不改变 AI 请求语义
- 不改 `reserve -> authorize -> report -> settle/cancel` 控制面闭环
- 不新增 provider
- 不重做 `openAiCompatibleRunner` 架构
- 不重排 `main / preload / renderer` 边界
- 不整理 STT/OCR 目录

---

## Scope Boundaries
- 仅限 `ai-interviewer` 子仓
- 重点范围：
  - `src/shared/providers/manifests.ts`
  - `src/shared/providers/*`
  - `src/lib/ai/providers/OllamaProvider.ts`
  - `src/lib/ai/providers/stream/structuredAnswerDeltaAssembler.ts`
  - `src/lib/ai/providers/stream/structuredStreamRunner.ts`
  - `src/lib/ai/providers/stream/reasoningUtils.ts`
  - `src/lib/ai/providers/stream/providerReasoningStrategy.ts`

---

## Core Principle（强约束）
1. **结构优化不得改业务语义**：本步骤只做文件拆分、目录聚类、命名优化。
2. **测试先行**：每一批拆分前先锁关键行为，防止“纯结构重构”引入回归。
3. **迁移即删旧**：拆分完成后当批删除旧实现，不保留长期双轨。
4. **入口稳定优先**：能保留原导出入口就保留，避免调用方大范围改动。

---

## Step 10.9.1 — 拆分 builtin provider manifests 注册表
### Goal
- 把 `src/shared/providers/manifests.ts` 从单个增长性文件拆成“按 provider 分文件 + 聚合入口”。

### Implementation Plan
1. 先补测试：
   - manifest contract 测试保持不变
   - registry 测试保持不变
2. 按 provider 拆分：
   - 例如：
     - `src/shared/providers/manifests/openaiManifest.ts`
     - `src/shared/providers/manifests/claudeManifest.ts`
     - `src/shared/providers/manifests/ollamaManifest.ts`
     - `src/shared/providers/manifests/volcengineManifest.ts`
     - `src/shared/providers/manifests/aliyunManifest.ts`
3. 保留统一聚合入口：
   - `src/shared/providers/manifests.ts`
   - 或目录 `index.ts` 对外继续输出 `BUILTIN_AI_PROVIDER_MANIFEST_LIST`
4. 当批删除旧的大型内联注册表实现。

### Acceptance
- manifest 仍是单一真相源
- 新增 provider 时不再需要编辑一个不断增长的大文件

---

## Step 10.9.2 — 拆分 `OllamaProvider` 的多职责实现
### Goal
- 将 `OllamaProvider.ts` 从单文件多职责实现拆成清晰的内部模块。

### Implementation Plan
1. 先补测试：
   - 现有 `OllamaProvider` 的 stream / fallback / reasoning 三条路径继续锁住
2. 按职责拆分内部模块（命名按实际调整）：
   - `src/lib/ai/providers/ollamaProvider.io.ts`
   - `src/lib/ai/providers/ollamaProvider.parse.ts`
   - `src/lib/ai/providers/OllamaProvider.ts`（保留对外入口）
3. 入口文件只保留：
   - provider 类
   - 依赖组装
   - 主要流程编排
4. 当批删除旧内联工具实现。

### Acceptance
- `OllamaProvider.ts` 文件体积和职责显著收敛
- 对外导入点不变

---

## Step 10.9.3 — 聚类流式结构化处理工具到独立子目录
### Goal
- 让 `providers` 目录中的“provider 实现”和“共享流式工具”边界更直观。

### Implementation Plan
1. 先补测试：
   - `structuredStreamRunner`
   - `streamStructuredDelta`
   - `reasoningUtils`
   - `providerReasoningStrategy`
   的现有测试保持通过
2. 新增子目录：
   - 例如 `src/lib/ai/providers/stream/`
3. 将流式共享工具迁入子目录：
   - `structuredStreamRunner.ts`
   - `structuredAnswerDeltaAssembler.ts`
   - `reasoningUtils.ts`
   - `providerReasoningStrategy.ts`
4. 保留必要的兼容导出入口（如果需要），随后在同批清理。

### Acceptance
- `providers/` 顶层更聚焦于 provider 实现和共享 runner
- 流式工具主题边界更清晰

---

## Step 10.9.4 — 优化少量文件命名的职责表达
### Goal
- 让文件名更接近真实职责，减少“看文件名仍要打开确认”的情况。

### Implementation Plan
1. 先补测试，锁住被改名文件的行为
2. 重点评估：
   - `streamStructuredDelta.ts`
3. 若确认改名，优先采用职责导向命名：
   - 例如 `structuredAnswerDeltaAssembler.ts`
4. 更新导入并删除旧文件名。

### Acceptance
- 文件名更望文生义
- 结构调整不引入行为回归

---

## Step 10.9.5 — 审计收口与目录一致性复查
### Goal
- 对 10.9 的目录结构优化做最终闭环验收。

### Implementation Plan
1. 复查：
   - `src/lib/ai`
   - `src/lib/ai/providers`
   - `src/preload/ai`
   - `src/shared/providers`
2. 确认：
   - 大文件已按计划收口
   - 命名更清晰
   - 无兼容双轨残留
3. 将 10.9 实现审计写回文档。

### Acceptance
- 10.9 审计完成
- 目录结构、命名、职责边界与实际代码一致

---

## 批次执行规则（每批必做）
1. 先补测试
2. 再做实现
3. 当批删除被替代的旧逻辑
4. 跑定向测试
5. 跑全量门禁：
   - `pnpm lint:structure`
   - `pnpm lint`
   - `pnpm typecheck`
   - `CI=1 pnpm test`
6. 单独提交

---

## Final Checklist (Must print after Step 10.9)
- [x] builtin provider manifests 已拆成按 provider 分文件的结构
- [x] `OllamaProvider.ts` 已拆成更清晰的职责层
- [x] 流式结构化处理工具已聚类到独立子目录
- [x] 关键命名已优化为职责导向
- [x] 旧结构已删除，无兼容双轨残留
- [x] `pnpm lint:structure` 通过
- [x] `pnpm lint` 通过
- [x] `pnpm typecheck` 通过
- [x] `CI=1 pnpm test` 通过

---

## Implementation Audit

### Completed
1. `src/shared/providers/manifests.ts` 已收口为薄入口，按 provider 拆分到：
   - `src/shared/providers/manifests/openaiManifest.ts`
   - `src/shared/providers/manifests/claudeManifest.ts`
   - `src/shared/providers/manifests/ollamaManifest.ts`
   - `src/shared/providers/manifests/volcengineManifest.ts`
   - `src/shared/providers/manifests/aliyunManifest.ts`
   - `src/shared/providers/manifests/index.ts`
2. `src/lib/ai/providers/OllamaProvider.ts` 已拆为：
   - `src/lib/ai/providers/ollamaProvider.io.ts`
   - `src/lib/ai/providers/ollamaProvider.parse.ts`
   - `src/lib/ai/providers/OllamaProvider.ts`
3. 流式共享工具已聚类到：
   - `src/lib/ai/providers/stream/structuredStreamRunner.ts`
   - `src/lib/ai/providers/stream/structuredAnswerDeltaAssembler.ts`
   - `src/lib/ai/providers/stream/reasoningUtils.ts`
   - `src/lib/ai/providers/stream/providerReasoningStrategy.ts`
4. `streamStructuredDelta.ts` 已删除，职责导向命名收口为 `structuredAnswerDeltaAssembler.ts`。
5. 对外入口保持稳定：
   - `src/shared/providers/manifests.ts` 继续作为统一 manifest 入口
   - `src/lib/ai/providers/OllamaProvider.ts` 继续作为 provider 对外入口

### Validation Evidence
1. 每批均按步骤执行：
   - 先跑定向测试
   - 再跑 `pnpm lint:structure`
   - 再跑 `pnpm lint`
   - 再跑 `pnpm typecheck`
   - 再跑 `CI=1 pnpm test`
2. 关键收口批次对应提交：
   - `5c8655d` 拆分 builtin manifests
   - `9a02e49` 拆分 `OllamaProvider`
   - `16d9295` 聚类流式工具目录
   - `1a4a00a` 优化流式增量组装命名

### Residual Notes
1. `openAiCompatibleRunner.*` 文件组保持当前命名，不在 10.9 范围内继续调整。
2. `preload/ai` 顶层基础设施分组未改动，属于后续如有必要再做的整洁化工作，不构成 10.9 缺口。
