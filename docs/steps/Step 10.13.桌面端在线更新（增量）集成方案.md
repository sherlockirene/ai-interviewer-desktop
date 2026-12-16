# Step 10.13 — 桌面端在线更新（增量）集成方案（最小改动 / 先 macOS 闭环）

## Overview

当前 `ai-interviewer` 已具备 `electron-builder` 打包与发布脚本，但尚未接入运行时自动更新能力。  
本步骤目标是在不改动现有 `main / preload / renderer` 分层、不引入后端改造的前提下，为首装用户提供“在线增量更新”能力。

---

## Goal

- 在生产包中启用自动检查更新、下载更新、重启安装。
- 优先完成 macOS 更新闭环（与现有发布链路一致）。
- 使用最小改动方式接入：主进程新增更新模块 + builder 增加 publish 配置。
- 提供可复现的本地验收方案（Node 静态服务）。

---

## Non-Goals

- 不改造业务 API，不要求后端参与。
- 不在本步骤实现灰度发布、强制升级、用户分群策略。
- 不在本步骤扩展 Windows 安装器体系（如 NSIS）。
- 不在本步骤重构现有 Settings / About 页面结构。

---

## Scope Boundaries

- 仅限 `ai-interviewer` 子仓。
- 重点范围：
  - `src/main/index.ts`
  - `src/main/update/*`（新增）
  - `src/shared/app/ipc.ts`（如需增加更新事件通道）
  - `src/preload/api.ts`（如需暴露手动检查更新 API）
  - `electron-builder.ts`
  - `package.json`（脚本与依赖）
  - `docs/product/release-macos.md`（发布说明补充）

---

## Architecture Decision

1. 更新引擎使用 `electron-updater`（与 `electron-builder` 配套，改动最小）。
2. 发布源优先采用 `generic` 静态地址（可用 GitHub Releases、OSS、CDN、本地 Node 静态服务）。
3. 默认策略：
   - 应用启动后延迟检查更新（生产环境）。
   - 有更新则后台下载。
   - 下载完成后不弹框；在面试列表右上角显示可点击胶囊，由用户显式触发安装。
4. 后端为可选项，不是前置依赖。

---

## Step 10.13.1 — 最小代码接入（主进程）

### Goal

在不影响现有业务链路的前提下，完成自动更新主链路接入。

### Implementation Plan

1. 新增依赖：
   - `electron-updater`
2. 新增主进程模块（建议）：
   - `src/main/update/registerAutoUpdate.ts`
3. 在模块中封装：
   - `checkForUpdates`（启动后延迟调用）
   - 更新状态日志（checking / available / not-available / downloaded / error）
   - `quitAndInstall`
4. 在 `src/main/index.ts` 的 `app.whenReady()` 后注册更新模块。
5. 严格限制环境：
   - 开发环境不触发自动更新
   - 仅在打包后生产环境启用

### Acceptance

- 生产包启动后可执行更新检查。
- 不影响现有 IPC、STT、AI、Auth 启动流程。
- 更新失败不会导致应用崩溃。

---

## Step 10.13.2 — 发布配置与产物约束

### Goal

确保发布产物满足差分更新要求。

### Implementation Plan

1. 在 `electron-builder.ts` 增加 `publish` 配置（`generic` 或 `github`）。
2. 统一版本发布规则：
   - 每次发布必须升级 `version`。
3. 产物要求（macOS）：
   - `latest-mac.yml`
   - `*.zip`
   - `*.zip.blockmap`
4. 与现有发布脚本保持一致（`release:mac:*`），不新增平行发布体系。

### Acceptance

- 发布目录中存在完整元数据 + 包体 + blockmap。
- 客户端可从发布源识别新版本并开始下载。

---

## Step 10.13.3 — UI 最小交互策略

### Goal

在最小改动前提下给用户可理解的更新反馈。

### Implementation Plan

1. 第一阶段 UI 采用非模态胶囊提示：
   - 位置：面试列表右上角
   - 样式：蓝底白字胶囊
   - 行为：仅在更新已下载完成后展示；点击后执行安装
2. 第二阶段（可选）再补：
   - Settings 页“检查更新”按钮
   - About 页显示真实运行版本与更新状态
3. 保持 UI 只消费状态，不直接调用底层更新逻辑。

### Acceptance

- 用户可感知“有更新可安装”。
- 不引入弹框或模态打断流程。

---

## Step 10.13.4 — 本地验收方案（Node 静态服务）

### Goal

在本地无需后端即可完整验证更新链路。

### Test Setup

1. 准备本地更新目录（示例）：
   - `~/tmp/ai-updates`
2. 在目录内启动 Node 静态服务（任选其一）：
   - `npx http-server -p 5500 -c-1`
   - `npx serve -l 5500`
3. `publish.url` 指向：
   - `http://127.0.0.1:5500`

### Test Procedure（0.1.0 -> 0.1.1）

1. 构建并发布 `0.1.0` 到本地更新目录，安装 `0.1.0`。
2. 代码做可见改动，版本升级到 `0.1.1`。
3. 构建并发布 `0.1.1` 到同一目录（保证元数据与包体一致）。
4. 启动已安装的 `0.1.0`，触发更新检查。
5. 验证下载完成后执行重启安装。
6. 重启后确认运行版本为 `0.1.1`。

### Mandatory Cases

1. 正常升级：`0.1.0 -> 0.1.1` 成功。
2. 无更新：当前版本已最新。
3. 下载失败：发布源不可达时提示明确错误。
4. 元数据/包不一致：更新失败且有日志。
5. 重启安装后版本校验正确。

### Acceptance

- 本地可重复完成至少 1 次成功升级闭环。
- 失败场景均可观测、可诊断。

---

## Step 10.13.5 — 风险与回滚

### Risks

1. 签名不一致导致安装失败。
2. 发布源元数据与包体不匹配导致更新错误。
3. 在开发模式误触发更新逻辑造成噪声。

### Rollback Plan

1. 通过配置开关临时关闭自动检查更新。
2. 回退到上一版本发布元数据。
3. 保留手动下载包的兜底分发方式。

---

## Backend Dependency Clarification

- 本步骤默认不依赖后端。
- 仅在以下诉求出现时才需要后端参与：
  - 灰度发布与用户分层
  - 强制升级
  - 下载鉴权（私有分发）
  - 更新行为统计与审计

---

## Final Checklist (Must print after Step 10.13)

- [ ] `electron-updater` 已接入主进程，开发环境默认禁用。
- [ ] `electron-builder` 发布配置可输出可增量更新产物。
- [ ] 本地 Node 静态服务验收通过（至少 1 次版本升级闭环）。
- [ ] 失败场景具备清晰日志与用户反馈。
- [ ] 发布文档已更新（含本地验证步骤与常见故障排查）。
