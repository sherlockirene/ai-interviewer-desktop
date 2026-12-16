# OCR 多模态图片请求链路重构设计

## 背景

OCR 截图发送到 AI 的多模态请求链路中，图片解析逻辑散落在各 Provider 内部，存在代码重复、MIME 硬编码、死代码等问题。本次重构将公共逻辑抽离，统一图片解析入口，使架构清晰可维护。

## 变更总览

### 新增文件

| 文件 | 职责 |
|------|------|
| `shared/screenshot/resolveScreenshotAppUrl.ts` | `app://` URL → 磁盘路径的纯函数（从 `main/` 迁移至此，供 renderer 和 main 共用） |
| `lib/ai/requestComposers/resolveImageRefs.ts` | 公共图片解析函数，支持 `base64` 和 `path` 两种策略 |
| `lib/ai/requestComposers/stripHistoricalImages.ts` | 多轮会话图片去重，仅保留最后一轮 user message 的图片 |

### 修改文件

| 文件 | 变更 |
|------|------|
| `lib/ai/providers/dashscope/buildDashScopeRequest.ts` | 删除内联图片转换逻辑，调用 `resolveImageRefs` + `stripHistoricalImages` |
| `lib/ai/providers/ollama/ollamaChatBuilder.ts` | 删除内联图片转换逻辑，调用 `resolveImageRefs` + `stripHistoricalImages` |
| `renderer/.../usePendingQuestionSubmit.ts` | 修复 MIME 硬编码 (`image/png` → `item.payload.format`) |
| `main/screenshot/index.ts` | 新增 `screenshot:resolvePath` IPC 处理器 |
| `main/screenshot/screenshotUrlResolver.ts` | 改为从 shared 重新导出 |
| `preload/api.ts` | 新增 `screenshot.resolvePath` 方法 |

### 删除文件

| 文件 | 原因 |
|------|------|
| `renderer/.../flows/screenshotQuestionFlow.ts` | 主链路无调用 |
| `renderer/.../flows/__test__/screenshotQuestionFlow.test.ts` | 配套测试 |

## 核心设计

### resolveImageRefs 策略矩阵

| imageRef 类型 | `strategy: 'base64'` (DashScope) | `strategy: 'path'` (Ollama) |
|---|---|---|
| `data:image/...` | 直接透传 | 跳过 (warn) |
| `http(s)://...` | 直接透传 | 直接透传 |
| `app://screenshots/...` | 读取文件 → data URL | 解析为磁盘绝对路径 |
| 裸本地路径 | 读取文件 → data URL | 直接透传 |

### stripHistoricalImages 行为

```
输入:  [{system}, {user+images}, {assistant}, {user+images}]
输出:  {
  messages: [{system}, {user}, {assistant}, {user}],  // 历史 images 全部清除
  currentImages: [...]  // 仅最后一条 user 的 images
}
```

### 数据流

```
截图 → savedUrl (app://) + previewUrl (data:)
     → UI 展示用 previewUrl
     → AI 请求用 savedUrl (app://)
     → resolveImageRefs 按 provider 策略解析
        → DashScope: app:// → data URL (base64)
        → Ollama: app:// → 磁盘绝对路径
```

## 架构原则

1. **单一来源**: 图片解析逻辑集中在 `resolveImageRefs.ts`，Provider 不再做 `startsWith()` 判断
2. **策略模式**: 通过 `strategy` 参数区分 base64/path 输出，Provider 按需调用
3. **隔离边界**: `AiMessage.images[]` 始终存储 `app://` URL，Provider 层负责格式转换
4. **多轮安全**: 历史消息图片在 `stripHistoricalImages` 中统一清除，防止 token 膨胀
