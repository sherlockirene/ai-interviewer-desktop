import type { Meta, StoryObj } from '@storybook/react';
import { FieldGroup } from '../FieldGroup';

const meta: Meta<typeof FieldGroup> = {
  title: 'Primitives/FieldGroup',
  component: FieldGroup,
  parameters: {
    docs: {
      description: {
        component: 'Groups related fields with a soft-surface shell and layout options',
      },
    },
  },
  argTypes: {
    layout: {
      control: 'select',
      options: ['vertical', 'horizontal'],
    },
    title: {
      control: 'text',
    },
    className: {
      control: 'text',
    },
  },
};

export default meta;
type Story = StoryObj<typeof FieldGroup>;

export const Vertical: Story = {
  args: {
    title: 'Personal Information',
    layout: 'vertical',
    children: (
      <>
        <div className="rounded-xl bg-zinc-950/40 px-3 py-2 text-zinc-100 ring-1 ring-inset ring-white/10">Field 1</div>
        <div className="rounded-xl bg-zinc-950/40 px-3 py-2 text-zinc-100 ring-1 ring-inset ring-white/10">Field 2</div>
        <div className="rounded-xl bg-zinc-950/40 px-3 py-2 text-zinc-100 ring-1 ring-inset ring-white/10">Field 3</div>
      </>
    ),
  },
};

export const Horizontal: Story = {
  args: {
    title: 'Contact Details',
    layout: 'horizontal',
    children: (
      <>
        <div className="flex-1 rounded-xl bg-zinc-950/40 px-3 py-2 text-zinc-100 ring-1 ring-inset ring-white/10">Email</div>
        <div className="flex-1 rounded-xl bg-zinc-950/40 px-3 py-2 text-zinc-100 ring-1 ring-inset ring-white/10">Phone</div>
        <div className="flex-1 rounded-xl bg-zinc-950/40 px-3 py-2 text-zinc-100 ring-1 ring-inset ring-white/10">Address</div>
      </>
    ),
  },
};

export const WithMultipleFields: Story = {
  args: {
    title: 'Work Experience',
    layout: 'vertical',
    children: (
      <>
        <div className="rounded-xl bg-zinc-950/40 p-3 ring-1 ring-inset ring-white/10">
          <h4 className="font-medium text-zinc-200">Senior Developer</h4>
          <p className="text-sm text-zinc-400">Tech Corp • 2020 - Present</p>
        </div>
        <div className="rounded-xl bg-zinc-950/40 p-3 ring-1 ring-inset ring-white/10">
          <h4 className="font-medium text-zinc-200">Developer</h4>
          <p className="text-sm text-zinc-400">Startup Inc • 2018 - 2020</p>
        </div>
        <div className="rounded-xl bg-zinc-950/40 p-3 ring-1 ring-inset ring-white/10">
          <h4 className="font-medium text-zinc-200">Junior Developer</h4>
          <p className="text-sm text-zinc-400">Agency Ltd • 2016 - 2018</p>
        </div>
      </>
    ),
  },
};

export const WithCustomClass: Story = {
  args: {
    title: 'Custom Styled Group',
    layout: 'vertical',
    className: 'shadow-sm',
    children: (
      <>
        <div className="rounded-xl bg-zinc-950/40 px-3 py-2 text-zinc-100 ring-1 ring-inset ring-white/10">Item with custom container styling</div>
        <div className="rounded-xl bg-zinc-950/40 px-3 py-2 text-zinc-100 ring-1 ring-inset ring-white/10">Another item</div>
      </>
    ),
  },
};
