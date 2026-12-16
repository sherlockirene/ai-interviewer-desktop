# 统一权限中心设计方案

**日期**: 2026-04-01
**主题**: 权限管理修复与增强
**状态**: 已批准，已更新（根据审查反馈补充）

---

## 更新记录

### 2026-04-01 审查后更新

根据 spec-document-reviewer 反馈，补充以下内容：

1. **补充 `buildScreenCaptureResult` 实现** (第 4.2 节)
   - 添加了完整的 result builder 函数实现

2. **补充 AuthorizationCenter 路由扩展** (第 4.2 节后)
   - 展示了如何在 `detect` 和 `authorize` 方法中添加新 lane 路由
   - 添加了 `runDetectScreenCapture` 和 `runAuthorizeScreenCapture` 私有方法

3. **补充 IPC Channel 扩展** (第 4.6 节)
   - 添加了 `reset` IPC channel 定义
   - 展示了 `registerAuthorizationCenterIpc` 中的 reset 处理

4. **优化 Hook 实现** (第 4.3 节)
   - 添加单例缓存模式，与 `useGlobalMicPermissionGate` 保持一致
   - 添加防抖机制 (300ms)，避免窗口聚焦时重复检查
   - 添加 `applyScreenState` 优化渲染

---

## 1. 背景与问题

### 1.1 当前问题

当前应用存在两个独立的权限管理系统：

1. **AuthorizationCenter** (`src/main/permissions/AuthorizationCenter.ts`)
   - 处理 `global_mic` 和 `provider_speech` lane
   - 提供完整的 detect/authorize 流程
   - 有详细的错误处理和恢复动作

2. **registerPermissionsIpc** (`src/main/permissions/registerPermissionsIpc.ts`)
   - 处理基础权限（screen/microphone/speech）
   - 功能简单，缺少完整的引导流程
   - **问题**：OCR 截图权限检查在打开设置页后立即抛错，没有给用户时间去开启权限

### 1.2 具体问题

**OCR 权限检查缺陷** (`src/preload/ocr/ocrAPI.ts`):
```typescript
if (status !== 'granted' && status !== 'unavailable') {
  const requested = await ipcRenderer.invoke(PERMISSIONS_IPC_CHANNELS.request, 'screen');
  if (requested !== 'granted') {
    await ipcRenderer.invoke(PERMISSIONS_IPC_CHANNELS.openSettings, 'screen');
    throw new Error('permission_denied');  // ❌ 立即抛错，用户来不及操作
  }
}
```

### 1.3 缺失功能

- 缺少 `useGlobalScreenPermissionGate` Hook 用于屏幕权限管理
- 缺少权限状态监控（窗口聚焦时刷新）
- 缺少权限重置功能（开发模式调试）
- 缺少权限引导 UI

---

## 2. 设计目标

1. **统一架构**：将所有权限管理统一到 `AuthorizationCenter`
2. **完善引导**：提供完整的"首次授权 → 被拒绝 → 引导修复"流程
3. **开发友好**：提供权限重置功能便于调试
4. **向后兼容**：逐步迁移，不破坏现有功能

---

## 3. 架构设计

### 3.1 整体架构

```
AuthorizationCenter (统一入口)
├── Lane: global_mic        (现有 - 应用级麦克风)
├── Lane: provider_speech   (现有 - STT 语音权限)
├── Lane: screen_capture    (新增 - 屏幕录制权限)
└── Lane: camera            (预留 - 未来扩展)
```

### 3.2 与现有系统的关系

```
┌─────────────────────────────────────────────────────────────┐
│                    Renderer Process                         │
│  ┌─────────────────┐  ┌──────────────────────────────────┐ │
│  │ useGlobalMic    │  │ useGlobalScreenPermissionGate    │ │
│  │ PermissionGate  │  │ (新增)                           │ │
│  └────────┬────────┘  └────────┬─────────────────────────┘ │
│           │                    │                           │
│  ┌────────▼────────────────────▼─────────────────────────┐ │
│  │              authorizationAPI                          │ │
│  │    (lane: 'global_mic' | 'provider_speech' |          │ │
│  │          'screen_capture')                             │ │
│  └────────┬────────────────────────────────────────────────┘ │
└───────────┼─────────────────────────────────────────────────┘
            │ IPC
┌───────────▼─────────────────────────────────────────────────┐
│                 Main Process                                │
│  ┌───────────────────────────────────────────────────────┐  │
│  │              AuthorizationCenter                      │  │
│  │  ┌──────────┐  ┌──────────────┐  ┌────────────────┐  │  │
│  │  │ global   │  │ provider     │  │ screen_capture │  │  │
│  │  │ _mic     │  │ _speech      │  │ (新增)         │  │  │
│  │  └──────────┘  └──────────────┘  └────────────────┘  │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  registerPermissionsIpc (标记为废弃，逐步迁移)        │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. 详细设计

### 4.1 Contract 扩展

**文件**: `src/shared/permissions/authorizationContract.ts`

```typescript
// 新增 lane 类型
export type AuthorizationLane =
  | 'global_mic'
  | 'provider_speech'
  | 'screen_capture';  // 新增

