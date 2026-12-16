# 面试舱 项目计划（plan.md）

> 本文件用于描述项目的阶段性目标、执行顺序和完成标准。
> 它是项目推进与 AI 协作的唯一事实来源（Source of Truth）。
> 不包含具体实现细节或 Prompt 指令。

---

## 一、项目目标概述

面向桌面面试场景，交付可用、可测、可扩展的面试辅助能力，整体功能设计点包括：

- 实时语音转写：将会议语音转换为可视文本，支持 partial/final 区分与状态反馈
- 关键词唤醒触发 AI：通过指定触发词或策略启动 AI 生成，避免频繁打断
- 短期/长期记忆与检索：短期上下文拼接与裁剪；长期记忆支持检索与过滤（含 RAG 与自定义知识库接入）
- AI 参考回答生成：输出结构化答案（summary/key points/explanation），供用户判断与组织
- 桌面级独立运行与非侵入式使用：不干扰会议软件，支持置顶/透明度/隐藏控制
- 清晰的应用层架构：UI 仅消费 ViewState，流程与状态在应用层编排，便于扩展与演进


---

## 二、总体实施原则

- 按 **Milestone → Step** 小步推进
- 每个 Step 必须可独立实现、可验证、可回滚
- 工程优先于功能，稳定优先于完整
- AI 框架遵循延迟引入，不侵入 UI/preload/核心接口

---

## 三、里程碑与执行计划

---

## 全局继承与同步原则
- 继承的全局规则: 继承架构分层、Intent/状态机、UI/Application/Facade 边界
- 变更与同步原则: 变更先改拆分文档；影响里程碑目标/完成状态/验收条件才回写 plan.md

## Milestone 1 — 工程底座与基础设施

#### Milestone Summary
- 概述: 聚焦工程底座与基础设施，覆盖该里程碑下全部 Step。

### Step 1.1 — 项目初始化与目录结构确认（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 初始化 Electron + React + TypeScript 并固定目录结构。 目标是：交付可启动的基础工程与清晰目录组织。
- 核心功能: 初始化 Electron + React + TypeScript 工程; 固定 main/preload/renderer 分层结构; 确保基础启动流程稳定
- 权威来源: `docs/steps/Step 1.1.项目初始化与目录结构确认（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 1.2 — 基础工具链配置（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 完成样式与格式化工具链配置。 目标是：让 Tailwind 与格式化工具可用、可验证。
- 核心功能: 配置 TailwindCSS; 配置 ESLint/Prettier/Biome
- 权威来源: `docs/steps/Step 1.2.基础工具链配置（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 1.3 — 测试基础设施就绪（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 建立可运行的单测与 Storybook。 目标是：交付可执行测试框架与 UI 预览能力。
- 核心功能: 接入 Vitest; 接入 Storybook
- 权威来源: `docs/steps/Step 1.3.测试基础设施就绪（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 2 — 感知能力构建（输入层）

#### Milestone Summary
- 概述: 聚焦感知能力构建（输入层），覆盖该里程碑下全部 Step。

### Step 2.1 — 系统音频捕获模块（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 实现系统/会议音频捕获与统一输出格式。 目标是：输出可录制、可复用的音频数据通道。
- 核心功能: 捕获系统/会议音频并统一格式; 提供跨平台支持（Windows/macOS/Linux）; macOS 给出权限/降级策略说明; 允许 dev-only 集成验证页面
- 权威来源: `docs/steps/Step 2.1.系统音频捕获模块（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 2.2 — 语音转文本（STT）模块（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 实现 batch STT 转写。 目标是：输入音频输出带时间戳文本，接口可替换。
- 核心功能: 接入至少 1 个 STT 引擎; 输出结构含时间戳; 类型与服务设计需预留 streaming 扩展点（但不实现）
- 权威来源: `docs/steps/Step 2.2.语音转文本（STT）模块（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 2.3 — 截图与 OCR 模块（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 实现截图与 OCR 文字提取。 目标是：输出结构化 OCR 文本。
- 核心功能: 截图能力; OCR 识别并输出结构化结果
- 权威来源: `docs/steps/Step 2.3.截图与.OCR.模块（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 3 — 智能与记忆系统

#### Milestone Summary
- 概述: 聚焦智能与记忆系统，覆盖该里程碑下全部 Step。

