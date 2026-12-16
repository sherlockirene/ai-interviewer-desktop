// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createAiTaskPresentationRegistry } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';
import {
  captureActiveReplayAnswers,
  isReplayAnswerSnapshotCurrent,
} from '../useReplayOverlayTaskState';

describe('并发问答的有效流式摘要快照', () => {
  it('只捕获当前会话中的有效请求，并拒绝被重试替换的版本', () => {
    const registry = createAiTaskPresentationRegistry();
    const controller = new AiTaskRequestController({ registry });
    const scope = {
      sessionId: 's1',
      cardId: 'c1',
      requestId: 'r1',
      taskType: 'interview-answer',
      target: 'card',
    };
    controller.start({ scope, question: '问题' });
    registry.getOrCreate(scope).setContextRawText('{"summary":"摘要"');
    const snapshots = captureActiveReplayAnswers([controller], 's1');
    expect(snapshots).toEqual([
      {
        sessionId: 's1',
        cardId: 'c1',
        requestId: 'r1',
        generation: 1,
        controllerIdentity: controller,
        rawText: '{"summary":"摘要"',
      },
    ]);
    expect(captureActiveReplayAnswers([controller], 's2')).toEqual([]);
    expect(isReplayAnswerSnapshotCurrent([controller], snapshots[0])).toBe(
      true
    );
    controller.start({ scope, question: '重试' });
    expect(isReplayAnswerSnapshotCurrent([controller], snapshots[0])).toBe(
      false
    );
  });
});
