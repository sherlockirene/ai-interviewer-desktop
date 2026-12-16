# STT连续性自动化验证

<cite>
**本文引用的文件**
- [STT_VAD连续性与自动化体验优化验收记录.md](file://docs/stt/STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md)
- [sttOnlineVadStateMachine.test.ts](file://src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts)
- [vadStateMachine.ts](file://src/preload/stt/runtime/online/vadStateMachine.ts)
- [sttBatchAdaptiveSpeechGate.test.ts](file://src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts)
- [sttBatchCommitPreviewActions.test.ts](file://src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts)
- [sttBatchCaptureChunkHandler.test.ts](file://src/preload/stt/orchestration/batch/__test__/capture/sttBatchCaptureChunkHandler.test.ts)
- [stt-cpu-benchmark.ts](file://scripts/stt-cpu-benchmark.ts)
- [validateRunner.ts](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.ts)
- [validateRunner.test.ts](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.test.ts)
- [sttValidation.ts](file://src/renderer/features/settings/utils/sttValidation.ts)
- [sttValidation.types.ts](file://src/renderer/features/settings/hooks/validation/shared/useSttValidation.types.ts)
- [sttFlowErrors.ts](file://src/renderer/application/flows/stt/sttFlowErrors.ts)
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
本质量保证文档聚焦于AI面试官项目的语音转文本（STT）连续性自动化验证，围绕以下目标展开：
- 音频片段连续性检测：通过在线VAD状态机、自适应门限与发送前短等待窗等机制保障连续性。
- 状态机稳定性验证：对VAD状态转换、配置变更与挂起片段合并进行系统性测试。
- 边界条件测试：覆盖极短语音、高噪背景、超时等待、缓冲区清空等边界场景。
- 自动化测试设计原则与执行流程：以TDD红绿灯闭环、测试用例与日志证据为核心。
- 结果评估标准：通过测试覆盖率、性能回归检测与持续集成配置确保质量。

## 项目结构
与STT连续性验证直接相关的目录与文件如下：
- 预加载层（Preload）：在线VAD状态机、批次捕获与提交动作、自适应门限等运行时逻辑与测试。
- 渲染层（Renderer）：STT验证钩子与验证流程测试，用于设置界面的提供商可用性选择与状态管理。
- 脚本层（Scripts）：CPU基准测试脚本，用于对比当前与历史策略的性能表现。

```mermaid
graph TB
subgraph "预加载层"
VAD["在线VAD状态机<br/>vadStateMachine.ts"]
Gate["自适应门限<br/>sttBatchAdaptiveSpeechGate.test.ts"]
Commit["提交/预览动作<br/>sttBatchCommitPreviewActions.test.ts"]
Chunk["批次捕获处理器<br/>sttBatchCaptureChunkHandler.test.ts"]
end
subgraph "渲染层"
Runner["验证运行器<br/>validateRunner.ts"]
Validator["验证器<br/>sttValidation.ts"]
Types["验证类型<br/>sttValidation.types.ts"]
end
subgraph "脚本层"
Bench["CPU基准测试<br/>stt-cpu-benchmark.ts"]
end
VAD --> Commit
Gate --> Chunk
Runner --> Validator
Bench --> VAD
```

**图表来源**
- [vadStateMachine.ts:1-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L196)
- [sttBatchAdaptiveSpeechGate.test.ts:1-20](file://src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts#L1-L20)
- [sttBatchCommitPreviewActions.test.ts:1-474](file://src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts#L1-L474)
- [sttBatchCaptureChunkHandler.test.ts](file://src/preload/stt/orchestration/batch/__test__/capture/sttBatchCaptureChunkHandler.test.ts)
- [validateRunner.ts:1-47](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.ts#L1-L47)
- [sttValidation.ts:1-31](file://src/renderer/features/settings/utils/sttValidation.ts#L1-L31)
- [stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)

**章节来源**
- [STT_VAD连续性与自动化体验优化验收记录.md:1-226](file://docs/stt/STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md#L1-L226)

## 核心组件
- 在线VAD状态机：负责连续音频片段的开始/结束检测与挂起片段合并，支持预滚（preRoll）、挂起窗口（hangover）与短间隙合并（mergeGap）等配置。
- 自适应门限：在高噪环境下抑制误触发，在突发语音时仍能正确触发。
- 提交/预览动作：在提交前等待指定窗口内的精炼任务完成，超时后继续提交；同时支持清空缓冲区与队列。
- 验证运行器：在设置界面中对提供商进行验证，成功后更新可用提供商列表与域选择，并切换腾讯ASR的BYOK模式。
- CPU基准测试：对比当前与历史策略在追加片段与尾PCM处理上的CPU与墙钟时间。

**章节来源**
- [vadStateMachine.ts:1-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L196)
- [sttBatchAdaptiveSpeechGate.test.ts:1-20](file://src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts#L1-L20)
- [sttBatchCommitPreviewActions.test.ts:1-474](file://src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts#L1-L474)
- [validateRunner.ts:1-47](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.ts#L1-L47)
- [stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)

## 架构总览
下图展示了STT连续性验证的自动化测试框架与关键交互：

```mermaid
sequenceDiagram
participant Test as "测试用例"
participant VAD as "在线VAD状态机"
participant Gate as "自适应门限"
participant Commit as "提交/预览动作"
participant Runner as "验证运行器"
participant Validator as "验证器"
Test->>VAD : 输入帧序列含静音/语音
VAD-->>Test : 发射连续片段考虑preRoll/mergeGap/hangover
Test->>Gate : 输入噪声强度序列
Gate-->>Test : 门限判断抑制稳态噪声/允许突发语音
Test->>Commit : 触发commitNow带sendRefineWaitMs
Commit-->>Test : 等待精炼或超时后继续提交
Test->>Runner : runWithProvider(providerId)
Runner->>Validator : validateSttProvider(providerId)
Validator-->>Runner : 验证结果ok/errorCode
Runner-->>Test : 更新可用提供商与域选择
```

**图表来源**
- [sttOnlineVadStateMachine.test.ts:1-210](file://src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts#L1-L210)
- [sttBatchAdaptiveSpeechGate.test.ts:1-20](file://src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts#L1-L20)
- [sttBatchCommitPreviewActions.test.ts:1-474](file://src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts#L1-L474)
- [validateRunner.ts:1-47](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.ts#L1-L47)
- [sttValidation.ts:1-31](file://src/renderer/features/settings/utils/sttValidation.ts#L1-L31)

## 详细组件分析

### 在线VAD状态机连续性验证
- 目标：验证预滚、挂起窗口与短间隙合并的行为一致性，以及配置变更时的状态保持。
- 关键测试点：
  - 预滚生效：语音开始时起点应向前回滚至合理位置。
  - 挂起窗口：退出语音后延时释放片段，避免过早截断。
  - 短间隙合并：相邻语音爆发在短间隔内合并为一个片段。
  - 配置变更：在活跃状态下更新配置不影响当前状态流转。
- 测试执行与结果：
  - 使用帧序列驱动状态机，断言发射片段的起止时间与持续时长。
  - 通过类型检查与回归测试确保在线运行时稳定性。

```mermaid
flowchart TD
Start(["输入帧序列"]) --> Idle["状态: idle"]
Idle --> |检测到语音| InSpeech["状态: in_speech<br/>记录lastSpeechTsMs"]
InSpeech --> |继续语音| InSpeech
InSpeech --> |静音| Hangover["状态: hangover<br/>记录hangoverStartMs"]
Hangover --> |再次语音| InSpeech
Hangover --> |超过hangoverMs| Emit["释放片段<br/>finalizeSegment"]
Emit --> MergeCheck{"是否启用mergeGap且间隔足够小？"}
MergeCheck --> |是| Pending["挂起片段等待合并"]
MergeCheck --> |否| Flush["直接发射片段"]
Pending --> Release["gap超限则发射挂起片段"]
Flush --> End(["结束"])
Release --> End
```

**图表来源**
- [vadStateMachine.ts:80-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L80-L155)

**章节来源**
- [sttOnlineVadStateMachine.test.ts:1-210](file://src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts#L1-L210)
- [vadStateMachine.ts:1-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L196)

### 自适应门限与高噪抑制
- 目标：在高噪声背景下降低误触发，同时保留突发语音的检测能力。
- 关键测试点：
  - 稳态噪声抑制：持续高噪声输入应返回非激活。
  - 突发语音检测：噪声后跟随的语音应被正确激活。
- 测试执行与结果：
  - 通过多次process调用模拟噪声与语音序列，断言门限输出。

**章节来源**
- [sttBatchAdaptiveSpeechGate.test.ts:1-20](file://src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts#L1-L20)

### 提交/预览动作与发送前等待窗
- 目标：在提交前等待精炼队列完成，若超时则继续提交；同时支持立即清空缓冲区与队列。
- 关键测试点：
  - 正常提交：监听中提交时触发转录、重置运行时状态。
  - 禁用精炼直传：silero精炼关闭时直接追加云端片段并提交。
  - 非监听状态跳过：不在监听时不应提交。
  - 等待精炼完成：在sendRefineWaitMs内等待drainRefineQueue完成。
  - 超时继续提交：超过等待窗后即使未完成也继续提交。
  - 立即清空：clearNow应清空队列、重置缓冲区与运行时状态。
- 测试执行与结果：
  - 使用假时钟模拟等待，断言提交与重置调用次数与顺序。

```mermaid
sequenceDiagram
participant Test as "测试用例"
participant Actions as "提交/预览动作"
participant Queue as "精炼队列"
participant Cloud as "云端片段"
Test->>Actions : commitNow()
Actions->>Queue : drainRefineQueue()
alt 等待期内完成
Queue-->>Actions : 完成
Actions->>Cloud : 追加片段如启用silero
Actions-->>Test : 提交转录
else 超时
Queue-->>Actions : 未完成
Actions-->>Test : 超时后继续提交
end
```

**图表来源**
- [sttBatchCommitPreviewActions.test.ts:158-265](file://src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts#L158-L265)

**章节来源**
- [sttBatchCommitPreviewActions.test.ts:1-474](file://src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts#L1-L474)

### STT验证运行器与提供商选择
- 目标：在设置界面中验证提供商可用性，成功后更新可用提供商列表与域选择，并针对特定提供商切换验证模式。
- 关键测试点：
  - 验证成功后更新可用提供商集合。
  - 对特定提供商（如腾讯ASR）切换BYOK模式与启用标志。
  - 通过域选择器将提供商设为当前选择。
- 测试执行与结果：
  - 使用Mock验证函数与回调，断言状态更新与域选择调用。

**章节来源**
- [validateRunner.ts:1-47](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.ts#L1-L47)
- [validateRunner.test.ts:1-27](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.test.ts#L1-L27)
- [sttValidation.types.ts:1-45](file://src/renderer/features/settings/hooks/validation/shared/useSttValidation.types.ts#L1-L45)
- [sttValidation.ts:1-31](file://src/renderer/features/settings/utils/sttValidation.ts#L1-L31)

### CPU性能回归检测
- 目标：对比当前与历史策略在云跟踪追加片段与尾PCM处理上的CPU与墙钟时间，评估性能回归。
- 关键测试点：
  - 生成固定样本的音频块，重复追加与获取尾PCM。
  - 记录CPU使用与耗时，计算CPU/墙钟比，输出JSON结果。
- 测试执行与结果：
  - 通过基准脚本输出多组测量结果，便于趋势分析。

**章节来源**
- [stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)

## 依赖关系分析
- 在线VAD状态机依赖配置规范化与状态重置逻辑，确保在配置变更时维持活跃状态。
- 提交/预览动作依赖VAD刷新、时间线游标与云端快照，同时受精炼队列与发送等待窗控制。
- 验证运行器依赖验证器与域选择器，成功后更新全局状态。
- CPU基准测试脚本依赖在线云跟踪与音频编码/解码工具，用于性能对比。

```mermaid
graph LR
VAD["在线VAD状态机"] --> Commit["提交/预览动作"]
Gate["自适应门限"] --> Chunk["批次捕获处理器"]
Commit --> Cloud["云端片段"]
Runner["验证运行器"] --> Validator["验证器"]
Bench["CPU基准测试"] --> VAD
Bench --> Commit
```

**图表来源**
- [vadStateMachine.ts:1-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L196)
- [sttBatchCommitPreviewActions.test.ts:1-474](file://src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts#L1-L474)
- [sttBatchAdaptiveSpeechGate.test.ts:1-20](file://src/preload/stt/orchestration/batch/__test__/capture/sttBatchAdaptiveSpeechGate.test.ts#L1-L20)
- [validateRunner.ts:1-47](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.ts#L1-L47)
- [sttValidation.ts:1-31](file://src/renderer/features/settings/utils/sttValidation.ts#L1-L31)
- [stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)

## 性能考量
- 在线VAD状态机与批次提交动作在高频音频流中的CPU占用与延迟直接影响用户体验，需结合基准测试持续监控。
- 自适应门限在高噪场景下的抑制效果与突发语音的响应速度需要平衡，避免过度延迟。
- 发送前等待窗的超时阈值应根据网络与服务端响应时间动态调整，兼顾连续性与实时性。

[本节为通用性能讨论，无需具体文件来源]

## 故障排查指南
- 错误解析与映射：STT流程错误解析函数将未知错误统一映射为标准错误码、原因与消息，便于前端展示与日志追踪。
- 验证失败定位：通过验证运行器的状态更新与域选择器调用，结合验证器的错误码映射，快速定位提供商配置问题。
- 日志与可观测性：建议在关键路径增加结构化日志，配合错误解析与验证状态，形成完整的排障闭环。

**章节来源**
- [sttFlowErrors.ts:1-25](file://src/renderer/application/flows/stt/sttFlowErrors.ts#L1-L25)
- [validateRunner.ts:1-47](file://src/renderer/features/settings/hooks/validation/stt/validateRunner.ts#L1-L47)
- [sttValidation.ts:1-31](file://src/renderer/features/settings/utils/sttValidation.ts#L1-L31)

## 结论
本质量保证文档基于TDD红绿灯闭环与系统化测试用例，覆盖了STT连续性验证的核心路径：在线VAD状态机、自适应门限、提交/预览动作与提供商验证。通过类型检查、单元测试与CPU基准测试，确保在连续性、稳定性与性能方面达到预期。建议在持续集成中纳入上述测试集，并结合手工场景验证与日志证据，进一步完善异常场景下的鲁棒性与可靠性。

[本节为总结性内容，无需具体文件来源]

## 附录
- TDD验证记录：包含配置模型扩展、在线状态机增强、自适应门限与发送前等待窗的红绿灯闭环与补充验证结果。
- 测试用例设计原则：以最小可验证路径为核心，覆盖正常流程、边界条件与异常场景；通过假时钟与Mock提升确定性与可重复性。
- 执行流程：本地运行单测与类型检查，结合基准脚本输出性能指标；在CI中统一执行全量门禁测试。

**章节来源**
- [STT_VAD连续性与自动化体验优化验收记录.md:1-226](file://docs/stt/STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md#L1-L226)