### Step 3.1 — AI 问答核心能力（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 建立统一 AI 推理入口与结构化答案输出。 目标是：交付可替换、可测试的 AI 推理能力。
- 核心功能: 统一推理入口与参数化调用; 输出结构化答案（summary/keyPoints/explanation）
- 权威来源: `docs/steps/Step 3.1.AI.问答核心能力（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 3.2 — 短期上下文记忆（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 实现轻量、确定性的短期上下文记忆。 目标是：支持连续问答上下文拼接与裁剪。
- 核心功能: 自研 ContextStore/ContextAssembler; 轮次可配置
- 权威来源: `docs/steps/Step 3.2.短期上下文记忆（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 3.3 — 长期记忆系统（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 实现向量存储与检索复用能力。 目标是：支持写入、检索与过滤策略。
- 核心功能: 至少一种向量存储实现; 明确写入/读取策略; 可引入 LangChain 作为 provider 内部实现
- 权威来源: `docs/steps/Step 3.3.长期记忆系统（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 4 — 用户界面与产品化

#### Milestone Summary
- 概述: 聚焦用户界面与产品化，覆盖该里程碑下全部 Step。

### Step 4.1 — 面试主视图 (Interview Overlay)（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 构建统一面试视图，展示问题与答案并反馈状态。 目标是：交付单一 Overlay 页面与核心三大区域（Status/Question/Answer）。
- 核心功能: StatusBar：设备、Mic/STT/AI 状态、置顶/透明度; QuestionArea：最终问题展示与“生成答案”; AnswerArea：Summary/KeyPoints/Explanation/复制能力
- 权威来源: `docs/steps/Step 4.1.面试主视图.(Interview.Overlay)（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.2 — 设置与项目偏好页 (Settings)（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 提供运行时参数管理与配置入口。 目标是：交付 Provider 配置、默认行为开关与 UI 行为配置。
- 核心功能: ProviderKeyInputList/BehaviorToggles/UIControlPanel; 管理 API Key 状态与显示
- 权威来源: `docs/steps/Step 4.2.设置与项目偏好页.(Settings)（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.3 — About / 诊断页（可选）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 提供版本与诊断信息展示。 目标是：交付调试与诊断入口。
- 核心功能: 展示版本、provider 状态、向量存储状态、连通性测试
- 权威来源: `docs/steps/Step 4.3.About.诊断页（可选）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.4 — UI Application Layer（新增，核心）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 在 renderer 中引入流程编排层（ViewModel/Controller）。 目标是：将流程逻辑与 UI 完全解耦，建立可测试中间层。
- 核心功能: 建立 InterviewApplicationService / AiSessionController / SttSessionController / ViewModelAssembler; UI 只通过 viewState 与 onUserAction 交互
- 权威来源: `docs/steps/Step 4.4.UI.Application.Layer（新增，核心）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.5 — UI State 与 Domain State 分层（新增）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 隔离 UI store 与 Domain 状态。 目标是：确保 Zustand 仅存 UI 相关状态。
- 核心功能: 明确 UI ViewState 与禁止进入 store 的 Domain 状态; Application 层持有流程语义
- 权威来源: `docs/steps/Step 4.5.UI.State.与.Domain.State.分层（新增）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.6 — Service Facade Layer（新增）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 建立 UI Application Layer 的唯一依赖（Facade）。 目标是：以稳定、可 mock 的接口隐藏 IPC/Provider 细节。
- 核心功能: 定义 Facade 接口与 thin adapter; Application 仅依赖 Facade 接口
- 权威来源: `docs/steps/Step 4.6.Service.Facade.Layer（新增）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.7 — 产品级状态与错误模型（新增）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 错误与状态统一映射为 UI 可理解模型。 目标是：避免 UI 直接显示 raw error。
- 核心功能: 统一状态枚举与错误映射函数; UI 只按状态渲染
- 权威来源: `docs/steps/Step 4.7.产品级状态与错误模型（新增）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.8 — 系统集成时机与连接策略（新增）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 明确 UI/Application/Facade/Domain 连接时机与约束。 目标是：避免过早耦合，确保分层稳定后再接真实系统。
- 核心功能: 定义连接时机原则：仅在应用入口组装（renderer 启动时）选择真实 Facade；测试与 Storybook 使用 mock Facade; 明确允许接真实 Facade 的唯一时机：应用启动完成且 Application 层契约稳定后; 固定连接拓扑：UI → Application → Facade → Preload/Main; 文档化反模式清单：UI 直连 IPC/Provider、Facade 返回 ViewModel、UI 保存 Domain 状态、Application 依赖 UI
- 权威来源: `docs/steps/Step 4.8.系统集成时机与连接策略（新增）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.9 — macOS Speech STT 接口契约与错误模型（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 统一 STT IPC 契约与错误模型。 目标是：renderer 不感知 macOS 类型，错误统一为产品级状态。
- 核心功能: 定义 preload STT API; 约定错误码：permission_denied/provider_not_configured/retryable/fatal
- 权威来源: `docs/steps/Step 4.9.macOS.Speech.STT.接口契约与错误模型（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.10 — main 层 macOS Speech STT 实现（新增）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 实现 macOS Speech.framework 的流式识别。 目标是：支持 partial/final、权限与设备切换。
- 核心功能: main/native 实现识别与 IPC 事件推送; 权限拒绝映射为产品级错误; dev-only 兜底授权流程说明
- 权威来源: `docs/steps/Step 4.10.main.层.macOS.Speech.STT.实现（新增）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.11 — preload/renderer 接入与并发验证（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 连接 STT 与 AI，确保并发互不阻断。 目标是：ViewState 仅接收产品级错误。
- 核心功能: preload 转发 main 事件; renderer Facade + ApplicationService 处理 partial/final; 设备选择从 UI store 传入
- 权威来源: `docs/steps/Step 4.11.preloadrenderer.接入与并发验证（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 4.12 — Milestone 4 完成判定（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 完成度判定与回归清单冻结。 目标是：确保三层结构稳定，支持后续 streaming 接入。
- 核心功能: UI/Application/Facade 分层稳定; UI 不随 AI/STT 变更而修改; 回归测试集合固定
- 权威来源: `docs/steps/Step 4.12.Milestone.4.完成判定（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 5 — 实时语音与交互增强

#### Milestone Summary
- 概述: 聚焦实时语音与交互增强，覆盖该里程碑下全部 Step。

### Step 5.1 — Streaming STT Provider 接口（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 提供 streaming 抽象接口与 mock。 目标是：为实时转写建立稳定能力边界。
- 核心功能: 新增 streaming 类型（chunk/partial/final）; provider 支持 batch/streaming 可选实现; 服务层新增 streaming 入口与 mock provider
- 权威来源: `docs/steps/Step 5.1.Streaming.STT.Provider.接口（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 5.2 — 实时转写状态管理（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 应用层消费 streaming，并区分 partial/final 语义。 目标是：partial 不影响 AI；final 才进入可提交问题。
- 核心功能: Application 接入 streaming 事件; ViewModelAssembler 输出 partialText/finalText 契约; memory 只接收 final（如存在）
- 权威来源: `docs/steps/Step 5.2.实时转写状态管理（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 5.3 — 实时交互 UI（Realtime UX）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: UI 展示实时转写层级。 目标是：partial 弱层级、final 为主信息。
- 核心功能: UI 仅消费 ViewState 的 partialText/finalText; Storybook 覆盖 idle/listening/final/error
- 权威来源: `docs/steps/Step 5.3.实时交互.UI（Realtime.UX）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 5.4 — Streaming STT 的真实 Provider 接入与验证（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 接入至少一个真实 streaming provider 并可验证。 目标是：streaming 可启停、可回退，batch 保持可用。
- 核心功能: 真实 provider 实现 SttStreamingProvider; streaming error 映射为产品级状态; streaming 策略默认 batch_only
- 权威来源: `docs/steps/Step 5.4.Streaming.STT.的真实.Provider.接入与验证（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 5.5 — Streaming UX / 自动触发（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 强化 streaming UX 并引入可控自动触发策略。 目标是：默认手动触发 AI，自动触发需显式配置。
- 核心功能: Application 层策略配置（manual_only / auto_on_final）; UI 仅展示 ViewState
- 权威来源: `docs/steps/Step 5.5.Streaming.UX.自动触发（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 6 — 集成日志系统（基于 Pino）

