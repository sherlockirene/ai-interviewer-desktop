# OCR识别服务

<cite>
**本文引用的文件**
- [src/preload/ocr/ocrAPI.ts](file://src/preload/ocr/ocrAPI.ts)
- [src/preload/ocr/captureScreenshot.ts](file://src/preload/ocr/captureScreenshot.ts)
- [src/preload/ocr/captureViaDesktop.ts](file://src/preload/ocr/captureViaDesktop.ts)
- [src/preload/ocr/captureViaDisplayMedia.ts](file://src/preload/ocr/captureViaDisplayMedia.ts)
- [src/preload/ocr/captureViaMain.ts](file://src/preload/ocr/captureViaMain.ts)
- [src/lib/ocr/capture/normalizeScreenshot.ts](file://src/lib/ocr/capture/normalizeScreenshot.ts)
- [src/shared/ocr/types.ts](file://src/shared/ocr/types.ts)
- [src/lib/ocr/OcrService.ts](file://src/lib/ocr/OcrService.ts)
- [src/lib/ocr/providers/TesseractOcrProvider.ts](file://src/lib/ocr/providers/TesseractOcrProvider.ts)
- [src/lib/ocr/providers/tesseract/mapTesseractLines.ts](file://src/lib/ocr/providers/tesseract/mapTesseractLines.ts)
- [src/shared/permissions/ipc.ts](file://src/shared/permissions/ipc.ts)
- [src/main/index.ts](file://src/main/index.ts)
- [src/preload/ocr/__test__/ocrAPI.test.ts](file://src/preload/ocr/__test__/ocrAPI.test.ts)
- [src/lib/ocr/__test__/OcrService.test.ts](file://src/lib/ocr/__test__/OcrService.test.ts)
- [src/lib/ocr/providers/__test__/TesseractOcrProvider.test.ts](file://src/lib/ocr/providers/__test__/TesseractOcrProvider.test.ts)
- [src/lib/ocr/capture/__test__/normalizeScreenshot.test.ts](file://src/lib/ocr/capture/__test__/normalizeScreenshot.test.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向AI面试官项目的OCR识别服务，系统性梳理了OCRAPI的实现架构、截图捕获机制与多平台适配策略，深入解析captureScreenshot、captureViaDesktop与captureViaDisplayMedia等不同实现方式及其适用场景；并阐述OCR引擎集成（Tesseract）、图像预处理、文字识别算法与结果后处理流程。文档还覆盖OCR服务的配置参数、识别精度优化与性能监控方法，并提供使用示例、错误处理策略与故障排除指南。

## 项目结构
OCR相关代码主要分布在preload层（渲染进程）与lib层（通用逻辑），共享类型定义位于shared目录，主进程在开发模式下提供窗口截图回退能力。整体采用“渲染层统一入口 + 多策略截图捕获 + 服务层标准化 + 提供商插件化”的分层设计。

```mermaid
graph TB
subgraph "渲染进程(preload)"
A["ocrAPI.ts<br/>权限检查与入口"]
B["captureScreenshot.ts<br/>统一截图策略"]
C["captureViaDesktop.ts<br/>desktopCapturer"]
D["captureViaDisplayMedia.ts<br/>getDisplayMedia"]
E["captureViaMain.ts<br/>dev IPC回退"]
F["normalizeScreenshot.ts<br/>输入标准化"]
end
subgraph "通用逻辑(lib)"
G["OcrService.ts<br/>服务编排与结果归一化"]
H["TesseractOcrProvider.ts<br/>Tesseract引擎"]
I["mapTesseractLines.ts<br/>行级块映射"]
end
subgraph "共享类型(shared)"
J["types.ts<br/>OCR数据模型"]
end
subgraph "主进程(main)"
K["index.ts<br/>dev:ocr:capture-window"]
end
A --> B
B --> C
B --> D
B --> E
C --> F
D --> F
E --> F
F --> G
G --> H
H --> I
G --> J
H --> J
F --> J
E --> K
```

图表来源
- [src/preload/ocr/ocrAPI.ts:1-41](file://src/preload/ocr/ocrAPI.ts#L1-L41)
- [src/preload/ocr/captureScreenshot.ts:1-32](file://src/preload/ocr/captureScreenshot.ts#L1-L32)
- [src/preload/ocr/captureViaDesktop.ts:1-37](file://src/preload/ocr/captureViaDesktop.ts#L1-L37)
- [src/preload/ocr/captureViaDisplayMedia.ts:1-145](file://src/preload/ocr/captureViaDisplayMedia.ts#L1-L145)
- [src/preload/ocr/captureViaMain.ts:1-35](file://src/preload/ocr/captureViaMain.ts#L1-L35)
- [src/lib/ocr/capture/normalizeScreenshot.ts:1-26](file://src/lib/ocr/capture/normalizeScreenshot.ts#L1-L26)
- [src/lib/ocr/OcrService.ts:1-48](file://src/lib/ocr/OcrService.ts#L1-L48)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:1-60](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L1-L60)
- [src/lib/ocr/providers/tesseract/mapTesseractLines.ts:1-37](file://src/lib/ocr/providers/tesseract/mapTesseractLines.ts#L1-L37)
- [src/shared/ocr/types.ts:1-61](file://src/shared/ocr/types.ts#L1-L61)
- [src/main/index.ts:85-106](file://src/main/index.ts#L85-L106)

章节来源
- [src/preload/ocr/ocrAPI.ts:1-41](file://src/preload/ocr/ocrAPI.ts#L1-L41)
- [src/preload/ocr/captureScreenshot.ts:1-32](file://src/preload/ocr/captureScreenshot.ts#L1-L32)
- [src/shared/ocr/types.ts:1-61](file://src/shared/ocr/types.ts#L1-L61)

## 核心组件
- 渲染层入口与权限控制：通过createOcrAPI在渲染进程中暴露captureScreenshot方法，并在调用前进行屏幕录制权限检查与请求。
- 截图捕获策略：统一入口按优先级选择最佳可用方案，依次尝试desktopCapturer、getDisplayMedia、主进程回退。
- 输入标准化：将不同来源的截图统一为OcrImageInput格式，确保后续OCR流程一致性。
- OCR服务编排：OcrService负责调用具体提供商并归一化输出，保证跨提供商的一致数据结构。
- 引擎与映射：TesseractOcrProvider封装Tesseract.js，mapTesseractLines将行级结果映射为块级结构，便于上层消费。

章节来源
- [src/preload/ocr/ocrAPI.ts:10-40](file://src/preload/ocr/ocrAPI.ts#L10-L40)
- [src/preload/ocr/captureScreenshot.ts:11-31](file://src/preload/ocr/captureScreenshot.ts#L11-L31)
- [src/lib/ocr/capture/normalizeScreenshot.ts:12-25](file://src/lib/ocr/capture/normalizeScreenshot.ts#L12-L25)
- [src/lib/ocr/OcrService.ts:9-47](file://src/lib/ocr/OcrService.ts#L9-L47)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:21-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L21-L59)

## 架构总览
下图展示了从渲染层到OCR引擎的整体调用链与数据流：

```mermaid
sequenceDiagram
participant R as "渲染进程<br/>ocrAPI"
participant P as "权限IPC<br/>permissions"
participant S as "截图策略<br/>captureScreenshot"
participant D as "desktopCapturer<br/>captureViaDesktop"
participant M as "getDisplayMedia<br/>captureViaDisplayMedia"
participant V as "主进程回退<br/>captureViaMain"
participant N as "标准化<br/>normalizeScreenshot"
participant O as "OCR服务<br/>OcrService"
participant T as "Tesseract提供商<br/>TesseractOcrProvider"
R->>P : 检查/请求屏幕权限
alt 权限未授予
R-->>R : 抛出权限错误
else 权限已授予
R->>S : 调用截图
alt 支持desktopCapturer
S->>D : 获取主屏截图
D->>N : 标准化为OcrImageInput
else 不支持desktopCapturer
S->>M : 使用getDisplayMedia
M->>N : 标准化为OcrImageInput
opt 失败
S->>V : 调用dev IPC回退
V-->>N : 返回窗口截图
end
end
N-->>O : 传入OcrImageInput
O->>T : 调用recognize
T-->>O : 返回provider结果
O-->>R : 归一化后的OCR结果
end
```

图表来源
- [src/preload/ocr/ocrAPI.ts:15-38](file://src/preload/ocr/ocrAPI.ts#L15-L38)
- [src/preload/ocr/captureScreenshot.ts:14-31](file://src/preload/ocr/captureScreenshot.ts#L14-L31)
- [src/preload/ocr/captureViaDesktop.ts:12-36](file://src/preload/ocr/captureViaDesktop.ts#L12-L36)
- [src/preload/ocr/captureViaDisplayMedia.ts:24-144](file://src/preload/ocr/captureViaDisplayMedia.ts#L24-L144)
- [src/preload/ocr/captureViaMain.ts:12-34](file://src/preload/ocr/captureViaMain.ts#L12-L34)
- [src/lib/ocr/OcrService.ts:22-46](file://src/lib/ocr/OcrService.ts#L22-L46)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:38-58](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L38-L58)

## 详细组件分析

### OCRAPI与权限控制
- 职责：向渲染层暴露captureScreenshot方法，前置进行屏幕录制权限检查与必要时的权限请求；失败时引导用户打开系统设置或抛出错误。
- 关键点：
  - 使用PERMISSIONS_IPC_CHANNELS.getStatus、request、openSettings进行权限生命周期管理。
  - 将底层错误通过formatPreloadError统一格式化，便于上层展示与日志追踪。
- 典型调用路径：[src/preload/ocr/ocrAPI.ts:15-38](file://src/preload/ocr/ocrAPI.ts#L15-L38)

章节来源
- [src/preload/ocr/ocrAPI.ts:10-40](file://src/preload/ocr/ocrAPI.ts#L10-L40)
- [src/shared/permissions/ipc.ts:3-8](file://src/shared/permissions/ipc.ts#L3-L8)

### 统一截图策略与多平台适配
- 职责：根据运行环境动态选择最优截图方案，确保在不同浏览器/系统组合下的稳定性。
- 适配策略优先级：
  1) desktopCapturer（Electron原生）：优先使用，性能好、可控性强。
  2) getDisplayMedia（Web标准）：作为回退，兼容性更广。
  3) 主进程回退（dev IPC）：开发模式下兜底，避免无可用截图源。
- 错误传播：任一阶段失败均记录日志并进入下一策略，最终失败则抛出异常。
- 关键路径：
  - 统一入口：[src/preload/ocr/captureScreenshot.ts:14-31](file://src/preload/ocr/captureScreenshot.ts#L14-L31)
  - desktopCapturer实现：[src/preload/ocr/captureViaDesktop.ts:12-36](file://src/preload/ocr/captureViaDesktop.ts#L12-L36)
  - getDisplayMedia实现：[src/preload/ocr/captureViaDisplayMedia.ts:24-144](file://src/preload/ocr/captureViaDisplayMedia.ts#L24-L144)
  - 主进程回退：[src/preload/ocr/captureViaMain.ts:12-34](file://src/preload/ocr/captureViaMain.ts#L12-L34)
  - 主进程处理：[src/main/index.ts:87-104](file://src/main/index.ts#L87-L104)

```mermaid
flowchart TD
Start(["开始"]) --> CheckDC["检测desktopCapturer可用性"]
CheckDC --> |可用| TryDesktop["尝试desktopCapturer"]
CheckDC --> |不可用| TryDM["尝试getDisplayMedia"]
TryDesktop --> DesktopOK{"成功?"}
DesktopOK --> |是| Normalize1["标准化为OcrImageInput"]
DesktopOK --> |否| LogWarn1["记录警告并回退"]
LogWarn1 --> TryDM
TryDM --> DMOK{"成功?"}
DMOK --> |是| Normalize2["标准化为OcrImageInput"]
DMOK --> |否| TryMain["尝试主进程回退(dev IPC)"]
TryMain --> MainOK{"成功?"}
MainOK --> |是| Normalize3["标准化为OcrImageInput"]
MainOK --> |否| ThrowErr["抛出错误"]
Normalize1 --> End(["结束"])
Normalize2 --> End
Normalize3 --> End
ThrowErr --> End
```

图表来源
- [src/preload/ocr/captureScreenshot.ts:14-31](file://src/preload/ocr/captureScreenshot.ts#L14-L31)
- [src/preload/ocr/captureViaDesktop.ts:12-36](file://src/preload/ocr/captureViaDesktop.ts#L12-L36)
- [src/preload/ocr/captureViaDisplayMedia.ts:24-144](file://src/preload/ocr/captureViaDisplayMedia.ts#L24-L144)
- [src/preload/ocr/captureViaMain.ts:12-34](file://src/preload/ocr/captureViaMain.ts#L12-L34)

章节来源
- [src/preload/ocr/captureScreenshot.ts:11-31](file://src/preload/ocr/captureScreenshot.ts#L11-L31)
- [src/preload/ocr/captureViaDesktop.ts:1-37](file://src/preload/ocr/captureViaDesktop.ts#L1-L37)
- [src/preload/ocr/captureViaDisplayMedia.ts:1-145](file://src/preload/ocr/captureViaDisplayMedia.ts#L1-L145)
- [src/preload/ocr/captureViaMain.ts:1-35](file://src/preload/ocr/captureViaMain.ts#L1-L35)
- [src/main/index.ts:85-106](file://src/main/index.ts#L85-L106)

### 输入标准化与数据模型
- 职责：将来自不同来源的截图统一为OcrImageInput，确保后续OCR流程一致。
- 关键字段：
  - image: 图像字节
  - format: 图片格式（png/jpg）
  - width/height: 图像尺寸
  - source: 数据来源（system/window/region）
- 关键路径：[src/lib/ocr/capture/normalizeScreenshot.ts:15-25](file://src/lib/ocr/capture/normalizeScreenshot.ts#L15-L25)
- 类型定义：[src/shared/ocr/types.ts:6-12](file://src/shared/ocr/types.ts#L6-L12)

章节来源
- [src/lib/ocr/capture/normalizeScreenshot.ts:12-25](file://src/lib/ocr/capture/normalizeScreenshot.ts#L12-L25)
- [src/shared/ocr/types.ts:1-61](file://src/shared/ocr/types.ts#L1-L61)

### OCR服务编排与结果归一化
- 职责：调用具体提供商执行识别，并将结果归一化为应用内统一的OcrResult结构。
- 归一化规则：
  - 若provider未返回text，则由blocks拼接生成。
  - 缺失language/createdAt/source时，按provider或输入默认值填充。
- 关键路径：[src/lib/ocr/OcrService.ts:22-46](file://src/lib/ocr/OcrService.ts#L22-L46)

```mermaid
classDiagram
class OcrService {
-provider : OcrProvider
+recognize(input) : Promise~OcrResult~
-normalizeResult(input, result) : OcrResult
}
class OcrProvider {
<<interface>>
+recognize(input) : Promise~OcrProviderResult~
}
class TesseractOcrProvider {
-workerPromise : Promise~TesseractWorker~
-getWorker() : Promise~TesseractWorker~
+recognize(input) : Promise~OcrProviderResult~
}
OcrService --> OcrProvider : "依赖"
TesseractOcrProvider ..|> OcrProvider : "实现"
```

图表来源
- [src/lib/ocr/OcrService.ts:12-47](file://src/lib/ocr/OcrService.ts#L12-L47)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:24-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L24-L59)
- [src/shared/ocr/types.ts:58-60](file://src/shared/ocr/types.ts#L58-L60)

章节来源
- [src/lib/ocr/OcrService.ts:9-47](file://src/lib/ocr/OcrService.ts#L9-L47)
- [src/shared/ocr/types.ts:36-53](file://src/shared/ocr/types.ts#L36-L53)

### Tesseract OCR引擎与行块映射
- 职责：封装Tesseract.js，将图像字节转换为文本与块级结构；将行级结果映射为块级结构，保留几何信息与置信度。
- 关键点：
  - 单例worker复用，减少初始化开销。
  - 对不同运行环境（含Web Worker/Node）做Buffer/Blob兼容处理。
  - 行级边界框映射为块级边界框，计算宽度/高度。
- 关键路径：
  - 引擎封装：[src/lib/ocr/providers/TesseractOcrProvider.ts:24-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L24-L59)
  - 行块映射：[src/lib/ocr/providers/tesseract/mapTesseractLines.ts:13-36](file://src/lib/ocr/providers/tesseract/mapTesseractLines.ts#L13-L36)

章节来源
- [src/lib/ocr/providers/TesseractOcrProvider.ts:1-60](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L1-L60)
- [src/lib/ocr/providers/tesseract/mapTesseractLines.ts:1-37](file://src/lib/ocr/providers/tesseract/mapTesseractLines.ts#L1-L37)

### 数据模型与接口契约
- OcrImageInput：输入图像载体，包含字节、尺寸与来源。
- OcrProviderResult：提供商原始输出，可能包含text/blocks/language等。
- OcrResult：应用内统一输出，必含text与blocks，其他字段可选。
- OcrProvider：抽象接口，便于替换不同OCR引擎。
- 关键路径：[src/shared/ocr/types.ts:6-60](file://src/shared/ocr/types.ts#L6-L60)

章节来源
- [src/shared/ocr/types.ts:1-61](file://src/shared/ocr/types.ts#L1-L61)

## 依赖关系分析
- 渲染层对Electron API的依赖集中在截图阶段，通过策略选择降低耦合度。
- 主进程仅在开发模式下提供回退能力，避免生产环境对主进程的强依赖。
- OCR服务通过接口抽象屏蔽提供商差异，便于扩展其他引擎。

```mermaid
graph LR
OcrAPI["ocrAPI.ts"] --> Capture["captureScreenshot.ts"]
Capture --> Desktop["captureViaDesktop.ts"]
Capture --> Display["captureViaDisplayMedia.ts"]
Capture --> Main["captureViaMain.ts"]
Desktop --> Norm["normalizeScreenshot.ts"]
Display --> Norm
Main --> Norm
Norm --> Service["OcrService.ts"]
Service --> Provider["TesseractOcrProvider.ts"]
Provider --> Lines["mapTesseractLines.ts"]
Service --> Types["types.ts"]
Provider --> Types
```

图表来源
- [src/preload/ocr/ocrAPI.ts:8](file://src/preload/ocr/ocrAPI.ts#L8)
- [src/preload/ocr/captureScreenshot.ts:6-8](file://src/preload/ocr/captureScreenshot.ts#L6-L8)
- [src/preload/ocr/captureViaDesktop.ts:5](file://src/preload/ocr/captureViaDesktop.ts#L5)
- [src/preload/ocr/captureViaDisplayMedia.ts:3](file://src/preload/ocr/captureViaDisplayMedia.ts#L3)
- [src/preload/ocr/captureViaMain.ts:5](file://src/preload/ocr/captureViaMain.ts#L5)
- [src/lib/ocr/capture/normalizeScreenshot.ts:2](file://src/lib/ocr/capture/normalizeScreenshot.ts#L2)
- [src/lib/ocr/OcrService.ts:2-7](file://src/lib/ocr/OcrService.ts#L2-L7)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:4-10](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L4-L10)
- [src/lib/ocr/providers/tesseract/mapTesseractLines.ts:2](file://src/lib/ocr/providers/tesseract/mapTesseractLines.ts#L2)
- [src/shared/ocr/types.ts:3-7](file://src/shared/ocr/types.ts#L3-L7)

章节来源
- [src/preload/ocr/ocrAPI.ts:1-41](file://src/preload/ocr/ocrAPI.ts#L1-L41)
- [src/preload/ocr/captureScreenshot.ts:1-32](file://src/preload/ocr/captureScreenshot.ts#L1-L32)
- [src/lib/ocr/OcrService.ts:1-48](file://src/lib/ocr/OcrService.ts#L1-L48)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:1-60](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L1-L60)

## 性能考虑
- worker复用：TesseractOcrProvider内部维护单例worker，避免重复初始化带来的CPU与内存开销。
- 图像格式与尺寸：优先使用高分辨率但适度压缩的PNG，避免过大体积导致传输与识别延迟。
- 截图策略：优先使用desktopCapturer，若不可用再降级至getDisplayMedia或主进程回退，减少失败重试成本。
- 并发与缓存：建议在上层业务侧限制并发OCR请求，结合本地缓存热点区域结果，降低重复识别次数。
- 语言模型：Tesseract默认加载英文模型，如需多语种可在初始化时指定相应语言包，平衡准确率与体积。

## 故障排除指南
- 权限问题
  - 现象：调用captureScreenshot抛出权限错误。
  - 排查：确认系统屏幕录制权限状态；若被拒绝，调用openSettings引导用户开启。
  - 参考路径：[src/preload/ocr/ocrAPI.ts:17-32](file://src/preload/ocr/ocrAPI.ts#L17-L32)，[src/shared/permissions/ipc.ts:4-7](file://src/shared/permissions/ipc.ts#L4-L7)
- desktopCapturer不可用
  - 现象：日志提示缺失desktopCapturer，自动回退至getDisplayMedia。
  - 排查：确认运行环境是否支持Electron desktopCapturer；若仍失败，检查getDisplayMedia可用性。
  - 参考路径：[src/preload/ocr/captureScreenshot.ts:15-27](file://src/preload/ocr/captureScreenshot.ts#L15-L27)
- getDisplayMedia失败
  - 现象：日志记录ImageCapture失败并回退到视频帧捕获，或直接抛错。
  - 排查：检查浏览器版本与安全上下文（HTTPS/localhost）；确保媒体设备存在且未被占用。
  - 参考路径：[src/preload/ocr/captureViaDisplayMedia.ts:45-107](file://src/preload/ocr/captureViaDisplayMedia.ts#L45-L107)
- 主进程回退失败
  - 现象：dev IPC未注册或当前窗口不可用。
  - 排查：确认开发模式且主进程已注册dev:ocr:capture-window；检查是否有活动窗口。
  - 参考路径：[src/main/index.ts:87-104](file://src/main/index.ts#L87-L104)
- OCR结果为空或不准确
  - 现象：text为空或块级结构缺失。
  - 排查：确认输入图像清晰、对比度合适；检查Tesseract模型语言包；必要时调整图像预处理（灰度、二值化、缩放）。
  - 参考路径：[src/lib/ocr/OcrService.ts:30-46](file://src/lib/ocr/OcrService.ts#L30-L46)，[src/lib/ocr/providers/TesseractOcrProvider.ts:38-58](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L38-L58)

章节来源
- [src/preload/ocr/ocrAPI.ts:15-38](file://src/preload/ocr/ocrAPI.ts#L15-L38)
- [src/preload/ocr/captureScreenshot.ts:14-31](file://src/preload/ocr/captureScreenshot.ts#L14-L31)
- [src/preload/ocr/captureViaDisplayMedia.ts:24-144](file://src/preload/ocr/captureViaDisplayMedia.ts#L24-L144)
- [src/main/index.ts:85-106](file://src/main/index.ts#L85-L106)
- [src/lib/ocr/OcrService.ts:27-46](file://src/lib/ocr/OcrService.ts#L27-L46)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:24-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L24-L59)

## 结论
本OCR识别服务通过“权限前置 + 多策略截图 + 标准化输入 + 服务编排 + 引擎插件化”的架构，在保证跨平台兼容性的同时，兼顾了易用性与可扩展性。建议在实际部署中结合业务场景优化图像预处理与并发控制，并持续关注不同运行环境下截图策略的稳定性与性能表现。

## 附录

### 使用示例（步骤说明）
- 在渲染层获取OCRAPI实例并调用captureScreenshot。
- 按提示授权屏幕录制权限（若首次调用）。
- 成功后得到OcrImageInput，交由OcrService识别，获得OcrResult。
- 参考调用路径：
  - [src/preload/ocr/ocrAPI.ts:15-38](file://src/preload/ocr/ocrAPI.ts#L15-L38)
  - [src/lib/ocr/OcrService.ts:22-25](file://src/lib/ocr/OcrService.ts#L22-L25)

### 配置参数与优化建议
- 截图尺寸：根据识别区域裁剪或缩放，减少无效像素。
- 图像格式：优先PNG，确保无损压缩；在带宽受限时可考虑JPEG。
- 语言模型：按需加载多语言包，平衡准确率与体积。
- 并发控制：限制同时识别任务数量，避免资源争用。
- 日志与监控：启用preloadLogger与主进程日志，记录关键节点耗时与错误码。

### 测试参考
- 权限行为测试：[src/preload/ocr/__test__/ocrAPI.test.ts:24-57](file://src/preload/ocr/__test__/ocrAPI.test.ts#L24-L57)
- 服务归一化测试：[src/lib/ocr/__test__/OcrService.test.ts:20-83](file://src/lib/ocr/__test__/OcrService.test.ts#L20-L83)
- 截图标准化测试：[src/lib/ocr/capture/__test__/normalizeScreenshot.test.ts:6-35](file://src/lib/ocr/capture/__test__/normalizeScreenshot.test.ts#L6-L35)
- 行块映射测试：[src/lib/ocr/providers/__test__/TesseractOcrProvider.test.ts:6-28](file://src/lib/ocr/providers/__test__/TesseractOcrProvider.test.ts#L6-L28)