// 新增屏幕权限结果
export type ScreenCaptureAuthorizationSnapshot = {
  status: PermissionStatus;
  needsAttention: boolean;
  recommendedAction: 'request' | 'open_settings' | 'none';
  requiresManualSetup: boolean;  // 屏幕权限始终需要手动设置
};

// 扩展 AuthorizationCenterResult
export type AuthorizationCenterResult = {
  requestId: string;
  lane: AuthorizationLane;
  phase: AuthorizationPhase;
  resultCode: AuthorizationResultCode;
  ok: boolean;
  observedAt: number;
  actionPath: string[];
  recoveryActions: AuthorizationRecoveryAction[];
  globalMic?: GlobalMicAuthorizationSnapshot;
  providerSpeech?: ProviderSpeechAuthorizationSnapshot;
  screenCapture?: ScreenCaptureAuthorizationSnapshot;  // 新增
};

// 新增错误码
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

### 4.2 Lane 实现

**文件**: `src/main/permissions/lanes/screenCaptureLane.ts` (新建)

```typescript
import { shell, systemPreferences } from 'electron';
import type {
  AuthorizationCenterResult,
  ScreenCaptureAuthorizationSnapshot
} from 'shared/permissions/authorizationContract';
import { normalizeStatus } from '../authorizationCenterUtils';

const SCREEN_CAPTURE_SETTINGS_URL =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';

export type DetectScreenCaptureInput = {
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

  // 屏幕权限特殊处理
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

export type AuthorizeScreenCaptureInput = {
  requestId: string;
  detectScreenCapture: (actionPath: string[]) => Promise<AuthorizationCenterResult>;
  logger: { warn: (event: string, payload: Record<string, unknown>) => void };
};

export const authorizeScreenCapture = async (
  input: AuthorizeScreenCaptureInput
): Promise<AuthorizationCenterResult> => {
  const actionPath: string[] = ['detect'];
  const initial = await input.detectScreenCapture(actionPath);

  if (initial.screenCapture?.status === 'granted') {
    return initial;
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

### 4.3 Hook 实现

**文件**: `src/renderer/hooks/permissions/useGlobalScreenPermissionGate.ts` (新建)

```typescript
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PermissionStatus } from 'shared/permissions/types';

// 全局状态 - 避免重复检测
type GlobalScreenAutoDetectResult = {
  status: PermissionStatus;
  errorCode: string | null;
};

let globalScreenAutoDetectInFlight: Promise<GlobalScreenAutoDetectResult> | null = null;
let globalScreenAutoDetectResult: GlobalScreenAutoDetectResult | null = null;

export interface GlobalScreenPermissionGateState {
  screenPermissionStatus: PermissionStatus;
  showScreenPermissionWarning: boolean;
  screenPermissionErrorCode: string | null;
  requestScreenPermission: () => void;
  checkScreenPermission: () => Promise<void>;
}

