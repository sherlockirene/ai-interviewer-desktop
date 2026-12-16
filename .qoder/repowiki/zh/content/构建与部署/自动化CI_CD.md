# 自动化CI/CD

<cite>
**本文引用的文件**
- [.github/workflows/test.yml](file://.github/workflows/test.yml)
- [.github/workflows/release.yml](file://.github/workflows/release.yml)
- [package.json](file://package.json)
- [vitest.config.ts](file://vitest.config.ts)
- [biome.json](file://biome.json)
- [electron-builder.ts](file://electron-builder.ts)
- [scripts/check-release-env.mjs](file://scripts/check-release-env.mjs)
- [scripts/stt-cpu-benchmark.ts](file://scripts/stt-cpu-benchmark.ts)
- [src/renderer/__test__/rendererStructureGuardrails.test.ts](file://src/renderer/__test__/rendererStructureGuardrails.test.ts)
- [src/main/__test__/index.autoUpdate.test.ts](file://src/main/__test__/index.autoUpdate.test.ts)
- [docs/product/release-macos.md](file://docs/product/release-macos.md)
- [README.md](file://README.md)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向AI面试官项目的自动化CI/CD流水线，系统性梳理GitHub Actions工作流的配置与执行流程，覆盖代码检查、单元测试、集成测试与端到端测试的自动化执行；明确持续集成的触发条件、分支策略与合并要求；阐述持续部署的配置，包括测试环境部署、预发布验证与生产环境发布策略；描述自动化测试脚本的编写与执行，包括测试覆盖率统计与性能基准测试；并提供workflow配置文件、环境变量设置与部署凭证管理的实践建议，以及流水线监控与故障恢复的最佳实践。

## 项目结构
本项目采用多语言混合架构（Electron + React + TypeScript），测试框架为Vitest，UI验证结合Storybook与Playwright浏览器测试。CI/CD主要通过GitHub Actions在macOS、Ubuntu与Windows三种平台上并行执行，测试与发布分别由两个独立的工作流驱动。

```mermaid
graph TB
subgraph "仓库根目录"
W1[".github/workflows/test.yml"]
W2[".github/workflows/release.yml"]
P["package.json<br/>脚本与依赖"]
V["vitest.config.ts<br/>测试配置"]
B["biome.json<br/>格式与规则"]
E["electron-builder.ts<br/>打包配置"]
end
subgraph "测试与验证"
T1["单元测试<br/>src/**/*test.ts(x)"]
T2["结构检查<br/>structure-check.ts + manifest-contract"]
T3["Storybook测试<br/>@storybook/addon-vitest"]
T4["覆盖率上报<br/>Codecov"]
end
subgraph "发布与打包"
R1["macOS/Ubuntu/Windows<br/>矩阵构建"]
R2["electron-builder<br/>签名与公证"]
R3["GitHub Releases<br/>制品上传"]
end
W1 --> T1
W1 --> T2
W1 --> T3
W1 --> T4
W2 --> R1
R1 --> R2
R2 --> R3
P --> V
P --> E
B --> W1
```

**图表来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)
- [package.json:17-85](file://package.json#L17-L85)
- [vitest.config.ts:11-119](file://vitest.config.ts#L11-L119)
- [electron-builder.ts:25-73](file://electron-builder.ts#L25-L73)

**章节来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)
- [package.json:17-85](file://package.json#L17-L85)

## 核心组件
- CI工作流（test.yml）
  - 触发条件：push到任意分支且匹配受控路径集合；pull_request且匹配受控路径集合
  - 运行环境：macos-latest
  - 步骤：安装Node.js/PNPM/Python；安装Playwright Chromium；执行单元测试与覆盖率；执行Storybook测试；执行结构检查；上传覆盖率至Codecov
- 发布工作流（release.yml）
  - 触发条件：push到标签（例如v1.2.3）
  - 运行环境：矩阵构建（macos-latest, ubuntu-latest, windows-latest）
  - 步骤：安装Node.js/PNPM；Linux平台安装必要依赖；调用action-electron-builder进行打包与发布
- 测试配置（vitest.config.ts）
  - 多项目配置：单元测试与Storybook测试（浏览器模式）
  - 覆盖率策略：v8提供者，针对renderer/application、renderer/facade、src/lib、src/shared等目录设定阈值与排除规则
- 代码质量（biome.json）
  - 格式化与Linter规则，忽略部分目录与文件
- 打包配置（electron-builder.ts）
  - 指定输出目录、资源嵌入、更新发布配置、mac/linux/win目标与元信息
- 发布前置检查（scripts/check-release-env.mjs）
  - 校验macOS签名与公证所需的关键环境变量
- 性能基准（scripts/stt-cpu-benchmark.ts）
  - 针对STT在线云轨追加与回退路径的CPU/Wall时间对比，便于性能回归评估

**章节来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)
- [vitest.config.ts:11-119](file://vitest.config.ts#L11-L119)
- [biome.json:1-61](file://biome.json#L1-L61)
- [electron-builder.ts:25-73](file://electron-builder.ts#L25-L73)
- [scripts/check-release-env.mjs:1-29](file://scripts/check-release-env.mjs#L1-L29)
- [scripts/stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)

## 架构总览
CI/CD整体架构分为“测试与验证”和“发布与打包”两大域，二者通过GitHub Actions事件驱动，分别在不同运行环境中并行执行，确保质量门禁与交付效率兼顾。

```mermaid
sequenceDiagram
participant Dev as "开发者"
participant GH as "GitHub"
participant CI as "CI工作流(test.yml)"
participant CD as "CD工作流(release.yml)"
Dev->>GH : 推送分支/PR变更
GH->>CI : 触发测试工作流
CI->>CI : 安装依赖/Python/Playwright
CI->>CI : 运行Vitest单元测试+覆盖率
CI->>CI : 运行Storybook测试
CI->>CI : 运行结构检查
CI->>GH : 上传覆盖率至Codecov
Dev->>GH : 推送版本标签(vX.Y.Z)
GH->>CD : 触发发布工作流
CD->>CD : 安装依赖/必要系统包
CD->>CD : electron-builder打包
CD->>GH : 上传制品至GitHub Releases
```

**图表来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)

## 详细组件分析

### CI工作流：test.yml
- 触发条件
  - push：匹配src、test、vitest配置、storybook相关、package.json、pnpm-lock.yaml及自身工作流文件
  - pull_request：同上路径集
- 运行矩阵：单机macos-latest
- 关键步骤
  - 安装Node.js（20）、缓存PNPM、安装Python 3.11并配置gyp
  - 安装Playwright Chromium依赖
  - 执行Vitest单元测试并生成覆盖率
  - 执行Storybook测试（浏览器模式）
  - 执行结构检查（structure-check.ts + manifest-contract）
  - 上传覆盖率至Codecov（需设置CODECOV_TOKEN）

```mermaid
flowchart TD
Start(["开始"]) --> PushPR{"push/pull_request?"}
PushPR --> |是| PathsMatch{"匹配受控路径?"}
PathsMatch --> |否| Skip["跳过工作流"]
PathsMatch --> |是| Setup["安装Node.js/PNPM/Python"]
Setup --> PW["安装Playwright Chromium"]
PW --> Unit["Vitest单元测试+覆盖率"]
Unit --> SB["Storybook测试"]
SB --> Struct["结构检查"]
Struct --> Cov["上传覆盖率至Codecov"]
Cov --> End(["结束"])
Skip --> End
```

**图表来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)

**章节来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)

### 发布工作流：release.yml
- 触发条件：push到标签（如v1.2.3）
- 条件表达式：仅当ref以refs/tags/v开头才执行
- 运行矩阵：macos-latest、ubuntu-latest、windows-latest
- 关键步骤
  - 安装Node.js/PNPM
  - Ubuntu平台apt更新与安装libarchive-tools、rpm
  - 调用action-electron-builder进行打包与发布（github_token来自GITHUB_TOKEN）
  - release: true表示构建后自动发布到GitHub Releases

```mermaid
sequenceDiagram
participant GH as "GitHub"
participant CD as "release.yml"
participant EB as "action-electron-builder"
participant REL as "GitHub Releases"
GH->>CD : 推送标签(refs/tags/vX.Y.Z)
CD->>CD : 安装Node.js/PNPM
CD->>CD : Ubuntu安装系统依赖
CD->>EB : 调用electron-builder
EB-->>CD : 产出制品
CD->>REL : 上传制品并创建Release
```

**图表来源**
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)

**章节来源**
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)

### 测试配置：vitest.config.ts
- 多项目配置
  - unit：Node环境，匹配src/**/*.test.ts(x)，使用renderer setup文件
  - storybook：浏览器模式，headless Chromium，使用Playwright提供者，启用@storybook/addon-vitest插件
- 覆盖率策略（v8）
  - 包含目录：renderer/application、renderer/facade、src/lib、src/shared
  - 排除目录：node_modules、dist、storybook相关、*.stories.*、类型文件、主进程/preload等
  - 阈值：lines/statements/functions/branches均不低于70%/60%

```mermaid
flowchart TD
Cfg["vitest.config.ts"] --> Extends["unit项目<br/>Node环境"]
Cfg --> SB["storybook项目<br/>Browser(headless)"]
Extends --> Cov["覆盖率配置<br/>v8 + 阈值"]
SB --> PW["Playwright提供者"]
Cov --> Include["包含目录"]
Cov --> Exclude["排除目录"]
```

**图表来源**
- [vitest.config.ts:11-119](file://vitest.config.ts#L11-L119)

**章节来源**
- [vitest.config.ts:11-119](file://vitest.config.ts#L11-L119)

### 代码质量：biome.json
- 组织导入、格式化（缩进、行长、换行）
- Linter规则（推荐规则为主，部分规则关闭或降级）
- 忽略目录：dist、node_modules、output.tailwind.css、vad资源、.claude

**章节来源**
- [biome.json:1-61](file://biome.json#L1-L61)

### 打包配置：electron-builder.ts
- 输出目录：dist/v<version>
- 资源嵌入：额外打包SpeechSttHelper资源
- 更新发布：根据环境变量解析发布配置
- 平台目标：mac（zip、dmg、dir）、linux（多目标）、win（zip、portable）
- 元信息：appId、productName、版权、图标、权限描述

**章节来源**
- [electron-builder.ts:25-73](file://electron-builder.ts#L25-L73)

### 发布前置检查：scripts/check-release-env.mjs
- 校验变量：CSC_LINK、CSC_KEY_PASSWORD、APPLE_ID、APPLE_APP_SPECIFIC_PASSWORD、APPLE_TEAM_ID、ELECTRON_UPDATE_BASE_URL
- 缺失则输出错误并退出，通过则输出成功信息

**章节来源**
- [scripts/check-release-env.mjs:1-29](file://scripts/check-release-env.mjs#L1-L29)

### 性能基准：scripts/stt-cpu-benchmark.ts
- 场景：对比当前与遗留策略的云轨追加与回退路径
- 指标：wall time、CPU time、CPU/Wall比率
- 用途：性能回归评估与热点定位

**章节来源**
- [scripts/stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)

### 测试用例示例
- 渲染器结构守卫测试：src/renderer/__test__/rendererStructureGuardrails.test.ts
  - 覆盖顶层目录白名单、禁止导入路径段、命名规范、API边界等
- 主进程自动更新集成测试：src/main/__test__/index.autoUpdate.test.ts
  - 通过hoisted与mock验证引导流程中注册自动更新

**章节来源**
- [src/renderer/__test__/rendererStructureGuardrails.test.ts:1-484](file://src/renderer/__test__/rendererStructureGuardrails.test.ts#L1-L484)
- [src/main/__test__/index.autoUpdate.test.ts:1-140](file://src/main/__test__/index.autoUpdate.test.ts#L1-L140)

## 依赖关系分析
- 工作流依赖
  - test.yml依赖package.json中的脚本与Vitest配置，以及Codecov上传动作
  - release.yml依赖electron-builder配置与action-electron-builder
- 质量门禁
  - Vitest覆盖率阈值与biome格式/规则共同构成质量门槛
  - 结构检查保障渲染器目录与导入边界
- 发布前提
  - macOS发布需满足check-release-env.mjs的环境变量校验

```mermaid
graph LR
TestW["test.yml"] --> Pkg["package.json"]
TestW --> Vit["vitest.config.ts"]
TestW --> Bio["biome.json"]
TestW --> Cov["Codecov上传"]
RelW["release.yml"] --> EB["electron-builder.ts"]
RelW --> Act["action-electron-builder"]
EB --> Env["check-release-env.mjs"]
Vit --> Cov
Pkg --> Vit
Bio --> TestW
```

**图表来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)
- [package.json:17-85](file://package.json#L17-L85)
- [vitest.config.ts:11-119](file://vitest.config.ts#L11-L119)
- [biome.json:1-61](file://biome.json#L1-L61)
- [electron-builder.ts:25-73](file://electron-builder.ts#L25-L73)
- [scripts/check-release-env.mjs:1-29](file://scripts/check-release-env.mjs#L1-L29)

**章节来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)
- [package.json:17-85](file://package.json#L17-L85)
- [vitest.config.ts:11-119](file://vitest.config.ts#L11-L119)
- [biome.json:1-61](file://biome.json#L1-L61)
- [electron-builder.ts:25-73](file://electron-builder.ts#L25-L73)
- [scripts/check-release-env.mjs:1-29](file://scripts/check-release-env.mjs#L1-L29)

## 性能考量
- 测试性能
  - Vitest多项目并行：unit与storybook项目可并行执行，缩短总耗时
  - 浏览器测试headless模式：减少图形开销，提升稳定性
- 覆盖率成本
  - 覆盖率阈值与包含/排除规则平衡覆盖率与性能
- 发布性能
  - 矩阵构建在多平台并行，缩短整体交付周期
  - Ubuntu平台提前安装系统依赖，避免构建期重复下载

**章节来源**
- [vitest.config.ts:11-119](file://vitest.config.ts#L11-L119)
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)

## 故障排查指南
- CI工作流无法触发
  - 检查push/pull_request路径匹配是否覆盖到变更文件
  - 确认工作流文件路径与权限
- Python依赖问题
  - 确保安装Python 3.11并配置gyp；若出现distutils缺失，按README指引安装虚拟环境与setuptools
- Playwright浏览器测试失败
  - 确认已执行安装Chromium依赖；浏览器headless模式下注意截图/音频相关测试的兼容性
- 覆盖率上传失败
  - 确认设置CODECOV_TOKEN；检查覆盖率文件路径与格式
- 发布失败
  - macOS发布前执行release:env:check，确保CSC_LINK、CSC_KEY_PASSWORD、APPLE_ID、APPLE_APP_SPECIFIC_PASSWORD、APPLE_TEAM_ID、ELECTRON_UPDATE_BASE_URL均配置
  - Ubuntu平台缺少系统依赖导致打包失败时，确认apt更新与安装libarchive-tools、rpm
- 结构检查失败
  - 遵循渲染器目录与导入边界规范，修正违规导入与命名

**章节来源**
- [README.md:103-121](file://README.md#L103-L121)
- [scripts/check-release-env.mjs:1-29](file://scripts/check-release-env.mjs#L1-L29)
- [src/renderer/__test__/rendererStructureGuardrails.test.ts:1-484](file://src/renderer/__test__/rendererStructureGuardrails.test.ts#L1-L484)

## 结论
本项目的CI/CD体系以GitHub Actions为核心，通过test.yml与release.yml分别承担质量门禁与交付发布职责。测试配置与覆盖率策略确保关键业务逻辑的可测性与稳定性；发布配置与前置检查保障macOS签名与公证的合规性。建议在现有基础上进一步完善：
- 将结构检查与biome规则纳入PR检查，前置拦截违规提交
- 在release.yml中增加预发布验证步骤（如本地更新验证）
- 将性能基准脚本纳入CI，形成性能回归基线

## 附录
- 触发条件与分支策略
  - CI：push到任意分支且匹配受控路径；pull_request匹配受控路径
  - 发布：仅push到以v开头的标签
- 合并要求
  - 建议：PR需通过CI全部步骤并通过代码审查
- 环境变量与凭证
  - CI覆盖率：CODECOV_TOKEN
  - 发布：GITHUB_TOKEN（action自动提供）；macOS签名：CSC_LINK、CSC_KEY_PASSWORD、APPLE_ID、APPLE_APP_SPECIFIC_PASSWORD、APPLE_TEAM_ID、ELECTRON_UPDATE_BASE_URL
- 监控与报告
  - CI状态徽章与Codecov覆盖率报告已在README展示
- 参考文档
  - macOS发布流程与检查清单详见docs/product/release-macos.md

**章节来源**
- [.github/workflows/test.yml:1-65](file://.github/workflows/test.yml#L1-L65)
- [.github/workflows/release.yml:1-49](file://.github/workflows/release.yml#L1-L49)
- [README.md:1-7](file://README.md#L1-L7)
- [docs/product/release-macos.md:1-215](file://docs/product/release-macos.md#L1-L215)