# InterviewReplayService 拆分实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 在不改变复盘业务行为的前提下，将 `InterviewReplayService` 按协调职责拆成可独立测试的小模块。

**架构：** 保留 `InterviewReplayService` 作为 UI/application 的唯一公开入口。首批抽取绑定音频转写协调器；后续分别抽取整轮复盘协调器和卡片 AI 协调器，每批独立验证、独立提交。

**技术栈：** TypeScript、Vitest、Electron renderer application/domain、Biome。

---

## 文件结构

- 创建 `src/renderer/application/domain/replay/core/audio/ReplayBoundAudioTranscriptionCoordinator.ts`：拥有文件转写服务、分页外卡片快照、状态桥接和整轮音频补齐。
- 创建 `src/renderer/application/domain/replay/core/audio/__test__/ReplayBoundAudioTranscriptionCoordinator.test.ts`：验证单片、重转写、取消、状态发布和分页外补齐。
- 修改 `src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts`：删除对应状态与实现，只保留委托。
- 创建 `core/review/ReplayReviewCoordinator.ts`：承接面试者单卡复盘、整轮复盘、进度与取消。
- 创建 `core/interviewerReview/ReplayInterviewerReviewCoordinator.ts`：承接面试官单卡评分、下一题草稿、整轮评分与取消。

### 任务 1：抽取绑定音频转写协调器

- [x] **步骤 1：编写失败的协调器契约测试**

在新测试中实例化 `ReplayBoundAudioTranscriptionCoordinator`，验证公开方法 `transcribeSegment`、`retranscribeSegment`、`transcribePendingInSlot`、`cancel`、`getState` 和 `completeMissingText`。

- [x] **步骤 2：运行测试验证红灯**

运行：

```bash
pnpm vitest run src/renderer/application/domain/replay/core/audio/__test__/ReplayBoundAudioTranscriptionCoordinator.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：协调器尚未导出，契约断言失败。

- [x] **步骤 3：实现最小协调器并迁移委托**

协调器依赖只包含卡片读取/持久化、问题与回答文本同步、STT provider 配置和取消检查；关键参数使用中文注释。`InterviewReplayService` 的公开签名保持不变。

- [x] **步骤 4：运行协调器和 facade 回归**

```bash
pnpm vitest run src/renderer/application/domain/replay/core/audio/__test__/ReplayBoundAudioTranscriptionCoordinator.test.ts src/renderer/application/domain/replay/__test__/InterviewReplayService.localAudioBinding.test.ts --maxWorkers=1 --no-file-parallelism
```

预期：全部通过。

- [x] **步骤 5：提交首批拆分**

```bash
git commit -m "refactor(replay): 拆分音频转写协调器"
```

### 任务 2：抽取面试者复盘协调器

- [x] 先为协调器公开入口和共享取消重置能力补充契约测试并确认红灯。
- [x] 将单卡复盘、直接生成、补齐后生成、进度与取消迁入 `ReplayReviewCoordinator`。
- [x] 串行运行面试者复盘相关测试并保持公开 API 不变。

### 任务 3：抽取面试官评分协调器

- [x] 先为协调器公开入口和共享取消重置能力补充契约测试并确认红灯。
- [x] 将单卡评分、下一题草稿、整轮评分、请求 scope 与精确取消迁入 `ReplayInterviewerReviewCoordinator`。
- [x] 串行运行面试官评分及单卡/整轮组合回归、类型检查和 Biome。

### 任务 4：收口复盘工作流与更新职责

- [x] 将面试者复盘协调器拆为单卡工作流、整轮工作流和薄协调入口。
- [x] 抽取会话、卡片、候选人回答更新及 stale 传播协调器。
- [x] 保持 `InterviewReplayService` 公开 API 和取消语义不变。

## 自检

- 每批保持 `InterviewReplayService` 公开 API 不变。
- 不移动 main/preload/renderer 边界，不改变持久化结构和错误码。
- 不并行运行测试；每个新数据结构及参数均带中文注释。
- 每批先红后绿，完成后再进入下一职责。
