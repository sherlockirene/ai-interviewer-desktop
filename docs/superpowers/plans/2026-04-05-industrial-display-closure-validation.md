# 2026-04-05 工业级展示架构收口验收

## 本轮目标
- 问答展示链路统一到 `primitives`。
- 禁止旧展示组件回流。
- 提取展示与问答展示共享字段渲染器能力，减少重复实现。

## 已落地
- 新增 `primitives/Markdown` 并替换问答场景（result/awaiting/teleprompter）。
- 删除旧 `answerArea/MarkdownContent` 组件与对应测试。
- 新增共享字段渲染器：
  - `src/renderer/shared/ui/display/DisplayFieldRenderer.tsx`
  - `PrimitivesStructuredInfoCard` 改为复用共享渲染器。
- 新增禁入检查：
  - `scripts/check-no-legacy-display-paths.ts`
  - `scripts/__test__/check-no-legacy-display-paths.test.ts`
  - `scripts/check-no-legacy-interview-context-cards.ts`
  - `scripts/__test__/check-no-legacy-interview-context-cards.test.ts`
- `lint:structure` 已接入新禁入检查。

## 禁入规则
- 禁止新增对以下旧路径的 import/引用：
  - `features/interview/ui/answerArea/MarkdownContent`
  - 相对路径 `./MarkdownContent` / `../MarkdownContent`

## 验收命令
- `pnpm test --run src/renderer/shared/ui/primitives/__test__/Markdown.test.tsx src/renderer/features/interview/ui/answerArea/__test__/AnswerArea.test.tsx src/renderer/features/interview/ui/answerArea/__test__/AnswerAreaAwaiting.test.tsx src/renderer/features/interview/ui/answerArea/__test__/AnswerArea.displayModel.test.tsx src/renderer/features/interview/ui/answerArea/teleprompter/__test__/TeleprompterPanel.behavior.test.tsx`
- `pnpm test --run scripts/__test__/check-no-legacy-display-paths.test.ts scripts/__test__/lint-structure.test.ts`
- `pnpm test --run scripts/__test__/check-no-legacy-interview-context-cards.test.ts`
- `pnpm run lint:structure`

## 待继续
- 将 `AnswerArea` 的 section/field 编排进一步收敛为共享 `DisplayModel` 渲染入口（减少手写分段逻辑）。
- `ResumeContextCard/JobContextCard/StructuredResumeView/StructuredJobView` 仍为过渡组件：
  - 已加 `@deprecated` 标记并通过 guard 禁止新增业务引用。
  - 当前仅允许在 `CompactSummaryView` 与 `interviewContext/index.ts` 过渡使用。
