# STT运行时执行

<cite>
**本文引用的文件**
- [sentenceCommitExecution.ts](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts)
- [streamingExecution.ts](file://src/preload/stt/runtime/execution/streamingExecution.ts)
- [vadStateMachine.ts](file://src/preload/stt/runtime/online/vadStateMachine.ts)
- [cloudTrack.ts](file://src/preload/stt/runtime/online/cloudTrack.ts)
- [refineAnalyzer.ts](file://src/preload/stt/runtime/online/refineAnalyzer.ts)
- [assets.ts](file://src/preload/stt/runtime/silero/assets.ts)
- [provider.ts](file://src/preload/stt/runtime/silero/provider.ts)
- [sttRendererSileroBridge.ts](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本技术文档聚焦于“STT运行时执行模块”，系统性阐述在线处理机制与Silero VAD集成在预加载进程中的实现方式；详细说明句子提交执行的音频处理流程、转写结果提交与状态更新机制；解释在线处理的语音活动检测、音频缓冲与实时转写策略；并覆盖Silero VAD资产管理和渲染进程桥接的关键实现细节。最后提供性能监控、调试工具与优化策略，并给出扩展开发指导。

## 项目结构
运行时执行相关代码主要位于预加载进程的STT子模块中，按职责划分为：
- 执行层：负责具体调度与执行逻辑，包括句子窗口提交与流式转写
- 在线处理层：负责在线VAD状态机、云端音频轨道与精细化分析
- Silero VAD层：负责资产解析、渲染桥接与推理提供者封装

```mermaid
graph TB
subgraph "执行层"
SCE["sentenceCommitExecution.ts"]
STE["streamingExecution.ts"]
end
subgraph "在线处理层"
VSM["vadStateMachine.ts"]
CT["cloudTrack.ts"]
RA["refineAnalyzer.ts"]
end
subgraph "Silero VAD层"
AS["assets.ts"]
PR["provider.ts"]
BR["sttRendererSileroBridge.ts"]
end
SCE --> AS
SCE --> PR
SCE --> BR
STE --> AS
STE --> PR
RA --> AS
RA --> PR
RA --> BR
CT --> RA
VSM --> CT
```

**图表来源**
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)
- [streamingExecution.ts:1-79](file://src/preload/stt/runtime/execution/streamingExecution.ts#L1-L79)
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [refineAnalyzer.ts:1-267](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L1-L267)
- [assets.ts:1-169](file://src/preload/stt/runtime/silero/assets.ts#L1-L169)
- [provider.ts:1-47](file://src/preload/stt/runtime/silero/provider.ts#L1-L47)
- [sttRendererSileroBridge.ts:1-94](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts#L1-L94)

**章节来源**
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)
- [streamingExecution.ts:1-79](file://src/preload/stt/runtime/execution/streamingExecution.ts#L1-L79)
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [refineAnalyzer.ts:1-267](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L1-L267)
- [assets.ts:1-169](file://src/preload/stt/runtime/silero/assets.ts#L1-L169)
- [provider.ts:1-47](file://src/preload/stt/runtime/silero/provider.ts#L1-L47)
- [sttRendererSileroBridge.ts:1-94](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts#L1-L94)

## 核心组件
- 句子窗口提交执行器：负责根据窗口策略生成输入、执行VAD裁剪与静音去除、进行负载检查、记录观测指标、调用服务并产出最终文本
- 流式转写执行器：负责持续获取音频快照、记录观测指标、调用服务并产出中间或最终文本
- 在线VAD状态机：以帧为单位的状态机，输出连续语音片段的时间区间
- 云端音频轨道：维护在线音频片段的环形缓冲与替换/删除操作，支持尾部采样与统计查询
- 精细化分析器：对在线待定片段进行VAD分析，决定保留、替换或丢弃
- Silero VAD资产解析：跨开发/打包场景解析模型与ONNX运行时资源路径
- Silero VAD提供者：封装VAD分析请求到渲染进程桥接
- 渲染进程桥接：通过自定义事件在预加载与渲染进程间传递VAD分析请求与响应

**章节来源**
- [sentenceCommitExecution.ts:45-71](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L45-L71)
- [streamingExecution.ts:17-31](file://src/preload/stt/runtime/execution/streamingExecution.ts#L17-L31)
- [vadStateMachine.ts:21-28](file://src/preload/stt/runtime/online/vadStateMachine.ts#L21-L28)
- [cloudTrack.ts:10-23](file://src/preload/stt/runtime/online/cloudTrack.ts#L10-L23)
- [refineAnalyzer.ts:20-47](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L20-L47)
- [assets.ts:12-23](file://src/preload/stt/runtime/silero/assets.ts#L12-L23)
- [provider.ts:5-12](file://src/preload/stt/runtime/silero/provider.ts#L5-L12)
- [sttRendererSileroBridge.ts:12-17](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts#L12-L17)

## 架构总览
下图展示从在线VAD到云端轨道、精细化分析再到句子提交执行的整体链路，以及Silero VAD资产解析与渲染桥接的协作关系。

```mermaid
sequenceDiagram
participant VAD as "在线VAD状态机(vadStateMachine)"
participant CT as "云端音频轨道(cloudTrack)"
participant RA as "精细化分析(refineAnalyzer)"
participant SCE as "句子提交执行器(sentenceCommitExecution)"
participant BR as "渲染桥接(sttRendererSileroBridge)"
participant AS as "Silero资产解析(assets)"
VAD->>CT : 输出语音片段时间区间
CT->>RA : 提供PCM片段与格式
RA->>AS : 解析模型/ONNX资源路径
RA->>BR : 触发VAD分析请求(带超时)
BR-->>RA : 返回分析结果(含片段/指标)
RA-->>CT : 替换/丢弃/保留片段
CT-->>SCE : 提供可提交的音频快照
SCE->>SCE : VAD裁剪/静音去除/负载检查
SCE-->>SCE : 记录观测指标与调试音频
SCE-->>SCE : 调用服务并产出最终文本
```

**图表来源**
- [vadStateMachine.ts:82-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L82-L155)
- [cloudTrack.ts:158-227](file://src/preload/stt/runtime/online/cloudTrack.ts#L158-L227)
- [refineAnalyzer.ts:214-265](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L214-L265)
- [sentenceCommitExecution.ts:73-450](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L73-L450)
- [sttRendererSileroBridge.ts:14-93](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts#L14-L93)
- [assets.ts:87-106](file://src/preload/stt/runtime/silero/assets.ts#L87-L106)

## 详细组件分析

### 句子窗口提交执行器（Sentence Commit Execution）
职责与流程要点：
- 输入选择与策略：优先使用外部提供的输入；否则从缓冲区快照中按窗口策略生成输入
- 腾讯句子策略：根据窗口秒数、静音裁剪、最小语音时长等参数计算决策，限制最大音频字节
- VAD集成：当启用Silero影子模式或引擎为Silero且模式为替换时，使用Silero+能量VAD流水线进行裁剪与静音去除，并在必要时回退到能量VAD
- 观测与调试：记录音频段决策、音频制品轨迹、调试音频转储
- 负载控制：若音频过大则发出可重试错误；成功后调用服务并产出最终文本

```mermaid
flowchart TD
Start(["开始"]) --> GetInput["获取输入(首选/缓冲快照)"]
GetInput --> Policy["应用句子策略(窗口/裁剪/最小语音)"]
Policy --> Decision{"决策是否继续"}
Decision --> |否| EmitErr["发出可重试错误"] --> End(["结束"])
Decision --> |是| VADCheck{"需要VAD裁剪?"}
VADCheck --> |否| Dump["转储调试音频"]
VADCheck --> |是| RunVAD["运行Silero+能量VAD流水线"]
RunVAD --> Replace{"是否替换输入?"}
Replace --> |是| Dump
Replace --> |否| Dump
Dump --> Artifact["生成前后制品并上报轨迹"]
Artifact --> CallSvc["调用服务转写"]
CallSvc --> Final["产出最终文本并释放上下文"] --> End
```

**图表来源**
- [sentenceCommitExecution.ts:73-450](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L73-L450)

**章节来源**
- [sentenceCommitExecution.ts:73-450](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L73-L450)

### 流式转写执行器（Streaming Execution）
职责与流程要点：
- 获取流式快照：根据片段类型（部分/最终）与窗口秒数生成输入
- 观测记录：记录片段决策与指标
- 请求上下文：通过Acquire获取可取消的请求上下文，调用服务并产出文本或错误

```mermaid
sequenceDiagram
participant SE as "流式执行器(streamingExecution)"
participant SS as "快照获取(getStreamingSnapshot)"
participant RC as "请求上下文(Acquire)"
participant SVC as "服务转写"
SE->>SS : 获取流式快照
SS-->>SE : 返回SttAudioInput或空
SE->>RC : Acquire上下文
SE->>SVC : 转写(携带AbortSignal)
SVC-->>SE : 文本或异常
SE-->>SE : 发出文本/错误并释放上下文
```

**图表来源**
- [streamingExecution.ts:33-78](file://src/preload/stt/runtime/execution/streamingExecution.ts#L33-L78)

**章节来源**
- [streamingExecution.ts:33-78](file://src/preload/stt/runtime/execution/streamingExecution.ts#L33-L78)

### 在线VAD状态机（Online VAD State Machine）
职责与流程要点：
- 模型：三态机（空闲/说话中/停顿），支持预滚、合并间隙、挂起时长等参数
- 处理：逐帧推进，输出完整语音片段；支持刷新阶段一次性导出剩余片段
- 配置：规范化配置，支持动态更新；提供快照用于调试

```mermaid
stateDiagram-v2
[*] --> 空闲
空闲 --> 说话中 : "检测到语音"
说话中 --> 停顿时 : "语音停止"
停顿时 --> 说话中 : "语音再次出现"
停顿时 --> 空闲 : "超过挂起时长/刷新"
说话中 --> 说话中 : "持续语音"
```

**图表来源**
- [vadStateMachine.ts:82-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L82-L155)

**章节来源**
- [vadStateMachine.ts:57-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L196)

### 云端音频轨道（Online Cloud Track）
职责与流程要点：
- 维护PCM片段列表与总样本数，按最大时长修剪头部
- 支持追加片段、范围替换、范围删除、尾部采样、统计查询
- 将所有片段拼接编码为WAV并作为可提交的音频输入

```mermaid
flowchart TD
Append["追加片段"] --> Prune["修剪超出上限的头部"]
Replace["范围替换"] --> Prune
Drop["范围删除"] --> Prune
Prune --> Stats["统计版本/片段数/样本数"]
Stats --> Snapshot["拼接并编码为WAV"]
```

**图表来源**
- [cloudTrack.ts:158-227](file://src/preload/stt/runtime/online/cloudTrack.ts#L158-L227)

**章节来源**
- [cloudTrack.ts:96-275](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L275)

### 精细化分析器（Online Refine Analyzer）
职责与流程要点：
- 对在线待定片段进行VAD分析，决定保留、替换或丢弃
- 默认分析器使用Silero VAD，避免能量回退，以更严格的标准丢弃噪声片段
- 内置脉冲噪声检测：基于峰值、均值、峰均比与活动率判断，避免将噪声误判为语音

```mermaid
flowchart TD
In(["接收片段任务"]) --> Encode["编码为WAV"]
Encode --> Analyze["Silero VAD分析"]
Analyze --> Ok{"分析成功且有输出?"}
Ok --> |否| Transient{"瞬时失败?"}
Transient --> |是| Noop["保持不变(noop)"]
Transient --> |否| Drop["丢弃该片段(drop)"]
Ok --> |是| Decode["解码为PCM"]
Decode --> Noise{"疑似脉冲噪声?"}
Noise --> |是| Drop
Noise --> |否| Replace["替换为精修片段(replace)"]
```

**图表来源**
- [refineAnalyzer.ts:214-265](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L214-L265)

**章节来源**
- [refineAnalyzer.ts:203-266](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L203-L266)

### Silero VAD资产解析与渲染桥接
职责与流程要点：
- 资产解析：在开发服务器与打包应用之间解析模型与ONNX运行时资源路径，支持HTTP/文件协议与回退目录
- 自检：对模型、WASM、MJS进行可达性探测，返回耗时与结果
- 提供者封装：将VAD分析请求封装为渲染桥接请求，携带初始化与推理超时
- 渲染桥接：通过自定义事件在预加载与渲染进程间传递请求/响应，超时即回退

```mermaid
sequenceDiagram
participant PR as "Silero提供者(provider)"
participant BR as "渲染桥接(sttRendererSileroBridge)"
participant R as "渲染进程"
PR->>BR : 发送请求(含超时/资源路径)
BR->>R : 触发自定义事件(请求)
R-->>BR : 触发自定义事件(响应)
BR-->>PR : 返回分析结果(含指标/片段)
```

**图表来源**
- [provider.ts:14-46](file://src/preload/stt/runtime/silero/provider.ts#L14-L46)
- [sttRendererSileroBridge.ts:14-93](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts#L14-L93)
- [assets.ts:87-106](file://src/preload/stt/runtime/silero/assets.ts#L87-L106)

**章节来源**
- [assets.ts:87-169](file://src/preload/stt/runtime/silero/assets.ts#L87-L169)
- [provider.ts:14-46](file://src/preload/stt/runtime/silero/provider.ts#L14-L46)
- [sttRendererSileroBridge.ts:14-93](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts#L14-L93)

## 依赖关系分析
- 执行层依赖在线处理层与Silero VAD层：句子提交执行器依赖云端轨道与精细化分析器；流式执行器依赖快照生成与请求上下文
- 在线处理层内部协作：VAD状态机驱动云端轨道，精细化分析器对轨道内容进行精修
- Silero VAD层贯穿多处：资产解析被多个组件复用；提供者封装统一了VAD调用；渲染桥接实现跨进程通信

```mermaid
graph LR
VSM["vadStateMachine.ts"] --> CT["cloudTrack.ts"]
CT --> RA["refineAnalyzer.ts"]
RA --> SCE["sentenceCommitExecution.ts"]
STE["streamingExecution.ts"] --> SCE
SCE --> AS["assets.ts"]
RA --> AS
SCE --> PR["provider.ts"]
RA --> PR
PR --> BR["sttRendererSileroBridge.ts"]
```

**图表来源**
- [vadStateMachine.ts:82-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L82-L155)
- [cloudTrack.ts:158-227](file://src/preload/stt/runtime/online/cloudTrack.ts#L158-L227)
- [refineAnalyzer.ts:214-265](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L214-L265)
- [sentenceCommitExecution.ts:73-450](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L73-L450)
- [streamingExecution.ts:33-78](file://src/preload/stt/runtime/execution/streamingExecution.ts#L33-L78)
- [assets.ts:87-106](file://src/preload/stt/runtime/silero/assets.ts#L87-L106)
- [provider.ts:14-46](file://src/preload/stt/runtime/silero/provider.ts#L14-L46)
- [sttRendererSileroBridge.ts:14-93](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts#L14-L93)

**章节来源**
- [sentenceCommitExecution.ts:107-293](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L107-L293)
- [refineAnalyzer.ts:144-201](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L144-L201)

## 性能考量
- 资源路径解析与自检：在启动阶段尽早解析Silero资产路径并进行可达性检查，减少运行时IO开销
- VAD流水线：合理设置初始化与推理超时，避免阻塞主线程；在替换模式下优先使用Silero，必要时回退到能量VAD
- 云端轨道修剪：按最大时长修剪头部，避免内存膨胀；拼接与编码采用原地合并策略，降低拷贝次数
- 精细化分析：对脉冲噪声进行快速检测，避免无效片段进入后续流程
- 观测与调试：通过音频制品轨迹与调试音频转储，定位性能瓶颈与质量缺陷

[本节为通用性能建议，不直接分析具体文件]

## 故障排查指南
- VAD不可用或超时：检查Silero资产路径解析与自检结果；确认渲染桥接事件是否按时响应；查看日志中的fallback原因与错误信息
- 负载过大：关注句子策略决策与音频字节限制；必要时缩短窗口或调整最小语音时长
- 静音裁剪异常：核对VAD配置（最小语音、挂起时长、预滚、合并间隙）；确认能量回退是否按预期触发
- 云轨数据丢失：检查轨道追加/替换/删除逻辑；确认样本索引转换与范围归一化正确性
- 精修丢弃噪声：确认脉冲噪声检测阈值与参数设置；必要时放宽条件或增加前置滤波

**章节来源**
- [sentenceCommitExecution.ts:147-290](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L147-L290)
- [assets.ts:108-168](file://src/preload/stt/runtime/silero/assets.ts#L108-L168)
- [sttRendererSileroBridge.ts:45-93](file://src/preload/stt/runtime/silero/sttRendererSileroBridge.ts#L45-L93)
- [cloudTrack.ts:158-205](file://src/preload/stt/runtime/online/cloudTrack.ts#L158-L205)
- [refineAnalyzer.ts:228-264](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L228-L264)

## 结论
本模块通过在线VAD状态机、云端轨道与精细化分析器构建了稳健的在线音频处理管线，并以Silero VAD为核心实现高精度的语音活动检测与裁剪。句子提交执行器与流式执行器分别满足离散句窗与连续流式的转写需求，配合完善的观测与调试能力，确保在复杂场景下的稳定性与可维护性。

[本节为总结性内容，不直接分析具体文件]

## 附录
- 扩展开发指导
  - 新增VAD提供者：遵循VadProvider接口规范，在注册表中添加新提供者并配置回退策略
  - 新增转写服务：在执行器中注入新的服务工厂，确保请求上下文与错误映射一致
  - 新增观测指标：在执行器与分析器中补充指标采集点，完善调试音频转储
  - 跨进程桥接：遵循自定义事件约定，确保请求ID匹配与超时处理

[本节为通用开发建议，不直接分析具体文件]