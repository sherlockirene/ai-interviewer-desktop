# Windows 自绘标题栏实施计划

> **面向 AI 代理的工作者：** 在当前 `codex/windows-test-channel` 分支执行；不创建 worktree。先交付实验 Story 供视觉确认，未获确认前不接入正式窗口。

**目标：** Windows 桌面端使用与应用主题一致的自绘标题栏、窗口控制按钮与项目图标；macOS 行为保持不变，并在 Windows 实机打包、启动和日志检查中验证。

**设计依据：** `docs/superpowers/specs/2026-10-19-windows-custom-titlebar-design.md`。实验 Story 与正式集成共用同一标题栏组件，Story 固定 1440×900 软件视口。

### 任务 1：先锁定窗口平台配置与 IPC 契约

**文件：**
- 修改：`src/main/windows/__test__/MainWindow.test.ts`
- 修改：`src/preload/__test__/api.test.ts`
- 修改：`scripts/__test__/windowsTestBuild.test.ts`
- 新增：窗口控制 IPC 模块及其测试

- [x] 以纯平台配置契约锁定 Windows frameless 与 `.ico` 选项，同时验证 macOS 保持 `hiddenInset`。
- [x] 测试最小化、最大化/还原、关闭及最大化状态通知 IPC；拒绝非主窗口 sender。
- [x] 测试 preload API 的窗口命令转发与最大化状态订阅。
- [x] Windows 安装包资源编辑和正式窗口配置测试已在视觉确认后补齐。
- [x] 先运行定向测试确认新增断言失败，再实现 IPC/API 并验证通过。

### 任务 2：构建可复用的自绘标题栏并交付实验 Story

**文件：**
- 新增：共享标题栏组件与样式
- 修改/新增：`src/renderer/experimentalStories/` 下的标题栏 Story 与测试
- 修改：`src/preload/api.ts`（仅在任务 1 测试要求时）

- [x] 标题栏提供品牌区、可拖动区域、最小化/最大化或还原/关闭按钮；控件具备无障碍名称。
- [x] 控件使用主题语义色和轻量交互反馈；关闭 hover 使用克制的危险色提示，不使用描边。
- [x] 双击标题栏切换最大化；按钮使用 `no-drag`，标题栏区域使用 `app-region: drag`。
- [x] Story 在 1440×900 软件画布展示真实主界面外壳与候选标题栏，并支持亮/暗主题。
- [x] 定向测试通过；实验 Story 截取亮/暗整窗并检查品牌图标、边界、标题栏与内容层级。
- [x] 用户已确认实验 Story 的整窗视觉后，接入正式窗口。

### 任务 3：按确认视觉接入 Windows 正式窗口

**文件：**
- 修改：`src/main/windows/main.ts` 及窗口控制 IPC 注册处
- 修改：`src/renderer/app/AppRoot.tsx` 与必要的顶层视口布局
- 修改：`electron-builder.windows-test.ts`
- 修改：必要的 preload/window 类型与测试

- [x] Windows-only 使用无系统标题栏窗口并挂载已确认的共享组件；macOS 不出现自绘标题栏且现有窗口行为不变。
- [x] 关闭按钮仍走现有关闭确认流程；最大化/还原状态同步支持系统快捷键和窗口事件。
- [x] 标题栏占用高度后，所有正式页面正确适配剩余视口，不遮挡固定区、不产生外层意外滚动。
- [x] 打包配置继续使用仓库现有 `.ico`，生成的 Windows 可执行文件显示应用图标。
- [x] 运行相关单测、类型检查、格式检查及 Windows 打包配置验证；检查完整差异。

### 任务 4：Windows 远程构建、启动与日志验收

- [x] 将已提交的子模块提交通过局域网传至已配置的 Windows 构建机；不依赖 GitHub CI。
- [x] 远程运行 Windows 打包命令；安装包构建退出码为 0，原生冒烟检查中的 SQLite、Qdrant、本地 STT、清理均通过；`.ico` 已复制到 `resources/windows-titlebar-icon.ico`，EXE 可提取 32×32 图标。
- [x] 在 Windows 交互会话启动隔离目录中的程序；主进程及子进程保持响应。启动日志未出现图标加载失败、致命错误或未处理异常。用户已确认自绘标题栏品牌图标正常。
- [x] 更新已安装的测试版至 `722d00672`，核对已安装 `app.asar` 与构建产物的 SHA-256 一致；读取窗口原生大小图标并截取真实任务栏，确认显示项目蓝色图标。
- [x] 回传命令、观察结果、产物位置与日志摘要；若有问题，先复现修复并重新验证。

**任务栏补充验收：** 用户再次反馈时实际运行的是已安装的旧构建 `c355dcc3`。升级后原生窗口图标已正确，但 Shell 仍缓存 Electron 任务栏图标；补充 `setAppDetails` 的应用 ID、图标与重新启动信息，再通过系统 `SHChangeNotify` 通知刷新关联后，任务栏实拍确认正确。回归先因缺少任务栏配置失败，修复后 4 文件/14 项、类型检查和改动源码 Biome 通过。Windows 重新构建及四项原生冒烟通过；安装版启动日志没有图标加载失败或致命异常。截图保留在 `/tmp/interviewer-taskbar-confirmed.png`，不纳入 Git。

### 任务 5：提交与父仓库记录

- [x] 子模块提交仅包含标题栏功能及所需计划/测试；不纳入构建产物、密钥或无关生成文件。
- [x] 按仓库格式创建中文提交信息。
- [x] 更新父仓库 Windows 构建验收记录与子模块指针（仅在远程验收完成后），并报告每个仓库的变更和验证证据。
