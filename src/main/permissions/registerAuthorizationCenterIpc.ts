// Registers main-process IPC handlers for authorization center lanes.
import { ipcMain } from 'electron';

import type { Logger } from 'lib/logger/Logger';
import type {
  AuthorizationAuthorizeInput,
  AuthorizationDetectInput,
  AuthorizationLane,
} from 'shared/permissions/authorizationContract';
import { AUTHORIZATION_CENTER_IPC_CHANNELS } from 'shared/permissions/authorizationIpc';
import type { MacosSttAuthorizationStatus } from 'shared/stt/types';
import { AuthorizationCenter } from './AuthorizationCenter';

type SpeechDelegate = {
  getAuthorizationStatus: () => Promise<MacosSttAuthorizationStatus>;
  requestAuthorization: () => Promise<MacosSttAuthorizationStatus>;
};

/** 中文：授权 IPC 只接受这三条公共权限车道。 */
const AUTHORIZATION_LANES = [
  'global_mic',
  'provider_speech',
  'screen_capture',
] as const;

const isAuthorizationLane = (
  /** 中文：来自 IPC 的未知权限车道值。 */
  value: unknown
): value is AuthorizationLane =>
  typeof value === 'string' &&
  (AUTHORIZATION_LANES as readonly string[]).includes(value);

const parseAuthorizationLane = (
  /** 中文：待验证的未知权限车道值。 */
  value: unknown
): AuthorizationLane => {
  if (!isAuthorizationLane(value)) {
    throw new Error('Invalid authorization lane');
  }
  return value;
};

const parseAuthorizationRequestInput = (
  /** 中文：Renderer 通过 IPC 传入的未知授权请求对象。 */
  input: unknown
): AuthorizationDetectInput => {
  if (typeof input !== 'object' || input === null) {
    throw new Error('Invalid authorization lane');
  }
  return {
    lane: parseAuthorizationLane(
      (input as { lane?: unknown }).lane
    ),
  };
};

/**
 * Registers lane-based detect/authorize IPC handlers.
 */
export const registerAuthorizationCenterIpc = (options: {
  logger: Logger;
  speechDelegate: SpeechDelegate | null;
}) => {
  const center = new AuthorizationCenter(
    options.logger,
    options.speechDelegate
  );

  ipcMain.handle(
    AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
    async (_event, input: unknown) =>
      await center.detect(parseAuthorizationRequestInput(input))
  );

  ipcMain.handle(
    AUTHORIZATION_CENTER_IPC_CHANNELS.authorize,
    async (_event, input: unknown) =>
      await center.authorize(
        parseAuthorizationRequestInput(input) as AuthorizationAuthorizeInput
      )
  );

  // 新增 reset 处理（仅开发模式）
  ipcMain.handle(
    AUTHORIZATION_CENTER_IPC_CHANNELS.reset,
    async (_event, lane: unknown) => {
      return await center.reset(parseAuthorizationLane(lane));
    }
  );
};
