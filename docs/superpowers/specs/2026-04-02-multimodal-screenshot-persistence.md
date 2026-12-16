# 多模态截图持久化与显示设计

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 解决多模态截图的 4 个问题：Ollama 空图片数组、CSP 阻止 file://、临时路径改为持久化存储、截图立即显示

**Architecture:** 使用 Electron 自定义协议 `app://` 加载本地截图，截图保存在 `userData/sessions/{sessionId}/screenshots/`，Pending Question 阶段显示 base64 预览，发送后保存并切换为协议 URL

**Tech Stack:** Electron protocol API, CSP, filesystem

---

## Issue Summary

用户反馈的 4 个问题：

1. **Ollama 发送空 images 数组** - 截图后 API 请求中 `images: []`
2. **CSP 阻止 file:// 图片** - DevTools 报错 `Refused to load the image 'file://...'`
3. **临时路径问题** - 截图保存在 temp，session 复盘时看不到，需要持久化存储
4. **显示延迟问题** - 必须重启程序或等 AI 回答结束才显示，应该截图后立即显示

## Solution Overview

### 1. 截图存储位置

```
开发时: ~/Library/Application Support/Electron/sessions/{sessionId}/screenshots/
生产时: ~/Library/Application Support/ai-interviewer/sessions/{sessionId}/screenshots/
```

- Session 删除时级联删除截图目录
- 使用 `app.getPath('userData')` 动态获取基础路径

### 2. 自定义协议加载图片

注册 `app://` 协议，CSP 添加 `app:` 到 `img-src`，避免 `file://` 的安全问题

### 3. 显示流程

```
用户截图
    ↓
显示在 Pending Question（base64 预览，可删除）
    ↓
用户确认发送
    ↓
保存到磁盘 → 立即在页面显示（使用 app:// 协议）
    ↓
发送 AI 请求（图片已保存，路径正确）
```

## Task Breakdown

### Task 1: Fix Ollama Empty Images Array

**Root Cause:** `composeOverrideMessages` 只在 `messagesOverride` 为空时从 `inputEvidence` 提取图片，但某些流程可能传入了 `messagesOverride`，此时图片丢失。

**Files:**
- Modify: `src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts`

- [ ] **Step 1: 修复图片提取逻辑**

在 `composeOverrideMessages` 函数中，找到最后一个 user message，将 `inputEvidence` 中的图片合并进去：

```typescript
const composeOverrideMessages = (input: ComposeAiRequestInput): AiMessage[] => {
  const overrideMessages = input.messagesOverride;
  // 从 inputEvidence 提取图片路径
  const imageEvidence = input.input.inputEvidence?.filter(
    (e): e is AiQuestionImageEvidence => e.kind === 'image'
  );
  const imagePaths = imageEvidence?.map(e => e.imageRef) ?? [];

  if (!overrideMessages || overrideMessages.length === 0) {
    const userMessage: AiMessage = {
      role: 'user',
      content: buildStructuredUserPrompt(input.input),
    };
    if (imagePaths.length > 0) {
      userMessage.images = imagePaths;
    }
    return [
      {
        role: 'system',
        content: buildStructuredSystemPrompt(
          input.systemPrompt,
          input.input.interviewContext
        ),
      },
      userMessage,
    ];
  }

  // 如果有 messagesOverride，找到最后一个 user message 并添加图片
  const messages = [...overrideMessages];
  const lastUserMessageIndex = messages.reduce((acc, msg, idx) =>
    msg.role === 'user' ? idx : acc, -1
  );

  if (lastUserMessageIndex >= 0 && imagePaths.length > 0) {
    messages[lastUserMessageIndex] = {
      ...messages[lastUserMessageIndex],
      images: imagePaths,
    };
  }

  const systemIndex = messages.findIndex(message => message.role === 'system');

  if (systemIndex >= 0) {
    return messages.map((message, index) =>
      index === systemIndex
        ? {
            ...message,
            content: buildOverrideSystemMessage(
              message.content,
              input.input.interviewContext
            ),
          }
        : message
    );
  }

  return [
    {
      role: 'system',
      content: buildOverrideSystemMessage(
        input.systemPrompt,
        input.input.interviewContext
      ),
    },
    ...messages,
  ];
};
```

Run: `pnpm test src/lib/ai/requestComposers/__tests__/composeStructuredAnswerRequest.test.ts`
Expected: PASS

