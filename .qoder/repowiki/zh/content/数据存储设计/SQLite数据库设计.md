# SQLite数据库设计

<cite>
**本文引用的文件**
- [replayDbInit.ts](file://src/main/interviewReplay/replayDbInit.ts)
- [InterviewReplayStore.ts](file://src/main/interviewReplay/InterviewReplayStore.ts)
- [replayQueries.ts](file://src/main/interviewReplay/replayQueries.ts)
- [replayStoreListQueries.ts](file://src/main/interviewReplay/replayStoreListQueries.ts)
- [replayMappers.ts](file://src/main/interviewReplay/replayMappers.ts)
- [replayNormalize.ts](file://src/main/interviewReplay/replayNormalize.ts)
- [replayMetadata.ts](file://src/main/interviewReplay/replayMetadata.ts)
- [types.ts](file://src/shared/interview-replay/types.ts)
- [InterviewReplayStore.test.ts](file://src/main/interviewReplay/__test__/InterviewReplayStore.test.ts)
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
本文件面向数据库开发者，系统性阐述AI面试官项目中SQLite数据库的设计与实现，重点覆盖以下方面：
- 数据库架构设计原理与表结构设计规范
- 面试回放数据的存储结构（会话表、卡片表）
- 查询优化策略、索引设计原则与性能调优方法
- 具体SQL语句示例与最佳实践（插入、更新、删除、查询）
- 数据规范化与反规范化的权衡，以及一致性保障机制
- 数据库初始化流程、连接管理与事务处理策略

## 项目结构
面试回放功能采用“共享类型 + SQLite持久层”的分层设计，核心文件如下：
- 初始化与模式：replayDbInit.ts
- 存储实现：InterviewReplayStore.ts
- 更新构建器：replayQueries.ts
- 列表查询执行：replayStoreListQueries.ts
- 映射与解析：replayMappers.ts、replayNormalize.ts
- 元数据合并：replayMetadata.ts
- 类型定义：types.ts
- 单元测试：InterviewReplayStore.test.ts

```mermaid
graph TB
subgraph "主进程"
IR["InterviewReplayStore.ts"]
INIT["replayDbInit.ts"]
Q["replayQueries.ts"]
LQ["replayStoreListQueries.ts"]
MAP["replayMappers.ts"]
NORM["replayNormalize.ts"]
META["replayMetadata.ts"]
end
subgraph "共享类型"
T["types.ts"]
end
IR --> INIT
IR --> Q
IR --> LQ
IR --> MAP
IR --> NORM
IR --> META
IR --> T
LQ --> NORM
Q --> NORM
Q --> META
MAP --> NORM
```

图表来源
- [InterviewReplayStore.ts:1-264](file://src/main/interviewReplay/InterviewReplayStore.ts#L1-L264)
- [replayDbInit.ts:1-58](file://src/main/interviewReplay/replayDbInit.ts#L1-L58)
- [replayQueries.ts:1-101](file://src/main/interviewReplay/replayQueries.ts#L1-L101)
- [replayStoreListQueries.ts:1-90](file://src/main/interviewReplay/replayStoreListQueries.ts#L1-L90)
- [replayMappers.ts:1-46](file://src/main/interviewReplay/replayMappers.ts#L1-L46)
- [replayNormalize.ts:1-118](file://src/main/interviewReplay/replayNormalize.ts#L1-L118)
- [replayMetadata.ts:1-71](file://src/main/interviewReplay/replayMetadata.ts#L1-L71)
- [types.ts:1-90](file://src/shared/interview-replay/types.ts#L1-L90)

章节来源
- [InterviewReplayStore.ts:1-264](file://src/main/interviewReplay/InterviewReplayStore.ts#L1-L264)
- [replayDbInit.ts:1-58](file://src/main/interviewReplay/replayDbInit.ts#L1-L58)
- [types.ts:1-90](file://src/shared/interview-replay/types.ts#L1-L90)

## 核心组件
- 数据库初始化器：负责开启外键约束、创建核心表与索引
- 存储实现：封装会话与卡片的增删改查、Upsert、分页与搜索
- 更新构建器：按需生成UPDATE子句与参数
- 列表查询执行器：统一处理分页、排序、全文模糊匹配与标签过滤
- 映射与解析：将数据库行映射为领域对象，并安全解析JSON字段
- 规范化与元数据：统一输入格式、标签清洗、JSON解析与元数据合并

章节来源
- [InterviewReplayStore.ts:37-248](file://src/main/interviewReplay/InterviewReplayStore.ts#L37-L248)
- [replayQueries.ts:15-100](file://src/main/interviewReplay/replayQueries.ts#L15-L100)
- [replayStoreListQueries.ts:10-89](file://src/main/interviewReplay/replayStoreListQueries.ts#L10-L89)
- [replayMappers.ts:16-45](file://src/main/interviewReplay/replayMappers.ts#L16-L45)
- [replayNormalize.ts:13-117](file://src/main/interviewReplay/replayNormalize.ts#L13-L117)
- [replayMetadata.ts:6-30](file://src/main/interviewReplay/replayMetadata.ts#L6-L30)

## 架构总览
下图展示从应用到数据库的调用链与数据流：

```mermaid
sequenceDiagram
participant App as "应用层"
participant Store as "InterviewReplayStore"
participant DB as "SQLite(better-sqlite3)"
participant List as "列表查询执行器"
participant Mapper as "行映射器"
App->>Store : 调用 upsertSession / updateSession / deleteSession
Store->>DB : 执行 INSERT/UPDATE/DELETE
DB-->>Store : 返回影响行数/结果
Store-->>App : 返回领域模型
App->>Store : 调用 listSessions / listCards
Store->>List : 传入查询条件
List->>DB : 执行 SELECT + WHERE/LIMIT/OFFSET
DB-->>List : 返回行集
List-->>Store : 行数组
Store->>Mapper : 行 -> 领域对象
Mapper-->>Store : 领域对象数组
Store-->>App : 返回结果
```

图表来源
- [InterviewReplayStore.ts:75-248](file://src/main/interviewReplay/InterviewReplayStore.ts#L75-L248)
- [replayStoreListQueries.ts:10-89](file://src/main/interviewReplay/replayStoreListQueries.ts#L10-L89)
- [replayMappers.ts:16-45](file://src/main/interviewReplay/replayMappers.ts#L16-L45)

## 详细组件分析

### 数据库初始化与模式设计
- 外键约束：启用外键以保证引用完整性（会话删除时级联删除卡片）
- 核心表：
  - InterviewSessions：面试会话主表，包含标识、标题、描述、面试官、起止时间、标签、元数据
  - Cards：面试卡片表，包含卡片标识、所属会话、问题、答案、摘要、创建时间、标签、元数据
- 索引：
  - 会话按开始时间排序索引，支持时间序列查询与分页
  - 卡片按会话ID索引，加速按会话检索
  - 卡片按创建时间索引，支持按时间顺序浏览

```mermaid
erDiagram
INTERVIEWSESSIONS {
text id PK
text title
text description
text interviewer
int startedAt
int endedAt
text tags
text metadata
}
CARDS {
text cardId PK
text interviewId FK
text questionText
text answerText
text summary
int createdAt
text tags
text metadata
}
INTERVIEWSESSIONS ||--o{ CARDS : "拥有"
```

图表来源
- [replayDbInit.ts:17-48](file://src/main/interviewReplay/replayDbInit.ts#L17-L48)

章节来源
- [replayDbInit.ts:10-57](file://src/main/interviewReplay/replayDbInit.ts#L10-L57)

### 会话（InterviewSessions）与卡片（Cards）数据模型
- 字段设计原则：
  - 主键：使用文本主键，便于跨系统迁移与人类可读
  - 时间戳：统一使用整型Unix时间，便于排序与范围查询
  - JSON字段：标签与元数据以JSON字符串存储，配合SQLite JSON函数进行查询
- 关系：
  - Cards.interviewId 引用 InterviewSessions.id，删除会话时级联删除卡片
- 元数据：
  - 通过元数据字段承载评分要点、解释、推理等非结构化信息，避免频繁变更表结构

章节来源
- [types.ts:5-28](file://src/shared/interview-replay/types.ts#L5-L28)
- [replayDbInit.ts:17-39](file://src/main/interviewReplay/replayDbInit.ts#L17-L39)

### Upsert与更新策略
- 会话Upsert：按id冲突时更新其余字段，避免重复插入
- 卡片Upsert：按cardId冲突时更新其余字段，保持幂等
- 条件更新：仅当补丁字段存在时才生成对应SET子句，减少写放大
- 元数据合并：在更新卡片时，将显式传入的关键点、解释、推理与现有元数据合并后写回

```mermaid
flowchart TD
Start(["进入 Upsert/Update"]) --> Normalize["规范化输入<br/>清洗标签/默认值"]
Normalize --> DecideType{"类型？"}
DecideType --> |会话| BuildS["构建会话更新子句"]
DecideType --> |卡片| MergeMeta["合并元数据"]
MergeMeta --> BuildC["构建卡片更新子句"]
BuildS --> Exec["执行SQL"]
BuildC --> Exec
Exec --> End(["返回领域对象"])
```

图表来源
- [InterviewReplayStore.ts:88-201](file://src/main/interviewReplay/InterviewReplayStore.ts#L88-L201)
- [replayQueries.ts:16-100](file://src/main/interviewReplay/replayQueries.ts#L16-L100)
- [replayMetadata.ts:6-30](file://src/main/interviewReplay/replayMetadata.ts#L6-L30)

章节来源
- [InterviewReplayStore.ts:88-201](file://src/main/interviewReplay/InterviewReplayStore.ts#L88-L201)
- [replayQueries.ts:16-100](file://src/main/interviewReplay/replayQueries.ts#L16-L100)
- [replayMetadata.ts:6-30](file://src/main/interviewReplay/replayMetadata.ts#L6-L30)

### 列表查询与分页
- 会话列表：
  - 支持全文模糊查询（标题/描述/面试官）
  - 支持标签过滤（多标签均需满足）
  - 支持升序/降序排序（默认按开始时间降序）
  - 分页：limit/offset
- 卡片列表：
  - 固定按会话ID过滤
  - 支持全文模糊查询（问题/答案/摘要）
  - 支持标签过滤
  - 分页：page/pageSize
- JSON查询：使用json_each对tags进行展开匹配，确保标签查询的灵活性

```mermaid
sequenceDiagram
participant Caller as "调用方"
participant Store as "InterviewReplayStore"
participant List as "selectSessionRows/selectCardRows"
participant DB as "SQLite"
Caller->>Store : listSessions({query,tags,order,limit,offset})
Store->>List : 传入查询对象
List->>DB : SELECT ... WHERE ... ORDER BY ... LIMIT ? OFFSET ?
DB-->>List : 行集
List-->>Store : 行数组
Store->>Mapper : 行 -> 领域对象
Mapper-->>Store : 领域对象数组
Store-->>Caller : 结果
```

图表来源
- [replayStoreListQueries.ts:10-89](file://src/main/interviewReplay/replayStoreListQueries.ts#L10-L89)
- [InterviewReplayStore.ts:75-155](file://src/main/interviewReplay/InterviewReplayStore.ts#L75-L155)

章节来源
- [replayStoreListQueries.ts:10-89](file://src/main/interviewReplay/replayStoreListQueries.ts#L10-L89)
- [InterviewReplayStore.ts:75-155](file://src/main/interviewReplay/InterviewReplayStore.ts#L75-L155)

### 行映射与JSON解析
- 安全解析：对JSON字段提供默认值与类型校验，避免解析异常导致崩溃
- 元数据读取：从元数据中提取关键点、解释、推理等字段，作为卡片的便捷访问属性
- 时间戳转换：统一转换为number类型，便于前端与上层逻辑使用

章节来源
- [replayMappers.ts:16-45](file://src/main/interviewReplay/replayMappers.ts#L16-L45)
- [replayNormalize.ts:76-117](file://src/main/interviewReplay/replayNormalize.ts#L76-L117)

### 数据一致性与事务处理
- 外键约束：启用foreign_keys，确保引用完整性
- Upsert语义：使用ON CONFLICT避免重复插入，保证幂等
- 事务建议：当前实现未显式开启事务；对于批量写入或需要强一致性的场景，可在应用层使用事务包裹多个操作，确保原子性

章节来源
- [replayDbInit.ts:15](file://src/main/interviewReplay/replayDbInit.ts#L15)
- [InterviewReplayStore.ts:102-111](file://src/main/interviewReplay/InterviewReplayStore.ts#L102-L111)
- [InterviewReplayStore.ts:178-187](file://src/main/interviewReplay/InterviewReplayStore.ts#L178-L187)

## 依赖关系分析
- 组件内聚与耦合：
  - InterviewReplayStore集中封装所有CRUD与查询逻辑，内聚度高
  - 通过依赖注入接收数据库实例与路径解析器，便于测试与替换
- 外部依赖：
  - better-sqlite3：本地嵌入式数据库驱动
  - Electron app.getPath('userData')：确定数据库文件位置
- 潜在循环依赖：无直接循环，查询构建器与规范化工具相互独立

```mermaid
graph LR
Store["InterviewReplayStore.ts"] --> Init["replayDbInit.ts"]
Store --> Queries["replayQueries.ts"]
Store --> ListQ["replayStoreListQueries.ts"]
Store --> Mappers["replayMappers.ts"]
Store --> Normalize["replayNormalize.ts"]
Store --> Metadata["replayMetadata.ts"]
Store --> Types["types.ts"]
```

图表来源
- [InterviewReplayStore.ts:19-30](file://src/main/interviewReplay/InterviewReplayStore.ts#L19-L30)
- [replayQueries.ts:1-8](file://src/main/interviewReplay/replayQueries.ts#L1-L8)
- [replayStoreListQueries.ts:1-8](file://src/main/interviewReplay/replayStoreListQueries.ts#L1-L8)
- [replayMappers.ts:1-13](file://src/main/interviewReplay/replayMappers.ts#L1-L13)
- [replayNormalize.ts:1-10](file://src/main/interviewReplay/replayNormalize.ts#L1-L10)
- [replayMetadata.ts:1-3](file://src/main/interviewReplay/replayMetadata.ts#L1-L3)
- [types.ts:1-1](file://src/shared/interview-replay/types.ts#L1-L1)

章节来源
- [InterviewReplayStore.ts:19-30](file://src/main/interviewReplay/InterviewReplayStore.ts#L19-L30)

## 性能考量
- 索引策略
  - 会话：startedAt索引，支持时间序列查询与分页
  - 卡片：interviewId索引，加速按会话检索；createdAt索引，支持时间顺序浏览
- 查询优化
  - 使用json_each(tags)进行标签过滤，避免复杂正则
  - LIKE查询使用前缀通配符，结合索引提升效率
  - 分页使用LIMIT/OFFSET，避免一次性加载大量数据
- 写入优化
  - Upsert减少重复插入开销
  - 批量写入建议使用事务包裹，降低WAL写入频率
- JSON字段
  - tags与metadata为JSON字符串，查询时使用JSON函数，注意在高频查询场景下可考虑物化派生列或二级索引（如未来扩展）

章节来源
- [replayDbInit.ts:41-48](file://src/main/interviewReplay/replayDbInit.ts#L41-L48)
- [replayStoreListQueries.ts:24-29](file://src/main/interviewReplay/replayStoreListQueries.ts#L24-L29)
- [replayStoreListQueries.ts:70-75](file://src/main/interviewReplay/replayStoreListQueries.ts#L70-L75)

## 故障排查指南
- 初始化失败
  - 现象：数据库初始化抛出异常
  - 排查：检查外键是否被其他会话占用、权限是否允许创建表与索引
  - 日志：初始化器会记录错误日志，定位模块与操作
- 查询异常
  - 现象：LIKE或json_each查询结果为空
  - 排查：确认输入的查询字符串与标签已清洗（去空格、过滤空值）
- JSON解析异常
  - 现象：tags或metadata解析为默认值
  - 排查：确认字段为合法JSON字符串，必要时重建索引或修复数据
- 测试验证
  - 单元测试覆盖了Upsert、更新、删除、列表查询与模糊搜索的基本路径，可作为回归参考

章节来源
- [replayDbInit.ts:50-56](file://src/main/interviewReplay/replayDbInit.ts#L50-L56)
- [InterviewReplayStore.test.ts:18-107](file://src/main/interviewReplay/__test__/InterviewReplayStore.test.ts#L18-L107)

## 结论
该SQLite设计方案围绕“会话-卡片”两级数据模型，采用JSON字段承载灵活元数据，结合索引与规范化手段实现了高效、可维护的面试回放存储。通过Upsert与条件更新减少写放大，通过统一的查询构建器与映射器保证了数据一致性与易用性。建议在高并发写入场景引入事务封装，并持续监控查询计划与索引命中率以进一步优化性能。

## 附录

### 数据库初始化流程
- 开启外键约束
- 创建会话表与卡片表
- 创建必要的索引
- 记录初始化日志并处理异常

章节来源
- [replayDbInit.ts:14-57](file://src/main/interviewReplay/replayDbInit.ts#L14-L57)

### 连接管理与路径解析
- 默认数据库文件位于Electron userData 目录下的固定文件名
- 支持通过依赖注入自定义数据库路径解析器，便于测试与迁移

章节来源
- [InterviewReplayStore.ts:251-256](file://src/main/interviewReplay/InterviewReplayStore.ts#L251-L256)

### 事务处理策略
- 当前实现未显式开启事务
- 批量写入建议在外层使用事务，确保原子性与一致性

章节来源
- [InterviewReplayStore.ts:102-111](file://src/main/interviewReplay/InterviewReplayStore.ts#L102-L111)
- [InterviewReplayStore.ts:178-187](file://src/main/interviewReplay/InterviewReplayStore.ts#L178-L187)

### SQL语句示例与最佳实践
- 会话Upsert（按id冲突更新其余字段）
- 卡片Upsert（按cardId冲突更新其余字段）
- 会话列表（全文模糊 + 标签过滤 + 分页 + 排序）
- 卡片列表（按会话过滤 + 全文模糊 + 标签过滤 + 分页）
- 更新会话/卡片（仅对存在字段生成SET子句）
- JSON字段安全解析与默认值回退

章节来源
- [InterviewReplayStore.ts:88-201](file://src/main/interviewReplay/InterviewReplayStore.ts#L88-L201)
- [replayStoreListQueries.ts:10-89](file://src/main/interviewReplay/replayStoreListQueries.ts#L10-L89)
- [replayQueries.ts:16-100](file://src/main/interviewReplay/replayQueries.ts#L16-L100)
- [replayNormalize.ts:76-117](file://src/main/interviewReplay/replayNormalize.ts#L76-L117)