// 中文：音量指示必须展示传入的真实电平，不得自行播放动画。
// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { AudioLevelMeter } from '../AudioLevelMeter';

it('按两路输入值独立显示电平和关闭状态', () => {
  const { rerender } = render(<AudioLevelMeter label="对方" level={0.25} enabled />);
  expect(screen.getByLabelText('对方').getAttribute('data-level')).toBe('0.25');
  expect(screen.getByLabelText('对方').querySelectorAll('[data-lit="true"]')).toHaveLength(4);
  rerender(<AudioLevelMeter label="对方" level={0.9} enabled />);
  expect(screen.getByLabelText('对方').getAttribute('data-level')).toBe('0.9');
  expect(screen.getByLabelText('对方').querySelectorAll('[data-lit="true"]')).toHaveLength(4);
  rerender(<AudioLevelMeter label="己方" level={0.9} enabled={false} />);
  expect(screen.getByLabelText('己方').getAttribute('data-level')).toBe('0');
});


it('安静时不亮，低音量也能逐级反映变化，条宽与间距固定', () => {
  const { rerender } = render(<AudioLevelMeter label="输入" level={0} enabled />);
  const meter = screen.getByLabelText('输入');
  expect(meter.querySelectorAll('[data-lit="true"]')).toHaveLength(0);
  expect(meter.tagName.toLowerCase()).toBe('svg');
  expect([...meter.querySelectorAll('rect')].map(item => item.getAttribute('x'))).toEqual(['0', '4', '8', '12']);
  expect([...meter.querySelectorAll('rect')].map(item => item.getAttribute('width'))).toEqual(['2', '2', '2', '2']);
  rerender(<AudioLevelMeter label="输入" level={0.06} enabled />);
  expect(meter.querySelectorAll('[data-lit="true"]')).toHaveLength(2);
  rerender(<AudioLevelMeter label="输入" level={0.13} enabled />);
  expect(meter.querySelectorAll('[data-lit="true"]')).toHaveLength(3);
});
