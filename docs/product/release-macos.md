# macOS 构建与更新测试指南

生产发布唯一入口是推送版本 tag 后运行的 GitHub Actions。完整流程、OSS secrets
和客户端 GitHub 优先/OSS 备用更新策略见
[`../DESKTOP_RELEASE.md`](../DESKTOP_RELEASE.md)。本文只说明本地构建和更新测试。

## 1）Ad-hoc 签名打包（当前默认，不发布）

用于内部 QA 与冒烟验证。

该流程会执行：构建 `.app` → Ad-hoc 签名 → 基于已签名 `.app` 生成 `zip/dmg`。

说明：

- 正式打包默认把 GitHub Release 写入 `.app` 的 `app-update.yml`；本地 feed 冒烟会显式设置 `ELECTRON_UPDATE_PROVIDER=generic`。
- macOS 打包阶段会按当前机器架构自动构建进程内 Speech 原生模块，并通过
  `extraResources` 放入应用资源目录。
- release 产物中的语音识别、录音权限和签名均归属主应用，不再启动辅助程序。

```bash
pnpm package:prod:mac:adhoc
```

或显式执行：

```bash
pnpm package:prod:mac:adhoc
```

产物输出目录：

- Apple Silicon：`dist/v<version>/ai-interviewer-v<version>-mac-arm64.dmg`
- Apple Silicon：`dist/v<version>/ai-interviewer-v<version>-mac-arm64.zip`
- Intel：`dist/v<version>/ai-interviewer-v<version>-mac-x64.dmg`
- Intel：`dist/v<version>/ai-interviewer-v<version>-mac-x64.zip`

命令会按当前 Mac 的原生架构自动选择 `arm64` 或 `x64`。Apple Silicon
若使用 Rosetta/x64 Node 启动构建会被前置检查拒绝，避免误产出 Intel 包。

本地构建只用于验证，不上传到 GitHub 或 OSS。生产包由 tag CI 一次构建三平台并上传同一批产物。不能从本机补产后手动上传。

当前签名和更新说明：

- GitHub Release 是更新主源，检查或下载失败时才尝试 OSS。
- Ad-hoc 更新会下载对应架构 DMG 并在 Finder 打开；用户需要手动安装。
- Ad-hoc 签名不等于 Developer ID 或公证，首次打开可能需要在系统设置中允许。

## 3）Developer ID + Notarization 打包（不发布）

1. 复制并填写发布环境变量文件：

```bash
cp .env.release.example .env.release
```

2. 导出环境变量（或在当前 shell 中加载）：

```bash
set -a
source .env.release
set +a
```

3. 执行签名打包：

```bash
pnpm run release:mac:developerid
```

该命令会先执行 `release:env:check`，如果关键环境变量缺失会立即失败。

## 4）生产发布

不要从本机发布 Developer ID、Ad-hoc 或 OSS 安装包。生产发布只接受公开源仓库的版本 tag，工作流会先校验三个平台和 OSS secrets，再从同一批 Actions 工件发布 GitHub Release 并镜像 OSS。具体步骤见 [`../DESKTOP_RELEASE.md`](../DESKTOP_RELEASE.md)。

桌面包当前使用 `SEE LICENSE IN EULA.md` 专有软件元数据。发布器会接受该标记
或 `UNLICENSED`，并拒绝 MIT 或其他未确定许可标记；已发布的 `v0.2.13` 安装包
内部仍含 MIT 元数据，因此不会由此命令公开。

## 5）Developer ID 本地构建环境变量

- `CSC_LINK`
- `CSC_KEY_PASSWORD`
- `APPLE_ID`
- `APPLE_APP_SPECIFIC_PASSWORD`
- `APPLE_TEAM_ID`
- `ELECTRON_UPDATE_BASE_URL`：正式 OSS 备用地址或本地测试 feed 地址

字段说明见 `.env.release.example`。

## 5.1）本地自动更新测试可选环境变量

- `ELECTRON_UPDATE_FEED_DIR`

用途：

- 本地双版本冒烟使用 `generic` feed；正式包默认使用 GitHub Release。
- 配合 `ELECTRON_UPDATE_BASE_URL=http://127.0.0.1:5500` 完成本机升级验证。
- 生产更新先查 GitHub，只有检查或下载失败时才查 OSS。

示例：

```bash
export ELECTRON_UPDATE_BASE_URL=http://127.0.0.1:5500
export ELECTRON_UPDATE_FEED_DIR=/Users/developer/tmp/ai-updates
```

## 6）发布前检查清单

- 变更版本号前可选设置 `RELEASE_NOTES`：
  `RELEASE_NOTES="修复更新日志展示;优化下载元数据" pnpm version patch`
