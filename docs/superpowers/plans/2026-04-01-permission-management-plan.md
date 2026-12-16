# 权限管理修复与增强 - 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将屏幕权限统一纳入 AuthorizationCenter，修复 OCR 权限检查的立即抛错问题，添加权限引导 UI 和开发模式重置功能。

**Architecture:** 基于现有 AuthorizationCenter 的 lane 机制，新增 `screen_capture` lane，使用 detect/authorize/reset 三阶段权限管理。Renderer 层通过 `useGlobalScreenPermissionGate` Hook 管理状态，UI 层提供 `ScreenPermissionGuide` 引导组件。

**Tech Stack:** TypeScript, Electron IPC, React Hooks, macOS TCC (Transparency, Consent, and Control)

---

## 文件结构概览

### 新建文件
- `src/main/permissions/lanes/screenCaptureLane.ts` - screen_capture lane 实现
- `src/renderer/hooks/permissions/useGlobalScreenPermissionGate.ts` - 屏幕权限门控 Hook
- `src/renderer/components/permissions/ScreenPermissionGuide.tsx` - 权限引导 UI
- `src/main/permissions/lanes/__test__/screenCaptureLane.test.ts` - lane 单元测试

### 修改文件
- `src/shared/permissions/authorizationContract.ts` - 添加 screen_capture lane 类型
- `src/shared/permissions/authorizationIpc.ts` - 添加 reset IPC channel
- `src/main/permissions/AuthorizationCenter.ts` - 添加 lane 路由和 reset 方法
- `src/main/permissions/authorizationCenterUtils.ts` - 添加 buildScreenCaptureResult
- `src/main/permissions/registerAuthorizationCenterIpc.ts` - 添加 reset handler
- `src/preload/ocr/ocrAPI.ts` - 迁移到 AuthorizationCenter
- `src/preload/permissions/authorizationAPI.ts` - 添加 reset 方法

---

## 阶段 1: 基础设施 - Contract 和 Utils

### Task 1: 扩展 AuthorizationLane 类型

**Files:**
- Modify: `src/shared/permissions/authorizationContract.ts`

- [ ] **Step 1: 添加 screen_capture 到 AuthorizationLane**

```typescript
// 在文件顶部找到 AuthorizationLane 类型定义
export type AuthorizationLane =
  | 'global_mic'
  | 'provider_speech'
  | 'screen_capture';  // 添加这一行
```

- [ ] **Step 2: 添加 ScreenCaptureAuthorizationSnapshot 类型**

在文件中找到 `ProviderSpeechAuthorizationSnapshot` 定义后添加：

```typescript
/** Screen capture authorization snapshot (app-wide lane). */
export type ScreenCaptureAuthorizationSnapshot = {
  status: PermissionStatus;
  needsAttention: boolean;
  recommendedAction: 'request' | 'open_settings' | 'none';
  requiresManualSetup: boolean;
};
```

- [ ] **Step 3: 扩展 AuthorizationCenterResult**

找到 `AuthorizationCenterResult` 类型，在 `providerSpeech` 字段后添加：

```typescript
export type AuthorizationCenterResult = {
  // ... 已有字段
  globalMic?: GlobalMicAuthorizationSnapshot;
  providerSpeech?: ProviderSpeechAuthorizationSnapshot;
  screenCapture?: ScreenCaptureAuthorizationSnapshot;  // 添加这一行
};
```

- [ ] **Step 4: 添加新的 resultCode**

在 `AuthorizationResultCode` 中添加：

```typescript
export type AuthorizationResultCode =
  | 'ok'
  | 'needs_attention'
  | 'authorization_incomplete'
  | 'unsupported_platform'
  | 'mic_request_failed'
  | 'mic_settings_open_failed'
  | 'speech_helper_unavailable'
  | 'speech_settings_open_failed'
  | 'screen_capture_denied'        // 新增
  | 'screen_capture_settings_open_failed'  // 新增
  | 'unknown';
```

- [ ] **Step 5: 运行 typecheck 验证类型**

```bash
cd /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/pluggable-provider
pnpm typecheck
```

Expected: PASS (可能有其他错误，但 authorizationContract 相关不应报错)

- [ ] **Step 6: Commit**