export const useGlobalScreenPermissionGate = (): GlobalScreenPermissionGateState => {
  const [screenPermissionStatus, setScreenPermissionStatus] =
    useState<PermissionStatus>('not_determined');
  const [screenPermissionErrorCode, setScreenPermissionErrorCode] = useState<string | null>(null);
  const detectInFlightRef = useRef<Promise<GlobalScreenAutoDetectResult> | null>(null);
  const lastCheckTimeRef = useRef<number>(0);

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

    const result = await detectInFlightRef.current;
    globalScreenAutoDetectResult = result;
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

  // 启动时同步权限状态（使用全局缓存）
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
    } finally {
      globalScreenAutoDetectInFlight = null;
    }
  }, [applyScreenState, checkScreenPermission]);

  // 窗口聚焦时刷新权限状态（防抖）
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
      screenPermissionStatus !== 'granted' && screenPermissionStatus !== 'unavailable',
    screenPermissionErrorCode,
    requestScreenPermission,
    checkScreenPermission,
  };
};
    checkScreenPermission,
  };
};
```

### 4.4 权限引导 UI

**文件**: `src/renderer/components/permissions/ScreenPermissionGuide.tsx` (新建)

```tsx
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
    <div className="screen-permission-guide">
      <div className="guide-header">
        <h3>需要屏幕录制权限</h3>
        <p>用于截取面试题目进行 AI 分析</p>
      </div>

      <div className="guide-steps">
        <h4>操作步骤：</h4>
        <ol>
          <li>点击"去设置"打开系统偏好设置</li>
          <li>在左侧列表中找到并点击"屏幕录制"</li>
          <li>在右侧列表中勾选"Electron"应用</li>
          <li>根据提示重启应用（如需要）</li>
          <li>返回本应用重新尝试截图</li>
        </ol>
      </div>

      <div className="guide-actions">
        <button
          className="btn-primary"
          onClick={onRequest}
        >
          去设置
        </button>
        <button
          className="btn-secondary"
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </div>
  );
};
```

### 4.5 迁移 OCR API

**文件**: `src/preload/ocr/ocrAPI.ts` (修改)

```typescript
import { ipcRenderer } from 'electron';
import { formatPreloadError } from '../utils/formatPreloadError';
import { captureScreenshot } from './captureScreenshot';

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

        // 未授权，打开设置引导用户
        if (status === 'not_determined' || status === 'denied') {
          await authorizationApi.authorize({ lane: 'screen_capture' });
          // 不立即抛错，让用户去设置
          throw new Error('permission_requesting: 请在系统设置中开启屏幕录制权限');
        }

        throw new Error('permission_unavailable');
      } catch (error) {
        throw new Error(formatPreloadError(error));
      }
    },

    // 获取屏幕权限状态
    getScreenPermissionStatus: async () => {
      const authorizationApi = window.App?.authorization;
      if (!authorizationApi?.detect) {
        return 'unavailable';
      }
      const result = await authorizationApi.detect({ lane: 'screen_capture' });
      return result.screenCapture?.status ?? 'unavailable';
    },

    // 开发模式：重置权限
    resetScreenPermission: async () => {
      if (process.env.NODE_ENV !== 'development') {
        throw new Error('reset_only_in_development');
      }
      // 通过 IPC 调用主进程重置
      return await ipcRenderer.invoke('authorization:reset', 'screen_capture');
    },
  };
};
```

### 4.6 IPC Channel 扩展

**文件**: `src/shared/permissions/authorizationIpc.ts`

```typescript
export const AUTHORIZATION_CENTER_IPC_CHANNELS = {
  detect: 'authorization-center:detect',
  authorize: 'authorization-center:authorize',
  reset: 'authorization-center:reset',  // 新增
} as const;
```

**文件**: `src/main/permissions/registerAuthorizationCenterIpc.ts`

```typescript
export const registerAuthorizationCenterIpc = (options: { ... }) => {
  const center = new AuthorizationCenter(options.logger, options.speechDelegate);

  // 已有 detect 和 authorize 处理
  ipcMain.handle(
    AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
    async (_event, input: AuthorizationDetectInput) => {
      return await center.detect(input);
    }
  );

  ipcMain.handle(
    AUTHORIZATION_CENTER_IPC_CHANNELS.authorize,
    async (_event, input: AuthorizationAuthorizeInput) => {
      return await center.authorize(input);
    }
  );

  // 新增 reset 处理（仅开发模式）
  ipcMain.handle(
    AUTHORIZATION_CENTER_IPC_CHANNELS.reset,
    async (_event, lane: AuthorizationLane) => {
      return await center.reset(lane);
    }
  );
};
```

### 补充：buildScreenCaptureResult 实现

**文件**: `src/main/permissions/authorizationCenterUtils.ts`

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

### 补充：AuthorizationCenter 路由扩展

**文件**: `src/main/permissions/AuthorizationCenter.ts`

```typescript
// 在 detect 方法中添加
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

// 在 authorize 方法中添加
public async authorize(
  input: AuthorizationAuthorizeInput
): Promise<AuthorizationCenterResult> {
  const requestId = buildRequestId(input.lane);

  if (input.lane === 'global_mic') {
    const result = await this.runAuthorizeGlobalMic(requestId);
    return { ...result, phase: 'authorize_result' };
  }

  if (input.lane === 'provider_speech') {
    const result = await this.runAuthorizeProviderSpeech(requestId);
    return { ...result, phase: 'authorize_result' };
  }

  // 新增 screen_capture 支持
  if (input.lane === 'screen_capture') {
    const result = await this.runAuthorizeScreenCapture(requestId);
    return { ...result, phase: 'authorize_result' };
  }

  throw new Error(`Unknown lane: ${input.lane}`);
}

