// Unit tests for UIControlPanel rendering.
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import i18n from 'i18n';

import { UIControlPanel } from '../UIControlPanel';

describe('UIControlPanel', () => {
  it('renders the opacity and language controls', () => {
    const html = renderToString(
      <I18nextProvider i18n={i18n}>
        <UIControlPanel
          overlayOpacity={85}
          alwaysOnTop={false}
          languagePreference="auto"
          onOpacityChange={() => undefined}
          onToggleAlwaysOnTop={() => undefined}
          onLanguagePreferenceChange={() => undefined}
        />
      </I18nextProvider>
    );

    expect(/UI Controls|界面控制/.test(html)).toBe(true);
    expect(/Overlay opacity|悬浮层透明度/.test(html)).toBe(true);
    expect(html).toContain('85%');
    expect(/Language|语言/.test(html)).toBe(true);
  });
});
