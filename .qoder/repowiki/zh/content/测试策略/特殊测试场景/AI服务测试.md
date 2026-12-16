# AI服务测试

<cite>
**本文引用的文件**
- [src/preload/ai/__test__/aiAPI.test.ts](file://src/preload/ai/__test__/aiAPI.test.ts)
- [src/preload/ai/__test__/aiAPI.streaming.test.ts](file://src/preload/ai/__test__/aiAPI.streaming.test.ts)
- [src/preload/ai/__test__/aiAPI.validation.test.ts](file://src/preload/ai/__test__/aiAPI.validation.test.ts)
- [src/preload/ai/__test__/aiAPI.stream.test.ts](file://src/preload/ai/__test__/aiAPI.stream.test.ts)
- [src/preload/ai/__test__/aiAPI.stream.cancel.test.ts](file://src/preload/ai/__test__/aiAPI.stream.cancel.test.ts)
- [src/preload/ai/__test__/aiAPI.fixtures.ts](file://src/preload/ai/__test__/aiAPI.fixtures.ts)
- [src/preload/ai/__test__/aiAPI.stream.fixtures.ts](file://src/preload/ai/__test__/aiAPI.stream.fixtures.ts)
- [src/preload/ai/aiAPI.ts](file://src/preload/ai/aiAPI.ts)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts](file://src/preload/ai/request/aiGenerateAnswerExecution.ts)
- [src/preload/ai/stream/aiStreamSession.ts](file://src/preload/ai/stream/aiStreamSession.ts)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts)
- [src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts](file://src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts)
- [src/renderer/application/__test__/InterviewApplicationService.ai.test.ts](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向AI服务测试，系统性梳理了AI模型调用测试、请求参数验证测试、响应数据解析测试、流式AI响应测试（实时数据流、流式处理、断线重连）、AI错误处理测试（网络错误、模型错误、超时处理）、AI性能测试（响应时间、并发请求、内存使用），并提供可直接参考的测试代码路径与自动化策略建议。内容以仓库中现有的preload与renderer测试为基础，结合AI请求执行管线与流式会话机制进行深入说明。

## 项目结构
AI测试主要分布在preload层的AI API与请求执行模块，以及renderer层的应用服务测试。preload负责与AI提供商的对接、鉴权与用量结算，renderer负责业务流程编排与状态机驱动。

```mermaid
graph TB
subgraph "预加载层(Preload)"
A["aiAPI.ts<br/>创建对外API表面"]
B["request/aiGenerateAnswerExecution.ts<br/>生成答案执行管线"]
C["stream/aiStreamSession.ts<br/>流式会话封装"]
D["request/aiGenerateAnswerExecutionFailureHandling.ts<br/>失败处理"]
E["request/aiGenerateAnswerExecutionTelemetry.ts<br/>令牌遥测"]
end
subgraph "测试层"
T1["aiAPI.test.ts<br/>核心行为与嵌入向量/用量状态"]
T2["aiAPI.streaming.test.ts<br/>默认走流式路径"]
T3["aiAPI.validation.test.ts<br/>提供商与模型验证"]
T4["aiAPI.stream.test.ts<br/>流式事件/授权/结算"]
T5["aiAPI.stream.cancel.test.ts<br/>取消与抑制"]
T6["InterviewApplicationService.ai.test.ts<br/>应用层AI流程与超时"]
end
A --> B
B --> C
B --> D
B --> E
T1 --> A
T2 --> A
T3 --> A
T4 --> A
T5 --> A
T6 --> A
```

图表来源
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [src/preload/ai/stream/aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:23-65](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L23-L65)
- [src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts:17-91](file://src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts#L17-L91)
- [src/preload/ai/__test__/aiAPI.test.ts:23-115](file://src/preload/ai/__test__/aiAPI.test.ts#L23-L115)
- [src/preload/ai/__test__/aiAPI.streaming.test.ts:27-95](file://src/preload/ai/__test__/aiAPI.streaming.test.ts#L27-L95)
- [src/preload/ai/__test__/aiAPI.validation.test.ts:26-120](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L26-L120)
- [src/preload/ai/__test__/aiAPI.stream.test.ts:28-101](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L28-L101)
- [src/preload/ai/__test__/aiAPI.stream.cancel.test.ts:28-93](file://src/preload/ai/__test__/aiAPI.stream.cancel.test.ts#L28-L93)
- [src/renderer/application/__test__/InterviewApplicationService.ai.test.ts:73-113](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L73-L113)

章节来源
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [src/preload/ai/stream/aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:23-65](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L23-L65)
- [src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts:17-91](file://src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts#L17-L91)

## 核心组件
- 预加载AI API装配器：在preload层组装运行时API、验证API、用量结算与令牌遥测订阅，暴露给渲染层统一调用。
- 请求执行管线：规范化输入、构建请求上下文、选择提供商与模型、执行核心调用、失败归档与清理。
- 流式会话封装：将Promise式调用包装为可取消的流式会话，屏蔽底层差异，统一事件模型。
- 失败处理与遥测：按阶段解包错误、记录失败阶段、上报令牌遥测、清理请求状态。

章节来源
- [src/preload/ai/aiAPI.ts:38-102](file://src/preload/ai/aiAPI.ts#L38-L102)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:43-165](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L43-L165)
- [src/preload/ai/stream/aiStreamSession.ts:25-64](file://src/preload/ai/stream/aiStreamSession.ts#L25-L64)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:23-65](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L23-L65)
- [src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts:17-91](file://src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts#L17-L91)

## 架构总览
下图展示了从渲染层发起AI请求到提供商调用、再到流式事件与最终完成的整体流程，以及失败与取消路径。

```mermaid
sequenceDiagram
participant Renderer as "渲染层"
participant API as "aiAPI.ts"
participant Exec as "aiGenerateAnswerExecution.ts"
participant Stream as "aiStreamSession.ts"
participant Provider as "提供商(外部)"
participant Telemetry as "遥测/用量"
Renderer->>API : 调用 generateAnswer / startGenerateAnswerStream
API->>Exec : 规范化输入/构建上下文/选择模型
Exec->>Telemetry : reserve/初始化遥测
Exec->>Provider : 发起请求(优先流式)
Provider-->>Exec : 返回流式片段/一次性结果
Exec->>Telemetry : 更新令牌遥测
Exec-->>API : 返回结果或流式会话
API-->>Renderer : 结构化答案/流式事件
Note over Exec,Provider : 若流式失败且非429，默认不回退至一次性
Renderer->>Stream : 取消/取消订阅
Stream->>Exec : 传递取消信号
```

图表来源
- [src/preload/ai/aiAPI.ts:53-95](file://src/preload/ai/aiAPI.ts#L53-L95)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:111-135](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L111-L135)
- [src/preload/ai/stream/aiStreamSession.ts:40-49](file://src/preload/ai/stream/aiStreamSession.ts#L40-L49)
- [src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts:36-57](file://src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts#L36-L57)

## 详细组件分析

### AI模型调用测试
- 覆盖点
  - 通过预加载API调用生成答案，验证结构化回答字段与提示词拼接。
  - 使用不同提供商与模型配置，覆盖当前模型与任务覆盖模型选择逻辑。
  - 生成嵌入向量，验证HTTP请求头与返回体解析。
  - 用量结算状态读取与变更订阅。
- 关键测试路径
  - [生成答案与提示词拼接:235-278](file://src/preload/ai/__test__/aiAPI.test.ts#L235-L278)
  - [提供商模型选择与任务覆盖模型:663-735](file://src/preload/ai/__test__/aiAPI.test.ts#L663-L735)
  - [嵌入向量生成与鉴权头:117-159](file://src/preload/ai/__test__/aiAPI.test.ts#L117-L159)
  - [用量结算状态与订阅:161-185](file://src/preload/ai/__test__/aiAPI.test.ts#L161-L185)

章节来源
- [src/preload/ai/__test__/aiAPI.test.ts:235-278](file://src/preload/ai/__test__/aiAPI.test.ts#L235-L278)
- [src/preload/ai/__test__/aiAPI.test.ts:663-735](file://src/preload/ai/__test__/aiAPI.test.ts#L663-L735)
- [src/preload/ai/__test__/aiAPI.test.ts:117-159](file://src/preload/ai/__test__/aiAPI.test.ts#L117-L159)
- [src/preload/ai/__test__/aiAPI.test.ts:161-185](file://src/preload/ai/__test__/aiAPI.test.ts#L161-L185)

### 请求参数验证测试
- 覆盖点
  - OpenAI/Cluade/Ollama等提供商的可用性与模型列表验证。
  - 在缺失必要配置时返回“未配置”错误。
  - 模型选择与可用标签一致性校验。
- 关键测试路径
  - [OpenAI验证与模型列表:26-61](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L26-L61)
  - [Claude配置覆盖验证:63-89](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L63-L89)
  - [Ollama基础URL与模型验证:91-120](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L91-L120)
  - [Ollama模型列表与模型校验:122-176](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L122-L176)

章节来源
- [src/preload/ai/__test__/aiAPI.validation.test.ts:26-61](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L26-L61)
- [src/preload/ai/__test__/aiAPI.validation.test.ts:63-89](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L63-L89)
- [src/preload/ai/__test__/aiAPI.validation.test.ts:91-120](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L91-L120)
- [src/preload/ai/__test__/aiAPI.validation.test.ts:122-176](file://src/preload/ai/__test__/aiAPI.validation.test.ts#L122-L176)

### 响应数据解析测试
- 覆盖点
  - 结构化回答解析（摘要、要点、解释）。
  - 原始结果流式解析（rawText）与最终结果。
  - 令牌用量上报与实时估算。
- 关键测试路径
  - [结构化回答解析与提示词拼接:235-278](file://src/preload/ai/__test__/aiAPI.test.ts#L235-L278)
  - [原始结果流式事件与最终结果:446-527](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L446-L527)
  - [令牌遥测实时更新与最终用量:404-478](file://src/preload/ai/__test__/aiAPI.test.ts#L404-L478)

章节来源
- [src/preload/ai/__test__/aiAPI.test.ts:235-278](file://src/preload/ai/__test__/aiAPI.test.ts#L235-L278)
- [src/preload/ai/__test__/aiAPI.stream.test.ts:446-527](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L446-L527)
- [src/preload/ai/__test__/aiAPI.test.ts:404-478](file://src/preload/ai/__test__/aiAPI.test.ts#L404-L478)

### 流式AI响应测试策略
- 实时数据流测试
  - 验证流式片段事件与最终完成事件的顺序与完整性。
  - 验证原始结果流式文本片段事件。
- 流式处理测试
  - 验证流式事件对令牌遥测的影响（开始观察输出即触发估算）。
  - 验证流式失败时的错误事件与阶段标记。
- 断线重连测试
  - 通过取消/订阅抑制与取消回调，验证晚到事件被抑制。
  - 验证Abort错误作为“用户中断”被记录为info而非error。
- 关键测试路径
  - [默认走流式路径与回退策略:27-95](file://src/preload/ai/__test__/aiAPI.streaming.test.ts#L27-L95)
  - [流式事件与错误事件:103-246](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L103-L246)
  - [取消与抑制晚到事件:28-93](file://src/preload/ai/__test__/aiAPI.stream.cancel.test.ts#L28-L93)
  - [Abort取消的日志级别:162-241](file://src/preload/ai/__test__/aiAPI.stream.cancel.test.ts#L162-L241)

章节来源
- [src/preload/ai/__test__/aiAPI.streaming.test.ts:27-95](file://src/preload/ai/__test__/aiAPI.streaming.test.ts#L27-L95)
- [src/preload/ai/__test__/aiAPI.stream.test.ts:103-246](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L103-L246)
- [src/preload/ai/__test__/aiAPI.stream.cancel.test.ts:28-93](file://src/preload/ai/__test__/aiAPI.stream.cancel.test.ts#L28-L93)
- [src/preload/ai/__test__/aiAPI.stream.cancel.test.ts:162-241](file://src/preload/ai/__test__/aiAPI.stream.cancel.test.ts#L162-L241)

### AI错误处理测试
- 网络错误测试
  - egress授权失败：验证错误事件、阻断提供商调用、必要时回滚reserve。
  - 授权后取消失败：验证零计费结算与失败阶段标记。
- 模型错误测试
  - 流式失败但非429时不回退一次性；429时重试策略由上层控制。
- 超时处理测试
  - 应用层AI请求超时触发取消并标记可重试错误。
- 关键测试路径
  - [授权失败与阻断调用:271-338](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L271-L338)
  - [取消失败后的零计费结算:340-444](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L340-L444)
  - [流式失败不回退一次性:97-143](file://src/preload/ai/__test__/aiAPI.streaming.test.ts#L97-L143)
  - [应用层超时与取消:73-113](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L73-L113)

章节来源
- [src/preload/ai/__test__/aiAPI.stream.test.ts:271-338](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L271-L338)
- [src/preload/ai/__test__/aiAPI.stream.test.ts:340-444](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L340-L444)
- [src/preload/ai/__test__/aiAPI.streaming.test.ts:97-143](file://src/preload/ai/__test__/aiAPI.streaming.test.ts#L97-L143)
- [src/renderer/application/__test__/InterviewApplicationService.ai.test.ts:73-113](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L73-L113)

### AI性能测试方法
- 响应时间测试
  - 使用测试夹具中的微任务与定时器推进，测量从发起到完成的耗时。
- 并发请求测试
  - 同时发起多个请求，验证令牌遥测聚合与分组过滤。
- 内存使用测试
  - 通过并发场景下的请求计数与遥测快照，间接评估内存占用趋势。
- 关键测试路径
  - [并发请求与遥测聚合:480-565](file://src/preload/ai/__test__/aiAPI.test.ts#L480-L565)
  - [分组维度遥测快照:567-661](file://src/preload/ai/__test__/aiAPI.test.ts#L567-L661)

章节来源
- [src/preload/ai/__test__/aiAPI.test.ts:480-565](file://src/preload/ai/__test__/aiAPI.test.ts#L480-L565)
- [src/preload/ai/__test__/aiAPI.test.ts:567-661](file://src/preload/ai/__test__/aiAPI.test.ts#L567-L661)

### 具体测试代码示例（路径）
- 模拟AI服务与鉴权
  - [创建带鉴权的fetch与认证存储:8-68](file://src/preload/ai/__test__/aiAPI.fixtures.ts#L8-L68)
  - [流式测试专用fetch与认证存储:10-70](file://src/preload/ai/__test__/aiAPI.stream.fixtures.ts#L10-L70)
- 验证AI交互流程
  - [默认走流式路径与错误事件:27-95](file://src/preload/ai/__test__/aiAPI.streaming.test.ts#L27-L95)
  - [流式事件与最终完成:103-175](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L103-L175)
- 评估AI性能
  - [并发请求与遥测聚合:480-565](file://src/preload/ai/__test__/aiAPI.test.ts#L480-L565)

章节来源
- [src/preload/ai/__test__/aiAPI.fixtures.ts:8-68](file://src/preload/ai/__test__/aiAPI.fixtures.ts#L8-L68)
- [src/preload/ai/__test__/aiAPI.stream.fixtures.ts:10-70](file://src/preload/ai/__test__/aiAPI.stream.fixtures.ts#L10-L70)
- [src/preload/ai/__test__/aiAPI.streaming.test.ts:27-95](file://src/preload/ai/__test__/aiAPI.streaming.test.ts#L27-L95)
- [src/preload/ai/__test__/aiAPI.stream.test.ts:103-175](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L103-L175)
- [src/preload/ai/__test__/aiAPI.test.ts:480-565](file://src/preload/ai/__test__/aiAPI.test.ts#L480-L565)

### 自动化策略与集成测试最佳实践
- 单元测试
  - 使用Electron IPC与全局fetch的mock，隔离外部依赖。
  - 使用微任务推进与定时器推进，确保异步事件顺序可控。
- 集成测试
  - 在渲染层应用服务测试中，验证AI请求在状态机中的完整生命周期。
  - 对超时、取消、忽略新请求等边界条件进行端到端验证。
- 最佳实践
  - 将流式事件、错误事件与完成事件分别断言，确保事件契约稳定。
  - 对令牌遥测与用量结算状态进行快照断言，避免回归。
  - 对取消与抑制晚到事件进行严格验证，防止内存泄漏与状态污染。

章节来源
- [src/renderer/application/__test__/InterviewApplicationService.ai.test.ts:73-113](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L73-L113)
- [src/renderer/application/__test__/InterviewApplicationService.ai.test.ts:229-261](file://src/renderer/application/__test__/InterviewApplicationService.ai.test.ts#L229-L261)

## 依赖关系分析
- 组件耦合
  - aiAPI.ts作为装配器，依赖请求执行、流式会话、遥测与用量结算模块。
  - 请求执行管线内部进一步依赖提供商工厂、请求上下文、失败处理与清理。
- 外部依赖
  - Electron IPC用于读取设置与鉴权。
  - fetch用于提供商HTTP调用与用量授权/结算。
- 循环依赖
  - 当前模块间为单向依赖，无明显循环。

```mermaid
graph LR
API["aiAPI.ts"] --> Exec["aiGenerateAnswerExecution.ts"]
API --> Stream["aiStreamSession.ts"]
API --> Telemetry["aiGenerateAnswerExecutionTelemetry.ts"]
Exec --> Fail["aiGenerateAnswerExecutionFailureHandling.ts"]
Exec --> Telemetry
```

图表来源
- [src/preload/ai/aiAPI.ts:53-95](file://src/preload/ai/aiAPI.ts#L53-L95)
- [src/preload/ai/request/aiGenerateAnswerExecution.ts:111-135](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L111-L135)
- [src/preload/ai/stream/aiStreamSession.ts:40-49](file://src/preload/ai/stream/aiStreamSession.ts#L40-L49)
- [src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts:23-65](file://src/preload/ai/request/aiGenerateAnswerExecutionFailureHandling.ts#L23-L65)
- [src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts:36-57](file://src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts#L36-L57)

## 性能考虑
- 响应时间
  - 通过微任务推进与定时器推进，确保事件顺序与时间度量准确。
- 并发与内存
  - 并发场景下，令牌遥测按请求键与分组聚合，避免重复计算。
  - 取消与抑制晚到事件，减少无效回调与内存占用。
- 建议
  - 在CI中固定并发规模与超时阈值，形成稳定的回归基线。
  - 对长会话与高QPS场景增加压力测试脚本，监控内存峰值与GC频率。

## 故障排查指南
- 流式失败但未回退
  - 检查是否为429限流；非429默认不回退一次性。
- 授权失败导致调用被阻断
  - 确认egress授权返回与鉴权头注入；必要时回滚reserve并零计费结算。
- 取消后仍有事件到达
  - 确保使用会话的unsubscribe/cancel模式，并验证晚到事件被抑制。
- 令牌遥测异常
  - 检查流式事件是否被正确识别为“有意义”的片段；确认最终用量上报。

章节来源
- [src/preload/ai/__test__/aiAPI.streaming.test.ts:97-143](file://src/preload/ai/__test__/aiAPI.streaming.test.ts#L97-L143)
- [src/preload/ai/__test__/aiAPI.stream.test.ts:271-338](file://src/preload/ai/__test__/aiAPI.stream.test.ts#L271-L338)
- [src/preload/ai/__test__/aiAPI.stream.cancel.test.ts:28-93](file://src/preload/ai/__test__/aiAPI.stream.cancel.test.ts#L28-L93)
- [src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts:36-57](file://src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts#L36-L57)

## 结论
本项目在preload层提供了完整的AI请求执行与流式会话封装，在测试层覆盖了模型调用、参数验证、响应解析、流式处理、错误处理与性能评估的关键路径。通过严格的事件契约与遥测上报，配合渲染层的状态机验证，能够有效保障AI服务的稳定性与可维护性。建议在CI中持续运行上述测试，并针对长会话与高并发场景补充专项压力测试。

## 附录
- 测试夹具
  - [通用测试夹具：egress授权/报告与认证存储:8-68](file://src/preload/ai/__test__/aiAPI.fixtures.ts#L8-L68)
  - [流式测试夹具：egress授权/报告与认证存储:10-70](file://src/preload/ai/__test__/aiAPI.stream.fixtures.ts#L10-L70)
- 关键流程图
  - [AI请求执行流程:111-135](file://src/preload/ai/request/aiGenerateAnswerExecution.ts#L111-L135)
  - [流式会话封装:40-49](file://src/preload/ai/stream/aiStreamSession.ts#L40-L49)