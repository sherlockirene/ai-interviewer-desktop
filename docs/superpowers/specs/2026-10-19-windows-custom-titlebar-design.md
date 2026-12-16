# Windows 自绘标题栏设计规格

## 目标

为 Windows 桌面版提供与应用现有视觉语言一致的自绘标题栏和窗口按钮，并确保窗口、任务栏及安装包使用项目品牌图标。macOS 窗口外观和行为保持不变。

## 现状

- `src/resources/public/logo.png` 是统一品牌图标来源；`scripts/generateIcons.ts` 从该文件生成 Windows `icon.ico`。
- Windows 测试安装器配置已引用 `icon.ico`，但 `electron-builder.windows-test.ts` 设置了 `signAndEditExecutable: false`，阻止 exe 资源编辑。
- `src/main/windows/main.ts` 创建主窗口时未设置 `BrowserWindow.icon`；当前窗口没有应用内标题栏控制区。
- 主窗口的 close 事件已有退出确认，新的关闭按钮必须继续通过该路径。

## 设计与行为

- 仅 Windows 使用无系统框窗口；macOS 继续使用现有窗口配置。
- 在 renderer 应用外壳顶部提供轻量标题栏：左侧显示由统一品牌图标生成的应用图标与应用名；中部可拖动；右侧依次为最小化、最大化/还原、关闭。
- 按钮采用无描边、中性底色的应用控件风格；hover/focus 使用现有主题语义色，关闭按钮 hover 使用克制的危险态。标题栏随应用明暗主题变化。
- 双击可拖动标题栏区域切换最大化/还原。最小化、最大化/还原和关闭均由经过类型约束的 preload API 转发到主进程；关闭调用 `BrowserWindow.close()`，保留既有退出确认。
- 保留窗口可缩放、置顶、快捷键关闭和现有窗口尺寸行为。macOS 不新增标题栏、按钮或 IPC 行为。
- 主窗口图标从 Windows 可用的项目 `.ico` 资源设置；Windows 测试安装器允许 electron-builder 把图标写入 exe 资源。

## 视觉验收

- 在现有 `src/renderer/experimentalStories/` 新增实验 Story，使用将由正式 renderer 外壳复用的同一个标题栏组件和样式。
- Story 按 1440×900 软件尺寸呈现标题栏与真实应用外壳内容，覆盖深色、浅色主题及按钮 hover/focus 状态；不新增普通 Story 或修改 Full Application 验收框架。
- 用户确认视觉后才把该共享组件接入正式 Windows 窗口运行路径；确认前不更改正式窗口装饰。

## 验证与范围

- 为窗口平台配置、preload 窗口 API、renderer 标题栏交互和图标打包配置添加回归测试；先确认测试按预期失败，再实现。
- 运行目标回归、类型检查、Biome、Storybook 边界检查和实验 Story 构建；视觉确认后在 Windows 原生环境构建安装包并实际启动。
- 远程启动后读取本地诊断日志，核验启动/窗口控制相关错误；不能用 Storybook 代替原生窗口验收。
- 不修改评分、面试、音频、持久化、更新流程，不更改 macOS UI，也不重绘品牌图标。

## 已知边界

无边框窗口可能不提供 Windows 原生最大化按钮的 Snap Layouts 悬停菜单；本轮优先保证自绘按钮的应用一致性、窗口缩放/最大化/还原和关闭流程，不承诺 Windows 11 Snap Layouts 原生菜单。当前远程验收机为 Windows 10，因此无法覆盖该 Windows 11 专属行为。
