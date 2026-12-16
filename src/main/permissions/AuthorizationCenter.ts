// Main-process authorization center with lane-based policies.
import type { Logger } from 'lib/logger/Logger';
import type {
  AuthorizationAuthorizeInput,
  AuthorizationCenterResult,
  AuthorizationDetectInput,
  AuthorizationLane,
} from 'shared/permissions/authorizationContract';
import {
  authorizeGlobalMic,
  authorizeProviderSpeech,
  detectGlobalMic,
  detectProviderSpeech,
} from './authorizationCenterLanes';
import {
  logAuthorizeSnapshot,
  logComposedSnapshot,
  logDetectSnapshot,
  type AuthorizationCenterLogState,
} from './authorizationCenterLogging';
import type {
  AuthorizationBootstrapState,
  SpeechDelegate,
} from './authorizationCenterTypes';
import {
  buildGlobalMicResult,
  buildProviderSpeechResult,
  buildRequestId,
  buildScreenCaptureResult,
} from './authorizationCenterUtils';
import {
  authorizeScreenCapture,
  detectScreenCapture,
} from './lanes/screenCaptureLane';

const isAuthLogVerboseEnabled = (): boolean => {
  const rawValue = process.env.AUTH_LOG_VERBOSE?.trim().toLowerCase();
  return rawValue === '1' || rawValue === 'true' || rawValue === 'yes';
};

/**
 * Centralized lane-based permission orchestration for renderer consumers.
 */
export class AuthorizationCenter {
  /** 中文：同一权限车道的进行中授权请求；避免重复原生弹框或系统设置跳转。 */
  private readonly authorizationInFlight = new Map<
    AuthorizationLane,
    Promise<AuthorizationCenterResult>
  >();
  private readonly logState: AuthorizationCenterLogState = {
    lastDetectLogByLane: {},
    lastComposedLogByLane: {},
    hasLoggedBootstrapCheck: false,
  };
  private readonly bootstrapState: AuthorizationBootstrapState = {
    bootstrapMicPermission: 'unavailable',
    bootstrapSpeechPermission: 'unknown',
    bootstrapGlobalMicCheck: null,
    bootstrapProviderSpeechCheck: null,
  };
  private readonly authLogVerbose = isAuthLogVerboseEnabled();

  constructor(
    private readonly logger: Logger,
    private readonly speechDelegate: SpeechDelegate | null
  ) {}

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

  public async authorize(
    input: AuthorizationAuthorizeInput
  ): Promise<AuthorizationCenterResult> {
    const existing = this.authorizationInFlight.get(input.lane);
    if (existing) {
      return existing;
    }

    const requestId = buildRequestId(input.lane);
    const operation = (async (): Promise<AuthorizationCenterResult> => {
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
    })();
    this.authorizationInFlight.set(input.lane, operation);
    try {
      return await operation;
    } finally {
      if (this.authorizationInFlight.get(input.lane) === operation) {
        this.authorizationInFlight.delete(input.lane);
      }
    }
  }

  private async runDetectGlobalMic(
    requestId: string,
    actionPath: string[]
  ): Promise<AuthorizationCenterResult> {
    return detectGlobalMic({
      requestId,
      actionPath,
      logComposedSnapshot: (lane, payload) => this.logComposed(lane, payload),
      bootstrapState: this.bootstrapState,
      buildGlobalMicResult: this.buildGlobalMicResult,
      buildProviderSpeechResult: this.buildProviderSpeechResult,
    });
  }

  private async runAuthorizeGlobalMic(
    requestId: string
  ): Promise<AuthorizationCenterResult> {
    return authorizeGlobalMic({
      requestId,
      logger: this.logger,
      detectGlobalMic: actionPath =>
        this.runDetectGlobalMic(requestId, actionPath),
    });
  }

  private async runDetectProviderSpeech(
    requestId: string,
    actionPath: string[]
  ): Promise<AuthorizationCenterResult> {
    return detectProviderSpeech({
      requestId,
      actionPath,
      speechDelegate: this.speechDelegate,
      logComposedSnapshot: (lane, payload) => this.logComposed(lane, payload),
      bootstrapState: this.bootstrapState,
      buildGlobalMicResult: this.buildGlobalMicResult,
      buildProviderSpeechResult: this.buildProviderSpeechResult,
    });
  }

  private async runAuthorizeProviderSpeech(
    requestId: string,
  ): Promise<AuthorizationCenterResult> {
    return authorizeProviderSpeech({
      requestId,
      speechDelegate: this.speechDelegate,
      logger: this.logger,
      detectProviderSpeech: actionPath =>
        this.runDetectProviderSpeech(requestId, actionPath),
    });
  }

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

  private logComposed(
    lane: AuthorizationLane,
    payload: Record<string, unknown>
  ) {
    logComposedSnapshot({
      logger: this.logger,
      authLogVerbose: this.authLogVerbose,
      lane,
      payload,
      state: this.logState,
    });
  }

  private logAuthorize(
    lane: AuthorizationLane,
    requestId: string,
    result: AuthorizationCenterResult
  ) {
    logAuthorizeSnapshot({
      logger: this.logger,
      authLogVerbose: this.authLogVerbose,
      lane,
      requestId,
      result,
    });
  }

  private logDetect(
    lane: AuthorizationLane,
    requestId: string,
    result: AuthorizationCenterResult
  ) {
    logDetectSnapshot({
      logger: this.logger,
      authLogVerbose: this.authLogVerbose,
      lane,
      requestId,
      result,
      state: this.logState,
      bootstrapState: this.bootstrapState,
    });
  }

  private buildGlobalMicResult = buildGlobalMicResult;

  private buildProviderSpeechResult = buildProviderSpeechResult;

  private buildScreenCaptureResult = buildScreenCaptureResult;

  public async reset(lane: AuthorizationLane): Promise<{ success: boolean; error?: string }> {
    if (process.env.NODE_ENV !== 'development') {
      return { success: false, error: 'Permission reset only available in development mode' };
    }

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { exec } = require('node:child_process');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { promisify } = require('node:util');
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
}
