// Storybook stories for the QuestionArea states.
import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { QuestionArea } from 'renderer/features/interview/ui';

const meta = {
  title: 'Renderer/Components/QuestionArea/QuestionArea',
  component: QuestionArea,
  tags: ['autodocs'],
  args: {
    finalizedQuestion: null,
    onQuestionChange: () => undefined,
    onGenerateAnswer: () => undefined,
    isAwaiting: false,
  },
} satisfies Meta<typeof QuestionArea>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const InteractiveEdit: Story = {
  render: () => {
    const [questionText, setQuestionText] = React.useState(
      'Share a time you made a tough trade-off.'
    );

    return (
      <QuestionArea
        finalizedQuestion={questionText}
        onQuestionChange={setQuestionText}
        onGenerateAnswer={() => undefined}
        isAwaiting={false}
        defaultEditMode={true}
      />
    );
  },
};

export const PromptBubble: Story = {
  args: {
    finalizedQuestion:
      'What trade-offs would you consider when choosing a database?',
  },
};

export const PromptBubbleAwaiting: Story = {
  args: {
    finalizedQuestion: 'How would you reduce a slow API response time?',
    isAwaiting: true,
    onStopAnswer: () => undefined,
  },
};

export const PromptBubbleAwaitingWithStop: Story = {
  args: {
    finalizedQuestion:
      'Design a streaming answer experience with cancel and settle.',
    isAwaiting: true,
    onStopAnswer: () => undefined,
  },
};

export const EmptyEditMode: Story = {
  args: {
    finalizedQuestion: null,
    defaultEditMode: true,
  },
};

export const PromptBubbleLongForm: Story = {
  args: {
    finalizedQuestion:
      'You have a legacy monolith with unstable deploys. Describe how you would split services incrementally while protecting release safety, observability, and rollback speed.',
    isAwaiting: false,
  },
};
