# STT系统优化

<cite>
**本文引用的文件**
- [STT_CPU优化TDD实施方案.md](file://docs/stt/STT_CPU_OPTIMIZATION_TDD_PLAN.md)
- [STT在线VAD云轨方案.md](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md)
- [STT在线Silero异步修正方案.md](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md)
- [STT采集区重构方案.md](file://docs/stt/STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md)
- [STT VAD连续性与自动化体验优化验收记录.md](file://docs/stt/STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md)
- [stt-cpu-benchmark.ts](file://scripts/stt-cpu-benchmark.ts)
- [sync-vad-assets.mjs](file://scripts/sync-vad-assets.mjs)
- [vad-compare-file.ts](file://scripts/vad-compare-file.ts)
- [cloudTrack.ts](file://src/preload/stt/runtime/online/cloudTrack.ts)
- [vadStateMachine.ts](file://src/preload/stt/runtime/online/vadStateMachine.ts)
- [sentenceCommitExecution.ts](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts)
- [sttTuningConfig.ts](file://src/shared/stt/sttTuningConfig.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本技术文档面向AI面试官项目的语音转文字（STT）系统，聚焦实时性能优化与工程实践，涵盖以下主题：
- 在线语音活动检测（VAD）与云轨缓冲的双轨设计
- Silero VAD异步修正与在线状态机的协同
- 待处理捕获面板的交互与连续性自动化
- STT音频处理流水线的CPU与内存优化
- 延迟降低与吞吐量提升策略
- 性能基准测试与效果评估指标
- 不同硬件配置下的性能表现与调优建议

## 项目结构
STT优化涉及文档规划、脚本工具与核心实现三层：
- 文档层：提供TDD路线、方案设计与验收记录
- 工具层：提供VAD资产同步、文件级VAD对比与CPU基准测试
- 实现层：在线VAD状态机、云轨缓冲、提交执行与配置模型等

```mermaid
graph TB
subgraph "文档层"
D1["STT采集区重构方案.md"]
D2["STT在线VAD云轨方案.md"]
D3["STT在线Silero异步修正方案.md"]
D4["STT CPU优化TDD实施方案.md"]
D5["STT VAD连续性与自动化体验优化验收记录.md"]
end
subgraph "工具层"
S1["sync-vad-assets.mjs"]
S2["vad-compare-file.ts"]
S3["stt-cpu-benchmark.ts"]
end
subgraph "实现层"
C1["cloudTrack.ts"]
C2["vadStateMachine.ts"]
C3["sentenceCommitExecution.ts"]
C4["sttTuningConfig.ts"]
end
D1 --> C1
D2 --> C1
D2 --> C2
D3 --> C1
D3 --> C2
D4 --> C1
D4 --> C3
D5 --> C2
S1 --> C1
S2 --> C2
S3 --> C1
S3 --> C3
```

**图表来源**
- [STT采集区重构方案.md:1-172](file://docs/stt/STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md#L1-L172)
- [STT在线VAD云轨方案.md:1-219](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L1-L219)
- [STT在线Silero异步修正方案.md:1-197](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L1-L197)
- [STT CPU优化TDD实施方案.md:1-144](file://docs/stt/STT_CPU_OPTIMIZATION_TDD_PLAN.md#L1-L144)
- [STT VAD连续性与自动化体验优化验收记录.md:1-226](file://docs/stt/STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md#L1-L226)
- [sync-vad-assets.mjs:1-76](file://scripts/sync-vad-assets.mjs#L1-L76)
- [vad-compare-file.ts:1-371](file://scripts/vad-compare-file.ts#L1-L371)
- [stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)
- [sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)

**章节来源**
- [STT采集区重构方案.md:1-172](file://docs/stt/STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md#L1-L172)
- [STT在线VAD云轨方案.md:1-219](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L1-L219)
- [STT在线Silero异步修正方案.md:1-197](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L1-L197)
- [STT CPU优化TDD实施方案.md:1-144](file://docs/stt/STT_CPU_OPTIMIZATION_TDD_PLAN.md#L1-L144)
- [STT VAD连续性与自动化体验优化验收记录.md:1-226](file://docs/stt/STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md#L1-L226)

## 核心组件
- 在线VAD状态机：负责实时语音段的进入、持续、停顿与挂起收尾，输出标准化语音段事件。
- 云轨缓冲（CloudTrack）：维护在线VAD净化后的片段队列，作为唯一“上云真相”，支持分段追加、范围替换/删除与尾部PCM提取。
- 提交执行（sentenceCommitExecution）：在提交阶段进行VAD影子分析与裁剪，确保payload合规与可观测性。
- 配置模型（sttTuningConfig）：集中管理VAD与优化相关的可调参数，默认值与边界约束。

**章节来源**
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)
- [sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)

## 架构总览
STT优化采用“双轨缓冲 + 在线状态机 + 异步修正”的整体架构：
- 采集侧持续输入，同时更新原始轨与在线轨
- 在线轨由VAD状态机驱动，仅保留有效语音片段
- 提交阶段统一消费在线轨快照，避免二次裁剪
- Silero异步修正在后台批量执行，仅对已封口段进行回写

```mermaid
graph TB
SRC["麦克风输入"] --> RAW["原始轨(RawTrack)"]
SRC --> VAD["在线VAD状态机"]
VAD --> CT["云轨缓冲(CloudTrack)"]
CT --> PREV["预览(播放)"]
CT --> COMMIT["提交(发送)"]
CT --> REFINE["异步Silero修正"]
REFINE --> CT
```

**图表来源**
- [STT在线VAD云轨方案.md:29-113](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L29-L113)
- [STT在线Silero异步修正方案.md:30-92](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L30-L92)
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)
- [vadStateMachine.ts:57-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L197)

## 详细组件分析

### 在线VAD状态机（连续性与参数化）
- 设计要点
  - 支持预滚（preRoll）、挂起收尾（hangover）、短间隙合并（mergeGap）
  - 配置规范化与变更重置，避免缓存污染
  - 输出标准化语音段，供云轨追加
- 性能影响
  - 参数化控制减少误触发与断句，降低后续修正压力
  - 合并策略避免频繁emit带来的UI与调度开销

```mermaid
stateDiagram-v2
[*] --> 空闲
空闲 --> 语音中 : "检测到语音"
语音中 --> 挂起 : "语音结束"
挂起 --> 语音中 : "突发语音"
挂起 --> 空闲 : "超过挂起时长"
语音中 --> 语音中 : "持续语音"
```

**图表来源**
- [vadStateMachine.ts:21-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L21-L197)

**章节来源**
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [STT VAD连续性与自动化体验优化验收记录.md:70-116](file://docs/stt/STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md#L70-L116)

### 云轨缓冲（分段追加与范围修正）
- 设计要点
  - 分段追加避免整段拼接的O(n^2)拷贝
  - 支持replaceRange/dropRange与getTailPcm，满足异步修正需求
  - 维护版本号，驱动UI最小化重绘
- 性能影响
  - 分段数组结构显著降低长窗口下的GC与内存抖动
  - 尾部PCM提取避免编码-解码往返，降低CPU峰值

```mermaid
flowchart TD
Start(["开始"]) --> Append["追加片段<br/>segments.push(copied)"]
Append --> Prune{"超出窗口?"}
Prune --> |是| Trim["丢弃最早片段/裁剪首段"]
Prune --> |否| Version["版本号+1"]
Trim --> Version
Version --> End(["结束"])
```

**图表来源**
- [cloudTrack.ts:115-167](file://src/preload/stt/runtime/online/cloudTrack.ts#L115-L167)

**章节来源**
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [STT在线VAD云轨方案.md:129-183](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L129-L183)

### 提交执行（VAD影子分析与裁剪）
- 设计要点
  - 提交阶段运行Silero VAD影子分析，根据结果决定是否替换输入
  - 超大payload时进行降级与错误映射，保障提交可用性
  - 输出可观测指标，便于性能与质量评估
- 性能影响
  - 影子分析与裁剪在提交阶段完成，避免实时链路阻塞
  - 通过策略控制payload大小，平衡质量与网络开销

```mermaid
sequenceDiagram
participant UI as "界面"
participant BUF as "缓冲"
participant EXEC as "提交执行"
participant VAD as "VAD提供者"
participant PROV as "STT提供商"
UI->>BUF : 获取快照
UI->>EXEC : 触发提交
EXEC->>VAD : 运行Silero影子分析
VAD-->>EXEC : 返回裁剪结果
EXEC->>PROV : 发送音频
PROV-->>EXEC : 返回转写
EXEC-->>UI : 输出文本
```

**图表来源**
- [sentenceCommitExecution.ts:73-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L73-L451)

**章节来源**
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)

### 配置模型（可调参与边界约束）
- 设计要点
  - 集中管理VAD与优化相关参数，含默认值与数值边界
  - 支持布尔开关与整数/浮点参数的规范化
- 性能影响
  - 参数化为不同硬件与场景提供调优空间
  - 边界约束避免极端配置导致的不稳定

**章节来源**
- [sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)

### CPU优化（TDD四步法）
- 步骤A：Worklet聚合输出（降消息频率）
  - 目标：减少AudioWorklet高频postMessage
  - 验收：事件频率显著下降，文本连续性无回退
- 步骤B：云轨改为分段追加（消除O(n^2)拷贝）
  - 目标：避免每次append合并整段数据
  - 验收：长窗口下CPU与GC抖动显著下降
- 步骤C：fallback refine直接取PCM尾段（移除编码往返）
  - 目标：避免snapshot->decodeWav的往返
  - 验收：refine触发时CPU峰值降低
- 步骤D：Telemetry节流（降低UI高频副作用）
  - 目标：按节流窗口发射level telemetry
  - 验收：预览UI不再受高频抖动影响

```mermaid
flowchart TD
A["Worklet聚合输出"] --> B["云轨分段追加"]
B --> C["Refine直接取尾段"]
C --> D["Telemetry节流"]
D --> E["CPU均值/峰值下降"]
```

**图表来源**
- [STT_CPU优化TDD实施方案.md:24-144](file://docs/stt/STT_CPU_OPTIMIZATION_TDD_PLAN.md#L24-L144)

**章节来源**
- [STT_CPU优化TDD实施方案.md:1-144](file://docs/stt/STT_CPU_OPTIMIZATION_TDD_PLAN.md#L1-L144)
- [stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)

### 在线Silero异步修正（一致性与稳定性）
- 设计要点
  - 单一真源：累计/试听/提交均来自同一cloudTrack快照
  - 在线双层策略：实时energy + 异步Silero修正
  - 右侧保护窗口：最近800ms不做replace/drop
  - 版本化渲染：UI以version为重绘信号
- 验收标准
  - 一致性：累计/试听/提交时长误差<=100ms
  - 可用性：Silero异常场景仍可正常发送
  - 性能：CPU不高于当前基线明显回升
  - 质量：噪声场景误触发率下降

```mermaid
sequenceDiagram
participant EMIT as "能量段落"
participant CT as "云轨缓冲"
participant Q as "修正队列"
participant W as "Worker"
participant UI as "界面"
EMIT->>CT : provisional入轨
EMIT->>Q : 入队任务
Q->>W : 批量Silero分析
W-->>Q : 输出patch
Q->>CT : 回写replace/drop/noop
UI->>CT : 读取快照(版本号)
UI-->>UI : 最小范围重绘
```

**图表来源**
- [STT在线Silero异步修正方案.md:57-166](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L57-L166)
- [cloudTrack.ts:168-205](file://src/preload/stt/runtime/online/cloudTrack.ts#L168-L205)

**章节来源**
- [STT在线Silero异步修正方案.md:1-197](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L1-L197)

### 采集区重构（交互与连续性自动化）
- 设计要点
  - 将STT采集入口迁移至Pending Question上方，实现单次发送闭环
  - 左侧音量条、中间60s波形带、右侧按钮组
  - UI状态机：idle → capturing → commit_in_flight → ready_to_send/commit_failed_retryable
- 验收标准
  - 用户只需一次“发送”即可进入答题链路
  - 失败场景可见“重试”且可恢复
  - 与provider切换无关

**章节来源**
- [STT采集区重构方案.md:1-172](file://docs/stt/STT_PENDING_CAPTURE_PANEL_REDESIGN_PLAN.md#L1-L172)

## 依赖分析
- 模块耦合
  - vadStateMachine与cloudTrack紧密协作，前者产出段，后者接收并维护
  - sentenceCommitExecution依赖cloudTrack快照与VAD提供者
  - sttTuningConfig为上述模块提供统一参数来源
- 外部依赖
  - VAD模型与ONNX运行时资源通过脚本同步
  - 文件级VAD对比工具用于离线评估

```mermaid
graph LR
CFG["sttTuningConfig.ts"] --> VSM["vadStateMachine.ts"]
CFG --> SCT["sentenceCommitExecution.ts"]
VSM --> CT["cloudTrack.ts"]
SCT --> CT
SYNC["sync-vad-assets.mjs"] --> SCT
CMP["vad-compare-file.ts"] --> VSM
```

**图表来源**
- [sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)
- [sync-vad-assets.mjs:1-76](file://scripts/sync-vad-assets.mjs#L1-L76)
- [vad-compare-file.ts:1-371](file://scripts/vad-compare-file.ts#L1-L371)

**章节来源**
- [sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)

## 性能考量
- 延迟降低
  - 在线状态机低延迟、低成本，避免实时链路中的Silero阻塞
  - 异步修正不参与提交主路径，减少提交时延
- 吞吐量提升
  - 分段追加与尾部PCM提取减少CPU与内存占用
  - Telemetry节流降低UI高密度更新带来的副作用
- 基准测试
  - 提供云轨追加与fallback路径的CPU/Wall对比脚本
  - 通过迭代次数与样本长度模拟真实场景

**章节来源**
- [STT_CPU优化TDD实施方案.md:129-144](file://docs/stt/STT_CPU_OPTIMIZATION_TDD_PLAN.md#L129-L144)
- [stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)

## 故障排查指南
- 在线VAD异常
  - 现象：无法获取有效语音段或状态机卡死
  - 处理：检查参数变更是否触发状态重置；必要时回退到离线裁剪路径
- Silero修正失败
  - 现象：修正队列积压或UI波形跳变
  - 处理：启用右侧保护窗口；检查超时/异常降级逻辑
- 提交阶段payload过大
  - 现象：提交失败或被拒绝
  - 处理：启用VAD影子分析裁剪；检查最大payload阈值
- VAD资产缺失
  - 现象：Silero初始化失败
  - 处理：执行VAD资产同步脚本；核对模型与WASM路径

**章节来源**
- [STT在线VAD云轨方案.md:116-219](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L116-L219)
- [STT在线Silero异步修正方案.md:108-189](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L108-L189)
- [sentenceCommitExecution.ts:326-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L326-L451)
- [sync-vad-assets.mjs:1-76](file://scripts/sync-vad-assets.mjs#L1-L76)

## 结论
通过双轨缓冲、在线状态机与异步Silero修正的协同，结合TDD驱动的CPU优化与参数化调优，STT系统在保证连续性与一致性的前提下，实现了显著的CPU与内存优化，并提升了提交阶段的稳定性与用户体验。建议在不同硬件配置下按参数化策略进行基准测试与调优，持续监控关键指标以维持性能基线。

## 附录
- 性能测试用例
  - CPU基准：对比分段追加与整段拼接、尾部PCM提取与编码-解码往返
  - VAD对比：离线比较energy与silero的压缩效果
- 效果评估指标
  - STT启动后30s稳定区间内：CPU均值下降≥30%，峰值下降≥20%
  - 一致性：累计/试听/提交时长误差≤100ms
  - 可用性：Silero异常场景仍可正常发送
  - 质量：噪声场景误触发率下降

**章节来源**
- [stt-cpu-benchmark.ts:1-125](file://scripts/stt-cpu-benchmark.ts#L1-L125)
- [vad-compare-file.ts:1-371](file://scripts/vad-compare-file.ts#L1-L371)
- [STT在线Silero异步修正方案.md:169-175](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L169-L175)
- [STT在线VAD云轨方案.md:185-204](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L185-L204)