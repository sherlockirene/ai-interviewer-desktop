// 中文：场景身份固定于生成入口，URL args 不能改变渲染的生产页面与数据。
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { acceptanceMeta, acceptanceStoryFactory } from '../acceptanceStoryFactory';
import * as SettingsAcceptance from '../SettingsAcceptance.stories';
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

  it('未取得支付宝订阅资质时明确标记两条视觉验收暂缓', () => {
    const deferredStories = [
      SettingsAcceptance.AccountSubscription,
      SettingsAcceptance.AccountSubscriptionSandboxPending,
    ] as unknown as Array<{
      tags?: string[];
      parameters?: { docs?: { description?: { story?: string } } };
    }>;

    for (const story of deferredStories) {
      expect(story.tags).toContain('deferred-subscription-qualification');
      expect(story.parameters?.docs?.description?.story).toMatch(
        /暂缓.*支付宝.*资质/
      );
    }
  });
});
