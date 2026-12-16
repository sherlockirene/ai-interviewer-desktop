// 流式内容默认跟随末尾，用户查看上文时停止跟随。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { StreamTextViewer } from '../SharedExtractionComponents';

afterEach(cleanup);
it('结构化流仅展示完整文本并可查看原始输出', () => {
  const raw = '{"extractedInfo":{"skills":["Go","Redis"],"title":"后端工程师","unfinished":"半';
  const view = render(<StreamTextViewer streamText={raw} isLoading structured />);
  const output = view.getByTestId('stream-stream-preview');
  expect(output.textContent).toContain('后端工程师');
  expect(output.textContent).toContain('Redis');
  expect(output.textContent).not.toContain('extractedInfo');
  expect(output.textContent).not.toContain('半');
  fireEvent.click(screen.getByRole('button', { name: 'View raw output' }));
  expect(output.textContent).toBe(raw);
});
it('流式标题里的延迟也使用易读的精度', () => {
  const view = render(<StreamTextViewer streamText="分析中" isLoading performance={{ totalDurationMs: 60000, firstTokenLatencyMs: 54908.064999, streamDeltaCount: 1, streamFallbackOccurred: false }} />);
  expect(view.container.textContent).toContain('54.9');
  expect(view.container.textContent).not.toContain('54908.064999');
});
it('跟随新增文本，用户上滚后保持位置，回到底部后恢复跟随', () => {
  const view = render(<StreamTextViewer streamText="第一段" isLoading />);
  const output = view.getByTestId('stream-stream-preview');
  let height = 500;
  Object.defineProperty(output, 'scrollHeight', { configurable: true, get: () => height });
  Object.defineProperty(output, 'clientHeight', { configurable: true, value: 200 });
  output.scrollTop = 300;
  fireEvent.scroll(output);
  height = 600;
  view.rerender(<StreamTextViewer streamText="第一段 第二段" isLoading />);
  expect(output.scrollTop).toBe(600);
  output.scrollTop = 100;
  fireEvent.scroll(output);
  height = 700;
  view.rerender(<StreamTextViewer streamText="第一段 第二段 第三段" isLoading />);
  expect(output.scrollTop).toBe(100);
  output.scrollTop = 500;
  fireEvent.scroll(output);
  height = 800;
  view.rerender(<StreamTextViewer streamText="全部" isLoading />);
  expect(output.scrollTop).toBe(800);
});
