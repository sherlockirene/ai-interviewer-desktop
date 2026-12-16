/** 中文：免费模型资源的正式展示组件；Storybook不访问网络或用户资源目录。 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatusBar } from 'renderer/shared/ui/StatusBar/StatusBar';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import { userEvent, within } from 'storybook/test';
import { LocalModelControls } from '../LocalModelControls';
import { LocalModelDownloadBar } from '../LocalModelDownloadBar';
import { LocalModelsPrompt } from '../LocalModelsPrompt';
const meta = {
  title: '设置/本地模型资源',
  component: LocalModelControls,
  args: {
    snapshot: {
      model: LOCAL_MODEL_CATALOG[0],
      phase: 'missing',
      downloadedBytes: 0,
    },
    onAction: () => undefined,
  },
} satisfies Meta<typeof LocalModelControls>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Missing: Story = {};
export const Downloading: Story = {
  args: {
    snapshot: {
      model: LOCAL_MODEL_CATALOG[0],
      phase: 'downloading',
      downloadedBytes: 150000000,
    },
  },
};
export const Paused: Story = {
  args: {
    snapshot: {
      model: LOCAL_MODEL_CATALOG[0],
      phase: 'paused',
      downloadedBytes: 150000000,
    },
  },
};
export const Verifying: Story = {
  args: {
    snapshot: {
      model: LOCAL_MODEL_CATALOG[0],
      phase: 'verifying',
      downloadedBytes: LOCAL_MODEL_CATALOG[0].sizeBytes,
    },
  },
};
export const Ready: Story = {
  args: {
    snapshot: {
      model: LOCAL_MODEL_CATALOG[0],
      phase: 'ready',
      downloadedBytes: LOCAL_MODEL_CATALOG[0].sizeBytes,
    },
  },
};
export const Deleting: Story = {
  args: {
    snapshot: {
      model: LOCAL_MODEL_CATALOG[0],
      phase: 'deleting',
      downloadedBytes: LOCAL_MODEL_CATALOG[0].sizeBytes,
    },
  },
};
export const Failed: Story = {
  args: {
    snapshot: {
      model: LOCAL_MODEL_CATALOG[0],
      phase: 'failed',
      downloadedBytes: 0,
      error: 'local_model_checksum_failed',
    },
  },
};
export const FirstLaunch: Story = {
  render: () => (
    <LocalModelsPrompt
      models={LOCAL_MODEL_CATALOG}
      onConfirm={() => undefined}
      onSkip={() => undefined}
    />
  ),
};
export const GlobalDownloadBar: Story = {
  render: () => (
    <StatusBar
      micState="idle"
      sttState="idle"
      shortTermMemoryEnabled={false}
      longTermMemoryState="off"
      afterLongTermMemoryStatus={
        <LocalModelDownloadBar
          models={LOCAL_MODEL_CATALOG.map((model, index) => ({
            model,
            phase: index === 0 ? 'downloading' : 'queued',
            downloadedBytes: index === 0 ? 150000000 : 0,
          }))}
          onAction={() => undefined}
        />
      }
    />
  ),
};

export const GlobalDownloadPaused: Story = {
  render: () => (
    <StatusBar
      micState="idle"
      sttState="idle"
      afterLongTermMemoryStatus={
        <LocalModelDownloadBar
          models={[
            {
              model: LOCAL_MODEL_CATALOG[0],
              phase: 'paused',
              downloadedBytes: 150000000,
            },
          ]}
          onAction={() => undefined}
        />
      }
    />
  ),
};

export const GlobalDownloadDetails: Story = {
  render: () => (
    <div className="flex items-end" style={{ minHeight: 340 }}>
      <StatusBar
        micState="idle"
        sttState="idle"
        shortTermMemoryEnabled={false}
        longTermMemoryState="off"
        afterLongTermMemoryStatus={
          <LocalModelDownloadBar
            models={LOCAL_MODEL_CATALOG.map((model, index) => ({
              model,
              phase: index === 0 ? 'downloading' : 'queued',
              downloadedBytes: index === 0 ? 150000000 : 0,
            }))}
            onAction={() => undefined}
          />
        }
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.hover(
      within(canvasElement).getByTestId('local-model-download-indicator')
    );
  },
};
