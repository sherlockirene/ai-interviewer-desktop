// 中文：场景身份固定于生成入口，URL args 不能改变渲染的生产页面与数据。
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { acceptanceMeta, acceptanceStoryFactory } from '../acceptanceStoryFactory';
vi.mock('../AcceptanceHarness', () => ({ AcceptanceHarness: () => null }));

describe('验收场景身份', () => {
  it('渲染绑定工厂身份而不是 URL args', () => {
    const story = acceptanceStoryFactory('general');
    expect(story.render).toBeTypeOf('function');
    const render = story.render!;
    const view = render({ sceneId: 'replay' }, { globals: {} } as never) as ReactElement<{route:string}>;
    expect(view.props.route).toBe('/settings');
    expect(view.key).toBe('general:zh-CN');
  });
});
