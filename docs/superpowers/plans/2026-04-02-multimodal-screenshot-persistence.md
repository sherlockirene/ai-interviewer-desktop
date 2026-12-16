# 多模态截图持久化实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复多模态截图的 4 个问题：Ollama 空图片数组、CSP 阻止 file://、临时路径改为持久化存储、截图立即显示，以及 final token 不显示

**Architecture:** 使用 Electron 自定义协议 `app://` 加载本地截图，截图保存在 `userData/sessions/{sessionId}/screenshots/`，Pending Question 阶段显示 base64 预览，发送后保存并切换为协议 URL

**Tech Stack:** TypeScript, Electron, React, SQLite

---

## File Structure

### 新建文件
- `src/main/protocols/screenshotProtocol.ts` - 自定义 app:// 协议处理器
- `src/main/screenshot/screenshotStorage.ts` - 截图存储管理
- `src/main/screenshot/index.ts` - IPC 接口注册
- `src/renderer/features/interview/screenshot/screenshotPreview.ts` - 截图预览工具

### 修改文件
- `src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts` - 修复图片提取逻辑
- `src/main/index.ts` - 注册协议和 IPC
- `src/renderer/index.html` - 修改 CSP 支持 app:// 协议
- `src/preload/api.ts` - 暴露 screenshot API
- `src/main/interviewReplay/InterviewReplayStore.ts` - 级联删除截图
- `src/renderer/application/domain/interview/flows/screenshotQuestionFlow.ts` - 更新截图流程
- `src/renderer/features/interview/ui/pendingQuestion/PendingQuestionPanel.tsx` - 显示截图预览
- `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx` - 支持 app:// 协议

---

## Task 1: Fix Ollama Empty Images Array

**Files:**
- Modify: `src/lib/ai/requestComposers/composeStructuredAnswerRequest.ts`
- Test: `src/lib/ai/requestComposers/__tests__/composeStructuredAnswerRequest.test.ts`

- [ ] **Step 1: 运行现有测试确认基准状态**

Run: `pnpm test src/lib/ai/requestComposers/__tests__/composeStructuredAnswerRequest.test.ts`
Expected: PASS (确认现有功能正常)

- [ ] **Step 2: 添加失败测试 - 验证 messagesOverride 时图片不丢失**

在测试文件中添加：

```typescript
it('should extract images from inputEvidence even when messagesOverride is provided', () => {
  const input: ComposeAiRequestInput = {
    systemPrompt: 'System prompt',
    input: {
      question: 'Explain this image',
      inputEvidence: [
        {
          kind: 'image',
          mime: 'image/png',
          source: 'screenshot',
          imageRef: '/path/to/screenshot.png',
        },
      ],
    },
    messagesOverride: [
      { role: 'system', content: 'Override system' },
      { role: 'user', content: 'User question' },
    ],
  };

  const result = composeStructuredAnswerRequest(input);

  const userMessage = result.normalizedMessages.find(m => m.role === 'user');
  expect(userMessage?.images).toEqual(['/path/to/screenshot.png']);
});
```

Run: `pnpm test src/lib/ai/requestComposers/__tests__/composeStructuredAnswerRequest.test.ts`
Expected: FAIL - 图片未包含在结果中

- [ ] **Step 3: 修复 composeOverrideMessages 函数**

修改 `composeOverrideMessages` 函数，确保无论是否有 `messagesOverride` 都正确处理图片：

