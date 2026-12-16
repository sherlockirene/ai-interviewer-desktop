// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('storybook/test', async () => {
  const { expect: assert } = await import('vitest');
  return {
    expect: (value: unknown) => ({
      toBe: (expected: unknown) => assert(value).toBe(expected),
      toContain: (expected: unknown) => assert(value).toContain(expected),
      toEqual: (expected: unknown) => assert(value).toEqual(expected),
      toBeNull: () => assert(value).toBeNull(),
      toBeInTheDocument: () => assert(document.contains(value as Node)).toBe(true),
      not: {
        toBe: (expected: unknown) => assert(value).not.toBe(expected),
        toBeNull: () => assert(value).not.toBeNull(),
        toBeInTheDocument: () => assert(document.contains(value as Node)).toBe(false),
      },
    }),
    waitFor: async (callback: () => unknown) => callback(),
    userEvent: {
      click: async (element: HTMLElement) => element.click(),
      upload: async (element: HTMLInputElement, file: File) => {
        Object.defineProperty(element, 'files', {
          configurable: true,
          value: [file],
        });
        element.dispatchEvent(new Event('change', { bubbles: true }));
      },
    },
    within: (root: HTMLElement) => ({
      findByTestId: async (id: string) => {
        const element = root.querySelector('[data-testid="' + id + '"]');
        if (!element) throw new Error('Missing test ID: ' + id);
        return element;
      },
      queryByTestId: (id: string) =>
        root.querySelector('[data-testid="' + id + '"]'),
      findByText: async (text: string | RegExp) => {
        const elements = [...root.querySelectorAll('*')].filter(e => {
          if (e.children.length) return false;
          return text instanceof RegExp
            ? text.test(e.textContent ?? '')
            : e.textContent === text;
        });
        if (elements.length !== 1) throw new Error('Ambiguous text: ' + text);
        return elements[0];
      },
      findByRole: async (_role: string, options: { name: RegExp }) => {
        const element = [...root.querySelectorAll('button')].find(e => options.name.test(e.textContent ?? ''));
        if (!element) throw new Error('Missing button');
        return element;
      },
    }),
  };
});

import { DEMO_SESSIONS } from 'renderer/features/demoData/sessions';
import { prepareInterviewScene } from '../prepareInterviewScene';

afterEach(() => { document.body.innerHTML = ''; });

it('空会话场景直接验证初始空列表目标', async () => {
  document.documentElement.dataset.themeMode = 'dark';
  const root = document.createElement('div');
  root.innerHTML = '<div data-testid="replay-sidebar"></div><p>No interviews yet.</p><div data-testid="interview-empty-guide"></div>';
  document.body.appendChild(root);

  await prepareInterviewScene(root, 'replay-empty', 'dark', 'en');
});

it('单题与整轮复用同名雷达时，正常场景仍能完成正式准备操作', async () => {
  document.documentElement.dataset.themeMode = 'light';
  const root = document.createElement('div');
  root.innerHTML = '<div data-testid="replay-sidebar"></div><p></p><button>[完整示例] 某B - 后端工程师</button><section data-card-review-card><h4>五维能力轮廓</h4></section><section data-session-review-card><h3>整轮复盘报告</h3><h4>五维能力轮廓</h4><h4>逐题趋势</h4></section><button data-testid="stt-button" aria-label="idle"></button>';
  root.querySelector('p')!.textContent = DEMO_SESSIONS[0]!.session.title;
  document.body.appendChild(root);
  const stt = root.querySelector<HTMLButtonElement>('[data-testid="stt-button"]')!;
  let clicks = 0;
  stt.addEventListener('click', () => { clicks++; stt.setAttribute('aria-label', clicks % 2 ? 'listening' : 'idle'); });
  await prepareInterviewScene(root, 'normal', 'light');
  expect(clicks).toBe(2);
  expect(stt.getAttribute('aria-label')).toBe('idle');
});

