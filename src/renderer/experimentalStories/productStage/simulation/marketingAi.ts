// 官网专用离线 transport：真实任务契约处理结果，延迟和流式进度可被取消。
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import { marketingTaskResult } from './marketingTaskResults';

/** 创建演示独占的任务服务；dispose 清除所有计时器和订阅。 */
export function createMarketingAi(duration = 900) {
  const active = new Map<symbol, { scope?: string; stop: () => void }>();
  const api: Required<
    Pick<AiServiceFacade, 'executeAiTask' | 'streamAiTask' | 'cancelAiTask'>
  > = {
    executeAiTask: async input => ({
      rawText: JSON.stringify(
        marketingTaskResult(
          typeof input === 'string' ? { question: input } : input
        )
      ),
      model: 'qwen-plus',
    }),
    streamAiTask: (input, onEvent) => {
      const key = Symbol('marketing-task');
      const result = {
        rawText: JSON.stringify(
          marketingTaskResult(
            typeof input === 'string' ? { question: input } : input
          )
        ),
        model: 'qwen-plus',
      };
      let offset = 0;
      let timer: ReturnType<typeof setTimeout>;
      const stop = () => {
        clearTimeout(timer);
        active.delete(key);
      };
      active.set(key, {
        scope:
          typeof input === 'string' ? undefined : input.requestMeta?.scopeKey,
        stop,
      });
      const tick = () => {
        if (!active.has(key)) return;
        const text = result.rawText.slice(
          offset,
          offset + Math.ceil(result.rawText.length / 12)
        );
        offset += text.length;
        onEvent({ type: 'text-delta', delta: { text } });
        if (!active.has(key)) return;
        if (offset >= result.rawText.length) {
          stop();
          onEvent({ type: 'done', result });
        } else timer = setTimeout(tick, duration / 12);
      };
      timer = setTimeout(tick, duration / 12);
      return { cancelMode: 'hard', cancel: stop, unsubscribe: stop };
    },
    cancelAiTask: (_reason, options) => {
      for (const task of active.values())
        if (!options?.scopeKey || task.scope === options.scopeKey) task.stop();
    },
  };
  return {
    api,
    dispose: () => {
      for (const task of active.values()) task.stop();
    },
  };
}
