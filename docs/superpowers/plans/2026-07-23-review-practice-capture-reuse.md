# 复习语音捕获复用实现计划

> **面向 AI 代理的工作者：** 按任务顺序严格执行红、绿、重构；测试必须串行。

**目标：** 让复习入口、权限、音频捕获和转写恢复与既有产品能力共享真相源。

**架构：** 复习业务继续持有 Attempt 与复盘生命周期；授权和捕获改为复用
现有 STT 授权、sentence-window 遥测及 pending 三轨波形。总览通过显式意图区分
恢复草稿与创建新 Attempt。

**技术栈：** TypeScript、React、Electron IPC、Vitest。

---

### 任务 1：Attempt 双入口

**主要文件：**
- `src/renderer/application/domain/reviewPlan/PracticeAttemptService.ts`
- `src/renderer/pages/ReviewPlanPage.container.tsx`
- `src/renderer/features/reviewPlan/ui/overview/ReviewQueuePanel.tsx`

- [ ] 先写测试，证明恢复会读取最近草稿，新复习会放弃旧草稿并创建空 Attempt。
- [ ] 串行运行测试并确认因当前入口无模式、`openDraft` 总是复用而失败。
- [ ] 增加显式 `resume/new` 意图和总览双按钮，保持历史记录不可变。
- [ ] 串行跑绿并提交 `fix(review-practice): 区分恢复与新复习入口`。

### 任务 2：复用完整 STT 授权

**主要文件：**
- `src/renderer/application/domain/reviewPlan/PracticeSpeechService.ts`
- `src/renderer/application/runtime/bootstrap/reviewPlanRuntime.ts`
- `src/renderer/application/flows/stt/sttAuthorization.ts`

- [ ] 先写测试，证明 macOS 启动前依次保证麦克风和 Speech Recognition 权限。
- [ ] 串行运行测试，确认当前直接 `startListening` 导致失败。
- [ ] 复用现有授权处理器；授权不完整时不启动，并走现有错误通知。
- [ ] 串行跑绿并提交 `fix(review-speech): 复用完整语音授权链`。

### 任务 3：单击恢复转写

**主要文件：**
- `src/renderer/features/reviewPlan/hooks/usePracticeAudioActions.ts`

- [ ] 先写测试，证明时间戳仍存在但回答文字已删除时，一次点击立即恢复且不重复。
- [ ] 串行运行测试并确认当前实现第一次只清除状态而失败。
- [ ] 以回答实际内容和转写共同判断是否需要恢复。
- [ ] 串行跑绿并提交 `fix(review-practice): 单击恢复音频转写`。

### 任务 4：共享 pending 捕获与三轨波形

**主要文件：**
- `src/renderer/features/reviewPlan/ui/practice/PracticeSpeechControls.tsx`
- `src/renderer/features/interview/ui/pendingQuestionPanel/useSttWaveform.ts`
- `src/renderer/application/runtime/bootstrap/reviewPlanRuntime.ts`

- [ ] 先写测试，证明复习使用共享捕获遥测和三轨语义，停止只保存证据而不提交识别。
- [ ] 串行运行测试，确认当前 PCM 自组波形及重复掩码导致失败。
- [ ] 移除复习专用波形拼接，复用 sentence-window 遥测、`useSttWaveform` 和
  `SttCapturePanel`。
- [ ] 串行跑绿并提交 `refactor(review-speech): 统一复习捕获与三轨波形`。

### 任务 5：串行验证与人工验收

- [ ] 串行运行复习、pending、授权相关测试。
- [ ] 依次运行 `pnpm typecheck`、`pnpm lint`、`pnpm lint:structure` 和
  `git diff --check`。
- [ ] 确认工作区干净后停止，提供总览双入口、macOS 首次授权、腾讯停止与提交、
  单击恢复和三轨动画的真实页面手测步骤。