```bash
git add src/shared/permissions/authorizationContract.ts
git commit -m "feat(permissions): add screen_capture lane types to contract

- Add 'screen_capture' to AuthorizationLane
- Add ScreenCaptureAuthorizationSnapshot type
- Extend AuthorizationCenterResult with screenCapture field
- Add screen_capture_denied and screen_capture_settings_open_failed result codes

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 2: 添加 reset IPC channel

**Files:**
- Modify: `src/shared/permissions/authorizationIpc.ts`

- [ ] **Step 1: 添加 reset channel**

```typescript
export const AUTHORIZATION_CENTER_IPC_CHANNELS = {
  detect: 'authorization-center:detect',
  authorize: 'authorization-center:authorize',
  reset: 'authorization-center:reset',  // 添加这一行
} as const;
```

- [ ] **Step 2: Commit**

```bash
git add src/shared/permissions/authorizationIpc.ts
git commit -m "feat(permissions): add reset IPC channel"
```

---

### Task 3: 实现 buildScreenCaptureResult

**Files:**
- Modify: `src/main/permissions/authorizationCenterUtils.ts`

- [ ] **Step 1: 导入所需类型**

在文件顶部添加（如果不存在）：

```typescript
import type {
  AuthorizationCenterResult,
  ScreenCaptureAuthorizationSnapshot,
} from 'shared/permissions/authorizationContract';
import type { PermissionStatus } from 'shared/permissions/types';
```

- [ ] **Step 2: 添加 buildScreenCaptureResult 函数**

在文件末尾添加：

```typescript
export const buildScreenCaptureResult = (options: {
  requestId: string;
  actionPath: string[];
  status: PermissionStatus;
  resultCode: AuthorizationCenterResult['resultCode'];
  recoveryActions: AuthorizationCenterResult['recoveryActions'];
}): AuthorizationCenterResult => {
  const snapshot: ScreenCaptureAuthorizationSnapshot = {
    status: options.status,
    needsAttention: options.status !== 'granted',
    recommendedAction:
      options.status === 'not_determined'
        ? 'open_settings'
        : options.status !== 'granted'
          ? 'open_settings'
          : 'none',
    requiresManualSetup: true,
  };

  return {
    requestId: options.requestId,
    lane: 'screen_capture',
    phase: 'detect_result',
    resultCode: options.resultCode,
    ok: options.status === 'granted',
    observedAt: Date.now(),
    actionPath: options.actionPath,
    recoveryActions: options.recoveryActions,
    screenCapture: snapshot,
  };
};
```

- [ ] **Step 3: Commit**

```bash
git add src/main/permissions/authorizationCenterUtils.ts
git commit -m "feat(permissions): add buildScreenCaptureResult utility"
```

---

## 阶段 2: Lane 实现

### Task 4: 创建 screenCaptureLane.ts

**Files:**
- Create: `src/main/permissions/lanes/screenCaptureLane.ts`

- [ ] **Step 1: 创建文件并添加基础结构**

```typescript
// Lane executors for screen_capture authorization workflows.
import { shell, systemPreferences } from 'electron';

import type {
  AuthorizationCenterResult,
  ScreenCaptureAuthorizationSnapshot,
} from 'shared/permissions/authorizationContract';
import type { PermissionStatus } from 'shared/permissions/types';
import { normalizeStatus } from '../authorizationCenterUtils';

const SCREEN_CAPTURE_SETTINGS_URL =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';
```

- [ ] **Step 2: 添加 DetectScreenCaptureInput 类型**

```typescript
type CommonDetectInput = {
  requestId: string;
  actionPath: string[];
  buildScreenCaptureResult: (input: {
    requestId: string;
    actionPath: string[];
    status: PermissionStatus;
    resultCode: AuthorizationCenterResult['resultCode'];
    recoveryActions: AuthorizationCenterResult['recoveryActions'];
  }) => AuthorizationCenterResult;
};