```typescript
const composeOverrideMessages = (input: ComposeAiRequestInput): AiMessage[] => {
  // 从 inputEvidence 提取图片路径
  const imageEvidence = input.input.inputEvidence?.filter(
    (e): e is AiQuestionImageEvidence => e.kind === 'image'
  );
  const imagePaths = imageEvidence?.map(e => e.imageRef) ?? [];

  const overrideMessages = input.messagesOverride;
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

- [ ] **Step 4: 运行测试验证修复**

Run: `pnpm test src/lib/ai/requestComposers/__tests__/composeStructuredAnswerRequest.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/ai/requestComposers/
git commit -m "fix: ensure images are extracted from inputEvidence even with messagesOverride"
```

---

## Task 2: Register Custom Protocol for Screenshots

**Files:**
- Create: `src/main/protocols/screenshotProtocol.ts`
- Modify: `src/main/index.ts`
- Modify: `src/renderer/index.html`

- [ ] **Step 1: 创建协议处理器**

创建 `src/main/protocols/screenshotProtocol.ts`：

```typescript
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
    const filename = filenameParts.join('/');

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

- [ ] **Step 2: 在 main/index.ts 注册协议**

修改 `src/main/index.ts`，在 `app.whenReady()` 中添加：

```typescript
import { registerScreenshotProtocol } from './protocols/screenshotProtocol';

app.whenReady().then(() => {
  const userDataPath = app.getPath('userData');
  registerScreenshotProtocol(userDataPath);
  // ... rest of initialization
});
```

- [ ] **Step 3: 修改 CSP 支持 app:// 协议**

修改 `src/renderer/index.html`，将 meta 标签改为：

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self' *; script-src 'self' * blob: 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' *; img-src 'self' * blob: data: app:; media-src 'self' * blob: data:; worker-src 'self' blob:; connect-src 'self' * blob: data:;" />
```

- [ ] **Step 4: 运行 TypeScript 检查**

Run: `pnpm tsc --noEmit 2>&1 | grep -E "(screenshotProtocol|main/index)" || echo "No errors in modified files"`
Expected: No TypeScript errors

- [ ] **Step 5: Commit**

```bash
git add src/main/protocols/screenshotProtocol.ts src/main/index.ts src/renderer/index.html
git commit -m "feat: add custom app:// protocol for screenshot loading"
```

---

## Task 3: Update Screenshot Storage Path

**Files:**
- Create: `src/main/screenshot/screenshotStorage.ts`
- Create: `src/main/screenshot/index.ts`
- Modify: `src/preload/api.ts`
- Modify: `src/main/index.ts`

- [ ] **Step 1: 创建截图存储模块**

创建 `src/main/screenshot/screenshotStorage.ts`：

```typescript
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

创建 `src/main/screenshot/index.ts`：

```typescript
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

修改 `src/main/index.ts`：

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

修改 `src/preload/api.ts`，在 `createPreloadAPI` 函数中添加：

```typescript
import { ipcRenderer } from 'electron';

// ... existing imports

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

---

## Task 4: Update Session Delete to Cascade Delete Screenshots

**Files:**
- Modify: `src/main/interviewReplay/InterviewReplayStore.ts`

- [ ] **Step 1: 修改 deleteSession 方法**

在 `src/main/interviewReplay/InterviewReplayStore.ts` 中：

```typescript
import { screenshotStorage } from '../screenshot';

// 在 deleteSession 函数中：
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

---

## Task 5: Update Screenshot Flow for Immediate Display

**Files:**
- Create: `src/renderer/features/interview/screenshot/screenshotPreview.ts`
- Modify: `src/renderer/application/domain/interview/flows/screenshotQuestionFlow.ts`
- Modify: `src/renderer/features/interview/ui/pendingQuestion/PendingQuestionPanel.tsx`
- Modify: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx`

- [ ] **Step 1: 创建截图预览工具**

创建 `src/renderer/features/interview/screenshot/screenshotPreview.ts`：

