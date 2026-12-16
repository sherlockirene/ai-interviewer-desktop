// @vitest-environment node
// Unit tests for shared Markdown primitive rendering and sanitization.
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { Markdown } from '../Markdown';

describe('Markdown primitive', () => {
  it('代码高亮继承中央角色，不在浅色页面保留固定深色文字', () => {
    const html = renderToString(<Markdown content={'```ts\nconst name = "hello"; // note\n```'} />);
    expect(html).toContain('color:var(--chart-3)');
    expect(html).toContain('color:var(--chart-1)');
    expect(html).toContain('color:var(--ui-text-subtle)');
    expect(html).not.toMatch(/color:(?:#|rgb)/);
  });
  it('renders markdown list and code content', () => {
    const html = renderToString(
      <Markdown content={'- item one\n- item two\n\n```ts\nconst x = 1;\n```'} />
    );
    expect(html).toContain('item one');
    expect(html).toContain('font-mono');
    expect(html).toContain('Copy');
  });

  it('sanitizes unsafe script tags and javascript links', () => {
    const html = renderToString(
      <Markdown content={`<script>alert('xss')</script>\n\n[bad](javascript:alert('xss'))`} />
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('javascript:alert');
  });
});