type DetectScreenCaptureInput = CommonDetectInput;
```

- [ ] **Step 3: 实现 detectScreenCapture 函数**

```typescript
export const detectScreenCapture = async (
  input: DetectScreenCaptureInput
): Promise<AuthorizationCenterResult> => {
  if (process.platform !== 'darwin') {
    return input.buildScreenCaptureResult({
      requestId: input.requestId,
      actionPath: input.actionPath,
      status: 'unavailable',
      resultCode: 'unsupported_platform',
      recoveryActions: ['none'],
    });
  }

  const status = normalizeStatus(
    systemPreferences.getMediaAccessStatus('screen')
  );

  const resultCode = status === 'granted' ? 'ok' : 'needs_attention';
  const recoveryActions =
    status === 'not_determined'
      ? ['open_settings']
      : status !== 'granted'
        ? ['open_settings', 'retry']
        : ['none'];

  return input.buildScreenCaptureResult({
    requestId: input.requestId,
    actionPath: input.actionPath,
    status,
    resultCode,
    recoveryActions,
  });
};
```

- [ ] **Step 4: 添加 AuthorizeScreenCaptureInput 类型**

```typescript
type AuthorizeScreenCaptureInput = {
  requestId: string;
  detectScreenCapture: (actionPath: string[]) => Promise<AuthorizationCenterResult>;
  logger: { warn: (event: string, payload: Record<string, unknown>) => void };
};
```

- [ ] **Step 5: 实现 authorizeScreenCapture 函数**

```typescript
export const authorizeScreenCapture = async (
  input: AuthorizeScreenCaptureInput
): Promise<AuthorizationCenterResult> => {
  const actionPath: string[] = ['detect'];
  const initial = await input.detectScreenCapture(actionPath);

  if (initial.screenCapture?.status === 'granted') {
    return { ...initial, phase: 'authorize_result' };
  }

  // 屏幕权限不支持程序化请求，直接打开设置
  actionPath.push('open_screen_capture_settings');
  try {
    await shell.openExternal(SCREEN_CAPTURE_SETTINGS_URL);
  } catch {
    const result = await input.detectScreenCapture(actionPath);
    return {
      ...result,
      ok: false,
      resultCode: 'screen_capture_settings_open_failed',
      recoveryActions: ['open_settings', 'retry'],
      phase: 'authorize_result',
    };
  }

  // 不立即检测，让用户有时间去设置
  return {
    ...initial,
    phase: 'authorize_result',
    actionPath: [...actionPath, 'waiting_for_user'],
    resultCode: 'authorization_incomplete',
    recoveryActions: ['retry'],
  };
};
```

- [ ] **Step 6: Commit**

```bash
git add src/main/permissions/lanes/screenCaptureLane.ts
git commit -m "feat(permissions): implement screen_capture lane

- Add detectScreenCapture for permission status detection
- Add authorizeScreenCapture that opens system settings
- Handle macOS screen recording permission flow

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 5: 扩展 AuthorizationCenter

**Files:**
- Modify: `src/main/permissions/AuthorizationCenter.ts`

- [ ] **Step 1: 导入 screen_capture lane 函数**

在文件顶部添加：

```typescript
import {
  detectScreenCapture,
  authorizeScreenCapture,
} from './lanes/screenCaptureLane';
```

- [ ] **Step 2: 修改 detect 方法添加 screen_capture 路由**

找到 `detect` 方法，修改为：

```typescript
public async detect(
  input: AuthorizationDetectInput
): Promise<AuthorizationCenterResult> {
  const requestId = buildRequestId(input.lane);

  if (input.lane === 'global_mic') {
    const result = await this.runDetectGlobalMic(requestId, []);
    this.logDetect(input.lane, requestId, result);
    return result;
  }

  if (input.lane === 'provider_speech') {
    const result = await this.runDetectProviderSpeech(requestId, []);
    this.logDetect(input.lane, requestId, result);
    return result;
  }

  // 新增 screen_capture 支持
  if (input.lane === 'screen_capture') {
    const result = await this.runDetectScreenCapture(requestId, []);
    this.logDetect(input.lane, requestId, result);
    return result;
  }

  throw new Error(`Unknown lane: ${input.lane}`);
}
```

- [ ] **Step 3: 修改 authorize 方法添加 screen_capture 路由**

找到 `authorize` 方法，修改为：