- [ ] **Step 2: Commit**

```bash
git add src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts
git commit -m "fix: ensure images are extracted from inputEvidence even with messagesOverride"
```

### Task 2: Register Custom Protocol for Screenshots

**Files:**
- Create: `src/main/protocols/screenshotProtocol.ts`
- Modify: `src/main/index.ts`
- Modify: `src/renderer/index.html`

- [ ] **Step 1: 创建协议处理器**

```typescript
// src/main/protocols/screenshotProtocol.ts
import { protocol } from 'electron';
import * as path from 'path';
import * as fs from 'fs';

const SCREENSHOT_PROTOCOL = 'app';
const SCREENSHOT_HOST = 'screenshots';

export const registerScreenshotProtocol = (userDataPath: string): void => {
  protocol.registerFileProtocol(SCREENSHOT_PROTOCOL, (request, callback) => {
    const url = new URL(request.url);

    // Only handle app://screenshots/... URLs
    if (url.host !== SCREENSHOT_HOST) {
      callback({ error: -6 }); // NET_ERROR_UNKNOWN_URL_SCHEME
      return;
    }

    // Extract sessionId and filename from path
    // URL: app://screenshots/{sessionId}/{filename}
    const pathParts = url.pathname.split('/').filter(Boolean);
    if (pathParts.length < 2) {
      callback({ error: -301 }); // NET_ERROR_INVALID_URL
      return;
    }

    const [sessionId, ...filenameParts] = pathParts;
    const filename = filenameParts.join('/'); // Handle nested paths if needed

    // Resolve to actual file path
    const filePath = path.join(
      userDataPath,
      'sessions',
      sessionId,
      'screenshots',
      filename
    );

    // Security: ensure the resolved path is within screenshots directory
    const screenshotsDir = path.join(userDataPath, 'sessions', sessionId, 'screenshots');
    if (!filePath.startsWith(screenshotsDir)) {
      callback({ error: -2 }); // NET_ERROR_FAILED
      return;
    }

    // Check if file exists
    if (!fs.existsSync(filePath)) {
      callback({ error: -6 }); // NET_ERROR_FILE_NOT_FOUND
      return;
    }

    callback(filePath);
  });
};

export const buildScreenshotUrl = (sessionId: string, filename: string): string => {
  return `app://${SCREENSHOT_HOST}/${sessionId}/${filename}`;
};
```

- [ ] **Step 2: 在 app ready 时注册协议**

```typescript
// src/main/index.ts
import { registerScreenshotProtocol } from './protocols/screenshotProtocol';

app.whenReady().then(() => {
  registerScreenshotProtocol(app.getPath('userData'));
  // ... rest of initialization
});
```

- [ ] **Step 3: 修改 CSP 支持 app:// 协议**

```html
<!-- src/renderer/index.html -->
<meta http-equiv="Content-Security-Policy" content="default-src 'self' *; script-src 'self' * blob: 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' *; img-src 'self' * blob: data: app:; media-src 'self' * blob: data:; worker-src 'self' blob:; connect-src 'self' * blob: data:;" />
```

- [ ] **Step 4: 运行测试**

```bash
pnpm tsc --noEmit
```

Expected: No TypeScript errors

- [ ] **Step 5: Commit**

```bash
git add src/main/protocols/screenshotProtocol.ts src/main/index.ts src/renderer/index.html
git commit -m "feat: add custom protocol for screenshot loading"
```

### Task 3: Update Screenshot Storage Path

**Files:**
- Modify: `src/renderer/application/domain/interview/flows/screenshotQuestionFlow.ts`
- Create: `src/main/screenshot/screenshotStorage.ts`
- Create: `src/main/screenshot/index.ts`
- Modify: `src/preload/api.ts` (添加 screenshot API)
- Modify: `src/preload/index.ts` (已包含在 api.ts 的修改中)

- [ ] **Step 1: 创建截图存储模块（main 进程）**

```typescript
// src/main/screenshot/screenshotStorage.ts
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';

export class ScreenshotStorage {
  private readonly basePath: string;

  constructor(customBasePath?: string) {
    this.basePath = customBasePath ?? app.getPath('userData');
  }

  private getSessionDir(sessionId: string): string {
    return path.join(this.basePath, 'sessions', sessionId, 'screenshots');
  }

