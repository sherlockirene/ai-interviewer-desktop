import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { GuidedTour } from '../GuidedTour';

// 中文：模拟主引导直接进入设置子引导，验证不依赖侧栏账户入口。
function GuidedTourPreview() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <main className="relative min-h-[560px] bg-zinc-900 p-8 text-zinc-100">
      <section
        data-testid="pending-question-card"
        className="absolute right-10 top-28 h-48 w-[420px] rounded-xl border border-zinc-700 bg-zinc-800 p-5"
      >
        <h2 className="text-base font-medium">Voice input</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Start speech recognition for interview questions.
        </p>
        <button
          type="button"
          data-testid="stt-button"
          className="mt-6 rounded-md bg-emerald-500 px-4 py-2 text-sm text-zinc-950"
        >
          Start STT
        </button>
      </section>
      {settingsOpen && (
        <aside
          data-testid="settings-tour-preview"
          className="absolute inset-x-8 bottom-8 rounded-xl border border-emerald-700 bg-zinc-800 p-5"
        >
          <h2 className="text-base font-medium">Settings tour started</h2>
          <p className="mt-2 text-sm text-zinc-400">
            The settings page and its guided setup are now open.
          </p>
        </aside>
      )}
      <GuidedTour
        onComplete={() => undefined}
        onOpenSettings={() => setSettingsOpen(true)}
        deselectSession={() => undefined}
        settingsAbortReset={1}
        paused={settingsOpen}
      />
    </main>
  );
}

const meta = {
  title: 'Features/Onboarding/GuidedTour',
  component: GuidedTourPreview,
} satisfies Meta<typeof GuidedTourPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：语音输入步骤的下一步直接启动设置引导。 */
export const VoiceInputOpensSettingsTour: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await page.findByTestId('tour-next-button');
    await userEvent.click(page.getByTestId('tour-next-button'));
    await expect(page.getByTestId('settings-tour-preview')).toBeVisible();
  },
};
