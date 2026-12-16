import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readSource = (
  /** 中文：相对项目根目录的生产源码路径。 */
  sourcePath: string
): string => readFileSync(resolve(process.cwd(), sourcePath), 'utf8');

describe('AI 用户可见终态结构门禁', () => {
  it('全局状态栏只从公共注册表读取 AI 活动态', () => {
    const statusBar = readSource(
      'src/renderer/shared/ui/StatusBar/StatusBar.tsx'
    );
    const mainScreenModel = readSource(
      'src/renderer/features/interview/model/mainScreenModel.ts'
    );

    expect(statusBar).toContain('useSyncExternalStore');
    expect(statusBar).toContain('AiTaskUserFacingStateRegistry');
    expect(statusBar).toContain('aggregateAiTaskUserFacingStatus');
    expect(mainScreenModel).not.toContain("aiStatus === 'requesting'");
    expect(mainScreenModel).not.toContain("aiStatus === 'streaming'");
    expect(mainScreenModel).not.toContain("aiStatus === 'completed'");
  });

  it('等待型和流式 TaskRunner 都使用公共注册表登记运行态', () => {
    for (const filename of ['executeAiTask.ts', 'aiTaskStreamExecution.ts']) {
      const executor = readSource(
        `src/renderer/application/flows/ai/${filename}`
      );
      expect(executor.match(/userFacingStateRegistry\?\.start/g)).toHaveLength(1);
      expect(executor).toContain('createAiTaskPresentationScope');
    }
  });

  it('通用通知由终态运行时统一消费，任务重试参数只在 finalize 内附加', () => {
    const notificationRuntime = readSource(
      'src/renderer/application/runtime/bootstrap/notificationRuntime.ts'
    );
    const answerService = readSource(
      'src/renderer/application/ai/InterviewAnswerApplicationService.ts'
    );
    const contextSideStream = readSource(
      'src/renderer/features/interview/hooks/interviewContextExtractionSideStream.ts'
    );
    const generationCallbacks = readSource(
      'src/renderer/application/domain/reviewPlan/ReviewPlanGenerationArtifactCallbacks.ts'
    );

    expect(notificationRuntime).toContain('bindAiTaskTerminalNotifications');
    // 中文：业务服务只提供重试所需数据，终态通知必须由公共运行时消费。
    expect(answerService).not.toContain('NotificationPort');
    expect(answerService).not.toContain('mapAiTaskTerminalNotification');
    expect(answerService).not.toContain('onTerminalEvent:');
    expect(contextSideStream).not.toContain(
      'dispatchAiTaskTerminalNotification'
    );
    expect(contextSideStream).not.toContain('AiTaskUserFacingStateRegistry');
    expect(contextSideStream).not.toContain('getAiTaskUserFacingStateRegistry');
    expect(contextSideStream).not.toContain('userFacingRegistry');
    expect(contextSideStream).not.toContain('notificationCenter');
    expect(contextSideStream).not.toContain('notifyAiError');
    expect(generationCallbacks).not.toContain('dispatchAiTaskTerminalNotification');
    expect(generationCallbacks).not.toContain('emitAiNotification');
    expect(answerService).not.toContain('notificationPort?.notifyError(error');
  });

  it('已迁移的复盘门面不再注入未使用的 AI 消息中心', () => {
    const replayService = readSource(
      'src/renderer/application/domain/replay/core/facade/InterviewReplayService.ts'
    );
    const replayRuntime = readSource(
      'src/renderer/application/runtime/bootstrap/interviewReplayRuntime.ts'
    );

    expect(replayService).not.toContain('notificationCenter');
    expect(replayRuntime).not.toContain(
      'notificationCenter: getNotificationRuntime().center'
    );
  });

  it('删除无调用方的旧 AI 通知端口和适配器', () => {
    expect(
      existsSync(resolve(process.cwd(), 'src/renderer/domain/ports/notification.ts'))
    ).toBe(false);
    expect(
      existsSync(
        resolve(
          process.cwd(),
          'src/renderer/infrastructure/notification/NotificationPortAdapter.ts'
        )
      )
    ).toBe(false);
    expect(
      existsSync(
        resolve(process.cwd(), 'src/renderer/application/flows/ai/aiNotificationBridge.ts')
      )
    ).toBe(false);
  });

  it('业务适配器通过公共判定消费未保存结果，禁止复制终态条件', () => {
    const practiceAttemptService = readSource(
      'src/renderer/application/domain/reviewPlan/PracticeAttemptService.ts'
    );
    const cardReviewWorkflow = readSource(
      'src/renderer/application/domain/replay/core/review/ReplayCardReviewWorkflow.ts'
    );

    expect(practiceAttemptService).toContain(
      'isUsableAiTaskPersistenceFailureEvent'
    );
    expect(practiceAttemptService).not.toContain(
      "event.status === 'persistence_failed' &&"
    );
    expect(cardReviewWorkflow).toContain(
      'isUsableAiTaskPersistenceFailureEvent'
    );
    expect(cardReviewWorkflow).not.toContain(
      "outcome.terminalEvent?.status === 'persistence_failed'"
    );
    expect(cardReviewWorkflow).not.toContain(
      "outcome.terminalEvent?.status !== 'persistence_failed'"
    );
  });
});