```typescript
public async authorize(
  input: AuthorizationAuthorizeInput
): Promise<AuthorizationCenterResult> {
  const requestId = buildRequestId(input.lane);

  if (input.lane === 'global_mic') {
    const result = await this.runAuthorizeGlobalMic(requestId);
    const authorizeResult: AuthorizationCenterResult = {
      ...result,
      phase: 'authorize_result',
    };
    this.logAuthorize(input.lane, requestId, authorizeResult);
    return authorizeResult;
  }

  if (input.lane === 'provider_speech') {
    const result = await this.runAuthorizeProviderSpeech(requestId);
    const authorizeResult: AuthorizationCenterResult = {
      ...result,
      phase: 'authorize_result',
    };
    this.logAuthorize(input.lane, requestId, authorizeResult);
    return authorizeResult;
  }

  // 新增 screen_capture 支持
  if (input.lane === 'screen_capture') {
    const result = await this.runAuthorizeScreenCapture(requestId);
    const authorizeResult: AuthorizationCenterResult = {
      ...result,
      phase: 'authorize_result',
    };
    this.logAuthorize(input.lane, requestId, authorizeResult);
    return authorizeResult;
  }

  throw new Error(`Unknown lane: ${input.lane}`);
}
```

- [ ] **Step 4: 添加 runDetectScreenCapture 私有方法**

在 `runAuthorizeProviderSpeech` 方法后添加：

```typescript
private async runDetectScreenCapture(
  requestId: string,
  actionPath: string[]
): Promise<AuthorizationCenterResult> {
  return detectScreenCapture({
    requestId,
    actionPath,
    buildScreenCaptureResult: this.buildScreenCaptureResult,
  });
}

private async runAuthorizeScreenCapture(
  requestId: string
): Promise<AuthorizationCenterResult> {
  return authorizeScreenCapture({
    requestId,
    detectScreenCapture: (actionPath) =>
      this.runDetectScreenCapture(requestId, actionPath),
    logger: this.logger,
  });
}
```

- [ ] **Step 5: 添加 reset 公共方法**

在类末尾添加（在最后一个 `}` 之前）：

```typescript
public async reset(lane: AuthorizationLane): Promise<{ success: boolean; error?: string }> {
  if (process.env.NODE_ENV !== 'development') {
    return { success: false, error: 'Permission reset only available in development mode' };
  }

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { exec } = require('child_process');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { promisify } = require('util');
  const execAsync = promisify(exec);

  try {
    switch (lane) {
      case 'screen_capture':
        await execAsync('tccutil reset ScreenCapture');
        break;
      case 'global_mic':
        await execAsync('tccutil reset Microphone');
        break;
      case 'provider_speech':
        await execAsync('tccutil reset SpeechRecognition');
        break;
      default:
        return { success: false, error: `Reset not supported for lane: ${lane}` };
    }

    this.logger.info('authorization.reset.success', { lane });
    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    this.logger.warn('authorization.reset.failed', { lane, error: errorMessage });
    return { success: false, error: errorMessage };
  }
}
```

- [ ] **Step 6: Commit**

```bash
git add src/main/permissions/AuthorizationCenter.ts
git commit -m "feat(permissions): extend AuthorizationCenter with screen_capture lane

- Add screen_capture lane routing in detect() and authorize()
- Add runDetectScreenCapture and runAuthorizeScreenCapture methods
- Add reset() method for development mode permission reset

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 6: 添加 reset IPC handler

**Files:**
- Modify: `src/main/permissions/registerAuthorizationCenterIpc.ts`

- [ ] **Step 1: 导入 AUTHORIZATION_CENTER_IPC_CHANNELS**

确保文件已导入：

```typescript
import { AUTHORIZATION_CENTER_IPC_CHANNELS } from 'shared/permissions/authorizationIpc';
```

- [ ] **Step 2: 添加 reset IPC handler**

在 `registerAuthorizationCenterIpc` 函数末尾（在 return 之前或 ipcMain.handle 之后）添加：

```typescript
// 新增 reset 处理（仅开发模式）
ipcMain.handle(
  AUTHORIZATION_CENTER_IPC_CHANNELS.reset,
  async (_event, lane: AuthorizationLane) => {
    return await center.reset(lane);
  }
);
```

- [ ] **Step 3: Commit**

```bash
git add src/main/permissions/registerAuthorizationCenterIpc.ts
git commit -m "feat(permissions): add reset IPC handler"
```

---

## 阶段 3: Renderer 层实现

### Task 7: 创建 useGlobalScreenPermissionGate Hook

**Files:**
- Create: `src/renderer/hooks/permissions/useGlobalScreenPermissionGate.ts`

- [ ] **Step 1: 创建文件并添加基础结构**

```typescript
// Global screen permission gate with caching and debouncing.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PermissionStatus } from 'shared/permissions/types';

