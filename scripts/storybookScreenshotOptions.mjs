import { extname, join, resolve } from 'node:path';

export const screenshotConfig = Object.freeze({
  width: 1600,
  height: 1000,
  deviceScaleFactor: 1.25,
  contentPaddingBottom: 24,
});

/** Calculates a content-tight screenshot height, ignoring viewport min-height shells. */
export function calculateCaptureHeight(
  elements,
  viewportHeight = screenshotConfig.height,
  bottomPadding = screenshotConfig.contentPaddingBottom
) {
  const contentBottom = elements.reduce((bottom, element) => {
    const isViewportFloor =
      element.minHeight >= viewportHeight - 1 &&
      element.bottom >= viewportHeight - 1 &&
      element.scrollHeight <= element.clientHeight + 1;
    if (element.isRoot || element.isHidden || isViewportFloor) return bottom;
    return Math.max(bottom, element.bottom);
  }, 0);

  return Math.max(1, Math.ceil(contentBottom + bottomPadding));
}

/** Parses a story target and the optional theme/output CLI flags. */
export function parseScreenshotArgs(argv) {
  const tokens = argv.filter(token => token !== '--');
  const options = { target: undefined, theme: undefined, output: undefined };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === '--theme' || token === '--output') {
      const value = tokens[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`${token} requires a value`);
      }
      options[token === '--theme' ? 'theme' : 'output'] = value;
      index += 1;
      continue;
    }

    if (token.startsWith('--')) {
      throw new Error(`Unknown option: ${token}`);
    }
    if (options.target) {
      throw new Error('Only one Storybook story ID or URL may be provided');
    }
    options.target = token;
  }

  if (!options.target) {
    throw new Error('Provide a Storybook story ID or URL');
  }
  if (options.theme && !['light', 'dark'].includes(options.theme)) {
    throw new Error('--theme must be light or dark');
  }
  return options;
}

/** Resolves a story ID to the local experiment iframe or applies theme to a URL. */
export function buildStorybookUrl(target, theme) {
  const isUrl = /^https?:\/\//i.test(target);
  const url = isUrl
    ? new URL(target)
    : new URL('http://127.0.0.1:6009/iframe.html');

  if (!isUrl) {
    url.searchParams.set('id', target);
    url.searchParams.set('viewMode', 'story');
  }

  if (theme !== undefined && !['light', 'dark'].includes(theme)) {
    throw new Error('Theme must be light or dark');
  }

  const currentGlobals = (url.searchParams.get('globals') ?? '')
    .split(';')
    .filter(Boolean);
  const globals = currentGlobals.filter(
    value => value && !value.startsWith('darkMode:')
  );
  const hasTheme =
    theme !== undefined ||
    !isUrl ||
    !currentGlobals.some(value => value.startsWith('darkMode:'));
  if (hasTheme) {
    globals.push(`darkMode:${theme ?? 'light'}`);
  }
  if (globals.length > 0) {
    url.searchParams.set('globals', globals.join(';'));
  }

  return url;
}

/** Builds a unique ignored verification path or resolves an explicit PNG path. */
export function createScreenshotPath({
  target,
  theme,
  output,
  cwd = process.cwd(),
  now = new Date(),
}) {
  if (output) {
    const outputPath = resolve(cwd, output);
    if (extname(outputPath).toLowerCase() !== '.png') {
      throw new Error('--output must end in .png');
    }
    return outputPath;
  }

  const isUrl = /^https?:\/\//i.test(target);
  const storyId = isUrl
    ? (new URL(target).searchParams.get('id') ?? 'storybook-story')
    : target;
  const storySlug =
    storyId
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'storybook-story';
  const timestamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.(\d{3})Z$/, '$1Z');

  return join(
    cwd,
    'docs/verification/storybook-screenshots',
    `${storySlug}--${theme}--${timestamp}.png`
  );
}
