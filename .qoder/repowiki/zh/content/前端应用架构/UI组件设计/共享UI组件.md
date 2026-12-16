# 共享UI组件

<cite>
**本文引用的文件**
- [HeaderBar.tsx](file://src/renderer/shared/ui/HeaderBar/HeaderBar.tsx)
- [Modal.tsx](file://src/renderer/shared/ui/Modal/Modal.tsx)
- [StatusBar.tsx](file://src/renderer/shared/ui/StatusBar/StatusBar.tsx)
- [statusBarMessages.ts](file://src/renderer/shared/ui/StatusBar/statusBarMessages.ts)
- [statusBarViewModel.ts](file://src/renderer/shared/ui/StatusBar/statusBarViewModel.ts)
- [NotificationHost.tsx](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx)
- [NotificationList.tsx](file://src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx)
- [useNotificationActions.ts](file://src/renderer/shared/ui/NotificationHost/notificationHost/useNotificationActions.ts)
- [UIControlPanel.tsx](file://src/renderer/shared/ui/UIControlPanel/UIControlPanel.tsx)
- [ProviderKeyInputList.tsx](file://src/renderer/shared/ui/ProviderKeyInputList/ProviderKeyInputList.tsx)
- [surfaceStyles.ts](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts)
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
本文件为 AI 面试官项目的共享 UI 组件技术文档，聚焦以下核心组件的设计理念与实现细节：
- HeaderBar 头部导航栏
- Modal 模态框
- StatusBar 状态栏
- NotificationHost 通知系统
- UIControlPanel 控制面板
- ProviderKeyInputList 密钥输入列表

文档将从 props 接口、事件处理机制、样式定制、可访问性支持、组件协作与状态管理、生命周期处理等方面进行深入剖析，并提供使用示例、最佳实践、常见问题解决方案、测试策略与性能优化建议。

## 项目结构
共享 UI 组件位于渲染进程的共享层，采用按功能域分组的目录组织方式，便于复用与维护。各组件均以独立文件夹形式提供 stories、测试与实现，形成“组件即包”的结构。

```mermaid
graph TB
subgraph "渲染进程共享UI"
HB["HeaderBar<br/>头部导航栏"]
MD["Modal<br/>模态框"]
SB["StatusBar<br/>状态栏"]
NH["NotificationHost<br/>通知系统"]
UICP["UIControlPanel<br/>控制面板"]
PKI["ProviderKeyInputList<br/>密钥输入列表"]
end
subgraph "通知系统子模块"
NL["NotificationList<br/>通知列表"]
NACT["useNotificationActions<br/>动作适配器"]
end
subgraph "状态栏子模块"
SBMSG["statusBarMessages<br/>文案与标签映射"]
SBVM["statusBarViewModel<br/>状态视图模型"]
end
subgraph "样式与主题"
SURF["surfaceStyles<br/>暗色层级样式类"]
end
NH --> NL
NH --> NACT
SB --> SBMSG
SB --> SBVM
HB --> SURF
MD --> SURF
UICP --> SURF
PKI --> SURF
```

图表来源
- [HeaderBar.tsx:1-72](file://src/renderer/shared/ui/HeaderBar/HeaderBar.tsx#L1-L72)
- [Modal.tsx:1-92](file://src/renderer/shared/ui/Modal/Modal.tsx#L1-L92)
- [StatusBar.tsx:1-130](file://src/renderer/shared/ui/StatusBar/StatusBar.tsx#L1-L130)
- [NotificationHost.tsx:1-132](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L1-L132)
- [NotificationList.tsx:1-199](file://src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx#L1-L199)
- [useNotificationActions.ts:1-42](file://src/renderer/shared/ui/NotificationHost/notificationHost/useNotificationActions.ts#L1-L42)
- [statusBarMessages.ts:1-67](file://src/renderer/shared/ui/StatusBar/statusBarMessages.ts#L1-L67)
- [statusBarViewModel.ts:1-159](file://src/renderer/shared/ui/StatusBar/statusBarViewModel.ts#L1-L159)
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)

章节来源
- [HeaderBar.tsx:1-72](file://src/renderer/shared/ui/HeaderBar/HeaderBar.tsx#L1-L72)
- [Modal.tsx:1-92](file://src/renderer/shared/ui/Modal/Modal.tsx#L1-L92)
- [StatusBar.tsx:1-130](file://src/renderer/shared/ui/StatusBar/StatusBar.tsx#L1-L130)
- [NotificationHost.tsx:1-132](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L1-L132)
- [NotificationList.tsx:1-199](file://src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx#L1-L199)
- [useNotificationActions.ts:1-42](file://src/renderer/shared/ui/NotificationHost/notificationHost/useNotificationActions.ts#L1-L42)
- [statusBarMessages.ts:1-67](file://src/renderer/shared/ui/StatusBar/statusBarMessages.ts#L1-L67)
- [statusBarViewModel.ts:1-159](file://src/renderer/shared/ui/StatusBar/statusBarViewModel.ts#L1-L159)
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)

## 核心组件
本节概述六个核心共享组件的功能定位、典型用途与交互模式，帮助读者快速建立整体认知。

- HeaderBar：在覆盖层顶部展示标题、描述与导航项，支持应用内导航与面包屑式路径提示。
- Modal：可嵌套页面使用的对话框容器，支持 Esc 关闭、点击遮罩关闭、焦点管理与无障碍标签。
- StatusBar：紧凑的状态指示条，显示麦克风、语音转写、AI、短期/长期记忆与令牌用量等状态与提示。
- NotificationHost：非模态横幅与吐司通知的宿主，按级别与场景智能分流，支持自动消失、暂停/恢复与动作回调。
- UIControlPanel：覆盖层行为控制面板，提供透明度、语言偏好、置顶开关与快捷键提示。
- ProviderKeyInputList：按供应商分组的密钥输入列表，支持显隐切换、验证触发、状态可视化与安全掩码。

章节来源
- [HeaderBar.tsx:1-72](file://src/renderer/shared/ui/HeaderBar/HeaderBar.tsx#L1-L72)
- [Modal.tsx:1-92](file://src/renderer/shared/ui/Modal/Modal.tsx#L1-L92)
- [StatusBar.tsx:1-130](file://src/renderer/shared/ui/StatusBar/StatusBar.tsx#L1-L130)
- [NotificationHost.tsx:1-132](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L1-L132)
- [UIControlPanel.tsx:1-190](file://src/renderer/shared/ui/UIControlPanel/UIControlPanel.tsx#L1-L190)
- [ProviderKeyInputList.tsx:1-211](file://src/renderer/shared/ui/ProviderKeyInputList/ProviderKeyInputList.tsx#L1-L211)

## 架构总览
组件间协作遵循“容器-展示”分离与“数据驱动”的原则：
- 容器组件负责状态管理与事件编排（如 NotificationHost、UIControlPanel、ProviderKeyInputList）。
- 展示组件专注于渲染与无障碍属性（如 Modal、StatusBar、NotificationList）。
- 子模块通过独立文件组织（如 StatusBar 的文案与视图模型、NotificationHost 的动作适配器）提升内聚性与可测试性。
- 样式通过统一的 surfaceStyles 提供一致的视觉层级与主题变量，避免重复定义。

```mermaid
sequenceDiagram
participant Host as "NotificationHost"
participant List as "NotificationList"
participant Actions as "useNotificationActions"
Host->>Host : "筛选横幅与吐司"
Host->>Actions : "绑定回调(onDismiss/onAction/pause/resume)"
Host->>List : "传递可见消息与样式"
List-->>Host : "用户交互(关闭/动作/悬停)"
Actions-->>Host : "分发对应操作"
Host-->>Host : "更新状态并重渲染"
```

图表来源
- [NotificationHost.tsx:78-131](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L78-L131)
- [NotificationList.tsx:28-198](file://src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx#L28-L198)
- [useNotificationActions.ts:6-41](file://src/renderer/shared/ui/NotificationHost/notificationHost/useNotificationActions.ts#L6-L41)

## 组件详解

### HeaderBar 头部导航栏
- 设计理念
  - 在覆盖层顶部提供清晰的标题、描述与导航项，兼顾多语言与可访问性。
  - 使用模糊背景与圆角边框增强视觉层次，同时保持轻量不干扰主界面。
- Props 接口
  - title: 字符串，页面标题
  - description: 字符串，页面描述
  - appNavItems: 数组，应用内导航项集合（含 label 与 to）
  - navigationItems: 数组，面包屑式路径项
- 事件与交互
  - 导航项为路由链接，点击后由上层路由处理。
  - 路径项用于展示当前所在层级，不触发跳转。
- 样式与主题
  - 使用 surfaceStyles 中的表面层级与边框/阴影类，保证与整体风格一致。
- 可访问性
  - 文案通过 i18n 文本代理加载，确保多语言一致性。
- 生命周期
  - 无内部副作用，仅根据传入 props 渲染。
- 最佳实践
  - navigationItems 为空时隐藏路径区，避免空占位。
  - appNavItems 的 to 应与路由配置一致，避免死链。
- 常见问题
  - 多语言未生效：检查 i18n 文本代理是否正确初始化。
  - 样式错乱：确认已引入 surfaceStyles 并正确应用类名。

章节来源
- [HeaderBar.tsx:1-72](file://src/renderer/shared/ui/HeaderBar/HeaderBar.tsx#L1-L72)
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)

### Modal 模态框
- 设计理念
  - 作为可嵌套页面的对话框容器，强调可访问性与键盘交互。
- Props 接口
  - isOpen: 布尔值，控制显示/隐藏
  - title: 字符串，对话框标题
  - ariaLabel: 字符串，对话框的 aria-label
  - closeLabel: 字符串，关闭按钮的 aria-label
  - testId?: 字符串，测试标识
  - onClose: 回调函数，关闭事件
  - children: React 节点，对话框内容
- 事件与交互
  - Esc 键盘事件：在打开时监听并触发 onClose。
  - 点击遮罩：若点击目标为遮罩层本身则触发 onClose。
  - 焦点管理：打开时对 dialog 元素进行 focus。
- 样式与主题
  - 使用 surfaceStyles 的表面与边框类，配合 backdrop-blur 与 z-index 实现覆盖层效果。
- 可访问性
  - dialog 元素具备 open 属性与 aria-label；关闭按钮具备 aria-label。
- 生命周期
  - 打开时注册键盘事件与焦点；关闭时清理事件监听。
- 最佳实践
  - 为对话框内容提供滚动区域，避免超出视窗。
  - 测试中使用 testId 选择器定位元素。
- 常见问题
  - Esc 无效：确认 isOpen 为 true 且未被外部拦截。
  - 点击遮罩无效：确保事件对象的 target 与 currentTarget 不同。

```mermaid
sequenceDiagram
participant User as "用户"
participant Modal as "Modal"
participant Dialog as "dialog元素"
User->>Modal : "设置 isOpen=true"
Modal->>Dialog : "focus()"
Modal->>Modal : "注册键盘事件(ESC)"
User->>Modal : "按下 ESC"
Modal-->>User : "触发 onClose()"
User->>Modal : "点击遮罩"
Modal-->>User : "触发 onClose()"
```

图表来源
- [Modal.tsx:27-45](file://src/renderer/shared/ui/Modal/Modal.tsx#L27-L45)
- [Modal.tsx:51-57](file://src/renderer/shared/ui/Modal/Modal.tsx#L51-L57)
- [Modal.tsx:65-70](file://src/renderer/shared/ui/Modal/Modal.tsx#L65-L70)

章节来源
- [Modal.tsx:1-92](file://src/renderer/shared/ui/Modal/Modal.tsx#L1-L92)
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)

### StatusBar 状态栏
- 设计理念
  - 以紧凑布局展示多系统状态，结合颜色与图标传达健康/异常状态。
- Props 接口
  - micState/sttState/aiState/memoryState：状态枚举
  - 错误信息与内存详情：用于提示与工具提示
  - tokenTelemetry：令牌用量快照，用于估算/统计展示
- 状态与视图模型
  - statusBarMessages：提供标签映射与提示文案
  - statusBarViewModel：计算状态色调、标签与工具提示
- 事件与交互
  - 工具提示：鼠标悬停显示汇总错误信息
  - 状态指示：彩色小圆点表示当前状态
- 样式与主题
  - 使用 surfaceStyles 的表面与边框类，配合细文字体与紧凑间距。
- 可访问性
  - 工具提示 title 属性承载详细信息；状态点具备语义化颜色。
- 生命周期
  - 无内部副作用，纯渲染组件。
- 最佳实践
  - 错误状态优先级：AI/STT/Mic/内存，按顺序汇总到工具提示。
  - 令牌用量格式化：通过 tokenTelemetryText 统一格式化。
- 常见问题
  - 工具提示为空：检查输入状态与错误详情是否为空。
  - 标签不匹配：确认状态枚举与映射表一致。

```mermaid
flowchart TD
Start(["进入 StatusBar"]) --> Compute["计算视图模型(getStatusToneViewModel)"]
Compute --> Tooltip["生成工具提示(getStatusTooltip)"]
Tooltip --> Render["渲染状态点与标签"]
Render --> Token{"存在令牌用量?"}
Token --> |是| ShowToken["格式化并显示"]
Token --> |否| End(["结束"])
ShowToken --> End
```

图表来源
- [StatusBar.tsx:56-63](file://src/renderer/shared/ui/StatusBar/StatusBar.tsx#L56-L63)
- [statusBarViewModel.ts:96-158](file://src/renderer/shared/ui/StatusBar/statusBarViewModel.ts#L96-L158)
- [statusBarMessages.ts:56-67](file://src/renderer/shared/ui/StatusBar/statusBarMessages.ts#L56-L67)

章节来源
- [StatusBar.tsx:1-130](file://src/renderer/shared/ui/StatusBar/StatusBar.tsx#L1-L130)
- [statusBarMessages.ts:1-67](file://src/renderer/shared/ui/StatusBar/statusBarMessages.ts#L1-L67)
- [statusBarViewModel.ts:1-159](file://src/renderer/shared/ui/StatusBar/statusBarViewModel.ts#L1-L159)
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)

### NotificationHost 通知系统
- 设计理念
  - 将横幅与吐司通知分离，按级别与场景智能分流，避免干扰面试过程。
- Props 接口
  - messages: 通知消息数组
  - isInterviewBusy: 是否处于面试忙碌态
  - onDismiss/onAction/onPauseAutoDismiss/onResumeAutoDismiss: 回调函数
- 分流策略
  - 横幅：warning/error/fatal 级别或带动作的消息
  - 吐司：info/success 或 warning/error 且有 TTL 的消息
  - 忙碌态：面试忙碌时仅显示单个最高优先级吐司或不显示
- 子组件与动作适配器
  - NotificationList：负责渲染横幅与吐司堆栈
  - useNotificationActions：封装 dismiss/runAction/pause/resume
- 样式与主题
  - 按级别映射不同边框/背景/文字颜色，统一使用 surfaceStyles。
- 可访问性
  - 为宿主与横幅/吐司提供 aria-label；关闭按钮具备 aria-label。
- 生命周期
  - 无内部副作用，根据 messages 变化重渲染。
- 最佳实践
  - TTL 控制：为 warning/error 设置合理 TTL，避免长时间遮挡。
  - 动作回调：确保 onAction 输入包含 messageId 与 actionId。
- 常见问题
  - 吐司过多：检查 MAX_TOAST_COUNT 与 isInterviewBusy 的逻辑。
  - 横幅被吞：确认消息级别是否属于横幅集合。

```mermaid
classDiagram
class NotificationHost {
+props(messages, isInterviewBusy, onDismiss, onAction, onPauseAutoDismiss, onResumeAutoDismiss)
+render()
}
class NotificationList {
+props(selectedBanner, visibleToasts, overflowCount, levelStyle, text, dismiss, runAction, pause, resume)
+render()
}
class useNotificationActions {
+dismiss(id)
+runAction(message)
+pause(id)
+resume(id)
}
NotificationHost --> NotificationList : "组合"
NotificationHost --> useNotificationActions : "使用"
```

图表来源
- [NotificationHost.tsx:78-131](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L78-L131)
- [NotificationList.tsx:28-198](file://src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx#L28-L198)
- [useNotificationActions.ts:6-41](file://src/renderer/shared/ui/NotificationHost/notificationHost/useNotificationActions.ts#L6-L41)

章节来源
- [NotificationHost.tsx:1-132](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L1-L132)
- [NotificationList.tsx:1-199](file://src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx#L1-L199)
- [useNotificationActions.ts:1-42](file://src/renderer/shared/ui/NotificationHost/notificationHost/useNotificationActions.ts#L1-L42)
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)

### UIControlPanel 控制面板
- 设计理念
  - 提供覆盖层行为控制（透明度、置顶、语言、快捷键），不影响面试视图。
- Props 接口
  - overlayOpacity: 数值，覆盖层透明度
  - alwaysOnTop: 布尔值，是否置顶
  - hotkeyHint: 字符串，快捷键提示
  - languagePreference: 语言偏好枚举
  - onOpacityChange/onToggleAlwaysOnTop/onLanguagePreferenceChange: 回调函数
- 交互与可访问性
  - 透明度滑块：范围输入，支持无障碍标签
  - 置顶开关：自绘开关，语义化 checked 状态
  - 语言选择：下拉框，支持无障碍标签
- 样式与主题
  - 使用 surfaceStyles 的表面与边框类，统一视觉风格。
- 生命周期
  - 无内部副作用，响应外部状态变化。
- 最佳实践
  - 透明度范围：建议 60%-100%，默认值由上层状态提供。
  - 语言偏好：与全局 i18n 配置联动。
- 常见问题
  - 无障碍标签缺失：检查 aria-label 是否正确传入。
  - 状态未同步：确认回调函数正确更新父组件状态。

章节来源
- [UIControlPanel.tsx:1-190](file://src/renderer/shared/ui/UIControlPanel/UIControlPanel.tsx#L1-L190)
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)

### ProviderKeyInputList 密钥输入列表
- 设计理念
  - 为每个 AI 供应商提供密钥输入与状态指示，支持显隐切换与验证触发。
- Props 接口
  - providers: ProviderKeyItem 数组
  - showHeader/showWarning: 布尔值，控制头部与警告区显示
  - onKeyChange/onValidate: 回调函数
- 数据模型
  - ProviderKeyItem：包含 id/name/keyValue/status/note/isDisabled/statusMessage
  - ProviderKeyStatus：unset/set/error/validating
- 交互与可访问性
  - 显示/隐藏密钥：按钮切换，具备 aria-label
  - 验证按钮：禁用条件为无值或正在验证
  - 状态点：根据状态映射不同色调
- 样式与主题
  - 使用 surfaceStyles 的表面与边框类，统一视觉风格。
- 生命周期
  - 内部维护可见性状态 visibleIds；根据 providers 变化重渲染。
- 最佳实践
  - 安全掩码：默认掩码仅保留末四位，避免泄露。
  - 警告提示：当无已验证供应商时显示警告。
- 常见问题
  - 验证按钮不可用：检查 key 是否为空或状态为 validating。
  - 掩码不生效：确认 maskKey 函数逻辑与空值处理。

```mermaid
flowchart TD
Start(["渲染 ProviderKeyInputList"]) --> CheckHeader{"showHeader?"}
CheckHeader --> |是| ShowHeader["显示头部与描述"]
CheckHeader --> |否| SkipHeader["跳过头部"]
ShowHeader --> CheckWarning{"showWarning 且无已验证供应商?"}
SkipHeader --> CheckWarning
CheckWarning --> |是| ShowWarning["显示警告"]
CheckWarning --> |否| SkipWarning["跳过警告"]
ShowWarning --> Loop["遍历 providers 渲染项"]
SkipWarning --> Loop
Loop --> Toggle["切换可见性"]
Toggle --> Validate["触发 onValidate"]
Validate --> End(["结束"])
```

图表来源
- [ProviderKeyInputList.tsx:84-210](file://src/renderer/shared/ui/ProviderKeyInputList/ProviderKeyInputList.tsx#L84-L210)

章节来源
- [ProviderKeyInputList.tsx:1-211](file://src/renderer/shared/ui/ProviderKeyInputList/ProviderKeyInputList.tsx#L1-L211)
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)

## 依赖关系分析
- 组件内聚性
  - StatusBar 将文案与视图模型拆分为独立模块，降低耦合度，提升可测试性。
  - NotificationHost 将渲染与动作适配器分离，便于替换与扩展。
- 组件间协作
  - HeaderBar/Modal/UIControlPanel/ProviderKeyInputList 均依赖 surfaceStyles 提供统一的视觉层级。
  - NotificationHost 依赖 NotificationList 与 useNotificationActions 进行渲染与交互。
- 外部依赖
  - i18n 文本代理用于多语言文案加载。
  - 路由 Link 用于 HeaderBar 的应用内导航。
- 循环依赖
  - 未发现循环依赖；各模块职责清晰，导入方向单一。

```mermaid
graph LR
HB["HeaderBar"] --> SURF["surfaceStyles"]
MD["Modal"] --> SURF
UICP["UIControlPanel"] --> SURF
PKI["ProviderKeyInputList"] --> SURF
SB["StatusBar"] --> SBMSG["statusBarMessages"]
SB --> SBVM["statusBarViewModel"]
NH["NotificationHost"] --> NL["NotificationList"]
NH --> NACT["useNotificationActions"]
```

图表来源
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)
- [statusBarMessages.ts:1-67](file://src/renderer/shared/ui/StatusBar/statusBarMessages.ts#L1-L67)
- [statusBarViewModel.ts:1-159](file://src/renderer/shared/ui/StatusBar/statusBarViewModel.ts#L1-L159)
- [NotificationHost.tsx:1-132](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L1-L132)
- [NotificationList.tsx:1-199](file://src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx#L1-L199)
- [useNotificationActions.ts:1-42](file://src/renderer/shared/ui/NotificationHost/notificationHost/useNotificationActions.ts#L1-L42)

章节来源
- [surfaceStyles.ts:1-15](file://src/renderer/shared/ui/shared/ui/surfaceStyles.ts#L1-L15)
- [statusBarMessages.ts:1-67](file://src/renderer/shared/ui/StatusBar/statusBarMessages.ts#L1-L67)
- [statusBarViewModel.ts:1-159](file://src/renderer/shared/ui/StatusBar/statusBarViewModel.ts#L1-L159)
- [NotificationHost.tsx:1-132](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L1-L132)
- [NotificationList.tsx:1-199](file://src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx#L1-L199)
- [useNotificationActions.ts:1-42](file://src/renderer/shared/ui/NotificationHost/notificationHost/useNotificationActions.ts#L1-L42)

## 性能考量
- 渲染优化
  - Modal 仅在 isOpen 为 true 时渲染，减少 DOM 开销。
  - NotificationHost 对吐司数量进行上限控制，忙碌态下进一步限制。
  - ProviderKeyInputList 仅在 providers 变化时重渲染单项。
- 事件与副作用
  - Modal 在打开时注册键盘事件，关闭时清理，避免内存泄漏。
  - NotificationList 在鼠标悬停时暂停自动消失，离开时恢复。
- 样式与主题
  - 统一使用 surfaceStyles，减少重复样式计算。
- 建议
  - 对频繁变更的状态使用 memo 化（如 StatusBar 的视图模型计算）。
  - 对大量通知场景，考虑虚拟滚动或分页展示。

## 故障排查指南
- HeaderBar
  - 现象：导航项不生效
  - 排查：确认 appNavItems 的 to 与路由一致；检查 Link 组件是否正确包裹。
- Modal
  - 现象：Esc 无法关闭
  - 排查：确认 isOpen 为 true；检查事件监听是否被外部阻止。
  - 现象：点击遮罩无效
  - 排查：确认事件对象的 target 与 currentTarget 不同。
- StatusBar
  - 现象：工具提示为空
  - 排查：检查状态与错误详情是否为空；确认映射表是否存在对应键。
- NotificationHost
  - 现象：吐司过多
  - 排查：检查 isInterviewBusy 与 MAX_TOAST_COUNT 的逻辑。
  - 现象：横幅被吞
  - 排查：确认消息级别是否属于横幅集合。
- UIControlPanel
  - 现象：无障碍标签缺失
  - 排查：检查 aria-label 是否传入。
- ProviderKeyInputList
  - 现象：验证按钮不可用
  - 排查：检查 key 是否为空或状态为 validating。
  - 现象：掩码不生效
  - 排查：确认 maskKey 函数逻辑与空值处理。

章节来源
- [HeaderBar.tsx:1-72](file://src/renderer/shared/ui/HeaderBar/HeaderBar.tsx#L1-L72)
- [Modal.tsx:1-92](file://src/renderer/shared/ui/Modal/Modal.tsx#L1-L92)
- [StatusBar.tsx:1-130](file://src/renderer/shared/ui/StatusBar/StatusBar.tsx#L1-L130)
- [NotificationHost.tsx:1-132](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L1-L132)
- [UIControlPanel.tsx:1-190](file://src/renderer/shared/ui/UIControlPanel/UIControlPanel.tsx#L1-L190)
- [ProviderKeyInputList.tsx:1-211](file://src/renderer/shared/ui/ProviderKeyInputList/ProviderKeyInputList.tsx#L1-L211)

## 结论
上述共享 UI 组件通过清晰的职责划分、稳定的 props 接口、完善的可访问性与一致的样式体系，实现了跨页面的高复用与低耦合。配合 i18n 文本代理与 surfaceStyles 主题系统，组件在多语言与深色主题下保持一致体验。建议在实际使用中遵循本文的最佳实践与故障排查清单，持续优化性能与可维护性。

## 附录
- 使用示例（路径指引）
  - HeaderBar：[HeaderBar.tsx:25-71](file://src/renderer/shared/ui/HeaderBar/HeaderBar.tsx#L25-L71)
  - Modal：[Modal.tsx:15-91](file://src/renderer/shared/ui/Modal/Modal.tsx#L15-L91)
  - StatusBar：[StatusBar.tsx:35-129](file://src/renderer/shared/ui/StatusBar/StatusBar.tsx#L35-L129)
  - NotificationHost：[NotificationHost.tsx:78-131](file://src/renderer/shared/ui/NotificationHost/NotificationHost.tsx#L78-L131)
  - UIControlPanel：[UIControlPanel.tsx:51-189](file://src/renderer/shared/ui/UIControlPanel/UIControlPanel.tsx#L51-L189)
  - ProviderKeyInputList：[ProviderKeyInputList.tsx:78-210](file://src/renderer/shared/ui/ProviderKeyInputList/ProviderKeyInputList.tsx#L78-L210)
- 测试策略（建议）
  - 单元测试：针对 props 输入与渲染输出断言；对交互事件（Esc、点击遮罩、悬停）进行模拟测试。
  - 可访问性测试：使用屏幕阅读器与键盘导航验证 aria-label 与焦点顺序。
  - 回归测试：在多语言环境下验证文案代理与布局稳定性。
- 性能优化建议
  - 对频繁渲染的列表（如通知堆栈）采用虚拟滚动或分页。
  - 对复杂视图模型计算使用缓存与 memo 化。
  - 合理控制模态框与通知的数量，避免阻塞用户操作。