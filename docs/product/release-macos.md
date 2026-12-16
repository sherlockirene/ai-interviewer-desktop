# macOS 发布指南（Ad-hoc 与 Developer ID）

本文件用于说明前端子仓在 Step 6.2 的 macOS 发布流程。

## 1）Ad-hoc 签名打包（当前默认，不发布）

用于内部 QA 与冒烟验证。

该流程会执行：构建 `.app` → Ad-hoc 签名 → 基于已签名 `.app` 生成 `zip/dmg`。

说明：

- 若设置了 `ELECTRON_UPDATE_BASE_URL`，打包阶段会在 `.app` 内自动写入 `app-update.yml`，保证安装包具备自动更新 feed 配置。
- macOS 打包阶段会按当前机器架构自动构建进程内 Speech 原生模块，并通过
  `extraResources` 放入应用资源目录。
- release 产物中的语音识别、录音权限和签名均归属主应用，不再启动辅助程序。

```bash
pnpm run release
```

或显式执行：

```bash
pnpm run release:mac:adhoc
```

产物输出目录：

- Apple Silicon：`dist/v<version>/ai-interviewer-v<version>-mac-arm64.dmg`
- Apple Silicon：`dist/v<version>/ai-interviewer-v<version>-mac-arm64.zip`
- Intel：`dist/v<version>/ai-interviewer-v<version>-mac-x64.dmg`
- Intel：`dist/v<version>/ai-interviewer-v<version>-mac-x64.zip`

命令会按当前 Mac 的原生架构自动选择 `arm64` 或 `x64`。Apple Silicon
若使用 Rosetta/x64 Node 启动发布会被前置检查拒绝，避免误上传 Intel 包。

同一个应用版本需要分别在 M 芯片和 Intel Mac 执行：

```bash
pnpm release:mac:adhoc
pnpm release:upload-oss
```

两个架构的产物和元数据相互隔离；上传顺序不影响结果。Apple Silicon
继续使用 `releases/latest/latest-mac.yml` 以兼容已安装客户端，Intel 使用
`releases/latest/x64/latest-mac.yml`。

## 2）Ad-hoc 打包并发布

用于“先不接入付费账号，但仍需要把产物上传到发布渠道”的场景。

```bash
pnpm run release:mac:adhoc:publish
```

该流程会执行：构建 `.app` → Ad-hoc 签名 → 基于已签名 `.app` 生成 `zip/dmg` → 发布上传。

注意：该命令虽然会签名并上传产物，但不包含 Developer ID + Notarization 的正式分发能力，终端用户仍可能看到安全提示。

更新说明：

- 当前更新行为为“发现更新并下载”后，点击 `Update` 打开下载页。
- 当前不再尝试在 Ad-hoc 环境里做自动安装替换。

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

## 4）Developer ID + Notarization 并发布

在本地验证签名产物后执行：

```bash
set -a
source .env.release
set +a
pnpm run release:mac:publish
```

## 4.1）发布安装包到本仓库 GitHub Release

源码和安装包 Release 位于 `sherlockirene/ai-interviewer-desktop`。推送
`v*` 版本 tag 后，GitHub Actions 会构建 macOS Apple Silicon、macOS Intel
和 Windows x64。全部平台构建成功后，工作流下载各平台工件，按发布清单
验证 SHA-256，再创建并发布同 tag 的 GitHub Release。Release 只包含安装包，
不会把 Actions 临时工件、调试文件或 Qdrant 依赖镜像混入应用资产。

本地补传当前 tag 的已校验安装包时执行：

```bash
pnpm release:upload-github
```

命令默认上传到本仓库，只上传发布清单验证过的 Mac DMG/ZIP 与 Windows
安装器；重复上传时会核对 GitHub 返回的文件大小和 SHA-256。新 Release
先以草稿创建，所有文件校验通过后才公开。也可按平台执行：

```bash
pnpm release:upload-github:mac
pnpm release:upload-github:windows
```

本地运行需要已登录且具备本仓库 Release 写入权限的 `gh` CLI。可通过
`GITHUB_RELEASE_REPOSITORY=owner/repository` 显式指定其他目标；GitHub Actions
使用本仓库的 `GITHUB_TOKEN` 和 `contents: write` 权限，不需要额外密钥。
GitHub Release 发布不依赖 OSS 上传；OSS 更新源仍可按需单独同步。

桌面包当前使用 `SEE LICENSE IN EULA.md` 专有软件元数据。发布器会接受该标记
或 `UNLICENSED`，并拒绝 MIT 或其他未确定许可标记；已发布的 `v0.2.13` 安装包
内部仍含 MIT 元数据，因此不会由此命令公开。

## 5）必需环境变量

- `CSC_LINK`
- `CSC_KEY_PASSWORD`
- `APPLE_ID`
- `APPLE_APP_SPECIFIC_PASSWORD`
- `APPLE_TEAM_ID`
- `ELECTRON_UPDATE_BASE_URL`

字段说明见 `.env.release.example`。

## 5.1）本地自动更新测试可选环境变量

