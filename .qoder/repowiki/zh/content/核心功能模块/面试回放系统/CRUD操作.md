# CRUD操作

<cite>
**本文引用的文件**
- [InterviewReplayStore.ts](file://src/main/interviewReplay/InterviewReplayStore.ts)
- [replayMappers.ts](file://src/main/interviewReplay/replayMappers.ts)
- [replayNormalize.ts](file://src/main/interviewReplay/replayNormalize.ts)
- [replayMetadata.ts](file://src/main/interviewReplay/replayMetadata.ts)
- [replayQueries.ts](file://src/main/interviewReplay/replayQueries.ts)
- [replayStoreListQueries.ts](file://src/main/interviewReplay/replayStoreListQueries.ts)
- [replayDbInit.ts](file://src/main/interviewReplay/replayDbInit.ts)
- [registerInterviewReplayIpc.ts](file://src/main/interviewReplay/registerInterviewReplayIpc.ts)
- [ipc.ts](file://src/shared/interview-replay/ipc.ts)
- [types.ts](file://src/shared/interview-replay/types.ts)
- [interviewReplayAPI.ts](file://src/preload/interviewReplay/interviewReplayAPI.ts)
- [InterviewReplayStore.test.ts](file://src/main/interviewReplay/__test__/InterviewReplayStore.test.ts)
- [interviewReplayAPI.test.ts](file://src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts)
- [useInterviewReplayState.ts](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts)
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
本文件围绕面试回放系统的“会话”和“卡片”的增删改查（CRUD）实现进行系统性技术说明，覆盖以下关键主题：
- 数据验证与规范化：输入校验、数据清洗、格式标准化
- 数据映射机制：rowToSession、rowToCard 的转换逻辑、字段映射与类型转换
- 元数据管理：metadata 合并、标签处理、自动生成字段
- 前端状态管理：useInterviewReplayState 钩子、状态同步与副作用处理
- API 接口规范与错误处理策略
- 数据一致性、事务与并发控制机制

## 项目结构
面试回放的 CRUD 能力由三层协作构成：
- 主进程存储层：SQLite 持久化、SQL 构建、查询与索引
- IPC 层：主进程与渲染进程之间的桥接
- 渲染层：前端状态钩子与用户交互

```mermaid
graph TB
subgraph "渲染进程"
UI["界面组件<br/>useInterviewReplayState 钩子"]
API["preload 桥接<br/>interviewReplayAPI"]
end
subgraph "主进程"
IPC["IPC 注册<br/>registerInterviewReplayIpc"]
STORE["存储层<br/>InterviewReplayStore"]
DB["SQLite 数据库"]
end
UI --> API
API --> IPC
IPC --> STORE
STORE --> DB
```

图表来源
- [registerInterviewReplayIpc.ts:21-84](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L21-L84)
- [interviewReplayAPI.ts:19-53](file://src/preload/interviewReplay/interviewReplayAPI.ts#L19-L53)
- [InterviewReplayStore.ts:65-249](file://src/main/interviewReplay/InterviewReplayStore.ts#L65-L249)
- [replayDbInit.ts:10-57](file://src/main/interviewReplay/replayDbInit.ts#L10-L57)

章节来源
- [registerInterviewReplayIpc.ts:1-85](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L1-L85)
- [interviewReplayAPI.ts:1-56](file://src/preload/interviewReplay/interviewReplayAPI.ts#L1-L56)
- [InterviewReplayStore.ts:1-264](file://src/main/interviewReplay/InterviewReplayStore.ts#L1-L264)
- [replayDbInit.ts:1-58](file://src/main/interviewReplay/replayDbInit.ts#L1-L58)

## 核心组件
- 存储层（InterviewReplayStore）
  - 提供会话与卡片的 CRUD 操作，内置 upsert、update、list、delete 等方法
  - 使用 better-sqlite3 进行 SQL 执行，并通过 rowToSession/rowToCard 映射到领域模型
- 查询构建器（replayQueries）
  - 动态生成 UPDATE 语句片段，支持按需字段更新与 JSON 字段序列化
- 列表查询（replayStoreListQueries）
  - 统一封装分页、排序、全文检索与标签过滤
- 规范化与解析（replayNormalize）
  - 输入默认值、标签清洗、JSON 解析与容错
- 元数据合并（replayMetadata）
  - 合并 metadata、keyPoints、explanation、reasoning 等字段
- 映射器（replayMappers）
  - 将数据库行映射为领域对象，含类型转换与可选字段处理
- IPC 与 API（registerInterviewReplayIpc、interviewReplayAPI）
  - 渲染进程通过 preload API 调用 IPC，主进程执行存储操作
- 类型与通道（types.ts、ipc.ts）
  - 统一的数据契约与 IPC 通道名

章节来源
- [InterviewReplayStore.ts:37-249](file://src/main/interviewReplay/InterviewReplayStore.ts#L37-L249)
- [replayQueries.ts:15-100](file://src/main/interviewReplay/replayQueries.ts#L15-L100)
- [replayStoreListQueries.ts:10-89](file://src/main/interviewReplay/replayStoreListQueries.ts#L10-L89)
- [replayNormalize.ts:12-117](file://src/main/interviewReplay/replayNormalize.ts#L12-L117)
- [replayMetadata.ts:5-70](file://src/main/interviewReplay/replayMetadata.ts#L5-L70)
- [replayMappers.ts:15-45](file://src/main/interviewReplay/replayMappers.ts#L15-L45)
- [registerInterviewReplayIpc.ts:21-84](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L21-L84)
- [interviewReplayAPI.ts:19-53](file://src/preload/interviewReplay/interviewReplayAPI.ts#L19-L53)
- [types.ts:3-90](file://src/shared/interview-replay/types.ts#L3-L90)
- [ipc.ts:3-12](file://src/shared/interview-replay/ipc.ts#L3-L12)

## 架构总览
下图展示从渲染层到存储层的完整调用链与数据流。

```mermaid
sequenceDiagram
participant R as "渲染进程<br/>UI/状态钩子"
participant P as "preload 桥接<br/>interviewReplayAPI"
participant M as "主进程 IPC<br/>registerInterviewReplayIpc"
participant S as "存储层<br/>InterviewReplayStore"
participant D as "SQLite 数据库"
R->>P : 调用 CRUD 方法如 upsertSession
P->>M : ipcRenderer.invoke(通道名, 参数)
M->>S : 调用对应存储方法
S->>S : 规范化/合并/构建SQL
S->>D : 执行 INSERT/UPDATE/SELECT/DELETE
D-->>S : 返回行或影响行数
S-->>M : 返回领域模型
M-->>P : 返回结果
P-->>R : 返回给 UI
```

图表来源
- [interviewReplayAPI.ts:19-53](file://src/preload/interviewReplay/interviewReplayAPI.ts#L19-L53)
- [registerInterviewReplayIpc.ts:24-83](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L24-L83)
- [InterviewReplayStore.ts:75-247](file://src/main/interviewReplay/InterviewReplayStore.ts#L75-L247)
- [replayDbInit.ts:16-49](file://src/main/interviewReplay/replayDbInit.ts#L16-L49)

## 详细组件分析

### 数据映射机制：rowToSession 与 rowToCard
- rowToSession
  - 将数据库行映射为会话模型，包含字符串化与数字化处理，空值安全
  - tags 与 metadata 通过 JSON 解析，确保返回数组与对象类型
- rowToCard
  - 将数据库行映射为卡片模型，answerText/summary 支持可选
  - 从 metadata 中读取 keyPoints、explanation、reasoning，作为可选字段暴露
  - tags 与 metadata 同样进行 JSON 解析与容错

```mermaid
flowchart TD
Start(["开始：数据库行"]) --> ToSession["rowToSession<br/>字符串/数字转换<br/>JSON解析 tags/metadata"]
Start --> ToCard["rowToCard<br/>字符串/数字转换<br/>JSON解析 tags/metadata<br/>读取 keyPoints/explanation/reasoning"]
ToSession --> OutSession["输出：InterviewSession"]
ToCard --> OutCard["输出：InterviewCard"]
```

图表来源
- [replayMappers.ts:15-45](file://src/main/interviewReplay/replayMappers.ts#L15-L45)
- [replayNormalize.ts:75-117](file://src/main/interviewReplay/replayNormalize.ts#L75-L117)
- [replayMetadata.ts:32-70](file://src/main/interviewReplay/replayMetadata.ts#L32-L70)

章节来源
- [replayMappers.ts:15-45](file://src/main/interviewReplay/replayMappers.ts#L15-L45)
- [replayNormalize.ts:75-117](file://src/main/interviewReplay/replayNormalize.ts#L75-L117)
- [replayMetadata.ts:32-70](file://src/main/interviewReplay/replayMetadata.ts#L32-L70)

### 数据规范化策略
- 列表查询默认值
  - 分页参数 page/pageSize、limit/offset、order 默认值与边界校验
  - query 自动 trim，tags 去空与去空白字符
- 会话/卡片输入规范化
  - 会话：description/interviewer/endedAt/metadata 默认值
  - 卡片：answerText/summary/keyPoints/explanation/reasoning/tags/metadata 可选
- JSON 解析与容错
  - parseJsonArray：确保返回字符串数组
  - parseJsonObject：确保返回对象或空对象
- 标签清洗
  - normalizeTags：去除空标签与空白字符，仅保留非空项

```mermaid
flowchart TD
In(["输入参数"]) --> NormalizeList["normalizeListQuery<br/>默认值/trim/tags清洗"]
In --> NormalizeCard["normalizeCardQuery<br/>默认值/trim/tags清洗"]
In --> NormalizeSession["normalizeSession<br/>默认值填充"]
In --> NormalizeCardInput["normalizeCard<br/>可选字段保留"]
NormalizeList --> OutList["输出：标准化列表查询"]
NormalizeCard --> OutCard["输出：标准化卡片查询"]
NormalizeSession --> OutSession["输出：标准化会话输入"]
NormalizeCardInput --> OutCardInput["输出：标准化卡片输入"]
```

图表来源
- [replayNormalize.ts:12-73](file://src/main/interviewReplay/replayNormalize.ts#L12-L73)
- [replayNormalize.ts:29-58](file://src/main/interviewReplay/replayNormalize.ts#L29-L58)

章节来源
- [replayNormalize.ts:12-73](file://src/main/interviewReplay/replayNormalize.ts#L12-L73)
- [replayNormalize.ts:29-58](file://src/main/interviewReplay/replayNormalize.ts#L29-L58)

### 元数据管理与标签处理
- 元数据合并
  - mergeCardMetadata：合并当前与补丁元数据，优先处理 keyPoints/explanation/reasoning 的显式覆盖
  - 仅在存在有效键时返回对象，否则返回 null
- 标签处理
  - 列表查询：使用 sqlite json_each 进行标签过滤
  - 更新时：normalizeTags 后序列化为 JSON 字符串
- 自动生成字段
  - 从 metadata 中读取 keyPoints/explanation/reasoning 作为卡片的可选字段，便于 UI 展示与检索

```mermaid
flowchart TD
Start(["当前元数据 + 补丁元数据"]) --> Merge["mergeCardMetadata<br/>合并键值对<br/>覆盖 keyPoints/explanation/reasoning"]
Merge --> HasKeys{"是否有有效键？"}
HasKeys --> |是| ReturnObj["返回合并后的对象"]
HasKeys --> |否| ReturnNull["返回 null"]
Start2(["标签数组"]) --> Clean["normalizeTags<br/>去空白/去空项"]
Clean --> Serialize["JSON 序列化后存入数据库"]
```

图表来源
- [replayMetadata.ts:5-30](file://src/main/interviewReplay/replayMetadata.ts#L5-L30)
- [replayQueries.ts:54-100](file://src/main/interviewReplay/replayQueries.ts#L54-L100)
- [replayNormalize.ts:60-73](file://src/main/interviewReplay/replayNormalize.ts#L60-L73)

章节来源
- [replayMetadata.ts:5-30](file://src/main/interviewReplay/replayMetadata.ts#L5-L30)
- [replayQueries.ts:54-100](file://src/main/interviewReplay/replayQueries.ts#L54-L100)
- [replayNormalize.ts:60-73](file://src/main/interviewReplay/replayNormalize.ts#L60-L73)

### 前端状态管理：useInterviewReplayState 钩子
- 职责
  - 维护回放页面视图状态、批量模式、选择集、待删除集合、菜单状态
  - 暴露会话查询变更、卡片查询变更、会话更新、删除确认等动作回调
  - 与运行时服务交互，驱动状态同步与副作用处理
- 关键行为
  - 会话选择、创建、导出、删除请求与确认
  - STT 文本重置与撤销、AI 状态与错误状态管理
  - 构建叠加层视图状态，整合活动卡片、待定问题与 AI 状态

```mermaid
flowchart TD
Hook["useInterviewReplayState 钩子"] --> Runtime["获取运行时服务"]
Runtime --> State["初始化本地状态<br/>批量/选择/删除/菜单"]
State --> Effects["副作用：监听服务状态变化"]
State --> Actions["绑定动作回调<br/>onSelect/onUpdate/onDelete 等"]
Actions --> RuntimeUpdate["调用运行时服务更新状态"]
Effects --> UI["驱动 UI 重新渲染"]
```

图表来源
- [useInterviewReplayState.ts:68-312](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L68-L312)

章节来源
- [useInterviewReplayState.ts:68-312](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L68-L312)

### CRUD 操作详解与示例

#### 会话 CRUD
- 列表与查询
  - 支持按标题/描述/面试官模糊匹配与标签过滤，支持升序/降序与分页
  - 使用 sqlite json_each 实现标签精确匹配
- 新增/更新（Upsert）
  - upsertSession：若 id 冲突则按指定字段更新；所有字段均序列化后写入
  - updateSession：动态构建 SET 片段，仅更新传入字段
- 删除
  - deleteSession：按 id 删除，返回是否影响行数大于 0

```mermaid
sequenceDiagram
participant UI as "UI"
participant API as "preload API"
participant IPC as "IPC 处理器"
participant Store as "InterviewReplayStore"
participant DB as "SQLite"
UI->>API : upsertSession(input)
API->>IPC : invoke("upsertSession", input)
IPC->>Store : upsertSession(input)
Store->>Store : normalizeSession + JSON序列化
Store->>DB : INSERT ... ON CONFLICT DO UPDATE
DB-->>Store : 影响行数
Store-->>IPC : 返回会话模型
IPC-->>API : 返回结果
API-->>UI : 完成
```

图表来源
- [interviewReplayAPI.ts:24-31](file://src/preload/interviewReplay/interviewReplayAPI.ts#L24-L31)
- [registerInterviewReplayIpc.ts:38-49](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L38-L49)
- [InterviewReplayStore.ts:88-125](file://src/main/interviewReplay/InterviewReplayStore.ts#L88-L125)
- [replayNormalize.ts:29-41](file://src/main/interviewReplay/replayNormalize.ts#L29-L41)

章节来源
- [InterviewReplayStore.ts:75-147](file://src/main/interviewReplay/InterviewReplayStore.ts#L75-L147)
- [replayStoreListQueries.ts:10-53](file://src/main/interviewReplay/replayStoreListQueries.ts#L10-L53)
- [replayQueries.ts:15-52](file://src/main/interviewReplay/replayQueries.ts#L15-L52)

#### 卡片 CRUD
- 列表与查询
  - 按 interviewId 过滤，支持按问题/答案/摘要模糊匹配与标签过滤
  - 支持分页与 createdAt 升序排序
- 新增/更新（Upsert）
  - upsertCard：cardId 冲突时更新其余字段；metadata 通过 mergeCardMetadata 合并
  - updateCard：先读取现有记录，再按需构建更新片段，支持 keyPoints/explanation/reasoning 与 metadata 的组合更新
- 删除
  - 通过外键约束（CASCADE）删除会话时级联删除卡片

```mermaid
sequenceDiagram
participant UI as "UI"
participant API as "preload API"
participant IPC as "IPC 处理器"
participant Store as "InterviewReplayStore"
participant DB as "SQLite"
UI->>API : updateCard(interviewId, cardId, patch)
API->>IPC : invoke("updateCard", interviewId, cardId, patch)
IPC->>Store : updateCard(interviewId, cardId, patch)
Store->>Store : getCard + buildCardUpdate + mergeCardMetadata
Store->>DB : UPDATE Cards SET ... WHERE interviewId = ? AND cardId = ?
DB-->>Store : 影响行数
Store-->>IPC : 返回最新卡片
IPC-->>API : 返回结果
API-->>UI : 完成
```

图表来源
- [interviewReplayAPI.ts:42-52](file://src/preload/interviewReplay/interviewReplayAPI.ts#L42-L52)
- [registerInterviewReplayIpc.ts:73-83](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L73-L83)
- [InterviewReplayStore.ts:203-224](file://src/main/interviewReplay/InterviewReplayStore.ts#L203-L224)
- [replayQueries.ts:54-100](file://src/main/interviewReplay/replayQueries.ts#L54-L100)
- [replayMetadata.ts:5-30](file://src/main/interviewReplay/replayMetadata.ts#L5-L30)

章节来源
- [InterviewReplayStore.ts:149-237](file://src/main/interviewReplay/InterviewReplayStore.ts#L149-L237)
- [replayStoreListQueries.ts:55-89](file://src/main/interviewReplay/replayStoreListQueries.ts#L55-L89)
- [replayQueries.ts:54-100](file://src/main/interviewReplay/replayQueries.ts#L54-L100)
- [replayMetadata.ts:5-30](file://src/main/interviewReplay/replayMetadata.ts#L5-L30)

### API 接口规范
- IPC 通道名
  - listSessions/getSession/upsertSession/updateSession/deleteSession
  - listCards/upsertCard/updateCard
- 请求与响应
  - 会话：CreateInput/Update 与 ListQuery
  - 卡片：CreateInput/Update 与 CardQuery
- 错误处理策略
  - 初始化失败记录日志并抛出异常
  - 查询/更新失败由上层捕获并反馈至 UI
  - JSON 解析失败时采用默认值，避免中断

章节来源
- [ipc.ts:3-12](file://src/shared/interview-replay/ipc.ts#L3-L12)
- [types.ts:30-90](file://src/shared/interview-replay/types.ts#L30-L90)
- [registerInterviewReplayIpc.ts:21-84](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L21-L84)
- [replayDbInit.ts:14-56](file://src/main/interviewReplay/replayDbInit.ts#L14-L56)
- [replayNormalize.ts:75-117](file://src/main/interviewReplay/replayNormalize.ts#L75-L117)

## 依赖关系分析
- 存储层依赖
  - 初始化：replayDbInit 创建表与索引，启用外键约束
  - 查询：replayStoreListQueries 统一执行列表查询
  - 更新：replayQueries 动态构建 SQL 片段
  - 映射：replayMappers 将行映射为领域模型
  - 规范化：replayNormalize 与 replayMetadata 提供输入与元数据处理
- IPC 依赖
  - registerInterviewReplayIpc 注册处理器，转发到存储层
  - preload 桥接 interviewReplayAPI 以 invoke 方式调用
- 类型契约
  - shared/interview-replay/types.ts 定义输入/输出与查询参数
  - shared/interview-replay/ipc.ts 定义通道名常量

```mermaid
graph LR
Types["types.ts"] --> API["interviewReplayAPI.ts"]
IPC["registerInterviewReplayIpc.ts"] --> Store["InterviewReplayStore.ts"]
Store --> Init["replayDbInit.ts"]
Store --> ListQ["replayStoreListQueries.ts"]
Store --> BuildQ["replayQueries.ts"]
Store --> Map["replayMappers.ts"]
Store --> Norm["replayNormalize.ts"]
Store --> Meta["replayMetadata.ts"]
API --> IPC
```

图表来源
- [types.ts:3-90](file://src/shared/interview-replay/types.ts#L3-L90)
- [interviewReplayAPI.ts:19-53](file://src/preload/interviewReplay/interviewReplayAPI.ts#L19-L53)
- [registerInterviewReplayIpc.ts:21-84](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L21-L84)
- [InterviewReplayStore.ts:65-249](file://src/main/interviewReplay/InterviewReplayStore.ts#L65-L249)
- [replayDbInit.ts:10-57](file://src/main/interviewReplay/replayDbInit.ts#L10-L57)
- [replayStoreListQueries.ts:10-89](file://src/main/interviewReplay/replayStoreListQueries.ts#L10-L89)
- [replayQueries.ts:15-100](file://src/main/interviewReplay/replayQueries.ts#L15-L100)
- [replayMappers.ts:15-45](file://src/main/interviewReplay/replayMappers.ts#L15-L45)
- [replayNormalize.ts:12-117](file://src/main/interviewReplay/replayNormalize.ts#L12-L117)
- [replayMetadata.ts:5-70](file://src/main/interviewReplay/replayMetadata.ts#L5-L70)

章节来源
- [types.ts:3-90](file://src/shared/interview-replay/types.ts#L3-L90)
- [ipc.ts:3-12](file://src/shared/interview-replay/ipc.ts#L3-L12)
- [registerInterviewReplayIpc.ts:21-84](file://src/main/interviewReplay/registerInterviewReplayIpc.ts#L21-L84)
- [InterviewReplayStore.ts:65-249](file://src/main/interviewReplay/InterviewReplayStore.ts#L65-L249)

## 性能考量
- 索引策略
  - 会话：startedAt 单列索引，支持时间排序与范围查询
  - 卡片：interviewId 与 createdAt 索引，支持按会话分页与时间排序
- 查询优化
  - 列表查询使用 LIKE 与 json_each 结合，避免全表扫描
  - 分页使用 LIMIT/OFFSET，结合排序字段索引
- 序列化与反序列化
  - tags/metadata 以 JSON 字符串存储，减少多余列，但需注意解析开销
- 并发与事务
  - 当前实现未显式开启事务，建议在批量写入场景中考虑事务包裹以提升一致性与性能

## 故障排查指南
- 初始化失败
  - 现象：数据库初始化抛错并记录日志
  - 排查：检查数据库路径权限、磁盘空间、SQLite 版本兼容性
- JSON 解析异常
  - 现象：tags/metadata 字段为空或默认值
  - 排查：确认写入时 JSON 序列化正确，读取时 parseJsonArray/parseJsonObject 容错逻辑生效
- 更新无效
  - 现象：updateSession/updateCard 无变化
  - 排查：确认传入 patch 包含非空字段；buildSessionUpdate/buildCardUpdate 在无字段时返回 null
- 删除不生效
  - 现象：deleteSession 返回 false
  - 排查：确认 id 存在；检查外键约束与 CASCADE 删除是否生效
- 测试验证
  - 单元测试覆盖了 upsert/list/update/delete 的基本流程，可参考断言与调用顺序定位问题

章节来源
- [replayDbInit.ts:14-56](file://src/main/interviewReplay/replayDbInit.ts#L14-L56)
- [replayNormalize.ts:75-117](file://src/main/interviewReplay/replayNormalize.ts#L75-L117)
- [InterviewReplayStore.test.ts:18-107](file://src/main/interviewReplay/__test__/InterviewReplayStore.test.ts#L18-L107)
- [interviewReplayAPI.test.ts:16-85](file://src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts#L16-L85)

## 结论
面试回放系统的 CRUD 能力通过清晰的分层设计与严格的规范化流程，实现了可靠的数据持久化与灵活的查询能力。rowToSession/rowToCard 的映射、metadata 合并与标签处理共同保障了数据的一致性与可检索性。IPC 与 preload API 提供稳定的跨进程通信，前端 useInterviewReplayState 钩子负责状态同步与副作用管理。建议在高并发写入场景引入事务封装，并持续完善错误监控与日志追踪以提升稳定性。

## 附录
- 数据模型 ER 图

```mermaid
erDiagram
INTERVIEW_SESSIONS {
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
INTERVIEW_SESSIONS ||--o{ CARDS : "拥有"
```

图表来源
- [replayDbInit.ts:17-39](file://src/main/interviewReplay/replayDbInit.ts#L17-L39)