  async saveScreenshot(
    sessionId: string,
    imageData: Uint8Array,
    format: string
  ): Promise<{ filePath: string; filename: string }> {
    const sessionDir = this.getSessionDir(sessionId);
    await fs.promises.mkdir(sessionDir, { recursive: true });

    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 10);
    const extension = format.replace('image/', '');
    const filename = `screenshot-${timestamp}-${random}.${extension}`;
    const filePath = path.join(sessionDir, filename);

    await fs.promises.writeFile(filePath, imageData);

    return { filePath, filename };
  }

  async deleteScreenshot(sessionId: string, filename: string): Promise<void> {
    const filePath = path.join(this.getSessionDir(sessionId), filename);
    try {
      await fs.promises.unlink(filePath);
    } catch {
      // File may not exist, ignore
    }
  }

  async deleteSessionScreenshots(sessionId: string): Promise<void> {
    const sessionDir = this.getSessionDir(sessionId);
    try {
      await fs.promises.rm(sessionDir, { recursive: true, force: true });
    } catch {
      // Directory may not exist, ignore
    }
  }

  getScreenshotPath(sessionId: string, filename: string): string {
    return path.join(this.getSessionDir(sessionId), filename);
  }
}

export const screenshotStorage = new ScreenshotStorage();
```

- [ ] **Step 2: 创建 IPC 接口**

```typescript
// src/main/screenshot/index.ts
import { ipcMain } from 'electron';
import { screenshotStorage } from './screenshotStorage';

export const registerScreenshotIpc = (): void => {
  ipcMain.handle('screenshot:save', async (_event, sessionId: string, imageData: Uint8Array, format: string) => {
    return screenshotStorage.saveScreenshot(sessionId, imageData, format);
  });

  ipcMain.handle('screenshot:delete', async (_event, sessionId: string, filename: string) => {
    await screenshotStorage.deleteScreenshot(sessionId, filename);
  });

  ipcMain.handle('screenshot:deleteSession', async (_event, sessionId: string) => {
    await screenshotStorage.deleteSessionScreenshots(sessionId);
  });
};

export { screenshotStorage } from './screenshotStorage';
```

- [ ] **Step 3: 在 main/index.ts 注册 IPC**

```typescript
import { registerScreenshotIpc } from './screenshot';
import { registerScreenshotProtocol } from './protocols/screenshotProtocol';

app.whenReady().then(() => {
  const userDataPath = app.getPath('userData');
  registerScreenshotProtocol(userDataPath);
  registerScreenshotIpc();
  // ... rest of initialization
});
```

- [ ] **Step 4: 更新 preload api.ts 暴露 API**

```typescript
// src/preload/api.ts
// 在 createPreloadAPI 函数中添加：
const screenshot = {
  save: async (sessionId: string, imageData: Uint8Array, format: string) =>
    ipcRenderer.invoke('screenshot:save', sessionId, imageData, format),
  delete: async (sessionId: string, filename: string) =>
    ipcRenderer.invoke('screenshot:delete', sessionId, filename),
  deleteSession: async (sessionId: string) =>
    ipcRenderer.invoke('screenshot:deleteSession', sessionId),
};

return {
  // ... existing APIs
  screenshot,
  // ...
};
```

- [ ] **Step 5: Commit**

```bash
git add src/main/screenshot/ src/preload/api.ts src/main/index.ts
git commit -m "feat: add screenshot storage module with session-scoped paths"
```

### Task 4: Update Session Delete to Cascade Delete Screenshots

**Files:**
- Modify: `src/main/interviewReplay/InterviewReplayStore.ts`

- [ ] **Step 1: 在 deleteSession 方法中级联删除截图**

```typescript
// src/main/interviewReplay/InterviewReplayStore.ts
import { screenshotStorage } from '../screenshot';

const deleteSession = async (id: string): Promise<boolean> => {
  // First, delete all screenshots for this session
  await screenshotStorage.deleteSessionScreenshots(id);

  // Then delete database records (cards will be cascade deleted by FK constraint)
  const stmt = db.prepare('DELETE FROM InterviewSessions WHERE id = ?');
  const result = stmt.run(id);
  return result.changes > 0;
};
```

- [ ] **Step 2: Commit**

```bash
git add src/main/interviewReplay/InterviewReplayStore.ts
git commit -m "feat: cascade delete screenshots when session is deleted"
```

### Task 5: Update Screenshot Flow for Immediate Display

**Files:**
- Create: `src/renderer/features/interview/screenshot/screenshotPreview.ts`
- Modify: `src/renderer/application/domain/interview/flows/screenshotQuestionFlow.ts`
- Modify: `src/renderer/features/interview/ui/pendingQuestion/PendingQuestionPanel.tsx`
- Modify: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx`

