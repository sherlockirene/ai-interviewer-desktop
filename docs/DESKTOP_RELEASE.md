# Mac / Windows 统一发布

首发策略：下一公开版本统一为 **0.2.9**。Windows x64 明确采用 **未签名构建**，官网标注“预览版”。普通版本号与是否签名是两件事；不添加 `-rc`，不在证书失败时静默回退未签名。

## 一次配置

若要从本机执行 OSS 同步，在实际上传的机器配置 `.env.release` 中的 OSS
凭据，沿用 `.env.release.example`，不能提交 Git。GitHub Actions 构建与
GitHub Release 发布不读取这些 OSS 凭据。

若要从 Mac 本机经 SSH 调用 Windows 补产，在 Mac 的 `.env.release` 额外配置：

```dotenv
WINDOWS_RELEASE_SSH_HOST=builder@windows-build-host
WINDOWS_RELEASE_REPO=C:/workspace/ai-interviewer
```

Mac 必须已能无交互 SSH；Windows 必须能读取该仓库并具备 Node/pnpm/Python
3.11/MSVC 工具链。SSH 私钥、Git 凭据、OSS 密钥只留在各自主机的本地配置中。

## 版本和日志：只做一次

先把已验收的代码（包括本次发布脚本）合入前端 `main` 并提交，保持干净工作区，再运行原有入口：

```bash
RELEASE_NOTES="更新内容一;更新内容二;更新内容三;" pnpm version patch &&
git push origin main --follow-tags
```

产品版本只在发布应用改动时升级；纯发布工具修正不单独 bump 版本。下一次产品发布仍通过上述统一命令生成新的 `release-notes.json` 与版本 tag。

所有公开构建/上传入口从 package.json 读取版本，并校验该版本 tag 已推送。若 HEAD 正好是 tag，直接使用；若 HEAD 在 tag 之后，只允许工作区干净、tag 是 HEAD 祖先，且 tag 后的提交仅修改 `scripts/release/` 或本指南。应用源码、依赖、打包配置、版本号和发布日志仍必须与 tag 完全一致；产物清单始终记录 tag 对应提交。其他提交或任何未提交改动都会被拒绝。不能手动覆盖版本，也不能用旧 tag 假冒包含新业务代码的构建。

## GitHub Actions 自动构建和发布

推送 `v*` 版本 tag 会触发 `.github/workflows/release.yml`。工作流从本仓库的
Qdrant 固定版本 Release 取依赖，分别构建 macOS Apple Silicon、macOS Intel
和 Windows x64。三项构建全部成功后，发布任务会下载并合并构建工件，重新
校验发布清单和 SHA-256，再在本仓库创建草稿 Release、上传安装包、核对远端
摘要，最后公开 Release。Mac 上传 DMG 与 ZIP，Windows 上传安装器。

工作流使用仓库自带的 `GITHUB_TOKEN`，只给发布任务 `contents: write` 权限，
不需要额外 GitHub 密钥。Actions 工件仅作发布任务的短期传递，保留 1 天；
GitHub Release 才是长期下载位置。手动运行 `workflow_dispatch` 只构建临时
验收工件，不创建应用 Release。OSS 更新源仍由 `pnpm release:upload-oss`
单独同步，不阻塞 GitHub Release。

## 本地构建：命令不传版本号

若需本地补产或排查 CI，可在 Mac 前端仓库目录运行：

```bash
pnpm release:mac:adhoc
pnpm release:windows
```

第二条经 SSH 拉取指定 tag，在 Windows 的临时独立 Git worktree 构建并执行隔离原生冒烟，再导出/回传安装器、blockmap、feed、公开 build.json、native-smoke.json 与 SHA256SUMS.txt。它不切换 Windows 原开发分支，不复制 `.env`、私钥、OSS 凭据或整个源码目录，也不安装或启动正式应用。

在 Windows 本机：先正常拉取包含发布脚本的代码并切换到相同公开 tag 对应提交，再运行同一条命令：

```powershell
pnpm release:windows
```

本机运行不会 SSH 到自己，也不会自行升版。`build-windows.cmd` / `windows:build:latest` 仍用于开发候选包，不能替代这个公开 tag 构建入口。

成功后写入 `dist/release-mac-<arch>.json` 或 `dist/release-windows-x64.json`，记录版本/tag/提交、相对产物路径、大小和 SHA-256；上传再次重新计算实际摘要。已有版本产物目录不覆盖；若构建中断，保留现场，确认后将失败目录移走再重试，勿删除整个 dist。

## OSS 上传：显式平台或同时上传

```bash
pnpm release:upload-oss:mac
pnpm release:upload-oss:windows
# 或在两平台产物已齐全的主机上，一次上传两平台：
pnpm release:upload-oss
```

在当前版本所有平台工件齐全时，也可用 `pnpm release:upload-github` 手动补传
本仓库 Release。正常 tag 发布由 GitHub Actions 自动完成。

平台命令只处理当前 tag 对应、且已经生成并通过摘要校验的产物。`release:upload-oss` 会扫描 Mac arm64、Mac x64 和 Windows x64：找到什么就发布什么；缺少的平台/架构会提示并跳过，不阻止其他已有产物上传。若一个当前版本的清单都没有，会提示无包可传并正常结束，不要求 OSS 凭据。它只认当前版本清单，不会从 `dist` 里捡起旧版本或未登记文件。

版本目录中的安装包和配套文件按 SHA-256 做幂等检查：远端对象带有与本地产物一致的 SHA-256 时跳过，不重复上传；缺失对象才上传，并写入 SHA-256 元数据。所有当前目标的不可变文件会先完成远端检查，再开始任何写入。若同版本对象已存在但缺少 SHA-256 标记，或标记与本地不同，命令会停止并指出对象路径，不覆盖它，也不更新任何 feed/官网元数据。这样中断后重跑可以补传缺项，但不会静默改写同版本文件。上传不会自动构建或升版。

Mac 上传沿用原有 DMG/ZIP、`latest-mac.yml` 和各架构元数据地址。仅发布当前版本已构建的 Mac 架构，不覆盖另一架构在线版本；对应版本包已匹配时仍会按现有流程刷新该架构的更新 feed/元数据。

Windows 上传使用独立地址：

- 安装包等：`releases/windows/x64/v<version>/...`
- 自动更新：`releases/windows/x64/latest.yml`，相对路径指向版本目录内 EXE
- 官网：`releases/metadata-windows-x64.json`，带未签名/预览状态、版本、大小、下载链接及共用日志

Windows 版本文件先于 feed/官网入口上传，任一传输失败停止；不宣称多个 OSS 对象的发布是原子事务。首次发布前保留旧版本产物，Windows 不自动清理历史包。

## 官网和验收

需另行部署 `interviewer_back/packages/web` 的 Windows 元数据适配，沿用现有 Web-only 发布流程；不需要改 API。未成功发布 Windows 元数据时按钮仍禁用；发布后最多受既有 300 秒元数据缓存影响。

官网各平台显示自己的实际安装包版本，共用更新日志合并已发布平台记录。因此只更新 Windows 也能显示本次日志，不会把 Intel 的旧包错误标成新版本。

发布命令成功仅表示产物构建/上传完成，不代表所有真实设备场景验收完成。首次公开后核对官网 EXE、SHA256、latest.yml、旧包发现新版本、升级和数据保留；Windows 系统可能对未签名包显示安全提示，不建议关闭安全保护。现有证书模式门禁仍保留，后续签名策略需单独确认。
