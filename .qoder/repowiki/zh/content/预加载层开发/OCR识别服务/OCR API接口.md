# OCR API接口

<cite>
**本文引用的文件**
- [src/preload/ocr/ocrAPI.ts](file://src/preload/ocr/ocrAPI.ts)
- [src/preload/ocr/captureScreenshot.ts](file://src/preload/ocr/captureScreenshot.ts)
- [src/preload/ocr/captureViaDesktop.ts](file://src/preload/ocr/captureViaDesktop.ts)
- [src/preload/ocr/captureViaDisplayMedia.ts](file://src/preload/ocr/captureViaDisplayMedia.ts)
- [src/preload/ocr/captureViaMain.ts](file://src/preload/ocr/captureViaMain.ts)
- [src/lib/ocr/capture/normalizeScreenshot.ts](file://src/lib/ocr/capture/normalizeScreenshot.ts)
- [src/lib/ocr/OcrService.ts](file://src/lib/ocr/OcrService.ts)
- [src/lib/ocr/providers/TesseractOcrProvider.ts](file://src/lib/ocr/providers/TesseractOcrProvider.ts)
- [src/shared/ocr/types.ts](file://src/shared/ocr/types.ts)
- [src/main/index.ts](file://src/main/index.ts)
- [src/renderer/dev/smoke/pages/OcrSmokePage.tsx](file://src/renderer/dev/smoke/pages/OcrSmokePage.tsx)
- [src/preload/ocr/__test__/ocrAPI.test.ts](file://src/preload/ocr/__test__/ocrAPI.test.ts)
- [src/lib/ocr/__test__/OcrService.test.ts](file://src/lib/ocr/__test__/OcrService.test.ts)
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
本文件面向AI面试官项目的OCR API接口，提供从权限与截图捕获到OCR识别、结果归一化的完整技术文档。重点覆盖以下方面：
- OCR API封装设计与调用流程
- 图像输入格式、预处理与识别参数
- 识别结果数据结构、文本与坐标信息处理
- 同步与异步调用示例
- 错误处理、超时与重试策略
- 准确性优化、性能调优与常见问题
- 多语言支持、字符集与特殊格式识别的实现要点

## 项目结构
OCR相关代码分布在preload层（权限与截图）、lib层（OCR服务与提供商）、shared层（类型定义）、main层（开发态窗口截图桥接）以及renderer层（演示页面）。

```mermaid
graph TB
subgraph "渲染进程(preload)"
A["ocrAPI.ts<br/>暴露captureScreenshot接口"]
B["captureScreenshot.ts<br/>统一截图策略"]
C["captureViaDesktop.ts<br/>desktopCapturer"]
D["captureViaDisplayMedia.ts<br/>getDisplayMedia"]
E["captureViaMain.ts<br/>dev:ocr:capture-window"]
F["normalizeScreenshot.ts<br/>归一化输入"]
end
subgraph "主进程(main)"
M["main/index.ts<br/>注册dev:ocr:capture-window"]
end
subgraph "库(lib)"
G["OcrService.ts<br/>识别服务与归一化"]
H["TesseractOcrProvider.ts<br/>Tesseract提供商"]
end
subgraph "共享(shared)"
S["types.ts<br/>OCR类型与接口"]
end
subgraph "渲染器(renderer)"
R["OcrSmokePage.tsx<br/>演示页面"]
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
H --> S
R --> A
R --> G
M -. IPC桥接 .- E
```

图表来源
- [src/preload/ocr/ocrAPI.ts:1-41](file://src/preload/ocr/ocrAPI.ts#L1-L41)
- [src/preload/ocr/captureScreenshot.ts:1-32](file://src/preload/ocr/captureScreenshot.ts#L1-L32)
- [src/preload/ocr/captureViaDesktop.ts:1-37](file://src/preload/ocr/captureViaDesktop.ts#L1-L37)
- [src/preload/ocr/captureViaDisplayMedia.ts:1-145](file://src/preload/ocr/captureViaDisplayMedia.ts#L1-L145)
- [src/preload/ocr/captureViaMain.ts:1-35](file://src/preload/ocr/captureViaMain.ts#L1-L35)
- [src/lib/ocr/capture/normalizeScreenshot.ts:1-26](file://src/lib/ocr/capture/normalizeScreenshot.ts#L1-L26)
- [src/lib/ocr/OcrService.ts:1-48](file://src/lib/ocr/OcrService.ts#L1-L48)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:1-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L1-L59)
- [src/shared/ocr/types.ts:1-61](file://src/shared/ocr/types.ts#L1-L61)
- [src/main/index.ts:85-106](file://src/main/index.ts#L85-L106)
- [src/renderer/dev/smoke/pages/OcrSmokePage.tsx:1-153](file://src/renderer/dev/smoke/pages/OcrSmokePage.tsx#L1-L153)

章节来源
- [src/preload/ocr/ocrAPI.ts:1-41](file://src/preload/ocr/ocrAPI.ts#L1-L41)
- [src/preload/ocr/captureScreenshot.ts:1-32](file://src/preload/ocr/captureScreenshot.ts#L1-L32)
- [src/lib/ocr/OcrService.ts:1-48](file://src/lib/ocr/OcrService.ts#L1-L48)
- [src/shared/ocr/types.ts:1-61](file://src/shared/ocr/types.ts#L1-L61)

## 核心组件
- OCR API（渲染进程）
  - 暴露captureScreenshot方法，负责权限检查与截图捕获。
  - 权限通道：通过ipcRenderer调用权限IPC通道，支持查询、请求与打开系统设置。
- 截图捕获策略
  - 优先级：desktopCapturer → getDisplayMedia → 主进程dev IPC桥接。
  - 统一输出为OcrImageInput，包含字节、尺寸、格式与来源。
- OCR服务与提供商
  - OcrService：调用提供商并归一化结果为OcrResult。
  - TesseractOcrProvider：本地Tesseract.js执行OCR，返回文本与块级信息。
- 类型与契约
  - 共享类型定义了输入、块、边界框、提供商结果与最终结果的结构。

章节来源
- [src/preload/ocr/ocrAPI.ts:10-40](file://src/preload/ocr/ocrAPI.ts#L10-L40)
- [src/preload/ocr/captureScreenshot.ts:11-31](file://src/preload/ocr/captureScreenshot.ts#L11-L31)
- [src/lib/ocr/OcrService.ts:9-47](file://src/lib/ocr/OcrService.ts#L9-L47)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:21-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L21-L59)
- [src/shared/ocr/types.ts:3-61](file://src/shared/ocr/types.ts#L3-L61)

## 架构总览
OCR调用链路自上而下分为三层：渲染层API调用、预加载层权限与截图、库层识别服务与提供商。

```mermaid
sequenceDiagram
participant UI as "渲染器页面"
participant API as "ocrAPI.ts"
participant PRE as "预加载层"
participant SVC as "OcrService.ts"
participant PRV as "TesseractOcrProvider.ts"
UI->>API : 调用 captureScreenshot()
API->>PRE : 权限检查与请求
PRE->>PRE : desktopCapturer / getDisplayMedia / 主进程桥接
PRE-->>API : 返回 OcrImageInput
API-->>UI : 返回截图数据
UI->>SVC : 调用 recognize(OcrImageInput)
SVC->>PRV : provider.recognize()
PRV-->>SVC : OcrProviderResult
SVC-->>UI : 归一化 OcrResult
```

图表来源
- [src/preload/ocr/ocrAPI.ts:13-39](file://src/preload/ocr/ocrAPI.ts#L13-L39)
- [src/preload/ocr/captureScreenshot.ts:14-31](file://src/preload/ocr/captureScreenshot.ts#L14-L31)
- [src/lib/ocr/OcrService.ts:22-25](file://src/lib/ocr/OcrService.ts#L22-L25)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:38-58](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L38-L58)

## 详细组件分析

### 截图捕获与权限流程
- 权限检查
  - 通过PERMISSIONS_IPC_CHANNELS查询屏幕权限状态；若未授予且不可用，则尝试请求；仍失败则引导打开系统设置。
- 截图策略
  - desktopCapturer：优先使用，获取主屏缩略图并转换为PNG。
  - getDisplayMedia：当desktopCapturer不可用或失败时，使用getDisplayMedia拉流，优先ImageCapture.grabFrame，否则回退到video元素绘制帧。
  - 主进程桥接：开发模式下通过ipcMain.handle('dev:ocr:capture-window')截取当前窗口为PNG。
- 归一化
  - 将各策略产出的缓冲区、尺寸与格式统一封装为OcrImageInput，确保后续OCR输入一致。

```mermaid
flowchart TD
Start(["开始"]) --> CheckPerm["查询屏幕权限"]
CheckPerm --> PermGranted{"已授权或不可用？"}
PermGranted --> |是| TryDesktop["尝试 desktopCapturer"]
PermGranted --> |否| RequestPerm["请求权限"]
RequestPerm --> ReqGranted{"请求成功或不可用？"}
ReqGranted --> |是| TryDesktop
ReqGranted --> |否| OpenSettings["打开系统设置"]
OpenSettings --> ThrowErr["抛出 permission_denied"]
TryDesktop --> DesktopOK{"成功？"}
DesktopOK --> |是| Normalize1["归一化为 OcrImageInput"]
DesktopOK --> |否| TryDisplay["尝试 getDisplayMedia"]
TryDisplay --> DisplayOK{"成功？"}
DisplayOK --> |是| Normalize2["归一化为 OcrImageInput"]
DisplayOK --> |否| TryMain["尝试 主进程桥接"]
TryMain --> MainOK{"成功？"}
MainOK --> |是| Normalize3["归一化为 OcrImageInput"]
MainOK --> |否| ThrowFail["抛出截图失败错误"]
Normalize1 --> End(["结束"])
Normalize2 --> End
Normalize3 --> End
ThrowErr --> End
ThrowFail --> End
```

图表来源
- [src/preload/ocr/ocrAPI.ts:15-38](file://src/preload/ocr/ocrAPI.ts#L15-L38)
- [src/preload/ocr/captureScreenshot.ts:14-31](file://src/preload/ocr/captureScreenshot.ts#L14-L31)
- [src/preload/ocr/captureViaDesktop.ts:12-36](file://src/preload/ocr/captureViaDesktop.ts#L12-L36)
- [src/preload/ocr/captureViaDisplayMedia.ts:24-144](file://src/preload/ocr/captureViaDisplayMedia.ts#L24-L144)
- [src/preload/ocr/captureViaMain.ts:12-34](file://src/preload/ocr/captureViaMain.ts#L12-L34)
- [src/main/index.ts:87-104](file://src/main/index.ts#L87-L104)

章节来源
- [src/preload/ocr/ocrAPI.ts:10-40](file://src/preload/ocr/ocrAPI.ts#L10-L40)
- [src/preload/ocr/captureScreenshot.ts:11-31](file://src/preload/ocr/captureScreenshot.ts#L11-L31)
- [src/preload/ocr/captureViaDesktop.ts:9-36](file://src/preload/ocr/captureViaDesktop.ts#L9-L36)
- [src/preload/ocr/captureViaDisplayMedia.ts:21-144](file://src/preload/ocr/captureViaDisplayMedia.ts#L21-L144)
- [src/preload/ocr/captureViaMain.ts:9-34](file://src/preload/ocr/captureViaMain.ts#L9-L34)
- [src/main/index.ts:85-106](file://src/main/index.ts#L85-L106)

### OCR识别服务与提供商
- 识别服务
  - 接收OcrImageInput，调用提供商recognize，随后将结果归一化为OcrResult。
  - 归一化逻辑：若提供商未提供text，则由blocks拼接生成；缺失language/createdAt/source时采用默认值或输入源。
- 提供商实现
  - TesseractOcrProvider：使用tesseract.js识别，返回文本与行级块信息，映射为OcrBlock列表。
  - 语言与字符集：构造时指定语言（示例为英文），可通过扩展支持多语言。
  - 特殊格式：Tesseract支持多种图片格式，输入需为可被识别的位图数据。

```mermaid
classDiagram
class OcrImageInput {
+Uint8Array image
+("image/png"|"image/jpeg") format
+number width
+number height
+("system"|"window"|"region") source
}
class OcrBoundingBox {
+number x
+number y
+number width
+number height
}
class OcrBlock {
+string text
+OcrBoundingBox boundingBox
+number confidence
}
class OcrProviderResult {
+string text
+OcrBlock[] blocks
+string language
+number createdAt
+("system"|"window"|"region") source
}
class OcrResult {
+string text
+OcrBlock[] blocks
+string language
+number createdAt
+("system"|"window"|"region") source
}
class OcrProvider {
<<interface>>
+recognize(input) Promise~OcrProviderResult~
}
class OcrService {
-provider : OcrProvider
+recognize(input) Promise~OcrResult~
-normalizeResult(input, result) OcrResult
}
class TesseractOcrProvider {
-workerPromise
+recognize(input) Promise~OcrProviderResult~
}
OcrService --> OcrProvider : "依赖"
TesseractOcrProvider ..|> OcrProvider : "实现"
OcrProviderResult --> OcrBlock : "包含"
OcrResult --> OcrBlock : "包含"
```

图表来源
- [src/shared/ocr/types.ts:3-61](file://src/shared/ocr/types.ts#L3-L61)
- [src/lib/ocr/OcrService.ts:9-47](file://src/lib/ocr/OcrService.ts#L9-L47)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:21-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L21-L59)

章节来源
- [src/lib/ocr/OcrService.ts:9-47](file://src/lib/ocr/OcrService.ts#L9-L47)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:21-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L21-L59)
- [src/shared/ocr/types.ts:3-61](file://src/shared/ocr/types.ts#L3-L61)

### API使用示例（同步与异步）
- 同步调用（权限检查+截图）
  - 渲染器通过App.ocr?.captureScreenshot()获取截图数据，内部会先进行权限检查与必要时的请求。
  - 成功后得到OcrImageInput，包含image、format、width、height、source等字段。
- 异步调用（识别）
  - 使用OcrService实例调用recognize，传入OcrImageInput，返回Promise<OcrResult>。
  - OcrResult包含text、blocks、language、createdAt、source等字段，blocks中可包含每个文本块的坐标与置信度。

章节来源
- [src/renderer/dev/smoke/pages/OcrSmokePage.tsx:60-103](file://src/renderer/dev/smoke/pages/OcrSmokePage.tsx#L60-L103)
- [src/lib/ocr/OcrService.ts:22-25](file://src/lib/ocr/OcrService.ts#L22-L25)

### 错误处理、超时与重试
- 权限错误
  - 当权限状态非granted或unavailable且请求仍失败时，抛出permission_denied，提示用户前往系统设置。
- 截图失败
  - desktopCapturer不可用或失败时，依次降级至getDisplayMedia与主进程桥接；任一失败均抛出对应错误。
  - getDisplayMedia路径中对ImageCapture失败进行降级，视频帧绘制失败时抛错并记录日志。
- 识别错误
  - Tesseract识别异常将透传错误；OcrService在归一化阶段不改变错误传播。
- 超时与重试
  - 当前实现未内置超时与自动重试逻辑；可在业务侧包装调用以增加超时控制与指数退避重试。

章节来源
- [src/preload/ocr/ocrAPI.ts:17-37](file://src/preload/ocr/ocrAPI.ts#L17-L37)
- [src/preload/ocr/captureScreenshot.ts:15-28](file://src/preload/ocr/captureScreenshot.ts#L15-L28)
- [src/preload/ocr/captureViaDesktop.ts:21-23](file://src/preload/ocr/captureViaDesktop.ts#L21-L23)
- [src/preload/ocr/captureViaDisplayMedia.ts:47-74](file://src/preload/ocr/captureViaDisplayMedia.ts#L47-L74)
- [src/preload/ocr/captureViaMain.ts:23-25](file://src/preload/ocr/captureViaMain.ts#L23-L25)

## 依赖关系分析
- 模块耦合
  - preload层仅依赖shared类型与权限IPC通道，耦合度低。
  - lib层OcrService依赖OcrProvider接口，便于替换不同提供商。
  - TesseractOcrProvider依赖tesseract.js，属于第三方实现。
- 外部依赖
  - Electron desktopCapturer/getDisplayMedia/IPC
  - 浏览器Canvas与OffscreenCanvas
  - tesseract.js（本地OCR）

```mermaid
graph LR
Types["shared/ocr/types.ts"] --> API["preload/ocr/ocrAPI.ts"]
Types --> Capture["preload/ocr/capture*.ts"]
Types --> Service["lib/ocr/OcrService.ts"]
Types --> Provider["lib/ocr/providers/TesseractOcrProvider.ts"]
Capture --> Service
Provider --> Service
API --> Capture
API --> Service
Main["main/index.ts"] --> Capture
```

图表来源
- [src/shared/ocr/types.ts:1-61](file://src/shared/ocr/types.ts#L1-L61)
- [src/preload/ocr/ocrAPI.ts:1-41](file://src/preload/ocr/ocrAPI.ts#L1-L41)
- [src/preload/ocr/captureScreenshot.ts:1-32](file://src/preload/ocr/captureScreenshot.ts#L1-L32)
- [src/lib/ocr/OcrService.ts:1-48](file://src/lib/ocr/OcrService.ts#L1-L48)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:1-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L1-L59)
- [src/main/index.ts:85-106](file://src/main/index.ts#L85-L106)

章节来源
- [src/shared/ocr/types.ts:1-61](file://src/shared/ocr/types.ts#L1-L61)
- [src/preload/ocr/ocrAPI.ts:1-41](file://src/preload/ocr/ocrAPI.ts#L1-L41)
- [src/lib/ocr/OcrService.ts:1-48](file://src/lib/ocr/OcrService.ts#L1-L48)
- [src/lib/ocr/providers/TesseractOcrProvider.ts:1-59](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L1-L59)
- [src/main/index.ts:85-106](file://src/main/index.ts#L85-L106)

## 性能考虑
- 截图策略
  - desktopCapturer优先，避免浏览器拉流开销；若不可用，getDisplayMedia会创建video元素与Canvas，注意内存占用。
  - OffscreenCanvas优先于HTMLCanvasElement，减少主线程阻塞。
- 识别性能
  - Tesseract初始化worker有启动成本，当前实现复用workerPromise，避免重复初始化。
  - 图像尺寸越大，识别耗时越长；建议在调用前按需缩放或裁剪。
- 并发与资源释放
  - getDisplayMedia结束后应停止所有track，避免资源泄漏。
  - 主进程桥接返回的Buffer需及时归一化，避免大对象常驻内存。

## 故障排查指南
- 权限问题
  - 现象：抛出permission_denied。
  - 处理：确认系统屏幕录制权限状态，必要时引导用户在系统设置中开启。
- 截图失败
  - desktopCapturer不可用：检查Electron版本与平台支持。
  - getDisplayMedia不可用：确认浏览器支持与HTTPS/localhost环境。
  - 主进程桥接失败：确认开发模式与主进程已注册dev:ocr:capture-window。
- 识别异常
  - Tesseract报错：检查输入图像是否为有效位图数据，确认语言包可用。
- 单元测试参考
  - 预加载层权限行为与OCR服务归一化逻辑均有单元测试覆盖，可作为行为验证依据。

章节来源
- [src/preload/ocr/__test__/ocrAPI.test.ts:24-57](file://src/preload/ocr/__test__/ocrAPI.test.ts#L24-L57)
- [src/lib/ocr/__test__/OcrService.test.ts:20-83](file://src/lib/ocr/__test__/OcrService.test.ts#L20-L83)

## 结论
本OCR API通过清晰的权限与截图策略、可插拔的OCR提供商与稳定的归一化输出，实现了跨平台、可扩展的截图转文字能力。建议在生产环境中结合超时与重试策略、图像预处理与多语言模型，进一步提升稳定性与准确性。

## 附录

### 接口规范与数据结构
- 输入
  - OcrImageInput：image（字节数组）、format（PNG/JPEG）、width/height（像素）、source（system/window/region）。
- 输出
  - OcrResult：text（识别文本）、blocks（文本块列表，含坐标与置信度）、language（语言标识）、createdAt（时间戳）、source（来源）。
- 接口
  - OcrProvider.recognize(input): Promise<OcrProviderResult>
  - OcrService.recognize(input): Promise<OcrResult>

章节来源
- [src/shared/ocr/types.ts:3-61](file://src/shared/ocr/types.ts#L3-L61)
- [src/lib/ocr/OcrService.ts:19-47](file://src/lib/ocr/OcrService.ts#L19-L47)

### 图像输入格式与预处理
- 支持格式：PNG、JPEG。
- 预处理建议
  - 缩放：降低分辨率以提升速度。
  - 裁剪：仅对目标区域识别。
  - 灰度/二值化：提高对比度，改善识别效果。
- 归一化
  - 所有策略最终输出统一的OcrImageInput，确保OCR输入一致性。

章节来源
- [src/shared/ocr/types.ts:6-12](file://src/shared/ocr/types.ts#L6-L12)
- [src/lib/ocr/capture/normalizeScreenshot.ts:15-25](file://src/lib/ocr/capture/normalizeScreenshot.ts#L15-L25)

### 识别参数与多语言支持
- 语言与字符集
  - TesseractOcrProvider当前构造时指定语言（示例为英文），可通过扩展支持多语言与自定义字典。
- 特殊格式
  - Tesseract支持多种位图格式，输入需为可识别的图像数据；OCR前确保图像质量与清晰度。

章节来源
- [src/lib/ocr/providers/TesseractOcrProvider.ts:27-33](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L27-L33)

### 文本提取与坐标信息处理
- 文本提取
  - 若提供商未直接返回text，OcrService会将blocks中的text按换行拼接生成。
- 坐标与置信度
  - OcrBlock包含boundingBox与confidence，可用于后续定位与质量评估。

章节来源
- [src/lib/ocr/OcrService.ts:31-37](file://src/lib/ocr/OcrService.ts#L31-L37)
- [src/shared/ocr/types.ts:17-31](file://src/shared/ocr/types.ts#L17-L31)

### 使用示例（路径指引）
- 同步调用（权限+截图）
  - [src/renderer/dev/smoke/pages/OcrSmokePage.tsx:60-103](file://src/renderer/dev/smoke/pages/OcrSmokePage.tsx#L60-L103)
- 异步调用（识别）
  - [src/lib/ocr/OcrService.ts:22-25](file://src/lib/ocr/OcrService.ts#L22-L25)
  - [src/lib/ocr/providers/TesseractOcrProvider.ts:38-58](file://src/lib/ocr/providers/TesseractOcrProvider.ts#L38-L58)