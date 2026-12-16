# 回放UI组件

<cite>
**本文引用的文件**
- [InterviewReplayList.tsx](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx)
- [InterviewReplayListItem.tsx](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx)
- [InterviewReplayListFilters.tsx](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListFilters.tsx)
- [InterviewReplayListHeader.tsx](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListHeader.tsx)
- [InterviewReplayDetail.tsx](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx)
- [InterviewReplayEmptyState.tsx](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayEmptyState.tsx)
- [InterviewReplayMetaEditor.tsx](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx)
- [InterviewReplayTypes.ts](file://src/renderer/application/types/InterviewReplayTypes.ts)
- [types.ts](file://src/shared/interview-replay/types.ts)
- [useInterviewReplayState.ts](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts)
- [useInterviewReplayCards.ts](file://src/renderer/features/replay/ui/InterviewReplay/core/useInterviewReplayCards.ts)
- [InterviewReplayStore.ts](file://src/main/interviewReplay/InterviewReplayStore.ts)
- [interviewReplayAPI.ts](file://src/preload/interviewReplay/interviewReplayAPI.ts)
- [InterviewReplayFacade.ts](file://src/renderer/facade/domain/InterviewReplayFacade.ts)
- [PreloadInterviewReplayFacade.ts](file://src/renderer/facade/preload/PreloadInterviewReplayFacade.ts)
- [registerInterviewReplayIpc.ts](file://src/main/interviewReplay/registerInterviewReplayIpc.ts)
- [InterviewReplayOverlaySection.tsx](file://src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx)
- [PendingQuestionPanel.tsx](file://src/renderer/features/interview/ui/PendingQuestionPanel.tsx)
- [InterviewReplayCardSearch.tsx](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayCardSearch.tsx)
- [InterviewReplayDetail.stories.tsx](file://src/renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayDetail.stories.tsx)
- [InterviewReplayList.stories.tsx](file://src/renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayList.stories.tsx)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件聚焦于回放UI子系统中的核心组件：InterviewReplayList、InterviewReplayDetail、InterviewReplayListItem及其配套列表头部、筛选与空态组件。文档从组件职责、props接口、状态管理、事件处理、组件间通信与数据流、样式系统与主题、可访问性、性能优化与错误处理等方面进行系统化说明，并提供使用示例、属性配置与扩展建议。

## 项目结构
回放UI位于渲染进程的features/replay与features/interview两个路径下，分别承载“列表/详情”与“面试回放细节”的界面逻辑；同时通过hooks/useInterviewReplayState集中管理视图状态与副作用；共享类型定义位于shared与renderer/application/types中；IPC侧由main与preload层提供持久化与API桥接。

```mermaid
graph TB
subgraph "渲染进程"
RL["InterviewReplayList<br/>列表容器"]
RLI["InterviewReplayListItem<br/>单条目"]
RLF["InterviewReplayListFilters<br/>筛选/批量"]
RLH["InterviewReplayListHeader<br/>头部控制"]
RRD["InterviewReplayDetail<br/>详情面板"]
REM["InterviewReplayMetaEditor<br/>元数据编辑"]
RES["InterviewReplayEmptyState<br/>空态"]
RP["PendingQuestionPanel<br/>待定问题面板"]
ROS["InterviewReplayOverlaySection<br/>覆盖层区域"]
CRS["InterviewReplayCardSearch<br/>卡片搜索"]
end
subgraph "状态与运行时"
HOOK["useInterviewReplayState<br/>状态钩子"]
CARDS["useInterviewReplayCards<br/>卡片导航"]
TYPES["InterviewReplayTypes<br/>视图状态类型"]
SHARED["shared/interview-replay/types<br/>会话/卡片类型"]
end
subgraph "IPC与服务"
FACADE["InterviewReplayFacade<br/>领域门面"]
PFACADE["PreloadInterviewReplayFacade<br/>预加载门面"]
STORE["InterviewReplayStore<br/>主进程存储"]
API["interviewReplayAPI<br/>预加载API"]
IPC["registerInterviewReplayIpc<br/>IPC注册"]
end
RL --> RLI
RL --> RLF
RL --> RLH
RRD --> REM
RRD --> CRS
RRD --> ROS
RRD --> RP
RRD --> RES
HOOK --> RL
HOOK --> RRD
HOOK --> CARDS
HOOK --> TYPES
HOOK --> SHARED
FACADE --> PFACADE
PFACADE --> API
API --> STORE
STORE --> IPC
```

图表来源
- [InterviewReplayList.tsx:1-209](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L1-L209)
- [InterviewReplayListItem.tsx:1-170](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx#L1-L170)
- [InterviewReplayListFilters.tsx:1-149](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListFilters.tsx#L1-L149)
- [InterviewReplayListHeader.tsx:1-166](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListHeader.tsx#L1-L166)
- [InterviewReplayDetail.tsx:1-352](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L1-L352)
- [InterviewReplayMetaEditor.tsx:1-378](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx#L1-L378)
- [InterviewReplayEmptyState.tsx:1-31](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayEmptyState.tsx#L1-L31)
- [useInterviewReplayState.ts:1-313](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L1-L313)
- [useInterviewReplayCards.ts:1-64](file://src/renderer/features/replay/ui/InterviewReplay/core/useInterviewReplayCards.ts#L1-L64)
- [InterviewReplayTypes.ts:1-21](file://src/renderer/application/types/InterviewReplayTypes.ts#L1-L21)
- [types.ts:1-90](file://src/shared/interview-replay/types.ts#L1-L90)
- [InterviewReplayStore.ts](file://src/main/interviewReplay/InterviewReplayStore.ts)
- [interviewReplayAPI.ts](file://src/preload/interviewReplay/interviewReplayAPI.ts)
- [InterviewReplayFacade.ts](file://src/renderer/facade/domain/InterviewReplayFacade.ts)
- [PreloadInterviewReplayFacade.ts](file://src/renderer/facade/preload/PreloadInterviewReplayFacade.ts)
- [registerInterviewReplayIpc.ts](file://src/main/interviewReplay/registerInterviewReplayIpc.ts)

章节来源
- [InterviewReplayList.tsx:1-209](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L1-L209)
- [InterviewReplayDetail.tsx:1-352](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L1-L352)
- [useInterviewReplayState.ts:1-313](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L1-L313)

## 核心组件
- InterviewReplayList：负责展示会话列表、搜索与批量操作、折叠展开、导航项与更新徽标等。
- InterviewReplayListItem：单条会话项，支持选中/激活态、菜单确认删除、批量选择切换等。
- InterviewReplayDetail：详情面板，包含元数据编辑、卡片搜索、覆盖层区域、待定问题面板与空态占位。
- 配套组件：列表头部、筛选器、空态组件等。

章节来源
- [InterviewReplayList.tsx:10-41](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L10-L41)
- [InterviewReplayListItem.tsx:8-25](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx#L8-L25)
- [InterviewReplayDetail.tsx:29-58](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L29-L58)

## 架构总览
回放UI采用“容器组件 + 展示组件 + 钩子状态管理 + 类型约束 + IPC桥接”的分层设计：
- 容器组件（如InterviewReplayList、InterviewReplayDetail）负责布局与组合子组件。
- 展示组件（如InterviewReplayListItem、InterviewReplayListFilters）专注UI与交互。
- 钩子useInterviewReplayState统一管理回放视图状态、副作用、动作派发与AI状态。
- 类型系统在shared与renderer/application/types中定义会话/卡片与视图状态。
- IPC层通过facade与API桥接主进程存储，确保数据持久化与跨进程通信。

```mermaid
sequenceDiagram
participant 用户 as "用户"
participant 列表 as "InterviewReplayList"
participant 子项 as "InterviewReplayListItem"
participant 钩子 as "useInterviewReplayState"
participant 运行时 as "回放运行时"
participant 门面 as "InterviewReplayFacade"
participant 预加载 as "PreloadInterviewReplayFacade"
participant API as "interviewReplayAPI"
participant 主进程 as "InterviewReplayStore"
用户->>列表 : 选择/搜索/批量操作
列表->>子项 : 渲染会话项并传递回调
子项-->>列表 : onSelect/onToggle/onOpenMenu/onRequestDelete
列表-->>钩子 : onSessionQueryChange/onSelectSession...
钩子->>运行时 : 更新视图状态/查询/选择会话
运行时->>门面 : 调用领域服务
门面->>预加载 : 通过预加载门面
预加载->>API : IPC调用
API->>主进程 : 写入/读取会话数据
主进程-->>API : 返回结果
API-->>预加载 : 返回结果
预加载-->>门面 : 返回结果
门面-->>运行时 : 返回结果
运行时-->>钩子 : 更新视图状态
钩子-->>列表 : 重新渲染
```

图表来源
- [useInterviewReplayState.ts:68-313](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L68-L313)
- [InterviewReplayStore.ts](file://src/main/interviewReplay/InterviewReplayStore.ts)
- [interviewReplayAPI.ts](file://src/preload/interviewReplay/interviewReplayAPI.ts)
- [InterviewReplayFacade.ts](file://src/renderer/facade/domain/InterviewReplayFacade.ts)
- [PreloadInterviewReplayFacade.ts](file://src/renderer/facade/preload/PreloadInterviewReplayFacade.ts)
- [registerInterviewReplayIpc.ts](file://src/main/interviewReplay/registerInterviewReplayIpc.ts)

## 组件详解

### InterviewReplayList
- 职责
  - 列表容器：渲染头部、筛选器、会话列表、空态提示。
  - 折叠/展开：根据isCollapsed决定是否显示筛选与列表。
  - 批量模式：支持全选、清空、请求删除、确认删除与取消删除。
  - 导航与更新徽标：支持多导航项与更新徽标点击。
- Props接口要点
  - sessions：会话数组
  - selectedSessionId：当前选中会话ID
  - query：会话搜索关键词
  - isCollapsed/isBulkMode/pendingDeleteIds/openMenuSessionId：状态标志
  - 各类回调：onSelectSession、onQueryChange、onCollapse/onExpand、onCreateSession、onNavSelect、onToggleBulkMode、onToggleSessionSelection、onSelectAllSessions、onClearSelection、onOpenMenu/onCloseMenu、onRequestDelete/onConfirmDelete/onCancelDelete
- 数据流
  - 外部输入：sessions、selectedSessionId、query等
  - 内部状态：isBulkMode、selectedSessionIds、pendingDeleteIds、openMenuSessionId
  - 输出：向子组件传递props与事件回调
- 交互与可访问性
  - 使用aria-label与title提升按钮可访问性
  - 批量确认删除时提供明确的确认文案
- 性能与样式
  - 列表滚动区域使用overflow-y-auto，折叠时隐藏列表
  - 使用UI表面样式类统一背景、边框与阴影

章节来源
- [InterviewReplayList.tsx:10-41](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L10-L41)
- [InterviewReplayList.tsx:75-209](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L75-L209)
- [InterviewReplayListHeader.tsx:11-30](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListHeader.tsx#L11-L30)
- [InterviewReplayListFilters.tsx:6-26](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListFilters.tsx#L6-L26)

### InterviewReplayListItem
- 职责
  - 单条会话项渲染：标题、时间、激活态指示、批量选择图标。
  - 删除菜单：非批量模式下悬停显示删除按钮；进入确认模式后显示确认/取消按钮。
  - 交互：点击进入批量选择或直接选中会话。
- Props接口要点
  - session、isActive、isSelected、isBulkMode、isMenuOpen、isSingleConfirm
  - deleteLabel、confirmApproveLabel、cancelLabel
  - onSelectSession、onToggleSessionSelection、onOpenMenu、onCloseMenu、onRequestDelete、onConfirmDelete、onCancelDelete
- 交互与可访问性
  - 悬停显隐删除按钮，使用aria-label与title增强可访问性
  - 批量模式下使用复选图标表示选中状态
- 性能与样式
  - 条目高度固定，使用渐变与hover态提升视觉反馈
  - 激活态使用强调色竖条作为指示

章节来源
- [InterviewReplayListItem.tsx:8-25](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx#L8-L25)
- [InterviewReplayListItem.tsx:27-170](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx#L27-L170)

### InterviewReplayDetail
- 职责
  - 详情面板：元数据编辑、卡片搜索、覆盖层区域、待定问题面板。
  - 空态处理：当无会话且不显示覆盖层时呈现空态。
  - STT集成：接收待定STT状态与音频级别，提供提交窗口、预览、调试精炼、撤销等操作。
- Props接口要点
  - session：当前会话
  - overlayViewState：覆盖层视图状态
  - isAlwaysOnTop：覆盖层置顶
  - showOverlayWhenEmpty：无会话时是否显示覆盖层
  - pendingStt*：STT状态与窗口参数
  - sttProviderId：STT提供方ID
  - cardQuery/onCardQueryChange：卡片搜索关键词与变更回调
  - onOverlayAction/onRuntimeAction：动作派发
  - onTogglePendingStt/onExportSession/onResetTranscript/onUndoSttAppend/onUpdateSession/onUpdateSessionById/onExtractionTelemetryGroupChange
- 数据流
  - 通过useInterviewReplayState获取overlayViewState与动作执行器
  - 通过useInterviewContextSessionController管理面试上下文数据
  - 将STT状态映射到PendingQuestionPanel
- 可访问性
  - 输入框使用sr-only标签与对应aria-label
  - 按钮均提供aria-label与title
- 性能与样式
  - 使用backdrop-blur与surface样式类统一视觉风格
  - 滚动区域使用flex-1与overflow-y-auto

章节来源
- [InterviewReplayDetail.tsx:29-58](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L29-L58)
- [InterviewReplayDetail.tsx:98-352](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L98-L352)

### 配套组件
- InterviewReplayListHeader：渲染折叠/展开、新建会话、批量模式切换、导航项与更新徽标。
- InterviewReplayListFilters：渲染搜索框与批量操作按钮、确认删除面板。
- InterviewReplayEmptyState：空态占位，提示选择会话。
- InterviewReplayMetaEditor：元数据编辑（标题、描述、面试官、标签），或在启用面试上下文时渲染上下文面板。
- InterviewReplayCardSearch：卡片搜索输入框。
- PendingQuestionPanel：待定问题面板，支持输入、获取答案、提交窗口、预览、调试精炼、覆盖/合并、清除、撤销与重置转录。

章节来源
- [InterviewReplayListHeader.tsx:11-30](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListHeader.tsx#L11-L30)
- [InterviewReplayListFilters.tsx:6-26](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListFilters.tsx#L6-L26)
- [InterviewReplayEmptyState.tsx:4-7](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayEmptyState.tsx#L4-L7)
- [InterviewReplayMetaEditor.tsx:32-87](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx#L32-L87)
- [InterviewReplayCardSearch.tsx](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayCardSearch.tsx)
- [PendingQuestionPanel.tsx](file://src/renderer/features/interview/ui/PendingQuestionPanel.tsx)

## 依赖关系分析
- 组件内聚与耦合
  - InterviewReplayList与子组件（Header/Filters/Item）高内聚，通过props与回调解耦。
  - InterviewReplayDetail聚合多个子组件，通过useInterviewReplayState集中调度。
- 外部依赖
  - 类型：shared/interview-replay/types与renderer/application/types/InterviewReplayTypes。
  - 状态：useInterviewReplayState提供动作、状态与副作用。
  - IPC：通过facade与API桥接到主进程存储。
- 循环依赖
  - 未见直接循环依赖；IPC层通过facade与API形成清晰的单向依赖链。

```mermaid
classDiagram
class InterviewReplayList {
+props : sessions, selectedSessionId, query, isCollapsed, isBulkMode, ...
+render()
}
class InterviewReplayListItem {
+props : session, isActive, isSelected, isBulkMode, ...
+render()
}
class InterviewReplayDetail {
+props : session, overlayViewState, isAlwaysOnTop, ...
+render()
}
class useInterviewReplayState {
+viewState
+overlayViewState
+actions
}
class InterviewReplayMetaEditor
class InterviewReplayCardSearch
class PendingQuestionPanel
InterviewReplayList --> InterviewReplayListItem : "组合"
InterviewReplayDetail --> InterviewReplayMetaEditor : "组合"
InterviewReplayDetail --> InterviewReplayCardSearch : "组合"
InterviewReplayDetail --> PendingQuestionPanel : "组合"
useInterviewReplayState --> InterviewReplayList : "提供状态/动作"
useInterviewReplayState --> InterviewReplayDetail : "提供状态/动作"
```

图表来源
- [InterviewReplayList.tsx:75-209](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L75-L209)
- [InterviewReplayListItem.tsx:27-170](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx#L27-L170)
- [InterviewReplayDetail.tsx:98-352](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L98-L352)
- [useInterviewReplayState.ts:37-66](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L37-L66)

章节来源
- [useInterviewReplayState.ts:1-313](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L1-L313)
- [InterviewReplayTypes.ts:1-21](file://src/renderer/application/types/InterviewReplayTypes.ts#L1-L21)
- [types.ts:1-90](file://src/shared/interview-replay/types.ts#L1-L90)

## 性能考量
- 列表渲染
  - 使用map渲染会话列表，避免不必要的重渲染；通过selectedSessionId、selectedSessionIds、pendingDeleteIds等状态驱动条件渲染。
  - 列表滚动区域使用overflow-y-auto，配合折叠状态动态显示/隐藏，减少DOM节点数量。
- 状态与计算
  - useInterviewReplayCards对activeCardIndex进行边界保护与memo化，避免无效重算。
  - useInterviewReplayState中overlayViewState通过useMemo稳定引用，降低下游依赖组件重渲染频率。
- IPC与异步
  - 动作通过useInterviewReplayState集中派发，避免在渲染阶段直接调用昂贵的IPC。
- 可访问性与体验
  - 提供aria-label与title，确保键盘与屏幕阅读器可用。
  - 批量删除采用二次确认，避免误操作带来的重渲染成本。

[本节为通用性能指导，无需特定文件引用]

## 故障排查指南
- 无会话时显示异常
  - 检查showOverlayWhenEmpty与session是否存在；确认空态组件渲染路径。
- 删除操作无效
  - 确认onRequestDelete/onConfirmDelete/onCancelDelete回调链路是否正确传递至useInterviewReplayState。
  - 检查pendingDeleteIds与openMenuSessionId状态是否同步更新。
- STT相关问题
  - 确认pendingSttState、sttCommitInFlight、sttCommitFailed等状态映射正确。
  - 检查onOverlayAction/onRuntimeAction是否按预期派发动作。
- IPC读写失败
  - 检查PreloadInterviewReplayFacade与interviewReplayAPI的调用链路。
  - 确认registerInterviewReplayIpc已正确注册并监听相应通道。

章节来源
- [InterviewReplayDetail.tsx:235-242](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L235-L242)
- [useInterviewReplayState.ts:219-243](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L219-L243)
- [InterviewReplayStore.ts](file://src/main/interviewReplay/InterviewReplayStore.ts)
- [interviewReplayAPI.ts](file://src/preload/interviewReplay/interviewReplayAPI.ts)
- [registerInterviewReplayIpc.ts](file://src/main/interviewReplay/registerInterviewReplayIpc.ts)

## 结论
回放UI组件以清晰的容器-展示分离、稳定的类型约束与统一的状态钩子为核心，结合IPC桥接实现数据持久化与跨进程通信。通过批量操作、确认删除、STT集成与上下文面板等特性，满足面试回放场景下的复杂交互需求。建议在扩展新功能时遵循现有模式：容器组件负责布局与组合，展示组件专注UI与可访问性，状态钩子集中处理副作用与动作，类型系统贯穿始终以保证一致性。

[本节为总结，无需特定文件引用]

## 附录

### 组件使用示例与属性配置
- InterviewReplayList
  - 关键属性：sessions、selectedSessionId、query、isCollapsed、isBulkMode、selectedSessionIds、pendingDeleteIds、openMenuSessionId、navItems、updateBadge
  - 关键回调：onSelectSession、onQueryChange、onCollapse、onExpand、onCreateSession、onNavSelect、onToggleBulkMode、onToggleSessionSelection、onSelectAllSessions、onClearSelection、onOpenMenu、onCloseMenu、onRequestDelete、onConfirmDelete、onCancelDelete
- InterviewReplayListItem
  - 关键属性：session、isActive、isSelected、isBulkMode、isMenuOpen、isSingleConfirm、deleteLabel、confirmApproveLabel、cancelLabel
  - 关键回调：onSelectSession、onToggleSessionSelection、onOpenMenu、onCloseMenu、onRequestDelete、onConfirmDelete、onCancelDelete
- InterviewReplayDetail
  - 关键属性：session、overlayViewState、isAlwaysOnTop、showOverlayWhenEmpty、pendingStt*、sttProviderId、cardQuery、onCardQueryChange
  - 关键回调：onOverlayAction、onRuntimeAction、onTogglePendingStt、onExportSession、onResetTranscript、onUndoSttAppend、onUpdateSession、onUpdateSessionById、onExtractionTelemetryGroupChange
- 配套组件
  - Header/Filters/EmptyState/MetaEditor/CardSearch/PendingQuestionPanel：按需传入对应文案与回调

章节来源
- [InterviewReplayList.tsx:10-41](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L10-L41)
- [InterviewReplayListItem.tsx:8-25](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx#L8-L25)
- [InterviewReplayDetail.tsx:29-58](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L29-L58)

### 自定义扩展方法
- 新增列表行为
  - 在InterviewReplayList中添加新的导航项或徽标，通过navItems与updateBadge扩展。
- 新增详情面板功能
  - 在InterviewReplayDetail中引入新的子组件（如新的面板或工具栏），并通过onOverlayAction/onRuntimeAction与运行时交互。
- 扩展批量操作
  - 在useInterviewReplayState中增加新的批量动作与状态管理逻辑，并在InterviewReplayListFilters中添加对应按钮与文案。
- STT集成扩展
  - 在InterviewReplayDetail中扩展PendingQuestionPanel的输入与动作，确保onOverlayAction/onRuntimeAction正确派发。

章节来源
- [InterviewReplayList.tsx:120-158](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L120-L158)
- [InterviewReplayDetail.tsx:320-348](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L320-L348)
- [useInterviewReplayState.ts:177-243](file://src/renderer/features/replay/hooks/useInterviewReplayState.ts#L177-L243)

### 可访问性支持
- 所有按钮均提供aria-label与title，确保键盘与屏幕阅读器可用。
- 列表项与输入框使用sr-only标签与对应label，提升语义化。
- 批量删除采用二次确认，避免误操作。

章节来源
- [InterviewReplayListHeader.tsx:61-94](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListHeader.tsx#L61-L94)
- [InterviewReplayListItem.tsx:109-156](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx#L109-L156)
- [InterviewReplayMetaEditor.tsx:192-206](file://src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx#L192-L206)

### 样式系统与主题定制
- 统一使用UI表面样式类（如UI_SURFACE.*）控制背景、边框、阴影与文本颜色。
- 支持折叠状态与hover态的视觉反馈，确保在不同主题下保持一致的对比度与可读性。
- 通过CSS变量与tailwind类名组合实现主题定制与响应式布局。

章节来源
- [InterviewReplayList.tsx:110-118](file://src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx#L110-L118)
- [InterviewReplayListItem.tsx:52-62](file://src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx#L52-L62)
- [InterviewReplayDetail.tsx:244-252](file://src/renderer/features/interview/ui/InterviewReplayDetail.tsx#L244-L252)

### 数据模型与类型
- 会话与卡片类型：InterviewSession、InterviewCard、InterviewListQuery、InterviewCardQuery、InterviewSessionUpdate、InterviewCardUpdate
- 视图状态：InterviewReplayViewState、ReplayLoadStatus

章节来源
- [types.ts:5-28](file://src/shared/interview-replay/types.ts#L5-L28)
- [types.ts:30-43](file://src/shared/interview-replay/types.ts#L30-L43)
- [types.ts:45-61](file://src/shared/interview-replay/types.ts#L45-L61)
- [types.ts:63-89](file://src/shared/interview-replay/types.ts#L63-L89)
- [InterviewReplayTypes.ts:10-20](file://src/renderer/application/types/InterviewReplayTypes.ts#L10-L20)

### 测试与故事书
- Storybook故事：包含InterviewReplayDetail与InterviewReplayList的故事，便于可视化验证与探索式开发。
- 单元测试：覆盖行为、布局、状态隔离与错误处理等场景。

章节来源
- [InterviewReplayDetail.stories.tsx](file://src/renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayDetail.stories.tsx)
- [InterviewReplayList.stories.tsx](file://src/renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayList.stories.tsx)