it('一句话识别以行内转写展示并保留音频捕获面板，不显示旧浮层', async () => {
  document.documentElement.dataset.themeMode = 'dark';
  const root = document.createElement('div');
  root.innerHTML = '<div data-testid="replay-sidebar"></div><p></p><button>[完整示例] 某B - 后端工程师</button><button data-testid="stt-button" aria-label="idle"></button><textarea data-testid="pending-question-textarea"></textarea>';
  root.querySelector('p')!.textContent = DEMO_SESSIONS[0]!.session.title;
  root.querySelector('[data-testid="stt-button"]')!.addEventListener('click', () => {
    const transcript = document.createElement('output');
    transcript.dataset.testid = 'pending-stt-inline-partial';
    transcript.textContent =
      '线上接口出现突发超时，你会怎样确认瓶颈来自数据库、缓存还是网络？';
    root.append(transcript);
    const capturePanel = document.createElement('div');
    capturePanel.dataset.testid = 'pending-stt-capture-panel';
    root.append(capturePanel);
  });
  document.body.appendChild(root);

  await prepareInterviewScene(root, 'stt-sentence-capture', 'dark');

  expect(root.querySelector('[data-testid="pending-stt-inline-partial"]')?.textContent).toContain('突发超时');
  expect(root.querySelector('[data-testid="pending-stt-panel"]')).toBeNull();
  expect(root.querySelector('[data-testid="pending-stt-capture-panel"]')).not.toBeNull();
});

it('简历与岗位文件导入场景通过正式入口完成本地 OCR 并进入已导入状态', async () => {
  document.documentElement.dataset.themeMode = 'dark';
  const root = document.createElement('div');
  root.innerHTML = '<div data-testid="replay-sidebar"></div><p></p><button>[完整示例] 某B - 后端工程师</button><button data-testid="interview-context-panel" data-collapsed="true">面试上下文</button><button data-testid="reupload-resume-raw">重新上传简历</button><button data-testid="reupload-job-raw">重新上传岗位</button><div data-resume-uploader><input type="file"><textarea></textarea></div><div data-job-uploader><input type="file"><textarea></textarea></div>';
  root.querySelector('p')!.textContent = DEMO_SESSIONS[0]!.session.title;
  const contextToggle = root.querySelector<HTMLButtonElement>(
    '[data-testid="interview-context-panel"]'
  )!;
  contextToggle.addEventListener('click', () => {
    contextToggle.dataset.collapsed = 'false';
    contextToggle.dataset.expanded = 'true';
  });
  const importCards: HTMLElement[] = [];
  root.addEventListener('change', () => {
    const inputs = root.querySelectorAll('input[type="file"]');
    const files = [...inputs].map(input =>
      (input as HTMLInputElement).files?.[0]
    );
    if (files.every(Boolean) && importCards.length === 0) {
      for (const file of files) {
        const card = document.createElement('section');
        card.dataset.documentImportPhase = 'preview';
        card.dataset.fileName = file?.name;
        root.append(card);
        importCards.push(card);
      }
      root.querySelectorAll('textarea').forEach(textarea => {
        (textarea as HTMLTextAreaElement).value = 'Storybook 本地 OCR 示例文本';
      });
    }
  });
  document.body.appendChild(root);

  await prepareInterviewScene(root, 'context-document-import', 'dark');

  const fileInputs = root.querySelectorAll<HTMLInputElement>('input[type="file"]');
  expect(fileInputs.length).toBe(2);
  expect(contextToggle.dataset.expanded).toBe('true');
  expect([...fileInputs].map(input => input.files?.[0]?.name)).toEqual([
    'acceptance-resume.png',
    'acceptance-job.png',
  ]);
  expect(fileInputs[0]?.files?.[0]?.size).toBeGreaterThan(8);
  expect(importCards.map(card => card.dataset.fileName)).toEqual([
    'acceptance-resume.png',
    'acceptance-job.png',
  ]);
  expect(importCards.map(card => card.dataset.documentImportPhase)).toEqual([
    'preview',
    'preview',
  ]);
  expect(root.querySelectorAll('[data-document-import-phase="waiting_ocr"]')).toHaveLength(0);
  expect(
    [...root.querySelectorAll('textarea')].map(textarea =>
      (textarea as HTMLTextAreaElement).value
    )
  ).toEqual([
    'Storybook 本地 OCR 示例文本',
    'Storybook 本地 OCR 示例文本',
  ]);
});

it('模拟面试场景通过正式侧栏打开已准备资料的会话', async () => {
  document.documentElement.dataset.themeMode = 'dark';
  const root = document.createElement('div');
  root.innerHTML = '<div data-testid="replay-sidebar"></div><button>模拟面试 · 后端开发</button><section data-testid="mock-interview-preparation"></section>';
  document.body.appendChild(root);
  const button = root.querySelector('button')!;
  const clicked = vi.fn();
  button.addEventListener('click', clicked);
  await prepareInterviewScene(root, 'mock-interview', 'dark');
  expect(clicked).toHaveBeenCalledOnce();
});