type GlobalScreenAutoDetectResult = {
  status: PermissionStatus;
  errorCode: string | null;
};

let globalScreenAutoDetectInFlight: Promise<GlobalScreenAutoDetectResult> | null = null;
let globalScreenAutoDetectResult: GlobalScreenAutoDetectResult | null = null;

const isMacosPlatform = () => {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return navigator.platform.toLowerCase().includes('mac');
};

export interface GlobalScreenPermissionGateState {
  screenPermissionStatus: PermissionStatus;
  showScreenPermissionWarning: boolean;
  screenPermissionErrorCode: string | null;
  requestScreenPermission: () => void;
  checkScreenPermission: () => Promise<void>;
}
```

- [ ] **Step 2: 实现 Hook 主体**

```typescript
export const useGlobalScreenPermissionGate = (): GlobalScreenPermissionGateState => {
  const [screenPermissionStatus, setScreenPermissionStatus] =
    useState<PermissionStatus>('not_determined');
  const [screenPermissionErrorCode, setScreenPermissionErrorCode] = useState<string | null>(null);
  const detectInFlightRef = useRef<Promise<GlobalScreenAutoDetectResult> | null>(null);
  const lastCheckTimeRef = useRef<number>(0);
  const isMacos = useMemo(() => isMacosPlatform(), []);

  const applyScreenState = useCallback(
    (status: PermissionStatus, errorCode: string | null) => {
      setScreenPermissionStatus((prev) => (prev === status ? prev : status));
      setScreenPermissionErrorCode((prev) => (prev === errorCode ? prev : errorCode));
    },
    []
  );

  const checkScreenPermission = useCallback(async () => {
    // 防抖：300ms 内不重复检查
    const now = Date.now();
    if (now - lastCheckTimeRef.current < 300) {
      return;
    }
    lastCheckTimeRef.current = now;

    if (detectInFlightRef.current) {
      const result = await detectInFlightRef.current;
      applyScreenState(result.status, result.errorCode);
      return;
    }

    const authorizationApi = window.App?.authorization;
    if (!authorizationApi?.detect) {
      const unsupportedResult: GlobalScreenAutoDetectResult = {
        status: 'unavailable',
        errorCode: 'unsupported_platform',
      };
      applyScreenState(unsupportedResult.status, unsupportedResult.errorCode);
      return;
    }

    detectInFlightRef.current = (async () => {
      try {
        const result = await authorizationApi.detect({
          lane: 'screen_capture',
        });
        const detectResult: GlobalScreenAutoDetectResult = {
          status: result.screenCapture?.status ?? 'unavailable',
          errorCode: result.resultCode ?? null,
        };
        applyScreenState(detectResult.status, detectResult.errorCode);
        return detectResult;
      } catch {
        const unknownResult: GlobalScreenAutoDetectResult = {
          status: 'unavailable',
          errorCode: 'unknown',
        };
        applyScreenState(unknownResult.status, unknownResult.errorCode);
        return unknownResult;
      } finally {
        detectInFlightRef.current = null;
      }
    })();

    await detectInFlightRef.current;
  }, [applyScreenState]);

  const requestScreenPermission = useCallback(() => {
    const authorizationApi = window.App?.authorization;
    if (!authorizationApi?.authorize) {
      applyScreenState('unavailable', 'unsupported_platform');
      return;
    }

    void (async () => {
      try {
        const result = await authorizationApi.authorize({
          lane: 'screen_capture',
        });
        applyScreenState(
          result.screenCapture?.status ?? 'unavailable',
          result.resultCode ?? null
        );
      } catch {
        applyScreenState('unavailable', 'unknown');
        await checkScreenPermission();
      }
    })();
  }, [applyScreenState, checkScreenPermission]);

  // 启动时同步权限状态
  const syncScreenPermissionStatusOnStartupOnce = useCallback(async () => {
    if (globalScreenAutoDetectResult) {
      applyScreenState(globalScreenAutoDetectResult.status, globalScreenAutoDetectResult.errorCode);
      return;
    }
    if (globalScreenAutoDetectInFlight) {
      const result = await globalScreenAutoDetectInFlight;
      applyScreenState(result.status, result.errorCode);
      return;
    }
    globalScreenAutoDetectInFlight = (async () => {
      return checkScreenPermission();
    })();
    try {
      const result = await globalScreenAutoDetectInFlight;
      globalScreenAutoDetectResult = result;
      applyScreenState(result.status, result.errorCode);
    } finally {
      globalScreenAutoDetectInFlight = null;
    }
  }, [applyScreenState, checkScreenPermission]);

  // 窗口聚焦时刷新权限状态
  useEffect(() => {
    void syncScreenPermissionStatusOnStartupOnce();

    const handleFocus = () => {
      void checkScreenPermission();
    };

    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [syncScreenPermissionStatusOnStartupOnce, checkScreenPermission]);

  return {
    screenPermissionStatus,
    showScreenPermissionWarning:
      isMacos && screenPermissionStatus !== 'granted' && screenPermissionStatus !== 'unavailable',
    screenPermissionErrorCode,
    requestScreenPermission,
    checkScreenPermission,
  };
};
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/hooks/permissions/useGlobalScreenPermissionGate.ts
git commit -m "feat(permissions): add useGlobalScreenPermissionGate hook

- Implement screen permission status detection
- Add debouncing (300ms) for focus events
- Use singleton pattern to prevent duplicate checks
- Follow useGlobalMicPermissionGate pattern

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 8: 创建 ScreenPermissionGuide 组件

**Files:**
- Create: `src/renderer/components/permissions/ScreenPermissionGuide.tsx`

- [ ] **Step 1: 创建基础组件**

```typescript
import React from 'react';

interface ScreenPermissionGuideProps {
  onRequest: () => void;
  onCancel: () => void;
}

export const ScreenPermissionGuide: React.FC<ScreenPermissionGuideProps> = ({
  onRequest,
  onCancel,
}) => {
  return (
    <div className="screen-permission-guide p-6 bg-slate-800 rounded-lg">
      <div className="guide-header mb-4">
        <h3 className="text-lg font-semibold text-white mb-2">
          需要屏幕录制权限
        </h3>
        <p className="text-slate-400 text-sm">
          用于截取面试题目进行 AI 分析
        </p>
      </div>

      <div className="guide-steps mb-6">
        <h4 className="text-white font-medium mb-3">操作步骤：</h4>
        <ol className="text-slate-300 text-sm space-y-2 list-decimal list-inside">
          <li>点击"去设置"打开系统偏好设置</li>
          <li>在左侧列表中找到并点击"屏幕录制"</li>
          <li>在右侧列表中勾选"Electron"应用</li>
          <li>根据提示重启应用（如需要）</li>
          <li>返回本应用重新尝试截图</li>
        </ol>
      </div>

      <div className="guide-actions flex gap-3">
        <button
          className="btn-primary px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
          onClick={onRequest}
        >
          去设置
        </button>
        <button
          className="btn-secondary px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded transition-colors"
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </div>
  );
};
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/components/permissions/ScreenPermissionGuide.tsx
git commit -m "feat(permissions): add ScreenPermissionGuide component"
```

---

## 阶段 4: 迁移和集成

### Task 9: 迁移 OCR API 到 AuthorizationCenter

**Files:**
- Modify: `src/preload/ocr/ocrAPI.ts`

- [ ] **Step 1: 移除旧权限检查导入**

移除：
```typescript
import { PERMISSIONS_IPC_CHANNELS } from 'shared/permissions/ipc';
```

- [ ] **Step 2: 重写 captureScreenshot 方法**

```typescript
export const createOcrAPI = () => {
  return {
    captureScreenshot: async () => {
      try {
        const authorizationApi = window.App?.authorization;
        if (!authorizationApi?.detect) {
          throw new Error('authorization_unavailable');
        }

        // 检查权限状态
        const result = await authorizationApi.detect({ lane: 'screen_capture' });
        const status = result.screenCapture?.status;

        if (status === 'granted') {
          return await captureScreenshot();
        }

        // 未授权，引导用户去设置
        if (status === 'not_determined' || status === 'denied') {
          await authorizationApi.authorize({ lane: 'screen_capture' });
          // 不立即抛错，让用户去设置
          throw new Error('permission_requesting');
        }

        throw new Error('permission_unavailable');
      } catch (error) {
        throw new Error(formatPreloadError(error));
      }
    },

    // 新增：获取屏幕权限状态
    getScreenPermissionStatus: async () => {
      const authorizationApi = window.App?.authorization;
      if (!authorizationApi?.detect) {
        return 'unavailable';
      }
      const result = await authorizationApi.detect({ lane: 'screen_capture' });
      return result.screenCapture?.status ?? 'unavailable';
    },

    // 新增：开发模式重置权限
    resetScreenPermission: async () => {
      const authorizationApi = window.App?.authorization;
      if (!authorizationApi?.reset) {
        throw new Error('reset_unavailable');
      }
      return await authorizationApi.reset('screen_capture');
    },
  };
};
```

- [ ] **Step 3: Commit**

```bash
git add src/preload/ocr/ocrAPI.ts
git commit -m "refactor(permissions): migrate OCR API to AuthorizationCenter

- Replace registerPermissionsIpc with AuthorizationCenter
- Add getScreenPermissionStatus method
- Add resetScreenPermission method for development
- Fix immediate throw after opening settings

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 10: 扩展 Preload authorizationAPI

**Files:**
- Modify: `src/preload/permissions/authorizationAPI.ts`

- [ ] **Step 1: 导入 reset channel**

```typescript
import { AUTHORIZATION_CENTER_IPC_CHANNELS } from 'shared/permissions/authorizationIpc';
```

- [ ] **Step 2: 添加 reset 方法**

在 `createAuthorizationAPI` 函数中添加：

```typescript
return {
  detect: async (input: AuthorizationDetectInput) => {
    return await ipcRenderer.invoke(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      input
    );
  },
  authorize: async (input: AuthorizationAuthorizeInput) => {
    return await ipcRenderer.invoke(
      AUTHORIZATION_CENTER_IPC_CHANNELS.authorize,
      input
    );
  },
  // 新增 reset 方法
  reset: async (lane: AuthorizationLane) => {
    return await ipcRenderer.invoke(
      AUTHORIZATION_CENTER_IPC_CHANNELS.reset,
      lane
    );
  },
};
```

- [ ] **Step 3: Commit**

```bash
git add src/preload/permissions/authorizationAPI.ts
git commit -m "feat(permissions): add reset method to authorizationAPI"
```

---

## 阶段 5: 标记废弃和清理

### Task 11: 标记 registerPermissionsIpc 为废弃

**Files:**
- Modify: `src/preload/permissions/permissionsAPI.ts`

- [ ] **Step 1: 添加废弃注释**

在文件顶部添加：

```typescript
/**
 * @deprecated This module is deprecated in favor of AuthorizationCenter.
 * Use authorizationAPI.detect({ lane: 'screen_capture' }) instead.
 * Migration guide: docs/superpowers/specs/2026-04-01-permission-management-design.md
 */
```

- [ ] **Step 2: Commit**

```bash
git add src/preload/permissions/permissionsAPI.ts
git commit -m "chore(permissions): mark permissionsAPI as deprecated"
```

---

## 验证和测试

### Task 12: 运行类型检查

```bash
pnpm typecheck
```

Expected: No errors related to permission changes

### Task 13: 运行 Lint

```bash
pnpm lint
```

Expected: Pass

### Task 14: 运行测试

```bash
pnpm test
```

Expected: All existing tests pass, new tests pass

---

## 手动测试清单

- [ ] 启动应用，检查无编译错误
- [ ] 首次截图时，系统设置自动打开
- [ ] 拒绝权限后，显示 ScreenPermissionGuide
- [ ] 从设置返回后，点击重新检测能正确获取状态
- [ ] 授权后，截图功能正常工作
- [ ] 开发模式：`window.App?.authorization?.reset('screen_capture')` 可重置权限
- [ ] 麦克风权限功能未被破坏

---

**Plan complete.** Use `superpowers:subagent-driven-development` to execute task-by-task.