- 未设置 `RELEASE_NOTES` 时，`version` 生命周期会从上一个 `v*` tag
  之后的 commit 标题生成 `release-notes.json`。
- `pnpm run typecheck`
- `pnpm run lint`
- `pnpm package:prod:mac:adhoc`（本地构建测试，不发布）
- `pnpm run release:mac:developerid`（本地签名构建测试，不发布）
- `pnpm smoke:update:local`（本地 generic feed 更新冒烟）
- 有意推送版本 tag 后，在 Actions 中检查三平台构建、GitHub Release 和 OSS 镜像
- 启动一次生成的 `.app` 并确认：
  - 应用可正常启动
  - 设置页可正常打开
  - STT Provider 面板可正常渲染
  - macOS 语音识别可正常工作
- 若要验证自动更新：
  - 本地双版本测试使用 `ELECTRON_UPDATE_BASE_URL`、`ELECTRON_UPDATE_FEED_DIR` 指向本地静态目录
  - 执行 `pnpm smoke:update:local`，确认旧包发现新包并能下载安装
  - 正式构建的主更新源是 GitHub Release；OSS 只在 GitHub 请求失败时作为备用
- 若要自动同步本地 feed：
  - 设置 `ELECTRON_UPDATE_FEED_DIR`
  - 执行 `pnpm run release:mac:adhoc:local-feed`
- 确认 `dist/v<version>/` 下产物存在
- 记录最终产物名称与体积，写入分发说明

## 7）从 Ad-hoc 迁移到 Developer ID（后期切换清单）

当你已有 Apple Developer 付费账号后，按以下顺序切换：

1. 准备证书与密钥
  - 在 Apple Developer 创建 `Developer ID Application` 证书
  - 导出 `.p12` 证书并确认密码

2. 配置 6 个必填环境变量（`.env.release`）
  - `CSC_LINK`：`.p12` 的路径或 Base64 内容
  - `CSC_KEY_PASSWORD`：`.p12` 密码
  - `APPLE_ID`：用于公证的 Apple ID
  - `APPLE_APP_SPECIFIC_PASSWORD`：该 Apple ID 的 App 专用密码
  - `APPLE_TEAM_ID`：开发者团队 ID
  - `ELECTRON_UPDATE_BASE_URL`：静态更新源地址（如 `http://127.0.0.1:5500` 或正式 CDN）

3. 加载环境变量并预检

```bash
set -a
source .env.release
set +a
pnpm run release:env:check
```

4. 先做不发布验证（推荐）

```bash
pnpm run release:mac:developerid
```

5. 验证通过后再正式发布

生产发布仍必须通过公开源仓库的 tag workflow。要把 Developer ID 签名加入生产 CI，需单独配置并验证 Actions 签名凭据；本地构建不直接发布。

## 8）本机自动更新完整验证

设置本地 feed 环境变量后运行：

```bash
export ELECTRON_UPDATE_BASE_URL=http://127.0.0.1:5500
export ELECTRON_UPDATE_FEED_DIR=/Users/developer/tmp/ai-updates
pnpm smoke:update:local
```

该命令用本地 generic feed 构建前后两个版本，并恢复版本文件。按命令输出安装旧版，启动后确认发现新版本、下载 DMG 并在 Finder 中打开。该流程不连接生产 GitHub/OSS，也不发布安装包。

## 免费本地模型独立分发

安装包只包含STT/TTS运行库和受信模型文件清单，不包含大模型。`prebuild`中的资源同步仅复制固定平台运行库；Mac及Windows正式/测试打包共用声明，并在afterPack验证运行库摘要及未夹带models目录。

构建机第一次发布模型前，准备原始完整资源（`node scripts/sync-local-stt-assets.mjs`、`pnpm exec tsx scripts/sync-local-tts-assets.ts`），再执行 `pnpm upload:local-models`。上传器复用`.env.release`的OSS配置，先逐文件校验全部输入，再向`local-models/v1/files/<sha256>`新增不可变数据对象，不写应用更新feed。相同对象跳过，冲突拒绝覆盖。模型清单位于`src/shared/localModels`，新增版本必须同步完整摘要和公开对象。

客户端首次启动提供STT/TTS下载选择；跳过后从设置部署。模型持久化在userData/local-models/<模型身份>/<模型版本>，与应用版本分离；暂停保留断点，取消清理未完成数据，退出后恢复为暂停且不自动联网。旧安装/开发目录里已有的同版本模型经摘要校验后迁移，不重复下载。运行库始终从签名安装包读取。

原生冒烟对无模型安装包报告runtime-only；这不等价于模型推理/听感验收。模型数据不含运行库、无需登录、没有平台扣费。基础安装不再保证首次启动立即离线推理，需事先完成模型下载。
