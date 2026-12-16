import { describe, expect, it } from 'vitest';
import { describeDevApi } from '../devApiTarget';

describe('development API indicator', () => {
  it('marks the official service and warns about real billing', () => {
    const info = describeDevApi('https://api.simpleloop.cn/');
    expect(info.badge).toBe('生产');
    expect(info.message).toContain('真实计费');
  });

  it.each(['localhost', '127.0.0.1', '[::1]'])('marks %s as local', host => {
    expect(describeDevApi(`http://${host}:8787`).badge).toBe('本地');
  });

  it('does not print credentials, query strings or paths', () => {
    const info = describeDevApi('https://a:b@api.simpleloop.cn.example/a?key=c');
    expect(info.badge).toBe('自定义');
    expect(info.message).toBe('自定义 · https://api.simpleloop.cn.example');
  });
});
