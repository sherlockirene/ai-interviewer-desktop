import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';

import {
  buildStorybookUrl,
  calculateCaptureHeight,
  createScreenshotPath,
  parseScreenshotArgs,
  screenshotConfig,
} from './storybookScreenshotOptions.mjs';

const storyId =
  'experimental-session-review-current-dimension-diagnosis--layout-comparison';

test('story ID builds the fixed iframe URL and applies the selected theme', () => {
  const options = parseScreenshotArgs(['--', '--theme', 'dark', storyId]);

  assert.equal(options.target, storyId);
  assert.equal(options.theme, 'dark');
  assert.equal(
    buildStorybookUrl(options.target, options.theme).toString(),
    `http://127.0.0.1:6009/iframe.html?id=${storyId}&viewMode=story&globals=darkMode%3Adark`
  );
});

test('full Storybook URL keeps unrelated globals when theme changes', () => {
  const url = buildStorybookUrl(
    'http://127.0.0.1:6009/iframe.html?id=example&viewMode=story&globals=acceptanceScenario%3Anormal%3BdarkMode%3Alight',
    'dark'
  );

  assert.equal(
    url.searchParams.get('globals'),
    'acceptanceScenario:normal;darkMode:dark'
  );
});

test('full Storybook URL keeps its theme when no theme override is provided', () => {
  const url = buildStorybookUrl(
    'http://127.0.0.1:6009/iframe.html?id=example&globals=darkMode%3Adark'
  );

  assert.equal(url.searchParams.get('globals'), 'darkMode:dark');
});

test('desktop screenshot settings stay fixed', () => {
  assert.deepEqual(screenshotConfig, {
    width: 1600,
    height: 1000,
    deviceScaleFactor: 1.25,
    contentPaddingBottom: 24,
  });
});

test('short stories crop viewport-only whitespace but keep a content inset', () => {
  const height = calculateCaptureHeight([
    {
      bottom: 1000,
      minHeight: 1000,
      scrollHeight: 1000,
      clientHeight: 1000,
    },
    { bottom: 392, minHeight: 0, scrollHeight: 392, clientHeight: 392 },
    {
      bottom: 3723,
      minHeight: 0,
      scrollHeight: 1920,
      clientHeight: 1,
      isHidden: true,
    },
  ]);

  assert.equal(height, 416);
});

test('long stories keep their full content height and bottom inset', () => {
  const height = calculateCaptureHeight([
    {
      bottom: 1000,
      minHeight: 1000,
      scrollHeight: 1320,
      clientHeight: 1000,
    },
    { bottom: 1296, minHeight: 0, scrollHeight: 1296, clientHeight: 1296 },
  ]);

  assert.equal(height, 1320);
});

test('default output path includes story, theme, and a timestamp', () => {
  const output = createScreenshotPath({
    target: 'http://127.0.0.1:6009/iframe.html?id=example--dense-layout',
    theme: 'light',
    cwd: '/repo/ai-interviewer',
    now: new Date('2026-10-15T01:02:03.000Z'),
  });

  assert.equal(
    output,
    join(
      '/repo/ai-interviewer',
      'docs/verification/storybook-screenshots/example-dense-layout--light--20261015T010203000Z.png'
    )
  );
});

test('explicit output is resolved from the command working directory', () => {
  const output = createScreenshotPath({
    target: 'example',
    theme: 'dark',
    output: 'tmp/review.png',
    cwd: '/repo/ai-interviewer',
  });

  assert.equal(output, '/repo/ai-interviewer/tmp/review.png');
});

test('missing target, invalid theme, unknown option, and non-PNG output fail clearly', () => {
  assert.throws(() => parseScreenshotArgs([]), /story ID or URL/i);
  assert.throws(
    () => parseScreenshotArgs(['--theme', 'sepia', 'example']),
    /light.*dark/i
  );
  assert.throws(
    () => parseScreenshotArgs(['--unexpected', 'example']),
    /unknown option/i
  );
  assert.throws(
    () =>
      createScreenshotPath({
        target: 'example',
        theme: 'light',
        output: 'review.jpg',
        cwd: '/repo',
      }),
    /must end in \.png/i
  );
});
