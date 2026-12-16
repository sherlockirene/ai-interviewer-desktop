# 首题上下文与 Qdrant 开发启动修复实现计划

> **面向 AI 代理的工作者：** 在当前隔离 worktree 内按 `superpowers-zh:test-driven-development` 逐任务执行；所有测试命令必须串行运行。

**目标：** 将 AI 首题入口嵌入“暂无卡片”空态，在没有任何有效上下文时强制用户填写方向，保证面试上下文保存后可被首题读取，并让 worktree 下的开发启动能找到或补齐 Qdrant 二进制。

**架构：** 继续复用 `InterviewerReviewAiExecutor`、既有会话 metadata 和主进程 `QdrantServiceManager`。UI 只通过现有 ViewState 与回调展示首题表单；应用层在知识检索后执行最终输入校验；开发脚本只负责解析 Qdrant 二进制并把路径交给现有主进程管理器。

**技术栈：** TypeScript、React、Vitest、Electron、pnpm。

---

### 任务 1：首题最低输入约束与上下文注入时序

**文件：**
- 修改：`src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerReviewAiExecutor.firstQuestion.test.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/InterviewerReviewAiExecutor.ts`
- 修改：`src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- 修改：`src/renderer/features/interview/hooks/__test__/useInterviewContextSessionRegistry.test.tsx`

- [ ] 编写失败测试：面试上下文、知识检索结果和用户方向均为空时，执行器抛出稳定的“必须填写方向”错误且不调用 AI。
- [ ] 串行运行该测试，确认断言因当前仍调用 AI 而失败。
- [ ] 写最少实现：知识检索完成后统一校验三种有效输入；空输入抛出业务错误。
- [ ] 重新运行测试并确认通过。
- [ ] 编写失败测试：`persistContext` 必须等待 `onUpdateSessionById` 的真实 Promise。
- [ ] 运行测试确认当前 void 回调导致提前完成。
- [ ] 让 replay 更新回调返回 `runtime.service.updateSession` Promise，并保持现有调用方兼容。
- [ ] 重新运行相关测试并确认通过。

### 任务 2：首题编辑器嵌入现有空态卡片

**文件：**
- 修改：`src/renderer/features/interview/ui/InterviewOverlay.tsx`
- 修改：`src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx`
- 修改：`src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
- 修改：`src/renderer/features/interview/ui/interviewerReview/InterviewerFirstQuestionComposer.tsx`
- 修改：`src/renderer/features/interview/ui/__test__/InterviewReplayOverlaySection.layout.test.tsx`
- 修改：`src/renderer/features/interview/ui/interviewOverlay/__test__/InterviewOverlay.teleprompter.test.tsx`
- 修改或创建：对应组件的 `__storybooks__` 故事。

- [ ] 编写失败测试：空卡片列表时，首题表单必须位于 `InterviewOverlay` 的空态容器内部，详情页顶部不再单独渲染。
- [ ] 串行运行布局测试并确认失败原因是缺少空态插槽。
- [ ] 给空态增加纯展示插槽，经 `InterviewReplayOverlaySection` 传入首题表单，并删除详情页顶部的重复位置。
- [ ] 根据空态容器调整 composer 样式，不新增领域状态。
- [ ] 重新运行 UI 测试并确认通过，更新 Storybook 场景。

### 任务 3：worktree 下 Qdrant 开发启动预检

**文件：**
- 创建：`scripts/resolveDevQdrantBinary.ts`
- 创建：`scripts/__test__/resolveDevQdrantBinary.test.ts`
- 修改：`scripts/run-dev.ts`
- 修改：`scripts/run-dev-macos-stt.ts`

- [ ] 编写失败测试：优先显式路径，其次当前 worktree，再次 Git common-dir 对应主 checkout；全部缺失时返回需要下载的目标路径。
- [ ] 串行运行测试，确认模块尚不存在或行为缺失。
- [ ] 实现无副作用的路径解析函数，所有参数和关键结构使用中文注释。
- [ ] 重新运行单元测试并确认通过。
- [ ] 编写失败测试或脚本契约测试，锁定两个开发入口都调用同一个 Qdrant 预检。
- [ ] 接入共享预检：本地 Qdrant 且二进制缺失时复用 `download:qdrant`，随后设置 `QDRANT_BINARY_PATH`；远程 URL 跳过。
- [ ] 重新运行脚本测试并确认通过。

### 任务 4：串行验证与提交

**文件：**
- 检查：本计划涉及的全部源文件与测试文件。

- [ ] 按修改域逐条串行运行 Vitest，不使用并行 shell 或并发测试参数。
- [ ] 运行 `pnpm typecheck`。
- [ ] 对改动文件运行 Biome 检查。
- [ ] 检查所有关键数据结构与参数均有中文注释。
- [ ] 检查 `git diff`，确认未覆盖用户已有的两个 STT 测试改动。
- [ ] 使用中文规范提交信息提交本次功能改动。