- [ ] **Step 1: 创建截图预览工具**

```typescript
// src/renderer/features/interview/screenshot/screenshotPreview.ts
export type ScreenshotPreview = {
  id: string; // 临时 ID
  dataUrl: string; // base64 预览
  imageData: Uint8Array; // 原始数据
  format: string;
};

export const captureScreenshotForPreview = async (
  captureFn: () => Promise<{ image: Uint8Array; format: string }>
): Promise<ScreenshotPreview> => {
  const screenshot = await captureFn();
  const base64 = Buffer.from(screenshot.image).toString('base64');
  const dataUrl = `data:${screenshot.format};base64,${base64}`;

  return {
    id: `preview-${Date.now()}`,
    dataUrl,
    imageData: screenshot.image,
    format: screenshot.format,
  };
};

export const saveScreenshotAndGetUrl = async (
  sessionId: string,
  preview: ScreenshotPreview
): Promise<string> => {
  const { filename } = await window.App.screenshot.save(
    sessionId,
    preview.imageData,
    preview.format
  );
  return `app://screenshots/${sessionId}/${filename}`;
};
```

- [ ] **Step 2: Pending Question 组件支持截图预览**

Pending Question 组件需要：
1. 接收 `screenshotPreviews: ScreenshotPreview[]` 属性
2. 用 `<img src={preview.dataUrl} />` 显示预览
3. 提供删除按钮（点击从列表移除）
4. 提供"重新截图"按钮

```typescript
// PendingQuestionPanel.tsx 伪代码
interface PendingQuestionPanelProps {
  question: string;
  screenshotPreviews: ScreenshotPreview[];
  onScreenshotAdd: (preview: ScreenshotPreview) => void;
  onScreenshotRemove: (id: string) => void;
  onSubmit: () => void;
}

// 显示预览列表
<div className="screenshot-previews">
  {screenshotPreviews.map(preview => (
    <div key={preview.id} className="screenshot-preview-item">
      <img src={preview.dataUrl} alt="Screenshot" />
      <button onClick={() => onScreenshotRemove(preview.id)}>删除</button>
    </div>
  ))}
</div>
```

- [ ] **Step 3: 发送流程整合**

用户点击"发送"时：
1. 保存所有截图到磁盘
2. 获取 `app://` URL 列表
3. 更新卡片状态显示图片
4. 发送 AI 请求

```typescript
// 发送流程伪代码
const handleSubmit = async () => {
  // 保存截图并获取 URL
  const screenshotUrls = await Promise.all(
    screenshotPreviews.map(preview =>
      saveScreenshotAndGetUrl(sessionId, preview)
    )
  );

  // 立即更新 UI 显示图片（使用 app:// URL）
  setCardInputImages(screenshotUrls);

  // 发送 AI 请求
  await sendQuestion({
    question,
    inputEvidence: screenshotUrls.map(url => ({
      kind: 'image',
      mime: 'image/png',
      source: 'screenshot',
      imageRef: url,
    })),
  });
};
```

- [ ] **Step 4: 更新 AnswerAreaResult 支持 app:// 协议**

```typescript
// AnswerAreaResult.tsx ImagePreview 组件
<img
  src={currentImage.startsWith('data:') || currentImage.startsWith('app:')
    ? currentImage
    : `file://${currentImage}`}
  alt={`Attached ${currentIndex + 1}`}
  className="h-full w-full object-contain"
/>
```

- [ ] **Step 5: Commit**

```bash
git add src/renderer/
git commit -m "feat: immediate screenshot preview and display with app protocol"
```

### Task 6: Add Tests

- [ ] **Step 1: 添加 screenshotStorage 测试**

```typescript
// src/main/screenshot/__tests__/screenshotStorage.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { ScreenshotStorage } from '../screenshotStorage';

