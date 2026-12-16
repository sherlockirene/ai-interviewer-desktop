# Windows 正式候选包

公开普通版本（首版 0.2.9）、Mac→Windows tag 构建和 OSS 上传请使用 [统一发布指南](DESKTOP_RELEASE.md)。下述一键脚本保留为开发候选包流程，不再将 RC 作为公开未签名版本的唯一方式。

Mac 开发并提交推送后，在 Windows 原生 x64 工作区拉取指定提交。构建不会上传 Release、OSS 或更新 feed；公开发布在候选包验收后执行。

## 本机候选构建

### 一键拉取与打包（推荐）

在 Windows 仓库根目录双击 `build-windows.cmd`，或在 PowerShell 运行：

```powershell
cd C:\workspace\ai-interviewer
pnpm windows:build:latest
# 需要固定候选版本时：
pnpm windows:build:latest 0.2.8-rc.8
```

脚本快进拉取 **当前分支**，安装锁定依赖，沿用正式候选构建器生成 NSIS、
SHA256、构建元数据与隔离原生冒烟报告，最后打印产物目录。
不指定版本时使用 package.json 的基础版本加 UTC 时间戳 RC 标识；每次构建
使用独立的 `dist/windows-local-*` 目录，不覆盖旧包。

有未提交的手工改动、未推送提交、分支分叉或命令失败时立即停止；不会 stash、
reset、切分支或删除改动。仅允许现有构建必然重生成的两个 registry 文件的内容修改
（`src/lib/ai/providers/__registry__/index.ts` 与
`src/shared/providers/generatedPluggableManifests.ts`）；若它们阻挡拉取，Git 仍会
停止而非强行覆盖。

需要已有 Node/pnpm/Git 和私有仓库拉取权限。首次取得脚本仍需正常 `git pull`；
之后只运行上述入口。脚本不会启动/关闭正在使用的应用，不会运行安装器，
不会修改正式用户数据或上传；包内原生冒烟仍在独立临时目录执行，不录音。

### 手动显式构建

Windows 工具链沿用测试包环境。以下公开参数必须显式提供；后端复用 Mac 正式服务，Windows feed 使用独立目录。

```powershell
$env:WINDOWS_RELEASE_VERSION = '0.2.8-rc.1'
$env:GITHUB_SHA = (git rev-parse HEAD).Trim()
$env:API_BASE_URL = 'https://api.simpleloop.cn'
$env:WINDOWS_UPDATE_BASE_URL = 'https://interviewer-oss-releases.oss-cn-hangzhou.aliyuncs.com/releases/windows/x64'
$env:WINDOWS_SIGNING_MODE = 'unsigned-rc'
pnpm package:windows:release
if ($LASTEXITCODE -ne 0) { throw 'Windows candidate build failed' }
```

`unsigned-rc` 仅用于带预发布标识的版本；公开首发已经明确采用普通版本号和 `unsigned`，由 `release:windows` 自动设置。正式签名构建使用 `WINDOWS_SIGNING_MODE=certificate`、`WINDOWS_PUBLISHER_NAME` 和进程环境中的 `WIN_CSC_LINK`/证书密码；凭据不能提交或收入安装包。证书模式缺少材料仍会失败，不回退未签名。

默认产物目录为 `dist/windows-release-v<version>-<commit>`。可用 `WINDOWS_RELEASE_OUTPUT_NAME` 指定新的目录名；目录已存在时构建停止，不清理旧安装包。

包内 Electron 冒烟使用独立临时数据目录和 26333/26334 端口，验证 SQLite、Qdrant、本地固定音频 STT 及清理。STT 在真实 utility process 中执行；报告额外记录启动/解码时的主进程心跳间隔，超过 1000ms 阻断构建。此检查不录音、不请求生产 AI、不访问用户正式数据。

## 身份与升级

- 正式应用名“面试舱”，Windows appId `cn.simpleloop.interviewer`，可执行文件 `ai-interviewer.exe`。
- 正式数据目录 `%APPDATA%\ai-interviewer`；测试版仍使用其原独立目录，不自动迁移测试数据。
- 更新使用 Windows NSIS EXE，复用现有更新按钮和 IPC。点击后下载，再次点击执行安装；安装前回收 STT/Qdrant，跳过重复退出确认。
- feed 和下载对象使用 Windows 专属目录，与 Mac 的 latest-mac.yml/DMG/ZIP 分开。构建与包内客户端均明确使用 latest 通道，生成 latest.yml，但不上传。
- 安装器、SHA256SUMS.txt、build.json、native-smoke.json、更新 YAML 和 blockmap 必须来自同一次构建。

## 发布前验收

需要分别记录真实麦克风/系统音频转写、停止后设备切换、框选截图/OCR、快捷键、多屏缩放、Windows 11，以及从旧版本升级后数据保留与退出清理。启动/识别/停止中不允许切换设备，不做热切换。框选支持任一单屏内的矩形，多屏拼接不在本轮范围。固定音频冒烟不能替代这些场景。

公开前保留前一版本安装器及对应校验和。涉及数据库结构变化时应先评估旧版能否读取新数据，不能把旧安装器等同于无条件的数据回滚。