- `ELECTRON_UPDATE_FEED_DIR`
- `ELECTRON_UPDATE_DOWNLOAD_URL`

用途：

- 用于把当前版本产物自动同步到本地 `generic` 更新目录。
- 配合 `ELECTRON_UPDATE_BASE_URL=http://127.0.0.1:5500` 可完成本机升级验证。
- 如果设置了 `ELECTRON_UPDATE_DOWNLOAD_URL`，点击 `Update` 时会优先打开该地址。

示例：

```bash
export ELECTRON_UPDATE_BASE_URL=http://127.0.0.1:5500
export ELECTRON_UPDATE_FEED_DIR=/Users/developer/tmp/ai-updates
export ELECTRON_UPDATE_DOWNLOAD_URL=http://127.0.0.1:5500
```

## 6）发布前检查清单

- 变更版本号前可选设置 `RELEASE_NOTES`：
  `RELEASE_NOTES="修复更新日志展示;优化下载元数据" pnpm version patch`
- 未设置 `RELEASE_NOTES` 时，`version` 生命周期会从上一个 `v*` tag
  之后的 commit 标题生成 `release-notes.json`。
- `pnpm run typecheck`
- `pnpm run lint`
- `pnpm run release`（Ad-hoc 不发布）
- `pnpm run release:mac:adhoc:publish`（Ad-hoc 发布）
- `pnpm run release:mac:developerid`（Developer ID 不发布）
- `pnpm run release:mac:publish`（Developer ID 发布）
- `pnpm release:upload-oss`（发布后同步 OSS 更新源）
- 推送 `v*` tag 后检查 Actions 的三平台构建与 GitHub Release 发布结果
- `pnpm release:upload-github`（手动补传本仓库 GitHub Release）
- 启动一次生成的 `.app` 并确认：
  - 应用可正常启动
  - 设置页可正常打开
  - STT Provider 面板可正常渲染
  - macOS 语音识别可正常工作
- 若要验证自动更新：
  - 使用 `ELECTRON_UPDATE_BASE_URL` 指向可访问的静态更新目录
  - 确认 Apple Silicon 发布目录含 `latest-mac.yml` 和 arm64 `zip`
  - 确认 Intel 发布目录含 `x64/latest-mac.yml` 和 x64 `zip`
  - 若要验证点击动作，设置 `ELECTRON_UPDATE_DOWNLOAD_URL`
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

```bash
pnpm run release:mac:publish
```

说明：

- 日常内测继续用 `pnpm run release`（Ad-hoc）即可。
- 只有对外正式分发时，再切换到 Developer ID + Notarization 流程。

## 8）本机自动更新完整验证

1. 启动本地静态服务：

```bash
cd /Users/developer/tmp/ai-updates
npx http-server -p 5500 -c-1
```

2. 设置本地更新环境变量：

```bash
export ELECTRON_UPDATE_BASE_URL=http://127.0.0.1:5500
export ELECTRON_UPDATE_FEED_DIR=/Users/developer/tmp/ai-updates
export ELECTRON_UPDATE_DOWNLOAD_URL=http://127.0.0.1:5500
```

3. 打包并同步旧版本到本地 feed：

```bash
pnpm run release:mac:adhoc:local-feed
```

4. 安装旧版本 `.app` 或 `dmg`。

5. 升级 `package.json` 版本，重新执行：

```bash
pnpm run release:mac:adhoc:local-feed
```

6. 启动已安装旧版本，等待后台下载完成。

7. 在面试列表右上角确认出现蓝底白字更新胶囊。

8. 点击 `Update`，确认打开 `ELECTRON_UPDATE_DOWNLOAD_URL`（未设置时回退为 `ELECTRON_UPDATE_BASE_URL`）。

## 免费本地模型独立分发

安装包只包含STT/TTS运行库和受信模型文件清单，不包含大模型。`prebuild`中的资源同步仅复制固定平台运行库；Mac及Windows正式/测试打包共用声明，并在afterPack验证运行库摘要及未夹带models目录。

构建机第一次发布模型前，准备原始完整资源（`node scripts/sync-local-stt-assets.mjs`、`pnpm exec tsx scripts/sync-local-tts-assets.ts`），再执行 `pnpm upload:local-models`。上传器复用`.env.release`的OSS配置，先逐文件校验全部输入，再向`local-models/v1/files/<sha256>`新增不可变数据对象，不写应用更新feed。相同对象跳过，冲突拒绝覆盖。模型清单位于`src/shared/localModels`，新增版本必须同步完整摘要和公开对象。

客户端首次启动提供STT/TTS下载选择；跳过后从设置部署。模型持久化在userData/local-models/<模型身份>/<模型版本>，与应用版本分离；暂停保留断点，取消清理未完成数据，退出后恢复为暂停且不自动联网。旧安装/开发目录里已有的同版本模型经摘要校验后迁移，不重复下载。运行库始终从签名安装包读取。

原生冒烟对无模型安装包报告runtime-only；这不等价于模型推理/听感验收。模型数据不含运行库、无需登录、没有平台扣费。基础安装不再保证首次启动立即离线推理，需事先完成模型下载。
