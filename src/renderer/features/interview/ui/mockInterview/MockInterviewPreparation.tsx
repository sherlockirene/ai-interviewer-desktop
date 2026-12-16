// 模拟面试准备操作；简历和岗位仍由现有上下文面板负责。
import { createI18nTextProxy } from 'i18n/proxyText';
import { Check } from 'lucide-react';
import { type ReactNode, useState } from 'react';

const TEXT = createI18nTextProxy('interview', 'mockPreparation', {
  title: 'Prepare a mock interview',
  difficulty: 'Interview difficulty',
  easy: 'Relaxed',
  standard: 'Standard',
  challenge: 'Challenging',
  start: 'Start mock interview',
  starting: 'Preparing question…',
  description: 'Provide your resume and target role to guide the interview.',
  difficultyDescription: 'Controls question depth and follow-up style',
  easyHint: 'Comfortable pace',
  standardHint: 'Realistic',
  challengeHint: 'Deeper follow-ups',
  difficultySaveFailed: 'Could not save the difficulty. Please try again.',
  requirements: 'Complete resume and job extraction to begin.',
});
/** 模拟面试提供的难度档位。 */
export type MockInterviewDifficulty = 'easy' | 'standard' | 'challenge';
/** 准备区所需的显示状态和用户操作。 */
export interface MockInterviewPreparationProps {
  /** 复用的简历和岗位资料面板。 */ children?: ReactNode;
  /** 首题生成失败时显示的可重试原因。 */ errorMessage?: string;
  /** 简历和岗位是否准备完成。 */ canStart: boolean;
  /** 首题是否正在生成。 */ isStarting: boolean;
  /** 用户开始生成首题。 */ onStart: () => void;
  /** 当前选择的难度。 */ difficulty: MockInterviewDifficulty;
  /** 保存用户选择的难度。 */ onDifficultyChange: (
    difficulty: MockInterviewDifficulty
  ) => void | Promise<void>;
}
/** 呈现准备页标题和难度选择，不拥有会话持久化。 */
export function MockInterviewPreparation({
  difficulty,
  onDifficultyChange,
  canStart,
  isStarting,
  onStart,
  errorMessage,
  children,
}: MockInterviewPreparationProps) {
  const [savingDifficulty, setSavingDifficulty] = useState(false);
  const [difficultyError, setDifficultyError] = useState(false);
  const changeDifficulty = async (value: MockInterviewDifficulty) => {
    if (savingDifficulty) return;
    setSavingDifficulty(true);
    setDifficultyError(false);
    try {
      await onDifficultyChange(value);
    } catch {
      setDifficultyError(true);
    } finally {
      setSavingDifficulty(false);
    }
  };
  const options: {
    value: MockInterviewDifficulty;
    label: string;
    hint: string;
  }[] = [
    { value: 'easy', label: TEXT.easy, hint: TEXT.easyHint },
    { value: 'standard', label: TEXT.standard, hint: TEXT.standardHint },
    { value: 'challenge', label: TEXT.challenge, hint: TEXT.challengeHint },
  ];
  return (
    <section
      data-testid="mock-interview-preparation"
      className="mx-auto w-full max-w-6xl px-6 py-5"
    >
      <h1 className="text-xl font-semibold text-[var(--ui-text-primary)]">
        {TEXT.title}
      </h1>
      <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">
        {TEXT.description}
      </p>
      <div className="mt-4">{children}</div>
      <div
        data-testid="mock-preparation-actions"
        className="mt-6 flex flex-wrap items-center gap-5 lg:mx-[15px]"
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="shrink-0">
            <span className="text-sm font-medium text-[var(--ui-text-primary)]">
              {TEXT.difficulty}
            </span>
            <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
              {TEXT.difficultyDescription}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {options.map(option => (
              <button
                key={option.value}
                type="button"
                data-mock-difficulty={option.value}
                aria-pressed={difficulty === option.value}
                disabled={savingDifficulty || isStarting}
                onClick={() => void changeDifficulty(option.value)}
                className="mock-difficulty-option flex min-w-24 flex-col items-start gap-1 rounded-lg px-3 py-2 text-sm transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  {option.label}
                  {difficulty === option.value && (
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="text-xs text-[var(--ui-text-secondary)]">
                  {option.hint}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="ml-auto flex flex-col items-end gap-2">
          <button
            type="button"
            data-testid="mock-interview-start"
            disabled={
              !canStart || isStarting || savingDifficulty || difficultyError
            }
            aria-busy={isStarting || savingDifficulty}
            onClick={onStart}
            className="mock-primary-action min-h-10 rounded-lg px-5 py-2 text-sm font-semibold disabled:cursor-not-allowed"
          >
            {isStarting ? TEXT.starting : TEXT.start}
          </button>
          {!canStart && !isStarting && (
            <span className="text-xs text-[var(--ui-text-subtle)]">
              {TEXT.requirements}
            </span>
          )}
        </div>
      </div>
      {errorMessage && (
        <p
          role="alert"
          className="mt-4 text-sm text-[var(--ui-status-warning)]"
        >
          {errorMessage}
        </p>
      )}
      {difficultyError && (
        <p
          role="alert"
          className="mt-4 text-sm text-[var(--ui-status-warning)]"
        >
          {TEXT.difficultySaveFailed}
        </p>
      )}
    </section>
  );
}
