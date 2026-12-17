// 中文：本地模型首次提示必须从持久通知收件箱进入选择器。
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('storybook/test', async () => {
  const { expect: testExpect } = await import('vitest');
  const { waitFor: testWaitFor, within: testWithin } = await import(
    '@testing-library/react'
  );
  return {
    expect: testExpect,
    waitFor: testWaitFor,
    userEvent: { click: async (element: HTMLElement) => element.click() },
    within: testWithin,
  };
});

import { ACCEPTANCE_SCENES } from 'renderer/dev/storybook/fullApplicationAcceptanceMatrix';
import { prepareAcceptanceScene } from '../prepareAcceptanceScene';

afterEach(() => cleanup());

it('opens the local model picker from the notification inbox action', async () => {
  document.documentElement.dataset.themeMode = 'dark';
  const canvas = document.createElement('main');
  const trigger = document.createElement('button');
  trigger.setAttribute('aria-label', 'Open notifications (1 unread)');
  canvas.append(trigger);
  document.body.append(canvas);

  trigger.addEventListener('click', () => {
    const existingOcrNotice = document.createElement('article');
    existingOcrNotice.dataset.testid = 'notification-banner-item';
    existingOcrNotice.textContent =
      'No usable OCR service is selected. Choose a service in Settings.';
    canvas.append(existingOcrNotice);

    const inbox = document.createElement('dialog');
    inbox.setAttribute('open', '');
    inbox.setAttribute('aria-label', 'Notifications');
    const action = document.createElement('button');
    action.textContent = 'View available features';
    inbox.append(action);
    canvas.append(inbox);

    action.addEventListener('click', () => {
      const picker = document.createElement('dialog');
      picker.setAttribute('open', '');
      picker.setAttribute('aria-label', 'Choose local features to download');
      picker.innerHTML = `<label>Screenshot text recognition model
        <select aria-label="Screenshot text recognition model">
          <option value="local-ppocr" selected>PP-OCR</option>
          <option value="local-tesseract">Tesseract</option>
        </select>
      </label>`;
      document.body.append(picker);
    });
  });

  await prepareAcceptanceScene(
    canvas,
    ACCEPTANCE_SCENES.localModelsPicker,
    'dark',
    'en'
  );

  const picker = screen.getByRole('dialog', {
    name: 'Choose local features to download',
  });
  expect(
    within(picker).getByRole('combobox', {
      name: 'Screenshot text recognition model',
    })
  ).toHaveValue('local-ppocr');
  expect(within(picker).getByRole('combobox').querySelectorAll('option')).toHaveLength(2);
});
