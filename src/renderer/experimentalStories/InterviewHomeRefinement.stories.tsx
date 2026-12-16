// 中文：复用主页面的首页视觉实验，不连接独立的产品实现。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef } from 'react';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import './interviewHomeRefinement.css';

/** 中文：场景仅决定是否打开示例会话。 */
interface PreviewProps {
  scene: 'home' | 'session';
}

function InterviewHomeRefinement({ scene }: PreviewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let observed: HTMLElement | null = null;
    const resizeObserver = new ResizeObserver(entries => {
      const height = entries[0]?.target.getBoundingClientRect().height;
      if (height !== undefined)
        root.style.setProperty('--preview-composer-height', `${height}px`);
    });
    const connect = () => {
      const lane = root.querySelector<HTMLElement>(
        '[data-testid="main-shell-pending-lane"]'
      );
      if (!lane || lane === observed) return;
      if (observed) resizeObserver.unobserve(observed);
      observed = lane;
      resizeObserver.observe(lane);
    };
    const observer = new MutationObserver(connect);
    observer.observe(root, { childList: true, subtree: true });
    connect();
    return () => {
      observer.disconnect();
      resizeObserver.disconnect();
    };
  }, []);
  useEffect(() => {
    if (scene !== 'session') return;
    let selected = false;
    const selectSession = () => {
      if (selected) return;
      const target = [
        ...document.querySelectorAll<HTMLButtonElement>('button'),
      ].find(button =>
        button.textContent?.includes('[完整示例] 某B - 后端工程师')
      );
      if (target) {
        selected = true;
        target.click();
      }
    };
    const observer = new MutationObserver(selectSession);
    observer.observe(document.body, { childList: true, subtree: true });
    selectSession();
    return () => observer.disconnect();
  }, [scene]);
  return (
    <div ref={rootRef} className="interview-home-refinement">
      <ProductStageApplication />
    </div>
  );
}

const meta = {
  title: 'Experimental/面试/首页与输入区',
  component: InterviewHomeRefinement,
  parameters: { layout: 'fullscreen' },
  args: { scene: 'home' },
} satisfies Meta<typeof InterviewHomeRefinement>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Home: Story = { name: '完整主页面 · 首页' };
export const Session: Story = {
  name: '完整主页面 · 面试中',
  args: { scene: 'session' },
};
