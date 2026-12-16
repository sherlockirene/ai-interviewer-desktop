# STT会话子模块

<cite>
**本文引用的文件**
- [SttSessionController.ts](file://src/renderer/application/controllers/SttSessionController.ts)
- [eventGateway.ts](file://src/renderer/application/controllers/sttSession/eventGateway.ts)
- [eventReducer.ts](file://src/renderer/application/controllers/sttSession/eventReducer.ts)
- [providerDecision.ts](file://src/renderer/application/controllers/sttSession/providerDecision.ts)
- [providerPolicy.ts](file://src/renderer/application/controllers/sttSession/providerPolicy.ts)
- [sessionLifecycle.ts](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts)
- [stateMachine.ts](file://src/renderer/application/controllers/sttSession/stateMachine.ts)
- [InterviewApplicationTypes.ts](file://src/renderer/application/types/InterviewApplicationTypes.ts)
- [sttEventHandlers.ts](file://src/renderer/application/flows/stt/sttEventHandlers.ts)
- [interviewSttCoordinator.ts](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts)
- [sttStateSync.ts](file://src/preload/stt/api/sttStateSync.ts)
- [SttSessionController.test.ts](file://src/renderer/application/__test__/SttSessionController.test.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向STT（语音转文本）会话子模块，系统性梳理SttSessionController及其内部子模块的职责、协作关系与数据流。重点覆盖以下方面：
- eventGateway事件网关：桥接事件归一化工具，统一外部事件到控制器的输入形态
- eventReducer事件处理器：负责部分/最终文本的去重、拼接与提交文本解析
- providerDecision提供者决策：桥接窗口策略决策（由providerPolicy提供约束）
- providerPolicy提供者策略：对窗口时长与缓冲时长进行边界约束
- sessionLifecycle会话生命周期：构建不同状态下的会话快照（监听中/空闲等）
- stateMachine状态机：集中定义状态与事件、守卫条件及状态转换规则

同时给出配置项、使用示例、故障排除与性能优化建议，并提供扩展指南。

## 项目结构
STT会话子模块位于渲染进程应用层，围绕SttSessionController展开，按功能拆分为多个子模块文件，遵循“控制器+子模块”的组织方式，便于测试与演进。

```mermaid
graph TB
subgraph "渲染进程应用层"
A["SttSessionController<br/>会话控制器"]
subgraph "sttSession 子模块"
B["eventGateway.ts"]
C["eventReducer.ts"]
D["providerDecision.ts"]
E["providerPolicy.ts"]
F["sessionLifecycle.ts"]
G["stateMachine.ts"]
end
end
A --> B
A --> C
A --> D
A --> E
A --> F
A --> G
```

图表来源
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)
- [eventGateway.ts:1-7](file://src/renderer/application/controllers/sttSession/eventGateway.ts#L1-L7)
- [eventReducer.ts:1-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L1-L104)
- [providerDecision.ts:1-6](file://src/renderer/application/controllers/sttSession/providerDecision.ts#L1-L6)
- [providerPolicy.ts:1-13](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L1-L13)
- [sessionLifecycle.ts:1-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L1-L153)
- [stateMachine.ts:1-10](file://src/renderer/application/controllers/sttSession/stateMachine.ts#L1-L10)

章节来源
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)
- [eventGateway.ts:1-7](file://src/renderer/application/controllers/sttSession/eventGateway.ts#L1-L7)
- [eventReducer.ts:1-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L1-L104)
- [providerDecision.ts:1-6](file://src/renderer/application/controllers/sttSession/providerDecision.ts#L1-L6)
- [providerPolicy.ts:1-13](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L1-L13)
- [sessionLifecycle.ts:1-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L1-L153)
- [stateMachine.ts:1-10](file://src/renderer/application/controllers/sttSession/stateMachine.ts#L1-L10)

## 核心组件
- SttSessionController：对外暴露会话控制能力，封装状态与变更逻辑，协调子模块输出
- eventGateway：导出事件归一化工具，供控制器在处理部分/最终文本时使用
- eventReducer：提供文本归一化、部分缓冲拼接与最终提交文本解析
- providerDecision：桥接providerPolicy，用于窗口策略决策
- providerPolicy：提供窗口时长与缓冲时长的边界约束
- sessionLifecycle：构建不同状态的会话快照，确保状态一致性
- stateMachine：集中定义状态与事件、守卫条件及转换规则

章节来源
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)
- [eventGateway.ts:1-7](file://src/renderer/application/controllers/sttSession/eventGateway.ts#L1-L7)
- [eventReducer.ts:1-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L1-L104)
- [providerDecision.ts:1-6](file://src/renderer/application/controllers/sttSession/providerDecision.ts#L1-L6)
- [providerPolicy.ts:1-13](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L1-L13)
- [sessionLifecycle.ts:1-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L1-L153)
- [stateMachine.ts:1-10](file://src/renderer/application/controllers/sttSession/stateMachine.ts#L1-L10)

## 架构总览
下图展示从用户动作到STT事件处理、再到控制器状态更新的整体流程，以及子模块间的协作关系。

```mermaid
sequenceDiagram
participant UI as "界面/UI"
participant Coord as "面试协调器<br/>interviewSttCoordinator"
participant Flow as "STT事件处理器<br/>sttEventHandlers"
participant Ctrl as "Stt会话控制器<br/>SttSessionController"
participant Sub as "子模块<br/>eventReducer/sessionLifecycle/providerPolicy"
UI->>Coord : 触发STT开始/停止/提交窗口等动作
Coord->>Flow : 分派动作并注入依赖
Flow->>Ctrl : 调用控制器方法如startListening/setFinalText等
Ctrl->>Sub : 使用子模块能力归一化/状态构建/策略约束
Sub-->>Ctrl : 返回规范化结果/状态快照
Ctrl-->>Flow : 当前状态供后续动作判断
Flow-->>Coord : 更新产品态/通知
Coord-->>UI : 刷新UI状态
```

图表来源
- [sttEventHandlers.ts:146-218](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L146-L218)
- [interviewSttCoordinator.ts:169-223](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L169-L223)
- [SttSessionController.ts:41-252](file://src/renderer/application/controllers/SttSessionController.ts#L41-L252)
- [eventReducer.ts:9-103](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L9-L103)
- [sessionLifecycle.ts:4-152](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L4-L152)
- [providerPolicy.ts:3-12](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L3-L12)

## 详细组件分析

### SttSessionController（会话控制器）
- 职责
  - 维护SttState并提供受控的状态变更接口
  - 在监听中/空闲之间转换，管理部分/最终文本、格式化文本与显示模式
  - 管理窗口时长与缓冲时长、提交窗口的飞行状态与失败标记
- 关键方法
  - startListening/stopListening/reset/clearTranscript：状态切换与清理
  - setPartialText/setFinalText：文本更新与归一化
  - setFormattedFinalText/toggleQuestionDisplayMode：格式化文本与显示模式切换
  - setWindowDurationSec/setWindowBufferedSec：窗口参数设置
  - setCommitInFlight/setCommitFailed/markWindowCommitCompleted：提交窗口状态管理
- 数据结构
  - SttState：见类型定义，包含状态、文本、窗口参数、提交状态与时间戳等

```mermaid
classDiagram
class SttSessionController {
-state : SttState
-lastProviderFinalText : string|null
-lastProviderPartialText : string|null
-partialBuffer : string
+getState() SttState
+startListening() boolean
+stopListening() boolean
+setPartialText(text) boolean
+setFinalText(text) boolean
+setFormattedFinalText(text|null) boolean
+toggleQuestionDisplayMode() boolean
+reset() void
+clearTranscript() void
+setWindowDurationSec(value) boolean
+setWindowBufferedSec(value) boolean
+setCommitInFlight(value) boolean
+setCommitFailed(value) boolean
+markWindowCommitCompleted(timestamp) boolean
}
```

图表来源
- [SttSessionController.ts:23-252](file://src/renderer/application/controllers/SttSessionController.ts#L23-L252)
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)

章节来源
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)

### eventGateway（事件网关）
- 职责
  - 将事件归一化工具导出，供控制器在处理部分/最终文本时使用
- 导出内容
  - normalizePartialState、normalizeStreamingText、resolveFinalCommitText

章节来源
- [eventGateway.ts:1-7](file://src/renderer/application/controllers/sttSession/eventGateway.ts#L1-L7)

### eventReducer（事件处理器）
- 职责
  - 归一化流式文本，去除与上一段重复的后缀
  - 处理部分文本缓冲，支持增量拼接与回滚
  - 解析最终提交文本，结合缓冲区决定采用缓冲或最终文本
- 关键算法
  - getOverlapSuffixPrefix：计算两个字符串的最长公共后缀/前缀重叠长度
  - resolvePartialBuffer：根据缓冲与新片段的关系决定拼接策略

```mermaid
flowchart TD
Start(["进入事件处理器"]) --> Trim["裁剪输入文本<br/>去除尾部空白"]
Trim --> HasLast{"是否存在上次最终文本？"}
HasLast --> |否| ReturnTrim["直接返回裁剪后文本"]
HasLast --> |是| CalcOverlap["计算重叠长度"]
CalcOverlap --> OverlapFull{"重叠是否覆盖整个新文本？"}
OverlapFull --> |是| ReturnEmpty["返回空文本完全重复"]
OverlapFull --> |否| OverlapPart{"存在部分重叠？"}
OverlapPart --> |是| Slice["截取重叠后的后缀拼接到新文本"]
OverlapPart --> |否| Append["直接拼接新文本"]
Slice --> Done(["返回归一化文本"])
Append --> Done
ReturnTrim --> Done
ReturnEmpty --> Done
```

图表来源
- [eventReducer.ts:9-26](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L9-L26)
- [eventReducer.ts:81-89](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L81-L89)
- [eventReducer.ts:91-103](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L91-L103)

章节来源
- [eventReducer.ts:1-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L1-L104)

### providerDecision（提供者决策）
- 职责
  - 桥接providerPolicy，将窗口策略决策能力暴露给控制器
- 导出内容
  - clampWindowBufferedSec、clampWindowDurationSec

章节来源
- [providerDecision.ts:1-6](file://src/renderer/application/controllers/sttSession/providerDecision.ts#L1-L6)

### providerPolicy（提供者策略）
- 职责
  - 对窗口时长与缓冲时长进行边界约束，保证数值在合理范围内
- 约束规则
  - clampWindowDurationSec：限制在10~60秒之间
  - clampWindowBufferedSec：限制在[0, durationSec]之间

章节来源
- [providerPolicy.ts:1-13](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L1-L13)

### sessionLifecycle（会话生命周期）
- 职责
  - 构建不同状态的会话快照，确保状态字段的一致性与可预期性
- 构建函数
  - buildListeningState/buildIdleState：监听中/空闲状态
  - buildListeningPartialState/buildListeningFinalState：监听中的部分/最终文本状态
  - buildResetState/buildClearTranscriptState：重置与清空文本状态

章节来源
- [sessionLifecycle.ts:1-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L1-L153)

### stateMachine（状态机）
- 职责
  - 暴露会话生命周期构建器，作为状态机的“门面”，统一状态转换入口
- 导出内容
  - 与sessionLifecycle相同的构建器集合

章节来源
- [stateMachine.ts:1-10](file://src/renderer/application/controllers/sttSession/stateMachine.ts#L1-L10)

## 依赖分析
- 控制器对子模块的依赖
  - 通过eventGateway/eventReducer获取文本归一化能力
  - 通过sessionLifecycle构建状态快照
  - 通过providerDecision/providerPolicy进行窗口策略约束
- 控制器与外部的集成
  - 与sttEventHandlers协作：在STT事件处理流程中被调用以更新状态
  - 与interviewSttCoordinator协作：协调用户动作与STT流的启动/停止/提交窗口等
  - 与preload层sttStateSync协作：将STT事件桥接到预加载层监听器

```mermaid
graph LR
Ctrl["SttSessionController"] --> ER["eventReducer"]
Ctrl --> SL["sessionLifecycle"]
Ctrl --> PP["providerPolicy"]
PP --> PD["providerDecision"]
Flow["sttEventHandlers"] --> Ctrl
Coord["interviewSttCoordinator"] --> Flow
PS["sttStateSync(preload)"] --> Flow
```

图表来源
- [SttSessionController.ts:11-19](file://src/renderer/application/controllers/SttSessionController.ts#L11-L19)
- [sttEventHandlers.ts:35-89](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L35-L89)
- [interviewSttCoordinator.ts:62-84](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L62-L84)
- [sttStateSync.ts:26-38](file://src/preload/stt/api/sttStateSync.ts#L26-L38)

章节来源
- [SttSessionController.ts:11-19](file://src/renderer/application/controllers/SttSessionController.ts#L11-L19)
- [sttEventHandlers.ts:35-89](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L35-L89)
- [interviewSttCoordinator.ts:62-84](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L62-L84)
- [sttStateSync.ts:26-38](file://src/preload/stt/api/sttStateSync.ts#L26-L38)

## 性能考虑
- 文本归一化复杂度
  - 归一化与部分缓冲拼接依赖重叠计算，最坏情况下为O(min(m,n))，其中m、n为两段文本长度
  - 建议：在高频更新场景下，尽量减少不必要的重复文本传入，避免大量重复片段导致的重叠计算开销
- 窗口策略约束
  - providerPolicy对窗口时长与缓冲时长进行边界约束，避免极端值影响稳定性
  - 建议：根据设备性能与网络状况调整窗口时长，平衡实时性与资源占用
- 状态快照构建
  - sessionLifecycle通过浅拷贝与选择性字段合并构建状态快照，避免深层复制带来的性能损耗
  - 建议：在批量状态更新时，尽量合并多次变更，减少中间状态快照数量

[本节为通用性能指导，不直接分析具体文件]

## 故障排除指南
- 常见问题与定位
  - 文本重复或丢失：检查eventReducer的归一化逻辑是否正确处理重叠与空文本
  - 状态不一致：检查sessionLifecycle构建器是否遗漏关键字段
  - 窗口参数异常：检查providerPolicy的边界约束是否生效
- 单元测试参考
  - 部分/最终文本更新、重复片段处理、缓冲拼接与回滚、显示模式切换等均有完备测试用例
- 排查步骤
  - 在控制器层打印当前状态与输入文本，确认归一化前后差异
  - 在事件处理器层检查状态转换守卫与异常分支
  - 在预加载层检查sttStateSync的事件监听与转发

章节来源
- [SttSessionController.test.ts:1-328](file://src/renderer/application/__test__/SttSessionController.test.ts#L1-L328)

## 结论
STT会话子模块通过清晰的职责划分与模块化设计，实现了从事件归一化、状态构建到策略约束的完整闭环。SttSessionController作为门面，将复杂的内部逻辑封装为简洁的API，配合事件处理器与协调器，形成稳定可靠的STT会话编排体系。建议在扩展新提供者或优化性能时，优先复用现有子模块能力，确保一致性与可维护性。

[本节为总结性内容，不直接分析具体文件]

## 附录

### 配置选项与使用示例
- 窗口参数设置
  - 设置窗口时长：setWindowDurationSec(value)，值域受providerPolicy约束
  - 设置窗口缓冲时长：setWindowBufferedSec(value)，值域受providerPolicy约束
- 提交窗口状态管理
  - 标记提交中：setCommitInFlight(true/false)
  - 标记提交失败：setCommitFailed(true/false)
  - 标记提交完成：markWindowCommitCompleted(timestamp)
- 显示模式切换
  - 切换显示模式：toggleQuestionDisplayMode()
  - 设置格式化文本：setFormattedFinalText(text|null)

章节来源
- [SttSessionController.ts:188-252](file://src/renderer/application/controllers/SttSessionController.ts#L188-L252)
- [providerPolicy.ts:3-12](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L3-L12)

### 事件处理与状态转换流程
- STT开始/停止/提交窗口等动作由sttEventHandlers统一处理，控制器仅负责状态更新
- 协调器interviewSttCoordinator将用户动作映射为具体处理流程，并在异常时进行降级与通知

章节来源
- [sttEventHandlers.ts:146-387](file://src/renderer/application/flows/stt/sttEventHandlers.ts#L146-L387)
- [interviewSttCoordinator.ts:169-223](file://src/renderer/application/domain/coordinator/handlers/interviewSttCoordinator.ts#L169-L223)