// 新增方法
private async runDetectScreenCapture(
  requestId: string,
  actionPath: string[]
): Promise<AuthorizationCenterResult> {
  return detectScreenCapture({
    requestId,
    actionPath,
    buildScreenCaptureResult,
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

**文件**: `src/main/permissions/AuthorizationCenter.ts` (添加方法)

```typescript
// 添加到 AuthorizationCenter 类
public async reset(lane: AuthorizationLane): Promise<{ success: boolean; error?: string }> {
  if (process.env.NODE_ENV !== 'development') {
    return { success: false, error: 'Permission reset only available in development mode' };
  }

  const { exec } = require('child_process');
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
        // Speech 权限需要重置多个服务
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

---

## 5. 迁移路径

### 阶段 1: 基础设施 (低风险)

1. **添加 Contract 扩展**
   - 修改 `authorizationContract.ts`
   - 添加 `screen_capture` lane 类型
   - 添加 `ScreenCaptureAuthorizationSnapshot` 类型

2. **新建 Lane 实现**
   - 创建 `src/main/permissions/lanes/screenCaptureLane.ts`
   - 实现 `detectScreenCapture` 和 `authorizeScreenCapture`

3. **更新 AuthorizationCenter**
   - 添加 `screen_capture` lane 支持
   - 添加 `reset` 方法

### 阶段 2: Renderer 层 (中风险)

4. **新建 Hook**
   - 创建 `useGlobalScreenPermissionGate.ts`
   - 实现权限状态管理和窗口聚焦刷新

5. **新建 UI 组件**
   - 创建 `ScreenPermissionGuide.tsx`
   - 实现权限引导界面

### 阶段 3: 迁移 (中风险)

6. **迁移 OCR API**
   - 修改 `ocrAPI.ts`
   - 从 `registerPermissionsIpc` 迁移到 `AuthorizationCenter`
   - 添加 `getScreenPermissionStatus` 和 `resetScreenPermission`

7. **集成到业务组件**
   - 在截图功能入口使用 `useGlobalScreenPermissionGate`
   - 添加 `ScreenPermissionGuide` 引导

### 阶段 4: 清理 (低风险)

8. **标记废弃**
   - 在 `registerPermissionsIpc.ts` 添加 `@deprecated` 注释
   - 更新文档说明迁移路径

9. **测试**
   - 为新 lane 添加单元测试
   - 集成测试验证完整流程

---

## 6. 文件变更清单

### 新增文件

| 文件路径 | 用途 |
|---------|------|
| `src/main/permissions/lanes/screenCaptureLane.ts` | screen_capture lane 实现 |
| `src/renderer/hooks/permissions/useGlobalScreenPermissionGate.ts` | 屏幕权限门控 Hook |
| `src/renderer/components/permissions/ScreenPermissionGuide.tsx` | 权限引导 UI |

### 修改文件

| 文件路径 | 变更内容 |
|---------|---------|
| `src/shared/permissions/authorizationContract.ts` | 添加 screen_capture lane 类型和结果类型 |
| `src/shared/permissions/types.ts` | 添加新的 PermissionId |
| `src/main/permissions/AuthorizationCenter.ts` | 添加 screen_capture lane 支持和 reset 方法 |
| `src/main/permissions/authorizationCenterUtils.ts` | 添加 buildScreenCaptureResult |
| `src/main/permissions/registerAuthorizationCenterIpc.ts` | 添加 reset IPC 处理 |
| `src/preload/ocr/ocrAPI.ts` | 迁移到使用 AuthorizationCenter |
| `src/preload/permissions/permissionsAPI.ts` | 标记为废弃 |

---

## 7. 测试策略

### 单元测试

1. **Lane 测试** (`screenCaptureLane.test.ts`)
   - 测试 `detectScreenCapture` 各种状态返回
   - 测试 `authorizeScreenCapture` 打开设置
   - 测试非 macOS 平台返回 unavailable

2. **Hook 测试** (`useGlobalScreenPermissionGate.test.ts`)
   - 测试权限状态检测
   - 测试权限请求
   - 测试窗口聚焦刷新

3. **UI 组件测试** (`ScreenPermissionGuide.test.tsx`)
   - 测试渲染
   - 测试按钮点击回调

### 集成测试

1. **完整权限流程测试**
   - 首次请求 → 打开设置 → 用户授权 → 功能使用
   - 已拒绝 → 显示引导 → 打开设置 → 功能使用

---

## 8. 向后兼容

### API 兼容

- `registerPermissionsIpc` 保持运行，标记为 `@deprecated`
- 新代码使用 `AuthorizationCenter` 接口
- 过渡期支持两者并存

### 数据兼容

- 权限状态存储在系统 TCC 数据库，不涉及应用数据迁移
- 开发模式的 `reset` 功能只影响当前开发者环境

---

## 9. 审批记录

| 日期 | 审批人 | 状态 | 备注 |
|------|--------|------|------|
| 2026-04-01 | User | 已批准 | 同意方案 B，统一使用 AuthorizationCenter |

---

## 10. 相关文档

- [AuthorizationCenter 实现文档](../../../permissions/authorizationCenter.md)
- [权限管理 IPC 文档](../../../permissions/ipc.md)
- [macOS 权限开发指南](../../../permissions/macos-permissions.md)