```typescript
export type ScreenshotPreview = {
  id: string;
  dataUrl: string;
  imageData: Uint8Array;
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

- [ ] **Step 2: 更新 PendingQuestionPanel 支持截图预览**

修改 `src/renderer/features/interview/ui/pendingQuestion/PendingQuestionPanel.tsx`：

添加 props：
```typescript
interface PendingQuestionPanelProps {
  question: string;
  screenshotPreviews: ScreenshotPreview[];
  onScreenshotAdd: (preview: ScreenshotPreview) => void;
  onScreenshotRemove: (id: string) => void;
  onSubmit: () => void;
}
```

在渲染部分添加预览列表：
```tsx
{screenshotPreviews.length > 0 && (
  <div className="screenshot-previews mt-3">
    {screenshotPreviews.map(preview => (
      <div key={preview.id} className="screenshot-preview-item relative inline-block mr-2">
        <img
          src={preview.dataUrl}
          alt="Screenshot"
          className="w-24 h-24 object-cover rounded-lg border border-zinc-700"
        />
        <button
          onClick={() => onScreenshotRemove(preview.id)}
          className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full text-white text-xs"
        >
          ×
        </button>
      </div>
    ))}
  </div>
)}
```

- [ ] **Step 3: 更新发送流程整合**

修改调用截图流程的地方（如 `screenshotQuestionFlow.ts` 的调用者），在用户点击发送时：

```typescript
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

修改 `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx` 的 ImagePreview 组件：

```typescript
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

---

## Task 6: Add Tests for Screenshot Storage

**Files:**
- Create: `src/main/screenshot/__tests__/screenshotStorage.test.ts`

- [ ] **Step 1: 创建测试文件**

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

- [ ] **Step 2: 运行测试**

Run: `pnpm test src/main/screenshot/__tests__/screenshotStorage.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/main/screenshot/__tests__/
git commit -m "test: add screenshot storage tests"
```

---

## Task 7: Fix Final Token Usage Not Displaying

**Files:**
- Modify: `src/renderer/features/replay/model/replayOverlayViewModel.ts`
- Modify: `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts`

- [ ] **Step 1: 检查 replayOverlayViewModel.ts**

确认 `toCardViewModel` 正确映射 `finalTokenUsage`：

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

- [ ] **Step 2: 检查 useInterviewOverlayCards.ts**

确认 `activeAnswer` 包含 `finalTokenUsage`：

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

- [ ] **Step 3: 添加调试日志定位问题（临时）**

在 `AnswerAreaResult.tsx` 组件中添加：

```typescript
// 在组件开头添加
console.log('AnswerAreaResult answer:', answer);
console.log('finalTokenUsage:', answer?.finalTokenUsage);
```

- [ ] **Step 4: 检查 aiStreamFlow.ts 是否正确传递 usage**

确认在 `handleReplayAiRequestAnswer` 中正确传递：

```typescript
await replayService.updateCard(resolvedSessionId, targetCardId, {
  questionText: question,
  answerText: formatAnswerText(answerView),
  summary: answerView.summary,
  keyPoints: answerView.keyPoints,
  explanation: answerView.explanation,
  reasoning: answerView.reasoning,
  inputImages,
  finalTokenUsage: answerView.usage, // 确保这一行存在
});
```

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/replay/model/replayOverlayViewModel.ts
if [ -f src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts ]; then
  git add src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts
fi
git commit -m "fix: ensure finalTokenUsage is passed through view model"
```

---

## Verification

完成所有任务后，运行以下命令验证：

```bash
# TypeScript 检查
pnpm tsc --noEmit

# 运行相关测试
pnpm test src/lib/ai/requestComposers/__tests__/composeStructuredAnswerRequest.test.ts
pnpm test src/main/screenshot/__tests__/screenshotStorage.test.ts
pnpm test src/main/interviewReplay/__tests__/

# 启动应用验证功能
pnpm dev
```

**手动验证清单：**
- [ ] 截图后 Ollama 请求包含正确的 images 数组
- [ ] 图片使用 `app://` 协议加载，无 CSP 错误
- [ ] 截图保存在 `userData/sessions/{sessionId}/screenshots/`
- [ ] Session 删除时截图被级联删除
- [ ] 截图后立即在 Pending Question 显示预览
- [ ] 发送后保存到磁盘并立即显示（不等待 AI 回答）
- [ ] Final token usage 显示在卡片最下方