#### Milestone Summary
- 构建跨进程、可测试、可 mock 的日志系统，并统一以 Pino 落地。

### Step 6.1 — Logger 接口定义（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 定义与日志库无关的统一 Logger 接口，使业务仅依赖抽象。 目标是：规范日志调用并支持测试 mock。
- 核心功能: 创建 `Logger` 接口文件; 定义 debug/info/warn/error 方法; 统一 msg/meta 参数约定
- 权威来源: `docs/steps/Step 6.1.Logger.接口定义（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 6.2 — Pino 实现与环境切换（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 基于 Pino 实现 Logger，并按环境切换日志级别与格式。 目标是：提供 PinoLogger 且区分 dev/prod 策略。
- 核心功能: 实现 pinoLogger; dev 使用 debug + pretty; prod 使用 info/warn/error + JSON; 抽象接口暴露实例
- 权威来源: `docs/steps/Step 6.2.Pino.实现与环境切换（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 6.3 — 主进程日志接入（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 在主进程接入 Logger 并替换 console 调用。 目标是：统一主进程日志与错误输出。
- 核心功能: 在 main.ts 初始化 Logger; 替换主进程 console 调用; 错误路径使用 logger.error
- 权威来源: `docs/steps/Step 6.3.主进程日志接入（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 6.4 — Preload / Renderer 日志接入（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 在 Preload/Renderer 接入 Logger 并通过注入使用。 目标是：Renderer 无 console 并统一日志调用。
- 核心功能: Preload 初始化并注入 Logger; Renderer 业务使用注入的 Logger 实例
- 权威来源: `docs/steps/Step 6.4.Preload.Renderer.日志接入（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 6.5 — 单元测试与 Logger Mock（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 确保日志行为可测试并可 mock。 目标是：单测能断言日志调用边界。
- 核心功能: 提供 Logger mock 实现; 测试中断言 logger 调用
- 权威来源: `docs/steps/Step 6.5.单元测试与.Logger.Mock（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 6.6 — 日志策略自动校验（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 提供脚本或测试自动校验 dev/prod 配置。 目标是：自动验证环境日志策略。
- 核心功能: 编写校验脚本或测试; 集成到 CI
- 权威来源: `docs/steps/Step 6.6.日志策略自动校验（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 6.7 — 敏感信息过滤（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 确保日志不包含敏感信息。 目标是：输出前清理敏感字段。
- 核心功能: 在 Logger 实现中添加过滤逻辑; 维护 meta 字段白名单
- 权威来源: `docs/steps/Step 6.7.敏感信息过滤（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 6.8 — 文档与使用示例（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 编写 Logger 使用文档与示例。 目标是：示例明确且可复制。
- 核心功能: 定位文档目录; 编写 Logger 使用说明与示例
- 权威来源: `docs/steps/Step 6.8.文档与使用示例（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 7 — 测试收敛、回归与扩展准备

