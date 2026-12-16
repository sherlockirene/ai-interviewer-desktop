# Storybook 固定尺寸长图截图工具

## 目标

为前端 Storybook 增加一个可重复使用的截图命令。每次 UI 修改完成后，可以用同一桌面视口和完整页面截取方式生成截图，供视觉验收并直接分享给用户。

## 方案

工具放在 `ai-interviewer` 子模块，复用已有 Playwright 与 Chromium，不新增依赖，也不改变 Storybook 页面或组件。命令接受 Storybook story ID 或完整 URL；story ID 默认指向本地实验 Storybook 的 iframe 页面。命令支持显式选择亮/暗主题及覆盖输出路径。

固定浏览器视口为 1600 × 1000 CSS 像素，设备缩放为 1.25，默认使用 full-page 截图，保留自动增长的长图高度。直接访问 Storybook iframe，避免 Manager 工具栏占用截图区域。默认 PNG 输出到被 Git 忽略的 `docs/verification/storybook-screenshots/`，文件名包含 story、主题和时间戳；命令打印最终绝对路径及图像尺寸。

使用示例：

```sh
pnpm -C ai-interviewer storybook:screenshot -- experimental-session-review-current-dimension-diagnosis--layout-comparison
pnpm -C ai-interviewer storybook:screenshot -- --theme dark experimental-session-review-current-dimension-diagnosis--layout-comparison
```

## 行为与失败处理

- 等待 Storybook iframe 内容、Web 字体与图片就绪后再截取；对动态图表留出短暂稳定时间。
- 若 Storybook 服务无法访问、story 页面无法加载或 Chromium 不可用，命令以非零状态退出，并说明可执行的修复步骤；不静默生成空白图。
- 默认不覆盖既有截图；用户指定 `--output` 时按指定路径写入。
- 本次实现后，用当前维度诊断 Story 运行一次完整长图作为验收证据。后续 UI 修改完成时，优先运行此命令并将截图附在交付中。

## 测试与验收

- 单元测试覆盖 story ID/URL 解析、主题参数、输出文件名与尺寸配置。
- 通过一次本机 Storybook + Chromium 端到端截图验证：输出 PNG 可读取、宽度符合固定视口与缩放、截图高度覆盖页面内容，命令返回路径和尺寸。
- 运行该工具的定向测试及前端格式/类型检查；不运行与此工具无关的全量发布构建。

## 范围外

- 不改动任何 Story 的视觉设计、夹具数据或生产 UI。
- 不提交生成的 PNG；截图仅留在本地验收目录。
- 不支持任意设备预设、批量截图、视频录制或图像差异比较。
