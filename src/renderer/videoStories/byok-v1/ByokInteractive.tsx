import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { ByokBaseline } from './ByokBaseline';
import {
  BYOK_DEEPSEEK_FLASH,
  BYOK_STORY_STAGES,
  BYOK_STORY_STAGE_LABELS,
  type ByokStoryStage,
} from './byokStoryStages';

const DEMO_KEY_LENGTH = 'sk-demo-byok-key-0000000000'.length;
const DEMO_PAUSE_MS = 650;

/** E06 专属交互 Story：一键自动跑完整流程，也可手动检查任意阶段。 */
export interface ByokInteractiveProps {
  /** Storybook 展开后自动播放完整流程；测试和手动检查可关闭。 */
  autoPlayOnMount?: boolean;
}

export const ByokInteractive = ({
  autoPlayOnMount = false,
}: ByokInteractiveProps) => {
  const [stage, setStage] = useState<ByokStoryStage>('byok-hook');
  const [credentialKeyProgress, setCredentialKeyProgress] = useState(0.35);
  const [transcriptProgress, setTranscriptProgress] = useState(0.56);
  const [answerProgress, setAnswerProgress] = useState(0.22);
  const [isPlaying, setIsPlaying] = useState(false);
  const [demoStatus, setDemoStatus] = useState('等待播放');
  const index = BYOK_STORY_STAGES.indexOf(stage);
  const runIdRef = useRef(0);
  const timersRef = useRef(new Set<number>());
  const validationTimerRef = useRef<number | null>(null);

  const delay = useCallback(
    (duration: number) =>
      new Promise<void>(resolve => {
        const timer = window.setTimeout(() => {
          timersRef.current.delete(timer);
          resolve();
        }, duration);
        timersRef.current.add(timer);
      }),
    []
  );

  const clearTimers = useCallback(() => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current.clear();
  }, []);

  const stopDemo = useCallback(
    (message = '演示已停止') => {
      runIdRef.current += 1;
      clearTimers();
      setIsPlaying(false);
      setDemoStatus(message);
    },
    [clearTimers]
  );

  const changeStage = (value: ByokStoryStage) => {
    stopDemo();
    if (validationTimerRef.current !== null) {
      window.clearTimeout(validationTimerRef.current);
      validationTimerRef.current = null;
    }
    setStage(value);
  };

  const onCredentialSubmit = useCallback(() => {
    if (validationTimerRef.current !== null) {
      window.clearTimeout(validationTimerRef.current);
    }
    setStage('credential-validating');
    validationTimerRef.current = window.setTimeout(() => {
      validationTimerRef.current = null;
      setStage(current =>
        current === 'credential-validating' ? 'credential-saved' : current
      );
    }, 900);
  }, []);

  const onModelSelect = useCallback((providerId: string, modelId: string) => {
    if (providerId === 'deepseek' && modelId === BYOK_DEEPSEEK_FLASH.apiId) {
      setStage('model-selected');
    }
  }, []);

  const onSendAnswer = useCallback(() => {
    setAnswerProgress(0.08);
    setStage('answer-streaming');
  }, []);

  const runFullDemo = useCallback(async () => {
    stopDemo('正在自动演示：全程使用本地 mock，不会请求真实 AI 服务');
    const currentRun = runIdRef.current;
    const isCurrentRun = () => runIdRef.current === currentRun;
    const pause = async (duration = DEMO_PAUSE_MS) => {
      await delay(duration);
      return isCurrentRun();
    };
    const show = async (next: ByokStoryStage, duration = DEMO_PAUSE_MS) => {
      if (!isCurrentRun()) return false;
      setStage(next);
      return pause(duration);
    };
    const click = (selector: string, actionName: string) => {
      const target = document.querySelector<HTMLElement>(selector);
      if (!target) throw new Error(`找不到“${actionName}”控件`);
      target.click();
    };
    setIsPlaying(true);
    setDemoStatus('正在自动演示：全程使用本地 mock，不会请求真实 AI 服务');
    setCredentialKeyProgress(0);
    setTranscriptProgress(0);
    setAnswerProgress(0);

    try {
      if (!(await show('byok-hook', 800))) return;
      if (!(await show('byok-definition', 1_050))) return;
      if (!(await show('home', 700))) return;

      click('[data-testid="account-entry-trigger"]', '账户菜单');
      if (!(await pause(250))) return;
      click('[data-testid="account-entry-settings"]', '设置入口');
      if (!(await show('settings-home', 850))) return;
      if (!(await show('ai-services', 700))) return;

      click('[data-testid="byok-add-toggle"]', '添加凭据');
      if (!(await show('credential-form', 650))) return;

      click('[data-testid="byok-provider-trigger"]', '打开服务商选择');
      if (!(await pause(750))) return;
      click(
        '[data-testid="byok-provider-option-deepseek"]',
        '选择 DeepSeek 服务'
      );
      if (!(await pause(450))) return;
      setStage('credential-key-entered');
      for (let step = 0; step <= 10; step += 1) {
        if (!isCurrentRun()) return;
        setCredentialKeyProgress(step / 10);
        if (!(await pause(90))) return;
      }

      click('[data-testid="byok-add-submit"]', '验证并保存');
      if (!(await pause(1_050))) return;
      setStage('credential-saved');
      if (!(await pause(300))) return;

      click('[data-testid="byok-add-cancel"]', '关闭已保存的凭据表单');
      if (!(await pause(300))) return;
      click('[data-testid="provider-model-trigger"]', '打开模型选择');
      if (!(await pause(750))) return;
      click(
        `[data-testid="provider-model-option-${BYOK_DEEPSEEK_FLASH.apiId}"]`,
        '选择 DeepSeek V4.1 Flash'
      );
      if (!(await pause(650))) return;
      if (!(await show('interview-ready', 800))) return;

      setTranscriptProgress(0);
      setStage('transcribing');
      for (let step = 0; step <= 16; step += 1) {
        if (!isCurrentRun()) return;
        setTranscriptProgress(step / 16);
        if (!(await pause(100))) return;
      }
      if (!(await show('pending', 550))) return;

      click('[data-testid="send-button"]', '发送问题');
      if (!(await pause(250))) return;
      for (let step = 1; step <= 10; step += 1) {
        if (!isCurrentRun()) return;
        setAnswerProgress(step / 10);
        if (!(await pause(110))) return;
      }
      if (!(await show('answer-complete', 600))) return;
      if (!(await show('usage-proof', 1_150))) return;

      setIsPlaying(false);
      setDemoStatus('演示完成 · 凭据、回答与 Token 用量均为本地 mock');
    } catch (error) {
      if (!isCurrentRun()) return;
      setIsPlaying(false);
      setDemoStatus(
        `演示未完成 · ${error instanceof Error ? error.message : '发生未知错误'}`
      );
    }
  }, [delay, stopDemo]);

  useEffect(() => {
    if (!autoPlayOnMount) return;
    const timer = window.setTimeout(() => void runFullDemo(), 500);
    return () => window.clearTimeout(timer);
  }, [autoPlayOnMount, runFullDemo]);

  useEffect(
    () => () => {
      runIdRef.current += 1;
      clearTimers();
      if (validationTimerRef.current !== null) {
        window.clearTimeout(validationTimerRef.current);
      }
    },
    [clearTimers]
  );

  useLayoutEffect(() => {
    if (stage === 'interview-ready') {
      document
        .querySelector<HTMLButtonElement>('[data-testid="settings-back"]')
        ?.click();
      return;
    }

    const root = document.querySelector<HTMLElement>(
      '[data-testid="e06-byok-settings"]'
    );
    if (!root) return;

    const requiresAiServices =
      stage === 'ai-services' ||
      stage.startsWith('credential-') ||
      stage === 'model-selected';
    const providerNav = root.querySelector<HTMLButtonElement>(
      '[data-testid="settings-section-nav-provider"]'
    );
    if (
      requiresAiServices &&
      providerNav?.getAttribute('aria-selected') !== 'true'
    ) {
      providerNav?.click();
    }

    const requiresCredentialForm =
      stage === 'credential-form' ||
      stage === 'credential-provider-selected' ||
      stage === 'credential-key-entered' ||
      stage === 'credential-validating' ||
      stage === 'credential-saved';
    const credentialForm = root.querySelector('[data-testid="byok-add-form"]');
    if (requiresCredentialForm && !credentialForm) {
      root
        .querySelector<HTMLButtonElement>('[data-testid="byok-add-toggle"]')
        ?.click();
    } else if (!requiresCredentialForm && credentialForm) {
      root
        .querySelector<HTMLButtonElement>('[data-testid="byok-add-cancel"]')
        ?.click();
    }
  }, [stage]);

  const previous = () => {
    changeStage(BYOK_STORY_STAGES[Math.max(0, index - 1)] ?? 'home');
  };
  const next = () => {
    changeStage(
      BYOK_STORY_STAGES[Math.min(BYOK_STORY_STAGES.length - 1, index + 1)] ??
        'usage-proof'
    );
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-zinc-950">
      <ByokBaseline
        stage={stage}
        navigationMode="real"
        credentialKeyProgress={credentialKeyProgress}
        transcriptProgress={transcriptProgress}
        answerProgress={answerProgress}
        interactiveActions={{
          onAiModelSelect: onModelSelect,
          onByokAddProviderChange: provider =>
            setStage(
              provider === 'deepseek'
                ? 'credential-provider-selected'
                : 'credential-form'
            ),
          onByokAddFieldValueChange: (_bindingKey, value) => {
            setStage('credential-key-entered');
            setCredentialKeyProgress(
              Math.min(1, value.length / DEMO_KEY_LENGTH)
            );
          },
          onByokAddSubmit: onCredentialSubmit,
        }}
        onSendAnswer={onSendAnswer}
      />
      <div className="absolute bottom-3 left-1/2 z-50 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2 rounded-xl border border-white/10 bg-zinc-950/90 px-3 py-2 text-white shadow-2xl">
        <button
          type="button"
          onClick={() => (isPlaying ? stopDemo() : void runFullDemo())}
          className="shrink-0 rounded-md bg-blue-500/90 px-3 py-2 text-sm font-medium disabled:opacity-40"
        >
          {isPlaying
            ? '停止演示'
            : stage === 'usage-proof'
              ? '重新播放完整演示'
              : '播放完整演示'}
        </button>
        <button
          type="button"
          onClick={previous}
          disabled={index === 0 || isPlaying}
          className="rounded-md bg-white/10 px-2 py-2 text-sm disabled:opacity-40"
        >
          上一阶段
        </button>
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <span className="sr-only">当前阶段</span>
          <select
            aria-label="选择 E06 阶段"
            value={stage}
            disabled={isPlaying}
            onChange={event =>
              changeStage(event.target.value as ByokStoryStage)
            }
            className="max-w-48 rounded-md bg-zinc-800 px-2 py-2 disabled:opacity-50"
          >
            {BYOK_STORY_STAGES.map(item => (
              <option key={item} value={item}>
                {BYOK_STORY_STAGE_LABELS[item]}
              </option>
            ))}
          </select>
        </label>
        {stage === 'credential-key-entered' && !isPlaying ? (
          <label className="hidden items-center gap-2 text-xs text-zinc-200 lg:flex">
            API Key 输入进度
            <input
              aria-label="API Key 输入进度"
              data-testid="byok-key-progress"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={credentialKeyProgress}
              onChange={event =>
                setCredentialKeyProgress(Number(event.target.value))
              }
              className="w-24 accent-blue-400"
            />
          </label>
        ) : null}
        <button
          type="button"
          onClick={next}
          disabled={index === BYOK_STORY_STAGES.length - 1 || isPlaying}
          className="rounded-md bg-white/10 px-2 py-2 text-sm disabled:opacity-40"
        >
          下一阶段
        </button>
        <output
          aria-live="polite"
          data-testid="byok-auto-demo-status"
          className="hidden max-w-72 text-xs text-zinc-300 xl:block"
        >
          {demoStatus}
        </output>
      </div>
    </div>
  );
};
