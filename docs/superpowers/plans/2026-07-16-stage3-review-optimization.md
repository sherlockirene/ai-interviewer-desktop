# 阶段 3 复盘与评分优化实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:test-driven-development 逐任务执行；测试必须显式串行运行，不得并行。

**目标：** 启用生产 replay_evidence 的 Silero 能力、将主动换题拆为独立 AI task、补齐 i18n 键并修正下一题 metadata 命名漂移。

**架构：** preload 薄工厂负责把既有 Silero provider 注入统一音频引擎；面试官 executor 新增独立 next-question task，但继续复用共享 AI orchestrator。i18n 和 metadata 命名只修正现有边界，不新增 UI 或持久化结构。

**技术栈：** TypeScript、Vitest、Electron preload、audio-core、AiTaskSpec、i18next locale JSON。

---

### 任务 1：生产 replay_evidence 启用 Silero

**文件：**

- 创建：`src/preload/stt/runtime/replay/replayEvidenceProcessingFactory.ts`
- 修改：`src/preload/audio/audioRecordingAPI.ts`
- 修改：`src/preload/stt/runtime/replay/remoteReplayCapture.ts`
- 修改：`src/preload/stt/runtime/replay/nativeReplayAudioProcessor.ts`
- 测试：`src/preload/audio/__test__/audioRecordingAPI.test.ts`
- 测试：`src/preload/stt/runtime/replay/__test__/remoteReplayCapture.test.ts`

- [x] **步骤 1：编写失败测试**

断言生产工厂创建的引擎启用 Silero，并把可替换 Silero provider 注入统一管线；断言 local processor factory 能返回 `vadEngine: silero`。

- [x] **步骤 2：串行确认红灯**

```bash
pnpm vitest run src/preload/stt/runtime/replay/__test__/replayEvidenceProcessingFactory.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：工厂尚不存在或生产策略仍为 `sileroRefineEnabled: false`。

- [x] **步骤 3：最小实现**

创建 preload 工厂，复用现有 Silero assets、provider 和 timeout；让 local、cloud remote、原生 remote 生产入口统一调用该工厂。

- [x] **步骤 4：串行确认绿灯**

分别串行运行上述三个测试文件，预期全部通过。

### 任务 2：主动换题使用独立 AI task

**文件：**

- 修改：`src/lib/ai/types.ts`
- 修改：`src/lib/ai/interviewerReviewRequestMeta.ts`
- 修改：`src/renderer/application/flows/ai/aiRequestMeta.ts`
- 修改：`src/renderer/application/flows/ai/executeExtractionRequest.ts`
- 修改：`src/lib/ai/resultInterpreters/interpretInterviewerReviewResult.ts`
- 修改：`src/lib/ai/taskSpecs/interviewerReviewTaskSpecs.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/CandidateAssessmentUseCase.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/InterviewerAssessmentService.ts`
- 修改：`src/renderer/application/domain/replay/interviewerReview/InterviewerReviewAiExecutor.ts`
- 修改：`src/renderer/application/domain/replay/core/interviewerReview/ReplayInterviewerReviewCoordinator.ts`
- 测试：`src/lib/ai/taskSpecs/__test__/interviewerReviewTaskSpecs.test.ts`
- 测试：`src/renderer/application/domain/replay/interviewerReview/__test__/InterviewerReviewAiExecutor.test.ts`
- 测试：`src/renderer/application/domain/replay/interviewerReview/__test__/CandidateAssessmentUseCase.test.ts`

- [x] **步骤 1：编写 task spec 与 use case 失败测试**

断言独立 task 只要求 `nextQuestion`，使用稳定 card scope；断言换题调用 `suggestNextQuestion()` 且 `assessCandidateAnswer()` 调用次数为零。

- [x] **步骤 2：串行确认红灯**

依次串行运行三个测试文件，预期因 task type、executor 方法不存在而失败。

- [x] **步骤 3：最小实现**

增加 `interviewer-next-question-suggestion` 类型、meta、结构化解释器、task spec 和 executor 方法；将换题路径切换到独立执行器，首次评分保持组合请求。

- [x] **步骤 4：串行确认绿灯**

依次串行运行三个测试文件，预期全部通过。

### 任务 3：补齐 i18n 运行时键

**文件：**

- 修改：`src/i18n/__test__/interviewReviewNamespace.test.ts`
- 修改：`src/locales/zh-CN/interview.json`
- 修改：`src/locales/en/interview.json`

- [x] **步骤 1：先扩展命名空间测试**

为两个 locale 增加 `interviewerReview.errorCode` 和 `interviewerReview.display.hiringRecommendationDetail` 断言。

- [x] **步骤 2：串行确认红灯**

```bash
pnpm vitest run src/i18n/__test__/interviewReviewNamespace.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：两个新增键均为 undefined。

- [x] **步骤 3：最小实现并确认绿灯**

补齐中英文翻译，再串行运行同一测试文件。

### 任务 4：修正 card metadata 命名

**文件：**

- 修改：`src/renderer/application/domain/replay/interviewerReview/interviewerReviewMetadata.ts`
- 修改：`src/renderer/domain/display/adapters/mapInterviewerReviewToDisplayModel.ts`
- 测试：`src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts`

- [x] **步骤 1：在绿灯基础上重命名**

将下一题 helper 参数由 `sessionMetadata` 改为 `cardMetadata`，补全中文参数注释，并修正 DisplayModel 类型注释。

- [x] **步骤 2：串行运行 metadata 行为测试**

```bash
pnpm vitest run src/renderer/application/domain/replay/interviewerReview/__test__/interviewerReviewMetadata.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：行为保持全部通过。

### 任务 5：完成验证与需求审计

- [x] **步骤 1：逐文件串行运行相关回归**

不得省略 `--maxWorkers=1 --no-file-parallelism`，不得同时启动多个 Vitest 进程。

- [x] **步骤 2：类型与差异检查**

```bash
pnpm typecheck
git diff --check
```

- [x] **步骤 3：逐项核对 spec**

确认生产 Silero 接线、fallback、独立换题 task、i18n 两个键、card metadata 命名和未触碰用户 `py-24` 改动均有当前证据。