describe('ScreenshotStorage', () => {
  const testBasePath = path.join(__dirname, 'test-screenshots');
  let storage: ScreenshotStorage;

  beforeEach(() => {
    storage = new ScreenshotStorage(testBasePath);
  });

  afterEach(async () => {
    await fs.promises.rm(testBasePath, { recursive: true, force: true });
  });

  it('should save screenshot to session directory', async () => {
    const imageData = Buffer.from('fake-image-data');
    const result = await storage.saveScreenshot('session-1', imageData, 'image/png');

    expect(result.filename).toMatch(/screenshot-\d+-\w+\.png/);
    expect(fs.existsSync(result.filePath)).toBe(true);
  });

  it('should delete session screenshots', async () => {
    const imageData = Buffer.from('fake-image-data');
    await storage.saveScreenshot('session-1', imageData, 'image/png');

    await storage.deleteSessionScreenshots('session-1');

    const sessionDir = path.join(testBasePath, 'sessions', 'session-1', 'screenshots');
    expect(fs.existsSync(sessionDir)).toBe(false);
  });
});
```

Run: `pnpm test src/main/screenshot/__tests__/screenshotStorage.test.ts`
Expected: PASS

- [ ] **Step 2: Commit**

```bash
git add src/main/screenshot/__tests__/
git commit -m "test: add screenshot storage tests"
```

### Task 7: Fix Final Token Usage Not Displaying

**Root Cause:** `finalTokenUsage` 数据在从 `InterviewCard` 到 `AnswerAreaResult` 的传递过程中丢失，可能是 `replayOverlayViewModel.ts` 或 `useInterviewOverlayCards.ts` 中没有正确传递。

**Files:**
- Modify: `src/renderer/features/replay/model/replayOverlayViewModel.ts`
- Modify: `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts`
- Modify: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx`（如有需要）

- [ ] **Step 1: 检查并修复 View Model 映射**

在 `replayOverlayViewModel.ts` 的 `toCardViewModel` 中确认 `finalTokenUsage` 被正确映射：

```typescript
const toCardViewModel = (
  card: InterviewCard,
  activeCardId: string | null
): CardViewModel => ({
  cardId: card.cardId,
  questionText: card.questionText,
  answer: toAnswerFromCard(card),
  ...(resolveReplayCardAnswerStatus(card)
    ? { answerStatus: resolveReplayCardAnswerStatus(card) }
    : {}),
  isActive: card.cardId === activeCardId,
  ...(card.inputImages ? { inputImages: card.inputImages } : {}),
  // 确保 finalTokenUsage 被传递
  ...(card.finalTokenUsage ? { finalTokenUsage: card.finalTokenUsage } : {}),
});
```

- [ ] **Step 2: 检查并修复 Answer 对象构建**

在 `useInterviewOverlayCards.ts` 的 `activeAnswer` useMemo 中确认 `finalTokenUsage` 被包含：

```typescript
const activeAnswer = useMemo(() => {
  if (!activeCard?.answer) return undefined;
  return {
    ...activeCard.answer,
    inputImages: activeCard.inputImages,
    finalTokenUsage: activeCard.finalTokenUsage, // 确保这一行存在
  };
}, [activeCard]);
```

- [ ] **Step 3: 验证 TokenUsageDisplay 组件接收正确数据**

在 `AnswerAreaResult.tsx` 中确认 `TokenUsageDisplay` 接收的是 `answer?.finalTokenUsage`：

```typescript
// 第 302 行附近
<TokenUsageDisplay usage={answer?.finalTokenUsage} />
```

- [ ] **Step 4: 添加调试日志（开发时临时使用）**

```typescript
// 在 AnswerAreaResult 组件中添加
console.log('AnswerAreaResult answer:', answer);
console.log('finalTokenUsage:', answer?.finalTokenUsage);
```

- [ ] **Step 5: 运行测试**

```bash
pnpm test src/renderer/features/interview/ui/answerArea/__tests__/AnswerArea.test.ts
```

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/renderer/features/replay/model/replayOverlayViewModel.ts
git add src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts
git commit -m "fix: ensure finalTokenUsage is passed through view model to AnswerAreaResult"
```

## Verification Checklist

- [ ] Ollama API 请求包含正确的 images 数组
- [ ] 图片使用 `app://` 协议加载，无 CSP 错误
- [ ] 截图保存在 `userData/sessions/{sessionId}/screenshots/`
- [ ] Session 删除时截图被级联删除
- [ ] 截图后立即在 Pending Question 显示预览
- [ ] 发送后保存到磁盘并立即显示（不等待 AI 回答）
- [ ] Final token usage 显示在卡片最下方
