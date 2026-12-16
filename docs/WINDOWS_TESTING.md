# Windows 测试包

目标：Windows 11 x64。测试机只需安装应用，无需源码、Node、Python、Docker 或编译工具。

当前开发后端为 Mac 的局域网地址 `http://192.0.2.10:8787`，对应本地后端 `pnpm dev`。测试机浏览器先打开该地址的 `/healthz`，应返回 `{"ok":true}`；测试机的 `localhost` 指向 Windows 自身。Mac IP 变化后需修改测试构建地址并重新产包。正式 Windows 发布将沿用 Mac 的生产 API 配置，不复用测试渠道地址。

## 构建

在 GitHub Actions 选择 **Windows test package**，选择测试分支，填写 API 地址后运行。地址也可配置为仓库变量 `WINDOWS_TEST_API_BASE_URL`，缺失时构建拒绝继续。新建的 workflow_dispatch 工作流需要先存在于默认分支，才能从 Actions 页面选择运行；在此之前可在独立 Windows 构建环境运行 `pnpm package:windows:test`。

首次 CI 验证也可手动推送指向测试提交的 `windows-test-*` 标签；此入口只生成测试 artifact，不匹配现有 Mac 发布使用的 `v*` 标签。标签触发须先配置上述仓库变量。无需为首次验证提前合并前端 main。

Windows 构建环境需要 Node 22、pnpm 10、Python 3.11、Visual Studio C++ 工具。安装依赖时使用 `pnpm install --frozen-lockfile --ignore-scripts` 和 `pnpm rebuild electron esbuild sharp`，再提供 `WINDOWS_TEST_API_BASE_URL`、完整提交 SHA `GITHUB_SHA`、数字构建号 `GITHUB_RUN_NUMBER`。

仅当包内 Electron 的 SQLite 读写、Qdrant 健康/退出和固定音频 STT 冒烟通过时，构建器才生成安装器。CI 不创建正式 Release，不更新 OSS 或自动更新 feed。

## 安装和反馈

1. 下载成功运行的 artifact 并解压，查看 `build.json` 中的提交号及后端地址；后端若为生产环境，登录、账号、额度和服务端数据仍为真实数据。
2. 使用 PowerShell `Get-FileHash .\安装包文件名.exe -Algorithm SHA256`，与 `SHA256SUMS.txt` 核对。
3. 运行 `*-setup.exe`，按当前用户安装“面试舱测试版”。首版没有 Windows 签名；系统可能显示发布者未知。若组织策略阻止运行，保留提示并反馈，不修改安全策略。
4. 启动后，原生“测试工具”菜单和窗口标题显示构建号及后端 origin。菜单可导出诊断 JSON；诊断不包含原始日志、凭据、截图、音频或转写正文。
5. 检查启动、设置页面、退出和再次启动；在任务管理器确认退出后不残留本次启动的 Qdrant。记录构建号、步骤、预期、实际结果，并附诊断 JSON。
6. 更新测试包时先退出，再安装新的测试包。首版不自动更新，也不迁移正式版的数据。卸载测试版默认保留测试数据。

## 隔离和验收边界

测试数据在 `%APPDATA%\ai-interviewer-windows-test`，Qdrant HTTP/gRPC 使用 127.0.0.1:16333/16334。发现端口占用时拒绝复用未知服务，不停止其他进程。正式版目录和默认端口不受测试版配置影响。

本阶段验证构建、启动和诊断链路。真实麦克风、会议系统音频、权限恢复、桌面框选、多屏 DPI 和完整安装升级仍需逐项验收。诊断中的 `not_tested` 表示未执行，不能视为通过。
