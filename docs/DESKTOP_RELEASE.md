# 桌面端生产发布

## 唯一生产发布入口

生产包只由本仓库的 GitHub Actions 从已推送的 `v*` tag 构建。流程固定为：

1. 三个平台 runner 分别构建 macOS arm64、macOS x64 和 Windows x64。
2. 发布任务下载本次 workflow 的原始工件，重新校验 tag、版本、原生冒烟结果和 SHA-256。
3. 上传所有安装包及 `latest-mac.yml`、`latest.yml` 更新清单到本仓库的 GitHub Release，校验 Release 资产摘要后公开。
4. 将同一批已校验的安装包镜像到阿里云 OSS，最后更新 OSS feed 和下载元数据。

GitHub Release 是生产包的唯一真相源，OSS 只作为下载备用。OSS 上传失败时，GitHub Release 仍是主源；Actions 会显示失败，修复 OSS 后可重跑发布任务。发布脚本会拒绝覆盖摘要不一致的同版本文件。

只有 tag workflow 可以发布。`workflow_dispatch` 只用于生成短期测试工件，不创建应用 Release 或上传 OSS。本地 `package:*`、`release:mac:adhoc` 和 `release:windows` 命令只用于测试/验收；本地 GitHub/OSS 上传和旧的直接 GitHub 发布器均已禁用。发布脚本还会拒绝非 tag push、其他仓库或缺少任一平台产物的请求。

## 签名策略

- macOS：GitHub Actions 使用 Ad-hoc 签名，没有 Developer ID 和公证；首次打开时用户可能需要在“系统设置 → 隐私与安全性”中允许打开。
- Windows：当前为未签名安装包；Windows 可能显示安全提示。

这是当前可用的构建策略，不代表 Apple Developer ID 或 Windows 代码签名证书签名。

## 一次版本发布

先合并并推送已验收的代码，再按仓库的版本脚本生成新版本和 `release-notes.json`，提交后创建并推送 `v<version>` tag。不要在本地生成或上传生产包；推送 tag 后到 Actions 查看三个平台和发布任务的结果。

## GitHub Actions 配置

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 中配置：

- `OSS_ACCESS_KEY_ID`
- `OSS_ACCESS_KEY_SECRET`

工作流会在公开 GitHub Release 前检查这两个 secret 是否存在。密钥只授予能写目标发布桶所需的权限，不要放进仓库文件或聊天消息。GitHub Release 使用仓库自带的 `GITHUB_TOKEN`，工作流只给发布任务 `contents: write` 和读取 Actions 工件所需权限。

Actions 短期工件只用于同一轮 workflow 的跨 runner 传递，保留 1 天；客户端安装包和更新清单以 GitHub Release 与 OSS 的版本化文件形式长期保存。

## 客户端更新地址

正式包内的更新器配置主源固定为：

- GitHub：`sherlockirene/ai-interviewer-desktop` 的正式 Release。
- OSS：`interviewer-oss-releases` 对应平台的更新 feed。

客户端先检查 GitHub。GitHub 检查或安装包下载失败时才切换到 OSS；GitHub 正常返回“没有新版本”时不会查询 OSS。macOS arm64 和 x64 共用 Release 中合并后的 `latest-mac.yml`，更新器按架构选择 ZIP；当前 Ad-hoc 更新安装由应用下载同版本 DMG 并在 Finder 打开，用户手动拖入应用程序。Windows 使用同一 Release 中的 `latest.yml`，由 electron-updater 下载并安装。

本地更新冒烟仍使用显式配置的 generic feed，不访问生产 GitHub/OSS 更新源：

```bash
pnpm smoke:update:local
```

## 本地构建和发布边界

本地构建用于排查构建错误、原生依赖和应用启动问题，不能作为用户下载的正式包。测试更新链路可用本地 feed 冒烟；真实 GitHub/OSS 发布只在下一次有意推送版本 tag 时验证。不要为测试创建正式版本 tag。

更多 macOS Ad-hoc、Developer ID 和本地 feed 测试细节见
[`product/release-macos.md`](product/release-macos.md)。