#### Milestone Summary
- 概述: 聚焦测试收敛、回归与扩展准备，覆盖该里程碑下全部 Step。

### Step 7.1 — 回归测试与覆盖率补齐（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 补齐核心路径测试并稳定 CI。 目标是：建立可重复、可自动执行的回归流程。
- 核心功能: 覆盖核心模块与错误路径; 固定 CI 测试集合与环境
- 权威来源: `docs/steps/Step 7.1.回归测试与覆盖率补齐（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 7.2 — 扩展能力准备（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 为插件/Skill 扩展预留接口。 目标是：保证核心模块可独立接入新能力。
- 核心功能: 抽象扩展点接口; 明确依赖边界与生命周期
- 权威来源: `docs/steps/Step 7.2.扩展能力准备（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 8 — 扩展能力试点与落地

#### Milestone Summary
- 概述: 聚焦扩展能力试点与落地，覆盖该里程碑下全部 Step。

### Step 8.1 — 扩展能力试点范围定义（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 确定低风险扩展能力范围与交付边界。 目标是：锁定一个不触达核心业务的扩展场景，并明确输入/输出与非目标。
- 核心功能: 扩展场景选定：**面试回答快照格式化导出（纯格式化）**; 输入范围：仅允许读取 `InterviewViewState`; 输出范围：结构化文本（Markdown/JSON 之一，二选一）; 非目标：不做文件写入、不做剪贴板、不可触达 Facade/IPC/Provider; 固定可验证的验收项与失败路径
- 权威来源: `docs/steps/Step 8.1.扩展能力试点范围定义（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 8.2 — 最小扩展能力实现（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 实现一个可运行的最小扩展能力。 目标是：验证扩展接口能承载真实功能，并产出可被测试验证的结果。
- 核心功能: 基于 `ExtensionCapability` 实现“回答快照格式化导出”; 输入仅来自 `ExtensionContext.getViewState()`; 输出为结构化 Markdown（标题、摘要、要点、解释、元信息）; 失败路径返回 `execution_failed`，不影响核心流程
- 权威来源: `docs/steps/Step 8.2.最小扩展能力实现（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 8.3 — 扩展接入与测试（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 通过 ExtensionRegistry 完成接入并测试。 目标是：确保扩展可插拔且不影响现有行为，并覆盖成功/失败路径。
- 核心功能: 注册扩展到 `ExtensionRegistry`; 通过 mock 扩展验证执行路径; 失败路径不影响核心流程与状态
- 权威来源: `docs/steps/Step 8.3.扩展接入与测试（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 8.4 — 扩展接入文档（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 补齐扩展接口与接入规范说明。 目标是：让扩展接入可复制、可复用，并明确边界与流程。
- 核心功能: 记录扩展接口、生命周期与接入步骤; 记录允许/禁止的依赖边界; 给出最小扩展模板与注册示例
- 权威来源: `docs/steps/Step 8.4.扩展接入文档（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 8.5 — 回归验证与风险评估（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 验证扩展试点不影响核心路径。 目标是：保证稳定性与可回滚性，并明确后续扩展风险边界。
- 核心功能: 核心流程回归测试集合执行; 评估扩展引入的风险点; 补充回滚标准与触发条件
- 权威来源: `docs/steps/Step 8.5.回归验证与风险评估（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 9 — MVP 功能闭环（从框架到可用）

#### Milestone Summary
- 概述: 聚焦MVP 功能闭环（从框架到可用），覆盖该里程碑下全部 Step。

### Step 9.1 — Card 化 UI 实现与状态解耦（基于 AsciiUIStep.9.1.md）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 在保持现有工程分层不变的前提下，实现基于 InterviewCard 的 UI 重构， 目标是：引入 InterviewCard 作为 UI 核心内容单元
- 核心功能: 重构页面为固定四区域：; HeaderBar; CardViewport; InterviewCard（active）; StatusBar; CardViewport 内仅渲染当前 active Card; HeaderBar / StatusBar 独立于 Card 生命周期; AsciiUIStep.9.1.md; “UI Layout（完整页面结构）”; “HeaderBar 功能结构汇总”
- 权威来源: `docs/steps/Step 9.1.Card.化.UI.实现与状态解耦（基于.AsciiUIStep.9.1.md）（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 9.2 — 意图分发与流程编排闭环（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 在保持既有架构不变的前提下，将 Intent → 状态机 → UI 的流程编排拆解为多个可独立实现与验证的小步骤， 目标是：建立完整、明确的 Intent 列表与状态转移规则，但不实现任何副作用逻辑。
- 核心功能: 建立完整、明确的 Intent 列表与状态转移规则，但不实现任何副作用逻辑。
- 权威来源: `docs/steps/Step 9.2.意图分发与流程编排闭环（已完成）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 9.3 — 记忆检索与上下文拼接（Memory Retrieval & Context Assembly）（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 拆分 9.3.1~9.3.7 子步骤，实现可替换、可扩展、可关闭的记忆检索与上下文拼接，在 AI 生成答案前构造增强 prompt。
- 核心功能: 定义 MemoryProvider 接口与最小实现; 实现 ContextAssembler 拼接与降级; 规范 short-term 提取规则; 提供记忆参数配置与持久化; 在 AI_REQUEST_ANSWER 集成 assemble; 组合/回归测试覆盖; 统一记忆相关日志与文档约定
- 权威来源: `docs/steps/Step 9.3.记忆检索与上下文拼接（Memory.Retrieval.&.Context.Assembly）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 9.4 — AI 调用与结果契约闭环（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 固化 AI 输入/输出结构与失败处理。 目标是：输出稳定结构，直接驱动 UI。
- 核心功能: AI 输入结构：; question: string（必选）; context: string（短期+长期拼接结果）; systemPrompt: string（固定模板）; AI 输出结构（必选）：; summary: string; keyPoints: string[]; explanation: string; 失败/超时/重试：; 失败：状态 → error，保留 question; 超时：状态 → error，保留 question; 重试：由 AI_REQUEST_ANSWER 重新进入 awaiting_ai
- 权威来源: `docs/steps/Step 9.4.AI.调用与结果契约闭环.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 9.5 — 日志与可观测闭环（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 明确日志触发点与字段最小集合。 目标是：形成完整可观察链路。
- 核心功能: 必须打日志的边界：; STT 开始/结束; 记忆检索开始/结束; AI 调用开始/结束; 状态机转换; 日志事件名示例：; `stt.start` / `stt.stop`; `memory.search.start` / `memory.search.end`; `ai.request.start` / `ai.request.end`; `state.transition`; 最小字段集合：; event, timestamp, module, status; 允许 meta：state, durationMs, providerId
- 权威来源: `docs/steps/Step 9.5.日志与可观测闭环.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 9.6 — 回归与发布准备（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 固化 MVP 回归与发布检查。 目标是：确保闭环功能可发布。
- 核心功能: 回归测试集合执行：unit + Storybook + structure; 核心路径手动验证清单; 风险清单整理与回滚标准
- 权威来源: `docs/steps/Step 9.6.回归与发布准备.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

### Step 9.7 — 长期记忆语义检索接入
#### Step 稳定规则（Stable Rules）

- 摘要: 在不改变既有 ContextAssembler 与 AI flow 结构的前提下，引入真实可用的语义长期记忆能力。目标是：让长期记忆参与 prompt 增强，但始终保持可关闭、可降级、可测试。
- 核心功能:
  - 引入语义检索型 MemoryProvider 实现（允许基于 LangChain + Embedding + Vector Store）
  - 长期记忆仅作为 prompt 增强上下文，不参与状态机或业务判断
  - Memory context 的拼接顺序与格式必须保持稳定，不得影响 short-term 与 current question
  - 长期记忆写入仅由用户显式操作触发，且必须为 best-effort
  - 支持会话写入与文件导入两种写入路径，支持多知识库并可在设置中选择参与检索
- 稳定性约束:
  - 任意长期记忆相关失败（embedding / 检索 / 写入）必须自动降级为空结果
  - 长期记忆失败不得阻断 AI_REQUEST_ANSWER 主流程
  - longTermEnabled=false 时，系统行为必须与未接入长期记忆时完全一致
- 测试与回归要求:
  - 必须新增测试锁定 Memory context 的存在/缺失与 prompt 结构
  - 既有 aiFlow / ApplicationService / Coordinator 测试不得因 9.7 引入而修改语义
  - 覆盖会话写入、文件写入、多库启用/禁用对搜索影响、写入失败降级、AI 成功不自动写入
- 权威来源: `docs/steps/Step 9.7 长期记忆语义检索接入（LangChain + Embedding + Vector Store）.md`
- 本 Step 在 plan.md 中的稳定约定: 仅维护编号/归属/完成状态

## Milestone 10— MVP完善计划

### Step 10.1 — 消息通知系统
#### Step 稳定规则（Stable Rules）
- 摘要: 建立统一消息通知系统，在不使用打断式弹窗的前提下，统一消息来源、错误映射与显示策略，解决“please retry”类低信息提示。
- 核心功能: 统一 NotificationMessage 契约; 单一通知入口与 NotificationHost; code/reason 到产品文案映射; 非模态展示（toast + 状态栏）; Auth/AI 主链路接入。
- 稳定性约束: 不引入 modal 作为常规通知手段; 不改变现有分层边界（UI -> Application -> Facade -> Preload）; 通知失败不得阻断核心面试流程。
- 测试与回归要求: 必须覆盖关键错误映射（含 auth_required）; UI Storybook 覆盖正常/处理中/错误/长驻状态; lint/typecheck/vitest 通过且既有主流程语义不回退。
- 权威来源: `docs/steps/Step 10.1.消息通知系统（Notification.Center）.md`.

### Step 10.2 — macOS 双架构发布支持（已完成）

#### Step 稳定规则（Stable Rules）
- 摘要: 同一发布命令按当前 Mac 原生架构生成并上传 arm64/x64 独立产物。
- 核心功能: 架构化产物名; Intel 独立更新 feed; Apple Silicon 旧 feed 兼容; OSS 元数据隔离; Rosetta 防误发。
- 测试与回归要求: 发布路径、OSS 上传、自动更新缓存与 Node 运行时回归测试必须通过。
- 权威来源: `../docs/STEP_8_2_MAC_DUAL_ARCH_RELEASE_VALIDATION.md`。

## 四、状态维护约定

- 每完成一个 Step，应更新本文件标记完成状态
- plan.md 反映项目真实进度
- 不在 plan.md 中记录具体实现细节

---

## 五、与其他文档的关系

- README.md：项目介绍与背景说明
- AGENTS.md：AI / Codex 行为约束与工程规则
- plan.md：项目推进与阶段目标

---

## 结束说明

本 plan.md 用于指导工程推进与 AI 协作节奏，
避免一次性生成、上下文失控与不可回滚风险。
