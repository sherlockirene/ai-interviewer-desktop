# 专注复习语音与回答闭环实现计划

> **面向 AI 代理的工作者：** 在当前 `replay-review` worktree 内逐任务执行；严格先红后绿，测试只能串行运行。

**目标：** 修复专注复习的设备刷新、腾讯录音证据、实时波形、转写写入、揭晓停录和历次回答时间线。

**架构：** `PracticeSpeechService` 负责能力路由和捕获事实，Hook 负责 UI 生命周期，`PracticeAttemptService` 负责原子合并 Attempt，音频动作 Hook 负责显式写入回答。设备、音频、转写和 Attempt 均保持单一真相源。

**技术栈：** React、TypeScript、Vitest、Testing Library、Electron preload Facade、现有 STT 与音频证据组件。

---

## 文件职责

- `PracticeSpeechService.ts`：按 provider 隔离设备来源，分开“停止并保存音频”与“提交识别”。
- `usePracticeSpeechSession.ts`：管理刷新、捕获、揭晓前停止及本地录音采样状态。
- `PracticeAttemptService.ts`：按 `segmentId` 合并音频证据，避免重复片段。
- `usePracticeAudioActions.ts`：处理音频转写写入/恢复当前回答。
- `practiceSessionDisplayModel.ts`：生成唯一、正序、可切换的 Attempt 时间线。
- `ReviewPracticeSession.container.tsx`：在揭晓前等待语音停止和持久化完成。
- 对应 `__test__`：覆盖六项生产行为和边界。

### 任务 1：设备与本地录音事实

- [ ] 写红测：macOS 只枚举原生设备，腾讯只枚举 Electron 设备，刷新始终重新读取当前能力列表。
- [ ] 写红测：腾讯停止录音立即返回音频证据且不调用文件转写；提交时更新同一 `segmentId`。
- [ ] 写红测：本地录音采样能驱动复习捕获区电平与波形。
- [ ] 实现最小能力路由、录音采样订阅和证据状态，使测试转绿。
- [ ] 串行复跑并提交。

### 任务 2：回答写入与揭晓停录

- [ ] 写红测：按 `segmentId` 合并证据，提交识别不产生重复音频。
- [ ] 写红测：点击“写入这段回答文本”会保存当前回答并标记已写入，历史 Attempt 不可修改。
- [ ] 写红测：捕获中揭晓先停止和保存，腾讯模式不隐式提交识别。
- [ ] 实现最小 Attempt 合并、音频动作和揭晓顺序，使测试转绿。
- [ ] 串行复跑并提交。

### 任务 3：历次回答时间线

- [ ] 写红测：当前草稿与初次查询结果重复时只出现一次。
- [ ] 写红测：Docker 按真实时间正序编号，默认选中当前 Attempt，所有节点可切换。
- [ ] 修正展示映射和容器选择状态，使测试转绿。
- [ ] 串行复跑并提交。

### 任务 4：闭环验证

- [ ] 串行运行复习计划相关 Vitest，参数固定为 `--maxWorkers=1 --no-file-parallelism`。
- [ ] 串行运行 `pnpm typecheck`、`pnpm lint`、`pnpm lint:structure`。
- [ ] 检查 `git diff --check`、中文注释和超过 300 行文件的拆分决策。
- [ ] 提交收尾并停在可实际手测的复习语音闭环。
