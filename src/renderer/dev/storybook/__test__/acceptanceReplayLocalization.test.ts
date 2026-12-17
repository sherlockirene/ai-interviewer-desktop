/** English full-application data must not leak Chinese demo copy. */
import { describe, expect, it } from 'vitest';
import { createMemoryReplayStore } from '../acceptanceReplayBridge';

describe('完整应用英文回放夹具', () => {
  it('英文故事中的会话、问答与复盘内容均使用英文', async () => {
    const store = await createMemoryReplayStore('normal', 'en');
    const session = [...store.sessions.values()].find(item =>
      item.id.includes('platform-b-backend')
    );
    expect(session).toBeDefined();
    expect(session?.id).toBe('demo-platform-b-backend-001');
    expect(session?.title).toBe('[Full Demo] Platform B · Backend Engineer');

    const cards = [...(store.cards.get(session?.id ?? '')?.values() ?? [])];
    expect(cards).toHaveLength(5);
    expect(cards[0]?.questionText).toBe(
      'A homepage video suddenly gets 100× traffic. How would you design caching and rate limiting?'
    );

    const visibleFixtureText = JSON.stringify({ session, cards }).replace(
      /"label":"第 \d+ 题"/g,
      ''
    );
    expect(visibleFixtureText).toContain('Platform B');
    const remainingChinese = visibleFixtureText.match(
      /.{0,48}[\u3400-\u9fff].{0,48}/g
    );
    expect(remainingChinese?.slice(0, 12) ?? []).toEqual([]);
    expect(visibleFixtureText).toContain('Set recovery objectives first');
  });

  it('中文故事继续使用原有中文示例内容', async () => {
    const store = await createMemoryReplayStore('normal', 'zh-CN');
    expect([...store.sessions.values()].map(item => item.title)).toContain(
      '[完整示例] 某B - 后端工程师'
    );
  });
});
