import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { jobTokens, resumeTokens } from './wordCloudPreview/data';
import { ControlsBar } from './wordCloudPreview/ControlsBar';
import { WordCloudPanel } from './wordCloudPreview/WordCloudPanel';
import type { CloudControls } from './wordCloudPreview/types';

const DEFAULT_CONTROLS: CloudControls = {
  spread: 46,
  lineDensity: 52,
  colorIntensity: 58,
  fontScale: 52,
};

const WordCloudOnlyPreview = () => {
  const [controls, setControls] = useState<CloudControls>(DEFAULT_CONTROLS);

  return (
    <div className="space-y-3">
      <ControlsBar value={controls} onChange={setControls} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <WordCloudPanel
          title="简历词云"
          headline="张八条"
          tokens={resumeTokens}
          theme="resume"
          controls={controls}
        />
        <WordCloudPanel
          title="岗位词云"
          headline="工业软件工程师"
          tokens={jobTokens}
          theme="job"
          controls={controls}
        />
      </div>
    </div>
  );
};

const meta = {
  title: 'Renderer/Components/InterviewContext/WordCloudPreview',
  component: WordCloudOnlyPreview,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-6">
        <style>{`
          @keyframes tokenIn {
            from {
              transform: translateY(7px) scale(0.97);
            }
            to {
              transform: translateY(0) scale(1);
            }
          }
          @keyframes corePulse {
            0% {
              opacity: 0.3;
              transform: translate(-50%, -50%) scale(0.86);
            }
            50% {
              opacity: 0.9;
              transform: translate(-50%, -50%) scale(1.16);
            }
            100% {
              opacity: 0.3;
              transform: translate(-50%, -50%) scale(0.86);
            }
          }
          @keyframes corePulseSoft {
            0% {
              opacity: 0.16;
              transform: translate(-50%, -50%) scale(0.9);
            }
            50% {
              opacity: 0.38;
              transform: translate(-50%, -50%) scale(1.24);
            }
            100% {
              opacity: 0.16;
              transform: translate(-50%, -50%) scale(0.9);
            }
          }
        `}</style>
        <div className="mx-auto max-w-6xl">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof WordCloudOnlyPreview>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Preview: Story = {};
