// 中文：完整应用外壳中的出题助手交互实验，数据为本地示例。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { InterviewerNextQuestionPanel } from './InterviewerNextQuestionPanel';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import './interviewerNextQuestionStory.css';

/** 中文：保持正式应用外壳，实验面板与真实业务隔离。 */
function InterviewerNextQuestionPreview() {
  const [isInterviewerMode, setIsInterviewerMode] = useState(false);
  const [hasProductionPanel, setHasProductionPanel] = useState(false);
  useEffect(() => {
    let selected = false;
    let modeSet = false;
    let collapsed = false;
    let questionSet = false;
    const prepare = () => {
      setHasProductionPanel(
        Boolean(document.querySelector('.question-assistant-position'))
      );
      if (
        document.querySelector('[aria-label="许可协议"]') ||
        document.body.textContent?.includes('首次启动 · 协议版本')
      ) {
        useSettingsStore.setState({ acceptedEulaVersion: '1.0' });
      }
      const session = [
        ...document.querySelectorAll<HTMLButtonElement>(
          '[data-testid="replay-sidebar"] button'
        ),
      ].find(button =>
        button.textContent?.includes('[完整示例] 某B - 后端工程师')
      );
      if (!selected && session) {
        selected = true;
        session.click();
      }
      const mode = document.querySelector<HTMLButtonElement>(
        '[aria-label="面试官模式"]'
      );
      if (mode)
        setIsInterviewerMode(mode.getAttribute('aria-pressed') === 'true');
      if (selected && !modeSet && mode) {
        modeSet = true;
        if (mode.getAttribute('aria-pressed') !== 'true') mode.click();
      }
      const context = document.querySelector<HTMLButtonElement>(
        '[data-testid="context-header-toggle"]'
      );
      if (
        modeSet &&
        !collapsed &&
        context &&
        document.querySelector('[aria-label="Select question 5"]')
      ) {
        collapsed = true;
        if (
          document.querySelector('[data-testid="context-status-chip-resume"]')
        )
          context.click();
      }
      const marker = document.querySelector<HTMLButtonElement>(
        '[aria-label="Select question 5"]'
      );
      if (collapsed && !questionSet && marker) {
        questionSet = true;
        marker.click();
      }
    };
    const observer = new MutationObserver(prepare);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-pressed'],
    });
    prepare();
    return () => observer.disconnect();
  }, []);
  return (
    <div className="next-assist-stage">
      <ProductStageApplication />
      {isInterviewerMode && !hasProductionPanel && (
        <InterviewerNextQuestionPanel />
      )}
    </div>
  );
}

const meta = {
  title: 'Experimental/面试/出题助手',
  component: InterviewerNextQuestionPreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof InterviewerNextQuestionPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const FullApplication: Story = { name: '完整软件页面 · 出题助手' };
